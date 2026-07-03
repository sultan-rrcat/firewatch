import time
import asyncio
from enum import Enum
from datetime import datetime, UTC
import json
from dataclasses import dataclass, field
from core.logging import setup_logging
from config import (
    CLEAR_AFTER_SECS,
    ESCALATE_AFTER_SECS,
    COOLDOWN_SECONDS,
)
import uuid

logger = setup_logging()

# ─────────────────────────────────────────────
# STAGE 1 — State Machine (Edge-Driven)
# ─────────────────────────────────────────────

class AlarmState(Enum):
    CLEAR        = "clear"
    SUSPECTED    = "suspected"
    VERIFYING    = "verifying"
    CONFIRMED    = "confirmed"
    ACKNOWLEDGED = "acknowledged"
    ESCALATED    = "escalated"
    RESOLVED     = "resolved"

@dataclass
class CameraAlarmEngine:
    camera_id: str
    incident_id: str | None = None
    state: AlarmState = AlarmState.CLEAR
    state_entered_at: float = field(default_factory=time.time)
    last_detected_at: float = 0.0
    last_alert_sent_at: float = 0.0
    acknowledged: bool = False

    def _transition(self, new_state: AlarmState):
        logger.info(f"[{self.camera_id}] {self.state.value} → {new_state.value}")
        self.state = new_state
        self.state_entered_at = time.time()

    def update(
        self, 
        consensus_active: bool, 
        vlm_result: str = None, 
        *, 
        clear_after_secs: float = CLEAR_AFTER_SECS,
        escalate_after_secs: float = ESCALATE_AFTER_SECS
    ) -> AlarmState | None:
        """
        Evaluates transitions based on Edge Kafka messages (consensus_active) 
        and time-based polling.
        """
        now = time.time()
        triggered = None

        if consensus_active:
            self.last_detected_at = now

        time_in_state = now - self.state_entered_at
        time_since_last = now - self.last_detected_at

        # Debug tracing for state machine observability
        logger.debug(
            f"[{self.camera_id}] tick | state={self.state.name} | "
            f"edge_active={consensus_active} | vlm={vlm_result} | "
            f"time_in_state={time_in_state:.1f}s | time_since_last={time_since_last:.1f}s"
        )

        if self.state == AlarmState.CLEAR:
            if consensus_active:
                self.incident_id = str(uuid.uuid4())
                logger.debug(f"[{self.camera_id}] Edge triggered new incident: {self.incident_id}")
                self._transition(AlarmState.SUSPECTED)
                triggered = AlarmState.SUSPECTED

        elif self.state == AlarmState.SUSPECTED:
            # Stays here until external orchestration moves it to VERIFYING
            triggered = AlarmState.SUSPECTED

        elif self.state == AlarmState.VERIFYING:
            if vlm_result == "YES":
                logger.debug(f"[{self.camera_id}] VLM Confirmed hazard.")
                self._transition(AlarmState.CONFIRMED)
                triggered = AlarmState.CONFIRMED
            elif vlm_result == "NO":
                logger.debug(f"[{self.camera_id}] VLM Rejected hazard (False Positive).")
                self._transition(AlarmState.CLEAR)
                triggered = AlarmState.CLEAR
            elif not consensus_active and time_since_last > 5.0:
                logger.debug(f"[{self.camera_id}] Verification timed out without VLM resolution.")
                self._transition(AlarmState.CLEAR)
                triggered = AlarmState.CLEAR

        elif self.state == AlarmState.CONFIRMED:
            if time_since_last > clear_after_secs:
                logger.debug(f"[{self.camera_id}] No edge detections for {clear_after_secs}s. Clearing.")
                self._transition(AlarmState.CLEAR)
                triggered = AlarmState.CLEAR
                
            elif not self.acknowledged and time_in_state > escalate_after_secs:
                logger.debug(f"[{self.camera_id}] Unacknowledged for {escalate_after_secs}s. Escalating.")
                self._transition(AlarmState.ESCALATED)
                triggered = AlarmState.ESCALATED
                
        elif self.state == AlarmState.ACKNOWLEDGED:
            if time_since_last > clear_after_secs:
                logger.debug(f"[{self.camera_id}] Acknowledged incident clear of detections for {clear_after_secs}s. Clearing.")
                self._transition(AlarmState.CLEAR)
                triggered = AlarmState.CLEAR

        elif self.state == AlarmState.ESCALATED:
            # Give escalated fires a heavily extended clear window (e.g., 5x normal clear time)
            # or remove auto-clearing entirely here to force manual resolution.
            extended_clear = clear_after_secs * 5 
            if time_since_last > extended_clear:
                logger.debug(f"[{self.camera_id}] Escalated incident clear of detections for {extended_clear}s. Auto-Clearing.")
                self._transition(AlarmState.CLEAR)
                triggered = AlarmState.CLEAR

        return triggered

# ─────────────────────────────────────────────
# STAGE 2 — Cooldown / Deduplication
# ─────────────────────────────────────────────

def should_dispatch(engine: CameraAlarmEngine, new_state: AlarmState) -> bool:
    cooldown = COOLDOWN_SECONDS.get(new_state.value, 60)
    if cooldown == 0:
        return True
    
    time_since_alert = time.time() - engine.last_alert_sent_at
    allowed = time_since_alert >= cooldown
    
    if not allowed:
        logger.debug(f"[{engine.camera_id}] Dispatch throttled. {time_since_alert:.1f}s < {cooldown}s cooldown for {new_state.value}.")
        
    return allowed

# ─────────────────────────────────────────────
# STAGE 3 — Alarm Dispatcher
# ─────────────────────────────────────────────

@dataclass
class AlarmEvent:
    incident_id: str
    camera_id:  str
    state:      AlarmState
    detections: list[str]
    image_url:  str | None = None
    timestamp:  float = field(default_factory=time.time)

class AlarmDispatcher:
    def __init__(self, broadcast_fn, db_pool):
        self.broadcast = broadcast_fn
        self.db_pool = db_pool

    async def dispatch(self, event: AlarmEvent):
        logger.info(
            f"[ALARM DISPATCH] camera={event.camera_id} "
            f"state={event.state.value} "
            f"incident={event.incident_id}"
        )

        # 1. Broadcast to WebSocket clients
        await self.broadcast(event.camera_id, {
            "type":       "alarm",
            "alarm":      event.state.value,
            "detections": event.detections,
            "timestamp":  event.timestamp,
            "incident_id": event.incident_id,
            "image_url":   event.image_url,
        })
        logger.debug(f"[{event.camera_id}] WS Broadcast completed for state: {event.state.value}")

        # 2. Handle External Notifications
        if event.state == AlarmState.ESCALATED:
            logger.debug(f"[{event.camera_id}] Triggering Escalation Webhooks & SMS.")
            await self._send_sms(event)
            await self._send_webhook(event)
        elif event.state == AlarmState.CONFIRMED:
            logger.debug(f"[{event.camera_id}] Triggering Confirmed Webhooks.")
            await self._send_webhook(event)

        # 3. Persist State
        await self._write_to_db(event)

    async def _send_webhook(self, event: AlarmEvent):
        # TODO: POST to PagerDuty / Slack / Teams
        pass

    async def _send_sms(self, event: AlarmEvent):
        # TODO: Twilio / AWS SNS
        pass

    async def _write_to_db(self, event: AlarmEvent):
        if self.db_pool is None:
            logger.warning("Database pool not initialized. Cannot persist incident.")
            return

        ts = datetime.fromtimestamp(event.timestamp, UTC)
        event_entry = json.dumps({
            "state":      event.state.value,
            "detections": event.detections,
            "image_url":  event.image_url,
            "ts":         ts.isoformat(),
        })

        logger.debug(f"[{event.camera_id}] DB Write: Upserting incident {event.incident_id}")

        async with self.db_pool.acquire() as conn:
            async with conn.transaction():
                if event.state == AlarmState.SUSPECTED:
                    await conn.execute(
                        """
                        INSERT INTO incidents (id, camera_id, status, detections, events, started_at)
                        VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)
                        """,
                        event.incident_id,
                        event.camera_id,
                        event.state.value,
                        json.dumps(event.detections),
                        json.dumps([json.loads(event_entry)]),
                        ts,
                    )
                else:
                    await conn.execute(
                        """
                        UPDATE incidents SET
                            status     = $2,
                            detections = $3::jsonb,
                            events     = events || $4::jsonb,
                            ended_at   = CASE WHEN $2 = 'clear' THEN $5 ELSE ended_at END
                        WHERE id = $1
                        """,
                        event.incident_id,
                        event.state.value,
                        json.dumps(event.detections),
                        json.dumps([json.loads(event_entry)]),
                        ts,
                    )