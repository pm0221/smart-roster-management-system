"use client";

import React, { useState } from "react";
import { X, ShieldAlert, CheckCircle2 } from "lucide-react";
import type {
  AppDatabaseState,
  CoveredAllocation,
  RosterEntry,
  RosterEntryStatus,
} from "@/types/roster";

interface EntryEditModalProps {
  state: AppDatabaseState;
  entry: RosterEntry;
  onClose: () => void;
  onSave: (payload: {
    employeeId: string;
    date: string;
    status: RosterEntryStatus;
    coveredAllocations: CoveredAllocation[];
    notes?: string;
  }) => Promise<void>;
}

const STATUS_OPTIONS: { value: RosterEntryStatus; label: string }[] = [
  { value: "WORKING", label: "Working" },
  { value: "WEEKLY_OFF", label: "Weekly Off" },
  { value: "PUBLIC_HOLIDAY", label: "Public Holiday" },
  { value: "PLANNED_LEAVE", label: "Planned Leave" },
  { value: "APPROVED_COMP_OFF", label: "Approved Comp-Off" },
  { value: "UNAVAILABLE", label: "Unavailable" },
];

export function EntryEditModal({
  state,
  entry,
  onClose,
  onSave,
}: EntryEditModalProps) {
  const employee = state.employees.find((e) => e.id === entry.employeeId);
  const [status, setStatus] = useState<RosterEntryStatus>(entry.status);
  const [allocations, setAllocations] = useState<CoveredAllocation[]>(
    entry.coveredAllocations
  );
  const [notes, setNotes] = useState<string>(entry.notes ?? "");
  const [saving, setSaving] = useState(false);

  // Employee's regular assignments + any extra brand-process configs in their pod
  const primaryAssignments = state.assignments.filter(
    (a) => a.active && a.employeeId === entry.employeeId
  );

  const toggleAllocation = (
    brandId: string,
    processId: string,
    shiftType: CoveredAllocation["shiftType"],
    isBackupOverride: boolean
  ) => {
    setAllocations((prev) => {
      const exists = prev.some(
        (c) => c.brandId === brandId && c.processId === processId
      );
      if (exists) {
        return prev.filter(
          (c) => !(c.brandId === brandId && c.processId === processId)
        );
      }
      return [...prev, { brandId, processId, shiftType, isBackupOverride }];
    });
  };

  const allPodBrandProcesses = state.brandProcessConfigs.filter((cfg) => {
    if (!cfg.active) return false;
    const brand = state.brands.find((b) => b.id === cfg.brandId);
    return brand?.podId === employee?.podId;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        employeeId: entry.employeeId,
        date: entry.date,
        status,
        coveredAllocations: status === "WORKING" ? allocations : [],
        notes: notes.trim() || undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Edit Schedule · {employee?.name}
            </h3>
            <p className="text-xs text-slate-500">
              Date: <span className="font-medium text-slate-700">{entry.date}</span>{" "}
              · Changes immediately re-validate roster coverage
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Day Status
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                    status === opt.value
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {status === "WORKING" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Brand &amp; Process Coverage on {entry.date}
              </label>
              <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                {allPodBrandProcesses.map((cfg) => {
                  const brand = state.brands.find((b) => b.id === cfg.brandId);
                  const proc = state.processes.find(
                    (p) => p.id === cfg.processId
                  );
                  const isAssigned = primaryAssignments.some(
                    (a) =>
                      a.brandId === cfg.brandId && a.processId === cfg.processId
                  );
                  const isChecked = allocations.some(
                    (c) =>
                      c.brandId === cfg.brandId && c.processId === cfg.processId
                  );

                  return (
                    <label
                      key={cfg.id}
                      className={`flex cursor-pointer items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${
                        isChecked
                          ? "bg-indigo-50 text-indigo-900"
                          : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            toggleAllocation(
                              cfg.brandId,
                              cfg.processId,
                              cfg.shiftType,
                              !isAssigned
                            )
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                        />
                        <span className="font-medium">{brand?.name}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          {proc?.code}
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {isAssigned ? "Assigned" : "Pod Backup"} · {cfg.shiftType}
                      </span>
                    </label>
                  );
                })}
              </div>
              {allocations.length === 0 && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-amber-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Select at least one brand-process for this working day.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Override Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Covering Kaya CS comp-off"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {saving ? "Validating & Saving..." : "Save & Re-validate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
