======================================================================
FIREWATCH AI: DISTRIBUTED EDGE-TO-CORE ARCHITECTURE (AIRGAPPED)
======================================================================

[ EDGE NODE - Raspberry Pi 4 (4GB) ]
Location: Camera Housing / Near CCTV
Role: Real-time inference & event triggering

  ┌─────────────────┐
  │ CCTV Camera     │
  │ (RTSP Stream)   │
  └────────┬────────┘
           │
           ▼
  ┌─────────────────────┐
  │ Python ONNX         │ 
  │ - Read frames (3 FPS)
  │ - YOLOv26           │
  └────────┬────────────┘
           │
           ▼
  ┌─────────────────────┐
  │ Temporal Consensus  │
  │ (Local Filtering)   │
  └────────┬────────────┘
           │ (If stable detection)
           ▼
  ┌─────────────────────┐
  │ Kafka Producer      │
  │ (C-bindings/Python) │
  │ -> JSON + B64 JPEG  │
  └────────┬────────────┘
           │
======================================================================
                         [ AIRGAPPED NETWORK ]
======================================================================
           │
           ▼
[ CENTRAL SERVER (CORE) - High Compute Machine ]
Role: Aggregation, Verification, Persistence & UI Serving

  ┌─────────────────────┐        ┌───────────────────────┐
  │ Kafka Broker        │ ◄───── │ Local Docker Registry │ 
  │ (Topic: alerts)     │        │ (Update Edge Images)  │
  └────────┬────────────┘        └───────────────────────┘
           │
           ▼
  ┌─────────────────────┐
  │ Ingestion Worker    │
  │ (Kafka Consumer)    │
  └────────┬────────────┘
           │
           ├──► [ Verification ] ──► ┌─────────────────────┐
           │                         │ MiniCPM-V Server    │
           │                         │ (llama-server)      │
           │                         └─────────────────────┘
           ▼
  ┌─────────────────────┐
  │ Alarm State Machine │
  │ (FastAPI Service)   │
  └────────┬────────────┘
           │
    ┌──────┴───────┐
    ▼              ▼
┌────────┐    ┌──────────────┐
│ Postgres │    │ WebSockets   │
│ Database │    │ (Broadcaster)│
└────────┘    └──────┬───────┘
                     │
======================================================================
                     [ CLIENT / BROWSER ]
======================================================================
                     │
                     ▼
            ┌─────────────────────┐
            │ React Dashboard     │
            │ - Incident Grid     │
            │ - Static Images     │
            │ - Alert Toasts      │
            └─────────────────────┘
