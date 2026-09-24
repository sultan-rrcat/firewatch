# 🔥 FireWatch: Distributed Edge-to-Core Detection System

An air-gapped, high-performance monitoring solution for real-time fire and smoke detection.

Following the latest architectural refactor, **FireWatch AI** operates as a **fully autonomous edge-compute network**. Primary inference (YOLOv26) and temporal consensus (state management) are performed directly on the edge nodes (Raspberry Pi). The central server acts strictly as an orchestration layer responsible for Kafka event ingestion, self-healing UI synchronization, human escalation workflows, and PostgreSQL persistence.

> **Note**
>
> This repository contains the **deployment and runtime infrastructure**.
>
> If you are looking to train, prune, or export new YOLOv26 models, please refer to the **Fire & Smoke Training Pipeline** repository:
>
> http://10.10.30.65:3000/trainee-ai-ml/fire-smoke-training-pipeline

---

# 📑 Table of Contents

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

# 🏗️ 1. Architecture Overview

The system is divided into two independent layers:

- **Edge Layer** – Performs AI inference and local incident state management.
- **Core Layer** – Handles orchestration, persistence, synchronization, and user interaction.

![Firewatch Architecture](docs/images/firewatch_architecture_v2.png)

---

# 🚀 2. Core Features

## 🖥️ Autonomous Edge Pipeline (Raspberry Pi)

### Local Inference

Runs optimized ONNX YOLOv26 models directly on the camera source.

### Stateful Consensus

A sliding-window state machine manages the incident lifecycle:

```
IDLE → ANALYZING → ACTIVE → CLEARED
```

This suppresses transient detections and confidence flickering.

### Smart Telemetry

Uses **Confluent Kafka** to:

- Send visual evidence only after a confirmed incident.
- Publish lightweight heartbeats every 3 seconds containing:
  - Current state
  - Confidence score
  - Device health

---

## 🧠 Central Core (Aggregation & Orchestration)

### Kafka Event Ingestion

A daemonized consumer continuously processes:

- Detection events
- Edge heartbeats

### Self-Healing Synchronization

Heartbeats automatically:

- Recover dropped UI states
- Clear ghost alarms
- Synchronize newly connected dashboard clients

### Automatic Escalation

Background workers monitor unacknowledged incidents.

If an alarm is ignored for the configured timeout (default **15 seconds**), it is automatically escalated.

### PostgreSQL Persistence

Stores:

- Incident metadata
- Alarm history
- Captured evidence
- Escalation logs

---

## 📊 Frontend Dashboard

Built with **React + Vite**.

Features include:

- Real-time WebSocket synchronization
- Instant alarm notifications
- Camera management
- Dynamic system settings
- Storage and escalation configuration

---

# 🎯 3. Repository Philosophy

FireWatch is designed for secure, bandwidth-constrained environments such as:

- Air-gapped facilities
- Reactor halls
- Industrial plants
- Restricted government networks

The architecture emphasizes:

## Bandwidth Efficiency

Edge devices never stream continuous video.

Only a single Base64-encoded frame is transmitted after an incident is confirmed.

## Decentralized Compute

All expensive inference and decision-making occurs on the edge.

The central server remains lightweight, enabling large-scale horizontal deployment.

## Fault Tolerance

If network connectivity is interrupted:

- Edge devices continue operating autonomously.
- Heartbeats automatically restore backend and dashboard state once communication resumes.

---

# 📂 4. Repository Structure

```text
firewatch-ai-core/
│
├── central/
│   ├── backend/
│   │   ├── core/              # Security, logging, database
│   │   ├── db/                # Database schemas
│   │   ├── routes/            # FastAPI endpoints
│   │   ├── services/          # Kafka, WebSockets, Incident Manager
│   │   ├── app.py             # FastAPI entrypoint
│   │   └── config.py
│   │
│   ├── frontend/              # React + Vite Dashboard
│   └── docker-compose.yaml
│
├── edge/
│   ├── app/
│   │   ├── models/            # YOLOv26 ONNX models
│   │   ├── services/          # Capture, inference, edge state machine
│   │   └── core/              # Edge configuration
│   │
│   └── docker-compose.yaml
│
└── README.md
```

---

# 🚀 5. Getting Started

## Prerequisites

### Central Server

- Linux
- Docker
- Docker Compose
- Python 3.10+
- Kafka (KRaft Mode)
- PostgreSQL

> **GPU is no longer required** since VLM inference has been removed.

### Edge Device

- Raspberry Pi 4 (4 GB+ recommended)
- Docker
- Docker Compose
- Python 3.10+

---

## 🏢 Organization Setup

Before cloning the repository, configure Git access according to organizational standards.

See:

**[AADF Gitea – Team Setup & Usage Guide](http://10.10.30.65:3000/AADF/rip-platform/wiki/AADF-Gitea-%E2%80%94-Team-Setup-%26-Usage-Guide)**
---

# 🛠️ 6. Deployment Workflow

> **Important**
>
> This repository is hosted on the organization's internal Gitea server.
>
> Ensure you are connected to the facility intranet before cloning.

---

## Phase 1 — Central Server

### Step 1 — Clone Repository

```bash
git clone http://10.10.30.65:3000/trainee-ai-ml/firewatch.git

cd firewatch
```

---

### Step 2 — Configure Environment

Copy:

```
central/.env.example
```

Rename it to:

```
.env
```

Configure the variables:

```env
DB_HOST=localhost
DB_PORT=5434
DB_NAME=fire-smoke
DB_USER=<YOUR_DB_USERNAME>
DB_PASSWORD=<YOUR_SECURE_PASSWORD>

BACKEND_API=http://10.31.2.94:8000

KAFKA_BROKER_URL=localhost:9094

HTTP_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128
HTTPS_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128
```

---

### Step 3 — Start Infrastructure

```bash
cd central

docker-compose up -d
```

---

### Step 4 — Access Dashboard

Open:

```
http://localhost:3000
```

Create the administrator account and configure cameras.

---

# Phase 2 — Edge Device (Raspberry Pi)

### Step 0 — Connect

```bash
ssh trainee@10.31.2.46
```

---

### Step 1 — Clone Repository

```bash
git clone http://10.10.30.65:3000/trainee-ai-ml/firewatch.git

cd firewatch
```

---

### Step 2 — Configure Environment

Copy:

```
edge/.env.example
```

Rename it to:

```
.env
```

Example configuration:

```env
CAMERA_ID=<UUID_FROM_FRONTEND>

KAFKA_BROKER=10.31.2.94:9094

HTTP_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128
HTTPS_PROXY=http://<PROXY_USER>:<PROXY_PASS>@10.31.31.10:5128

NO_PROXY=localhost,127.0.0.1
```

> The `CAMERA_ID` is generated from the dashboard when a new camera is added.

---

### Step 3 — Start Edge Services

```bash
cd edge

docker-compose up -d
```

---

# ⚙️ 7. Operations & Troubleshooting

Useful Docker commands:

### View all logs

```bash
docker-compose logs -f
```

---

### View logs for a specific container

```bash
docker logs -f <container_name>
```

Example:

```bash
docker logs -f firewatch-kafka
```

---

### Stop all services

```bash
docker-compose down
```

---

# 🤝 8. Contributing

Contributions from the Computer Division are welcome.

Potential areas include:

- Twilio SMS notifications
- Slack / Microsoft Teams webhook integration
- OpenVINO acceleration on edge devices
- Automated PostgreSQL cleanup jobs
- Improved monitoring and observability
- Edge hardware optimization

---

# ⚖️ 9. License & Acknowledgements

## Proprietary Notice

Copyright © 2026 Raja Ramanna Centre for Advanced Technology (RRCAT).

All rights reserved.

This software and its associated documentation are proprietary and confidential property of RRCAT.

Unauthorized copying, distribution, disclosure, modification, or reproduction of this repository, in whole or in part, is strictly prohibited without prior written authorization.

---

## Acknowledgements

Built using:

- FastAPI
- React
- YOLOv26
- Confluent Kafka
- PostgreSQL
- Docker

---

## Developed By

**Sultan Mamud**

CAT-1 Trainee  
Computer Division  
Raja Ramanna Centre for Advanced Technology (RRCAT)