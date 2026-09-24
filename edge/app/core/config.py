from dotenv import load_dotenv
import os

# Load config from .env
load_dotenv()

LOG_DIR = os.getenv("LOG_DIR", "./app/logs")

# --- Connection & Paths ---
CAMERA_ID = os.getenv("CAMERA_ID", "edge_cam_01")
KAFKA_BROKER = os.getenv("KAFKA_BROKER", "localhost:9094")

VIDEO_SOURCE = os.getenv("VIDEO_SOURCE", "./app/input/test_fullhd.mp4")
MODEL_PATH = os.getenv("MODEL_PATH", "./app/models/yolov26n/best.onnx")

# --- Inference Configuration ---
CONF_THRESHOLD = float(os.getenv("CONF_THRESHOLD", "0.55"))
STRIDE = int(os.getenv("STRIDE", "4"))
SKIP_FRAME = os.getenv("SKIP_FRAME", "true").lower() == "true"

CLASS_NAMES = os.getenv("CLASS_NAMES", "fire,smoke").split(",")

HEARTBEAT_INTERVAL_SECS = int(os.getenv("HEARTBEAT_INTERVAL_SECS", "3"))

# --- Temporal Consensus Config ---
CONSENSUS_WINDOW = int(os.getenv("CONSENSUS_WINDOW", "10"))
CONSENSUS_THRESHOLD = float(os.getenv("CONSENSUS_THRESHOLD", "0.6"))

# --- Kafka Producer Configuration ---
MESSAGE_MAX_BYTES = int(os.getenv("MESSAGE_MAX_BYTES", "5242880"))
COMPRESSION_TYPE = os.getenv("COMPRESSION_TYPE", "lz4")

producer_config = {
    "bootstrap.servers": KAFKA_BROKER,
    "client.id": CAMERA_ID,
    "message.max.bytes": MESSAGE_MAX_BYTES,
    "compression.type": COMPRESSION_TYPE,
}