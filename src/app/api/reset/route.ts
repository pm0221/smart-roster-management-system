import { NextResponse } from "next/server";
import { getPersistenceMode, resetState } from "@/lib/db/repository";

export async function POST() {
  try {
    const state = await resetState();
    return NextResponse.json({
      state,
      persistenceMode: getPersistenceMode(),
      message: "Reset to 32-employee sample dataset completed.",
    });
  } catch (error) {
    console.error("POST /api/reset failed:", error);
    return NextResponse.json(
      { error: "Failed to reset state" },
      { status: 500 }
    );
  }
}
