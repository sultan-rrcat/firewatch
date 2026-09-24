# edge/app/services/inference.py
import cv2
import numpy as np
import onnxruntime as ort
import time
import json
import base64
import logging
import os
from enum import Enum, auto
from collections import deque
from confluent_kafka import Producer
from app.core import config

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s] %(message)s",
    handlers=[
        logging.FileHandler(os.path.join(config.LOG_DIR, "inference.log"), encoding="utf-8"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("fire_smoke_inference")


class IncidentState(Enum):
    """Lifecycle states for a local edge incident."""
    IDLE = auto()
    ANALYZING = auto()
    ACTIVE = auto()


class KafkaEventPublisher:
    """
    Handles strictly typed Kafka message contracts to eliminate network spam.
    Replaces the old continuous detection publisher.
    """
    def __init__(self, producer: Producer, camera_id: str):
        self.producer = producer
        self.camera_id = camera_id

    def _delivery_report(self, err, msg):
        if err is not None:
            logger.error(f"Kafka message delivery failed: {err}")

    def send_heartbeat(self, timestamp: float, current_state: str, score: float):
        payload = {
            "type": "heartbeat",
            "camera_id": self.camera_id,
            "timestamp": timestamp,
            "state": current_state,  # NEW: Broadcast current state
            "score": round(score, 2) # NEW: Broadcast current score
        }
        self.producer.produce('suspected_events', value=json.dumps(payload), callback=self._delivery_report)
        self.producer.poll(0)

    def send_confirmed_detection(self, timestamp: float, confidence: float, detections: list, frame: np.ndarray):
        _, buffer = cv2.imencode('.jpg', frame)
        img_b64 = base64.b64encode(buffer).decode('utf-8')
        
        payload = {
            "type": "confirmed_detection",
            "camera_id": self.camera_id,
            "timestamp": timestamp,
            "confidence": confidence,
            "detections": detections,
            "image": img_b64
        }
        self.producer.produce('suspected_events', value=json.dumps(payload), callback=self._delivery_report)
        self.producer.flush() # Ensure this critical message is sent immediately
        logger.info(f"[{self.camera_id}] Published CONFIRMED_DETECTION (Conf: {confidence:.2f})")

    def send_confirmed_clear(self, timestamp: float):
        payload = {
            "type": "confirmed_clear",
            "camera_id": self.camera_id,
            "timestamp": timestamp
        }
        self.producer.produce('suspected_events', value=json.dumps(payload), callback=self._delivery_report)
        self.producer.flush()
        logger.info(f"[{self.camera_id}] Published CONFIRMED_CLEAR")


class InferenceEngine:
    """
    Encapsulates YOLO ONNX inference logic. 
    Strictly responsible for preprocessing, execution, and parsing.
    """
    def __init__(self, model_path: str, conf_threshold: float, class_names: list):
        self.conf_threshold = conf_threshold
        self.class_names = class_names
        try:
            self.session = ort.InferenceSession(model_path, providers=["CPUExecutionProvider"])
            self.input_name = self.session.get_inputs()[0].name
            logger.info(f"ONNX model loaded successfully: {model_path}")
        except Exception as e:
            logger.error(f"Failed to load ONNX model from {model_path}", exc_info=True)
            raise

    def process_frame(self, frame: np.ndarray) -> list:
        """Splits frame into 4 quadrants, runs YOLO on each, and combines detections."""
        # NEW: Convert color ONCE for the entire frame before slicing
        frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        h, w, _ = frame_rgb.shape
        h_half, w_half = h // 2, w // 2
        
        # NEW: Slice the already-converted frame
        quadrants = [
            (frame_rgb[0:h_half, 0:w_half], 0, 0),                 # Top-Left
            (frame_rgb[0:h_half, w_half:w], w_half, 0),            # Top-Right
            (frame_rgb[h_half:h, 0:w_half], 0, h_half),            # Bottom-Left
            (frame_rgb[h_half:h, w_half:w], w_half, h_half)        # Bottom-Right
        ]
        
        scale_x = w_half / 640.0
        scale_y = h_half / 640.0
        
        all_detections = []
        
        for quad_img, off_x, off_y in quadrants:
            # OLD: img = cv2.cvtColor(quad_img, cv2.COLOR_BGR2RGB) <- REMOVED
            img_resized = cv2.resize(quad_img, (640, 640))
            
            # Use in-place operations where possible to save memory allocation
            tensor = img_resized.astype(np.float32)
            tensor /= 255.0 
            tensor = np.transpose(tensor, (2, 0, 1))
            tensor = np.expand_dims(tensor, axis=0)
            
            raw_preds = self.session.run(None, {self.input_name: tensor})[0][0]
            
            quad_detections = self._parse_detections(raw_preds, off_x, off_y, scale_x, scale_y)
            all_detections.extend(quad_detections)
            
        return all_detections

    def _parse_detections(self, pred: np.ndarray, off_x: int, off_y: int, scale_x: float, scale_y: float) -> list:
        results = []
        if len(pred) == 0:
            return results

        pred = pred[pred[:, 4] >= self.conf_threshold]
        
        for cls_id in [0, 1]:
            cls_dets = pred[pred[:, 5] == cls_id]
            if len(cls_dets) == 0:
                continue
            
            # Get the highest confidence detection for this class in this specific quadrant
            best = cls_dets[np.argmax(cls_dets[:, 4])]
            
            # YOLO usually outputs [center_x, center_y, width, height]
            # 1. Scale the 640x640 coords back to quadrant size
            # 2. Add the quadrant offset to map it back to the full 1080p frame
            cx = (float(best[0]) * scale_x) + off_x
            cy = (float(best[1]) * scale_y) + off_y
            w = float(best[2]) * scale_x
            h = float(best[3]) * scale_y
            
            # Note: If your specific ONNX model outputs [x1, y1, x2, y2], you will 
            # need to add 'off_x' to 'w' (which is x2) and 'off_y' to 'h' (which is y2).
            
            results.append({
                "class_id": int(best[5]),
                "class_name": self.class_names[int(best[5])],
                "confidence": float(best[4]),
                "bbox": [cx, cy, w, h]
            })
            
        return results


class WeightedTemporalConsensus:
    """
    Confidence-aware sliding window consensus. 
    Uses a normalized weighted average (0.0 to 1.0) favoring recent frames.
    """
    def __init__(self, window_size: int = 20):
        self.window_size = window_size
        self.history = deque(maxlen=window_size)
        
        # Linear decay weights:
        self.raw_weights = np.linspace(0.95, 1.00, self.window_size).tolist()

    def update(self, max_confidence: float) -> float:
        """Appends the highest confidence in the frame and returns a normalized score (0.0 - 1.0)."""
        self.history.append(max_confidence)
        
        # Align weights with current history size (for initial startup)
        active_weights = self.raw_weights[-len(self.history):]
        weight_sum = sum(active_weights)
        
        if weight_sum == 0:
            return 0.0
            
        # NORMALIZE: Bounds the final score strictly between 0.0 and 1.0
        weighted_score = sum(conf * w for conf, w in zip(self.history, active_weights)) / weight_sum
        return weighted_score


class EdgeIncidentManager:
    """
    Maintains the local incident lifecycle (IDLE -> ANALYZING -> ACTIVE -> CLEARED).
    Drives state transitions based on the weighted consensus score.
    """
    def __init__(self, publisher: KafkaEventPublisher, consensus: WeightedTemporalConsensus):
        self.publisher = publisher
        self.consensus = consensus
        self.state = IncidentState.IDLE
        
        self.activation_threshold = config.CONSENSUS_THRESHOLD
        # FIX: Ensure clear threshold is always significantly lower than activation
        # Requires the score to drop to 25% of the activation threshold to clear.
        self.clear_threshold = max(0.1, self.activation_threshold * 0.25)
        
        self.current_score = 0.0 # Exposed for logging
        
        # Evidence caching during ANALYZING phase
        self.analyzing_frames_collected = 0
        self.best_frame_confidence = 0.0
        self.best_frame_data = None
        self.best_frame_detections = []

    def process_tick(self, frame: np.ndarray, detections: list, timestamp: float):
        # Extract max confidence from current frame's detections
        max_conf = max([d["confidence"] for d in detections], default=0.0)
        self.current_score = self.consensus.update(max_conf)

        if self.state == IncidentState.IDLE:
            if max_conf > 0:
                logger.debug("Initial detection observed. Transitioning IDLE -> ANALYZING.")
                self.state = IncidentState.ANALYZING
                self._reset_evidence()
                self._cache_evidence(frame, detections, max_conf)

        elif self.state == IncidentState.ANALYZING:
            self.analyzing_frames_collected += 1
            self._cache_evidence(frame, detections, max_conf)

            if self.current_score >= self.activation_threshold:
                logger.info(f"Consensus reached ({self.current_score:.2f}). Transitioning ANALYZING -> ACTIVE.")
                self.publisher.send_confirmed_detection(
                    timestamp, self.best_frame_confidence, self.best_frame_detections, self.best_frame_data
                )
                self.state = IncidentState.ACTIVE
                
            elif self.analyzing_frames_collected >= self.consensus.window_size and self.current_score < self.activation_threshold:
                # Window filled but threshold not met -> False alarm
                logger.debug("Analysis window closed without consensus. Returning to IDLE.")
                self.state = IncidentState.IDLE

        elif self.state == IncidentState.ACTIVE:
            if self.current_score <= self.clear_threshold:
                logger.info(f"Fire/Smoke cleared (Score: {self.current_score:.2f} <= {self.clear_threshold:.2f}). Transitioning ACTIVE -> CLEARED -> IDLE.")
                self.publisher.send_confirmed_clear(timestamp)
                self.state = IncidentState.IDLE

    def _cache_evidence(self, frame, detections, max_conf):
        """Keeps the frame with the highest confidence during the analysis window."""
        if max_conf > self.best_frame_confidence:
            self.best_frame_confidence = max_conf
            self.best_frame_data = frame.copy()
            self.best_frame_detections = detections

    def _reset_evidence(self):
        self.analyzing_frames_collected = 0
        self.best_frame_confidence = 0.0
        self.best_frame_data = None
        self.best_frame_detections = []


class FrameProcessor:
    """
    Main orchestration loop tying the video stream, inference engine, 
    consensus, and incident manager together.
    """
    def __init__(self):
        # Initialize dependencies
        producer = Producer(config.producer_config)
        self.publisher = KafkaEventPublisher(producer, config.CAMERA_ID)
        self.engine = InferenceEngine(config.MODEL_PATH, config.CONF_THRESHOLD, config.CLASS_NAMES)
        self.consensus = WeightedTemporalConsensus(window_size=config.CONSENSUS_WINDOW)
        self.incident_manager = EdgeIncidentManager(self.publisher, self.consensus)
        
        self.heartbeat_interval = getattr(config, 'HEARTBEAT_INTERVAL_SECS', 15)
        self.last_heartbeat_time = 0.0

    def run(self, video_source: str = config.VIDEO_SOURCE):
        logger.info(f"Starting FrameProcessor on source: {video_source}")
        cap = cv2.VideoCapture(video_source)
        if not cap.isOpened():
            logger.error(f"Could not open video source: {video_source}")
            return

        frame_count = 0
        start_time = time.perf_counter()

        try:
            while cap.isOpened():
                ret = cap.grab() # Grabs the frame pointer WITHOUT decoding
                if not ret:
                    logger.warning("End of stream or read error.")
                    break
                    
                frame_count += 1
                now = time.time()

                # Handle Stride / Skip Frames BEFORE decoding
                if config.SKIP_FRAME and (frame_count % config.STRIDE != 0):
                    continue
                    
                # Actually decode the frame ONLY if we are going to process it
                ret, frame = cap.retrieve()
                if not ret:
                    continue

                # 1. Inference
                detections = self.engine.process_frame(frame)

                # 2. State Machine Tick
                self.incident_manager.process_tick(frame, detections, now)

                # 3. Heartbeat
                if now - self.last_heartbeat_time >= self.heartbeat_interval:
                    # NEW: Pass state name and score to the heartbeat
                    self.publisher.send_heartbeat(
                        now, 
                        self.incident_manager.state.name, 
                        self.incident_manager.current_score
                    )
                    self.last_heartbeat_time = now

                # Logging (Updated to include consensus score)
                if frame_count % 100 == 0:
                    elapsed = time.perf_counter() - start_time
                    fps = frame_count / elapsed if elapsed > 0 else 0.0
                    logger.info(
                        f"Progress: {frame_count} frames | "
                        f"Avg FPS: {fps:.2f} | "
                        f"State: {self.incident_manager.state.name} | "
                        f"Score: {self.incident_manager.current_score:.2f}"
                    )

        except KeyboardInterrupt:
            logger.info("Process interrupted by user.")
        finally:
            cap.release()
            logger.info("FrameProcessor shut down gracefully.")

if __name__ == "__main__":
    processor = FrameProcessor()
    processor.run()