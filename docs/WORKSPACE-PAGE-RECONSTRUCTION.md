# MIG Workspace Page Reconstruction — Content Audit

## Scope and constraints

This reconstruction applies only to the signed-in workspace in `workspace/index.html` and `workspace/app.js`. The public website, registration/sign-in pages, Firebase project, existing records, and security rules are out of scope unless a later reviewed change proves otherwise.

The current default branch was inspected at:
- `workspace/app.js` blob: `cee7c6b8d0a0bb5860cbfac56ddef31538b306dd`
- `workspace/index.html` blob: `105c9facd262be54399c9da9a91b2e24fc54a251`

## Main finding

`ensureRolePageView(name)` generates most role pages from one generic template. It changes the title and short purpose, but repeats the same work-plan checklist, module-scope cards, generic data panels, and workflow-availability notice. It also selects data panels using page-name substring matching (for example, pages containing `task`, `project`, `department`, or `record`). Consequently, distinct routes often show essentially the same information.

There are also stale availability messages. For example, the generic availability map still says finance transaction entry is disabled, while the current code contains working Finance Manager transaction and budget forms and loaders. The page content therefore does not consistently describe the actual application.

## Existing role navigation and reconstruction direction

### Founder
Founder has a separate navigation and existing operational pages. Preserve Founder-specific modules and authority. Do not generate Founder pages from the generic non-Founder page template. Review Founder module records individually in a later pass; generic record forms must not be mistaken for specialised workflows.

### Administrator
Current navigation includes overview/activity, member directory and membership controls, departments/projects/resources/tasks, communications, records/reports/audit logs, and account settings.

Reconstruction direction:
- Keep only pages with a real supported function and correct Administrator permission boundary.
- Separate organisation/project/resource administration from communications and account settings.
- Remove or defer page labels that imply Founder-only membership approval, role granting, or unimplemented audit/report functions.
- Do not grant the Administrator Founder powers.

### Department Director
Current navigation includes department information/objectives/members/performance/team, department projects and tasks, meetings/resources/requests/reports/analytics.

Reconstruction direction:
- Department Home: department-specific summary and authorised project/task indicators.
- Department Profile: the department's own saved information.
- Department People: the director's authorised department roster.
- Department Projects: projects filtered to the director's department plus separately assigned projects.
- Department Workload: tasks in the permitted department/project scope, without creating or assigning projects.
- Department Calendar and Reports only when backed by real collections and permission rules.
- Remove the current `Create Project` navigation entry because current policy makes project creation/team assignment unavailable to Department Directors.

### Project Manager
Current navigation contains project overview, project list/details/team/responsibilities/communication; task board/create/assign/progress; milestones/timeline; documents/risks/reports/performance.

Reconstruction direction:
- Delivery Dashboard: assigned-project summary and due/blocked task indicators.
- My Projects: project list only; selecting a project opens its detail.
- Project Details: one selected project's purpose, scope, dates, status and department.
- Project Team: the selected project's read-only roster; membership remains Founder-controlled.
- Task Centre: one consolidated task workspace for project selection, task creation, team-member assignment, task status and deletion, using existing project-scoped controls.
- Team Communication: existing chat experience.
- Defer/remove Milestones, Timeline, Project Documents, Risks & Issues, Progress Reports, Project Performance and Submit Report until dedicated data models and workflows exist. Do not present them as functioning pages.

### HR Manager
Current navigation advertises workforce, member profiles/records, recruitment, interviews, onboarding, training, reviews, attendance, leave, concerns and reports.

Reconstruction direction:
- HR Home: accurate HR summary.
- People Directory: only member information permitted by current rules.
- Leave Register: existing working leave review/decision workflow.
- Defer recruitment, interview, onboarding, training, performance review, attendance, concerns and reports until dedicated collections, UI and security rules exist. Avoid generic placeholder pages for these items.

### Finance Manager
Current navigation includes dashboard/summary, organisation/department/project budgets, income/expenditure/transaction register, requests/approvals/forecasts/planning/controls/statements/reports.

Reconstruction direction:
- Finance Overview: calculated summary from existing transaction and budget collections.
- Transactions: one register with clear income/expenditure filtering; preserve current append-only transaction behaviour.
- Budgets: one budget register with organisation/department/project scope filtering; preserve current budget rules.
- Defer requests, approvals, forecasts, planning, controls and statements/reports until their workflows and source data exist.
- Correct stale copy that says working transaction and budget functions are disabled.

### Employee
Current navigation contains overview/workspace/tasks/projects/deadlines/leave; department information/team/announcements; chat/meetings/learning/documents/resources/notifications.

Reconstruction direction:
- My Home: concise personal work summary.
- My Tasks: assigned tasks with the employee's permitted progress update control.
- My Projects: projects in which the employee is an assigned team member.
- My Leave: submit and follow own leave requests.
- My Department: department information and permitted directory context.
- Communication and shared resources only where the current collections and access rules support them.
- Consolidate `My Overview` and `My Workspace` if they show the same personal assignments.

### Viewer
Current navigation contains overview/workspace/profile plus organisation directory/resources/documents/announcements/settings.

Reconstruction direction:
- Overview: authorised read-only highlights.
- Organisation Directory: only published/allowed organisation information.
- Resources and Announcements: separate pages only if their underlying sources and read permissions are verified.
- Profile and Settings: account-specific functions only.
- Consolidate duplicate overview/workspace destinations.

## Page design contract

Every retained page must define:
1. One unique user question or job to be done.
2. Its own primary content and data source.
3. Its own permitted actions (or explicitly read-only status).
4. A clear route to related detail pages rather than copying the same records everywhere.
5. Empty, loading, and permission-denied states that explain what happened.
6. A verified role/access boundary.

A dashboard may show short summaries and links, but it must not reproduce the full contents of a register or detail page. A detail page must show one selected record. A register must list records and offer only actions explicitly supported by the existing rules.

## Implementation sequence

1. Replace the generic role-page template with explicit page definitions and role-specific content.
2. Reduce each role sidebar to distinct pages that have real supported functions; keep unimplemented ideas out of the active navigation until they are implemented.
3. Rewire existing loaders/forms to the single correct destination rather than duplicating the same workbench across several routes.
4. Correct stale copy and ensure every page's loading, empty and error states are specific.
5. Run syntax/build and existing Firestore security tests. Review the diff for accidental changes to public/auth pages, backend rules, or data schemas.
6. Open a pull request for review. Do not merge or deploy without the user's approval.

## Safety and preservation rules

- No demo or fabricated records.
- No new Firestore collection or schema without a separate design and security review.
- No widening of role permissions.
- Founder-controlled project membership and privileged membership decisions remain Founder-controlled.
- HR and finance data remain restricted under the existing rules.
- Keep Firebase Spark/free-tier compatibility.
- Do not change public homepage or authentication pages.
