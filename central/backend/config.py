# central/backend/config.py

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

UPLOAD_DIR = BASE_DIR / "uploads"
INCIDENT_IMAGES_DIR = BASE_DIR / "incident_images"

# --- Kafka / Edge Ingestion Config ---
KAFKA_BROKER_URL = os.getenv("KAFKA_BROKER_URL", "localhost:9094")
KAFKA_TOPIC = "suspected_events" # Kept the same to match the edge publisher
KAFKA_CONSUMER_GROUP = "firewatch-central"

# --- Central Alarm & Monitoring Config ---
# Edge handles Confirm/Clear logic natively. 
# Central only handles human escalation timing.
ESCALATE_AFTER_SECS = 15.0

# Time before the dashboard marks an edge node as offline (missed heartbeats)
EDGE_OFFLINE_AFTER_SECS = 5

# settings menu
RETENTION_DAYS_LIMIT = 1

# --- Security / JWT Auth ---
# In production, move this to your .env and load from an environment variable!
SECRET_KEY = os.getenv("SECRET_KEY", "your-super-secret-development-key")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 # 1 day