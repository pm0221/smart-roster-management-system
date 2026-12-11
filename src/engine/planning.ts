import { generateMonthlyRoster } from "@/engine/scheduler";
import { calculateWorkforceMetrics, scoreRoster } from "@/lib/governance";
import type { AppDatabaseState, MonthlyRoster, OptimizationProfile } from "@/types/roster";

export interface RosterAlternative {
  id: OptimizationProfile;
  label: string;
  description: string;
  score: ReturnType<typeof scoreRoster>;
  roster: MonthlyRoster;
}

export function generateRosterAlternatives(
  state: AppDatabaseState,
  month: string,
  autoAssignBackups = true
): RosterAlternative[] {
  const profiles: Array<{ id: OptimizationProfile; label: string; description: string }> = [
    { id: "BALANCED", label: "Balanced plan", description: "Prioritises coverage while balancing preferences, fairness and workload." },
    { id: "PREFERENCE_FIRST", label: "Preference-led plan", description: "Honours preferred weekly offs more often where mandatory coverage remains intact." },
    { id: "FAIRNESS_FIRST", label: "Fairness-led plan", description: "Places more weight on distributing Sunday and weekly-off patterns evenly." },
  ];
  return profiles.map((profile) => {
    const roster = generateMonthlyRoster(state, month, {
      preserveManualOverrides: false,
      autoAssignBackups,
      optimizationProfile: profile.id,
    });
    return { ...profile, score: scoreRoster(state, roster), roster };
  }).sort((a, b) => {
    if (a.score.isConstraintValid !== b.score.isConstraintValid) return a.score.isConstraintValid ? -1 : 1;
    return b.score.total - a.score.total;
  });
}

export function summarizeScenario(
  state: AppDatabaseState,
  roster: MonthlyRoster
) {
  const metrics = calculateWorkforceMetrics(state, roster);
  return {
    coverageRate: roster.summary.coverageRate,
    criticalConflicts: roster.summary.criticalConflicts,
    warningConflicts: roster.summary.warningConflicts,
    overloadedEmployees: metrics.filter((metric) => metric.overloadedDays > 0).length,
    averageUtilization: metrics.length
      ? Math.round((metrics.reduce((sum, metric) => sum + metric.utilizationPercent, 0) / metrics.length) * 10) / 10
      : 0,
    totalLoadPoints: Math.round(metrics.reduce((sum, metric) => sum + metric.totalLoadPoints, 0) * 10) / 10,
  };
}
