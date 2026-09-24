# central/backend/services/incident_service.py

import json
import uuid
from datetime import datetime, UTC
from core.logging import setup_logging
import core.db as db

logger = setup_logging()

# In-memory map: { camera_id: incident_id }
_active_incidents: dict[str, str] = {}

class IncidentManager:
    @staticmethod
    async def handle_detection(camera_id: str, detections: list, image_url: str, timestamp: float, broadcast_fn):
        ts = datetime.fromtimestamp(timestamp, UTC)
        event_entry = json.dumps({
            "state": "confirmed",
            "detections": detections,
            "image_url": image_url,
            "ts": ts.isoformat(),
        })

        async with db.db_pool.acquire() as conn:
            # 1. If the edge crashed previously without sending a 'clear', forcefully close the ghost incident.
            if camera_id in _active_incidents:
                old_inc = _active_incidents[camera_id]
                await conn.execute(
                    "UPDATE incidents SET status = 'clear', ended_at = $2 WHERE id = $1 AND status != 'clear'",
                    old_inc, ts
                )
                logger.debug(f"[{camera_id}] Force-cleared ghost incident {old_inc}")

            # 2. Every 'confirmed_detection' payload is guaranteed to be a BRAND NEW fire
            incident_id = str(uuid.uuid4())
            _active_incidents[camera_id] = incident_id
            
            await conn.execute(
                """
                INSERT INTO incidents (id, camera_id, status, detections, events, started_at)
                VALUES ($1, $2, 'confirmed', $3::jsonb, $4::jsonb, $5)
                """,
                incident_id, camera_id, json.dumps(detections), json.dumps([json.loads(event_entry)]), ts
            )
            logger.info(f"[{camera_id}] New incident created: {incident_id}")

        # 3. Broadcast a strictly "confirmed" alarm to the UI
        await broadcast_fn(camera_id, {
            "type": "alarm",
            "alarm": "confirmed",
            "detections": detections,
            "timestamp": timestamp,
            "incident_id": incident_id,
            "image_url": image_url,
        })

    @staticmethod
    async def handle_clear(camera_id: str, timestamp: float, broadcast_fn):
        if camera_id not in _active_incidents:
            return

        incident_id = _active_incidents.pop(camera_id)
        ts = datetime.fromtimestamp(timestamp, UTC)

        async with db.db_pool.acquire() as conn:
            await conn.execute(
                """
                UPDATE incidents SET
                    status = 'clear',
                    ended_at = $2
                WHERE id = $1
                """,
                incident_id, ts
            )
            
        logger.info(f"[{camera_id}] Incident {incident_id} cleared by edge.")

        await broadcast_fn(camera_id, {
            "type": "alarm",
            "alarm": "clear",
            "detections": [],
            "timestamp": timestamp,
            "incident_id": incident_id,
            "image_url": None,
        })

    @staticmethod
    async def escalation_loop(broadcast_fn):
        """Runs forever in the background to escalate ignored fires."""
        import asyncio
        import config
        import time
        
        logger.info("[*] Escalation background loop started.")
        while True:
            await asyncio.sleep(10)
            try:
                async with db.db_pool.acquire() as conn:
                    # Find unacknowledged incidents older than ESCALATE_AFTER_SECS
                    rows = await conn.fetch(
                        f"""
                        SELECT id, camera_id, detections 
                        FROM incidents 
                        WHERE status = 'confirmed' 
                          AND acknowledged = FALSE 
                          AND started_at < NOW() - INTERVAL '{config.ESCALATE_AFTER_SECS} seconds'
                        """
                    )

                    for row in rows:
                        inc_id = str(row["id"])
                        cam_id = str(row["camera_id"])
                        
                        await conn.execute("UPDATE incidents SET status = 'escalated' WHERE id = $1", inc_id)
                        logger.warning(f"[{cam_id}] Auto-escalating incident {inc_id} due to inactivity.")
                        
                        await broadcast_fn(cam_id, {
                            "type": "alarm",
                            "alarm": "escalated",
                            "detections": json.loads(row["detections"]) if isinstance(row["detections"], str) else row["detections"],
                            "timestamp": time.time(),
                            "incident_id": inc_id,
                            "image_url": None,
                        })
            except Exception as e:
                logger.error(f"Error in escalation loop: {e}")
    @staticmethod
    async def handle_heartbeat(camera_id: str, edge_state: str, score: float, timestamp: float, broadcast_fn):
        # 1. Self-Healing: Edge says everything is fine, but backend missed the 'clear' message
        if edge_state in ["IDLE", "ANALYZING"] and camera_id in _active_incidents:
            logger.warning(f"[{camera_id}] State mismatch (Edge: {edge_state}, DB: ACTIVE). Forcing clear.")
            await IncidentManager.handle_clear(camera_id, timestamp, broadcast_fn)
            return

        # 2. State Sync: Edge is ACTIVE. Broadcast to ensure any late-joining UI catches up.
        if edge_state == "ACTIVE" and camera_id in _active_incidents:
            incident_id = _active_incidents[camera_id]
            
            # Send a 'state_sync' event rather than a new 'alarm' so we don't spam the UI's incident log
            await broadcast_fn(camera_id, {
                "type": "state_sync",
                "alarm": "confirmed",
                "incident_id": incident_id,
                "timestamp": timestamp,
                "score": score
            })