// DashboardPage.tsx

import { useState, useEffect } from "react";
import EdgeCameraCard from "../components/EdgeCameraCard";
import Navbar from "../components/Navbar";
import { ChevronLeft, ChevronRight, Edit2, Trash2, Plus, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { useAuth } from "../context/AuthContext";
import { BACKEND_API } from "../config";

type Camera = {
    id: string;
    name: string;
    location: string;
};

type Notification = { type: "success" | "error"; text: string; copyId?: string };

const PAGE_SIZE = 4; // 2x2 grid

export default function DashboardPage() {
    const { token } = useAuth();
    const [cameras, setCameras] = useState<Camera[]>([]);
    const [page, setPage] = useState(0);
    const [loading, setLoading] = useState(true);
    const [notification, setNotification] = useState<Notification | null>(null);

    // Editing Modal State
    const [editingCam, setEditingCam] = useState<Camera | null>(null);
    const [editName, setEditName] = useState("");
    const [editLocation, setEditLocation] = useState("");

    // Create Modal State
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [newCam, setNewCam] = useState({ name: "", location: "" });

    // Delete Modal State
    const [camToDelete, setCamToDelete] = useState<Camera | null>(null);
    const [saving, setSaving] = useState(false);

    const notify = (type: "success" | "error", text: string) => {
        setNotification({ type, text });
        setTimeout(() => setNotification(null), 4000);
    };

    const fetchCameras = async () => {
        try {
            const res = await fetch(`${BACKEND_API}/cameras/`, { headers: { "Authorization": `Bearer ${token}` } });
            if (res.ok) setCameras(await res.json());
        } catch (error) {
            console.error("Failed to fetch cameras", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchCameras(); }, [token]);

    // ─── HANDLERS ────────────────────────────────────────────────────────────

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingCam) return;
        setSaving(true);
        const res = await fetch(`${BACKEND_API}/cameras/${editingCam.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify({ name: editName, location: editLocation })
        });
        if (res.ok) {
            fetchCameras();
            setEditingCam(null);
            notify("success", "Camera updated successfully.");
        }
        setSaving(false);
    };

    const handleCreateCamera = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const res = await fetch(`${BACKEND_API}/cameras/`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify(newCam)
        });
        if (res.ok) {
            const data = await res.json();
            fetchCameras();
            setIsAddOpen(false);
            setNewCam({ name: "", location: "", });
            setNotification({ type: "success", text: "Edge camera added. Set this as CAMERA_ID on the device:", copyId: data.id });
        } else {
            notify("error", "Failed to add camera.");
        }
        setSaving(false);
    };

    const handleDeleteCamera = async () => {
        if (!camToDelete) return;
        setSaving(true);
        const res = await fetch(`${BACKEND_API}/cameras/${camToDelete.id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${token}` }
        });
        if (res.ok) {
            fetchCameras();
            setCamToDelete(null);
            notify("success", "Camera deleted successfully.");
            if (pageCameras.length === 1 && page > 0) setPage(page - 1);
        }
        setSaving(false);
    };

    // ─── RENDER ──────────────────────────────────────────────────────────────

    const totalPages = Math.max(1, Math.ceil(cameras.length / PAGE_SIZE));
    const pageCameras = cameras.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

    const padded: (Camera | null)[] = [
        ...pageCameras,
        ...Array(PAGE_SIZE - pageCameras.length).fill(null),
    ];

    return (
        <div className="flex flex-col h-screen bg-[#09090b] text-zinc-100 overflow-hidden relative font-sans">
            <Navbar />

            {/* --- Toast Notifications --- */}
            {notification && (
                <div className={`fixed bottom-16 right-6 z-50 flex items-start gap-3 px-4 py-3 rounded-xl shadow-2xl backdrop-blur-md border animate-in slide-in-from-bottom-5 fade-in duration-300 ${notification.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400'
                    }`}>
                    {notification.type === 'success' ? <CheckCircle2 className="h-4 w-4 mt-0.5" /> : <AlertCircle className="h-4 w-4 mt-0.5" />}
                    <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-medium tracking-wide">{notification.text}</span>
                        {notification.copyId && (
                            <div className="flex items-center gap-2">
                                <code className="text-[11px] bg-black/30 px-2 py-1 rounded font-mono text-emerald-300">{notification.copyId}</code>
                                <button
                                    onClick={() => navigator.clipboard.writeText(notification.copyId!)}
                                    className="text-[10px] text-emerald-300 hover:text-emerald-200 underline underline-offset-2"
                                >
                                    Copy
                                </button>
                            </div>
                        )}
                    </div>
                    {notification.copyId && (
                        <button onClick={() => setNotification(null)} className="text-emerald-400/60 hover:text-emerald-300 ml-2">✕</button>
                    )}
                </div>
            )}
            {/* --- Modals Overlay --- */}
            {(editingCam || isAddOpen || camToDelete) && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">

                    {/* Add Camera Modal */}
                    {isAddOpen && (
                        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-7 w-full max-w-md shadow-[0_0_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-xl font-semibold text-white mb-6 tracking-tight">Add New Camera</h2>
                            <form onSubmit={handleCreateCamera} className="space-y-5">
                                <div className="space-y-2">
                                    <label className="text-[13px] font-medium text-zinc-400">Camera Name</label>
                                    <Input required value={newCam.name} onChange={e => setNewCam({ ...newCam, name: e.target.value })} className="bg-zinc-900/50 border-white/5 text-white focus-visible:ring-1 focus-visible:ring-white/20 h-11 rounded-xl transition-all" placeholder="e.g. Warehouse Cam 01" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[13px] font-medium text-zinc-400">Location</label>
                                    <Input required value={newCam.location} onChange={e => setNewCam({ ...newCam, location: e.target.value })} className="bg-zinc-900/50 border-white/5 text-white focus-visible:ring-1 focus-visible:ring-white/20 h-11 rounded-xl transition-all" placeholder="e.g. North Loading Dock" />
                                </div>

                                <div className="animate-in fade-in slide-in-from-top-2 bg-blue-500/5 border border-blue-500/20 rounded-xl p-3.5">
                                    <p className="text-[11px] text-blue-300/90 leading-relaxed">
                                        No connection needed here — after creating this camera, copy its ID and set it as <code className="text-blue-200">CAMERA_ID</code> in the edge device's <code className="text-blue-200">.env</code> file.
                                    </p>
                                </div>
                                <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-white/5">
                                    <Button type="button" variant="ghost" onClick={() => setIsAddOpen(false)} className="text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg font-medium">Cancel</Button>
                                    <Button type="submit" disabled={saving} className="bg-white text-zinc-950 hover:bg-zinc-200 rounded-lg font-medium shadow-lg shadow-white/10 transition-all">
                                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add Camera"}
                                    </Button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Edit Camera Modal */}
                    {editingCam && (
                        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-7 w-full max-w-md shadow-[0_0_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-xl font-semibold text-white mb-6 tracking-tight">Edit Camera</h2>
                            <form onSubmit={handleSaveEdit} className="space-y-5">
                                <div className="space-y-2">
                                    <label className="text-[13px] font-medium text-zinc-400">Camera Name</label>
                                    <Input required value={editName} onChange={e => setEditName(e.target.value)} className="bg-zinc-900/50 border-white/5 text-white focus-visible:ring-1 focus-visible:ring-white/20 h-11 rounded-xl transition-all" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[13px] font-medium text-zinc-400">Location</label>
                                    <Input required value={editLocation} onChange={e => setEditLocation(e.target.value)} className="bg-zinc-900/50 border-white/5 text-white focus-visible:ring-1 focus-visible:ring-white/20 h-11 rounded-xl transition-all" />
                                </div>
                                <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-white/5">
                                    <Button type="button" variant="ghost" onClick={() => setEditingCam(null)} className="text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg font-medium">Cancel</Button>
                                    <Button type="submit" disabled={saving} className="bg-white text-zinc-950 hover:bg-zinc-200 rounded-lg font-medium shadow-lg shadow-white/10 transition-all">
                                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Changes"}
                                    </Button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Delete Confirmation Modal */}
                    {camToDelete && (
                        <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-7 w-full max-w-md shadow-[0_0_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-xl font-semibold text-white tracking-tight">Delete Camera</h2>
                            <div className="bg-red-500/10 border border-red-500/10 p-4 rounded-xl mt-5">
                                <p className="text-[14px] leading-relaxed text-red-200/90">
                                    Are you sure you want to delete <strong className="text-red-100 font-semibold">{camToDelete.name}</strong>?
                                    <br /><br />This will permanently delete all incident logs and detection history associated with this camera. This action cannot be undone.
                                </p>
                            </div>
                            <div className="flex justify-end gap-3 mt-8">
                                <Button variant="ghost" onClick={() => setCamToDelete(null)} className="text-zinc-400 hover:text-white hover:bg-white/5 rounded-lg font-medium">Cancel</Button>
                                <Button onClick={handleDeleteCamera} disabled={saving} className="bg-red-600 text-white hover:bg-red-700 rounded-lg font-medium shadow-lg shadow-red-900/20 transition-all">
                                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Delete"}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* --- Main Dashboard Grid --- */}
            <main className="flex-1 grid grid-cols-2 grid-rows-2 gap-4 p-6 min-h-0">
                {loading ? (
                    <div className="col-span-2 row-span-2 flex items-center justify-center">
                        <Loader2 className="h-8 w-8 animate-spin text-zinc-600" />
                    </div>
                ) : padded.map((cam, i) => {
                    if (!cam) {
                        return (
                            <div key={`empty-${i}`} className="border border-white/5 bg-zinc-900/20 flex flex-col items-center justify-center rounded-2xl transition-all duration-300">
                                <div className="h-10 w-10 rounded-full bg-zinc-800/50 flex items-center justify-center mb-3">
                                    <Plus className="h-4 w-4 text-zinc-600" />
                                </div>
                                <span className="text-[11px] text-zinc-600 tracking-widest uppercase font-medium">Empty Slot</span>
                            </div>
                        );
                    }

                    return (
                        <div key={cam.id} className="relative group rounded-2xl overflow-hidden border border-white/5 bg-zinc-900/30 flex flex-col hover:border-white/10 hover:shadow-2xl hover:shadow-black/50 transition-all duration-300">

                            {/* Hover Actions Menu (Pill styling) */}
                            <div className="absolute top-2 right-4 z-10 opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-1 group-hover:translate-y-0 flex gap-2">
                                <Button size="icon" variant="secondary" onClick={() => { setEditingCam(cam); setEditName(cam.name); setEditLocation(cam.location); }} className="h-9 w-9 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md border border-white/10 transition-all shadow-lg" title="Edit Camera">
                                    <Edit2 className="h-4 w-4" />
                                </Button>
                                <Button size="icon" variant="secondary" onClick={() => setCamToDelete(cam)} className="h-9 w-9 rounded-full bg-black/40 hover:bg-red-500/80 hover:text-white hover:border-red-500/50 text-zinc-300 backdrop-blur-md border border-white/10 transition-all shadow-lg" title="Delete Camera">
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>

                            {/* Camera Feed Components */}
                            <div className="flex-1 min-h-0 bg-black/20">
                                <EdgeCameraCard id={cam.id} name={cam.name} location={cam.location} />
                            </div>
                        </div>
                    );
                })}
            </main>

            {/* ── Footer: pagination + add button ── */}
            <footer className="h-16 flex items-center justify-between px-6 border-t border-white/5 shrink-0 bg-zinc-950/50 backdrop-blur-md">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1 bg-zinc-900/50 border border-white/5 rounded-full px-2 py-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-all" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>

                        <div className="flex items-center gap-2 px-2">
                            {Array.from({ length: totalPages }).map((_, i) => (
                                <button
                                    key={i} onClick={() => setPage(i)}
                                    className={`h-1.5 rounded-full transition-all duration-300 ${i === page ? "w-5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.5)]" : "w-1.5 bg-zinc-700 hover:bg-zinc-500"}`}
                                    aria-label={`Page ${i + 1}`}
                                />
                            ))}
                        </div>

                        <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-all" onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>

                    <span className="text-[12px] text-zinc-500 font-medium tracking-wide">
                        {cameras.length === 0 ? "0 cameras" : `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, cameras.length)} of ${cameras.length}`}
                    </span>
                </div>

                <div className="flex items-center gap-5">
                    <span className="text-[10px] tracking-widest text-zinc-600 uppercase hidden sm:inline-block font-medium">
                        © Computer Division, RRCAT
                    </span>
                    <Button
                        onClick={() => setIsAddOpen(true)}
                        size="sm"
                        className="h-8 px-4 bg-white text-black hover:bg-zinc-200 rounded-lg shadow-lg shadow-white/5 font-medium transition-all"
                    >
                        <Plus className="h-3 w-3 mr-1" /> Add Camera
                    </Button>
                </div>
            </footer>
        </div>
    );
}