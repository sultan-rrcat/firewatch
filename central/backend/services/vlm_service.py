# backend/services/vlm_service.py
"""
VLM (MiniCPM-V) fire/smoke verification.

Extracted from the original inline implementation in routes/upload.py so it
can be shared by both the live-video pipeline (LiveVideoProcessor) and the
Kafka-driven edge ingestion pipeline (services/kafka_consumer.py).

Synchronous by design: both callers already run this off the main event
loop (a dedicated thread), so there's nothing to gain from async here.
"""

import time
import base64
import requests
import cv2
import numpy as np

from config import VLM_SERVER_PORT
from core.logging import setup_logging

logger = setup_logging()

VLM_PROMPT = (
    "You are a highly accurate early warning system for fire and smoke "
    "detection. Your strict objective is to eliminate false positives. "
    "You must ignore harmless elements like fog, steam, clouds, dust, "
    "reflections, and bright artificial lights. Is there a genuine, active "
    "fire or real smoke hazard in this image? Answer with exactly 'yes' or "
    "'no' only."
)


def verify_frame(frame: np.ndarray, *, source_id: str = "unknown") -> str:
    """
    Encode a BGR frame as JPEG and ask the local llama-server VLM sidecar
    whether it shows a genuine fire/smoke hazard.

    Returns "YES", "NO", or "UNKNOWN" (network/parse failure — caller should
    treat this as "not confirmed" rather than a confident negative).
    """
    t_start = time.perf_counter()
    logger.info(f"[{source_id}] starting VLM verification via API...")

    try:
        ret, buffer = cv2.imencode(".jpg", frame)
        if not ret:
            raise ValueError("Failed to encode frame to JPEG")
        b64_image = base64.b64encode(buffer).decode("utf-8")

        payload = {
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": VLM_PROMPT},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{b64_image}"},
                        },
                    ],
                }
            ],
            "temperature": 0.0,
            # See note in original implementation: the chat template can emit
            # a few role/formatting tokens before the visible yes/no token,
            # so budget generously to avoid truncating to an empty string.
            "max_tokens": 20,
        }

        response = requests.post(
            f"http://127.0.0.1:{VLM_SERVER_PORT}/v1/chat/completions",
            json=payload,
            timeout=15,
        )
        response.raise_for_status()
        data = response.json()

        choice = (data.get("choices") or [{}])[0]
        raw_content = choice.get("message", {}).get("content", "")
        actual_response = raw_content.strip().lower()

        if not actual_response:
            logger.warning(
                f"[{source_id}] VLM returned empty content. Full response: {data}"
            )
            return "UNKNOWN"

        logger.info(f"[{source_id}] VLM raw API output: {actual_response}")

        if "yes" in actual_response:
            return "YES"
        elif "no" in actual_response:
            return "NO"
        else:
            logger.warning(
                f"[{source_id}] VLM response not parseable as yes/no: {actual_response!r}"
            )
            return "UNKNOWN"

    except requests.exceptions.Timeout as e:
        logger.error(f"[{source_id}] VLM API request timed out: {e}")
        return "UNKNOWN"
    except requests.exceptions.RequestException as e:
        logger.error(f"[{source_id}] VLM API request failed: {e}")
        return "UNKNOWN"
    except Exception as e:
        logger.exception(f"[{source_id}] VLM verification flow broken: {e}")
        return "UNKNOWN"
    finally:
        elapsed_ms = (time.perf_counter() - t_start) * 1000
        logger.info(f"[{source_id}] VLM verification total time: {elapsed_ms:.1f} ms")