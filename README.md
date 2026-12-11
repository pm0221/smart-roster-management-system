# Smart Roster Management System

A constraint-aware monthly roster planning, conflict detection, and multi-brand coverage management web application built for D2C CX operations teams.

## Key Features

- **32-Employee Realistic Operations Dataset:** Organized across **4 operational pods** (each led by a Pod Lead) and **20 D2C brands** matching the **80% single-resource / 20% multi-employee** staffing model, plus multi-brand specialists, backups, public holidays, planned leaves, and approved comp-offs.
- **Separation of Client Demand vs. Employee Supply:** Brand-process operating rules (`365_DAYS`, `EXCEPT_HOLIDAYS`, `EXCEPT_SUNDAYS_AND_HOLIDAYS`, `WEEKDAYS_ONLY`, custom weekday vs. Sunday minimum staffing, and shift types) are modeled independently from employee schedules and preferences.
- **Deterministic Constraint-Prioritized Roster Generator:**
  - Enforces hard absences (`PLANNED_LEAVE`, `APPROVED_COMP_OFF`, `UNAVAILABLE`) first.
  - Staggers weekly offs for shared/multi-employee brands so daily `minStaffRequired` is preserved.
  - Prioritizes mandatory client coverage over soft employee weekly-off preferences.
  - Utilizes designated `BACKUP` assignments and optional pod-level auto-backups.
- **Explicit Conflict Detection & 1-Click Resolution:**
  - Distinguishes **Hard Constraint Violations (`CRITICAL`)** (`COVERAGE_GAP`, `NO_AVAILABLE_ASSIGNEE`, `LEAVE_CONFLICT`, `WEEKLY_OFF_CONFLICT`, `INCOMPATIBLE_SHIFT`, `SKILL_MISMATCH`, `REST_PERIOD_VIOLATION`, `WEEKLY_WORKING_DAYS_EXCEEDED`) from **Soft Warnings (`WARNING`)** (`PREFERENCE_VIOLATION`, `CONSECUTIVE_DAYS_OVERLOAD`, `MULTI_BRAND_OVERLOAD`, `WORKLOAD_OVERLOAD`).
  - Ranks available podmates with matching process skills and shift compatibility as **1-click backup resolutions**.
- **5 Stakeholder Views + Live Manual Editing:**
  - **Company-Wide**, **Pod-Wise**, **Brand-Wise**, **Process-Wise**, and **Employee-Wise** views, plus inline cell editing with immediate re-validation and CSV export.
- **Post-Generation Change Handler:**
  - Preview and commit sudden employee leaves or unavailability mid-month, comparing single-resource coverage gaps vs. multi-employee redundancy without rebuilding the whole roster.
- **No-Code Admin Configuration:** Add, edit, or delete employees, brands, operating rules, assignments, holidays, and leaves directly from the UI.

## Added Planning & Governance Capabilities

The **Planning & Governance** workspace adds the eight requested functional enhancements:

1. **Multi-Objective Roster Optimisation:** Generate Balanced, Preference-Led and Fairness-Led alternatives. Plans are scored on required coverage, preference honouring, weekly-off/Sunday fairness and weighted workload. Plans with critical conflicts rank below valid alternatives and cannot be selected until those gaps are resolved.
2. **What-If Scenario Simulator:** Test single or simultaneous unavailability, increased staffing requirements, employee capacity changes, a new brand, or an employee pod transfer. Scenarios run against a cloned state and are not saved to the live roster.
3. **Employee Workload & Capacity:** Configure daily workload points per employee and per brand-process workload weights. Compare allocated workload with capacity and revalidate rosters after changes.
4. **Fairness & Burnout Monitoring:** Compare scheduled days, weekly offs, Sunday work and workload distribution. The panel presents a planning fairness score and highlights overloaded days; it is a scheduling indicator, not a medical or HR diagnosis.
5. **Skill-Based Allocation:** Record employee process skills and BASIC / INTERMEDIATE / ADVANCED proficiency. Brand-process rules specify required proficiency. Validation flags unqualified assignments and backup recommendations filter for qualified employees when skill matching is enabled.
6. **Multi-Level Approval:** Submit a conflict-free roster for Pod Lead approval, then Operations Manager approval. Changes to rosters, policies or staffing data reset outstanding approvals and return affected published rosters to Draft so they must be reviewed and published again.
7. **Version History & Audit Trail:** Preserve snapshots before/after generation, optimisation, manual edits, conflict resolution, publication and configuration changes. Restoring a version creates a new Draft and revalidates it under current rules.
8. **Configurable Workforce Policies:** Configure maximum consecutive/weekly workdays, brand load, standard shift duration/start times, minimum rest, overtime threshold, capacity defaults, utilisation limit, skill matching and pod-lead approval.

**Important operating notes:** Workload points are configurable planning proxies and are not live ticket-volume measurements or contractual labour hours. Shift-rest checks use configured DAY/EVENING start times and one standard duration; model the real shifts before relying on the result operationally. Approval actions currently use demo identities because this source project does not include authentication; production deployment must add real sign-in and server-side role-based authorisation before the approval workflow is treated as secure.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 + Lucide Icons
- **Scheduling & Validation Engine:** Deterministic TypeScript modules (`src/engine/`)
- **Persistence:** Dual-mode repository (`src/lib/db/repository.ts`)
  - **Local development:** Zero-config file persistence at `.data/roster-db.json`
  - **Production (Vercel / Railway / Render):** PostgreSQL (`pg`) when `DATABASE_URL` is configured
- **Testing:** Vitest (`src/engine/scheduler.test.ts`)

---

## Setup & Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests (scheduling engine, calendars, conflict detection, change impact)
npm test

# 3. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. No database setup is required locally—the app automatically seeds the 32-employee dataset on first load.

### Production Deployment (Vercel + Neon/Supabase Postgres)

1. Copy `.env.example` to `.env` (or configure Environment Variables in Vercel).
2. Set `DATABASE_URL` to a PostgreSQL connection string (e.g., free Neon or Supabase Postgres). The app automatically initializes the `roster_store` table and seeds sample data on first request.
3. Deploy with `vercel --prod` or connect the GitHub repository to Vercel.

---

## Assumptions Documented

1. **Weekly Off Cadence:** Standard employees have `maxWeeklyWorkingDays = 6` (requiring 1 rest day per 7-day rolling bucket in the month).
2. **Shift Compatibility:** Processes operate on `DAY`, `EVENING`, or `FLEX` shifts. An employee can cover multiple brands/processes on the same day if their shifts are compatible (e.g., `DAY` + `DAY` or `FLEX`), but cannot cover conflicting `DAY` and `EVENING` shifts simultaneously.
3. **Multi-Brand Load Cap:** An employee covering more than 3 distinct brands in a single day triggers a `MULTI_BRAND_OVERLOAD` soft warning.
4. **Hard vs. Soft Priority:** Approved leaves, comp-offs, and required client staffing counts are hard constraints; an employee's `preferredWeeklyOff` is a soft preference overridden whenever mandatory coverage requires them.

---

## Tell Us How You Think (Assessment Questions)

### 1. How did you model employees, brands, processes, pods, and their relationships?
I separated **client demand** from **workforce supply**:
- **Organization:** `Pod` groups `Employee` records and references a `podLeadId`. Each `Employee` carries `skills` (process IDs), `preferredWeeklyOff`, `maxWeeklyWorkingDays`, and `shiftPreference`.
- **Client Demand:** `Brand` defines the account (`SINGLE_RESOURCE` vs. `MULTI_EMPLOYEE`) and pod ownership, while `BrandProcessConfig` attaches each `Process` (`CS`, `ACC`, `RET`, `NDR`, `MKT`) to its own `calendarType`, `minStaffRequired`, `sundayMinStaff`, and `shiftType`. This allows two processes under the same brand to follow completely different calendars.
- **Supply Mapping:** `Assignment` links `Employee ↔ Brand ↔ Process` with an `allocationType` (`DEDICATED`, `PRIMARY`, `SHARED`, or `BACKUP`).

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?
`generateMonthlyRoster()` builds an explicit UTC calendar for `YYYY-MM` (tagging Sundays and `PublicHoliday` dates), locks hard absences (`PLANNED_LEAVE`, `APPROVED_COMP_OFF`, `UNAVAILABLE`), maps active brand-process demand onto assigned staff, and then allocates weekly offs per 7-day bucket by scoring candidate off days on `(coverage deficit created, preferred off match, Sunday fairness)`. Finally, designated `BACKUP` assignments fill uncovered slots.

Every generated or manually edited roster passes through `validateRoster()`, which verifies every `(brand, process, date)` against `getRequiredStaffForDay()`, checks for leave collisions, shift overlaps, consecutive-day limits, qualified process skills, weighted daily capacity, configured inter-shift rest and weekly shift-hour thresholds, and preference overrides. It emits structured `RosterConflict` objects rather than silently producing an invalid roster. Weekly-hour buckets use Monday–Sunday calendar weeks (with partial weeks at month boundaries).

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?
- **Single-resource brands (~80%):** One employee owns all processes for that brand (`DEDICATED`). On Mon–Sat brands, their weekly off aligns automatically with Sunday. On 365-day brands, the scheduler checks for an assigned `BACKUP` employee; if none is available, it avoids silently overworking the employee 31 days straight and instead flags a `CRITICAL` gap on their off day with ranked podmate backup candidates.
- **Multi-employee brands (~20%):** Employees are modeled either as process owners (`PRIMARY` on separate processes) or `SHARED` on the same process. When multiple employees share a process, the weekly-off scoring heuristic automatically staggers their off days so `actual >= minStaffRequired` holds continuously.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?
`validateRoster()` and `evaluateAvailabilityChangeImpact()` immediately flag a `CRITICAL` `COVERAGE_GAP` (or `NO_AVAILABLE_ASSIGNEE`) for each affected process of that brand on those exact dates. Simultaneously, `findBackupCandidates()` scores every active colleague by **same pod (+40)**, **matching process skill (+35)**, **free/holiday status or light brand load (+12 to +25)**, and **shift compatibility**, surfacing 1-click **"Assign Backup"** resolutions in the UI.

### 5. How does your system handle conflicting requirements or insufficient staffing?
Constraints are strictly tiered:
- **Hard constraints (`CRITICAL`):** Mandatory client coverage, approved leaves/comp-offs, and shift compatibility. If a hard constraint cannot be met (e.g., all assigned staff on a required day are on leave, or `minStaffRequired = 2` with only 1 available), the system flags the exact shortfall (`1/2`, `0/1`) and blocks normal publishing unless explicitly overridden.
- **Soft constraints (`WARNING`):** Employee `preferredWeeklyOff`, >6 consecutive working days, or >3 brands/day. When a brand requires Mon–Sat coverage and an employee prefers Tuesday off, client coverage wins and a `PREFERENCE_VIOLATION` warning explains why.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?
- **Automated:** Monthly calendar expansion, baseline shift generation, Monday–Sunday weekly-off optimization, continuous conflict/gap detection, post-generation leave impact analysis, and backup candidate ranking.
- **Human-controlled:** Approving/committing ad-hoc leave overrides, choosing *which* ranked podmate acts as backup during a critical gap, manual cell overrides, and final roster publishing. Operational edge cases (like cross-pod borrowing or client SLA exceptions) benefit from human accountability supported by instant automated validation.

### 7. If the company doubled its team and brand count, what would you change about your solution?
1. **Database Normalization & Indexing:** Move from storing full state snapshots to normalized PostgreSQL tables (`roster_entries` indexed by `(month, employee_id, date)`) with partial updates instead of full-state writes.
2. **Incremental Validation:** Re-validate only the modified `(pod, brand, date)` slice rather than scanning all employees and dates on every edit.
3. **UI Virtualization & Filtering:** Virtualize rows in the Company-Wide matrix and default managers to their Pod/Brand views.
4. **Solver Scaling:** If complex multi-skill shift swapping across 100+ employees grows beyond greedy heuristics, swap the allocation pass in `src/engine/scheduler.ts` with an ILP/CP-SAT microservice while keeping `validateRoster()` as the deterministic verification gate.

### 8. If you had one additional week to work on this, what would you improve first?
1. **Auto-Swap Suggestions for Multi-Employee Brands:** Automatically propose multi-step weekly-off swaps between teammates (e.g., "Move Priya's off from Thu to Tue so she covers Vikram's leave") instead of only single-day backup pulls.
2. **Role-Based Access & Pod Lead Approval Workflow:** Let Pod Leads draft and submit pod rosters for Operations Manager sign-off with Slack/email change notifications.
3. **Shift-Hour Capacity Accounting:** Track exact hours/ticket-volume weights per brand so multi-brand employees have quantified daily workload budgets rather than just brand count caps.
