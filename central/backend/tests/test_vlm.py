"""
test_llama_cli.py
=================
Focused tests for the llama-cli subprocess call inside _run_vlm_verification().

These tests call the REAL subprocess.run (no mocking) so you can see exactly
what is failing — wrong path, bad flags, parse error, Windows-only flag, etc.

Each test is a standalone diagnostic. Run them one at a time with -v and -s
so you see the full stdout/stderr from llama-cli:

    pip install pytest numpy opencv-python-headless
    pytest test_llama_cli.py -v -s

If llama-cli is not installed yet, tests in Section 1 will tell you clearly
what is wrong with the environment before you even get to model tests.
"""

import os
import sys
import subprocess
import tempfile
import time
import textwrap
import numpy as np
import cv2
import pytest

# ---------------------------------------------------------------------------
# Pull the same config values your production code uses
# ---------------------------------------------------------------------------
from config import LLAMA_CLI_PATH, VLM_MODEL_PATH, VLM_MMPROJ_PATH


# ╔══════════════════════════════════════════════════════════════════════════╗
# SECTION 1 — Environment / path checks
# These run instantly and tell you if the problem is before llama-cli even
# starts. Fix these first before debugging model output.
# ╚══════════════════════════════════════════════════════════════════════════╝

class TestEnvironment:

    def test_llama_cli_binary_exists(self):
        """The binary path from config must point to a real file."""
        assert os.path.isfile(LLAMA_CLI_PATH), (
            f"\n\nllama-cli not found at: {LLAMA_CLI_PATH}\n"
            f"Fix: update LLAMA_CLI_PATH in your config, or install llama.cpp."
        )

    def test_llama_cli_is_executable(self):
        """The binary must be executable (not just present)."""
        assert os.access(LLAMA_CLI_PATH, os.X_OK), (
            f"\n\nllama-cli exists but is not executable: {LLAMA_CLI_PATH}\n"
            f"Fix (Linux/Mac): chmod +x {LLAMA_CLI_PATH}"
        )

    def test_vlm_model_file_exists(self):
        """The main model weights file (.gguf) must exist."""
        assert os.path.isfile(VLM_MODEL_PATH), (
            f"\n\nVLM model not found at: {VLM_MODEL_PATH}\n"
            f"Fix: update VLM_MODEL_PATH in your config."
        )

    def test_mmproj_file_exists(self):
        """The multimodal projector file must exist."""
        assert os.path.isfile(VLM_MMPROJ_PATH), (
            f"\n\nmmproj file not found at: {VLM_MMPROJ_PATH}\n"
            f"Fix: update VLM_MMPROJ_PATH in your config."
        )

    def test_create_no_window_flag_is_safe(self):
        """
        subprocess.CREATE_NO_WINDOW is Windows-only.
        On Linux/Mac it does not exist, so your production code will crash
        with NameError before llama-cli even runs.

        FAILING HERE means you need to guard the flag like this in upload.py:

            extra = {"creationflags": subprocess.CREATE_NO_WINDOW} if sys.platform == "win32" else {}
            result = subprocess.run(cmd, ..., **extra)
        """
        if sys.platform != "win32":
            assert not hasattr(subprocess, "CREATE_NO_WINDOW"), (
                "Unexpected: CREATE_NO_WINDOW exists on non-Windows platform."
            )
            pytest.skip(
                "CREATE_NO_WINDOW does not exist on this platform — "
                "your production code will raise NameError here on Linux/Mac. "
                "See docstring for the fix."
            )

    def test_llama_cli_version(self, capsys):
        """
        Run llama-cli --version so you can see exactly which build you have.
        Not a pass/fail test — just prints useful diagnostic info.
        """
        result = subprocess.run(
            [LLAMA_CLI_PATH, "--version"],
            capture_output=True, text=True, timeout=10
        )
        print(f"\nllama-cli --version stdout: {result.stdout.strip()}")
        print(f"llama-cli --version stderr: {result.stderr.strip()}")
        print(f"Return code: {result.returncode}")
        # We don't assert — just want to see the output with -s


# ╔══════════════════════════════════════════════════════════════════════════╗
# SECTION 2 — Temp image creation (what happens before subprocess starts)
# ╚══════════════════════════════════════════════════════════════════════════╝

class TestTempImageCreation:
    """
    _run_vlm_verification() writes a frame to a .png tempfile before calling
    llama-cli. These tests make sure that step works correctly in isolation.
    """

    def test_can_create_and_write_temp_png(self):
        """cv2.imwrite must successfully write a numpy frame to a temp PNG."""
        fd, path = tempfile.mkstemp(suffix=".png")
        os.close(fd)
        try:
            frame = np.zeros((480, 640, 3), dtype=np.uint8)
            # Draw a red rectangle so the image isn't all black
            cv2.rectangle(frame, (100, 100), (300, 300), (0, 0, 255), -1)

            success = cv2.imwrite(path, frame)
            assert success, f"cv2.imwrite returned False — could not write to {path}"
            assert os.path.getsize(path) > 0, "Written PNG is empty (0 bytes)"
        finally:
            os.remove(path)

    def test_temp_file_is_deleted_after_use(self):
        """
        Mirrors the finally: block in _run_vlm_verification().
        The temp file must be cleaned up even if something goes wrong.
        """
        fd, path = tempfile.mkstemp(suffix=".png")
        os.close(fd)
        cv2.imwrite(path, np.zeros((10, 10, 3), dtype=np.uint8))
        assert os.path.exists(path)

        os.remove(path)
        assert not os.path.exists(path), "Temp file was not deleted"


# ╔══════════════════════════════════════════════════════════════════════════╗
# SECTION 3 — The real subprocess.run call (skipped if binary missing)
# These tests call llama-cli for real. They are slow (seconds to minutes).
# Run them with -s to see the full output.
# ╚══════════════════════════════════════════════════════════════════════════╝

# This marker skips the whole section if any path is missing, giving a clear
# message instead of a confusing FileNotFoundError deep in the test.
needs_llama = pytest.mark.skipif(
    not (
        os.path.isfile(LLAMA_CLI_PATH)
        and os.path.isfile(VLM_MODEL_PATH)
        and os.path.isfile(VLM_MMPROJ_PATH)
    ),
    reason=(
        "Skipping real-subprocess tests: one or more paths are missing "
        "(LLAMA_CLI_PATH / VLM_MODEL_PATH / VLM_MMPROJ_PATH). "
        "Fix Section 1 failures first."
    )
)

# Cross-platform flags — the fix for the CREATE_NO_WINDOW crash
SUBPROCESS_EXTRA = (
    {"creationflags": subprocess.CREATE_NO_WINDOW}
    if sys.platform == "win32"
    else {}
)

PROMPT = (
    "You are a highly accurate early warning system for fire and smoke detection. "
    "Your strict objective is to eliminate false positives. "
    "You must ignore harmless elements like fog, steam, clouds, dust, reflections, "
    "and bright artificial lights. "
    "Is there a genuine, active fire or real smoke hazard in this image? "
    "Answer with exactly 'yes' or 'no' only."
)
PROMPT_MARKER = "answer with exactly 'yes' or 'no' only."


def _build_cmd(image_path: str) -> list[str]:
    """Builds the exact same command list as production code."""
    return [
        LLAMA_CLI_PATH,
        "-m", VLM_MODEL_PATH,
        "--mmproj", VLM_MMPROJ_PATH,
        "--device", "none",
        "--n-gpu-layers", "0",
        "--no-mmproj-offload",
        "--reasoning", "off",
        "--image", image_path,
        "-p", PROMPT,
        "-n", "5",
        "-e",
        "--log-disable",
    ]


def _run_cmd(image_path: str, timeout: int = 60) -> subprocess.CompletedProcess:
    """Runs the command and returns the CompletedProcess. Prints timing."""
    cmd = _build_cmd(image_path)
    t0 = time.perf_counter()
    result = subprocess.run(
        cmd, capture_output=True, 
        text=True,
        input="/exit\n",
        # stdin=subprocess.PIPE, 
        timeout=timeout,
        **SUBPROCESS_EXTRA
    )
    elapsed = (time.perf_counter() - t0) * 1000
    print(f"\n  ⏱  llama-cli took {elapsed:.0f} ms")
    print(f"  returncode : {result.returncode}")
    print(f"  stdout     :\n{textwrap.indent(result.stdout[:2000], '    ')}")
    if result.stderr:
        print(f"  stderr     :\n{textwrap.indent(result.stderr[:500], '    ')}")
    return result


def _parse_output(stdout: str) -> str:
    """Mirrors the exact parsing logic from _run_vlm_verification()."""
    output = stdout.strip().lower()
    if PROMPT_MARKER in output:
        actual_response = output.split(PROMPT_MARKER)[-1]
    else:
        actual_response = output
    return "YES" if "yes" in actual_response else "NO"


@needs_llama
class TestLlamaCliSubprocess:

    # ── Basic subprocess health ──────────────────────────────────────────────

    def test_subprocess_exits_without_error(self, tmp_path):
        """
        llama-cli must complete and exit with returncode 0.
        A non-zero code means a bad flag, missing model layer, or OOM.
        """
        img_path = str(tmp_path / "frame.png")
        cv2.imwrite(img_path, np.zeros((480, 640, 3), dtype=np.uint8))

        result = _run_cmd(img_path)
        assert result.returncode == 0, (
            f"\n\nllama-cli exited with code {result.returncode}.\n"
            f"stderr: {result.stderr[:1000]}\n\n"
            f"Common causes:\n"
            f"  - Wrong --mmproj file for this model\n"
            f"  - Model file is corrupt or truncated\n"
            f"  - Unsupported flag (e.g. --reasoning on older builds)\n"
            f"  - Out of memory"
        )

    def test_stdout_is_not_empty(self, tmp_path):
        """
        llama-cli must produce some stdout.
        Empty stdout means the model loaded but produced no tokens.
        """
        img_path = str(tmp_path / "frame.png")
        cv2.imwrite(img_path, np.zeros((480, 640, 3), dtype=np.uint8))

        result = _run_cmd(img_path)
        assert result.stdout.strip() != "", (
            "llama-cli produced empty stdout — model may have loaded but "
            "generated 0 tokens. Check -n flag and model compatibility."
        )

    def test_output_contains_yes_or_no(self, tmp_path):
        """
        After parsing, the result must be 'YES' or 'NO'.
        Anything else means the prompt isn't constraining the model output.
        """
        img_path = str(tmp_path / "frame.png")
        cv2.imwrite(img_path, np.zeros((480, 640, 3), dtype=np.uint8))

        result = _run_cmd(img_path)
        parsed = _parse_output(result.stdout)
        print(f"  parsed result: {parsed}")

        assert parsed in ("YES", "NO"), (
            f"Parser returned unexpected value: {parsed!r}\n"
            f"Raw stdout was: {result.stdout[:500]!r}"
        )

    # ── Prompt marker parsing ────────────────────────────────────────────────

    def test_prompt_marker_found_in_output(self, tmp_path):
        """
        llama-cli echoes the prompt in its output. The code splits on the
        marker to find the model's actual answer.
        If this fails, the split won't work and you'll get wrong results.
        """
        img_path = str(tmp_path / "frame.png")
        cv2.imwrite(img_path, np.zeros((480, 640, 3), dtype=np.uint8))

        result = _run_cmd(img_path)
        output = result.stdout.strip().lower()
        assert PROMPT_MARKER in output, (
            f"\n\nPrompt echo marker not found in llama-cli output.\n"
            f"The code falls back to scanning the whole string — "
            f"this is fine, but you should know it's happening.\n"
            f"Actual output: {output[:500]!r}"
        )

    # ── Image content: blank frame (should say NO) ───────────────────────────

    def test_blank_frame_returns_no(self, tmp_path):
        """
        A completely black image has no fire or smoke.
        The model should say 'no'. If it says 'yes' your prompt is too loose.
        """
        img_path = str(tmp_path / "blank.png")
        cv2.imwrite(img_path, np.zeros((480, 640, 3), dtype=np.uint8))

        result = _run_cmd(img_path)
        parsed = _parse_output(result.stdout)
        print(f"  blank frame → {parsed}")

        assert parsed == "NO", (
            f"Model said YES to a blank black image — false positive risk is HIGH.\n"
            f"Consider tightening the prompt or checking the mmproj file."
        )

    # ── Timeout ──────────────────────────────────────────────────────────────

    def test_completes_within_timeout(self, tmp_path):
        """
        The production timeout is 45 seconds. This test uses 50s as a buffer.
        Failing here means the model is too slow for real-time use.
        """
        img_path = str(tmp_path / "frame.png")
        cv2.imwrite(img_path, np.zeros((480, 640, 3), dtype=np.uint8))

        try:
            result = _run_cmd(img_path, timeout=50)
        except subprocess.TimeoutExpired:
            pytest.fail(
                "llama-cli exceeded 50 seconds.\n"
                "The production code will hit its 45s timeout and default to NO.\n"
                "Consider: smaller model, more threads (-t flag), or GPU offload."
            )