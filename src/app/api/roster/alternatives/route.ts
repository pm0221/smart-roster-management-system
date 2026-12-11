import { NextRequest, NextResponse } from "next/server";
import { generateRosterAlternatives } from "@/engine/planning";
import { getState } from "@/lib/db/repository";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { month?: string; autoAssignBackups?: boolean };
    const month = body.month?.trim();
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json({ error: "Valid month (YYYY-MM) is required" }, { status: 400 });
    }
    const state = await getState();
    const alternatives = generateRosterAlternatives(state, month, body.autoAssignBackups !== false);
    return NextResponse.json({ alternatives: alternatives.map(({ roster, ...plan }) => ({ ...plan, roster })) });
  } catch (error) {
    console.error("POST /api/roster/alternatives failed:", error);
    return NextResponse.json({ error: "Failed to generate roster alternatives" }, { status: 500 });
  }
}
