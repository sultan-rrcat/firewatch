"""
Unit tests for edge/app/services/inference.py

We test the pure / testable functions directly and use mocks for the
heavy dependencies (ONNX runtime, OpenCV VideoCapture, Kafka Producer).
"""

import json
import time
from collections import deque
from unittest.mock import MagicMock, patch

import numpy as np
import pytest

from app.services.inference import (
    build_alert_message,
    consensus_triggered,
    parse_detections,
    preprocess_frame,
    process_video,
)

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def dummy_frame():
    """Return a small BGR frame (480p)."""
    return np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)


@pytest.fixture
def dummy_pred():
    """
    Simulate a raw ONNX output of shape (N, 6) where columns are:
    x1, y1, x2, y2, confidence, class_id
    """
    return np.array([
        [0.1, 0.2, 0.5, 0.6, 0.85, 0],   # fire
        [0.3, 0.4, 0.7, 0.8, 0.92, 1],   # smoke
        [0.0, 0.0, 0.1, 0.1, 0.30, 0],   # low confidence fire
    ], dtype=np.float32)


# ---------------------------------------------------------------------------
# preprocess_frame
# ---------------------------------------------------------------------------


class TestPreprocessFrame:
    def test_output_shape(self, dummy_frame):
        tensor = preprocess_frame(dummy_frame)
        assert tensor.shape == (1, 3, 640, 640)

    def test_values_normalised(self, dummy_frame):
        tensor = preprocess_frame(dummy_frame)
        assert tensor.min() >= 0.0
        assert tensor.max() <= 1.0

    def test_dtype(self, dummy_frame):
        tensor = preprocess_frame(dummy_frame)
        assert tensor.dtype == np.float32


# ---------------------------------------------------------------------------
# parse_detections
# ---------------------------------------------------------------------------


class TestParseDetections:
    def test_returns_best_per_class(self, dummy_pred):
        results = parse_detections(dummy_pred, 0.5, ["fire", "smoke"])
        assert len(results) == 2
        # fire (class 0) best confidence = 0.85
        assert results[0]["class_name"] == "fire"
        assert results[0]["confidence"] == pytest.approx(0.85, rel=1e-5)
        # smoke (class 1) best confidence = 0.92
        assert results[1]["class_name"] == "smoke"
        assert results[1]["confidence"] == pytest.approx(0.92, rel=1e-5)

    def test_empty_pred(self):
        results = parse_detections(np.empty((0, 6)), 0.5, ["fire", "smoke"])
        assert results == []

    def test_all_below_threshold(self, dummy_pred):
        results = parse_detections(dummy_pred, 0.95, ["fire", "smoke"])
        assert results == []

    def test_bbox_structure(self, dummy_pred):
        results = parse_detections(dummy_pred, 0.5, ["fire", "smoke"])
        for r in results:
            assert "class_id" in r
            assert "class_name" in r
            assert "confidence" in r
            assert "bbox" in r
            assert len(r["bbox"]) == 4


# ---------------------------------------------------------------------------
# consensus_triggered
# ---------------------------------------------------------------------------


class TestConsensusTriggered:
    def test_below_threshold(self):
        w = deque([True, False, True, False, False], maxlen=10)
        assert consensus_triggered(w, 3) is False

    def test_at_threshold(self):
        w = deque([True, True, True], maxlen=10)
        assert consensus_triggered(w, 3) is True

    def test_above_threshold(self):
        w = deque([True, True, True, True], maxlen=10)
        assert consensus_triggered(w, 3) is True

    def test_empty_window(self):
        w = deque(maxlen=10)
        assert consensus_triggered(w, 1) is False


# ---------------------------------------------------------------------------
# build_alert_message
# ---------------------------------------------------------------------------


class TestBuildAlertMessage:
    def test_returns_valid_json(self, dummy_frame):
        payload = build_alert_message(
            node_id="test_cam",
            frame_id=42,
            timestamp=1234567890.0,
            detections=[{"class_name": "fire", "confidence": 0.9}],
            frame=dummy_frame,
        )
        data = json.loads(payload)
        assert data["node_id"] == "test_cam"
        assert data["frame_id"] == 42
        assert data["timestamp"] == 1234567890.0
        assert len(data["detections"]) == 1
        assert isinstance(data["image"], str)  # base64 string

    def test_image_is_jpeg_base64(self, dummy_frame):
        payload = build_alert_message(
            node_id="cam", frame_id=1, timestamp=0.0,
            detections=[], frame=dummy_frame,
        )
        data = json.loads(payload)
        # A valid base64 JPEG should start with "/9j/" (magic bytes)
        assert data["image"].startswith("/9j/")


# ---------------------------------------------------------------------------
# process_video  (integration-style with mocks)
# ---------------------------------------------------------------------------


class TestProcessVideo:
    @patch("app.services.inference.cv2.VideoCapture")
    @patch("app.services.inference.ort.InferenceSession")
    def test_loop_terminates_on_no_ret(
        self, mock_session_cls, mock_vc_cls
    ):
        """When cap.read() returns (False, None) immediately, the loop
        should exit cleanly and return zero frames."""
        mock_cap = MagicMock()
        mock_cap.isOpened.return_value = True
        mock_cap.read.return_value = (False, None)
        mock_vc_cls.return_value = mock_cap

        mock_session = MagicMock()
        mock_session_cls.return_value = mock_session

        count, elapsed, fps = process_video(
            video_source="dummy.mp4",
            _session=mock_session,
            _producer=MagicMock(),
        )
        assert count == 0
        assert fps == 0.0

    @patch("app.services.inference.cv2.VideoCapture")
    @patch("app.services.inference.ort.InferenceSession")
    def test_single_frame_no_detection(
        self, mock_session_cls, mock_vc_cls
    ):
        """A single frame with no detection should not produce a Kafka
        message."""
        frame = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)
        mock_cap = MagicMock()
        mock_cap.isOpened.return_value = True
        mock_cap.read.side_effect = [(True, frame), (False, None)]
        mock_vc_cls.return_value = mock_cap

        # Simulate ONNX output with no high-confidence predictions
        mock_session = MagicMock()
        mock_session.get_inputs.return_value = [MagicMock()]
        mock_session.get_inputs.return_value[0].name = "input"
        # shape (1, 0, 6) – no detections
        mock_session.run.return_value = [np.empty((1, 0, 6), dtype=np.float32)]
        mock_session_cls.return_value = mock_session

        mock_producer = MagicMock()

        count, elapsed, fps = process_video(
            video_source="dummy.mp4",
            _session=mock_session,
            _producer=mock_producer,
        )
        assert count == 1
        mock_producer.produce.assert_not_called()

    @patch("app.services.inference.cv2.VideoCapture")
    @patch("app.services.inference.ort.InferenceSession")
    def test_detection_triggers_kafka_message(
        self, mock_session_cls, mock_vc_cls
    ):
        """When consensus is reached, a message should be produced to
        'suspected_events'."""
        frame = np.random.randint(0, 255, (480, 640, 3), dtype=np.uint8)

        mock_cap = MagicMock()
        mock_cap.isOpened.return_value = True
        # Return enough frames to fill the consensus window
        mock_cap.read.side_effect = [(True, frame)] * 15 + [(False, None)]
        mock_vc_cls.return_value = mock_cap

        # Simulate ONNX output with a fire detection (confidence > 0.5)
        det = np.array([[0.1, 0.2, 0.5, 0.6, 0.85, 0]], dtype=np.float32)
        mock_session = MagicMock()
        mock_session.get_inputs.return_value = [MagicMock()]
        mock_session.get_inputs.return_value[0].name = "input"
        mock_session.run.return_value = [np.expand_dims(det, axis=0)]
        mock_session_cls.return_value = mock_session

        mock_producer = MagicMock()

        # Temporarily lower the consensus threshold for the test
        import app.services.inference as inf_mod
        original_threshold = inf_mod.config.CONSENSUS_THRESHOLD
        original_window = inf_mod.config.CONSENSUS_WINDOW
        inf_mod.config.CONSENSUS_THRESHOLD = 3
        inf_mod.config.CONSENSUS_WINDOW = 5

        try:
            count, elapsed, fps = process_video(
                video_source="dummy.mp4",
                _session=mock_session,
                _producer=mock_producer,
            )
        finally:
            inf_mod.config.CONSENSUS_THRESHOLD = original_threshold
            inf_mod.config.CONSENSUS_WINDOW = original_window

        assert count >= 10
        # At least one Kafka produce should have been called
        mock_producer.produce.assert_called()
        # Verify topic name (passed as first positional argument)
        args, kwargs = mock_producer.produce.call_args
        assert args[0] == "suspected_events"
        # Payload should be valid JSON
        payload_str = kwargs["value"]
        data = json.loads(payload_str)
        assert "image" in data
        assert data["detections"][0]["class_name"] == "fire"

