import { NextResponse } from "next/server";
import { getPersistenceMode, getState } from "@/lib/db/repository";
import { DEFAULT_MONTH } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getState();
    return NextResponse.json({
      state,
      persistenceMode: getPersistenceMode(),
      defaultMonth: DEFAULT_MONTH,
    });
  } catch (error) {
    console.error("GET /api/state failed:", error);
    return NextResponse.json(
      { error: "Failed to load application state" },
      { status: 500 }
    );
  }
}
