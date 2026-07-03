// frontend/src/pages/LogsPage.tsx
import { useEffect, useState, useCallback, useMemo } from "react";
import Navbar from "../components/Navbar";
import SummaryCard from "../components/SummaryCard";
import TimelineDrawer from "../components/TimelineDrawer";
import {
    Flame, AlertTriangle, Siren, Clock,
    ChevronLeft, ChevronRight, Search, X,
    ChevronDown, ChevronsUpDown, ArrowUp, ArrowDown,
} from "lucide-react";
import type { IncidentSummary, Incident, IncidentStatus } from "../types/incident";
import { BACKEND_API } from "../config";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
    useReactTable,
    getCoreRowModel,
    getFilteredRowModel,
    getSortedRowModel,
    getGroupedRowModel,
    getExpandedRowModel,
    flexRender,
    createColumnHelper,
    type SortingState,
    type ColumnFiltersState,
    type GroupingState,
    type ExpandedState,
    type FilterFn,
} from "@tanstack/react-table";

import { useAuth } from "../context/AuthContext";

const PAGE_SIZE = 10;


const col = createColumnHelper<Incident>();

const STATUS_STYLES: Record<string, string> = {
    suspected: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    verifying: "bg-blue-500/10   text-blue-400   border-blue-500/20",
    confirmed: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    escalated: "bg-red-500/10    text-red-400    border-red-500/20",
    clear:     "bg-zinc-500/10   text-zinc-400   border-zinc-500/20",
};

const ALL_STATUSES: IncidentStatus[] = ["suspected", "verifying", "confirmed", "escalated", "clear"];

function formatDuration(ms: number) {
    const s = Math.floor(ms / 1000);
    if (s < 60)   return `${s}s`;
    if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
    return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

function getPageRange(current: number, total: number): (number | "…")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i);
    const pages: (number | "…")[] = [0];
    if (current > 2) pages.push("…");
    const start = Math.max(1, current - 1);
    const end   = Math.min(total - 2, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 3) pages.push("…");
    pages.push(total - 1);
    return pages;
}

const statusFilterFn: FilterFn<Incident> = (row, columnId, filterValue: IncidentStatus[]) => {
    if (!filterValue || filterValue.length === 0) return true;
    return filterValue.includes(row.getValue(columnId));
};
statusFilterFn.autoRemove = (val: IncidentStatus[]) => !val || val.length === 0;

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Logs() {
    const token = useAuth()
    
    const [summary, setSummary]     = useState<IncidentSummary | null>(null);
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [total, setTotal]         = useState(0);
    const [page, setPage]           = useState(0);
    const [loading, setLoading]     = useState(true);
    const [selected, setSelected]   = useState<Incident | null>(null);
    
    const [globalFilter, setGlobalFilter]     = useState("");
    const [columnFilters, setColumnFilters]   = useState<ColumnFiltersState>([]);
    const [sorting, setSorting]               = useState<SortingState>([]);
    const [grouping, setGrouping]             = useState<GroupingState>([]);
    const [expanded, setExpanded]             = useState<ExpandedState>({});
    const [statusFilter, setStatusFilter]     = useState<IncidentStatus[]>([]);
    const [statusDropOpen, setStatusDropOpen] = useState(false);

    useEffect(() => {
        fetch(`${BACKEND_API}/incidents/summary`,{
            headers: {"Authorization":`Bearer ${token}`}
        })
            .then(r => r.json())
            .then((s: IncidentSummary) => { setSummary(s); setTotal(s.total ?? 0); });
    }, []);

    const fetchPage = useCallback((p: number) => {
        setLoading(true);
        fetch(`${BACKEND_API}/incidents?limit=${PAGE_SIZE}&offset=${p * PAGE_SIZE}`, {
            headers: {"Authorization":`Bearer ${token}`}
        })
            .then(r => r.json())
            .then((rows: Incident[]) => { setIncidents(rows); setPage(p); })
            .finally(() => setLoading(false));
    }, [token]);

    useEffect(() => { fetchPage(0); }, [fetchPage]);

    useEffect(() => {
        setColumnFilters(prev => {
            const rest = prev.filter(f => f.id !== "status");
            return statusFilter.length > 0 ? [...rest, { id: "status", value: statusFilter }] : rest;
        });
    }, [statusFilter]);

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    const columns = useMemo(() => [
        col.accessor("camera_name", { // Changed from camera_id
            header: "Camera",
            cell: info => {
                const location = info.row.original.camera_location; // Grab joined location
                return (
                    <div className="flex flex-col">
                        <span className="font-semibold text-zinc-200">{info.getValue<string>()}</span>
                        <span className="text-[10px] text-zinc-500">{location}</span>
                    </div>
                );
            },
            enableGrouping: true,
        }),
        col.accessor("status", {
            header: "Status",
            filterFn: statusFilterFn,
            enableGrouping: true,
            cell: info => {
                const status = info.getValue<string>();
                const inc = info.row.original;
                const wasEscalated = inc?.events?.some(e => e.state === "escalated");
                return (
                    <div className="flex items-center gap-1">
                        <span className={`px-2 py-0.5 rounded border text-xs font-medium ${STATUS_STYLES[status] ?? ""}`}>
                            {status}
                        </span>
                        {wasEscalated && status !== "escalated" && (
                            <span className="text-red-500 text-xs" title="Previously escalated">⚠️</span>
                        )}
                    </div>
                );
            },
        }),
        col.accessor("detections", {
            header: "Detections",
            cell: info => {
                const d = info.getValue<string[]>();
                return <span className="capitalize text-zinc-300">{Array.isArray(d) && d.length > 0 ? d.join(", ") : "—"}</span>;
            },
            enableSorting: false,
            enableGrouping: false,
        }),
        col.accessor("started_at", {
            header: "Started",
            cell: info => <span className="text-zinc-400 text-xs">{new Date(info.getValue<string>()).toLocaleString()}</span>,
            enableGrouping: false,
        }),
        col.accessor("ended_at", {
            header: "Ended",
            cell: info => {
                const v = info.getValue<string | null>();
                return <span className="text-zinc-400 text-xs">{v ? new Date(v).toLocaleString() : "—"}</span>;
            },
            enableGrouping: false,
        }),
        col.accessor("acknowledged_by", {
            header: "Ack By",
            cell: info => {
                const user = info.getValue<string | null>();
                return <span className="text-zinc-400 text-xs">{user || "—"}</span>;
            },
            enableGrouping: false,
        }),
        col.accessor("acknowledged_at", {
            header: "Ack At",
            cell: info => {
                const v = info.getValue<string | null>();
                return <span className="text-zinc-400 text-xs">{v ? new Date(v).toLocaleString() : "—"}</span>;
            },
            enableGrouping: false,
        }),
        col.display({
            id: "duration",
            header: "Duration",
            cell: info => {
                const { started_at, ended_at } = info.row.original ?? {};
                if (!started_at) return "—";
                const started = new Date(started_at);
                const ended = ended_at ? new Date(ended_at) : null;
                return <span className="text-zinc-400 text-xs">{ended ? formatDuration(ended.getTime() - started.getTime()) : "ongoing"}</span>;
            },
            enableSorting: false,
            enableGrouping: false,
        }),
        col.display({
            id: "actions",
            header: "",
            cell: info => (
                <button
                    onClick={() => setSelected(info.row.original)}
                    className="text-xs text-zinc-500 hover:text-zinc-200 transition-colors whitespace-nowrap"
                >
                    Timeline →
                </button>
            ),
            enableSorting: false,
            enableGrouping: false,
        }),
    ], []);

    const table = useReactTable({
        data: incidents,
        columns,
        state: { globalFilter, columnFilters, sorting, grouping, expanded },
        onGlobalFilterChange: setGlobalFilter,
        onColumnFiltersChange: setColumnFilters,
        onSortingChange: setSorting,
        onGroupingChange: setGrouping,
        onExpandedChange: setExpanded,
        getCoreRowModel:     getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getSortedRowModel:   getSortedRowModel(),
        getGroupedRowModel:  getGroupedRowModel(),
        getExpandedRowModel: getExpandedRowModel(),
        autoResetExpanded: false,
        globalFilterFn: "includesString",
    });

    const hasActiveFilters = globalFilter || statusFilter.length > 0;

    // ── Layout: h-screen flex-col so table scrolls and pagination sticks ──────
    return (
        <div className="flex flex-col h-screen bg-zinc-950 overflow-hidden">
            <Navbar />

            {/* ── Summary cards — fixed height ── */}
            <section className="grid grid-cols-4 gap-4 px-6 py-4 shrink-0">
                <SummaryCard title="Total"      count={summary?.total}     icon={Flame}         loading={!summary} />
                <SummaryCard title="Confirmed"  count={summary?.confirmed} icon={AlertTriangle}  loading={!summary} />
                <SummaryCard title="Escalated"  count={summary?.escalated} icon={Siren}          loading={!summary} />
                <SummaryCard title="Last Alarm" lastAlarm={summary?.last_alarm ?? undefined} icon={Clock} loading={!summary} />
            </section>

            {/* ── Toolbar — fixed height ── */}
            <div className="flex items-center gap-2 flex-wrap px-6 pb-3 shrink-0">

                {/* Global search */}
                <div className="relative flex-1 min-w-48 max-w-xs">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500 pointer-events-none" />
                    <Input
                        value={globalFilter}
                        onChange={e => setGlobalFilter(e.target.value)}
                        placeholder="Search camera, detections…"
                        className="pl-8 h-8 bg-zinc-900 border-zinc-700 text-zinc-200 placeholder:text-zinc-600 text-xs focus-visible:ring-zinc-600"
                    />
                    {globalFilter && (
                        <button onClick={() => setGlobalFilter("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300">
                            <X className="h-3 w-3" />
                        </button>
                    )}
                </div>

                {/* Status multi-select */}
                <div className="relative">
                    <button
                        onClick={() => setStatusDropOpen(o => !o)}
                        className={`flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors
                            ${statusFilter.length > 0
                                ? "bg-zinc-800 border-zinc-600 text-zinc-200"
                                : "bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200 hover:border-zinc-600"
                            }`}
                    >
                        Status
                        {statusFilter.length > 0 && (
                            <span className="bg-zinc-600 text-zinc-200 text-[10px] font-bold rounded px-1">{statusFilter.length}</span>
                        )}
                        <ChevronDown className="h-3 w-3" />
                    </button>
                    {statusDropOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setStatusDropOpen(false)} />
                            <div className="absolute top-9 left-0 z-20 w-40 bg-zinc-900 border border-zinc-700 rounded-md shadow-xl py-1">
                                {ALL_STATUSES.map(s => (
                                    <button key={s} onClick={() => setStatusFilter(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])}
                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-zinc-800 transition-colors">
                                        <span className={`w-3 h-3 rounded-sm border flex items-center justify-center shrink-0 ${statusFilter.includes(s) ? "bg-zinc-500 border-zinc-400" : "border-zinc-600"}`}>
                                            {statusFilter.includes(s) && <span className="text-white text-[8px] leading-none">✓</span>}
                                        </span>
                                        <span className={`capitalize ${STATUS_STYLES[s]?.split(" ")[1] ?? "text-zinc-400"}`}>{s}</span>
                                    </button>
                                ))}
                                {statusFilter.length > 0 && (
                                    <div className="border-t border-zinc-800 mt-1 pt-1">
                                        <button onClick={() => setStatusFilter([])} className="w-full text-left px-3 py-1.5 text-[10px] text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors">
                                            Clear filter
                                        </button>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* Group by */}
                <div className="flex items-center gap-0 border border-zinc-700 rounded-md overflow-hidden">
                    <span className="px-2 text-[10px] text-zinc-500 uppercase tracking-wider font-mono border-r border-zinc-700 h-8 flex items-center">
                        Group
                    </span>
                    {([
                        { label: "None",   value: [] as GroupingState },
                        { label: "Camera", value: ["camera_name"] },
                        { label: "Status", value: ["status"] },
                    ] as const).map(opt => {
                        const active = JSON.stringify(grouping) === JSON.stringify(opt.value);
                        return (
                            <button key={opt.label} onClick={() => { setGrouping(opt.value as GroupingState); setExpanded({}); }}
                                className={`h-8 px-3 text-xs font-medium transition-colors
                                    ${active ? "bg-zinc-700 text-white" : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800"}`}>
                                {opt.label}
                            </button>
                        );
                    })}
                </div>

                {/* Clear all */}
                {hasActiveFilters && (
                    <button onClick={() => { setGlobalFilter(""); setStatusFilter([]); }}
                        className="flex items-center gap-1 h-8 px-3 text-xs text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-md hover:border-zinc-500 transition-colors">
                        <X className="h-3 w-3" /> Clear
                    </button>
                )}

                {/* Active chips */}
                <div className="flex items-center gap-1 flex-wrap">
                    {statusFilter.map(s => (
                        <span key={s} className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium ${STATUS_STYLES[s] ?? ""}`}>
                            {s}
                            <button onClick={() => setStatusFilter(prev => prev.filter(x => x !== s))}><X className="h-2.5 w-2.5" /></button>
                        </span>
                    ))}
                </div>

                <span className="ml-auto text-[10px] text-zinc-600 font-mono">
                    {table.getFilteredRowModel().rows.length} rows
                </span>
            </div>

            {/* ── Table — flex-1, scrollable ── */}
            <div className="flex-1 min-h-0 px-6 overflow-y-auto">
                {loading ? (
                    <TableSkeleton />
                ) : (
                    <div className="rounded-lg border border-zinc-800 overflow-hidden">
                        <table className="w-full text-sm text-left text-zinc-300">
                            <thead className="bg-zinc-900 text-zinc-400 uppercase text-xs sticky top-0 z-10">
                                {table.getHeaderGroups().map(hg => (
                                    <tr key={hg.id}>
                                        {hg.headers.map(header => (
                                            <th key={header.id} className="px-4 py-3 select-none">
                                                {header.isPlaceholder ? null : (
                                                    <div
                                                        className={`flex items-center gap-1.5 ${header.column.getCanSort() ? "cursor-pointer hover:text-zinc-200 transition-colors" : ""}`}
                                                        onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
                                                    >
                                                        {flexRender(header.column.columnDef.header, header.getContext())}
                                                        {header.column.getCanSort() && (
                                                            header.column.getIsSorted() === "asc"  ? <ArrowUp   className="h-3 w-3 text-zinc-300" /> :
                                                            header.column.getIsSorted() === "desc" ? <ArrowDown className="h-3 w-3 text-zinc-300" /> :
                                                            <ChevronsUpDown className="h-3 w-3 text-zinc-600" />
                                                        )}
                                                    </div>
                                                )}
                                            </th>
                                        ))}
                                    </tr>
                                ))}
                            </thead>
                            <tbody className="divide-y divide-zinc-800">
                                {table.getRowModel().rows.length === 0 ? (
                                    <tr>
                                        <td colSpan={columns.length} className="px-4 py-10 text-center text-zinc-500">
                                            {hasActiveFilters ? "No incidents match your filters." : "No incidents recorded yet."}
                                        </td>
                                    </tr>
                                ) : (
                                    table.getRowModel().rows.map(row => (
                                        row.getIsGrouped() ? (
                                            <tr key={row.id}
                                                className="bg-zinc-900/70 cursor-pointer hover:bg-zinc-900 transition-colors"
                                                onClick={row.getToggleExpandedHandler()}>
                                                {row.getVisibleCells().map(cell => (
                                                    <td key={cell.id} className="px-4 py-2.5">
                                                        {cell.getIsGrouped() ? (
                                                            <span className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                                                                <ChevronDown className={`h-3 w-3 transition-transform ${row.getIsExpanded() ? "rotate-0" : "-rotate-90"}`} />
                                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                                <span className="text-zinc-500 font-normal">({row.subRows.length})</span>
                                                            </span>
                                                        ) : null}
                                                    </td>
                                                ))}
                                            </tr>
                                        ) : (
                                            <tr key={row.id}
                                                className={`bg-zinc-950 hover:bg-zinc-900 transition-colors ${row.depth > 0 ? "border-l-2 border-zinc-800" : ""}`}>
                                                {row.getVisibleCells().map(cell => (
                                                    <td key={cell.id} className="px-4 py-3">
                                                        {cell.getIsPlaceholder() ? null : flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                    </td>
                                                ))}
                                            </tr>
                                        )
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* ── Pagination — pinned to bottom, never scrolls away ── */}
            <footer className="shrink-0 flex items-center justify-between px-6 h-12 border-t border-zinc-800 bg-zinc-950">
                <span className="text-xs text-zinc-500 font-mono w-28">
                    {total === 0
                        ? "No incidents"
                        : `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} of ${total}`}
                </span>

                <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon"
                        className="h-7 w-7 text-zinc-500 hover:text-white hover:bg-zinc-800 disabled:opacity-25"
                        onClick={() => fetchPage(0)} disabled={page === 0 || loading} title="First page">
                        <ChevronLeft className="h-3 w-3" /><ChevronLeft className="h-3 w-3 -ml-2.5" />
                    </Button>
                    <Button variant="ghost" size="icon"
                        className="h-7 w-7 text-zinc-500 hover:text-white hover:bg-zinc-800 disabled:opacity-25"
                        onClick={() => fetchPage(page - 1)} disabled={page === 0 || loading}>
                        <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>

                    <div className="flex items-center gap-1 px-1">
                        {getPageRange(page, totalPages).map((p, i) =>
                            p === "…" ? (
                                <span key={`e${i}`} className="text-zinc-600 text-xs px-1">…</span>
                            ) : (
                                <button key={p} onClick={() => fetchPage(p as number)} disabled={loading}
                                    className={`h-7 w-7 rounded text-xs font-mono transition-colors disabled:pointer-events-none
                                        ${p === page ? "bg-zinc-700 text-white" : "text-zinc-500 hover:text-white hover:bg-zinc-800"}`}>
                                    {(p as number) + 1}
                                </button>
                            )
                        )}
                    </div>

                    <Button variant="ghost" size="icon"
                        className="h-7 w-7 text-zinc-500 hover:text-white hover:bg-zinc-800 disabled:opacity-25"
                        onClick={() => fetchPage(page + 1)} disabled={page >= totalPages - 1 || loading}>
                        <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon"
                        className="h-7 w-7 text-zinc-500 hover:text-white hover:bg-zinc-800 disabled:opacity-25"
                        onClick={() => fetchPage(totalPages - 1)} disabled={page >= totalPages - 1 || loading} title="Last page">
                        <ChevronRight className="h-3 w-3" /><ChevronRight className="h-3 w-3 -ml-2.5" />
                    </Button>
                </div>

                <span className="text-xs text-zinc-600 font-mono w-28 text-right">{PAGE_SIZE} / page</span>
            </footer>

            {selected && <TimelineDrawer incident={selected} onClose={() => setSelected(null)} />}
        </div>
    );
}

function TableSkeleton() {
    return (
        <div className="rounded-lg border border-zinc-800 overflow-hidden animate-pulse">
            <div className="h-10 bg-zinc-900" />
            {[...Array(PAGE_SIZE)].map((_, i) => (
                <div key={i} className="h-12 bg-zinc-950 border-t border-zinc-800" />
            ))}
        </div>
    );
}