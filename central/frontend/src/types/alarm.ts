// types/alarm.ts

export type DetectionMessage = {
    type: "detection";
    detections: string[];       // ["fire", "smoke"]
    image_url?: string;
}

export type AlarmState = "clear" | "suspected" | "verifying"| "confirmed" | "escalated" | "acknowledged";

export type AlarmMessage = {
    type: "alarm";
    alarm: AlarmState;
    detections: string[];
    incident_id?: string;
    image_url?: string;
    timestamp: number;
}

export type WSMessage = DetectionMessage | AlarmMessage;

// What the UI actually cares about