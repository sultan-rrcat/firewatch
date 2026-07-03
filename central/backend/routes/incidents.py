# backend/routes/incidents.py
import json
from uuid import UUID
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import JSONResponse
import core.db as db
from core.security import get_current_user
from services.alarm_registry import ACTIVE_ENGINES
from services.alarm_service import AlarmState
from services.ws_manager import broadcast_detections
import time

router = APIRouter()


def serialize_row(row_dict: dict) -> dict:
    """Convert asyncpg types that json.dumps can't handle."""
    for key, val in row_dict.items():
        if isinstance(val, UUID):
            row_dict[key] = str(val)
        elif isinstance(val, datetime):
            row_dict[key] = val.isoformat()
    return row_dict


@router.get("/incidents/summary")
async def get_summary():
    """Summary stats for the cards."""
    async with db.db_pool.acquire() as conn:
        row = await conn.fetchrow("""
            SELECT
                COUNT(*)                                            AS total,
                COUNT(*) FILTER (WHERE events @> '[{"state": "confirmed"}]') AS confirmed,
                COUNT(*) FILTER (WHERE events @> '[{"state": "escalated"}]') AS escalated,
                MAX(started_at)                                     AS last_alarm
            FROM incidents
            """)
    return {
        "total": row["total"],
        "confirmed": row["confirmed"],
        "escalated": row["escalated"],
        "last_alarm": row["last_alarm"].isoformat() if row["last_alarm"] else None,
    }


@router.get("/incidents")
async def list_incidents(limit: int = 10, offset: int = 0):
    async with db.db_pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT 
                i.id, 
                i.camera_id,
                c.name AS camera_name,
                c.location AS camera_location,
                i.status, 
                i.detections, 
                i.events, 
                i.started_at, 
                i.ended_at,
                i.acknowledged,
                i.acknowledged_by,
                i.acknowledged_at
            FROM incidents i
            JOIN cameras c ON i.camera_id = c.id
            ORDER BY i.started_at DESC
            LIMIT $1 OFFSET $2
            """,
            limit,
            offset,
        )
        total = await conn.fetchval("SELECT COUNT(*) FROM incidents")

    parsed_rows = []
    for r in rows:
        row_dict = serialize_row(dict(r))

        if isinstance(row_dict.get("detections"), str):
            row_dict["detections"] = json.loads(row_dict["detections"])
        else:
            row_dict["detections"] = row_dict.get("detections") or []

        if isinstance(row_dict.get("events"), str):
            row_dict["events"] = json.loads(row_dict["events"])
        else:
            row_dict["events"] = row_dict.get("events") or []

        parsed_rows.append(row_dict)

    response = JSONResponse(content=parsed_rows)
    response.headers["X-Total-Count"] = str(total)
    return response


@router.get("/incidents/{incident_id}")
async def get_incident(incident_id: str):
    async with db.db_pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT i.*, c.name AS camera_name, c.location AS camera_location 
            FROM incidents i
            JOIN cameras c ON i.camera_id = c.id
            WHERE i.id = $1::uuid
            """,
            incident_id,
        )

    if not row:
        raise HTTPException(status_code=404, detail="Incident not found")

    row_dict = serialize_row(dict(row))

    if isinstance(row_dict.get("detections"), str):
        row_dict["detections"] = json.loads(row_dict["detections"])
    if isinstance(row_dict.get("events"), str):
        row_dict["events"] = json.loads(row_dict["events"])

    return row_dict


@router.post("/incidents/{incident_id}/acknowledge")
async def acknowledge_incident(
    incident_id: str, current_user: dict = Depends(get_current_user)
):
    async with db.db_pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT camera_id
            FROM incidents
            WHERE id = $1::uuid
            """,
            incident_id,
        )
        if not row:
            raise HTTPException(404, "Incident not found")

        await conn.execute(
            """
            UPDATE incidents
            SET
                acknowledged = TRUE,
                acknowledged_by = $2,
                acknowledged_at = NOW(),
                status = 'acknowledged'
            WHERE id = $1::uuid
            """,
            incident_id,
            current_user["email"],
        )

    camera_id = str(row["camera_id"])
    engine = ACTIVE_ENGINES.get(camera_id)

    if engine:
        engine.acknowledged = True
        engine._transition(AlarmState.ACKNOWLEDGED)
        
        
        # Instantly update all connected browser tabs
        import asyncio
        loop = asyncio.get_running_loop()
        asyncio.run_coroutine_threadsafe(
            broadcast_detections(camera_id, {
                "type": "alarm",
                "alarm": AlarmState.ACKNOWLEDGED.value,
                "detections": [],
                "timestamp": time.time(),
                "incident_id": incident_id
            }),
            loop
        )

    return {"status": "success"}
