// src/context/CameraAlarmContext.tsx
import { createContext, useContext, useRef, useState, useCallback, useEffect } from "react";
import { BACKEND_API } from "../config";
import type { AlarmMessage, AlarmState, WSMessage } from "../types/alarm";
import alarmSound from "/alert.mp3";

interface CameraAlarmData {
  alarmState: AlarmState;
  detections: string[];
  alarmLog: AlarmMessage[];
  latestImageUrl: string | null;
  incidentId: string | null;
}

const defaultData: CameraAlarmData = {
  alarmState: "clear",
  detections: [],
  alarmLog: [],
  latestImageUrl: null,
  incidentId: null,
}

interface CameraAlarmContextValue {
  getState: (cameraId: string) => CameraAlarmData;
  ensureConnected: (cameraId: string, token: string | null) => void;
  acknowledgeAlarm: (cameraId: string, token: string | null) => Promise<void>;
}

const CameraAlarmContext = createContext<CameraAlarmContextValue | null>(null);

export function CameraAlarmProvider({ children }: { children: React.ReactNode }) {
  const [statesMap, setStatesMap] = useState<Record<string, CameraAlarmData>>({});
  const socketsRef = useRef<Map<string, WebSocket>>(new Map());
  const audioMapRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  const updateState = useCallback((cameraId: string, patch: Partial<CameraAlarmData>) => {
    setStatesMap(prev => ({
      ...prev,
      [cameraId]: { ...(prev[cameraId] ?? defaultData), ...patch },
    }));
  }, []);

  const getAudio = (cameraId: string) => {
    let a = audioMapRef.current.get(cameraId);
    if (!a) {
      a = new Audio(alarmSound);
      a.loop = true;
      audioMapRef.current.set(cameraId, a);
    }
    return a;
  };

  const ensureConnected = useCallback((cameraId: string, token: string | null) => {
    if (socketsRef.current.has(cameraId)) return; 

    const wsUrl = BACKEND_API.replace("https://", "wss://").replace("http://", "ws://");
    const ws = new WebSocket(`${wsUrl}/ws/detections/${cameraId}`);
    socketsRef.current.set(cameraId, ws);

    ws.onopen = () => console.log("[WS] connected:", cameraId);

    ws.onmessage = (event) => {
      let msg: any; // Using 'any' here locally to bypass strict WSMessage types for the new sync event
      try { msg = JSON.parse(event.data); } catch { return; }

      const audio = getAudio(cameraId);

      if (msg.type === "alarm") {
        setStatesMap(prev => {
          const cur = prev[cameraId] ?? defaultData;

          if (msg.alarm === "confirmed" || msg.alarm === "escalated") {
            audio.play().catch(console.error);
          }
          if (msg.alarm === "clear" || msg.alarm === "acknowledged") {
            audio.pause();
            audio.currentTime = 0;
          }

          if (msg.alarm === "clear") {
            return { ...prev, [cameraId]: { ...defaultData } };
          }

          return {
            ...prev,
            [cameraId]: {
              alarmState: msg.alarm,
              detections: msg.detections, 
              latestImageUrl: msg.image_url ?? cur.latestImageUrl,
              incidentId: msg.incident_id ?? cur.incidentId,
              alarmLog: [msg, ...cur.alarmLog].slice(0, 20),
            },
          };
        });
      } 
      // NEW: Handle late-joiner state synchronization
      else if (msg.type === "state_sync") {
        setStatesMap(prev => {
          const cur = prev[cameraId] ?? defaultData;

          // If the UI is already tracking this specific incident, do nothing
          if (cur.incidentId === msg.incident_id && cur.alarmState !== "clear") {
            return prev;
          }

          // Otherwise, sync up! Play the alarm and switch state.
          audio.play().catch(console.error);

          return {
            ...prev,
            [cameraId]: {
              ...cur,
              alarmState: msg.alarm, // Pulls "confirmed" from the sync payload
              incidentId: msg.incident_id,
              
              // We inject a synthetic log entry so the UI log isn't empty
              alarmLog: [{
                type: "alarm",
                alarm: "confirmed",
                timestamp: msg.timestamp,
                detections: ["Ongoing Fire/Smoke (Synced)"],
                incident_id: msg.incident_id
              } as AlarmMessage, ...cur.alarmLog].slice(0, 20),
            },
          };
        });
      }
    };

    ws.onerror = (err) => console.error("[WS] error:", cameraId, err);

    ws.onclose = () => {
      console.warn("[WS] closed:", cameraId);
      socketsRef.current.delete(cameraId);
    };
  }, []);

  const acknowledgeAlarm = useCallback(async (cameraId: string, token: string | null) => {
    const cur = statesMap[cameraId];
    if (!cur?.incidentId || !token) return;
    try {
      const res = await fetch(`${BACKEND_API}/incidents/${cur.incidentId}/acknowledge`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        getAudio(cameraId).pause();
        updateState(cameraId, { alarmState: "acknowledged" });
      }
    } catch (err) {
      console.error("Failed to acknowledge alarm", err);
    }
  }, [statesMap, updateState]);

  const getState = useCallback((cameraId: string) => statesMap[cameraId] ?? defaultData, [statesMap]);

  useEffect(() => {
    return () => {
      socketsRef.current.forEach(ws => ws.close());
      socketsRef.current.clear();
    };
  }, []);

  return (
    <CameraAlarmContext.Provider value={{ getState, ensureConnected, acknowledgeAlarm }}>
      {children}
    </CameraAlarmContext.Provider>
  );
}

export function useCameraAlarmContext() {
  const ctx = useContext(CameraAlarmContext);
  if (!ctx) throw new Error("useCameraAlarmContext must be used within CameraAlarmProvider");
  return ctx;
}