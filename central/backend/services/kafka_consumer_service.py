# central/backend/services/kafka_consumer_service.py
import asyncio
import base64
import json
import threading
import time
import cv2
import numpy as np
from confluent_kafka import Consumer

import config
import core.db as db
from core.logging import setup_logging
from services.incident_service import IncidentManager

logger = setup_logging()

_stop_event = threading.Event()
_consumer_thread: threading.Thread | None = None
_loop: asyncio.AbstractEventLoop | None = None
_broadcast_fn = None

def start_kafka_consumer(loop: asyncio.AbstractEventLoop, broadcast_fn):
    global _consumer_thread, _loop, _broadcast_fn
    _loop = loop
    _broadcast_fn = broadcast_fn
    _stop_event.clear()

    _consumer_thread = threading.Thread(target=_consume_loop, daemon=True)
    _consumer_thread.start()
    logger.info("[KafkaConsumer] Started background consumer thread.")

def stop_kafka_consumer():
    _stop_event.set()
    if _consumer_thread:
        _consumer_thread.join(timeout=5.0)

def _consume_loop():
    consumer = Consumer({
        "bootstrap.servers": config.KAFKA_BROKER_URL,
        "group.id": config.KAFKA_CONSUMER_GROUP,
        "auto.offset.reset": "latest",
    })
    consumer.subscribe([config.KAFKA_TOPIC])
    logger.info(f"[KafkaConsumer] Subscribed to '{config.KAFKA_TOPIC}'")

    try:
        while not _stop_event.is_set():
            msg = consumer.poll(timeout=1.0)
            if msg is None or msg.error():
                continue
            try:
                _handle_message(msg.value())
            except Exception:
                logger.exception("[KafkaConsumer] Failed to process message.")
    finally:
        consumer.close()

def _handle_message(raw_value: bytes):
    payload = json.loads(raw_value)
    camera_id = payload.get("camera_id")
    msg_type = payload.get("type")

    if not camera_id or not msg_type:
        return

    # Update camera last_seen heartbeat
    _future(_touch_and_validate(camera_id))

    timestamp = payload.get("timestamp", time.time())
    if msg_type == "heartbeat":
            edge_state = payload.get("state", "IDLE")
            score = payload.get("score", 0.0)
            
            asyncio.run_coroutine_threadsafe(
                IncidentManager.handle_heartbeat(camera_id, edge_state, score, timestamp, _broadcast_fn), 
                _loop
            )
            return


    if msg_type == "confirmed_detection":
        frame = _decode_frame(payload.get("image"))
        detections = payload.get("detections", [])
        detection_labels = list({d["class_name"].lower() for d in detections if d.get("class_name")})
        
        image_url = None
        if frame is not None:
            # Generate a temporary unique ID just for the image filename
            image_url = _save_frame(frame, camera_id, int(timestamp))

        # Push to async DB/WS router
        asyncio.run_coroutine_threadsafe(
            IncidentManager.handle_detection(camera_id, detection_labels, image_url, timestamp, _broadcast_fn), 
            _loop
        )

    elif msg_type == "confirmed_clear":
        asyncio.run_coroutine_threadsafe(
            IncidentManager.handle_clear(camera_id, timestamp, _broadcast_fn), 
            _loop
        )

def _future(coro):
    if _loop is None: return None
    return asyncio.run_coroutine_threadsafe(coro, _loop).result(timeout=5.0)

async def _touch_and_validate(camera_id: str):
    async with db.db_pool.acquire() as conn:
        return await conn.fetchrow("UPDATE cameras SET last_seen_at = NOW() WHERE id = $1::uuid RETURNING id", camera_id)

def _decode_frame(image_b64: str):
    if not image_b64: return None
    try:
        nparr = np.frombuffer(base64.b64decode(image_b64), np.uint8)
        return cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    except Exception:
        return None

def _save_frame(frame: np.ndarray, camera_id: str, ts_int: int) -> str | None:
    filename = f"{camera_id}_{ts_int}.jpg"
    path = config.INCIDENT_IMAGES_DIR / filename
    try:
        cv2.imwrite(str(path), frame)
        return f"/incident_images/{filename}"
    except Exception:
        return None