# backend/routes/edge.py
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

import core.db as db
from core.security import get_current_user
from core.logging import setup_logging
from services.alarm_registry import ACTIVE_ENGINES
import config

logger = setup_logging()
router = APIRouter(prefix="/edge", tags=["edge"])


class EdgeRegisterRequest(BaseModel):
    node_id: str   # must match an existing cameras.id (type='edge')
    ip: str


def _is_online(last_seen_at: datetime | None) -> bool:
    if last_seen_at is None:
        return False
    now = datetime.now(timezone.utc)
    return (now - last_seen_at) < timedelta(seconds=config.EDGE_OFFLINE_AFTER_SECS)


@router.post("/register")
async def register_edge_node(payload: EdgeRegisterRequest):
    """
    Called by the edge device itself on boot (and periodically as a
    heartbeat). The camera row must already exist — created via the
    dashboard "Add Camera" flow with type=edge — and node_id is the
    CAMERA_ID configured in the Pi's .env, which must equal that row's id.
    """
    async with db.db_pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            UPDATE cameras
            SET edge_ip = $2, last_seen_at = NOW()
            WHERE id = $1::uuid
            RETURNING id
            """,
            payload.node_id,
            payload.ip,
        )

    if not row:
        raise HTTPException(
            status_code=404,
            detail="No edge camera with this ID. Create it in the dashboard first and use its ID as CAMERA_ID.",
        )

    logger.info(f"[Edge] Registered/heartbeat: {payload.node_id} @ {payload.ip}")
    return {"status": "success", "node_id": payload.node_id}


@router.get("/")
async def list_edge_nodes(user: dict = Depends(get_current_user)):
    async with db.db_pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT id, name, location, edge_ip, last_seen_at FROM cameras ORDER BY name ASC"
        )

    return [
        {
            "id": str(r["id"]),
            "name": r["name"],
            "location": r["location"],
            "edge_ip": r["edge_ip"],
            "last_seen_at": r["last_seen_at"].isoformat() if r["last_seen_at"] else None,
            "online": _is_online(r["last_seen_at"]),
        }
        for r in rows
    ]


@router.delete("/{camera_id}")
async def forget_edge_node(camera_id: str, user: dict = Depends(get_current_user)):
    """
    Clears presence info (marks offline) — does NOT delete the camera row
    or its incident history. Deleting the camera itself stays in cameras.py.
    """
    async with db.db_pool.acquire() as conn:
        row = await conn.fetchrow(
            "UPDATE cameras SET edge_ip = NULL, last_seen_at = NULL WHERE id = $1::uuid RETURNING id",
            camera_id,
        )

    if not row:
        raise HTTPException(status_code=404, detail="Edge camera not found.")

    ACTIVE_ENGINES.pop(camera_id, None)
    logger.info(f"[Edge] Forgot node {camera_id}")
    return {"status": "success"}