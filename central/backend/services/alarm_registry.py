# backend/services/alarm_registry.py

from services.alarm_service import CameraAlarmEngine

ACTIVE_ENGINES: dict[str, CameraAlarmEngine] = {}