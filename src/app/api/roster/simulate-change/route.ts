import { NextRequest, NextResponse } from "next/server";
import { evaluateAvailabilityChangeImpact } from "@/engine/impact";
import { validateRoster } from "@/engine/validator";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateRosterApproval, recordRosterVersion } from "@/lib/governance";
import type { AvailabilityEvent } from "@/types/roster";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      month: string;
      event: AvailabilityEvent;
      apply?: boolean;
    };

    const state = await getState();
    const roster = state.rosters[body.month];
    if (!roster) {
      return NextResponse.json(
        { error: `No roster found for ${body.month}` },
        { status: 404 }
      );
    }

    const event: AvailabilityEvent = {
      ...body.event,
      id: body.event.id || `avail-${Date.now()}`,
    };

    const report = evaluateAvailabilityChangeImpact(state, roster, event);

    if (!body.apply) {
      return NextResponse.json({ report, applied: false });
    }

    const nextAvailability = [
      ...state.availabilityEvents.filter((ev) => ev.id !== event.id),
      event,
    ];
    const nextStatePreValidate = {
      ...state,
      availabilityEvents: nextAvailability,
    };

    const { conflicts, summary } = validateRoster(
      nextStatePreValidate,
      body.month,
      report.updatedEntries
    );

    const updatedRoster = {
      ...roster,
      status: "DRAFT" as const,
      entries: report.updatedEntries,
      conflicts,
      summary,
    };

    const stateAfterApprovalReset = invalidateRosterApproval(nextStatePreValidate, body.month, "An availability change was committed; prior approval was invalidated.");
    let auditedState = recordRosterVersion(stateAfterApprovalReset, updatedRoster, "Operations Manager", "AVAILABILITY-CHANGE-COMMITTED", `${event.employeeId} changed to ${event.type} from ${event.startDate} to ${event.endDate}.`);
    const nextState = {
      ...auditedState,
      rosters: {
        ...state.rosters,
        [body.month]: updatedRoster,
      },
    };
    await saveState(nextState);

    return NextResponse.json({
      report,
      applied: true,
      state: nextState,
      roster: updatedRoster,
    });
  } catch (error) {
    console.error("POST /api/roster/simulate-change failed:", error);
    return NextResponse.json(
      { error: "Failed to evaluate availability change" },
      { status: 500 }
    );
  }
}
