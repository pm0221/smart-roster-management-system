# Smart Roster Management System

A web-based workforce planning system for D2C Customer Experience (CX) operations. It helps operations teams generate monthly rosters, maintain brand and process coverage, detect scheduling conflicts, and manage workforce capacity.

**Live Demo:** [Smart Roster Management System](https://smart-roster-management-system-rust.vercel.app/)  
**GitHub Repository:** [pm0221/smart-roster-management-system](https://github.com/pm0221/smart-roster-management-system)

> The production application requires a valid PostgreSQL `DATABASE_URL`. Verify the live dashboard and `/api/state` endpoint after deployment.

---

## 1. Problem Statement

Operations teams manage multiple brands, processes, employees, pods, shifts, leaves, and weekly-off requirements. Each brand or process may follow a different operating calendar and minimum staffing level.

A basic timetable cannot reliably ensure that every required brand-process shift is covered while respecting employee availability, skills, workload, and rest requirements.

**Our goal:** Build a system that generates constraint-aware monthly rosters, explains coverage gaps and policy conflicts, and gives managers safe ways to review and resolve changes.

## 2. Solution at a Glance

The sample organisation contains **32 employees, 4 operational pods, 20 D2C brands**, and an 80% single-resource / 20% multi-employee brand mix.

The system separates:
- **Demand:** Brand-process operating calendars, shifts, and minimum staffing.
- **Supply:** Employee assignments, availability, skills, capacity, and preferences.

It then combines these inputs in a deterministic scheduling engine and validates the resulting roster.

## 3. Workflow

```mermaid
flowchart TD
    A[Configure employees, pods, brands and processes] --> B[Set operating calendars and staffing demand]
    B --> C[Add assignments, skills, leaves and preferences]
    C --> D[Generate monthly roster]
    D --> E[Validate coverage and workforce policies]
    E --> F{Critical conflicts?}
    F -- Yes --> G[Show gaps and eligible backup options]
    G --> H[Manager reviews and resolves]
    H --> E
    F -- No --> I[Compare plans and review workload and fairness]
    I --> J[Pod Lead approval]
    J --> K[Operations Manager approval]
    K --> L[Publish, save version and audit changes]
```

## 4. Main Features

- **Monthly roster generation:** Handles 365-day, holiday-aware, Sunday-off, and weekday-only operating rules.
- **Five roster views:** Company-Wide, Pod-Wise, Brand-Wise, Process-Wise, and Employee-Wise.
- **Conflict detection:** Separates critical coverage/constraint issues from soft preference warnings.
- **Leave impact and backup suggestions:** Shows the effect of employee unavailability and ranks potential backups.
- **Manual editing and administration:** Supports roster edits and configuration of employees, brands, assignments, holidays, and leaves.
- **Planning and governance:** Adds the eight enhancements below.

| Enhancement | Capability |
|---|---|
| Roster optimisation | Generates and scores alternative roster plans. |
| What-if simulation | Tests changes on a separate scenario without committing them to the live roster. |
| Workload and capacity | Compares weighted assigned work with employee capacity. |
| Fairness monitoring | Reviews working days, weekly offs, Sunday distribution, and workload balance. |
| Skill-based allocation | Uses process skills and proficiency when validating assignments and backups. |
| Approval workflow | Supports Pod Lead and Operations Manager review stages. |
| Version and audit history | Records roster snapshots and important changes. |
| Workforce policies | Configures workday limits, rest periods, overtime, capacity, and related rules. |

## 5. Application Screenshots

Upload actual screenshots from the running application to `docs/screenshots/` using these exact filenames.

### Dashboard and portfolio overview
![Dashboard overview](docs/screenshots/dashboard.png)

### Monthly roster calendar
![Monthly roster calendar](docs/screenshots/roster-calendar.png)

### Conflicts, leave impact, and backup recommendations
![Conflicts and changes](docs/screenshots/conflicts-and-changes.png)

### Planning, optimisation, workload, fairness, approvals, and policies
![Planning and governance workspace](docs/screenshots/planning-governance.png)

## 6. Technology and Project Structure

**Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, PostgreSQL (`pg`), and Vitest.

```text
smart-roster-management-system/
├── public/                 # Logo and static assets
├── src/
│   ├── app/api/            # Application API routes
│   ├── components/         # Roster and management screens
│   ├── engine/             # Calendar, scheduling and validation
│   ├── lib/                # Persistence, seed data and governance
│   └── types/              # Shared TypeScript types
├── docs/screenshots/       # README application screenshots
├── .env.example
├── package.json
└── README.md
```

**Storage:** Local development uses `.data/roster-db.json` when `DATABASE_URL` is not set. When `DATABASE_URL` is configured, the application uses PostgreSQL and initializes its `roster_store` table and sample data if the store is empty.

## 7. Run Locally

Requirements: Node.js and npm.

```bash
# Install dependencies
npm install

# Run automated tests
npm test

# Create a production build
npm run build

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For local PostgreSQL testing, copy `.env.example` to `.env.local` and set `DATABASE_URL`. Otherwise, local JSON persistence is used.

## 8. Tell Us How You Think

### 1. How did you model employees, brands, processes, pods, and their relationships?

A `Pod` groups employees and identifies a pod lead. An `Employee` stores availability, preferences, capacity, and process skills. A `Brand` represents a client account, while `BrandProcessConfig` defines each process's calendar, shift, and minimum staffing. An `Assignment` links an employee to a brand-process pair as `DEDICATED`, `PRIMARY`, `SHARED`, or `BACKUP`. This separates client demand from employee supply.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?

`generateMonthlyRoster()` builds the month calendar, applies hard absences first, allocates employees to required brand-process shifts, and assigns weekly offs while considering coverage, preferences, and fairness. Designated backups can fill eligible gaps. `validateRoster()` then checks daily minimum coverage, leave collisions, shift compatibility, skills, working-day limits, rest periods, workload, and preference warnings.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?

For single-resource brands, one dedicated employee covers the brand's processes, so the system checks backup availability when that person is unavailable or needs a weekly off. For multi-employee brands, employees can own separate processes or share a process; shared employees' weekly offs are staggered to preserve minimum staffing.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

The system identifies the affected brand-process dates and flags a critical coverage gap if no assigned employee remains. It ranks possible backups using factors such as pod membership, process skills, availability, workload, and shift compatibility. A manager reviews and applies a suitable resolution.

### 5. How does your system handle conflicting requirements or insufficient staffing?

Critical issues—such as uncovered demand, leave conflicts, incompatible shifts, skill mismatches, and policy violations—are separated from warnings such as preference or workload imbalance. The system reports the affected date and staffing shortfall instead of silently treating the roster as valid. Normal publication is blocked while critical conflicts remain, subject to the application's explicit override path.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?

The system automates calendar generation, roster allocation, validation, conflict detection, change-impact analysis, alternative scoring, and backup ranking. Managers retain control over selecting alternatives, choosing backups in exceptional cases, approving changes, handling overrides, and publishing. This keeps routine scheduling efficient while preserving human accountability for operational decisions.

### 7. If the company doubled its team and brand count, what would you change about your solution?

I would move from single-state storage toward normalized and indexed PostgreSQL tables, add incremental validation for affected roster sections, virtualize large roster grids, and add stronger monitoring and concurrency controls. If scheduling complexity outgrew the current deterministic heuristic, I would evaluate an ILP or CP-SAT solver while retaining the validator as the final correctness check.

### 8. If you had one additional week to work on this, what would you improve first?

I would first add real authentication and server-side role-based permissions for employees, Pod Leads, and Operations Managers. Next, I would improve multi-step shift-swap recommendations, use actual shift-hour or ticket-volume data for capacity planning, and add notifications and end-to-end tests for database persistence and approval flows.

---

## 9. Assumptions and Limitations

- The sample dataset uses 32 employees, 4 pods, and 20 brands.
- Workload points are configurable planning estimates, not live ticket-volume measurements or contractual labour hours.
- Shift-rest calculations depend on the configured shift start times and standard shift duration; real operational shifts should be configured before relying on them for compliance.
- The approval workflow uses demonstration identities. Real authentication and server-side role permissions must be added before production use with real employee data.
- A successful build does not by itself confirm production database connectivity. Verify `/api/state`, dashboard loading, and persistence after refreshing the deployed application.

## 10. Tests

The scheduling engine test suite covers operating calendars, weekly-off priorities, leave impact, backup resolution, conflict detection, roster consistency, alternative planning, capacity, skill eligibility, working-day limits, rest periods, and weekly workload rules.

Run:

```bash
npm test
npm run build
```
