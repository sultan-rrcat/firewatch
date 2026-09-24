# backend/routes/settings.py
import config
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["settings"])

class SystemConfigPayload(BaseModel):
    escalate_after_secs: float
    retention_days_limit: int
    storage_warning_gb: float

@router.get("/settings")
async def get_settings():
    return {
        "escalate_after_secs": config.ESCALATE_AFTER_SECS,
        "retention_days_limit": getattr(config, "RETENTION_DAYS_LIMIT", 30),
        "storage_warning_gb": getattr(config, "STORAGE_WARNING_GB", 5.0),
    }

@router.post("/settings")
async def update_settings(payload: SystemConfigPayload):
    config.ESCALATE_AFTER_SECS = payload.escalate_after_secs
    config.RETENTION_DAYS_LIMIT = payload.retention_days_limit
    config.STORAGE_WARNING_GB = payload.storage_warning_gb
    return {"status": "success", "message": "Settings updated in memory."}