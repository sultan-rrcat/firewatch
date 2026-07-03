# 🔥 FireWatch: Distributed Edge-to-Core Detection System

An air-gapped, high-performance monitoring solution for real-time fire and smoke detection.

Unlike traditional centralized video analytics, FireWatch AI offloads primary **YOLOv26** inference to edge nodes (Raspberry Pi). The central server strictly handles state management, Kafka event ingestion, and **Large Vision-Language Model (VLM)** verification to virtually eliminate false positives.

> [!NOTE]
> This repository contains the **Deployment & Runtime Infrastructure**.
> If you are looking to train, prune, or export new YOLOv26 models for this system, please visit the [Fire & Smoke Training Pipeline](http://10.10.30.65:3000/trainee-ai-ml/fire-smoke-training-pipeline) repository.

---

## 📑 Table of Contents

1. Architecture Overview
2. Core Features
3. Repository Philosophy
4. Repository Structure
5. Getting Started
6. Deployment Workflow
7. Operations & Troubleshooting
8. Contributing
9. License & Acknowledgements

---

## 1. 🏗️ Architecture Overview

Understanding the data flow is crucial before deployment. The system is split strictly into Edge (inference) and Core (verification and state).

```text
[ EDGE NODE (Pi 4) ]                      [ CENTRAL SERVER (Core) ]
                                      
┌──────────────┐                       ┌─────────────────────────┐
│ RTSP Camera  │                       │ React Dashboard (Vite)  │
└──────┬───────┘                       └────────────▲────────────┘
       │                                            │ (WebSockets)
       ▼                                            │
┌──────────────┐       [ KAFKA ]       ┌────────────┴────────────┐
│ YOLOv26 ONNX ├───► (Topic: alerts)──►│ FastAPI + State Machine │◄──┐
└──────┬───────┘                       └────────────┬────────────┘   │
       │                                            │                │
       ▼                                            ▼                ▼
┌──────────────┐                       ┌────────────┴────────────┐ ┌────────┐
│ Temp.        │                       │ MiniCPM-V Sidecar       │ │  PGDB  │
│ Consensus    │                       │ (llama-server)          │ └────────┘
└──────────────┘                       └─────────────────────────┘

```

---

## 2. 🚀 Core Features

### 🖥️ Edge Pipeline (Raspberry Pi 4)

* **Local Inference:** Runs highly optimized ONNX YOLOv26 models directly at the camera source.
* **Temporal Consensus:** Sliding window algorithm suppresses flickering confidence and transient noise.
* **Kafka Integration:** Asynchronous, fault-tolerant message dispatching using `confluent-kafka`.

### 🧠 Central Core (High-Compute Node)

* **Kafka Ingestion:** Daemonized consumer gracefully handles sparse edge events.
* **VLM Sidecar:** Integrated `llama-server` running MiniCPM-V for semantic frame verification.
* **State Machine:** Configurable state transitions (Confirm, Clear, Escalate) with configurable dispatch cooldowns.
* **PostgreSQL Persistence:** Relational logging of all confirmed incidents and visual evidence.

### 📊 Frontend Dashboard

* **React + Vite:** Lightning-fast UI.
* **WebSocket Sync:** Instantaneous real-time syncing of new alarms without polling.
* **System Settings UI:** Dynamically update cooldowns, escalation timings, and storage limits directly from the browser.

---

## 3. 🎯 Repository Philosophy

This project is built for secure, bandwidth-constrained environments (e.g., air-gapped reactor halls or isolated facility networks). The architecture enforces:

1. **Bandwidth Efficiency:** Edge nodes never stream raw video. They only transmit Base64 encoded frames *after* a local temporal consensus of fire/smoke is reached.
2. **Zero False-Positives:** Suspected edge events are cross-verified by a centralized **MiniCPM-V 2.6** model before escalating to the frontend dashboard or triggering webhooks.
3. **Stateful Incident Tracking:** The backend tracks the lifecycle of an incident (Suspected → Verifying → Confirmed → Escalated → Clear) rather than just logging individual frames.

---

## 4. 📂 Repository Structure

```text
firewatch-ai-core/
├── central/
│   ├── backend/
│   │   ├── core/           # Security, DB connections, Logging
│   │   ├── external/       # llama-cli & MiniCPM weights
│   │   ├── routes/         # REST API Endpoints
│   │   ├── services/       # Kafka Consumer, VLM Service, State Machine
│   │   ├── app.py          # FastAPI Entrypoint
│   │   └── config.py       # Central Configuration
│   ├── frontend/           # React + Vite Dashboard
│   └── docker-compose.yaml # DB & Kafka infrastructure
│
├── edge/
│   ├── app/
│   │   ├── models/         # YOLOv26 ONNX weights
│   │   ├── services/       # Video Capture & Inference Engine
│   │   └── core/           # Edge Configuration
│   └── requirements.txt
└── README.md

```

---

## 5. 🚀 Getting Started

### Prerequisites

* **Central Server:** Linux machine with Docker, Docker-Compose, and (optional but recommended) an NVIDIA GPU for the VLM sidecar.
* **Edge Nodes:** Raspberry Pi 4 (4GB+) or equivalent SBC.
* **Python:** 3.10+
* **Infrastructure:** Kafka (KRaft mode) and PostgreSQL.

### 🏢 Organization Setup

Before cloning the repository, ensure Git access has been configured according to organizational standards.

➡️ **[AADF Gitea — Team Setup & Usage Guide](http://10.10.30.65:3000/AADF/rip-platform/wiki/AADF-Gitea-%E2%80%94-Team-Setup-%26-Usage-Guide)**

---

## 6. 🛠️ Deployment Workflow

> [!IMPORTANT]
> The repository is hosted on the internal Gitea server. Ensure you are connected to the facility's intranet before attempting to clone or access the provided URLs.

### Phase 1: Central Server (Core)

**Step 1 — Clone Repository**

```bash
git clone http://10.10.30.65:3000/trainee-ai-ml/firewatch.git
cd firewatch

```

**Step 2 — Download VLM Model Files**
Navigate to the links below and download the required weights for the vision-language model:

* [MiniCPM-V mmproj-model-f16.gguf](https://huggingface.co/openbmb/MiniCPM-V-4-gguf/blob/main/mmproj-model-f16.gguf)
* [MiniCPM-V Q4_K_M.gguf](https://huggingface.co/openbmb/MiniCPM-V-4.6-gguf/blob/main/MiniCPM-V-4_6-Q4_K_M.gguf)

Save these files inside the `central/backend/external/minicpm` directory.

**Step 3 — Configure Environment**
Copy the example environment file `central/.env.example` and rename it to `.env`. Adjust the variables based on your specific deployment credentials.

```bash
DB_HOST=localhost
DB_PORT=5434
DB_NAME=fire-smoke
DB_USER=<YOUR_DB_USERNAME>
DB_PASSWORD=<YOUR_SECURE_PASSWORD>
BACKEND_API="http://10.31.2.94:8000"
KAFKA_BROKER_URL=localhost:9094
HTTP_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128 
HTTPS_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128

```

**Step 4 — Start Core Infrastructure**
Initialize the infrastructure using Docker Compose on the central server.

```bash
cd central
docker-compose up -d

```

**Step 5 — Access the Dashboard**
Access the React frontend dashboard at `http://localhost:5173`.

### Phase 2: Edge Device (Raspberry Pi)

**Step 1 — Clone Repository**

```bash
git clone http://10.10.30.65:3000/trainee-ai-ml/firewatch.git
cd firewatch

```

**Step 2 — Configure Environment**
Copy the example environment file `edge/.env.example` and rename it to `.env`.

```bash
CAMERA_ID=<UUID_FROM_FRONTEND_DASHBOARD> # Copy this ID from the frontend by clicking 'Add Camera'
KAFKA_BROKER=10.31.2.94:9094
HTTP_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128
HTTPS_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128
NO_PROXY=localhost,127.0.0.1

```

**Step 3 — Start Edge Infrastructure**
Initialize the inference engine using Docker Compose on the edge node.

```bash
cd edge
docker-compose up -d

```

---

## 7. ⚙️ Operations & Troubleshooting

To monitor system health or tear it down for updates, use the following commands from either the `central` or `edge` directories:

* **View Real-Time Logs:** `docker-compose logs -f`
* **View Specific Service Logs:** `docker logs -f <container_name>` (e.g., `docker logs -f firewatch-kafka`)
* **Gracefully Stop & Teardown:** `docker-compose down`

---

## 8. 🤝 Contributing

Contributions are welcome from the Computer Division. Areas of interest include:

* Integration of Twilio (SMS) and Webhook (Slack/Teams) dispatchers in `alarm_service.py`
* Hardware acceleration for the edge node (OpenVINO integration)
* Database automated cleanup cron-jobs for aging incidents

---

## 9. ⚖️ License & Acknowledgements

**Proprietary Notice:**
**Copyright © 2026 Raja Ramanna Centre for Advanced Technology (RRCAT). All Rights Reserved.**
This software and its associated documentation are the proprietary and confidential property of RRCAT. Unauthorized copying, distribution, or disclosure of this repository, via any medium, is strictly prohibited without explicit organizational authorization.

**Acknowledgements:**
Built using: **FastAPI**, **React**, **YOLOv26**, **Confluent Kafka**, **MiniCPM-V**, and **llama.cpp**.

*Developed by: SULTAN MAMUD, CAT-1 Trainee, Computer Division, RRCAT*