======================================================================
FIREWATCH AI: UPDATED IMPLEMENTATION PLAN (POST-INFRASTRUCTURE)
======================================================================

PHASE 1: MODEL PREPARATION (DONE)
[x] 1. Train YOLO model and export to `best.onnx`.
[x] 2. (REVISED) Skip TFLite conversion; proceed with ONNX for Edge.
[ ] 3. Optimization: Verify ONNX performance on Pi 4 (Aiming for 300-500ms latency).
PHASE 2: CENTRAL INFRASTRUCTURE (DONE)
[x] 1. Deploy `docker-compose.yml` on central server.
[x] 2. Verify Kafka (KRaft) is accessible at port 9094 (External).
[x] 3. Verify PostgreSQL connectivity.
[x] 4. Verify Local Docker Registry is reachable from the network.

PHASE 3: EDGE NODE REFINEMENT (CURRENT FOCUS)
[x] 1. Update `edge/requirements.txt`:
       - `onnxruntime` (or `onnxruntime-openvino` for Pi optimizations)
       - `opencv-python-headless`
       - `confluent-kafka`
       - `python-dotenv`
[x] 2. Enhance `edge_inference.py` (Wiring up):
       - Kafka Integration: Implement Producer to send JSON + Base64 JPEG.
       - Temporal Consensus: Add a sliding window (e.g., "Fire detected in 4 out of 10 frames").
       - Image Handling: Only B64 encode and send the frame that triggers the consensus threshold.

PHASE 4: CENTRAL INGESTION & VLM VERIFICATION
[x] 1. Setup VLM Service:
       - Deploy `llama-server` (llama.cpp) with MiniCPM-V 2.6 on Central Server (GPU or High-end CPU).
[x] 2. Create `kafka-consumer_service.py`:
       - Consume from `suspected_events`.
       - Logic: If "fire" suspected -> Send image to MiniCPM-V for visual confirmation.
       - Prompt: "Is there smoke or fire in this image? Answer only YES or NO."
[x] 3. Alarm State Machine:
       - If VLM confirms YES: Update Postgres `incidents` table (Status: CONFIRMED).
       - Trigger WebSocket broadcast to Frontend.
       - If VLM says NO: Log as False Positive (Status: DISCARDED).

PHASE 5: DASHBOARD REFACTORING
[x] 1. Backend (FastAPI):
       - Create endpoint to serve static "Incident Images" from storage/DB.
       - Update WebSocket manager to push "New Incident" events.
[x] 2. Frontend (React):
       - Replace live RTSP stream with "Incident Gallery".
       - Implement "Active Alarms" notification overlay.
       - Add a detail view to see the high-res B64 image and VLM verification reasoning.

PHASE 6: STRESS TEST & AIRGAP HARDENING
[ ] 1. Test network interruption: Ensure Edge node buffers or recovers Kafka connection gracefully.
[ ] 2. Tune Temporal Consensus to minimize "flicker" triggers.
[ ] 3. Measure end-to-end latency (Camera -> Edge -> Kafka -> VLM -> UI).

