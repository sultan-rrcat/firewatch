import { useState, useEffect, useMemo } from "react";
import { RadioTower, WifiOff, Edit2 } from "lucide-react";
import { BACKEND_API } from "../config";
import { useAuth } from "../context/AuthContext";
import { useCameraAlarm } from "../hooks/useCameraAlarm";
import { Button } from "./ui/button";

interface EdgeCameraCardProps {
    id: string;
    name: string;
    location: string;
    onEdit?: () => void;
}

export default function EdgeCameraCard({ id, name, location, onEdit }: EdgeCameraCardProps) {
    const { token } = useAuth();
    const [online, setOnline] = useState(false);
    const [edgeIp, setEdgeIp] = useState<string | null>(null);

    const {
        alarmState,
        alarmLog,
        latestImageUrl,
        acknowledgeAlarm,
    } = useCameraAlarm(id, true, token); // always "live" — edge cameras don't have a connect step

    // ── Poll online/offline status ──────────────────────────────────────────
    useEffect(() => {
        let cancelled = false;

        const fetchStatus = async () => {
            try {
                const res = await fetch(`${BACKEND_API}/edge/`, {
                    headers: { "Authorization": `Bearer ${token}` },
                });
                if (!res.ok || cancelled) return;
                const nodes: { id: string; online: boolean; edge_ip: string | null }[] = await res.json();
                const mine = nodes.find(n => n.id === id);
                if (mine && !cancelled) {
                    setOnline(mine.online);
                    setEdgeIp(mine.edge_ip);
                }
            } catch {
                // silent — status just won't update this tick
            }
        };

        fetchStatus();
        const interval = setInterval(fetchStatus, 10_000);
        return () => { cancelled = true; clearInterval(interval); };
    }, [id, token]);

    // ── Visual config per alarm state ──
    const alarmConfig = useMemo(() => ({
        clear: {
            border: "border-white/5",
            headerBg: "bg-zinc-900/40",
            badge: null,
            footerText: "text-zinc-600",
            pulse: false,
        },
        confirmed: {
            border: "border-red-500/60",
            headerBg: "bg-red-950/20",
            badge: { text: "🔥 FIRE CONFIRMED", classes: "bg-red-500/10 border-red-500/50 text-red-500" },
            footerText: "text-red-500",
            pulse: true,
        },
        escalated: {
            border: "border-red-600 shadow-[0_0_15px_rgba(220,38,38,0.2)]",
            headerBg: "bg-red-950/40",
            badge: { text: "🚨 ESCALATED — RESPOND NOW", classes: "bg-red-600 border-red-500 text-white shadow-lg shadow-red-900/50" },
            footerText: "text-red-500",
            pulse: true,
        },
        acknowledged: {
            border: "border-orange-500/50",
            headerBg: "bg-orange-950/30",
            badge: { text: "✅ ACKNOWLEDGED", classes: "bg-orange-500/10 border-orange-500/50 text-orange-400 shadow-md" },
            footerText: "text-orange-500",
            pulse: false,
        },
    }), []);

    const cfg = alarmConfig[alarmState];

    return (
        <div className={`flex flex-col h-full w-full rounded-2xl bg-zinc-950 overflow-hidden border transition-all duration-300 ${cfg.border}`}>

            {/* Header */}
            <header className={`flex items-center justify-between px-4 py-3 border-b border-white/5 transition-colors duration-300 ${cfg.headerBg}`}>
                <div className="flex items-center gap-2">
                    <h3 className="text-zinc-200 font-mono text-[11px] tracking-widest uppercase font-semibold">
                        {name} - {location}
                    </h3>
                    <span className="text-[9px] text-zinc-500 font-mono border border-white/10 bg-white/5 px-1.5 py-0.5 rounded tracking-widest ml-1">
                        EDGE
                    </span>
                </div>

                <div className="flex items-center gap-3">
                    {onEdit && (
                        <Button
                            size="icon"
                            variant="ghost"
                            onClick={onEdit}
                            className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity text-zinc-500 hover:text-white hover:bg-zinc-800 rounded-full"
                            title="Edit Camera Details"
                        >
                            <Edit2 className="h-3 w-3" />
                        </Button>
                    )}
                    <div className="flex items-center justify-center h-6 w-6 rounded-full bg-black/40 border border-white/5">
                        {online ? (
                            <RadioTower className="h-3 w-3 text-emerald-500" />
                        ) : (
                            <WifiOff className="h-3 w-3 text-zinc-600" />
                        )}
                    </div>
                </div>
            </header>

            {/* Image / Overlay */}
            <main className="relative flex-1 bg-black flex flex-col justify-center items-center overflow-hidden">
                {cfg.badge && (
                    <div className={`absolute top-3 right-3 z-10 px-2.5 py-1 border rounded shadow-lg backdrop-blur-md transition-all ${cfg.badge.classes} ${cfg.pulse ? "animate-pulse" : ""}`}>
                        <span className="text-[10px] font-bold tracking-widest uppercase">
                            {cfg.badge.text}
                        </span>
                    </div>
                )}

                {latestImageUrl ? (
                    <>
                        <img
                            src={`${BACKEND_API}${latestImageUrl}`}
                            alt="Latest edge-node detection frame"
                            // If offline, turn the image grey, blurry, and dim
                            className={`w-full h-full object-cover transition-all duration-700 ${!online ? "opacity-30 grayscale blur-[2px]" : ""}`}
                        />
                        {!online && (
                            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center">
                                <div className="h-14 w-14 rounded-full bg-zinc-950/90 border border-zinc-700 flex items-center justify-center mb-3 text-zinc-400 shadow-2xl">
                                    <WifiOff className="h-6 w-6" />
                                </div>
                                <span className="text-sm font-black text-white tracking-widest uppercase drop-shadow-[0_2px_2px_rgba(0,0,0,1)]">
                                    Connection Lost
                                </span>
                                <span className="text-[10px] font-bold text-zinc-300 mt-1 uppercase tracking-widest drop-shadow-[0_2px_2px_rgba(0,0,0,1)]">
                                    Showing Last Known State
                                </span>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center p-8 text-center">
                        <div className="h-12 w-12 rounded-full bg-zinc-900 border border-white/5 flex items-center justify-center mb-4 text-zinc-500 shadow-xl">
                            {online ? <RadioTower className="h-5 w-5 text-emerald-600" /> : <WifiOff className="h-5 w-5 text-zinc-600" />}
                        </div>
                        <p className="text-[12px] font-medium tracking-wide text-zinc-400">
                            {online ? "Monitoring — no fire or smoke detected" : "Edge node offline"}
                        </p>
                        {online && (
                            <p className="text-[10px] text-zinc-600 mt-1 tracking-wide">
                                Awaiting next event from edge node
                            </p>
                        )}
                        {!online && edgeIp && (
                            <p className="text-[10px] text-zinc-600 mt-1.5 font-mono">Last IP: {edgeIp}</p>
                        )}
                    </div>
                )}
            </main>

            {/* Emergency Action Footer */}
            {(alarmState === "confirmed" || alarmState === "escalated") && (
                <div className="px-4 py-2 bg-red-950/50 flex justify-between items-center border-t border-red-900/50">
                    <span className="text-[10px] font-bold text-red-500 uppercase tracking-widest">
                        {alarmState === "escalated" ? "Emergency Protocol Active" : "Action Required"}
                    </span>
                    <Button
                        onClick={acknowledgeAlarm}
                        size="sm"
                        className="h-7 bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold px-4 rounded shadow-lg shadow-red-900/20 tracking-wider uppercase transition-all"
                    >
                        Acknowledge
                    </Button>
                </div>
            )}

            {/* Status / Alarm Log Bar */}
            {alarmLog.length > 0 && (() => {
                const entry = alarmLog[0];
                return (
                    <div className="flex justify-between items-center px-4 py-1.5 bg-[#0a0a0a] border-t border-white/5 text-[9px] font-mono tracking-widest uppercase">
                        <span className={`w-1/3 text-left ${cfg.footerText}`}>
                            {entry.alarm}
                        </span>
                        <span className="w-1/3 text-center text-zinc-500 truncate px-2">
                            {entry.detections.join(", ")}
                        </span>
                        <span className="w-1/3 text-right text-zinc-600">
                            {new Date(entry.timestamp * 1000).toLocaleTimeString([], { hour12: true, hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                        </span>
                    </div>
                );
            })()}
        </div>
    );
}