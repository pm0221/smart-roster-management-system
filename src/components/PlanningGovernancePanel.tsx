"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  GitBranch,
  History,
  Play,
  Save,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { calculateWorkforceMetrics, DEFAULT_WORKFORCE_POLICY, scoreRoster } from "@/lib/governance";
import type {
  AppDatabaseState,
  OptimizationProfile,
  RosterApproval,
  WorkforcePolicy,
} from "@/types/roster";
import type { MonthlyRoster } from "@/types/roster";

type ScenarioType = "EMPLOYEE_UNAVAILABLE" | "SIMULTANEOUS_ABSENCE" | "MIN_STAFF_REQUIREMENT" | "EMPLOYEE_CAPACITY" | "ADD_BRAND" | "POD_TRANSFER";
type Alternative = {
  id: OptimizationProfile;
  label: string;
  description: string;
  score: { total: number; coverage: number; preference: number; fairness: number; workload: number; isConstraintValid: boolean };
  roster: MonthlyRoster;
};
type ScenarioResult = {
  scenarioLabel: string;
  persisted: false;
  before: { coverageRate: number; criticalConflicts: number; warningConflicts: number; overloadedEmployees: number; averageUtilization: number; totalLoadPoints: number };
  after: { coverageRate: number; criticalConflicts: number; warningConflicts: number; overloadedEmployees: number; averageUtilization: number; totalLoadPoints: number };
  delta: { coverageRate: number; criticalConflicts: number; warningConflicts: number; overloadedEmployees: number };
  affectedEmployees: Array<{ employeeId: string; employeeName: string; utilizationPercent: number; overloadedDays: number }>;
};

interface PlanningGovernancePanelProps {
  state: AppDatabaseState;
  month: string;
  roster?: MonthlyRoster;
  onStateChange: (state: AppDatabaseState) => void;
  onNotice: (message: string, type?: "success" | "info" | "error") => void;
}

const cardClass = "rounded-xl border border-slate-200 bg-white p-4";
const sectionTitle = "flex items-center gap-2 text-sm font-semibold text-slate-900";
const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800";
const buttonClass = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50";

async function requestJson<T>(url: string, body: unknown, method = "POST"): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

function Metric({ label, value, suffix = "" }: { label: string; value: string | number; suffix?: string }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-bold tabular-nums text-slate-900">{value}{suffix}</div>
    </div>
  );
}

export function PlanningGovernancePanel({ state, month, roster, onStateChange, onNotice }: PlanningGovernancePanelProps) {
  const policy = { ...DEFAULT_WORKFORCE_POLICY, ...(state.workforcePolicy ?? {}) };
  const metrics = useMemo(() => roster ? calculateWorkforceMetrics(state, roster) : [], [state, roster]);
  const quality = useMemo(() => roster ? scoreRoster(state, roster) : null, [state, roster]);
  const [busy, setBusy] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<Alternative[]>([]);
  const [scenarioType, setScenarioType] = useState<ScenarioType>("EMPLOYEE_UNAVAILABLE");
  const [scenarioEmployeeId, setScenarioEmployeeId] = useState(state.employees.find((e) => e.active)?.id ?? "");
  const [scenarioEmployeeIds, setScenarioEmployeeIds] = useState<string[]>(state.employees.filter((e) => e.active).slice(0, 2).map((e) => e.id));
  const [scenarioBrandName, setScenarioBrandName] = useState("Scenario Brand");
  const [scenarioBrandPodId, setScenarioBrandPodId] = useState(state.pods[0]?.id ?? "");
  const [scenarioBrandEmployeeId, setScenarioBrandEmployeeId] = useState(state.employees.find((e) => e.active)?.id ?? "");
  const [scenarioTargetPodId, setScenarioTargetPodId] = useState(state.pods[1]?.id ?? state.pods[0]?.id ?? "");
  const [scenarioBrandCalendar, setScenarioBrandCalendar] = useState<"365_DAYS" | "EXCEPT_HOLIDAYS" | "EXCEPT_SUNDAYS_AND_HOLIDAYS" | "WEEKDAYS_ONLY">("EXCEPT_SUNDAYS_AND_HOLIDAYS");
  const [scenarioStart, setScenarioStart] = useState(`${month}-10`);
  const [scenarioEnd, setScenarioEnd] = useState(`${month}-12`);
  const [scenarioBrandId, setScenarioBrandId] = useState(state.brands[0]?.id ?? "");
  const [scenarioProcessId, setScenarioProcessId] = useState(state.processes[0]?.id ?? "");
  const [scenarioMinStaff, setScenarioMinStaff] = useState(2);
  const [scenarioCapacity, setScenarioCapacity] = useState(1);
  const [scenarioResult, setScenarioResult] = useState<ScenarioResult | null>(null);
  const [policyDraft, setPolicyDraft] = useState<WorkforcePolicy>(policy);
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, number>>({});
  const [selectedSkillEmployeeId, setSelectedSkillEmployeeId] = useState(state.employees.find((e) => e.active)?.id ?? "");
  const [skillSelections, setSkillSelections] = useState<Record<string, string>>({});
  const [approvalComments, setApprovalComments] = useState("");
  const approval: RosterApproval | undefined = state.rosterApprovals?.[month];
  const versions = (state.rosterVersions ?? []).filter((version) => version.month === month).slice(0, 12);
  const auditLogs = (state.auditLogs ?? []).filter((log) => !log.month || log.month === month).slice(0, 15);

  useEffect(() => {
    setPolicyDraft(policy);
  }, [state.workforcePolicy]);

  const selectedSkillEmployee = state.employees.find((employee) => employee.id === selectedSkillEmployeeId);
  useEffect(() => {
    if (!selectedSkillEmployee) return;
    setSkillSelections(Object.fromEntries(state.processes.map((process) => [
      process.id,
      selectedSkillEmployee.skills.includes(process.id)
        ? (selectedSkillEmployee.skillLevels?.[process.id] ?? "BASIC")
        : "",
    ])));
  }, [selectedSkillEmployeeId, state.employees]);

  const skillSummary = useMemo(() => state.processes.map((process) => {
    const qualified = state.employees.filter((employee) => employee.active && employee.skills.includes(process.id));
    const activeAssignments = state.assignments.filter((assignment) => assignment.active && assignment.processId === process.id);
    const unqualified = activeAssignments.filter((assignment) => !state.employees.find((employee) => employee.id === assignment.employeeId)?.skills.includes(process.id));
    return { process, qualifiedCount: qualified.length, assignmentCount: activeAssignments.length, unqualifiedCount: unqualified.length, singlePointRisk: qualified.length <= 1 };
  }), [state]);

  const sundayStats = useMemo(() => {
    if (!roster) return { min: 0, max: 0, spread: 0, working: 0, off: 0 };
    const counts = metrics.map((metric) => metric.sundayWorkdays);
    const offs = metrics.map((metric) => metric.weeklyOffs);
    const min = counts.length ? Math.min(...counts) : 0;
    const max = counts.length ? Math.max(...counts) : 0;
    return { min, max, spread: max - min, working: counts.reduce((sum, count) => sum + count, 0), off: offs.reduce((sum, count) => sum + count, 0) };
  }, [metrics, roster]);

  const handleGenerateAlternatives = async () => {
    setBusy("alternatives");
    try {
      const data = await requestJson<{ alternatives: Alternative[] }>("/api/roster/alternatives", { month, autoAssignBackups: true });
      setAlternatives(data.alternatives);
      onNotice(`Generated ${data.alternatives.length} roster alternatives. Plans with no hard-constraint gaps are ranked first.`, "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not generate alternatives", "error");
    } finally { setBusy(null); }
  };

  const handleSelectAlternative = async (profile: OptimizationProfile) => {
    setBusy(`select-${profile}`);
    try {
      const data = await requestJson<{ state: AppDatabaseState }>("/api/roster/select-alternative", { month, profile, autoAssignBackups: true });
      onStateChange(data.state);
      setAlternatives([]);
      onNotice(`${profile.replaceAll("_", " ")} roster plan selected and saved as Draft.`, "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not select plan", "error");
    } finally { setBusy(null); }
  };

  const handleScenario = async () => {
    setBusy("scenario");
    try {
      const payload: Record<string, unknown> = { month, scenarioType };
      if (scenarioType === "EMPLOYEE_UNAVAILABLE") Object.assign(payload, { employeeId: scenarioEmployeeId, startDate: scenarioStart, endDate: scenarioEnd, reason: "What-if scenario; this change is not saved." });
      if (scenarioType === "SIMULTANEOUS_ABSENCE") Object.assign(payload, { employeeIds: scenarioEmployeeIds, startDate: scenarioStart, endDate: scenarioEnd });
      if (scenarioType === "MIN_STAFF_REQUIREMENT") Object.assign(payload, { brandId: scenarioBrandId, processId: scenarioProcessId, minStaffRequired: scenarioMinStaff });
      if (scenarioType === "EMPLOYEE_CAPACITY") Object.assign(payload, { employeeId: scenarioEmployeeId, capacityPoints: scenarioCapacity });
      if (scenarioType === "ADD_BRAND") Object.assign(payload, { brandName: scenarioBrandName, brandPodId: scenarioBrandPodId, brandEmployeeId: scenarioBrandEmployeeId, processId: scenarioProcessId, brandCalendarType: scenarioBrandCalendar });
      if (scenarioType === "POD_TRANSFER") Object.assign(payload, { employeeId: scenarioEmployeeId, targetPodId: scenarioTargetPodId });
      const data = await requestJson<ScenarioResult>("/api/roster/scenario", payload);
      setScenarioResult(data);
      onNotice("Scenario calculated only in memory. Your saved roster and employee availability were not changed.", "info");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Scenario could not be calculated", "error");
    } finally { setBusy(null); }
  };

  const handleSavePolicy = async () => {
    setBusy("policy");
    try {
      const data = await requestJson<{ state: AppDatabaseState }>("/api/workforce/policy", { policy: policyDraft, actor: "Operations Manager" }, "PATCH");
      onStateChange(data.state);
      onNotice("Workforce policies saved. Existing rosters were revalidated against the new constraints.", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Policy save failed", "error");
    } finally { setBusy(null); }
  };

  const handleSaveCapacity = async (employeeId: string) => {
    setBusy(`capacity-${employeeId}`);
    try {
      const data = await requestJson<{ state: AppDatabaseState }>("/api/workforce/capacity", { employeeId, dailyCapacityPoints: Number(capacityDrafts[employeeId] ?? state.employees.find((e) => e.id === employeeId)?.dailyCapacityPoints ?? policy.defaultDailyCapacityPoints) }, "PATCH");
      onStateChange(data.state);
      onNotice("Employee capacity updated and existing rosters revalidated.", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Capacity update failed", "error");
    } finally { setBusy(null); }
  };

  const handleSaveSkills = async () => {
    if (!selectedSkillEmployee) return;
    setBusy("skills");
    try {
      const skills = Object.entries(skillSelections).filter(([, level]) => Boolean(level)).map(([id]) => id);
      const skillLevels = Object.fromEntries(Object.entries(skillSelections).filter(([, level]) => Boolean(level)));
      const data = await requestJson<{ state: AppDatabaseState }>("/api/workforce/skills", { employeeId: selectedSkillEmployee.id, skills, skillLevels }, "PATCH");
      onStateChange(data.state);
      onNotice(`${selectedSkillEmployee.name}'s skill profile was saved. Assignments without the required skill are flagged.`, "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Skill profile update failed", "error");
    } finally { setBusy(null); }
  };

  const handleApproval = async (action: string, actorId: string, actorRole?: string) => {
    setBusy(`approval-${actorId}`);
    try {
      const data = await requestJson<{ state: AppDatabaseState }>("/api/roster/approval", { month, action, actorId, actorRole, comments: approvalComments });
      onStateChange(data.state);
      setApprovalComments("");
      onNotice("Roster approval workflow updated and recorded in the audit history.", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Approval action failed", "error");
    } finally { setBusy(null); }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!window.confirm("Restore this roster version? The current roster will be saved in history and the restored version will return as Draft.")) return;
    setBusy(`restore-${versionId}`);
    try {
      const data = await requestJson<{ state: AppDatabaseState }>("/api/roster/version", { versionId, actor: "Operations Manager" });
      onStateChange(data.state);
      onNotice("Version restored as Draft. Approval must be completed again before publication.", "success");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Version restore failed", "error");
    } finally { setBusy(null); }
  };

  const updatePolicy = <K extends keyof WorkforcePolicy>(key: K, value: WorkforcePolicy[K]) => setPolicyDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="space-y-5">
      {!roster && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Generate the {month} roster to compare plan quality, review fairness and workload, and start the approval workflow.</div>}

      {/* 01 — roster optimisation */}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className={sectionTitle}><WandSparkles className="h-4 w-4 text-indigo-600" /> 01 · Multi-Objective Roster Optimisation</h2>
            <p className="mt-1 text-xs text-slate-500">Compare balanced, preference-led and fairness-led plans. Mandatory coverage remains the highest scoring factor.</p>
          </div>
          <button onClick={handleGenerateAlternatives} disabled={!roster || busy !== null} className={buttonClass}><Sparkles className="h-3.5 w-3.5" />{busy === "alternatives" ? "Generating…" : "Generate 3 Alternatives"}</button>
        </div>
        {quality && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Metric label="Current quality score" value={quality.total} suffix="/100" />
          <Metric label="Coverage" value={quality.coverage} suffix="%" />
          <Metric label="Preference" value={quality.preference} suffix="%" />
          <Metric label="Fairness" value={quality.fairness} suffix="/100" />
          <Metric label="Workload balance" value={quality.workload} suffix="/100" />
        </div>}
        {alternatives.length > 0 && <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
          {alternatives.map((plan, index) => <div key={plan.id} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2"><div className="text-xs font-semibold text-slate-900">{index + 1}. {plan.label}</div><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${plan.score.isConstraintValid ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{plan.score.isConstraintValid ? "No critical gaps" : `${plan.roster.summary.criticalConflicts} critical gaps`}</span></div>
            <p className="mt-1 text-[11px] text-slate-500">{plan.description}</p>
            <div className="mt-2 text-xl font-bold tabular-nums text-slate-900">{plan.score.total}<span className="text-xs font-medium text-slate-500"> / 100</span></div>
            <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-600"><span>Coverage: {plan.score.coverage}%</span><span>Preference: {plan.score.preference}%</span><span>Fairness: {plan.score.fairness}</span><span>Workload: {plan.score.workload}</span></div>
            <button onClick={() => handleSelectAlternative(plan.id)} disabled={busy !== null || !plan.score.isConstraintValid} title={!plan.score.isConstraintValid ? "Resolve the critical gaps before selecting this plan." : "Apply this plan as the current Draft roster."} className={`${buttonClass} mt-3 w-full`}><CheckCircle2 className="h-3.5 w-3.5" />{plan.score.isConstraintValid ? "Select this plan" : "Resolve critical gaps first"}</button>
          </div>)}
        </div>}
      </section>

      {/* 02 — scenario simulator */}
      <section className={cardClass}>
        <h2 className={sectionTitle}><Activity className="h-4 w-4 text-indigo-600" /> 02 · What-If Scenario Simulator</h2>
        <p className="mt-1 text-xs text-slate-500">Test employee absence, increased process staffing or a capacity change without writing anything to the saved roster.</p>
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-4">
          <select className={inputClass} value={scenarioType} onChange={(e) => { setScenarioType(e.target.value as ScenarioType); setScenarioResult(null); }}>
            <option value="EMPLOYEE_UNAVAILABLE">One employee unavailable</option>
            <option value="SIMULTANEOUS_ABSENCE">Simultaneous employee absences</option>
            <option value="MIN_STAFF_REQUIREMENT">Increase minimum staffing</option>
            <option value="EMPLOYEE_CAPACITY">Change employee capacity</option>
            <option value="ADD_BRAND">Add a new brand</option>
            <option value="POD_TRANSFER">Transfer employee to another pod</option>
          </select>
          {scenarioType === "EMPLOYEE_UNAVAILABLE" && <>
            <select className={inputClass} value={scenarioEmployeeId} onChange={(e) => setScenarioEmployeeId(e.target.value)}>{state.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
            <input type="date" className={inputClass} value={scenarioStart} onChange={(e) => setScenarioStart(e.target.value)} />
            <input type="date" className={inputClass} value={scenarioEnd} onChange={(e) => setScenarioEnd(e.target.value)} />
          </>}
          {scenarioType === "SIMULTANEOUS_ABSENCE" && <>
            <select multiple size={3} className={`${inputClass} min-h-20`} value={scenarioEmployeeIds} onChange={(e) => setScenarioEmployeeIds(Array.from(e.target.selectedOptions, (option) => option.value))}>{state.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
            <input type="date" className={inputClass} value={scenarioStart} onChange={(e) => setScenarioStart(e.target.value)} />
            <input type="date" className={inputClass} value={scenarioEnd} onChange={(e) => setScenarioEnd(e.target.value)} />
          </>}
          {scenarioType === "MIN_STAFF_REQUIREMENT" && <>
            <select className={inputClass} value={scenarioBrandId} onChange={(e) => setScenarioBrandId(e.target.value)}>{state.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <select className={inputClass} value={scenarioProcessId} onChange={(e) => setScenarioProcessId(e.target.value)}>{state.processes.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}</select>
            <input type="number" min={1} max={20} className={inputClass} value={scenarioMinStaff} onChange={(e) => setScenarioMinStaff(Number(e.target.value))} />
          </>}
          {scenarioType === "EMPLOYEE_CAPACITY" && <>
            <select className={inputClass} value={scenarioEmployeeId} onChange={(e) => setScenarioEmployeeId(e.target.value)}>{state.employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
            <input type="number" min={0.5} max={20} step={0.5} className={inputClass} value={scenarioCapacity} onChange={(e) => setScenarioCapacity(Number(e.target.value))} />
          </>}
          {scenarioType === "ADD_BRAND" && <>
            <input className={inputClass} value={scenarioBrandName} onChange={(e) => setScenarioBrandName(e.target.value)} placeholder="Proposed brand name" />
            <select className={inputClass} value={scenarioBrandPodId} onChange={(e) => setScenarioBrandPodId(e.target.value)}>{state.pods.map((pod) => <option key={pod.id} value={pod.id}>{pod.name}</option>)}</select>
            <select className={inputClass} value={scenarioBrandEmployeeId} onChange={(e) => setScenarioBrandEmployeeId(e.target.value)}>{state.employees.filter((employee) => employee.active).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>
            <select className={inputClass} value={scenarioProcessId} onChange={(e) => setScenarioProcessId(e.target.value)}>{state.processes.map((process) => <option key={process.id} value={process.id}>{process.code}</option>)}</select>
            <select className={inputClass} value={scenarioBrandCalendar} onChange={(e) => setScenarioBrandCalendar(e.target.value as typeof scenarioBrandCalendar)}><option value="365_DAYS">365 days</option><option value="EXCEPT_HOLIDAYS">Except holidays</option><option value="EXCEPT_SUNDAYS_AND_HOLIDAYS">Mon–Sat</option><option value="WEEKDAYS_ONLY">Weekdays only</option></select>
          </>}
          {scenarioType === "POD_TRANSFER" && <>
            <select className={inputClass} value={scenarioEmployeeId} onChange={(e) => setScenarioEmployeeId(e.target.value)}>{state.employees.filter((e) => e.active && !e.isPodLead).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
            <select className={inputClass} value={scenarioTargetPodId} onChange={(e) => setScenarioTargetPodId(e.target.value)}>{state.pods.map((pod) => <option key={pod.id} value={pod.id}>{pod.name}</option>)}</select>
          </>}
        </div>
        <button onClick={handleScenario} disabled={!roster || busy !== null} className={`${buttonClass} mt-3`}><Play className="h-3.5 w-3.5" />{busy === "scenario" ? "Simulating…" : "Run Scenario"}</button>
        {scenarioResult && <div className="mt-4 rounded-lg border border-indigo-100 bg-indigo-50/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="text-xs font-semibold text-slate-900">{scenarioResult.scenarioLabel}</div><span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-indigo-700">Preview only · not saved</span></div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Coverage change" value={`${scenarioResult.delta.coverageRate > 0 ? "+" : ""}${scenarioResult.delta.coverageRate}`} suffix=" pp" /><Metric label="Critical gap change" value={`${scenarioResult.delta.criticalConflicts > 0 ? "+" : ""}${scenarioResult.delta.criticalConflicts}`} /><Metric label="Warning change" value={`${scenarioResult.delta.warningConflicts > 0 ? "+" : ""}${scenarioResult.delta.warningConflicts}`} /><Metric label="Overloaded employee change" value={`${scenarioResult.delta.overloadedEmployees > 0 ? "+" : ""}${scenarioResult.delta.overloadedEmployees}`} /></div>
          <div className="mt-2 text-[11px] text-slate-700">Coverage: {scenarioResult.before.coverageRate}% → {scenarioResult.after.coverageRate}% · Critical gaps: {scenarioResult.before.criticalConflicts} → {scenarioResult.after.criticalConflicts}</div>
          {scenarioResult.affectedEmployees.length > 0 && <div className="mt-2 text-[11px] text-amber-800">Employees over capacity in simulated roster: {scenarioResult.affectedEmployees.map((e) => `${e.employeeName} (${e.utilizationPercent}%)`).join(" · ")}</div>}
        </div>}
      </section>

      {/* 05 + 07 — capacity and fairness */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={cardClass}>
          <h2 className={sectionTitle}><BarChart3 className="h-4 w-4 text-indigo-600" /> 05 · Workload & Capacity Management</h2>
          <p className="mt-1 text-xs text-slate-500">Workload points are calculated from active brand-process allocations and compared with each employee’s daily capacity.</p>
          {roster && <div className="mt-3 max-h-[360px] overflow-auto">
            <table className="min-w-full text-left text-[11px]"><thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="px-2 py-2">Employee</th><th className="px-2 py-2">Load</th><th className="px-2 py-2">Utilisation</th><th className="px-2 py-2">Capacity/day</th><th className="px-2 py-2"></th></tr></thead><tbody className="divide-y divide-slate-100">{metrics.map((metric) => <tr key={metric.employee.id}><td className="px-2 py-2"><div className="font-semibold text-slate-800">{metric.employee.name}</div><div className="text-[10px] text-slate-500">{metric.scheduledDays} work days · {metric.overloadedDays} overload days</div></td><td className="px-2 py-2 tabular-nums">{metric.totalLoadPoints.toFixed(1)} / {metric.capacityPoints.toFixed(1)}</td><td className="px-2 py-2"><span className={`font-semibold ${metric.utilizationPercent > 100 ? "text-rose-700" : metric.utilizationPercent > 85 ? "text-amber-700" : "text-emerald-700"}`}>{metric.utilizationPercent}%</span></td><td className="px-2 py-2"><input aria-label={`Capacity for ${metric.employee.name}`} type="number" min={0.5} max={20} step={0.5} className="w-20 rounded border border-slate-300 px-2 py-1" value={capacityDrafts[metric.employee.id] ?? metric.employee.dailyCapacityPoints ?? policy.defaultDailyCapacityPoints} onChange={(e) => setCapacityDrafts((prev) => ({ ...prev, [metric.employee.id]: Number(e.target.value) }))} /></td><td className="px-2 py-2"><button onClick={() => handleSaveCapacity(metric.employee.id)} disabled={busy !== null} className="rounded-md border border-slate-200 p-1.5 text-indigo-700 hover:bg-indigo-50" title="Save employee capacity"><Save className="h-3.5 w-3.5" /></button></td></tr>)}</tbody></table>
          </div>}
          {!roster && <div className="mt-3 text-xs text-slate-500">Generate a roster to calculate workload utilisation.</div>}
        </div>

        <div className={cardClass}>
          <h2 className={sectionTitle}><Scale className="h-4 w-4 text-indigo-600" /> 07 · Workforce Fairness & Burnout Monitoring</h2>
          <p className="mt-1 text-xs text-slate-500">Tracks Sunday distribution, weekly offs and continuous working-day risk using the selected monthly roster.</p>
          {roster && <>
            <div className="mt-3 grid grid-cols-2 gap-2"><Metric label="Fairness score" value={quality?.fairness ?? 0} suffix="/100" /><Metric label="Sunday work spread" value={sundayStats.spread} suffix=" shifts" /><Metric label="Total Sunday shifts" value={sundayStats.working} /><Metric label="Weekly offs recorded" value={sundayStats.off} /></div>
            <div className="mt-3 space-y-2">{metrics.slice().sort((a, b) => b.sundayWorkdays - a.sundayWorkdays).slice(0, 8).map((metric) => <div key={metric.employee.id} className="flex items-center justify-between gap-2 text-[11px]"><span className="truncate text-slate-700">{metric.employee.name}</span><div className="flex items-center gap-2"><span className="text-slate-500">{metric.weeklyOffs} offs</span><span className="w-20 text-right font-semibold tabular-nums text-slate-800">{metric.sundayWorkdays} Sundays</span></div></div>)}</div>
            <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-[10px] text-slate-600">Sunday work distribution range: {sundayStats.min} to {sundayStats.max} shifts per employee. A large spread indicates an imbalance to review; this score is an operational indicator, not a medical or legal burnout assessment.</div>
          </>}
          {!roster && <div className="mt-3 text-xs text-slate-500">Generate a roster to review fairness indicators.</div>}
        </div>
      </section>

      {/* 08 — skills */}
      <section className={cardClass}>
        <h2 className={sectionTitle}><Award className="h-4 w-4 text-indigo-600" /> 08 · Skill-Based Resource Allocation</h2>
        <p className="mt-1 text-xs text-slate-500">Process skills and proficiency determine backup eligibility. Unqualified assigned resources become critical conflicts when skill matching is enabled.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">Process qualification coverage</div>
            {skillSummary.map((item) => <div key={item.process.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"><div><div className="text-xs font-semibold text-slate-800">{item.process.code} · {item.process.name}</div><div className="text-[10px] text-slate-500">{item.assignmentCount} assignments · {item.unqualifiedCount} unqualified</div></div><div className="text-right"><div className={`text-sm font-bold ${item.singlePointRisk || item.unqualifiedCount ? "text-amber-700" : "text-emerald-700"}`}>{item.qualifiedCount} trained</div><div className="text-[10px] text-slate-500">{item.singlePointRisk ? "Single-point skill risk" : "Resource pool"}</div></div></div>)}
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xs font-semibold text-slate-800">Maintain employee skill profile</div>
            <select className={`${inputClass} mt-2`} value={selectedSkillEmployeeId} onChange={(e) => setSelectedSkillEmployeeId(e.target.value)}>{state.employees.filter((employee) => employee.active).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>
            <div className="mt-2 space-y-1.5">{state.processes.map((process) => <div key={process.id} className="grid grid-cols-[1fr_130px] items-center gap-2"><label className="flex items-center gap-2 text-[11px] text-slate-700"><input type="checkbox" checked={Boolean(skillSelections[process.id])} onChange={(e) => setSkillSelections((current) => ({ ...current, [process.id]: e.target.checked ? "BASIC" : "" }))} />{process.code} · {process.name}</label><select className={inputClass} value={skillSelections[process.id] ?? ""} disabled={!skillSelections[process.id]} onChange={(e) => setSkillSelections((current) => ({ ...current, [process.id]: e.target.value }))}><option value="BASIC">Basic</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></div>)}</div>
            <button onClick={handleSaveSkills} disabled={busy !== null} className={`${buttonClass} mt-3`}><Save className="h-3.5 w-3.5" />Save verified skills</button>
          </div>
        </div>
      </section>

      {/* 15 — approval */}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className={sectionTitle}><ClipboardCheck className="h-4 w-4 text-indigo-600" /> 15 · Multi-Level Approval Workflow</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">{(approval?.status ?? "NOT_SUBMITTED").replaceAll("_", " ")}</span></div>
        <p className="mt-1 text-xs text-slate-500">Submit a conflict-free roster for each Pod Lead’s sign-off, followed by final Operations Manager approval.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">{state.pods.map((pod) => { const done = approval?.podLeadApprovals.some((item) => item.podId === pod.id); return <span key={pod.id} className={`rounded-lg border px-2.5 py-1.5 ${done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{done ? "✓" : "○"} {pod.name.split("—")[0].trim()}</span>; })}<span className={`rounded-lg border px-2.5 py-1.5 ${approval?.status === "APPROVED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{approval?.managerApproval ? "✓" : "○"} Operations Manager</span></div>
        <textarea value={approvalComments} onChange={(e) => setApprovalComments(e.target.value)} placeholder="Optional reviewer comment or rejection reason" className={`${inputClass} mt-3 min-h-16`} />
        <div className="mt-3 flex flex-wrap gap-2">
          {(!approval || approval.status === "NOT_SUBMITTED" || approval.status === "REJECTED") && <button onClick={() => handleApproval("SUBMIT", "ops-manager-demo", "OPERATIONS_MANAGER")} disabled={!roster || roster.summary.criticalConflicts > 0 || busy !== null} className={buttonClass}><ShieldCheck className="h-3.5 w-3.5" />Submit for approval</button>}
          {approval?.status === "PENDING_POD_LEADS" && state.pods.filter((pod) => !approval.podLeadApprovals.some((item) => item.podId === pod.id)).map((pod) => <button key={pod.id} onClick={() => handleApproval("APPROVE_POD", pod.podLeadId, "POD_LEAD")} disabled={busy !== null} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">Approve as {state.employees.find((employee) => employee.id === pod.podLeadId)?.name ?? pod.name}</button>)}
          {approval?.status === "PENDING_OPERATIONS_MANAGER" && <button onClick={() => handleApproval("APPROVE_MANAGER", "ops-manager-demo", "OPERATIONS_MANAGER")} disabled={busy !== null} className={buttonClass}><CheckCircle2 className="h-3.5 w-3.5" />Final Operations Manager approval</button>}
          {approval && ["PENDING_POD_LEADS", "PENDING_OPERATIONS_MANAGER"].includes(approval.status) && <button onClick={() => handleApproval("REJECT", "ops-manager-demo", "OPERATIONS_MANAGER")} disabled={busy !== null || !approvalComments.trim()} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-50">Reject with reason</button>}
        </div>
        {approval?.rejectionReason && <div className="mt-2 text-[11px] text-rose-700">Latest rejection: {approval.rejectionReason}</div>}
        <div className="mt-3 rounded-lg border border-amber-100 bg-amber-50 p-2.5 text-[10px] leading-relaxed text-amber-900">Demo-mode reviewer identities are selected by the workflow controls. The source project does not yet include user authentication; before production, protect approval endpoints with real sign-in and server-side role-based access control.</div>
      </section>

      {/* 16 — versions and audit */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className={cardClass}>
          <h2 className={sectionTitle}><GitBranch className="h-4 w-4 text-indigo-600" /> 16 · Roster Version Control</h2>
          <p className="mt-1 text-xs text-slate-500">Generated plans, manual edits, resolutions, configuration revalidation and publication actions create restorable snapshots.</p>
          <div className="mt-3 space-y-2">{versions.length ? versions.map((version) => <div key={version.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"><div className="min-w-0"><div className="text-xs font-semibold text-slate-800">{version.action.replaceAll("-", " ")}</div><div className="text-[10px] text-slate-500">{new Date(version.createdAt).toLocaleString()} · {version.actor}</div><div className="max-w-[440px] truncate text-[10px] text-slate-600">{version.summary}</div></div><button onClick={() => handleRestoreVersion(version.id)} disabled={busy !== null} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-50"><ArchiveRestore className="h-3 w-3" />Restore</button></div>) : <div className="text-xs text-slate-500">No snapshots saved for {month} yet. Generate or edit a roster to begin version history.</div>}</div>
        </div>
        <div className={cardClass}>
          <h2 className={sectionTitle}><History className="h-4 w-4 text-indigo-600" /> Audit History</h2>
          <p className="mt-1 text-xs text-slate-500">A timestamped activity trail for roster changes, approvals, policy edits and resource updates.</p>
          <div className="mt-3 max-h-[340px] space-y-2 overflow-auto">{auditLogs.length ? auditLogs.map((log) => <div key={log.id} className="border-l-2 border-indigo-200 pl-3 py-1"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] font-semibold text-slate-800">{log.action.replaceAll("-", " ")}</span><span className="text-[10px] text-slate-500">{new Date(log.timestamp).toLocaleString()}</span></div><div className="mt-0.5 text-[10px] text-slate-600">{log.summary}</div><div className="text-[10px] text-slate-400">By {log.actor}</div></div>) : <div className="text-xs text-slate-500">No audit activity recorded yet.</div>}</div>
        </div>
      </section>

      {/* 20 — policies */}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className={sectionTitle}><SlidersHorizontal className="h-4 w-4 text-indigo-600" /> 20 · Configurable Workforce Policies</h2><button onClick={handleSavePolicy} disabled={busy !== null} className={buttonClass}><Save className="h-3.5 w-3.5" />{busy === "policy" ? "Saving…" : "Save Policies"}</button></div>
        <p className="mt-1 text-xs text-slate-500">Change scheduling limits and workload controls without editing source code. The system revalidates existing rosters after save.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([ ["maxConsecutiveWorkingDays", "Maximum consecutive working days", 1, 7, 1], ["maxWeeklyWorkingDays", "Maximum weekly working days", 1, 7, 1], ["maxDistinctBrandsPerDay", "Maximum brands per day", 1, 20, 1], ["shiftDurationHours", "Shift duration (hours)", 1, 24, 1], ["minimumRestHours", "Minimum inter-shift rest (hours)", 0, 24, 1], ["dayShiftStartHour", "DAY shift start hour (24h)", 0, 23, 1], ["eveningShiftStartHour", "EVENING shift start hour (24h)", 0, 23, 1], ["overtimeThresholdHoursPerWeek", "Weekly overtime threshold (hours)", 1, 168, 1], ["defaultDailyCapacityPoints", "Default daily capacity points", 0.5, 20, 0.5], ["maxWorkloadUtilizationPercent", "Maximum workload utilisation (%)", 50, 200, 5] ] as const).map(([key, label, min, max, step]) => <label key={key} className="text-[11px] font-medium text-slate-600">{label}<input type="number" min={min} max={max} step={step} className={`${inputClass} mt-1`} value={policyDraft[key]} onChange={(e) => updatePolicy(key, Number(e.target.value) as WorkforcePolicy[typeof key])} /></label>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-700">
          <label className="flex items-center gap-2"><input type="checkbox" checked={policyDraft.requireSkillMatchForAssignments} onChange={(e) => updatePolicy("requireSkillMatchForAssignments", e.target.checked)} />Require recorded process skills for assignments</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={policyDraft.requirePodLeadApproval} onChange={(e) => updatePolicy("requirePodLeadApproval", e.target.checked)} />Require Pod Lead and Operations Manager approval before publishing</label>
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-[10px] text-slate-600"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />Workload points are a configurable planning proxy, not measured ticket volume or contractual labour hours. Rest-period checks use the configured DAY/EVENING start times and standard shift duration; adjust them to match the organisation’s real shift pattern.</div>
      </section>
    </div>
  );
}
