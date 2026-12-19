"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheck,
  Lock,
  Search,
  RefreshCw,
  Download,
  User,
  Clock,
  Globe,
  Eye,
  X,
  ArrowRight,
  Activity,
  Layers,
  Users,
  FileText,
} from "lucide-react";
import { PageLoadingState, SyncingIndicator } from "@/components/shared/loading-states";

export interface AuditLogEntry {
  id: string;
  userId?: string | null;
  userName: string;
  userEmail?: string | null;
  userRole?: string | null;
  module: string;
  action: string;
  entity: string;
  entityId: string;
  summary?: string | null;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
  method?: string | null;
  path?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
}

interface AuditStats {
  totalLogs: number;
  todayLogs: number;
  uniqueUsersCount: number;
  modulesCount: number;
}

interface AuditFilters {
  users: string[];
  modules: string[];
  actions: string[];
}

function getActionBadgeClass(action: string) {
  switch (action.toUpperCase()) {
    case "CREATE":
    case "POST":
    case "SUBMIT":
      return "bg-[#EAF4EE] text-[#28764A] border-[#BCDDCB]";
    case "UPDATE":
    case "STOCK_MOVEMENT":
      return "bg-[#FCF4E8] text-[#A96B13] border-[#F3DBB6]";
    case "DELETE":
    case "REVERSE":
      return "bg-[#FBECEB] text-[#B83C32] border-[#F4C4C0]";
    case "SIGN_IN":
      return "bg-[#F2EBD8] text-[#493020] border-[#D6CEBE]";
    default:
      return "bg-neutral-100 text-neutral-700 border-neutral-200";
  }
}

function getModuleBadgeClass(mod: string) {
  switch (mod.toUpperCase()) {
    case "SALES":
      return "bg-amber-50 text-amber-900 border-amber-200";
    case "INVENTORY":
      return "bg-emerald-50 text-emerald-900 border-emerald-200";
    case "FINANCE":
      return "bg-indigo-50 text-indigo-900 border-indigo-200";
    case "CUSTOMERS":
      return "bg-sky-50 text-sky-900 border-sky-200";
    case "PARTNERS":
      return "bg-purple-50 text-purple-900 border-purple-200";
    case "PACKING":
    case "BOMS":
      return "bg-orange-50 text-orange-900 border-orange-200";
    case "AUTH":
      return "bg-stone-100 text-stone-800 border-stone-300";
    default:
      return "bg-[#FCFAF3] text-[#493020] border-[#E8E2D5]";
  }
}

function formatDateTimeIST(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function formatFieldValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

function computeDiffRows(before: any, after: any) {
  if (!before || !after || typeof before !== "object" || typeof after !== "object") {
    return [];
  }
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  return keys
    .map((key) => {
      const oldVal = before[key];
      const newVal = after[key];
      const changed = JSON.stringify(oldVal) !== JSON.stringify(newVal);
      return { key, oldVal, newVal, changed };
    })
    .filter((row) => row.changed);
}

export function AuditLogViewer() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [stats, setStats] = useState<AuditStats>({
    totalLogs: 0,
    todayLogs: 0,
    uniqueUsersCount: 0,
    modulesCount: 0,
  });
  const [filterOptions, setFilterOptions] = useState<AuditFilters>({
    users: [],
    modules: [],
    actions: [],
  });

  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [actionFilter, setActionFilter] = useState("ALL");
  const [userFilter, setUserFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchLogs = useCallback(
    async (opts?: { append?: boolean; nextOffset?: number }) => {
      const append = opts?.append ?? false;
      const offset = opts?.nextOffset ?? 0;

      if (append) {
        setLoadingMore(true);
      } else if (logs.length > 0) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const params = new URLSearchParams({
          limit: "50",
          offset: String(offset),
        });
        if (moduleFilter !== "ALL") params.set("module", moduleFilter);
        if (actionFilter !== "ALL") params.set("action", actionFilter);
        if (userFilter !== "ALL") params.set("user", userFilter);
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

        const res = await fetch(`/api/audit-logs?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (append) {
            setLogs((prev) => [...prev, ...(data.logs || [])]);
          } else {
            setLogs(data.logs || []);
          }
          setTotal(data.total || 0);
          setHasMore(Boolean(data.hasMore));
          if (data.stats) setStats(data.stats);
          if (data.filters) setFilterOptions(data.filters);
        }
      } catch (err) {
        console.error("Failed to fetch audit logs:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moduleFilter, actionFilter, userFilter, debouncedSearch]
  );

  useEffect(() => {
    fetchLogs({ append: false, nextOffset: 0 });
  }, [fetchLogs]);

  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const headers = [
      "Audit ID",
      "Timestamp",
      "User Name",
      "User Email",
      "Role",
      "Module",
      "Action",
      "Entity",
      "Entity ID",
      "Summary",
      "Method",
      "Path",
      "IP Address",
      "Before JSON",
      "After JSON",
    ];

    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

    const rows = logs.map((l) => [
      esc(l.id),
      esc(l.createdAt),
      esc(l.userName),
      esc(l.userEmail || ""),
      esc(l.userRole || ""),
      esc(l.module),
      esc(l.action),
      esc(l.entity),
      esc(l.entityId),
      esc(l.summary || ""),
      esc(l.method || ""),
      esc(l.path || ""),
      esc(l.ipAddress || ""),
      esc(l.before ? JSON.stringify(l.before) : ""),
      esc(l.after ? JSON.stringify(l.after) : ""),
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vedro_immutable_audit_log_${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <PageLoadingState
        title="Loading immutable audit history..."
        subtitle="Fetching permanent CRM change records and user activity logs"
        cards={4}
        rows={6}
      />
    );
  }

  const diffRows = selectedLog ? computeDiffRows(selectedLog.before, selectedLog.after) : [];

  return (
    <div className="space-y-5 vedro-fade-in">
      {/* Immutability Security Banner */}
      <div className="bg-[#493020] text-[#FCFAF3] rounded-2xl p-4 sm:p-5 border border-[#3b2619] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E4BF22]/15 border border-[#E4BF22]/40 flex items-center justify-center shrink-0 mt-0.5">
            <Lock className="w-5 h-5 text-[#E4BF22]" />
          </div>
          <div>
            <div className="flex items-center flex-wrap gap-2">
              <h3 className="text-sm font-bold text-white">
                Permanent Append-Only Audit Ledger
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#E4BF22] text-[#493020]">
                <ShieldCheck className="w-3 h-3" />
                Database Locked
              </span>
            </div>
            <p className="text-xs text-[#F2EBD8]/80 mt-1 leading-relaxed">
              Every create, edit, stock movement, packing batch, reversal, deletion, and sign-in across Vedro CRM is recorded with the user&apos;s identity and full before/after details. Records are locked by a PostgreSQL trigger and cannot be modified or deleted.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {refreshing && <SyncingIndicator label="Refreshing..." />}
          <button
            type="button"
            onClick={() => fetchLogs({ append: false, nextOffset: 0 })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#3b2619] hover:bg-[#2F1E14] text-[#FCFAF3] border border-[#E4BF22]/25 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E4BF22] ${refreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={logs.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#E4BF22] hover:bg-[#cfac18] disabled:opacity-50 text-[#493020] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E8E2D5] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#77736A] uppercase tracking-wider">
            <span>Total Audit Events</span>
            <Activity className="w-4 h-4 text-[#493020]" />
          </div>
          <div className="text-2xl font-bold text-[#493020] mt-2 font-mono tabular-nums">
            {stats.totalLogs.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-[#77736A] mt-0.5">Permanent immutable entries</div>
        </div>

        <div className="bg-white border border-[#E8E2D5] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#77736A] uppercase tracking-wider">
            <span>Changes Today</span>
            <Clock className="w-4 h-4 text-[#A96B13]" />
          </div>
          <div className="text-2xl font-bold text-[#493020] mt-2 font-mono tabular-nums">
            {stats.todayLogs.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-[#77736A] mt-0.5">Recorded since midnight</div>
        </div>

        <div className="bg-white border border-[#E8E2D5] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#77736A] uppercase tracking-wider">
            <span>Active Users Logged</span>
            <Users className="w-4 h-4 text-[#28764A]" />
          </div>
          <div className="text-2xl font-bold text-[#493020] mt-2 font-mono tabular-nums">
            {stats.uniqueUsersCount}
          </div>
          <div className="text-[11px] text-[#77736A] mt-0.5">Distinct actors tracked</div>
        </div>

        <div className="bg-white border border-[#E8E2D5] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#77736A] uppercase tracking-wider">
            <span>Modules Covered</span>
            <Layers className="w-4 h-4 text-[#7D8654]" />
          </div>
          <div className="text-2xl font-bold text-[#493020] mt-2 font-mono tabular-nums">
            {stats.modulesCount}
          </div>
          <div className="text-[11px] text-[#77736A] mt-0.5">Across CRM operations</div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#E8E2D5] rounded-2xl p-3.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#77736A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user name, order number, SKU, customer, summary, or ID..."
            className="w-full text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl pl-9 pr-3 py-2 text-[#29271F] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl px-3 py-2 font-semibold text-[#493020] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
          >
            <option value="ALL">All Modules</option>
            {filterOptions.modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl px-3 py-2 font-semibold text-[#493020] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
          >
            <option value="ALL">All Actions</option>
            {filterOptions.actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl px-3 py-2 font-semibold text-[#493020] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
          >
            <option value="ALL">All Users</option>
            {filterOptions.users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white border border-[#E8E2D5] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-[#FCFAF3] border-b border-[#E8E2D5] flex items-center justify-between text-xs font-bold text-[#77736A]">
          <span>
            Showing {logs.length} of {total.toLocaleString("en-IN")} matching audit events
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#493020] uppercase tracking-wider">
            <Lock className="w-3 h-3 text-[#A96B13]" />
            Read-Only
          </span>
        </div>

        {logs.length === 0 ? (
          <div className="p-10 text-center text-[#77736A]">
            <FileText className="w-9 h-9 mx-auto mb-2 text-[#D6CEBE]" />
            <div className="text-sm font-bold text-[#493020]">No audit entries match your filters</div>
            <p className="text-xs mt-1 max-w-md mx-auto">
              All future CRM changes, orders, inventory updates, expenses, packing batches, and sign-ins will automatically appear here.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#E8E2D5]">
              {logs.map((log) => (
                <div key={log.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getModuleBadgeClass(
                          log.module
                        )}`}
                      >
                        {log.module}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getActionBadgeClass(
                          log.action
                        )}`}
                      >
                        {log.action}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[#77736A] shrink-0">
                      {formatDateTimeIST(log.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-[#29271F] leading-snug">
                    {log.summary || `${log.action} ${log.entity} (${log.entityId})`}
                  </p>

                  <div className="flex items-center justify-between pt-1">
                    <div className="text-[11px] text-[#77736A]">
                      <span className="font-bold text-[#493020]">{log.userName}</span>
                      {log.userRole ? ` • ${log.userRole}` : ""}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#493020] bg-[#F2EBD8] hover:bg-[#E8DFC7] border border-[#E8E2D5]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FCFAF3]/60 border-b border-[#E8E2D5] text-[10px] font-bold text-[#77736A] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Module</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Change Details</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3 text-center">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D5] text-[#29271F]">
                  {logs.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="hover:bg-[#FCFAF3] transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 font-mono text-[11px] text-[#77736A] whitespace-nowrap">
                        {formatDateTimeIST(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-[#493020]">{log.userName}</div>
                        <div className="text-[10px] text-[#77736A]">
                          {log.userRole || "USER"}
                          {log.userEmail ? ` • ${log.userEmail}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getModuleBadgeClass(
                            log.module
                          )}`}
                        >
                          {log.module}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getActionBadgeClass(
                            log.action
                          )}`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <div className="font-medium text-[#29271F] line-clamp-2">
                          {log.summary || `${log.action} ${log.entity}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-[#493020]">{log.entity}</div>
                        <div className="text-[10px] font-mono text-[#77736A] max-w-[130px] truncate">
                          {log.entityId}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#493020] bg-[#F2EBD8] hover:bg-[#E8DFC7] border border-[#E8E2D5] transition-colors"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {hasMore && (
              <div className="p-4 bg-[#FCFAF3] border-t border-[#E8E2D5] text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => fetchLogs({ append: true, nextOffset: logs.length })}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#493020] bg-white hover:bg-[#F2EBD8] border border-[#E8E2D5] disabled:opacity-50 transition-colors"
                >
                  {loadingMore ? "Loading older logs..." : "Load Older Audit Logs"}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Read-Only Audit Record Detail Drawer */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#493020]/50 backdrop-blur-xs">
          <div className="fixed inset-0" onClick={() => setSelectedLog(null)} />
          <div className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl border-l border-[#E8E2D5] flex flex-col overflow-hidden vedro-fade-in">
            {/* Drawer Header */}
            <div className="px-6 py-4 bg-[#493020] text-[#FCFAF3] flex items-center justify-between border-b border-[#3b2619]">
              <div>
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#E4BF22]" />
                  <h3 className="text-sm font-bold text-white">Immutable Audit Event Details</h3>
                </div>
                <p className="text-[11px] text-[#F2EBD8]/75 font-mono mt-0.5">
                  ID: {selectedLog.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg bg-[#3b2619] hover:bg-[#2F1E14] text-[#FCFAF3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Summary Banner */}
              <div className="bg-[#FCFAF3] border border-[#E8E2D5] rounded-2xl p-4">
                <div className="flex items-center flex-wrap gap-2 mb-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getModuleBadgeClass(
                      selectedLog.module
                    )}`}
                  >
                    {selectedLog.module}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getActionBadgeClass(
                      selectedLog.action
                    )}`}
                  >
                    {selectedLog.action}
                  </span>
                  {selectedLog.method && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-white text-[#493020] border border-[#E8E2D5]">
                      {selectedLog.method} {selectedLog.path || ""}
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-[#29271F]">
                  {selectedLog.summary || `${selectedLog.action} ${selectedLog.entity}`}
                </p>
              </div>

              {/* Actor & Request Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-white border border-[#E8E2D5] rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#77736A] mb-1">
                    <User className="w-3.5 h-3.5 text-[#493020]" />
                    <span>Performed By</span>
                  </div>
                  <div className="font-bold text-[#493020]">{selectedLog.userName}</div>
                  <div className="text-[11px] text-[#77736A]">
                    {selectedLog.userEmail || "No email"} • {selectedLog.userRole || "USER"}
                  </div>
                </div>

                <div className="bg-white border border-[#E8E2D5] rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#77736A] mb-1">
                    <Clock className="w-3.5 h-3.5 text-[#493020]" />
                    <span>Recorded At</span>
                  </div>
                  <div className="font-bold text-[#493020] font-mono">
                    {formatDateTimeIST(selectedLog.createdAt)}
                  </div>
                  <div className="text-[10px] text-[#77736A] font-mono">
                    {selectedLog.createdAt}
                  </div>
                </div>

                <div className="bg-white border border-[#E8E2D5] rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#77736A] mb-1">
                    <Layers className="w-3.5 h-3.5 text-[#493020]" />
                    <span>Target Record</span>
                  </div>
                  <div className="font-bold text-[#493020]">{selectedLog.entity}</div>
                  <div className="text-[11px] text-[#77736A] font-mono break-all">
                    {selectedLog.entityId}
                  </div>
                </div>

                <div className="bg-white border border-[#E8E2D5] rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#77736A] mb-1">
                    <Globe className="w-3.5 h-3.5 text-[#493020]" />
                    <span>Client / Network</span>
                  </div>
                  <div className="font-bold text-[#493020] font-mono">
                    {selectedLog.ipAddress || "Internal / Local"}
                  </div>
                  <div className="text-[10px] text-[#77736A] truncate" title={selectedLog.userAgent || ""}>
                    {selectedLog.userAgent || "—"}
                  </div>
                </div>
              </div>

              {/* Field-by-Field Diff Table (when both before and after exist) */}
              {diffRows.length > 0 && (
                <div className="border border-[#E8E2D5] rounded-2xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#FCFAF3] border-b border-[#E8E2D5] text-[11px] font-bold text-[#493020] uppercase tracking-wider">
                    Field-by-Field Changes ({diffRows.length})
                  </div>
                  <div className="divide-y divide-[#E8E2D5] text-xs">
                    {diffRows.map((row) => (
                      <div key={row.key} className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                        <div className="font-mono font-bold text-[#493020] text-[11px]">
                          {row.key}
                        </div>
                        <div className="sm:col-span-2 flex items-center flex-wrap gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#FBECEB] text-[#B83C32] font-mono text-[11px] line-through break-all">
                            {formatFieldValue(row.oldVal)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#77736A] shrink-0" />
                          <span className="px-2 py-0.5 rounded bg-[#EAF4EE] text-[#28764A] font-mono text-[11px] font-semibold break-all">
                            {formatFieldValue(row.newVal)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Before / After Full Snapshots */}
              <div className="grid grid-cols-1 gap-4">
                {selectedLog.before && (
                  <div className="border border-[#F4C4C0] rounded-2xl overflow-hidden">
                    <div className="px-4 py-2 bg-[#FBECEB] border-b border-[#F4C4C0] text-[11px] font-bold text-[#B83C32] uppercase tracking-wider">
                      Snapshot Before Change
                    </div>
                    <pre className="p-3.5 bg-white text-[11px] font-mono text-[#29271F] overflow-x-auto max-h-64">
                      {JSON.stringify(selectedLog.before, null, 2)}
                    </pre>
                  </div>
                )}

                {selectedLog.after && (
                  <div className="border border-[#BCDDCB] rounded-2xl overflow-hidden">
                    <div className="px-4 py-2 bg-[#EAF4EE] border-b border-[#BCDDCB] text-[11px] font-bold text-[#28764A] uppercase tracking-wider">
                      Snapshot After Change
                    </div>
                    <pre className="p-3.5 bg-white text-[11px] font-mono text-[#29271F] overflow-x-auto max-h-64">
                      {JSON.stringify(selectedLog.after, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* Immutable Lock Footer */}
            <div className="px-6 py-3 bg-[#FCFAF3] border-t border-[#E8E2D5] flex items-center justify-between text-[11px] text-[#77736A]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#493020]">
                <ShieldCheck className="w-4 h-4 text-[#28764A]" />
                Locked by PostgreSQL immutability trigger — cannot be edited or deleted
              </span>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-3 py-1.5 rounded-lg font-bold text-[#493020] bg-[#F2EBD8] hover:bg-[#E8DFC7]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
