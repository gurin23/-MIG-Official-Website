# MIG Role Workspace Rebuild — Implementation Plan

Status: Implementation in progress on `feature/mig-complete-workspaces-2026`; automated verification and browser acceptance are pending.
Target: Modern Innovation Group workspace
Principle: A navigation item is not complete merely because it has a page title. Every module must have a real, role-scoped data source and a working, permission-checked action or be clearly marked read-only/not yet released.

## 1. Audit baseline

The current workspace has role-specific navigation and a shared page generator in `workspace/app.js` (`ensureRolePageView`). The generator changes the module heading and explanatory text, but it classifies many unrelated modules into broad shared panels (tasks, projects, departments, resources). This causes pages such as Project Details and My Projects to display substantially the same project list.

Existing Firestore collections and rules include:
- `userProfiles`, `admins`, `auditLogs`
- `projects`, `departments`, `tasks`
- `documents`, `calendarEvents`
- `announcements`, `chatRooms`, `messages`, `announcementReads`
- `publicContent`, `subsidiaries`

Existing operational capabilities include project membership queries, assigned-task queries, task progress updates restricted to assignees, Founder/admin project and department management, shared documents/resources, communication, and audit records. These must be preserved and regression-tested.

The current Firestore model does not yet provide dedicated, complete workflows for HR case records, recruitment, onboarding, attendance, leave, finance transactions, budget requests/approvals, project milestones, risks/issues, or formal project/department reports. These must not be presented as operational until their data model, security rules, UI, and tests exist.

## 2. Role-by-role target

### Founder
- Executive overview and organisation performance.
- Membership applications, approval, suspension, and role grants.
- Leadership and department directory.
- Project portfolio, team assignment, task oversight, announcements and communication.
- Governance, policies, approvals, audit logs, settings and financial overview.
- Keep Founder-only authority in trusted, audited operations. Never move secrets or privileged writes into browser-only code.

### Administrator
- Approved member directory and delegated account/department administration.
- Department and project registers, shared resources, task monitoring, announcements, reports and audit visibility where explicitly granted.
- Must not inherit Founder-only membership approval, Founder identity, administrator provisioning, governance or destructive authority unless a separately verified permission explicitly grants it.

### Department Director
- Assigned department dashboard, information and objectives.
- Department member directory and team responsibilities.
- Department-linked projects, tasks, project/task assignment requests, delivery progress.
- Calendar/meetings, resource requests, department reports and analytics.
- Scope every query and write to the director's assigned department. Cross-department access requires explicit authorization.

### Project Manager
- Dashboard and assigned project portfolio.
- Project Details: select a project and show its own description, status, objectives, owner, dates, department and team; do not reuse the My Projects list as the details page.
- Project Team and responsibilities derived from the selected project's actual membership and task assignments.
- Task Board, Create Task, Assign Tasks and Task Progress with trusted project-scoped authorization and audit history.
- Milestones, timeline, project documents, risks/issues, progress reports, project performance and report submission.
- A Project Manager may manage only projects explicitly assigned to that manager and only within delegated permissions. Founder-only project creation/ownership changes remain protected until a reviewed delegation model is implemented.

### HR Manager
- Workforce overview and role-appropriate member profiles.
- Recruitment applications and pipeline, interviews, onboarding, training/development, performance reviews, development plans.
- Attendance, leave requests, employee concerns, workforce reports and membership statistics.
- HR records require dedicated collections, least-privilege rules, private-field separation and audit history. Sensitive employee concerns must not be readable by ordinary members or general administrators by default.

### Finance Manager
- Financial summary, organisation/department/project budgets.
- Income, expenditure and transaction register.
- Budget/expenditure requests, pending approvals, forecasts, financial planning and controls.
- Financial statements and monthly/annual reports.
- Financial records require dedicated collections, scoped access, immutable audit trail, explicit approval separation and validation. A creator must not approve their own request unless a documented policy expressly allows it.

### Employee
- Personal workspace, assigned tasks, assigned projects and deadlines.
- Department information, relevant announcements, team directory, communication, meetings, learning, documents, resources and notifications.
- Can update only permitted progress fields on tasks assigned to their own UID. No ability to reassign work, change roles or read restricted HR/finance records.

### Viewer
- Read-only access to published organisation information, resources, documents, announcements and any project records explicitly shared with the account.
- No write, assignment, approval or administrative controls.

## 3. Shared engineering requirements

1. Replace broad name-based module classification with explicit module definitions. Each definition declares its role, purpose, data source, query scope, permitted actions, empty state, loading/error state and workflow status.
2. Make navigation state and selected record state explicit. Project Details must require/select a project and display that project's actual record. Preserve deep links only where the user remains authorized.
3. Use reusable presentation components, but do not reuse the wrong data panel for unrelated modules.
4. Build a server-enforced permission matrix. Frontend visibility is usability, not security. Firestore rules or trusted backend endpoints must enforce every read and write.
5. Add dedicated collections only with schema validation, ownership/department/project scope, timestamps, actor IDs, audit records and safe indexes.
6. Keep sensitive fields separate from general member profiles. Apply least privilege and test both allowed and denied reads/writes.
7. Avoid fake buttons, demo data, silent success messages, and placeholder actions that look operational.
8. Keep current Firebase Hosting and Firestore deployment coupled through the existing verified member-experience workflow. Never deploy rules that have not passed the emulator tests.
9. Preserve responsive layout and keyboard-accessible controls. Test desktop and mobile widths.
10. Do not migrate or delete live records as part of a UI-only release. Any migration requires a reviewed, repeatable script, backup/rollback plan and validation.

## 4. Delivery sequence

### Stage A — Workspace foundation and project/department core
- Inventory every route and existing page/form/data loader.
- Define explicit page contracts for every navigation item.
- Fix selected-project details and project-team views.
- Add project-scoped tasks, milestones and progress/report data only after security design.
- Add department-scoped objectives, projects, tasks and reports.
- Regression-test Founder, Administrator, Department Director, Project Manager, Employee and Viewer access.

### Stage B — HR operations
- Define and test HR schemas and access boundaries first.
- Implement recruitment, onboarding, training, performance, attendance, leave and restricted concerns.
- Add audit and retention controls appropriate to each record type.

### Stage C — Finance operations
- Define transaction, budget, request, approval and reporting schemas.
- Implement separation of duties, validation, audit history and reporting.
- Test unauthorized access and creator/approver conflicts.

### Stage D — Organisation-wide experience
- Complete notifications, meetings, resources, reporting and role-specific dashboards.
- Verify every navigation item has a distinct, meaningful function.
- Check mobile layout, accessibility, error handling and empty states.

### Stage E — Release verification
- Run syntax/build checks and Firestore emulator tests.
- Run a role-by-role acceptance matrix using separate test accounts.
- Verify denied access as well as successful access.
- Deploy only after checks pass; verify the live Hosting release and deployed rules.
- Record commit, workflow run, test results and any remaining limitations.

## 5. Acceptance criteria

A module is complete only when all applicable criteria pass:
- Its title, purpose, data and actions match the selected navigation item.
- It loads only records the signed-in role is allowed to see.
- Its create/update/delete/approval actions persist to the intended source and show truthful success/error feedback.
- Unauthorized operations are rejected by Firestore rules or trusted backend, not merely hidden in the UI.
- Empty, loading and failure states are distinct and useful.
- The feature works at desktop and mobile widths.
- Automated tests cover normal, boundary and denied-access cases.
- Existing workflows continue to pass regression tests.

## 6. Follow-up implementation record

The follow-up branch currently includes:
- A secure `listDepartmentMembers` callable for Department Directors. It checks the caller's active profile and assigned department on the server, returns active department members only, and omits email/private profile fields.
- A dedicated Department Members UI with a truthful loading, empty and error state plus refresh control.
- A secure `listDepartmentTasks` callable and dedicated read-only Department Tasks page. It verifies the active director and department server-side, scopes task results to projects linked to that department, and returns task delivery metadata without private employee profile fields.
- The Founder/Administrator project editor now supports department assignment and displays that assignment in the project register, allowing Directors' project and task views to be populated from properly assigned projects.
- A Viewer Organisation Directory query that reads only published department summaries from `publicContent`.
- Navigation assertions and Functions emulator integration tests for member/task scoping and non-director denial.

No Firestore rules or existing collections were changed for these fixes. The new callable and workspace UI must be released together. GitHub Actions verification passed on commit `af65af966650f2064eecf97ceb68fb246aa364e5`: 70 tests passed, zero failed; Functions syntax validation passed; Firestore rules tests passed. Browser QA remains outstanding.

## 7. Current release boundary

This document is a plan, not evidence that the listed features have been implemented. The current live workspace must continue to identify unavailable workflows honestly until each is built, tested and deployed. No production deployment is authorized by this planning document alone.
