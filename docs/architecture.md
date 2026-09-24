```
======================================================================
FIREWATCH AI: DISTRIBUTED EDGE-TO-CORE ARCHITECTURE (AIRGAPPED)
======================================================================

[ EDGE NODE - Raspberry Pi 4 (4GB) ]
Location: Camera Housing / Near CCTV
Role: Real-time inference, Temporal Consensus & State Management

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
  │ Edge State Machine  │
  │ (Temporal Consensus)│
  │ - Evaluates Score   │
  │ - Triggers Alarm    │
  └────────┬────────────┘
           │ (JSON + B64 JPEG on events / Heartbeat every 3s)
           ▼
  ┌─────────────────────┐
  │ Kafka Producer      │
  │ (confluent-kafka)   │
  └────────┬────────────┘
           │
======================================================================
                         [ AIRGAPPED NETWORK ]
======================================================================
           │
           ▼
[ CENTRAL SERVER (CORE) - High Compute Node / DB Server ]
Role: Aggregation, Self-Healing Sync, Escalation, Persistence & UI

  ┌─────────────────────┐        ┌───────────────────────┐
  │ Kafka Broker        │ ◄───── │ Local Docker Registry │ 
  │ (suspected_events)  │        │ (Update Edge Images)  │
  └────────┬────────────┘        └───────────────────────┘
           │
           ▼
  ┌─────────────────────┐
  │ Ingestion Worker    │
  │ (Kafka Consumer)    │
  └────────┬────────────┘
           │
           ▼
  ┌─────────────────────┐
  │ Incident Manager    │
  │ - Late-Joiner Sync  │
  │ - Auto-Escalation   │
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
```