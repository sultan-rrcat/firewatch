import { useState } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet"
import type { Incident, IncidentEvent } from "../types/incident"
import { BACKEND_API } from "../config"

type Props = {
    incident: Incident;
    onClose: () => void;
};

const STATUS_COLORS: Record<string, string> = {
    suspected:  "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    verifying:  "bg-blue-500/10   text-blue-400   border-blue-500/20",
    confirmed:  "bg-orange-500/10 text-orange-400 border-orange-500/20",
    acknowledged: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    escalated:  "bg-red-500/10    text-red-400    border-red-500/20",
    clear:      "bg-zinc-500/10   text-zinc-400   border-zinc-500/20",
};

export default function TimelineDrawer({ incident, onClose }: Props) {
    const [expandedImage, setExpandedImage] = useState<string | null>(null);

    return (
        <>
            <Sheet open={true} onOpenChange={onClose}>
                <SheetContent className="bg-zinc-950 border-zinc-800 w-105 overflow-y-auto">

                    {/* ── Header ── */}
                    <SheetHeader className="mb-6">
                        <SheetTitle className="text-white text-sm font-mono truncate">
                            {incident.camera_id}
                        </SheetTitle>
                        <span className={`self-start px-2 py-0.5 rounded border text-xs font-medium text-blue-500 ${STATUS_COLORS[incident.status] ?? ""}`}>
                            {incident.status}
                        </span>
                    </SheetHeader>

                    {/* ── Timeline ── */}
                    <ol className="relative border-l border-zinc-800 ml-3 space-y-6">
                        {incident.events.map((event, i) => (
                            <TimelineNode
                                key={i}
                                event={event}
                                prev={incident.events[i - 1] ?? null}
                                onExpandImage={setExpandedImage}
                            />
                        ))}
                    </ol>

                </SheetContent>
            </Sheet>

            {/* ── Full-size image overlay ── */}
            {expandedImage && (
                <div
                    className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
                    onClick={() => setExpandedImage(null)}
                >
                    <img
                        src={expandedImage}
                        alt="Incident frame, full size"
                        className="max-w-full max-h-full rounded-lg shadow-2xl"
                    />
                </div>
            )}
        </>
    );
}

function TimelineNode({
    event,
    prev,
    onExpandImage,
}: {
    event: IncidentEvent;
    prev: IncidentEvent | null;
    onExpandImage: (url: string) => void;
}) {
    const ts = new Date(event.ts);
    const gapMs = prev ? ts.getTime() - new Date(prev.ts).getTime() : null;
    const fullImageUrl = event.image_url ? `${BACKEND_API}${event.image_url}` : null;

    return (
        <li className="ml-6">
            {/* Dot */}
            <span className="absolute -left-1.75 mt-1 h-3 w-3 rounded-full border border-zinc-700 bg-zinc-900" />

            {/* Gap from previous event */}
            {gapMs !== null && (
                <p className="text-[10px] text-zinc-600 mb-1">+{formatGap(gapMs)}</p>
            )}

            {/* State badge */}
            <span className={`px-2 py-0.5 rounded border text-xs font-medium ${STATUS_COLORS[event.state] ?? ""}`}>
                {event.state}
            </span>

            {/* Detections */}
            {event.detections.length > 0 && (
                <p className="mt-1 text-xs text-zinc-400 capitalize">
                    {event.detections.join(", ")}
                </p>
            )}

            {/* Frame thumbnail, if this event captured one */}
            {fullImageUrl && (
                <img
                    src={fullImageUrl}
                    alt={`${event.state} frame`}
                    onClick={() => onExpandImage(fullImageUrl)}
                    className="mt-2 rounded-lg border border-zinc-800 w-full max-w-[220px] cursor-zoom-in hover:border-zinc-600 transition-colors"
                />
            )}

            {/* Timestamp */}
            <p className="mt-1 text-[10px] text-zinc-600">
                {ts.toLocaleTimeString()}
            </p>
        </li>
    );
}

function formatGap(ms: number) {
    const s = Math.floor(ms / 1000);
    if (s < 60)   return `${s}s`;
    if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
    return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}