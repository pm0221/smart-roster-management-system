import { NextRequest, NextResponse } from "next/server";
import { validateRoster } from "@/engine/validator";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateAllRosterApprovals, recordAudit, recordRosterVersion } from "@/lib/governance";
import type {
  AppDatabaseState,
  Assignment,
  AvailabilityEvent,
  Brand,
  BrandProcessConfig,
  Employee,
  Pod,
  Process,
  PublicHoliday,
} from "@/types/roster";

type EntityKind =
  | "pod"
  | "employee"
  | "process"
  | "brand"
  | "brandProcessConfig"
  | "assignment"
  | "publicHoliday"
  | "availabilityEvent";

function revalidateAllRosters(state: AppDatabaseState): AppDatabaseState {
  const nextRosters = { ...state.rosters };
  for (const [month, roster] of Object.entries(nextRosters)) {
    const { conflicts, summary } = validateRoster(state, month, roster.entries);
    nextRosters[month] = {
      ...roster,
      status: "DRAFT",
      conflicts,
      summary,
    };
  }
  return { ...state, rosters: nextRosters };
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const exists = list.some((x) => x.id === item.id);
  return exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      kind: EntityKind;
      data: Record<string, unknown>;
    };

    const state = await getState();
    let nextState: AppDatabaseState = { ...state };
    const id =
      typeof body.data.id === "string" && body.data.id.trim()
        ? body.data.id.trim()
        : `${body.kind}-${Date.now()}`;

    switch (body.kind) {
      case "pod":
        nextState.pods = upsertById(state.pods, {
          ...(body.data as unknown as Pod),
          id,
        });
        break;
      case "employee":
        nextState.employees = upsertById(state.employees, {
          ...(body.data as unknown as Employee),
          id,
        });
        break;
      case "process":
        nextState.processes = upsertById(state.processes, {
          ...(body.data as unknown as Process),
          id,
        });
        break;
      case "brand":
        nextState.brands = upsertById(state.brands, {
          ...(body.data as unknown as Brand),
          id,
        });
        break;
      case "brandProcessConfig":
        nextState.brandProcessConfigs = upsertById(state.brandProcessConfigs, {
          ...(body.data as unknown as BrandProcessConfig),
          id,
        });
        break;
      case "assignment":
        nextState.assignments = upsertById(state.assignments, {
          ...(body.data as unknown as Assignment),
          id,
        });
        break;
      case "publicHoliday":
        nextState.publicHolidays = upsertById(state.publicHolidays, {
          ...(body.data as unknown as PublicHoliday),
          id,
        });
        break;
      case "availabilityEvent":
        nextState.availabilityEvents = upsertById(state.availabilityEvents, {
          ...(body.data as unknown as AvailabilityEvent),
          id,
        });
        break;
      default:
        return NextResponse.json(
          { error: `Unknown entity kind: ${String(body.kind)}` },
          { status: 400 }
        );
    }

    nextState = revalidateAllRosters(nextState);
    for (const [month, roster] of Object.entries(nextState.rosters)) {
      nextState = recordRosterVersion(nextState, roster, "Operations Manager", "CONFIGURATION-UPDATED", `Configuration changed (${body.kind}); roster ${month} revalidated.`);
    }
    nextState = invalidateAllRosterApprovals(nextState, "Organization configuration changed; outstanding roster approvals were reset.");
    nextState = recordAudit(nextState, "ENTITY-UPDATED", `${body.kind} record saved (${id}).`);
    await saveState(nextState);
    return NextResponse.json({ state: nextState, id });
  } catch (error) {
    console.error("POST /api/entities failed:", error);
    return NextResponse.json(
      { error: "Failed to save entity" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json()) as { kind: EntityKind; id: string };
    const state = await getState();
    let nextState: AppDatabaseState = { ...state };

    switch (body.kind) {
      case "pod":
        nextState.pods = state.pods.filter((p) => p.id !== body.id);
        break;
      case "employee":
        nextState.employees = state.employees.filter((e) => e.id !== body.id);
        nextState.assignments = state.assignments.filter(
          (a) => a.employeeId !== body.id
        );
        nextState.availabilityEvents = state.availabilityEvents.filter(
          (ev) => ev.employeeId !== body.id
        );
        break;
      case "process":
        nextState.processes = state.processes.filter((p) => p.id !== body.id);
        nextState.brandProcessConfigs = state.brandProcessConfigs.filter(
          (c) => c.processId !== body.id
        );
        nextState.assignments = state.assignments.filter(
          (a) => a.processId !== body.id
        );
        break;
      case "brand":
        nextState.brands = state.brands.filter((b) => b.id !== body.id);
        nextState.brandProcessConfigs = state.brandProcessConfigs.filter(
          (c) => c.brandId !== body.id
        );
        nextState.assignments = state.assignments.filter(
          (a) => a.brandId !== body.id
        );
        break;
      case "brandProcessConfig":
        nextState.brandProcessConfigs = state.brandProcessConfigs.filter(
          (c) => c.id !== body.id
        );
        break;
      case "assignment":
        nextState.assignments = state.assignments.filter(
          (a) => a.id !== body.id
        );
        break;
      case "publicHoliday":
        nextState.publicHolidays = state.publicHolidays.filter(
          (h) => h.id !== body.id
        );
        break;
      case "availabilityEvent":
        nextState.availabilityEvents = state.availabilityEvents.filter(
          (ev) => ev.id !== body.id
        );
        break;
      default:
        return NextResponse.json(
          { error: `Unknown entity kind: ${String(body.kind)}` },
          { status: 400 }
        );
    }

    nextState = revalidateAllRosters(nextState);
    for (const [month, roster] of Object.entries(nextState.rosters)) {
      nextState = recordRosterVersion(nextState, roster, "Operations Manager", "CONFIGURATION-UPDATED", `Configuration changed (${body.kind} deleted); roster ${month} revalidated.`);
    }
    nextState = invalidateAllRosterApprovals(nextState, "Organization configuration changed; outstanding roster approvals were reset.");
    nextState = recordAudit(nextState, "ENTITY-DELETED", `${body.kind} record deleted (${body.id}).`);
    await saveState(nextState);
    return NextResponse.json({ state: nextState });
  } catch (error) {
    console.error("DELETE /api/entities failed:", error);
    return NextResponse.json(
      { error: "Failed to delete entity" },
      { status: 500 }
    );
  }
}
