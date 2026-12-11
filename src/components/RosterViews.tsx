"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar as CalendarIcon,
  CheckCircle2,
  Layers,
  User,
  Users,
} from "lucide-react";
import {
  buildMonthCalendar,
  formatCalendarTypeLabel,
  getRequiredStaffForDay,
  getWeekdayName,
} from "@/engine/calendar";
import type {
  AppDatabaseState,
  MonthlyRoster,
  RosterEntry,
  RosterEntryStatus,
} from "@/types/roster";

export type RosterViewMode =
  | "company"
  | "pod"
  | "brand"
  | "process"
  | "employee";

interface RosterViewsProps {
  mode: RosterViewMode;
  state: AppDatabaseState;
  month: string;
  roster: MonthlyRoster | undefined;
  onSelectEntry: (entry: RosterEntry) => void;
  onGenerateClick: () => void;
}

const STATUS_BADGE: Record<
  RosterEntryStatus,
  { short: string; cls: string; title: string }
> = {
  WORKING: {
    short: "W",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100",
    title: "Working",
  },
  WEEKLY_OFF: {
    short: "WO",
    cls: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200",
    title: "Weekly Off",
  },
  PUBLIC_HOLIDAY: {
    short: "PH",
    cls: "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100",
    title: "Public Holiday",
  },
  PLANNED_LEAVE: {
    short: "LV",
    cls: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100",
    title: "Planned Leave",
  },
  APPROVED_COMP_OFF: {
    short: "CO",
    cls: "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100",
    title: "Approved Comp-Off",
  },
  UNAVAILABLE: {
    short: "UN",
    cls: "bg-red-100 text-red-800 border-red-300 hover:bg-red-200",
    title: "Unavailable",
  },
};

export function RosterViews({
  mode,
  state,
  month,
  roster,
  onSelectEntry,
  onGenerateClick,
}: RosterViewsProps) {
  const [selectedPodId, setSelectedPodId] = useState<string>(
    state.pods[0]?.id ?? ""
  );
  const [selectedProcessId, setSelectedProcessId] = useState<string>(
    state.processes[0]?.id ?? ""
  );
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    state.employees[0]?.id ?? ""
  );
  const [brandFilter, setBrandFilter] = useState<"ALL" | "SINGLE_RESOURCE" | "MULTI_EMPLOYEE">("ALL");

  const calendar = useMemo(
    () => buildMonthCalendar(month, state.publicHolidays),
    [month, state.publicHolidays]
  );

  const entryMap = useMemo(() => {
    const map = new Map<string, RosterEntry>();
    if (!roster) return map;
    for (const e of roster.entries) {
      map.set(`${e.employeeId}::${e.date}`, e);
    }
    return map;
  }, [roster]);

  const conflictEmpDateSet = useMemo(() => {
    const set = new Set<string>();
    if (!roster) return set;
    for (const c of roster.conflicts) {
      if (c.severity === "CRITICAL" && c.employeeId) {
        set.add(`${c.employeeId}::${c.date}`);
      }
    }
    return set;
  }, [roster]);

  const conflictBPDateSet = useMemo(() => {
    const set = new Set<string>();
    if (!roster) return set;
    for (const c of roster.conflicts) {
      if (c.severity === "CRITICAL" && c.brandId && c.processId) {
        set.add(`${c.brandId}::${c.processId}::${c.date}`);
      }
    }
    return set;
  }, [roster]);

  if (!roster) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <CalendarIcon className="mx-auto mb-3 h-10 w-10 text-slate-400" />
        <h3 className="text-base font-semibold text-slate-900">
          No roster generated yet for {month}
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          Click Generate Roster to compute monthly schedules, validate client
          calendars, and detect coverage gaps.
        </p>
        <button
          onClick={onGenerateClick}
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Generate {month} Roster
        </button>
      </div>
    );
  }

  // Helper: render employee-by-day matrix for Company-wide or Pod-wise views
  const renderEmployeeMatrix = (employeesToShow: typeof state.employees) => {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span>
            Showing <strong>{employeesToShow.length}</strong> employees · Click any
            cell to manually edit schedule &amp; re-validate
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {Object.entries(STATUS_BADGE).map(([k, v]) => (
              <span
                key={k}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${v.cls}`}
              >
                {v.short} = {v.title}
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="sticky left-0 z-20 min-w-[210px] border-r border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold">
                  Employee / Assigned Brands
                </th>
                {calendar.map((day) => (
                  <th
                    key={day.date}
                    className={`min-w-[38px] px-1 py-1.5 text-center font-medium tabular-nums ${
                      day.holiday
                        ? "bg-violet-50 text-violet-800"
                        : day.isSunday
                        ? "bg-slate-100 text-slate-700"
                        : ""
                    }`}
                    title={day.holiday ? day.holiday.name : day.date}
                  >
                    <div className="text-[10px] uppercase text-slate-400">
                      {getWeekdayName(day.weekday).slice(0, 2)}
                    </div>
                    <div>{day.dayOfMonth}</div>
                  </th>
                ))}
                <th className="border-l border-slate-200 bg-slate-50 px-2.5 py-2 text-right font-semibold">
                  Work
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employeesToShow.map((emp) => {
                const pod = state.pods.find((p) => p.id === emp.podId);
                const empBrands = Array.from(
                  new Set(
                    state.assignments
                      .filter(
                        (a) =>
                          a.active &&
                          a.employeeId === emp.id &&
                          a.allocationType !== "BACKUP"
                      )
                      .map(
                        (a) =>
                          state.brands.find((b) => b.id === a.brandId)?.name
                      )
                      .filter(Boolean)
                  )
                );

                let workDays = 0;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {emp.name}
                        </span>
                        {emp.isPodLead && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                            Lead
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 max-w-[195px]">
                        {empBrands.length > 0
                          ? empBrands.join(", ")
                          : `${pod?.name.split("—")[0]} Float / Backup`}
                      </div>
                    </td>
                    {calendar.map((day) => {
                      const entry = entryMap.get(`${emp.id}::${day.date}`);
                      if (!entry) {
                        return (
                          <td
                            key={day.date}
                            className="p-0.5 text-center text-slate-300"
                          >
                            -
                          </td>
                        );
                      }
                      if (entry.status === "WORKING") workDays++;
                      const badge = STATUS_BADGE[entry.status];
                      const hasConflict = conflictEmpDateSet.has(
                        `${emp.id}::${day.date}`
                      );
                      const hasBackup = entry.coveredAllocations.some(
                        (c) => c.isBackupOverride
                      );

                      return (
                        <td
                          key={day.date}
                          className={`p-0.5 text-center ${
                            day.isSunday ? "bg-slate-50/70" : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectEntry(entry)}
                            title={`${emp.name} · ${day.date} · ${badge.title}${
                              entry.coveredAllocations.length > 0
                                ? ` (${entry.coveredAllocations.length} allocation${
                                    entry.coveredAllocations.length > 1
                                      ? "s"
                                      : ""
                                  })`
                                : ""
                            }${entry.isManualOverride ? " [Manual Edit]" : ""}`}
                            className={`relative mx-auto flex h-7 w-8 items-center justify-center rounded border text-[11px] font-semibold tabular-nums transition ${
                              badge.cls
                            } ${
                              hasConflict
                                ? "ring-2 ring-rose-500 ring-offset-1"
                                : ""
                            }`}
                          >
                            {badge.short}
                            {entry.isManualOverride && (
                              <span
                                className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-indigo-600"
                                title="Manual override"
                              />
                            )}
                            {hasBackup && !entry.isManualOverride && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500"
                                title="Covering backup"
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                    <td className="border-l border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums text-slate-700">
                      {workDays}d
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // 1. COMPANY-WIDE VIEW
  if (mode === "company") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Users className="h-4 w-4 text-indigo-600" />
              Company-Wide Monthly Roster ({month})
            </h2>
            <p className="text-xs text-slate-500">
              Complete team roster across all {state.pods.length} operational pods
              and {state.employees.filter((e) => e.active).length} active employees.
            </p>
          </div>
        </div>
        {renderEmployeeMatrix(state.employees.filter((e) => e.active))}
      </div>
    );
  }

  // 2. POD-WISE VIEW
  if (mode === "pod") {
    const activePod =
      state.pods.find((p) => p.id === selectedPodId) ?? state.pods[0];
    const podEmployees = state.employees.filter(
      (e) => e.active && e.podId === activePod?.id
    );
    const podLead = state.employees.find((e) => e.id === activePod?.podLeadId);
    const podBrands = state.brands.filter((b) => b.podId === activePod?.id);
    const podConflicts = roster.conflicts.filter((c) => {
      if (c.brandId && podBrands.some((b) => b.id === c.brandId)) return true;
      if (c.employeeId && podEmployees.some((e) => e.id === c.employeeId))
        return true;
      return false;
    });

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {state.pods.map((pod) => {
            const count = state.employees.filter(
              (e) => e.active && e.podId === pod.id
            ).length;
            return (
              <button
                key={pod.id}
                onClick={() => setSelectedPodId(pod.id)}
                className={`rounded-lg border px-3.5 py-2 text-left text-xs transition ${
                  activePod?.id === pod.id
                    ? "border-indigo-600 bg-indigo-50 text-indigo-900 shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="font-semibold">{pod.name}</div>
                <div className="text-[11px] text-slate-500">
                  {count} members ·{" "}
                  {state.brands.filter((b) => b.podId === pod.id).length} brands
                </div>
              </button>
            );
          })}
        </div>

        {activePod && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Pod Lead
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                {podLead?.name ?? "Unassigned"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Pod Brands
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                {podBrands.length} Brands (
                {
                  podBrands.filter((b) => b.staffingModel === "SINGLE_RESOURCE")
                    .length
                }{" "}
                single /{" "}
                {
                  podBrands.filter((b) => b.staffingModel === "MULTI_EMPLOYEE")
                    .length
                }{" "}
                multi)
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Pod Critical Gaps
              </div>
              <div className="mt-0.5 text-sm font-semibold text-rose-700">
                {podConflicts.filter((c) => c.severity === "CRITICAL").length}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Preference Warnings
              </div>
              <div className="mt-0.5 text-sm font-semibold text-amber-700">
                {podConflicts.filter((c) => c.severity === "WARNING").length}
              </div>
            </div>
          </div>
        )}

        {renderEmployeeMatrix(podEmployees)}
      </div>
    );
  }

  // 3. BRAND-WISE VIEW
  if (mode === "brand") {
    const filteredBrands = state.brands.filter((b) =>
      brandFilter === "ALL" ? true : b.staffingModel === brandFilter
    );

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-indigo-600" />
              Brand-Wise Coverage &amp; Operating Calendars ({month})
            </h2>
            <p className="text-xs text-slate-500">
              Each cell shows <strong>actual / required</strong> staff for that
              brand-process. Dash (-) means the brand-process is closed that day.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1 text-xs">
            {(
              [
                ["ALL", `All (${state.brands.length})`],
                [
                  "SINGLE_RESOURCE",
                  `Single-Resource (${
                    state.brands.filter(
                      (b) => b.staffingModel === "SINGLE_RESOURCE"
                    ).length
                  })`,
                ],
                [
                  "MULTI_EMPLOYEE",
                  `Multi-Employee (${
                    state.brands.filter(
                      (b) => b.staffingModel === "MULTI_EMPLOYEE"
                    ).length
                  })`,
                ],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setBrandFilter(val)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  brandFilter === val
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredBrands.map((brand) => {
            const pod = state.pods.find((p) => p.id === brand.podId);
            const configs = state.brandProcessConfigs.filter(
              (c) => c.brandId === brand.id && c.active
            );
            const brandAssignments = state.assignments.filter(
              (a) => a.active && a.brandId === brand.id
            );
            const assignedEmployees = Array.from(
              new Set(brandAssignments.map((a) => a.employeeId))
            )
              .map((eid) => state.employees.find((e) => e.id === eid))
              .filter(Boolean);

            const brandCriticalCount = roster.conflicts.filter(
              (c) => c.severity === "CRITICAL" && c.brandId === brand.id
            ).length;

            return (
              <div
                key={brand.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {brand.name}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        brand.staffingModel === "SINGLE_RESOURCE"
                          ? "bg-sky-100 text-sky-800"
                          : "bg-purple-100 text-purple-800"
                      }`}
                    >
                      {brand.staffingModel === "SINGLE_RESOURCE"
                        ? "Single-Resource"
                        : "Multi-Employee"}
                    </span>
                    <span className="text-xs text-slate-500">
                      {pod?.name.split("—")[0]} · Assigned:{" "}
                      <strong className="text-slate-700">
                        {assignedEmployees.map((e) => e!.name).join(", ") ||
                          "None"}
                      </strong>
                    </span>
                  </div>
                  {brandCriticalCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                      <AlertTriangle className="h-3 w-3" />
                      {brandCriticalCount} Gap(s)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      100% Covered
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="sticky left-0 z-10 min-w-[230px] border-r border-slate-200 bg-white px-3 py-1.5 text-left font-semibold">
                          Process &amp; Operating Rule
                        </th>
                        {calendar.map((day) => (
                          <th
                            key={day.date}
                            className={`min-w-[36px] px-1 py-1 text-center font-medium tabular-nums ${
                              day.holiday
                                ? "bg-violet-50 text-violet-700"
                                : day.isSunday
                                ? "bg-slate-100"
                                : ""
                            }`}
                          >
                            {day.dayOfMonth}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {configs.map((cfg) => {
                        const proc = state.processes.find(
                          (p) => p.id === cfg.processId
                        );
                        return (
                          <tr key={cfg.id}>
                            <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="inline-block h-2 w-2 rounded-full"
                                  style={{ backgroundColor: proc?.color }}
                                />
                                <span className="font-semibold text-slate-800">
                                  {proc?.code}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  ({cfg.shiftType})
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {formatCalendarTypeLabel(cfg.calendarType)} · Min{" "}
                                {cfg.minStaffRequired}
                                {cfg.sundayMinStaff !== null
                                  ? ` (Sun: ${cfg.sundayMinStaff})`
                                  : ""}
                              </div>
                            </td>
                            {calendar.map((day) => {
                              const req = getRequiredStaffForDay(cfg, day);
                              if (req === 0) {
                                return (
                                  <td
                                    key={day.date}
                                    className="bg-slate-50/70 p-1 text-center text-slate-300"
                                    title="Non-operating day"
                                  >
                                    -
                                  </td>
                                );
                              }
                              const workingNames = roster.entries
                                .filter(
                                  (e) =>
                                    e.date === day.date &&
                                    e.status === "WORKING" &&
                                    e.coveredAllocations.some(
                                      (c) =>
                                        c.brandId === brand.id &&
                                        c.processId === cfg.processId
                                    )
                                )
                                .map(
                                  (e) =>
                                    state.employees.find(
                                      (emp) => emp.id === e.employeeId
                                    )?.name
                                )
                                .filter(Boolean);
                              const actual = workingNames.length;
                              const isGap =
                                actual < req ||
                                conflictBPDateSet.has(
                                  `${brand.id}::${cfg.processId}::${day.date}`
                                );

                              return (
                                <td key={day.date} className="p-0.5 text-center">
                                  <div
                                    title={`${brand.name} ${proc?.code} on ${
                                      day.date
                                    }: ${actual}/${req} (${
                                      workingNames.join(", ") || "No coverage"
                                    })`}
                                    className={`mx-auto flex h-6 w-8 items-center justify-center rounded text-[10px] font-semibold tabular-nums ${
                                      isGap
                                        ? "bg-rose-600 text-white"
                                        : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    }`}
                                  >
                                    {actual}/{req}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. PROCESS-WISE VIEW
  if (mode === "process") {
    const activeProc =
      state.processes.find((p) => p.id === selectedProcessId) ??
      state.processes[0];
    const matchingConfigs = state.brandProcessConfigs.filter(
      (c) => c.active && c.processId === activeProc?.id
    );

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {state.processes.map((proc) => {
            const count = state.brandProcessConfigs.filter(
              (c) => c.active && c.processId === proc.id
            ).length;
            return (
              <button
                key={proc.id}
                onClick={() => setSelectedProcessId(proc.id)}
                className={`rounded-lg border px-3.5 py-2 text-left text-xs transition ${
                  activeProc?.id === proc.id
                    ? "border-indigo-600 bg-indigo-50 text-indigo-900 shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: proc.color }}
                  />
                  {proc.code} · {proc.name}
                </div>
                <div className="text-[11px] text-slate-500">
                  Active across {count} brands
                </div>
              </button>
            );
          })}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-700">
            <Layers className="mr-1.5 inline h-3.5 w-3.5 text-indigo-600" />
            {activeProc?.name} Staffing Matrix across {matchingConfigs.length}{" "}
            Brands ({month})
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="sticky left-0 z-10 min-w-[230px] border-r border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold">
                    Brand &amp; Assigned Staff
                  </th>
                  {calendar.map((day) => (
                    <th
                      key={day.date}
                      className={`min-w-[36px] px-1 py-1.5 text-center font-medium tabular-nums ${
                        day.holiday
                          ? "bg-violet-50 text-violet-700"
                          : day.isSunday
                          ? "bg-slate-100"
                          : ""
                      }`}
                    >
                      {day.dayOfMonth}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {matchingConfigs.map((cfg) => {
                  const brand = state.brands.find((b) => b.id === cfg.brandId);
                  const staffNames = state.assignments
                    .filter(
                      (a) =>
                        a.active &&
                        a.brandId === cfg.brandId &&
                        a.processId === cfg.processId
                    )
                    .map((a) => {
                      const e = state.employees.find(
                        (emp) => emp.id === a.employeeId
                      );
                      return e
                        ? `${e.name}${
                            a.allocationType === "BACKUP" ? " (Backup)" : ""
                          }`
                        : null;
                    })
                    .filter(Boolean);

                  return (
                    <tr key={cfg.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                        <div className="font-semibold text-slate-900">
                          {brand?.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 max-w-[215px]">
                          {staffNames.join(", ") || "Unassigned"}
                        </div>
                      </td>
                      {calendar.map((day) => {
                        const req = getRequiredStaffForDay(cfg, day);
                        if (req === 0) {
                          return (
                            <td
                              key={day.date}
                              className="bg-slate-50/70 p-1 text-center text-slate-300"
                            >
                              -
                            </td>
                          );
                        }
                        const actual = roster.entries.filter(
                          (e) =>
                            e.date === day.date &&
                            e.status === "WORKING" &&
                            e.coveredAllocations.some(
                              (c) =>
                                c.brandId === cfg.brandId &&
                                c.processId === cfg.processId
                            )
                        ).length;
                        const isGap = actual < req;
                        return (
                          <td key={day.date} className="p-0.5 text-center">
                            <div
                              className={`mx-auto flex h-6 w-8 items-center justify-center rounded text-[10px] font-semibold tabular-nums ${
                                isGap
                                  ? "bg-rose-600 text-white"
                                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              }`}
                            >
                              {actual}/{req}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // 5. EMPLOYEE-WISE VIEW
  const emp =
    state.employees.find((e) => e.id === selectedEmployeeId) ??
    state.employees[0];
  const empPod = state.pods.find((p) => p.id === emp?.podId);
  const empAssignments = state.assignments.filter(
    (a) => a.active && a.employeeId === emp?.id
  );
  const empEntries = calendar.map((day) => ({
    day,
    entry: entryMap.get(`${emp?.id}::${day.date}`),
  }));
  const empCounts = empEntries.reduce(
    (acc, item) => {
      if (!item.entry) return acc;
      acc[item.entry.status] = (acc[item.entry.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );
  const empConflicts = roster.conflicts.filter((c) => c.employeeId === emp?.id);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
            <User className="h-5 w-5" />
          </div>
          <div>
            <select
              value={emp?.id}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {state.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} — {e.role}
                </option>
              ))}
            </select>
            <div className="mt-1 text-xs text-slate-500">
              {empPod?.name} · Preferred Off:{" "}
              <strong>
                {emp ? getWeekdayName(emp.preferredWeeklyOff) : "-"}
              </strong>{" "}
              · Max {emp?.maxWeeklyWorkingDays} days/week
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
            Working: {empCounts.WORKING ?? 0}d
          </span>
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
            Weekly Off: {empCounts.WEEKLY_OFF ?? 0}d
          </span>
          <span className="rounded-lg bg-violet-50 px-2.5 py-1 font-semibold text-violet-700">
            Holiday: {empCounts.PUBLIC_HOLIDAY ?? 0}d
          </span>
          <span className="rounded-lg bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
            Leave/Comp: {(empCounts.PLANNED_LEAVE ?? 0) + (empCounts.APPROVED_COMP_OFF ?? 0) + (empCounts.UNAVAILABLE ?? 0)}d
          </span>
        </div>
      </div>

      {/* Assigned Brands & Processes */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Assigned Accounts &amp; Processes
        </h3>
        <div className="flex flex-wrap gap-2">
          {empAssignments.length === 0 ? (
            <span className="text-xs text-slate-500">
              Float / Pod Backup specialist (no fixed primary brand assignments)
            </span>
          ) : (
            empAssignments.map((a) => {
              const b = state.brands.find((x) => x.id === a.brandId);
              const p = state.processes.find((x) => x.id === a.processId);
              return (
                <span
                  key={a.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
                >
                  <strong className="text-slate-800">{b?.name}</strong>
                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                    {p?.code}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    ({a.allocationType})
                  </span>
                </span>
              );
            })
          )}
        </div>
      </div>

      {/* 7-column calendar grid for the employee */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Individual Monthly Schedule · Click any day to edit
          </h3>
          {empConflicts.length > 0 && (
            <span className="text-xs font-medium text-amber-700">
              {empConflicts.length} schedule notice(s) for this employee
            </span>
          )}
        </div>

        <div className="grid grid-cols-7 gap-2 text-xs">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((wd) => (
            <div
              key={wd}
              className="py-1 text-center text-[11px] font-semibold uppercase text-slate-500"
            >
              {wd}
            </div>
          ))}
          {Array.from({ length: calendar[0]?.weekday ?? 0 }).map((_, idx) => (
            <div key={`pad-${idx}`} className="h-24 rounded-lg bg-slate-50/50" />
          ))}
          {empEntries.map(({ day, entry }) => {
            if (!entry) return null;
            const badge = STATUS_BADGE[entry.status];
            const isPreferredOff = day.weekday === emp?.preferredWeeklyOff;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => onSelectEntry(entry)}
                className={`flex h-24 flex-col justify-between rounded-lg border p-2 text-left transition ${badge.cls}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold tabular-nums">
                    {day.dayOfMonth}
                  </span>
                  <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold">
                    {badge.short}
                  </span>
                </div>
                <div className="space-y-0.5 overflow-hidden">
                  {entry.status === "WORKING" ? (
                    entry.coveredAllocations.slice(0, 2).map((alloc, i) => {
                      const b = state.brands.find(
                        (x) => x.id === alloc.brandId
                      );
                      const p = state.processes.find(
                        (x) => x.id === alloc.processId
                      );
                      return (
                        <div
                          key={i}
                          className="truncate text-[10px] font-medium"
                        >
                          {b?.name.split(" ")[0]} · {p?.code}
                        </div>
                      );
                    })
                  ) : (
                    <div className="truncate text-[10px] opacity-80">
                      {day.holiday?.name ?? entry.notes ?? badge.title}
                    </div>
                  )}
                  {entry.coveredAllocations.length > 2 && (
                    <div className="text-[10px] font-semibold">
                      +{entry.coveredAllocations.length - 2} more
                    </div>
                  )}
                </div>
                {isPreferredOff && entry.status === "WORKING" && (
                  <div className="text-[9px] font-semibold text-amber-800">
                    Pref off overridden
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
