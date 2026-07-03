import cv2
import numpy as np
import onnxruntime as ort
import time
import json
import base64
from collections import deque
from confluent_kafka import Producer
from app.core import config
import logging
import os

# Configure logging with more detail
logging.basicConfig(
    level=logging.INFO,  # DEBUG for maximum detail
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
    handlers=[
        logging.FileHandler(os.path.join(config.LOG_DIR, "inference.log"), encoding="utf-8"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("fire_smoke_inference")

# ---------------------------------------------------------------------------
# Pure / Testable Functions
# ---------------------------------------------------------------------------



def preprocess_frame(frame: np.ndarray, target_size: tuple = (640, 640)) -> np.ndarray:
    logger.debug(f"Preprocessing frame of shape {frame.shape} to target size {target_size}")
    img = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    img_resized = cv2.resize(img, target_size)
    tensor = img_resized.astype(np.float32) / 255.0
    tensor = np.transpose(tensor, (2, 0, 1))
    tensor = np.expand_dims(tensor, axis=0)
    logger.debug(f"Preprocessed tensor shape: {tensor.shape}, dtype: {tensor.dtype}")
    return tensor


def parse_detections(pred: np.ndarray, conf_threshold: float, class_names: list) -> list:
    logger.debug(f"Parsing detections: raw shape {pred.shape}, conf_threshold={conf_threshold}")
    results = []
    if len(pred) == 0:
        logger.debug("No predictions received.")
        return results

    pred = pred[pred[:, 4] >= conf_threshold]
    logger.debug(f"Filtered predictions count: {len(pred)}")

    for cls_id in [0, 1]:
        cls_dets = pred[pred[:, 5] == cls_id]
        if len(cls_dets) == 0:
            logger.debug(f"No detections for class {cls_id} ({class_names[cls_id]})")
            continue
        best = cls_dets[np.argmax(cls_dets[:, 4])]
        logger.info(f"Best detection for {class_names[cls_id]}: conf={best[4]:.3f}, bbox={best[:4].tolist()}")
        results.append({
            "class_id": int(best[5]),
            "class_name": class_names[int(best[5])],
            "confidence": float(best[4]),
            "bbox": [float(best[0]), float(best[1]), float(best[2]), float(best[3])]
        })
    return results


def consensus_triggered(
    window: deque,
    threshold: int,
) -> bool:
    """Return True if the sum of True values in the sliding window >= threshold."""
    return sum(window) >= threshold


def build_alert_message(
    node_id: str,
    frame_id: int,
    timestamp: float,
    detections: list,
    frame: np.ndarray,
) -> str:
    """
    Encode the frame as Base64 JPEG and wrap everything in a JSON string
    suitable for the 'suspected_events' Kafka topic.
    """
    _, buffer = cv2.imencode('.jpg', frame)
    img_b64 = base64.b64encode(buffer).decode('utf-8')
    message = {
        "node_id": node_id,
        "frame_id": frame_id,
        "timestamp": timestamp,
        "detections": detections,
        "image": img_b64
    }
    return json.dumps(message)


# ---------------------------------------------------------------------------
# Application state
# ---------------------------------------------------------------------------

model_path = config.MODEL_PATH
video_path = config.VIDEO_SOURCE
conf_threshold = config.CONF_THRESHOLD
skip_frame = config.SKIP_FRAME
stride = config.STRIDE
class_names = config.CLASS_NAMES

producer_config = config.producer_config
producer = Producer(producer_config)

consensus_window = deque(maxlen=config.CONSENSUS_WINDOW)
last_alert_time = 0
HEARTBEAT_INTERVAL = config.HEARTBEAT_INTERVAL_SECS
last_heartbeat_time = 0.0

def build_heartbeat_message(node_id: str, timestamp: float) -> str:
    return json.dumps({
        "type": "heartbeat",
        "node_id": node_id,
        "timestamp": timestamp,
    })


def delivery_report(err, msg):
    """Optional callback to confirm message delivery."""
    if err is not None:
        logger.error(f"Message delivery failed: {err}")


# ---------------------------------------------------------------------------
# Main processing loop
# ---------------------------------------------------------------------------


def process_video(video_source=None, *, _session=None, _producer=None):
    global last_alert_time, consensus_window, last_heartbeat_time
    src = video_source or video_path
    logger.info(f"Starting video processing from source: {src}")

    try:
        session = _session or ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
        logger.info(f"ONNX model loaded: {model_path}")
    except Exception as e:
        logger.error("Failed to load ONNX model", exc_info=True)
        return 0, 0.0, 0.0

    prod = _producer or producer
    input_name = session.get_inputs()[0].name

    cap = cv2.VideoCapture(src)
    if not cap.isOpened():
        logger.error(f"Could not open video source: {src}")
        return 0, 0.0, 0.0

    frame_count = 0
    start_time = time.perf_counter()

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            logger.warning("End of video stream or read error.")
            break
        frame_count += 1
        logger.debug(f"Processing frame {frame_count}")

        if skip_frame and (frame_count % stride != 0):
            logger.debug(f"Skipping frame {frame_count} due to stride={stride}")
            continue

        input_tensor = preprocess_frame(frame)
        try:
            raw_preds = session.run(None, {input_name: input_tensor})[0][0]
            logger.debug(f"Inference output shape: {raw_preds.shape}")
        except Exception as e:
            logger.error(f"Inference failed at frame {frame_count}", exc_info=True)
            continue

        results = parse_detections(raw_preds, conf_threshold, class_names)
        detected_this_frame = len(results) > 0
        consensus_window.append(detected_this_frame)
        logger.debug(f"Consensus window: {list(consensus_window)}")
        
        now = time.time()

        if now - last_heartbeat_time >= HEARTBEAT_INTERVAL:
            try:
                prod.produce('suspected_events', value=build_heartbeat_message(config.CAMERA_ID, now), callback=delivery_report)
                prod.flush()
                last_heartbeat_time = now
                logger.debug("Heartbeat sent.")
            except Exception:
                logger.error("Heartbeat produce failed", exc_info=True)

        if consensus_triggered(consensus_window, config.CONSENSUS_THRESHOLD):        
            now = time.time()
            if now - last_alert_time > config.COOLDOWN_SECONDS:
                logger.info(f"ALERT TRIGGERED at frame {frame_count}, detections={results}")
                payload = build_alert_message(config.CAMERA_ID, frame_count, now, results, frame)
                try:
                    prod.produce('suspected_events', value=payload, callback=delivery_report)
                    prod.flush()
                    last_alert_time = now
                    logger.info("Alert message successfully sent to Kafka.")
                except Exception as e:
                    logger.error("Kafka produce failed", exc_info=True)
            else:
                logger.debug(f"Alert suppressed due to cooldown ({now - last_alert_time:.2f}s since last alert)")

        if frame_count % 100 == 0:
            elapsed = time.perf_counter() - start_time
            fps = frame_count / elapsed if elapsed > 0 else 0.0
            logger.info(f"Progress: {frame_count} frames processed, avg FPS={fps:.2f}")

    elapsed = time.perf_counter() - start_time
    fps = frame_count / elapsed if elapsed > 0 else 0.0
    cap.release()

    logger.info("--- Summary ---")
    logger.info(f"Frames processed: {frame_count}")
    logger.info(f"Elapsed time    : {elapsed:.2f} sec")
    logger.info(f"Average FPS     : {fps:.2f}")
    
    return frame_count, elapsed, fps
# ---- CLI entry point ----
if __name__ == "__main__":
    process_video()