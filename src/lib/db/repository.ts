import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { createSeedState } from "@/lib/seed";
import type { AppDatabaseState } from "@/types/roster";
import { normalizeAppState, recordAudit, recordRosterVersion } from "@/lib/governance";
import { validateRoster } from "@/engine/validator";

const DATA_DIR = path.join(process.cwd(), ".data");
const LOCAL_DB_PATH = path.join(DATA_DIR, "roster-db.json");

let pgPool: Pool | null = null;
let memoryFallback: AppDatabaseState | null = null;

function getPgPool(): Pool | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: url,
      ssl:
        url.includes("localhost") || url.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });
  }
  return pgPool;
}

async function ensurePgTable(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS roster_store (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}


async function normalizeAndMigrate(rawState: AppDatabaseState): Promise<AppDatabaseState> {
  const normalized = normalizeAppState(rawState);
  const needsMigration =
    !rawState.workforcePolicy ||
    !rawState.rosterVersions ||
    !rawState.auditLogs ||
    !rawState.rosterApprovals ||
    rawState.employees.some((employee) => employee.dailyCapacityPoints === undefined || employee.skillLevels === undefined) ||
    rawState.brandProcessConfigs.some((config) => config.workloadWeight === undefined || config.requiredSkillLevel === undefined);
  if (!needsMigration) return normalized;
  const rosters = { ...normalized.rosters };
  for (const [month, roster] of Object.entries(rosters)) {
    const validation = validateRoster(normalized, month, roster.entries);
    rosters[month] = { ...roster, conflicts: validation.conflicts, summary: validation.summary };
  }
  let migrated: AppDatabaseState = { ...normalized, rosters };
  // Preserve the pre-upgrade roster as a baseline instead of starting version history empty.
  if ((rawState.rosterVersions ?? []).length === 0) {
    for (const [month, roster] of Object.entries(rosters)) {
      migrated = recordRosterVersion(migrated, roster, "System", "INITIAL-MIGRATION", `Baseline roster preserved during feature upgrade for ${month}.`);
    }
  }
  migrated = recordAudit(migrated, "SCHEMA-MIGRATED", "Workload, skill, governance and policy fields were added; existing rosters were revalidated.", "System");
  await saveState(migrated);
  return migrated;
}

export function getPersistenceMode(): "postgres" | "local-file" | "memory" {
  if (process.env.DATABASE_URL?.trim()) return "postgres";
  return memoryFallback ? "memory" : "local-file";
}

export async function getState(): Promise<AppDatabaseState> {
  const pool = getPgPool();
  if (pool) {
    await ensurePgTable(pool);
    const res = await pool.query<{ payload: AppDatabaseState }>(
      "SELECT payload FROM roster_store WHERE id = 'default' LIMIT 1"
    );
    if (res.rows.length > 0) {
      return normalizeAndMigrate(res.rows[0].payload);
    }
    const seeded = normalizeAppState(createSeedState());
    await saveState(seeded);
    return seeded;
  }

  // Local file persistence (zero-config local dev)
  try {
    const raw = await readFile(LOCAL_DB_PATH, "utf-8");
    return normalizeAndMigrate(JSON.parse(raw) as AppDatabaseState);
  } catch {
    if (memoryFallback) return memoryFallback;
    const seeded = normalizeAppState(createSeedState());
    await saveState(seeded);
    return seeded;
  }
}

export async function saveState(
  state: AppDatabaseState
): Promise<AppDatabaseState> {
  const pool = getPgPool();
  if (pool) {
    await ensurePgTable(pool);
    await pool.query(
      `
      INSERT INTO roster_store (id, payload, updated_at)
      VALUES ('default', $1::jsonb, NOW())
      ON CONFLICT (id)
      DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW();
      `,
      [JSON.stringify(state)]
    );
    return state;
  }

  try {
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(LOCAL_DB_PATH, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Graceful fallback if deployed to a read-only filesystem without DATABASE_URL
    memoryFallback = state;
  }
  return state;
}

export async function resetState(): Promise<AppDatabaseState> {
  const fresh = normalizeAppState(createSeedState());
  memoryFallback = null;
  return saveState(fresh);
}
