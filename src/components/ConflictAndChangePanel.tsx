"use client";

import React, { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { ChangeImpactReport } from "@/engine/impact";
import type {
  AppDatabaseState,
  AvailabilityType,
  MonthlyRoster,
  RosterConflict,
} from "@/types/roster";

interface ConflictAndChangePanelProps {
  state: AppDatabaseState;
  month: string;
  roster: MonthlyRoster | undefined;
  onResolveConflict: (payload: {
    date: string;
    brandId: string;
    processId: string;
    targetEmployeeId: string;
    actionType: "ASSIGN_BACKUP" | "RECALL_WEEKLY_OFF";
  }) => Promise<void>;
  onSimulateOrApplyLeave: (payload: {
    month: string;
    employeeId: string;
    startDate: string;
    endDate: string;
    type: AvailabilityType;
    reason: string;
    apply: boolean;
  }) => Promise<ChangeImpactReport | null>;
}

export function ConflictAndChangePanel({
  state,
  month,
  roster,
  onResolveConflict,
  onSimulateOrApplyLeave,
}: ConflictAndChangePanelProps) {
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "CRITICAL" | "WARNING"
  >("ALL");
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Change simulator form state
  const [simEmpId, setSimEmpId] = useState<string>("emp-13"); // PulseFit single-resource default
  const [simStart, setSimStart] = useState<string>(`${month}-11`);
  const [simEnd, setSimEnd] = useState<string>(`${month}-12`);
  const [simType, setSimType] = useState<AvailabilityType>("PLANNED_LEAVE");
  const [simReason, setSimReason] = useState<string>(
    "Unexpected personal leave"
  );
  const [simLoading, setSimLoading] = useState(false);
  const [impactReport, setImpactReport] = useState<ChangeImpactReport | null>(
    null
  );

  const conflicts = roster?.conflicts ?? [];
  const criticalCount = conflicts.filter(
    (c) => c.severity === "CRITICAL"
  ).length;
  const warningCount = conflicts.filter(
    (c) => c.severity === "WARNING"
  ).length;

  const filteredConflicts = conflicts.filter((c) =>
    severityFilter === "ALL" ? true : c.severity === severityFilter
  );

  const handleResolution = async (
    conflict: RosterConflict,
    resIndex: number
  ) => {
    const res = conflict.suggestedResolutions[resIndex];
    if (
      !res ||
      !res.targetEmployeeId ||
      !conflict.brandId ||
      !conflict.processId ||
      (res.actionType !== "ASSIGN_BACKUP" &&
        res.actionType !== "RECALL_WEEKLY_OFF")
    ) {
      return;
    }
    setResolvingId(`${conflict.id}-${resIndex}`);
    try {
      await onResolveConflict({
        date: conflict.date,
        brandId: conflict.brandId,
        processId: conflict.processId,
        targetEmployeeId: res.targetEmployeeId,
        actionType: res.actionType,
      });
    } finally {
      setResolvingId(null);
    }
  };

  const runSimulation = async (apply: boolean) => {
    setSimLoading(true);
    try {
      const report = await onSimulateOrApplyLeave({
        month,
        employeeId: simEmpId,
        startDate: simStart,
        endDate: simEnd,
        type: simType,
        reason: simReason,
        apply,
      });
      setImpactReport(report);
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT: CONFLICT DETECTION & RESOLUTION CENTER */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <AlertOctagon className="h-4 w-4 text-rose-600" />
              Conflict Detection &amp; Validation Center
            </h2>
            <p className="text-xs text-slate-500">
              Mandatory coverage gaps (Critical) are separated from soft
              weekly-off preference alerts (Warning).
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
            <button
              onClick={() => setSeverityFilter("ALL")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                severityFilter === "ALL"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              All ({conflicts.length})
            </button>
            <button
              onClick={() => setSeverityFilter("CRITICAL")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                severityFilter === "CRITICAL"
                  ? "bg-rose-600 text-white"
                  : "text-rose-700"
              }`}
            >
              Critical ({criticalCount})
            </button>
            <button
              onClick={() => setSeverityFilter("WARNING")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                severityFilter === "WARNING"
                  ? "bg-amber-500 text-white"
                  : "text-amber-700"
              }`}
            >
              Warnings ({warningCount})
            </button>
          </div>
        </div>

        {filteredConflicts.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-8 text-center">
            <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-emerald-600" />
            <h3 className="text-sm font-semibold text-emerald-900">
              Zero conflicts in this view
            </h3>
            <p className="mt-1 text-xs text-emerald-700">
              All client coverage requirements and constraints in this filter are
              satisfied.
            </p>
          </div>
        ) : (
          <div className="max-h-[650px] space-y-3 overflow-y-auto pr-1">
            {filteredConflicts.map((conflict) => {
              const isCritical = conflict.severity === "CRITICAL";
              return (
                <div
                  key={conflict.id}
                  className={`rounded-xl border bg-white p-4 shadow-sm ${
                    isCritical
                      ? "border-rose-200"
                      : "border-amber-200 bg-amber-50/20"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {isCritical ? (
                        <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isCritical
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {isCritical ? "Hard Constraint" : "Soft Preference"}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {conflict.type.replaceAll("_", " ")}
                          </span>
                          <span className="text-xs font-semibold text-slate-500 tabular-nums">
                            {conflict.date}
                          </span>
                        </div>
                        <h4 className="mt-1 text-sm font-semibold text-slate-900">
                          {conflict.title}
                        </h4>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {conflict.description}
                        </p>
                      </div>
                    </div>
                  </div>

                  {conflict.suggestedResolutions.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Recommended Resolutions (1-Click Apply)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {conflict.suggestedResolutions.map((res, idx) => {
                          const canApply =
                            (res.actionType === "ASSIGN_BACKUP" ||
                              res.actionType === "RECALL_WEEKLY_OFF") &&
                            Boolean(res.targetEmployeeId) &&
                            Boolean(conflict.brandId) &&
                            Boolean(conflict.processId);

                          if (!canApply) return null;
                          const isBusy = resolvingId === `${conflict.id}-${idx}`;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleResolution(conflict, idx)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-800 transition hover:bg-indigo-100 disabled:opacity-50"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              {isBusy ? "Applying..." : res.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT: POST-GENERATION CHANGE HANDLER & SIMULATOR */}
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Handle Post-Generation Change
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Simulate or commit a sudden leave/unavailability without rebuilding
            the entire roster. Evaluates single-resource gaps vs. multi-employee
            redundancy.
          </p>

          {/* Quick Scenario Presets */}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSimEmpId("emp-13");
                setSimStart(`${month}-11`);
                setSimEnd(`${month}-12`);
                setSimType("UNAVAILABLE");
                setSimReason("Sudden sick leave (Single-resource brand)");
                setImpactReport(null);
              }}
              className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-800 hover:bg-sky-100"
            >
              Preset: Single-Resource Leave (PulseFit)
            </button>
            <button
              type="button"
              onClick={() => {
                setSimEmpId("emp-27");
                setSimStart(`${month}-10`);
                setSimEnd(`${month}-11`);
                setSimType("PLANNED_LEAVE");
                setSimReason("Leave on shared 2-employee brand");
                setImpactReport(null);
              }}
              className="rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-medium text-purple-800 hover:bg-purple-100"
            >
              Preset: Multi-Employee Leave (PeakFuel)
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Employee Becoming Unavailable
              </label>
              <select
                value={simEmpId}
                onChange={(e) => {
                  setSimEmpId(e.target.value);
                  setImpactReport(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              >
                {state.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} — {e.role}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Start Date
                </label>
                <input
                  type="date"
                  value={simStart}
                  onChange={(e) => setSimStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  End Date
                </label>
                <input
                  type="date"
                  value={simEnd}
                  onChange={(e) => setSimEnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Absence Type
                </label>
                <select
                  value={simType}
                  onChange={(e) =>
                    setSimType(e.target.value as AvailabilityType)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="PLANNED_LEAVE">Planned Leave</option>
                  <option value="APPROVED_COMP_OFF">Approved Comp-Off</option>
                  <option value="UNAVAILABLE">Emergency Unavailable</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Reason
                </label>
                <input
                  type="text"
                  value={simReason}
                  onChange={(e) => setSimReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={simLoading || !roster}
                onClick={() => runSimulation(false)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-indigo-600 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Preview Impact
              </button>
              <button
                type="button"
                disabled={simLoading || !roster}
                onClick={() => runSimulation(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Commit Change
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {impactReport && (
          <div
            className={`rounded-xl border p-4 shadow-sm ${
              impactReport.coverageMaintained
                ? "border-emerald-200 bg-emerald-50"
                : "border-rose-200 bg-rose-50"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {impactReport.coverageMaintained ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              ) : (
                <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              )}
              <div className="space-y-2">
                <h3
                  className={`text-sm font-semibold ${
                    impactReport.coverageMaintained
                      ? "text-emerald-900"
                      : "text-rose-900"
                  }`}
                >
                  {impactReport.coverageMaintained
                    ? "Coverage Maintained Automatically"
                    : `${impactReport.newConflicts.length} Coverage Gap(s) Detected`}
                </h3>
                <p
                  className={`text-xs ${
                    impactReport.coverageMaintained
                      ? "text-emerald-800"
                      : "text-rose-800"
                  }`}
                >
                  {impactReport.summaryMessage}
                </p>

                {impactReport.newConflicts.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {impactReport.newConflicts.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg border border-rose-200 bg-white p-2 text-xs"
                      >
                        <div className="font-semibold text-slate-900">
                          {c.date} · {c.title}
                        </div>
                        {c.suggestedResolutions[0] && (
                          <div className="mt-0.5 text-[11px] text-indigo-700">
                            Suggested: {c.suggestedResolutions[0].label}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
