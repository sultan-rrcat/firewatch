from services.alarm_service import TemporalConsensus
from config import CONSENSUS_REQUIRED_HITS

def test_consensus_reaches_threshold():
    tc = TemporalConsensus()

    result = False

    for _ in range(CONSENSUS_REQUIRED_HITS):
        result = tc.update("fire", True)

    assert result is True