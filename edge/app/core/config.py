# edge/app/core/config.py
from dotenv import load_dotenv
import os

# Load config from .env
load_dotenv()

LOG_DIR = r"./app/logs"

# --- Connection & Paths ---
CAMERA_ID = os.getenv("CAMERA_ID", "edge_cam_01")
KAFKA_BROKER = os.getenv("KAFKA_BROKER", "localhost:9094")

# Using absolute path for testing
VIDEO_SOURCE = r"./app/input/test_fullhd.mp4"
MODEL_PATH = r"./app/models/yolov26n/best.onnx"

# --- Inference Configuration ---
CONF_THRESHOLD = 0.5
STRIDE = 4
SKIP_FRAME = True
CLASS_NAMES = ['fire', 'smoke']

HEARTBEAT_INTERVAL_SECS = 3

# --- Temporal Consensus Config ---
CONSENSUS_WINDOW = 10
CONSENSUS_THRESHOLD = 6
COOLDOWN_SECONDS = 5

# --- Initialize Kafka Producer ---
producer_config = {
    'bootstrap.servers': KAFKA_BROKER,
    'client.id': CAMERA_ID,
    'message.max.bytes': 5242880, # Allow up to 5MB payloads
    'compression.type': 'lz4'
}