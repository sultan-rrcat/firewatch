This project report structure is modeled after your *Indus-Faultbook-Assistant-Report*, adapted for the **FireWatch AI** system. This version focuses on the deployment and architecture, while cross-referencing your previous dataset engineering work.

---

# Project Report: Real-Time Fire and Smoke Detection via Distributed Edge-to-Core Architecture

| Attribute | Details |
| --- | --- |
| **Name** | Sultan Mamud |
| **CC No** | 5945 |
| **Lab** | Accelerator Control Section (ACS) |
| **Organization** | RRCAT |
| **System** | FireWatch AI |

---

## 1. Abstract

This project presents **FireWatch AI**, a distributed, air-gapped video analytics system designed for mission-critical fire and smoke detection. Unlike traditional systems that stream raw video to a central server—creating massive network bottlenecks—FireWatch AI employs a distributed inference model. Video frames are analyzed locally at the edge using the YOLOv26 architecture on embedded hardware. Only metadata events, confirmed via temporal consensus, are transmitted to a central core for verification and persistence. By integrating Large Vision-Language Model (VLM) verification (MiniCPM-V 4.6) at the central node, the system virtually eliminates false positives while ensuring reliable, low-latency performance in isolated, high-security environments.

## 2. System Requirements

### 2.1 Functional Requirements

* **Edge Inference:** Real-time processing of RTSP camera streams.
* **Temporal Consensus:** Suppression of transient noise via sliding window hit-tracking.
* **VLM Verification:** Semantic confirmation of potential hazards using MiniCPM-V.
* **State Machine:** Incident lifecycle management (Suspected → Verifying → Confirmed → Escalated).
* **Visualization:** Real-time dashboard with WebSocket-based live alerting.

### 2.2 Non-Functional Requirements

* **Air-Gapped Operation:** Full functionality without external internet access.
* **Hardware Efficiency:** Optimized for edge device constraints (Raspberry Pi 4).
* **Scalability:** Decoupled architecture using Kafka for event ingestion.
* **Maintainability:** Fully containerized deployment (Docker/Compose) for standardized updates.

## 3. Features

* **Edge-Compute Inference:** Offloads 100% of compute-heavy object detection to the edge.
* **VLM-Sidecar Verification:** Utilizes a local LLM/VLM instance to "see" and verify suspected fires.
* **Fault Tolerance:** Decoupled Kafka broker ensures event buffering during network jitters.
* **Containerized Orchestration:** Standardized deployment using Docker Compose for both Central and Edge components.

## 4. Methodology

### 4.1 Architecture Design

The system utilizes an asynchronous "Edge-to-Core" flow . The edge nodes capture frames, execute YOLOv26 inference, and pass events through a temporal filter before emitting them to a central Kafka broker. The Central Core consumes these events, applies VLM-based reasoning, and manages incident status in a PostgreSQL database.

### 4.2 Implementation

#### 4.2.1 Edge Implementation

The Edge Node leverages the **Cortex-A76 (ARM64)** architecture of the Raspberry Pi 4.

* **Inference Engine:** ONNX Runtime executing YOLOv26.
* **Performance:** ~6 FPS consistent inference.
* **Consensus:** Sliding window (10 frames) to ensure detection stability before Kafka event emission.

#### 4.2.2 Central Server Implementation

The Central Core runs on an **HP Z2 Tower G9** (Intel i7, 32GB RAM, NVIDIA T1000 4GB VRAM).

* **VLM Service:** Deployed via `llama.cpp` using the **MiniCPM-V 4.6** (Q4 Quantized) model.
* **Infrastructure:** A standardized Docker stack manages the database, broker, and application services.
* **Deployment Strategy:** We adopted a "Bake binaries, mount models" strategy for the VLM sidecar. The containerized environment ensures the VLM binary is executable on the Linux host, while the 5GB+ model weights are mapped via Docker Volumes to prevent image bloat.

## 5. Dataset Preparation

*Refer to the previously submitted report: "Fire and Smoke Detection using YOLOv26" for full documentation on dataset standardization, semantic deduplication, and training metrics.*

## 6. Performance Benchmarking

| Component | Metric | Result |
| --- | --- | --- |
| **Edge Node (RPi 4)** | Inference Latency | ~160ms/frame |
| **Edge Node (RPi 4)** | Throughput | ~6 FPS |
| **Central Verification** | VLM Loading Time | ~20s |
| **Central Verification** | VLM Processing | <1s / frame |

## 7. Conclusion & Future Work

FireWatch AI successfully demonstrates that complex AI/ML pipelines can be deployed in secure, air-gapped environments without sacrificing performance. The move to a containerized deployment pipeline ensures that the system can be scaled to additional monitoring zones with minimal configuration.

**Future Work:**

* **Hardware Acceleration:** Transitioning edge inference to OpenVINO or TensorRT (via hardware accelerators) to boost FPS beyond 6.
* **Predictive Diagnostics:** Leveraging the incident database to predict sub-system failures before smoke/fire occurrence.
* **Predictive Alerting:** Integration of Twilio/AWS SNS for SMS-based escalation.

## 8. References

1. *Fire and Smoke Detection using YOLOv26* (Previous Technical Report).
2. *MiniCPM-V 4.6 Model Documentation*, OpenBMB (HuggingFace).
3. *Confluent Kafka Python Client Documentation*.
4. *Ultralytics YOLOv26 Implementation Guide*.

---

### How would you like to proceed?

1. **Formatting:** Would you like me to generate this in a Markdown file that you can copy into your report generator (like LaTeX or Word)?
2. **Details:** Do you want to add a specific section about the proxy/network configuration issues you faced, or should we keep the report at a high-level architectural view?
3. **Review:** Are the technical specifications (CPU/FPS) accurate to your recent tests?