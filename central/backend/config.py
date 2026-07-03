# central/backend/config.py

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

UPLOAD_DIR = BASE_DIR / "uploads"
INCIDENT_IMAGES_DIR = BASE_DIR / "incident_images"

# --- Kafka / Edge Ingestion Config ---

KAFKA_BROKER_URL = os.getenv("KAFKA_BROKER_URL", "localhost:9094")
KAFKA_TOPIC = "suspected_events"
KAFKA_CONSUMER_GROUP = "firewatch-central"

# --- Alarm Engine Config ---

VLM_MODEL_PATH = BASE_DIR / "external" / "minicpm" / "MiniCPM-V-4_6-Q4_K_M.gguf"
VLM_MMPROJ_PATH = BASE_DIR / "external" / "minicpm" / "mmproj-model-f16.gguf"

# --- VLM Server Config ---
LLAMA_SERVER_PATH = BASE_DIR / "external" / "llama-cli-linux" / "llama-server" 
# LLAMA_SERVER_PATH = BASE_DIR / "external" / "llama-cli-win" / "llama-server.exe" 
VLM_SERVER_PORT = 8081

# Stage 4: State Machine
CONFIRM_AFTER_SECS = 5.0
CLEAR_AFTER_SECS = 60.0
ESCALATE_AFTER_SECS = 15.0

# Stage 5: Cooldown
COOLDOWN_SECONDS = {
    "confirmed": 60,
    "escalated": 120,
    "clear": 0,
}

EDGE_OFFLINE_AFTER_SECS = 150.0

# In production, move this to your config.py and load from an environment variable!
SECRET_KEY = "your-super-secret-development-key" 
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 # 1 day