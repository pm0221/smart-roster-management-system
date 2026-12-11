import { NextRequest, NextResponse } from "next/server";
import { validateRoster } from "@/engine/validator";
import { getState, saveState } from "@/lib/db/repository";
import type { CoveredAllocation, RosterEntryStatus } from "@/types/roster";
import { invalidateRosterApproval, recordRosterVersion } from "@/lib/governance";

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      month: string;
      employeeId: string;
      date: string;
      status: RosterEntryStatus;
      coveredAllocations?: CoveredAllocation[];
      notes?: string;
    };

    const state = await getState();
    const roster = state.rosters[body.month];
    if (!roster) {
      return NextResponse.json(
        { error: `No roster found for ${body.month}` },
        { status: 404 }
      );
    }

    let found = false;
    const nextEntries = roster.entries.map((entry) => {
      if (entry.employeeId === body.employeeId && entry.date === body.date) {
        found = true;
        return {
          ...entry,
          status: body.status,
          coveredAllocations:
            body.status === "WORKING" ? body.coveredAllocations ?? [] : [],
          isManualOverride: true,
          notes: body.notes ?? entry.notes,
        };
      }
      return entry;
    });

    if (!found) {
      nextEntries.push({
        id: `re-${body.employeeId}-${body.date}`,
        employeeId: body.employeeId,
        date: body.date,
        status: body.status,
        coveredAllocations:
          body.status === "WORKING" ? body.coveredAllocations ?? [] : [],
        isManualOverride: true,
        notes: body.notes,
      });
    }

    const { conflicts, summary } = validateRoster(
      state,
      body.month,
      nextEntries
    );

    const updatedRoster = {
      ...roster,
      status: "DRAFT" as const,
      entries: nextEntries,
      conflicts,
      summary,
    };

    const stateAfterApprovalReset = invalidateRosterApproval(state, body.month, "A manual roster edit was made; prior approval was invalidated.");
    let auditedState = recordRosterVersion(stateAfterApprovalReset, updatedRoster, "Operations Manager", "ROSTER-ENTRY-EDITED", `Manually edited ${body.employeeId} on ${body.date}.`);
    const nextState = {
      ...auditedState,
      rosters: {
        ...state.rosters,
        [body.month]: updatedRoster,
      },
    };
    await saveState(nextState);

    return NextResponse.json({ state: nextState, roster: updatedRoster });
  } catch (error) {
    console.error("PATCH /api/roster/entry failed:", error);
    return NextResponse.json(
      { error: "Failed to update roster entry" },
      { status: 500 }
    );
  }
}
