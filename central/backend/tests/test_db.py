import uuid
import pytest
import asyncio

from core import db
from services.alarm_service import (
    AlarmDispatcher,
    AlarmEvent,
    AlarmState,
)


@pytest.mark.asyncio
async def test_alarm_event_persisted():
    await db.init_db()

    dispatcher = AlarmDispatcher(
        broadcast_fn=lambda *args, **kwargs: asyncio.sleep(0),
        db_pool=db.db_pool,
    )

    incident_id = str(uuid.uuid4())

    event = AlarmEvent(
        incident_id=incident_id,
        camera_id="camera-test",
        state=AlarmState.SUSPECTED,
        detections=["fire"],
    )

    await dispatcher._write_to_db(event)

    async with db.db_pool.acquire() as conn:
        incident = await conn.fetchrow(
            """
            SELECT *
            FROM incidents
            WHERE id = $1
            """,
            incident_id,
        )

        assert incident is not None
        assert incident["camera_id"] == "camera-test"
        assert incident["status"] == "suspected"

        incident_event = await conn.fetchrow(
            """
            SELECT *
            FROM incident_events
            WHERE incident_id = $1
            """,
            incident_id,
        )

        assert incident_event is not None
        assert incident_event["state"] == "suspected"

        # cleanup
        await conn.execute(
            "DELETE FROM incidents WHERE id = $1",
            incident_id,
        )

    await db.close_db()