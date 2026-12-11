"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Download,
  Layers,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import type { ChangeImpactReport } from "@/engine/impact";
import { buildMonthCalendar } from "@/engine/calendar";
import type {
  AppDatabaseState,
  AvailabilityType,
  CoveredAllocation,
  RosterEntry,
  RosterEntryStatus,
} from "@/types/roster";
import { AdminConfigPanel } from "./AdminConfigPanel";
import { ConflictAndChangePanel } from "./ConflictAndChangePanel";
import { EntryEditModal } from "./EntryEditModal";
import { RosterViews, type RosterViewMode } from "./RosterViews";
import { PlanningGovernancePanel } from "./PlanningGovernancePanel";

type ActiveTab = RosterViewMode | "conflicts" | "admin" | "planning";

export function RosterApp() {
  const [state, setState] = useState<AppDatabaseState | null>(null);
  const [persistenceMode, setPersistenceMode] = useState<string>("local-file");
  const [month, setMonth] = useState<string>("2026-12");
  const [activeTab, setActiveTab] = useState<ActiveTab>("company");
  const [preserveManual, setPreserveManual] = useState<boolean>(true);
  const [autoAssignBackups, setAutoAssignBackups] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "info" | "success" | "error";
    text: string;
    canForcePublish?: boolean;
  } | null>(null);
  const [editingEntry, setEditingEntry] = useState<RosterEntry | null>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const data = await res.json();
      setState(data.state);
      setPersistenceMode(data.persistenceMode);
      if (data.defaultMonth) setMonth(data.defaultMonth);
    } catch {
      setBanner({ type: "error", text: "Failed to load roster state." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleGenerate = async () => {
    setBusyAction("generate");
    setBanner(null);
    try {
      const res = await fetch("/api/roster/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month,
          preserveManualOverrides: preserveManual,
          autoAssignBackups,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate roster");
      setState(data.state);
      const crit = data.roster.summary.criticalConflicts;
      setBanner({
        type: crit > 0 ? "info" : "success",
        text:
          crit > 0
            ? `Generated ${month} roster (Draft) with ${crit} critical coverage gap(s) flagged for review.`
            : `Generated ${month} roster cleanly with 100% coverage!`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Error generating roster",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublish = async (forcePublish = false) => {
    const roster = state?.rosters[month];
    if (!roster) return;
    const nextStatus = roster.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    setBusyAction("publish");
    try {
      const res = await fetch("/api/roster/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, status: nextStatus, forcePublish }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setBanner({
          type: "error",
          text: data.error || "Roster cannot be published yet.",
          canForcePublish: Boolean(data.criticalConflicts && !data.approvalRequired),
        });
        setActiveTab(data.approvalRequired ? "planning" : "conflicts");
        return;
      }
      if (!res.ok) throw new Error(data.error);
      setState(data.state);
      setBanner({
        type: "success",
        text:
          nextStatus === "PUBLISHED"
            ? `Roster for ${month} published!`
            : `Roster for ${month} reverted to Draft.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update status",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = async () => {
    setBusyAction("reset");
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      const data = await res.json();
      setState(data.state);
      setMonth("2026-12");
      setBanner({
        type: "success",
        text: "Restored 32-employee realistic sample dataset.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveEntry = async (payload: {
    employeeId: string;
    date: string;
    status: RosterEntryStatus;
    coveredAllocations: CoveredAllocation[];
    notes?: string;
  }) => {
    const res = await fetch("/api/roster/entry", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to save entry");
    setState(data.state);
    setBanner({
      type: "info",
      text: `Updated schedule for ${payload.date} and re-validated roster (${data.roster.summary.criticalConflicts} critical conflict(s)).`,
    });
  };

  const handleResolveConflict = async (payload: {
    date: string;
    brandId: string;
    processId: string;
    targetEmployeeId: string;
    actionType: "ASSIGN_BACKUP" | "RECALL_WEEKLY_OFF";
  }) => {
    const res = await fetch("/api/roster/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, ...payload }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to apply resolution");
    setState(data.state);
    setBanner({
      type: "success",
      text: `Resolution applied on ${payload.date}. Remaining critical gaps: ${data.roster.summary.criticalConflicts}.`,
    });
  };

  const handleSimulateOrApplyLeave = async (payload: {
    month: string;
    employeeId: string;
    startDate: string;
    endDate: string;
    type: AvailabilityType;
    reason: string;
    apply: boolean;
  }): Promise<ChangeImpactReport | null> => {
    const res = await fetch("/api/roster/simulate-change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        month: payload.month,
        apply: payload.apply,
        event: {
          id: `avail-${Date.now()}`,
          employeeId: payload.employeeId,
          startDate: payload.startDate,
          endDate: payload.endDate,
          type: payload.type,
          reason: payload.reason,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: "error", text: data.error || "Simulation failed" });
      return null;
    }
    if (data.applied && data.state) {
      setState(data.state);
      setBanner({
        type: data.report.coverageMaintained ? "success" : "info",
        text: data.report.summaryMessage,
      });
    }
    return data.report as ChangeImpactReport;
  };

  const handleUpsertEntity = async (
    kind:
      | "pod"
      | "employee"
      | "process"
      | "brand"
      | "brandProcessConfig"
      | "assignment"
      | "publicHoliday"
      | "availabilityEvent",
    data: Record<string, unknown>
  ) => {
    const res = await fetch("/api/entities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, data }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Save failed");
    setState(json.state);
    setBanner({
      type: "success",
      text: `Saved ${kind} and re-validated active rosters.`,
    });
  };

  const handleDeleteEntity = async (
    kind:
      | "pod"
      | "employee"
      | "process"
      | "brand"
      | "brandProcessConfig"
      | "assignment"
      | "publicHoliday"
      | "availabilityEvent",
    id: string
  ) => {
    const res = await fetch("/api/entities", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "Delete failed");
    setState(json.state);
    setBanner({
      type: "info",
      text: `Removed ${kind} and re-validated active rosters.`,
    });
  };

  const handleExportCsv = () => {
    if (!state) return;
    const roster = state.rosters[month];
    if (!roster) return;
    const calendar = buildMonthCalendar(month, state.publicHolidays);
    const entryMap = new Map(
      roster.entries.map((e) => [`${e.employeeId}::${e.date}`, e])
    );

    const header = [
      "Employee",
      "Pod",
      "Role",
      ...calendar.map((d) => d.date),
    ];
    const rows = state.employees
      .filter((e) => e.active)
      .map((emp) => {
        const pod = state.pods.find((p) => p.id === emp.podId)?.name ?? "";
        const cells = calendar.map((d) => {
          const entry = entryMap.get(`${emp.id}::${d.date}`);
          if (!entry) return "";
          if (entry.status !== "WORKING") return entry.status;
          const brands = entry.coveredAllocations
            .map((a) => {
              const b = state.brands.find((x) => x.id === a.brandId)?.name;
              const p = state.processes.find((x) => x.id === a.processId)?.code;
              return `${b}:${p}`;
            })
            .join(" | ");
          return `WORKING (${brands})`;
        });
        return [emp.name, pod, emp.role, ...cells];
      });

    const csv = [header, ...rows]
      .map((r) =>
        r.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `smart-roster-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        Loading Smart Roster Management System...
      </div>
    );
  }

  const currentRoster = state.rosters[month];
  const criticalCount = currentRoster?.summary.criticalConflicts ?? 0;
  const warningCount = currentRoster?.summary.warningConflicts ?? 0;
  const singleBrandsCount = state.brands.filter(
    (b) => b.staffingModel === "SINGLE_RESOURCE"
  ).length;
  const multiBrandsCount = state.brands.length - singleBrandsCount;

  const tabs: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "company",
      label: "Company-Wide",
      icon: <Users className="h-3.5 w-3.5" />,
    },
    {
      id: "pod",
      label: "Pod-Wise",
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: "brand",
      label: "Brand-Wise",
      icon: <Building2 className="h-3.5 w-3.5" />,
    },
    {
      id: "process",
      label: "Process-Wise",
      icon: <CalendarDays className="h-3.5 w-3.5" />,
    },
    {
      id: "employee",
      label: "Employee-Wise",
      icon: <User className="h-3.5 w-3.5" />,
    },
    {
      id: "conflicts",
      label: "Conflicts & Changes",
      icon: <AlertOctagon className="h-3.5 w-3.5" />,
      badge: criticalCount > 0 ? criticalCount : undefined,
    },
    {
      id: "planning",
      label: "Planning & Governance",
      icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
    },
    {
      id: "admin",
      label: "Team, Brands & Rules",
      icon: <Settings className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* TOP BAR */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Smart Roster Management System by Prayag Maru"
              className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shadow-sm"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  Smart Roster Management System
                </h1>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                  by Prayag Maru
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                  {persistenceMode}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Multi-brand D2C CX operations scheduler · Constraint validation,
                conflict detection &amp; coverage planning
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
            />

            <label
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700 xl:flex"
              title="Keep manually edited cells when regenerating"
            >
              <input
                type="checkbox"
                checked={preserveManual}
                onChange={(e) => setPreserveManual(e.target.checked)}
                className="h-3.5 w-3.5 rounded text-indigo-600"
              />
              Preserve manual edits
            </label>

            <label
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700 xl:flex"
              title="Automatically pull idle same-pod specialists to cover gaps"
            >
              <input
                type="checkbox"
                checked={autoAssignBackups}
                onChange={(e) => setAutoAssignBackups(e.target.checked)}
                className="h-3.5 w-3.5 rounded text-indigo-600"
              />
              Auto-fill pod backups
            </label>

            <button
              onClick={handleGenerate}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {busyAction === "generate" ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {currentRoster ? "Regenerate Roster" : "Generate Roster"}
            </button>

            {currentRoster && (
              <>
                <button
                  onClick={() => handlePublish(false)}
                  disabled={busyAction !== null}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    currentRoster.status === "PUBLISHED"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Send className="h-3.5 w-3.5" />
                  {currentRoster.status === "PUBLISHED"
                    ? "Published"
                    : "Publish"}
                </button>

                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  title="Export monthly roster as CSV"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
              </>
            )}

            <button
              onClick={handleReset}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              title="Reset to 32-employee sample dataset"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {/* STATUS BANNER */}
        {banner && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              banner.type === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-indigo-200 bg-indigo-50 text-indigo-800"
            }`}
          >
            <span>{banner.text}</span>
            <div className="flex items-center gap-2">
              {banner.canForcePublish && (
                <button
                  onClick={() => handlePublish(true)}
                  className="rounded-md border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Force Publish Anyway
                </button>
              )}
              <button
                onClick={() => setBanner(null)}
                className="ml-2 font-bold opacity-70 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* KPI SUMMARY STRIP */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              Active Workforce
            </div>
            <div className="mt-1 text-lg font-bold tabular-nums text-slate-900">
              {state.employees.filter((e) => e.active).length} Employees
            </div>
            <div className="text-[11px] text-slate-500">
              Across {state.pods.length} Pods
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              Brand Portfolio
            </div>
            <div className="mt-1 text-lg font-bold tabular-nums text-slate-900">
              {state.brands.length} Brands
            </div>
            <div className="text-[11px] text-slate-500">
              {singleBrandsCount} single · {multiBrandsCount} multi
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              Coverage Health
            </div>
            <div className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
              {currentRoster ? `${currentRoster.summary.coverageRate}%` : "--"}
            </div>
            <div className="text-[11px] text-slate-500">
              {currentRoster
                ? `${currentRoster.summary.coveredBrandProcessDays}/${currentRoster.summary.totalRequiredBrandProcessDays} slot-days`
                : "Not generated"}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("conflicts")}
            className="rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-rose-300"
          >
            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <AlertOctagon className="h-3 w-3 text-rose-600" />
              Critical Gaps
            </div>
            <div
              className={`mt-1 text-lg font-bold tabular-nums ${
                criticalCount > 0 ? "text-rose-600" : "text-emerald-700"
              }`}
            >
              {criticalCount}
            </div>
            <div className="text-[11px] text-slate-500">
              Hard constraint violations
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("conflicts")}
            className="rounded-xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-amber-300"
          >
            <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <AlertTriangle className="h-3 w-3 text-amber-600" />
              Pref Warnings
            </div>
            <div className="mt-1 text-lg font-bold tabular-nums text-amber-700">
              {warningCount}
            </div>
            <div className="text-[11px] text-slate-500">
              {currentRoster
                ? `${currentRoster.summary.preferenceHonorRate}% off prefs honored`
                : "Soft alerts"}
            </div>
          </button>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="text-[11px] font-medium text-slate-500">
              Roster Status
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-slate-900">
              {currentRoster?.status === "PUBLISHED" ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Published
                </>
              ) : (
                <span>{currentRoster ? "Draft" : "Pending"}</span>
              )}
            </div>
            <div className="text-[11px] text-slate-500">
              {currentRoster?.status === "PUBLISHED"
                ? `Month: ${month}`
                : criticalCount > 0
                ? `Resolve ${criticalCount} gap(s) to publish`
                : `Month: ${month}`}
            </div>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <nav className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.badge !== undefined && (
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    activeTab === tab.id
                      ? "bg-white text-indigo-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* ACTIVE TAB CONTENT */}
        {activeTab === "conflicts" ? (
          <ConflictAndChangePanel
            state={state}
            month={month}
            roster={currentRoster}
            onResolveConflict={handleResolveConflict}
            onSimulateOrApplyLeave={handleSimulateOrApplyLeave}
          />
        ) : activeTab === "planning" ? (
          <PlanningGovernancePanel
            state={state}
            month={month}
            roster={currentRoster}
            onStateChange={setState}
            onNotice={(text, type = "info") => setBanner({ type, text })}
          />
        ) : activeTab === "admin" ? (
          <AdminConfigPanel
            state={state}
            onUpsertEntity={handleUpsertEntity}
            onDeleteEntity={handleDeleteEntity}
          />
        ) : (
          <RosterViews
            mode={activeTab}
            state={state}
            month={month}
            roster={currentRoster}
            onSelectEntry={(entry) => setEditingEntry(entry)}
            onGenerateClick={handleGenerate}
          />
        )}

        {/* FOOTER */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500">
          <span>Smart Roster Management System · D2C CX Operations</span>
          <span>
            Built by <strong className="text-slate-700">Prayag Maru</strong>
          </span>
        </footer>
      </main>

      {editingEntry && (
        <EntryEditModal
          state={state}
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSave={handleSaveEntry}
        />
      )}
    </div>
  );
}
