// src/types/incident.ts

export type IncidentStatus = "confirmed" | "escalated" | "clear";

export type IncidentEvent = {
    state: IncidentStatus;
    detections: string[];
    image_url?: string;
    ts: string;
};

export type Incident = {
    id: string;
    camera_id: string;
    camera_name: string;
    camera_location: string;
    status: IncidentStatus;
    detections: string[];
    events: IncidentEvent[];
    started_at: string;
    ended_at: string | null;
    acknowledged?: boolean;
    acknowledged_by?: string | null;
    acknowledged_at?: string;
};

export type IncidentSummary = {
    total: number;
    confirmed: number;
    escalated: number;
    last_alarm: string | null;
};