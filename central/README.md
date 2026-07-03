# FireWatch AI

AI-powered Fire & Smoke Detection Platform for CCTV, RTSP Cameras, and Uploaded Video Streams.

FireWatch AI combines real-time object detection, temporal consensus filtering, vision-language verification, and an alarm state machine to reduce false positives while providing actionable incident management.

---

## Features

### Detection Engine

* YOLOv26 Fire & Smoke Detection
* Real-time inference on video streams
* RTSP camera support
* Uploaded video simulation mode
* MJPEG live streaming

### False Positive Reduction

* Temporal consensus filtering
* Vision Language Model (MiniCPM-V) verification
* Multi-stage alarm validation pipeline

### Alarm Management

* Suspected → Verifying → Confirmed workflow
* Alarm escalation engine
* Incident acknowledgment
* Automatic incident lifecycle tracking
* Event timeline storage

### Platform Features

* User authentication & role-based access
* Camera management
* Emergency contact management
* Incident history & analytics
* Real-time WebSocket notifications
* System configuration management

---

## Technology Stack

### Backend

* FastAPI
* PostgreSQL
* AsyncPG
* OpenCV
* Ultralytics YOLO
* JWT Authentication

### AI Models

* YOLOv26 (Fire & Smoke Detection)
* MiniCPM-V 4.6 (Visual Verification)

### Frontend

* React
* TypeScript
* Vite
* TailwindCSS
* ShadCN UI

---

## System Workflow

1. Video stream received.
2. YOLO detects fire/smoke candidates.
3. Temporal consensus validates persistence.
4. VLM verifies detection.
5. Alarm state machine processes event.
6. Incident created and stored.
7. Frontend receives real-time updates.

---

## Project Structure

```text
backend/
├── core/
├── routes/
├── services/
├── models/
├── uploads/
├── external/
└── tests/

frontend/
├── src/
│   ├── pages/
│   ├── components/
│   ├── hooks/
│   └── context/
└── public/
```

---

## Backend Services

| Service           | Responsibility            |
| ----------------- | ------------------------- |
| Inference Service | YOLO detection            |
| Alarm Service     | Consensus + State Machine |
| Alarm Dispatcher  | Incident generation       |
| Authentication    | JWT security              |
| RTSP Service      | Live camera streams       |

---

## Alarm States

```text
CLEAR
  ↓
SUSPECTED
  ↓
VERIFYING
  ↓
CONFIRMED
  ↓
ACKNOWLEDGED
  ↓
ESCALATED
  ↓
RESOLVED
```

---

## Running Locally

### Backend

```bash
cd backend

python -m venv venv
venv\Scripts\activate

pip install -r requirements.txt

python app.py
```

### Frontend

```bash
cd frontend

npm install
npm run dev
```

---

## API Overview

```text
/auth
/users
/cameras
/contacts
/incidents
/settings
/upload
/stream
```

---

## Security

* JWT Authentication
* Password Hashing (bcrypt)
* Role-Based Authorization
* Protected API Endpoints

---

## License

Internal Project / Proprietary
