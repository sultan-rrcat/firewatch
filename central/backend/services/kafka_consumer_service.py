# backend/services/kafka_consumer.py
"""
Kafka consumer for edge-node ingestion.

Runs as a background daemon thread inside the FastAPI process (started in
app.py's startup event, alongside the VLM sidecar). Each message on
KAFKA_TOPIC represents a single "suspected event" that an edge node's own
temporal consensus already confirmed locally — so, unlike LiveVideoProcessor,
there is no re-application of TemporalConsensus here. One message = one tick
into the shared CameraAlarmEngine state machine.

VLM verification runs synchronously inline (not threaded) because messages
arrive sparsely (gated by the edge node's own cooldown), so blocking this
thread for the verification call is cheap and keeps the flow simple.
"""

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
from services.alarm_registry import ACTIVE_ENGINES
from services.alarm_service import (
    AlarmDispatcher,
    AlarmEvent,
    AlarmState,
    CameraAlarmEngine,
)
from services.vlm_service import verify_frame

logger = setup_logging()

_stop_event = threading.Event()
_consumer_thread: threading.Thread | None = None
_dispatcher: AlarmDispatcher | None = None
_loop: asyncio.AbstractEventLoop | None = None

TICK_INTERVAL_SECS = 5.0  # periodic time-based state re-evaluation


def start_kafka_consumer(loop: asyncio.AbstractEventLoop, broadcast_fn):
    """Call once from app.py's startup event."""
    global _consumer_thread, _dispatcher, _loop

    _loop = loop
    _dispatcher = AlarmDispatcher(broadcast_fn=broadcast_fn, db_pool=db.db_pool)
    _stop_event.clear()

    _consumer_thread = threading.Thread(target=_consume_loop, daemon=True)
    _consumer_thread.start()
    logger.info("[KafkaConsumer] Started background consumer thread.")


def stop_kafka_consumer():
    """Call from app.py's shutdown event."""
    _stop_event.set()
    if _consumer_thread:
        _consumer_thread.join(timeout=5.0)
    logger.info("[KafkaConsumer] Stopped.")

async def _fetch_edge_camera_ids():
    async with db.db_pool.acquire() as conn:
        return await conn.fetch("SELECT id FROM cameras WHERE type = 'edge'")


def _consume_loop():
    consumer = Consumer({
        "bootstrap.servers": config.KAFKA_BROKER_URL,
        "group.id": config.KAFKA_CONSUMER_GROUP,
        # 'latest' so a backend restart doesn't replay a stale backlog of
        # old suspected-events on every reboot during dev/demo.
        "auto.offset.reset": "latest",
    })
    consumer.subscribe([config.KAFKA_TOPIC])
    logger.info(f"[KafkaConsumer] Subscribed to '{config.KAFKA_TOPIC}' @ {config.KAFKA_BROKER_URL}")
    last_tick = time.time()

    try:
        while not _stop_event.is_set():
            msg = consumer.poll(timeout=1.0)

            if msg is None:
                if time.time() - last_tick >= TICK_INTERVAL_SECS:
                    _run_periodic_tick()
                    last_tick = time.time()
                continue

            if msg.error():
                logger.error(f"[KafkaConsumer] Kafka error: {msg.error()}")
                continue

            try:
                _handle_message(msg.value())
            except Exception:
                logger.exception("[KafkaConsumer] Failed to process message.")
    finally:
        consumer.close()

def _handle_message(raw_value: bytes):
    payload = json.loads(raw_value)
    node_id = payload.get("node_id")
    msg_type = payload.get("type", "detection")

    if not node_id:
        return

    camera_row = _future(_touch_and_validate(node_id))
    if camera_row is None:
        return

    if msg_type == "heartbeat":
        return  # last_seen_at already refreshed above

    frame_id = payload.get("frame_id")
    raw_detections = payload.get("detections", [])
    image_b64 = payload.get("image")
    if not image_b64:
        return

    frame = _decode_frame(image_b64)
    if frame is None:
        return

    detections = [
        {"class": d.get("class_name") or d.get("class"), "confidence": d.get("confidence"), "bbox": d.get("bbox")}
        for d in raw_detections
    ]
    detection_labels = list({d["class"].lower() for d in detections if d.get("class")})

    engine = ACTIVE_ENGINES.get(node_id)
    if engine is None:
        engine = CameraAlarmEngine(camera_id=node_id)
        ACTIVE_ENGINES[node_id] = engine

    # Capture state before the tick
    previous_state = engine.state
    triggered = engine.update(consensus_active=True)

    # --- FLOW 1: BRAND NEW FIRE (Needs VLM & Webhooks) ---
    if previous_state == AlarmState.CLEAR and engine.state == AlarmState.SUSPECTED:
        _dispatch(AlarmEvent(
            incident_id=engine.incident_id,
            camera_id=node_id,
            state=AlarmState.SUSPECTED,
            detections=detection_labels,
        ))
        engine._transition(AlarmState.VERIFYING)

        vlm_result = verify_frame(frame, source_id=node_id)
        image_url = _save_frame(frame, engine.incident_id, frame_id)

        resolved = engine.update(
            consensus_active=False, 
            vlm_result=vlm_result, 
            clear_after_secs=config.CLEAR_AFTER_SECS,
            escalate_after_secs=config.ESCALATE_AFTER_SECS
        )
        if resolved:
            if resolved != AlarmState.SUSPECTED:
                engine.last_alert_sent_at = time.time()
            _dispatch(AlarmEvent(
                incident_id=engine.incident_id,
                camera_id=node_id,
                state=resolved,
                detections=detection_labels,
                image_url=image_url,
            ))
            if resolved == AlarmState.CLEAR:
                engine.incident_id = None

    # --- FLOW 2: ONGOING FIRE UPDATE (UI & DB only) ---
    elif engine.state in [AlarmState.CONFIRMED, AlarmState.ESCALATED]:
        # Save frame to disk
        image_url = _save_frame(frame, engine.incident_id, frame_id)
        
        event = AlarmEvent(
            incident_id=engine.incident_id,
            camera_id=node_id,
            state=engine.state,
            detections=detection_labels,
            image_url=image_url,
        )

        # Manually push to WS and DB. We do NOT call `_dispatch` here 
        # so we don't accidentally spam external webhooks/SMS.
        if _dispatcher and _loop:
            asyncio.run_coroutine_threadsafe(
                _dispatcher.broadcast(node_id, {
                    "type": "alarm",
                    "alarm": event.state.value,
                    "detections": event.detections,
                    "timestamp": event.timestamp,
                    "incident_id": event.incident_id,
                    "image_url": event.image_url,
                }), _loop
            )
            asyncio.run_coroutine_threadsafe(
                _dispatcher._write_to_db(event), _loop
            )
            
def _run_periodic_tick():
    """
    Re-evaluate time-based transitions (CONFIRMED -> ESCALATED,
    CONFIRMED/ACKNOWLEDGED -> CLEAR) for edge cameras that haven't received
    a new Kafka message recently. Only touches engines currently tracked in
    ACTIVE_ENGINES — harmless no-op for cameras in CLEAR state.
    """
    for camera_id, engine in list(ACTIVE_ENGINES.items()):
        if engine.state == AlarmState.CLEAR:
            continue
        triggered = engine.update(
            consensus_active=False, 
            vlm_result=None, 
            clear_after_secs=config.CLEAR_AFTER_SECS, 
            escalate_after_secs=config.ESCALATE_AFTER_SECS,
        )
        if triggered:
            _dispatch(AlarmEvent(
                incident_id=engine.incident_id,
                camera_id=camera_id,
                state=triggered,
                detections=[],
            ))
            if triggered == AlarmState.CLEAR:
                engine.incident_id = None


def _dispatch(event: AlarmEvent):
    if _dispatcher is None or _loop is None:
        logger.error("[KafkaConsumer] Dispatcher not initialized — was start_kafka_consumer called?")
        return
    asyncio.run_coroutine_threadsafe(_dispatcher.dispatch(event), _loop)


def _future(coro):
    """Run a coroutine on the main event loop and block this thread for the result."""
    if _loop is None:
        return None
    return asyncio.run_coroutine_threadsafe(coro, _loop).result(timeout=5.0)


async def _touch_and_validate(node_id: str):
    async with db.db_pool.acquire() as conn:
        return await conn.fetchrow(
            "UPDATE cameras SET last_seen_at = NOW() WHERE id = $1::uuid RETURNING id",
            node_id,
        )
    return row


def _decode_frame(image_b64: str):
    try:
        img_bytes = base64.b64decode(image_b64)
        nparr = np.frombuffer(img_bytes, np.uint8)
        return cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    except Exception:
        logger.exception("[KafkaConsumer] Frame decode failed.")
        return None


def _save_frame(frame: np.ndarray, incident_id: str | None, frame_id) -> str | None:
    if incident_id is None:
        return None
    filename = f"{incident_id}_{frame_id}.jpg"
    path = config.INCIDENT_IMAGES_DIR / filename
    try:
        cv2.imwrite(str(path), frame)
        return f"/incident_images/{filename}"
    except Exception:
        logger.exception(f"[KafkaConsumer] Failed to save frame to {path}")
        return None