"use client";

import React, { useState } from "react";
import {
  CalendarPlus,
  Plus,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  formatCalendarTypeLabel,
  getWeekdayName,
} from "@/engine/calendar";
import type {
  AllocationType,
  AppDatabaseState,
  AvailabilityType,
  OperatingCalendarType,
  ShiftType,
  Weekday,
} from "@/types/roster";

interface AdminConfigPanelProps {
  state: AppDatabaseState;
  onUpsertEntity: (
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
  ) => Promise<void>;
  onDeleteEntity: (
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
  ) => Promise<void>;
}

type AdminSubTab = "employees" | "brands" | "assignments" | "calendar";

export function AdminConfigPanel({
  state,
  onUpsertEntity,
  onDeleteEntity,
}: AdminConfigPanelProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>("employees");

  // Add Employee form
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPodId, setEmpPodId] = useState(state.pods[0]?.id ?? "");
  const [empRole, setEmpRole] = useState("CX Operations Associate");
  const [empPrefOff, setEmpPrefOff] = useState<Weekday>(0);
  const [empSkills, setEmpSkills] = useState<string[]>(["proc-cs"]);

  // Add Brand + initial process rule form
  const [brandName, setBrandName] = useState("");
  const [brandCategory, setBrandCategory] = useState("D2C Retail");
  const [brandPodId, setBrandPodId] = useState(state.pods[0]?.id ?? "");
  const [brandModel, setBrandModel] = useState<
    "SINGLE_RESOURCE" | "MULTI_EMPLOYEE"
  >("SINGLE_RESOURCE");

  // Add Brand-Process Rule form
  const [cfgBrandId, setCfgBrandId] = useState(state.brands[0]?.id ?? "");
  const [cfgProcId, setCfgProcId] = useState(state.processes[0]?.id ?? "");
  const [cfgCalendar, setCfgCalendar] = useState<OperatingCalendarType>(
    "EXCEPT_SUNDAYS_AND_HOLIDAYS"
  );
  const [cfgMinStaff, setCfgMinStaff] = useState(1);
  const [cfgShift, setCfgShift] = useState<ShiftType>("DAY");
  const [cfgWorkloadWeight, setCfgWorkloadWeight] = useState(1);
  const [cfgRequiredSkillLevel, setCfgRequiredSkillLevel] = useState<"BASIC" | "INTERMEDIATE" | "ADVANCED">("BASIC");

  // Add Assignment form
  const [asgEmpId, setAsgEmpId] = useState(state.employees[0]?.id ?? "");
  const [asgBrandId, setAsgBrandId] = useState(state.brands[0]?.id ?? "");
  const [asgProcId, setAsgProcId] = useState(state.processes[0]?.id ?? "");
  const [asgType, setAsgType] = useState<AllocationType>("DEDICATED");

  // Add Holiday & Availability forms
  const [holDate, setHolDate] = useState("2026-12-31");
  const [holName, setHolName] = useState("");
  const [avEmpId, setAvEmpId] = useState(state.employees[0]?.id ?? "");
  const [avStart, setAvStart] = useState("2026-12-21");
  const [avEnd, setAvEnd] = useState("2026-12-21");
  const [avType, setAvType] = useState<AvailabilityType>("PLANNED_LEAVE");
  const [avReason, setAvReason] = useState("");

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) return;
    await onUpsertEntity("employee", {
      name: empName.trim(),
      email:
        empEmail.trim() ||
        `${empName.trim().toLowerCase().replace(/\s+/g, ".")}@cxops.io`,
      podId: empPodId,
      isPodLead: false,
      role: empRole,
      skills: empSkills.length > 0 ? empSkills : ["proc-cs"],
      preferredWeeklyOff: empPrefOff,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
      dailyCapacityPoints: state.workforcePolicy?.defaultDailyCapacityPoints ?? 3,
      skillLevels: Object.fromEntries(empSkills.map((id) => [id, "BASIC"])),
    });
    setEmpName("");
    setEmpEmail("");
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    await onUpsertEntity("brand", {
      name: brandName.trim(),
      category: brandCategory.trim() || "D2C",
      podId: brandPodId,
      staffingModel: brandModel,
    });
    setBrandName("");
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const existing = state.brandProcessConfigs.find(
      (c) => c.brandId === cfgBrandId && c.processId === cfgProcId
    );
    await onUpsertEntity("brandProcessConfig", {
      id: existing?.id,
      brandId: cfgBrandId,
      processId: cfgProcId,
      calendarType: cfgCalendar,
      minStaffRequired: Number(cfgMinStaff) || 1,
      sundayMinStaff: null,
      shiftType: cfgShift,
      active: true,
      workloadWeight: cfgWorkloadWeight,
      requiredSkillLevel: cfgRequiredSkillLevel,
    });
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpsertEntity("assignment", {
      employeeId: asgEmpId,
      brandId: asgBrandId,
      processId: asgProcId,
      allocationType: asgType,
      active: true,
    });
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holDate || !holName.trim()) return;
    await onUpsertEntity("publicHoliday", {
      date: holDate,
      name: holName.trim(),
      scope: "NATIONAL",
    });
    setHolName("");
  };

  const handleAddAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avEmpId || !avStart || !avEnd) return;
    await onUpsertEntity("availabilityEvent", {
      employeeId: avEmpId,
      startDate: avStart,
      endDate: avEnd,
      type: avType,
      reason: avReason.trim() || "Scheduled absence",
    });
    setAvReason("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ["employees", `Employees (${state.employees.length})`],
              [
                "brands",
                `Brands & Operating Rules (${state.brands.length} / ${state.brandProcessConfigs.length})`,
              ],
              ["assignments", `Assignments (${state.assignments.length})`],
              [
                "calendar",
                `Holidays & Leaves (${state.publicHolidays.length} / ${state.availabilityEvents.length})`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                subTab === id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">
          All rule &amp; assignment edits immediately re-validate existing
          rosters.
        </span>
      </div>

      {/* 1. EMPLOYEES */}
      {subTab === "employees" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleAddEmployee}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4"
          >
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              Add Employee
            </h3>
            <input
              type="text"
              required
              placeholder="Full Name"
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <select
              value={empPodId}
              onChange={(e) => setEmpPodId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              {state.pods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Role"
              value={empRole}
              onChange={(e) => setEmpRole(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Preferred Weekly Off
              </label>
              <select
                value={empPrefOff}
                onChange={(e) =>
                  setEmpPrefOff(Number(e.target.value) as Weekday)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                {([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((w) => (
                  <option key={w} value={w}>
                    {getWeekdayName(w)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Process Skills
              </label>
              <div className="flex flex-wrap gap-1.5">
                {state.processes.map((proc) => {
                  const checked = empSkills.includes(proc.id);
                  return (
                    <button
                      type="button"
                      key={proc.id}
                      onClick={() =>
                        setEmpSkills((prev) =>
                          checked
                            ? prev.filter((id) => id !== proc.id)
                            : [...prev, proc.id]
                        )
                      }
                      className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                        checked
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      {proc.code}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Employee
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div className="max-h-[540px] overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Employee</th>
                    <th className="px-3 py-2 font-semibold">Pod</th>
                    <th className="px-3 py-2 font-semibold">Pref Off</th>
                    <th className="px-3 py-2 font-semibold">Skills</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.employees.map((emp) => {
                    const pod = state.pods.find((p) => p.id === emp.podId);
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">
                            {emp.name}{" "}
                            {emp.isPodLead && (
                              <span className="ml-1 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] text-indigo-700">
                                Pod Lead
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {emp.role}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {pod?.name.split("—")[0]}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {getWeekdayName(emp.preferredWeeklyOff)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {emp.skills.map((sid) => {
                              const p = state.processes.find(
                                (x) => x.id === sid
                              );
                              return (
                                <span
                                  key={sid}
                                  className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                                >
                                  {p?.code}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            onClick={() => onDeleteEntity("employee", emp.id)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Remove employee"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. BRANDS & OPERATING RULES */}
      {subTab === "brands" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <form
              onSubmit={handleAddBrand}
              className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Add New Brand
              </h3>
              <input
                type="text"
                required
                placeholder="Brand Name (e.g. GlowVibe)"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Category"
                value={brandCategory}
                onChange={(e) => setBrandCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <select
                value={brandPodId}
                onChange={(e) => setBrandPodId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                {state.pods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={brandModel}
                onChange={(e) =>
                  setBrandModel(
                    e.target.value as "SINGLE_RESOURCE" | "MULTI_EMPLOYEE"
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="SINGLE_RESOURCE">Single Dedicated Employee</option>
                <option value="MULTI_EMPLOYEE">Multi-Employee Brand</option>
              </select>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Add Brand
              </button>
            </form>

            <form
              onSubmit={handleAddRule}
              className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4"
            >
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Settings2 className="h-4 w-4 text-indigo-600" />
                Set / Update Brand-Process Rule
              </h3>
              <select
                value={cfgBrandId}
                onChange={(e) => setCfgBrandId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                {state.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={cfgProcId}
                onChange={(e) => setCfgProcId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                {state.processes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
              <select
                value={cfgCalendar}
                onChange={(e) =>
                  setCfgCalendar(e.target.value as OperatingCalendarType)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="365_DAYS">365 Days (Incl. Sun &amp; Holidays)</option>
                <option value="EXCEPT_HOLIDAYS">
                  Daily (Public Holidays Off)
                </option>
                <option value="EXCEPT_SUNDAYS_AND_HOLIDAYS">
                  Mon–Sat (Sun &amp; Holidays Off)
                </option>
                <option value="WEEKDAYS_ONLY">
                  Mon–Fri (Weekends &amp; Holidays Off)
                </option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Min Staff / Day
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={cfgMinStaff}
                    onChange={(e) => setCfgMinStaff(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Shift
                  </label>
                  <select
                    value={cfgShift}
                    onChange={(e) => setCfgShift(e.target.value as ShiftType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="DAY">DAY</option>
                    <option value="EVENING">EVENING</option>
                    <option value="FLEX">FLEX</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-semibold text-slate-600">Workload Weight
                  <input type="number" min={0.1} max={20} step={0.1} value={cfgWorkloadWeight} onChange={(e) => setCfgWorkloadWeight(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                </label>
                <label className="text-[11px] font-semibold text-slate-600">Required Skill Level
                  <select value={cfgRequiredSkillLevel} onChange={(e) => setCfgRequiredSkillLevel(e.target.value as "BASIC" | "INTERMEDIATE" | "ADVANCED")} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                    <option value="BASIC">Basic</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option>
                  </select>
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Operating Rule
              </button>
            </form>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div className="max-h-[580px] overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Brand</th>
                    <th className="px-3 py-2 font-semibold">Process</th>
                    <th className="px-3 py-2 font-semibold">Operating Rule</th>
                    <th className="px-3 py-2 font-semibold">Min Staff</th>
                    <th className="px-3 py-2 font-semibold">Load / Skill</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Remove
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.brandProcessConfigs.map((cfg) => {
                    const b = state.brands.find((x) => x.id === cfg.brandId);
                    const p = state.processes.find(
                      (x) => x.id === cfg.processId
                    );
                    return (
                      <tr key={cfg.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {b?.name}
                        </td>
                        <td className="px-3 py-2">
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                            {p?.code}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {formatCalendarTypeLabel(cfg.calendarType)} ·{" "}
                          {cfg.shiftType}
                        </td>
                        <td className="px-3 py-2 tabular-nums">
                          {cfg.minStaffRequired}
                          {cfg.sundayMinStaff !== null
                            ? ` (Sun ${cfg.sundayMinStaff})`
                            : ""}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">{cfg.workloadWeight ?? 1} pts · {cfg.requiredSkillLevel ?? "BASIC"}</td>
                        <td className="px-3 py-2 text-right">
                          <button
                            onClick={() =>
                              onDeleteEntity("brandProcessConfig", cfg.id)
                            }
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. ASSIGNMENTS */}
      {subTab === "assignments" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleAddAssignment}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4"
          >
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-indigo-600" />
              Assign Employee to Brand &amp; Process
            </h3>
            <select
              value={asgEmpId}
              onChange={(e) => setAsgEmpId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              {state.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <select
              value={asgBrandId}
              onChange={(e) => setAsgBrandId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              {state.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={asgProcId}
              onChange={(e) => setAsgProcId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              {state.processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
            <select
              value={asgType}
              onChange={(e) => setAsgType(e.target.value as AllocationType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="DEDICATED">DEDICATED (Single-resource)</option>
              <option value="PRIMARY">PRIMARY (Process owner)</option>
              <option value="SHARED">SHARED (Multi-employee)</option>
              <option value="BACKUP">BACKUP (Covers weekly offs/leaves)</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Add Assignment
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div className="max-h-[540px] overflow-y-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Employee</th>
                    <th className="px-3 py-2 font-semibold">Brand</th>
                    <th className="px-3 py-2 font-semibold">Process</th>
                    <th className="px-3 py-2 font-semibold">Type</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Remove
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.assignments.map((a) => {
                    const e = state.employees.find(
                      (x) => x.id === a.employeeId
                    );
                    const b = state.brands.find((x) => x.id === a.brandId);
                    const p = state.processes.find((x) => x.id === a.processId);
                    return (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {e?.name}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{b?.name}</td>
                        <td className="px-3 py-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold">
                            {p?.code}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              a.allocationType === "BACKUP"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {a.allocationType}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            onClick={() => onDeleteEntity("assignment", a.id)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. HOLIDAYS & LEAVES */}
      {subTab === "calendar" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <CalendarPlus className="h-4 w-4 text-violet-600" />
              Public Holidays
            </h3>
            <form onSubmit={handleAddHoliday} className="flex gap-2">
              <input
                type="date"
                required
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Holiday Name"
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Add
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {state.publicHolidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {h.date}
                    </span>{" "}
                    — {h.name}
                  </div>
                  <button
                    onClick={() => onDeleteEntity("publicHoliday", h.id)}
                    className="rounded p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Planned Leaves &amp; Approved Comp-Offs
            </h3>
            <form onSubmit={handleAddAvailability} className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={avEmpId}
                  onChange={(e) => setAvEmpId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {state.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <select
                  value={avType}
                  onChange={(e) =>
                    setAvType(e.target.value as AvailabilityType)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="PLANNED_LEAVE">Planned Leave</option>
                  <option value="APPROVED_COMP_OFF">Approved Comp-Off</option>
                  <option value="UNAVAILABLE">Unavailable</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={avStart}
                  onChange={(e) => setAvStart(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={avEnd}
                  onChange={(e) => setAvEnd(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Reason"
                  value={avReason}
                  onChange={(e) => setAvReason(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Add Event
                </button>
              </div>
            </form>
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
              {state.availabilityEvents.map((ev) => {
                const e = state.employees.find((x) => x.id === ev.employeeId);
                return (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {e?.name}
                      </span>{" "}
                      ·{" "}
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                        {ev.type}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        {ev.startDate} to {ev.endDate} — {ev.reason}
                      </div>
                    </div>
                    <button
                      onClick={() => onDeleteEntity("availabilityEvent", ev.id)}
                      className="rounded p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
