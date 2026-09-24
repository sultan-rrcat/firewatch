// src/types/alarm.ts

export type AlarmState = "clear" | "confirmed" | "escalated" | "acknowledged";

export type AlarmMessage = {
    type: "alarm";
    alarm: AlarmState;
    detections: string[];
    incident_id?: string;
    image_url?: string;
    timestamp: number;
}

export type WSMessage = AlarmMessage;
