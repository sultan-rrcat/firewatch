import pytest
import numpy as np
from unittest.mock import Mock

# Adjust these imports based on your exact file structure
from app.services.inference import (
    WeightedTemporalConsensus,
    EdgeIncidentManager,
    IncidentState,
    KafkaEventPublisher,
)

# ---------------------------------------------------------------------------
# Tests for WeightedTemporalConsensus
# ---------------------------------------------------------------------------

def test_consensus_weights_recent_frames_higher():
    """Ensure that a recent high confidence score yields a higher total than an older one."""
    consensus = WeightedTemporalConsensus(window_size=5)
    # Weights for window of 5 are linspace(0.95, 1.0, 5), favoring recent frames

    # Scenario A: High confidence at the START (oldest)
    consensus.update(0.9)  # Oldest
    consensus.update(0.1)
    consensus.update(0.1)
    consensus.update(0.1)
    score_a = consensus.update(0.1) # Newest

    # Reset
    consensus = WeightedTemporalConsensus(window_size=5)

    # Scenario B: High confidence at the END (newest)
    consensus.update(0.1)  # Oldest
    consensus.update(0.1)
    consensus.update(0.1)
    consensus.update(0.1)
    score_b = consensus.update(0.9) # Newest

    assert score_b > score_a, "Recent high confidence should weigh more than old high confidence"


def test_consensus_partial_window():
    """Ensure the consensus math works even if the window isn't fully populated yet."""
    consensus = WeightedTemporalConsensus(window_size=20)
    
    # Send 3 frames of 1.0 confidence
    score_1 = consensus.update(1.0)
    score_2 = consensus.update(1.0)
    score_3 = consensus.update(1.0)

    # Because weights are aligned to the end, the weights used will be [0.9, 0.95, 1.0]
    # Sum should be strictly greater than 0, and increasing.
    assert score_1 > 0
    assert score_3 > score_1


# ---------------------------------------------------------------------------
# Tests for EdgeIncidentManager
# ---------------------------------------------------------------------------

@pytest.fixture
def mock_publisher():
    """Provides a mocked KafkaEventPublisher to prevent actual network calls."""
    return Mock(spec=KafkaEventPublisher)


@pytest.fixture
def incident_manager(mock_publisher):
    """Provides a fresh EdgeIncidentManager for each test."""
    # Use a small window for easier math in tests
    consensus = WeightedTemporalConsensus(window_size=5)
    manager = EdgeIncidentManager(publisher=mock_publisher, consensus=consensus)
    # Override activation threshold for predictable testing
    manager.activation_threshold = 2.0 
    manager.clear_threshold = 0.5
    return manager


def test_manager_idle_to_analyzing(incident_manager, mock_publisher):
    """Detecting any confidence > 0 should shift state from IDLE to ANALYZING."""
    assert incident_manager.state == IncidentState.IDLE
    
    # Provide a dummy frame, dummy detections, and timestamp
    dummy_frame = np.zeros((10, 10, 3), dtype=np.uint8)
    detections = [{"confidence": 0.4}]
    
    incident_manager.process_tick(dummy_frame, detections, timestamp=100.0)
    
    assert incident_manager.state == IncidentState.ANALYZING
    assert incident_manager.best_frame_confidence == 0.4


def test_manager_analyzing_to_active(incident_manager, mock_publisher):
    """Consensus score exceeding activation threshold should trigger ACTIVE and publish event."""
    dummy_frame = np.zeros((10, 10, 3), dtype=np.uint8)
    
    # 1. Trigger into ANALYZING
    incident_manager.process_tick(dummy_frame, [{"confidence": 0.5}], 100.0)
    
    # 2. Pump high confidence to exceed activation_threshold (2.0)
    incident_manager.process_tick(dummy_frame, [{"confidence": 0.9}], 101.0)
    incident_manager.process_tick(dummy_frame, [{"confidence": 0.9}], 102.0)
    incident_manager.process_tick(dummy_frame, [{"confidence": 0.9}], 103.0)
    
    assert incident_manager.state == IncidentState.ACTIVE
    mock_publisher.send_confirmed_detection.assert_called_once()


def test_manager_analyzing_to_idle_false_alarm(incident_manager, mock_publisher):
    """If the window fills but the threshold is never met, it should abort back to IDLE."""
    dummy_frame = np.zeros((10, 10, 3), dtype=np.uint8)
    
    # 1. Trigger into ANALYZING with a weak signal
    incident_manager.process_tick(dummy_frame, [{"confidence": 0.2}], 100.0)
    assert incident_manager.state == IncidentState.ANALYZING
    
    # 2. Fill the rest of the 5-frame window with zeroes (false alarm disappeared)
    for i in range(1, 5):
        incident_manager.process_tick(dummy_frame, [{"confidence": 0.0}], 100.0 + i)
        
    assert incident_manager.state == IncidentState.IDLE
    mock_publisher.send_confirmed_detection.assert_not_called()


def test_manager_active_to_cleared(incident_manager, mock_publisher):
    """When confidence drops below the clear threshold, it should publish clear and return to IDLE."""
    dummy_frame = np.zeros((10, 10, 3), dtype=np.uint8)
    
    # Force state to ACTIVE for this test
    incident_manager.state = IncidentState.ACTIVE
    incident_manager.consensus.update(0.9) # Give it some initial score
    
    # Simulate fire disappearing (sending zeroes)
    for i in range(10):
        incident_manager.process_tick(dummy_frame, [{"confidence": 0.0}], 100.0 + i)
        
    # State should eventually return to IDLE after clearing
    assert incident_manager.state == IncidentState.IDLE
    
    # Ensure the clear event was published exactly once
    mock_publisher.send_confirmed_clear.assert_called_once()