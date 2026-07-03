# backend/routes/settings.py
import config
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["settings"])

class SystemConfigPayload(BaseModel):
    # State Machine Timings
    confirm_after_secs: float
    clear_after_secs: float
    escalate_after_secs: float
    
    # Cooldown Overrides
    cooldown_confirmed_secs: int
    cooldown_escalated_secs: int
    
    # Data Retention & Storage
    retention_days_limit: int
    storage_warning_gb: float

@router.get("/settings")
async def get_settings():
    return {
        "confirm_after_secs": config.CONFIRM_AFTER_SECS,
        "clear_after_secs": config.CLEAR_AFTER_SECS,
        "escalate_after_secs": config.ESCALATE_AFTER_SECS,
        
        "cooldown_confirmed_secs": config.COOLDOWN_SECONDS.get("confirmed", 60),
        "cooldown_escalated_secs": config.COOLDOWN_SECONDS.get("escalated", 120),
        
        # Defaulting to 30 days and 5GB if they aren't explicitly in config.py yet
        "retention_days_limit": getattr(config, "RETENTION_DAYS_LIMIT", 30),
        "storage_warning_gb": getattr(config, "STORAGE_WARNING_GB", 5.0),
    }

@router.post("/settings")
async def update_settings(payload: SystemConfigPayload):
    # Core State Machine
    config.CONFIRM_AFTER_SECS = payload.confirm_after_secs
    config.CLEAR_AFTER_SECS = payload.clear_after_secs
    config.ESCALATE_AFTER_SECS = payload.escalate_after_secs
    
    # Cooldown Updates
    config.COOLDOWN_SECONDS["confirmed"] = payload.cooldown_confirmed_secs
    config.COOLDOWN_SECONDS["escalated"] = payload.cooldown_escalated_secs
    
    # Retention Updates
    config.RETENTION_DAYS_LIMIT = payload.retention_days_limit
    config.STORAGE_WARNING_GB = payload.storage_warning_gb
    
    return {"status": "success", "message": "Settings updated in memory."}