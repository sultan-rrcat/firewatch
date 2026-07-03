# backend/services/ws_manager.py
"""
Shared WebSocket broadcast layer. Used by the edge/Kafka alarm pipeline
(and anything else that needs to push alarm/detection events to connected
browser tabs) to fan out messages per camera_id.
"""

import asyncio
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from core.logging import setup_logging

logger = setup_logging()
router = APIRouter()

# Format: { camera_id: [websocket1, websocket2, ...] }
active_connections: dict[str, list[WebSocket]] = {}


async def broadcast_detections(camera_id: str, payload: dict):
    connections = active_connections.get(camera_id, [])
    dead = []
    for ws in connections:
        try:
            await asyncio.wait_for(ws.send_json(payload), timeout=1.0)
        except Exception as e:
            logger.warning(f"Dropping slow websocket client: {e}")
            dead.append(ws)

    for ws in dead:
        if ws in connections:
            connections.remove(ws)


@router.websocket("/ws/detections/{camera_id}")
async def detection_websocket(websocket: WebSocket, camera_id: str):
    await websocket.accept()
    active_connections.setdefault(camera_id, []).append(websocket)
    logger.info(f"Websocket connected for camera: {camera_id}")

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        logger.info(f"Websocket disconnected for camera: {camera_id}")
    finally:
        if camera_id in active_connections:
            active_connections[camera_id].remove(websocket)