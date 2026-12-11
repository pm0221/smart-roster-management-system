# Smart Roster Management System

> A constraint-aware workforce planning application for D2C Customer
> Experience (CX) operations. It helps operations teams create monthly
> rosters, protect brand/process coverage, identify staffing conflicts,
> and review workforce workload and fairness.

**Live deployment:**
https://smart-roster-management-system-rust.vercel.app\
**Repository:** https://github.com/pm0221/smart-roster-management-system

> **Deployment note:** The application has been deployed to Vercel.
> Confirm that the production database connection is healthy before
> treating the live URL as fully operational. The application requires a
> valid PostgreSQL `DATABASE_URL` for persistent production storage.

------------------------------------------------------------------------

## 1. Problem Statement

D2C operations teams often manage several brands, processes, employee
groups, shifts, leave requests, weekly offs, and different service
calendars at the same time. A roster that looks complete at employee
level can still leave a particular brand or process without the required
coverage.

The core problem is therefore not simply creating a monthly employee
timetable. It is:

**How can an operations team generate and maintain a monthly roster that
satisfies brand- and process-level staffing requirements, respects
employee availability and workforce policies, exposes unavoidable
conflicts, and remains understandable and editable by human managers?**

The solution must account for differences between single-resource brands
(where one person may own all processes) and multi-employee brands
(where responsibilities can be shared or distributed). It must also
respond to changes such as sudden leave or unavailability without
silently producing an invalid roster.

### Main challenges addressed

-   Different brands and processes can operate on different calendars,
    including Sundays and public holidays.
-   Minimum staffing can vary by weekday, Sunday, process, and shift.
-   Employees can cover multiple brands or processes, but have
    availability, skills, preferences, and capacity limits.
-   Single-resource assignments create a higher risk of a complete
    coverage gap when the assigned employee is unavailable.
-   A preferred weekly off should be respected where possible, but must
    not override mandatory client coverage.
-   Managers need to understand why a roster is invalid and what
    realistic alternatives are available.

------------------------------------------------------------------------

## 2. Solution Overview

The Smart Roster Management System separates **client demand** from
**employee supply** and brings them together through a deterministic
scheduling and validation engine.

The application includes a realistic sample operating model with:

-   **32 employees**
-   **4 operational pods**
-   **20 D2C brands**
-   An 80% single-resource / 20% multi-employee brand mix in the sample
    dataset
-   Brand-process calendars, minimum staffing requirements, shifts,
    public holidays, planned leaves, and approved comp-offs

The system generates a monthly roster, validates it against hard
constraints and soft preferences, and presents conflicts with
explanations and backup recommendations. Managers can edit roster
entries, simulate changes, compare roster alternatives, review workload
and fairness, configure policies, and move a roster through an approval
and publication workflow.

------------------------------------------------------------------------

## 3. How We Approached the Problem

We approached roster planning as a **constraint and coverage problem**,
rather than as a simple calendar-filling exercise.

### Design decisions

1.  **Model demand independently from supply.** Brand-process operating
    rules define when work is required and how many people are needed.
    Employee records define who is available, skilled, assigned, and
    preferred for particular schedules.
2.  **Prioritise hard constraints.** Approved leave, approved comp-off,
    unavailability, required staffing, and shift compatibility cannot be
    silently ignored.
3.  **Treat preferences as soft constraints.** Preferred weekly offs are
    honoured when coverage permits. If client coverage requires a
    different day, the system records a warning rather than hiding the
    trade-off.
4.  **Handle single-resource and shared coverage differently.** A
    single-resource brand needs a backup path for its dedicated
    employee's absence. Shared teams need staggered weekly offs so
    minimum coverage remains available.
5.  **Validate after every meaningful change.** Generation, manual
    edits, leave-impact changes, policy changes, and backup assignments
    are checked by the same validation rules.
6.  **Keep people accountable for operational decisions.** The system
    can rank alternatives and identify risks, while managers retain
    control over overrides, backup selection, approvals, and
    publication.

### High-level workflow

``` mermaid
flowchart TD
    A[Configure employees, pods, brands and processes] --> B[Define operating calendars and staffing demand]
    B --> C[Load assignments, skills, availability and preferences]
    C --> D[Generate monthly roster]
    D --> E[Validate coverage and workforce constraints]
    E --> F{Critical conflicts?}
    F -- Yes --> G[Show gaps, explanations and backup candidates]
    G --> H[Manager reviews or changes assignments]
    H --> E
    F -- No --> I[Compare plans and review workload/fairness]
    I --> J[Submit for approvals]
    J --> K[Publish roster]
    K --> L[Save version and audit history]
```

------------------------------------------------------------------------

## 4. Key Features

### Core roster management

-   **Constraint-aware monthly roster generation:** Creates a calendar
    for the selected month and allocates employees against brand-process
    requirements.
-   **Independent operating calendars:** Supports `365_DAYS`,
    `EXCEPT_HOLIDAYS`, `EXCEPT_SUNDAYS_AND_HOLIDAYS`, `WEEKDAYS_ONLY`,
    and configured weekday/Sunday staffing requirements.
-   **Five operational views:** Company-Wide, Pod-Wise, Brand-Wise,
    Process-Wise, and Employee-Wise.
-   **Conflict detection:** Distinguishes critical coverage or policy
    conflicts from warnings such as preference violations and workload
    overload.
-   **Manual editing and revalidation:** Managers can edit roster
    entries and immediately re-check the affected roster.
-   **Leave and unavailability impact:** Previews the effect of a change
    before it is committed and identifies the resulting coverage risk.
-   **Backup recommendations:** Ranks eligible colleagues using pod,
    process skill, availability/load, and shift compatibility.
-   **Administration:** Supports configuration of employees, brands,
    assignments, operating rules, holidays, and leaves.

### Eight planning and governance enhancements

  -----------------------------------------------------------------------
  \#                      Enhancement             What it does
  ----------------------- ----------------------- -----------------------
  01                      Multi-Objective Roster  Generates Balanced,
                          Optimisation            Preference-Led, and
                                                  Fairness-Led
                                                  alternatives and scores
                                                  coverage, preferences,
                                                  fairness, and workload.
                                                  Critical-conflict plans
                                                  are not selectable
                                                  until gaps are
                                                  resolved.

  02                      What-If Scenario        Tests unavailability,
                          Simulator               staffing increases,
                                                  capacity changes, new
                                                  brands, and pod
                                                  transfers against a
                                                  cloned state without
                                                  directly changing the
                                                  live roster.

  05                      Employee Workload and   Uses configurable
                          Capacity                workload points and
                                                  brand-process weights
                                                  to compare assigned
                                                  load with employee
                                                  capacity.

  07                      Fairness and Burnout    Highlights distribution
                          Monitoring              of working days, weekly
                                                  offs, Sunday work, and
                                                  workload. It is a
                                                  planning indicator, not
                                                  a medical or HR
                                                  diagnosis.

  08                      Skill-Based Resource    Records process skills
                          Allocation              and proficiency levels
                                                  (BASIC, INTERMEDIATE,
                                                  ADVANCED), validates
                                                  eligibility, and
                                                  filters backup
                                                  recommendations.

  15                      Multi-Level Approval    Supports submission for
                          Workflow                Pod Lead approval
                                                  followed by Operations
                                                  Manager approval.
                                                  Relevant changes
                                                  invalidate previous
                                                  approvals.

  16                      Version Control and     Records roster
                          Audit History           snapshots and audit
                                                  events for generation,
                                                  edits, conflict
                                                  resolution,
                                                  publication, and
                                                  configuration changes.
                                                  Restoring a version
                                                  creates a new draft
                                                  that is revalidated.

  20                      Configurable Workforce  Allows configuration of
                          Policies                working-day limits,
                                                  consecutive days, rest
                                                  periods, shift
                                                  settings, overtime
                                                  thresholds, capacity,
                                                  workload utilisation,
                                                  skill matching, and
                                                  approval requirements.
  -----------------------------------------------------------------------

### Important implementation boundaries

-   Workload points are configurable planning proxies. They are not live
    ticket-volume measurements or contractual labour hours.
-   Shift-rest checks use configured DAY/EVENING start times and one
    standard shift duration. Actual operational shift definitions should
    be configured before relying on the results for workforce
    compliance.
-   Approval actions currently use demonstration identities. This
    project does **not** include production authentication or
    server-side role-based authorisation. Add real sign-in and
    permission enforcement before using approvals with real employees.
-   Scenario simulations operate on cloned application state and are
    intended for planning; they should not be mistaken for committed
    roster changes.

------------------------------------------------------------------------

## 5. Application Screenshots

Add screenshots of the actual running application to the repository so
reviewers can quickly understand the product. Create this folder:

``` text
docs/
└── screenshots/
    ├── dashboard.png
    ├── roster-calendar.png
    ├── conflicts-and-changes.png
    └── planning-governance.png
```

Then add the screenshots below. Use screenshots captured from the
running application; do not use the GitHub file-list or Vercel
configuration screens as product screenshots.

### Dashboard and portfolio overview

![Dashboard overview](docs/screenshots/dashboard.png)

### Monthly roster calendar

![Monthly roster calendar](docs/screenshots/roster-calendar.png)

### Conflicts, leave impact, and backup recommendations

![Conflicts and changes](docs/screenshots/conflicts-and-changes.png)

### Planning, optimisation, workload, fairness, approvals, and policies

![Planning and governance
workspace](docs/screenshots/planning-governance.png)

> If a screenshot is not available yet, capture it from the deployed
> application after the database connection has been verified, save it
> using the filenames above, and upload the `docs/screenshots/` folder
> to GitHub. Until then, these image links are placeholders.

------------------------------------------------------------------------

## 6. Technology Stack and Architecture

  -----------------------------------------------------------------------
  Layer                               Technology
  ----------------------------------- -----------------------------------
  Web framework                       Next.js 15 App Router

  Language                            TypeScript

  UI                                  React 19

  Styling                             Tailwind CSS v4

  Icons                               Lucide React

  Scheduling                          Deterministic TypeScript engine in
                                      `src/engine/`

  Persistence                         Local JSON file for development;
                                      PostgreSQL when `DATABASE_URL` is
                                      configured

  PostgreSQL client                   `pg`

  Automated tests                     Vitest
  -----------------------------------------------------------------------

### Main project structure

``` text
smart-roster-management-system/
├── public/
│   └── logo.png
├── src/
│   ├── app/
│   │   └── api/                 # Roster, scenario, approval and workforce APIs
│   ├── components/              # Roster, admin, conflict and planning screens
│   ├── engine/                  # Calendar, scheduling, impact and validation
│   ├── lib/
│   │   ├── db/                  # Persistence repository
│   │   ├── governance.ts        # Scoring, workload, versions and audit helpers
│   │   └── seed.ts              # Sample organisation and roster data
│   └── types/                   # Shared TypeScript domain types
├── docs/
│   └── screenshots/
├── .env.example
├── next.config.ts
├── package.json
├── postcss.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

### Persistence behaviour

-   **Local development:** When `DATABASE_URL` is not set, the
    repository stores application state in `.data/roster-db.json`.
-   **Production:** When `DATABASE_URL` is configured, the repository
    uses PostgreSQL and creates the `roster_store` table if it does not
    exist.
-   **Initial data:** If the PostgreSQL store is empty, the application
    seeds the sample organisation and roster state on first load.
-   **Security:** Keep database credentials in environment variables.
    Never commit `.env`, `.env.local`, or real database connection
    strings to GitHub.

------------------------------------------------------------------------

## 7. Run the Project Locally

### Prerequisites

-   Node.js compatible with the installed Next.js version
-   npm
-   Git (optional if downloading the repository ZIP)

### Installation

``` bash
# Clone the repository
git clone https://github.com/pm0221/smart-roster-management-system.git

# Enter the project directory
cd smart-roster-management-system

# Install dependencies
npm install
```

### Environment configuration

Copy `.env.example` to `.env.local` only if you want to use PostgreSQL
locally:

``` env
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
```

For zero-configuration local development, leave `DATABASE_URL` unset;
the application uses local JSON persistence.

### Run tests and start the app

``` bash
# Run the automated test suite
npm test

# Create a production build
npm run build

# Start the development server
npm run dev
```

Open <http://localhost:3000>.

The test suite covers operating calendars, weekly-off priorities,
single-resource backup handling, leave impact, shift conflicts, roster
summary consistency, alternative planning, workload/capacity, skill
eligibility, weekly working-day policies, rest periods, and weekly
overtime thresholds.

------------------------------------------------------------------------

## 8. Deployment (Vercel + PostgreSQL)

1.  Push the project to GitHub.
2.  Import the repository into Vercel and keep the project root as `./`.
3.  Select the Next.js framework preset.
4.  Provision a PostgreSQL database (for example, Neon).
5.  Add `DATABASE_URL` to the Vercel project's Environment Variables for
    the Production environment.
6.  Deploy or redeploy after adding/changing the environment variable.
7.  Verify the deployed `/api/state` endpoint returns application state,
    then open the dashboard and test a saved roster change after
    refreshing.

**Production verification checklist**

-   [ ] Vercel deployment status is Ready.
-   [ ] `DATABASE_URL` is configured for Production and contains the
    correct database endpoint.
-   [ ] `/api/state` returns the expected JSON state (not an API error).
-   [ ] Dashboard loads with employees, brands, and roster data.
-   [ ] A test roster edit persists after a page refresh.
-   [ ] Runtime logs contain no database connection errors.

------------------------------------------------------------------------

## 9. Assumptions and Constraint Priorities

1.  **Weekly working days:** The default maximum is six working days per
    week, with a weekly rest day expected.
2.  **Shifts:** Processes use `DAY`, `EVENING`, or `FLEX`. Same-day
    assignments must be shift-compatible.
3.  **Multi-brand load:** More than three distinct brands on an
    employee's day triggers a workload warning.
4.  **Hard constraints:** Approved leaves, approved comp-offs,
    unavailability, mandatory coverage, required skills, configured rest
    periods, and configured working-day limits are validated as
    constraints.
5.  **Soft preferences:** Preferred weekly offs and workload/fairness
    goals guide optimisation but do not override mandatory client
    coverage.
6.  **Human override:** Managers remain responsible for reviewing
    exceptional operational decisions and approving/publishing a roster.

------------------------------------------------------------------------

## 10. Tell Us How You Think

### 1. How did you model employees, brands, processes, pods, and their relationships?

We separated **workforce supply** from **client demand**.

-   A `Pod` groups employees and identifies its pod lead.
-   An `Employee` stores pod membership, active status, skills and
    proficiency, preferred weekly off, shift preference, maximum working
    days, and daily capacity.
-   A `Brand` represents a client account and its staffing model:
    `SINGLE_RESOURCE` or `MULTI_EMPLOYEE`.
-   A `BrandProcessConfig` connects a brand to a process and defines
    that process's operating calendar, minimum staffing, Sunday
    staffing, shift type, workload weight, and required skill level.
-   An `Assignment` links an employee to a brand and process, with an
    allocation type such as `DEDICATED`, `PRIMARY`, `SHARED`, or
    `BACKUP`.

This structure lets two processes under the same brand have different
operating calendars and staffing requirements.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?

The deterministic `generateMonthlyRoster()` process:

1.  Builds a UTC calendar for the selected `YYYY-MM`, including Sundays
    and configured public holidays.
2.  Applies hard absences such as planned leave, approved comp-off, and
    unavailability.
3.  Maps active brand-process demand to assigned employees.
4.  Allocates weekly offs by evaluating coverage impact, employee
    preference, and Sunday fairness.
5.  Uses designated backups to fill eligible uncovered assignments.

After generation and manual edits, `validateRoster()` checks required
staffing for each `(brand, process, date)`, leave collisions, shift
compatibility, consecutive/weekly working-day policies, skill
eligibility, workload capacity, rest periods, and configured weekly
shift-hour thresholds. It returns structured conflicts and warnings so
the system explains unmet requirements instead of silently treating the
roster as valid.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?

For **single-resource brands**, one dedicated employee owns the brand's
processes. If the brand does not operate on Sundays, the employee's
weekly off can align with Sunday. If the brand operates every day, the
scheduler checks for backup coverage. If no eligible backup is
available, the system reports a critical coverage gap rather than
silently scheduling the employee without rest.

For **multi-employee brands**, employees can own separate processes as
`PRIMARY` resources or share the same process as `SHARED` resources. The
scheduler staggers weekly offs among shared employees to preserve the
process's minimum daily staffing requirement.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

The system evaluates the availability change and identifies the affected
brand-process-date combinations. If no eligible assignee remains, it
reports a critical `COVERAGE_GAP` or `NO_AVAILABLE_ASSIGNEE`. It then
ranks potential backup employees using factors including same-pod
membership, process skill, availability/current load, and shift
compatibility. A manager can review and choose a suggested backup.

### 5. How does your system handle conflicting requirements or insufficient staffing?

The validator distinguishes critical constraints from warnings.

-   **Critical conflicts** include coverage gaps, no available assignee,
    leave conflicts, weekly-off conflicts, incompatible shifts, skill
    mismatches, rest-period violations, and configured working-day limit
    violations.
-   **Warnings** include preference violations, consecutive-day
    overload, multi-brand overload, and workload overload.

When minimum staffing cannot be met, the system reports the affected
brand, process, date, and staffing shortfall. The normal publication
path is blocked while critical conflicts remain, unless an explicitly
supported override path is used. Soft preferences can be overridden to
preserve mandatory client coverage, with a warning explaining the
trade-off.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?

**Automated:** Calendar expansion, baseline roster generation,
weekly-off allocation, validation, conflict detection, leave-impact
analysis, workload/fairness scoring, alternative-plan generation, and
backup-candidate ranking.

**Human-controlled:** Choosing among acceptable roster alternatives,
selecting a backup in operational edge cases, deciding whether an
exceptional override is appropriate, reviewing approvals, and publishing
the roster. These decisions can affect service commitments and employee
schedules, so automation should provide evidence and recommendations
while a responsible manager makes the final decision.

### 7. If the company doubled its team and brand count, what would you change about your solution?

1.  **Database design:** Move from a single JSONB application-state
    record toward normalized PostgreSQL tables for employees, brands,
    processes, assignments, roster entries, policies, approvals, and
    audit events. Add indexes around month, employee, brand, process,
    and date queries.
2.  **Incremental validation:** Revalidate only the affected employee,
    brand, process, pod, and date range after a local change, while
    retaining a full validation before publication.
3.  **UI scalability:** Add virtualized roster grids, server-side
    filtering, pagination, and role-scoped views for larger teams.
4.  **Scheduling optimisation:** Benchmark the deterministic heuristic
    at the larger scale. If complex multi-skill allocation and shift
    swaps exceed its capabilities, consider an ILP or CP-SAT
    optimisation service, with the existing validator retained as the
    final correctness gate.
5.  **Operational resilience:** Add authentication, server-side role
    permissions, monitoring, backups, and concurrency controls before
    broader production use.

### 8. If you had one additional week to work on this, what would you improve first?

I would prioritise **secure, production-ready governance and more
precise capacity planning**:

1.  Add real authentication and server-side role-based access for
    employees, Pod Leads, and Operations Managers. The current approval
    workflow uses demo identities and should not be treated as secure
    until this is implemented.
2.  Add automatic multi-step swap recommendations for shared teams, with
    a before/after coverage preview and validation.
3.  Replace proxy workload points with configurable shift-hour and/or
    ticket-volume capacity inputs, so managers can understand the actual
    operational load per employee.
4.  Add notifications for leave decisions, approval requests, roster
    publication, and material schedule changes.
5.  Add integration and end-to-end tests for database persistence,
    approval transitions, and the deployed application.

------------------------------------------------------------------------

## 11. Current Test and Verification Status

The project was locally verified after the scheduling enhancements and
dependency security updates:

-   **Automated tests:** 12 tests passed.
-   **Production build:** `npm run build` completed successfully.
-   **Dependency audit:** `npm audit` reported zero vulnerabilities
    after updating the dependency tree.

These are local verification results. Production readiness still depends
on successful database connectivity, browser-level workflow testing, and
real authentication/authorisation before handling real employee data.

------------------------------------------------------------------------

## 12. Future Scope

-   Real employee sign-in and role-based access control.
-   Notifications through email or collaboration tools.
-   More advanced automatic swap and reallocation suggestions.
-   Historical demand and staffing forecasts.
-   Normalized database tables and incremental updates for larger
    deployments.
-   Detailed shift-hour and workload integrations.
-   Exportable management reports and approval analytics.

------------------------------------------------------------------------

## License

This repository was prepared as an internship assessment project. Add a
license file if the project is intended for public reuse or
distribution.
