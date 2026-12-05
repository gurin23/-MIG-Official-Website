# MIG Platform — Project History, Verified Status and Backend Plan

**Organisation:** Modern Innovation Group (MIG)  
**Repository:** `gurin23/-MIG-Official-Website`  
**Firebase project:** `modern-innovation-group`  
**Status date:** 5 December 2026

This document records the work discussed and verified for MIG, separates deployed infrastructure from unfinished functionality, and defines the next secure implementation path. It is a status record and implementation plan—not a claim that every workspace is complete.

## 1. Executive summary

MIG has an existing Firebase-hosted website and Firebase project. The repository contains the seven-role navigation model, Firebase Authentication and Firestore integration, project/task assignment work, security rules, and trusted Firebase Cloud Functions source.

A dedicated Cloudflare Worker was added through PR #44 and merged into `main`. The Worker deployed successfully and its public `/health` endpoint was manually verified from the user's Cloudflare screen.

**The critical remaining gap:** the Firebase Console showed no deployed Cloud Functions. The current Cloudflare Worker is a proxy to those Firebase callable functions. Therefore, the Worker can be healthy while administrative API calls remain unavailable. A green Worker deployment is not proof that member approvals, administrator appointments, or other privileged operations work.

No database migration has been performed. Existing Firebase Authentication accounts, Firestore collections and Firebase Hosting remain the system in use.

## 2. What has been built or verified

### Hosting and repository

- The official repository is `gurin23/-MIG-Official-Website`.
- The Firebase-hosted site is `https://modern-innovation-group.web.app` (with the Firebase alternate domain `https://modern-innovation-group.firebaseapp.com`).
- The existing Firebase project and Firestore database were retained.
- The latest observed `main` commit is `683fb500e29c539013ee723b1d7f625f69861a07`, which merged PR #44.
- On that commit, GitHub Actions reported success for Firebase Hosting deployment (run #73), GitHub Pages deployment (run #96), and Stage 4 security/syntax tests (run #132).
- Earlier Firestore rules and assignment tests passed on their respective changes, as recorded in the development conversation. Do not interpret that as a complete end-to-end test of every role.

### Authentication, membership and organisation data

- Firebase Authentication is the existing sign-in system.
- Firestore contains the existing organisation records, including member profiles, administrator markers, departments, projects, tasks, announcements, chat and audit-related records.
- The repository contains trusted Firebase Functions source for membership review, role and department changes, administrator access, organisation-record deletion and audit-log retrieval.
- The Functions source targets `europe-west1`.
- The Firebase Console screenshot supplied during this work showed **zero deployed Cloud Functions**. The functions exist in source code only until a deployment is completed and verified.

### Projects and tasks

- Project team assignment uses member Firebase UIDs in `teamUids`; a member's project query is intended to return only projects assigned to that UID.
- The project-assignment work addressed member selection, preserving existing team assignments while editing, and member visibility in My Workspace.
- Multi-member task assignment and personal task workspace work was recorded in PR #36.
- These features have code and prior automated checks, but should still be tested with real Founder, assigned-member and unassigned-member accounts in the live website.

### Role navigation agreed for MIG

The agreed model is seven distinct workspaces, using one shared navigation/design foundation:

1. **Founder / CEO** — Executive Overview, Organisation Performance, Strategic Objectives; People & Membership, Leadership Directory, Departments, Project Portfolio, Resources; All Tasks, Reports & Analytics, Announcements, Internal Communications; Policies & Constitution, Approvals, Audit Logs, Financial Overview, Organisation Settings; My Profile and Sign Out.
2. **Administrator** — Admin Dashboard, Organisation Overview, Activity Monitor; Members Directory, Membership Approvals, Role Management, Department Assignments; Departments, Project Register, Resources, Task Monitoring; Announcements, Internal Communications, Organisation Records, Reports, Audit Logs; My Profile, Security & Access and Sign Out.
3. **Department Director** — Department Dashboard; Department Information, Department Objectives, Department Members, Member Performance, Team Directory; Department Projects, Create Project, Project Assignments, Project Progress, Department Tasks, Task Assignments; Calendar & Meetings, Department Resources, Resource Requests, Department Reports, Performance Analytics, Submit Report; My Profile, Security & Access and Sign Out.
4. **Project Manager** — Project Dashboard; My Projects, Project Details, Project Team, Responsibilities, Team Communication; Task Board, Create Task, Assign Tasks, Task Progress, Milestones, Project Timeline; Project Documents, Risks & Issues, Progress Reports, Project Performance, Submit Report; My Profile, Security & Access and Sign Out.
5. **HR Manager** — HR Dashboard; Workforce Overview, Members Directory, Member Profiles, Membership Records; Applications, Recruitment Pipeline, Interview Records, Onboarding, Training & Development, Performance Reviews; Staff Development Plans, Attendance Records, Leave Requests, Employee Concerns, Workforce Reports, Membership Statistics; My Profile, Security & Access and Sign Out.
6. **Finance Manager** — Finance Dashboard; Financial Summary, Organisation Budget, Department Budgets, Project Budgets; Income Records, Expenditure Records, Transaction Register; Budget Requests, Expenditure Requests, Pending Approvals, Financial Forecasts, Financial Planning, Financial Controls; Financial Statements, Monthly Reports, Annual Reports; My Profile, Security & Access and Sign Out.
7. **Employee / Team Member** — My Overview; My Workspace, My Tasks, My Projects, My Deadlines; My Department, Department Information, Department Announcements, Team Directory; Internal Communications, Meetings, Learning Materials, Shared Documents, Organisation Resources, Notifications; My Profile, Security & Access and Sign Out.

**Implementation status:** the navigation definitions exist in the application, but many destinations have not yet been implemented as distinct working modules. A menu item is not complete until it opens a purpose-built page, uses real data, supports the role's actual tasks, and is protected by matching server/database authorization. The Founder pages must not be implemented as identical generic forms with different headings.

### Deletion controls and permissions

- The interface contains permanent-delete controls for projects and departments; resources remain archive/unpublish-only.
- The interface intends department deletion to be Founder-only.
- **Permission mismatch to fix before calling this safe:** current Firestore rules allow `isActiveAdmin()` to delete department documents, while the interface restricts department deletion to the Founder. The trusted Functions source also currently authorizes organisation admins for the generic deletion callable. The UI restriction alone is not security. The backend and Firestore authorization must be aligned to Founder-only department deletion.
- Project deletion should remain limited to the intended verified Founder/Administrator authority and must preserve safeguards for linked tasks and audit history.
- Do not weaken Firestore rules or bypass them from browser code to make delete buttons work.

## 3. Cloudflare work completed

PR #44 — **Add Cloudflare gateway for Firebase admin operations** — was merged into `main`.

Files added:
- `wrangler.toml` — explicit Worker entry point at `cloudflare/worker.js`; this avoids Wrangler misidentifying the Firebase `functions/` directory as Pages Functions.
- `cloudflare/worker.js` — narrow gateway with an allowlist of administrative callable names, CORS restricted to the two production Firebase Hosting origins, bearer-token forwarding, request-size/content-type checks, and a public health endpoint.
- `cloudflare/README.md` — deployment and security notes.

Cloudflare project configuration confirmed in the conversation:
- Production branch: `main`
- Root directory: `/`
- Build command: none
- Deploy command: `npx wrangler deploy`

The user verified the Worker's `/health` response. It identified the service as the MIG Firebase Admin Gateway, the Firebase project as `modern-innovation-group`, and the mode as `firebase-callable-proxy`.

**What this proves:** Cloudflare can build and serve the Worker.  
**What it does not prove:** that Firebase callable functions exist, that administrator API calls succeed, or that the seven workspaces are complete.

## 4. Why the current admin API is still blocked

The present Worker forwards requests to:

`https://europe-west1-modern-innovation-group.cloudfunctions.net/{callableName}`

The Firebase Console showed no deployed Functions. Consequently, forwarding requests to those endpoints cannot make the source functions run.

The prior deployment workflow also documents that Firebase Functions deployment requires Google Cloud authentication and a configured service-account secret. The Firebase project was reported to be on the Spark plan, and earlier attempts encountered billing/API/permission blockers. Cloud Functions deployment generally requires the Blaze billing plan. Do not enable billing or incur charges without the project owner's informed approval and budget safeguards.

## 5. Recommended backend direction without requiring Firebase Functions

Keep Firebase as MIG's identity and data source; do not create a second database or migrate existing records just to work around Functions deployment.

A Cloudflare Worker can be developed as the trusted API layer, using:
- Firebase ID tokens from the existing Firebase Authentication sign-in.
- Server-side token verification (signature and required Firebase claims), not merely checking that a bearer token exists.
- A dedicated Google service account for Firestore REST API access, with the narrowest available IAM role.
- The service-account JSON stored only as a Cloudflare Worker secret. It must never be committed to GitHub, placed in `wrangler.toml`, exposed to the browser, or pasted into chat.
- Explicit server-side role checks against the existing `admins/{uid}` and `userProfiles/{uid}` records before every privileged operation.
- Atomic Firestore writes for state changes and their audit events where possible.
- Strict input validation, CORS, request-size limits, no-store responses, and useful but non-sensitive error responses.
- A route allowlist and operation-specific authorization. CORS and hidden buttons are not authorization.

**Important security trade-off:** a service-account-backed Worker uses privileged server credentials and does not receive the protection of Firestore Security Rules for its own Admin API calls. The Worker must therefore enforce the complete authorization policy itself. A service account with broad project permissions would be unacceptable. The Worker should not be enabled for production writes until its authentication, authorization, audit, and negative-access tests pass.

The initial Cloudflare implementation should be limited to the operations already specified in the trusted Functions source: member and department listing, membership approval/rejection, role/status/department changes, administrator listing and appointment/revocation, guarded organisation-record deletion, and Founder-only audit-log listing. Each operation must preserve the existing policy boundaries.

Administrator appointment additionally needs a trustworthy check that the target Firebase Auth account exists, is enabled, and has a verified email. This must be verified server-side; a client-supplied email is not proof.

### Required release gates

1. Implement and test Firebase ID-token verification.
2. Implement server-side Founder and active-Administrator checks, with Founder-only operations explicitly separated.
3. Confirm the Firestore REST credential has only the required IAM permissions.
4. Implement operation-specific validation and atomic audit writes.
5. Align Firestore rules and backend behavior, including Founder-only department deletion.
6. Add automated tests for allowed and denied access for every role, including cross-department and unassigned-project cases.
7. Add a safe health/diagnostic route that reports configuration presence without revealing secrets.
8. Deploy to a non-production Worker environment first; test with test records and test accounts.
9. Only after all gates pass, deploy production Worker code and connect the frontend to it.
10. Keep Firebase Hosting and the existing database unchanged during this backend rollout.

## 6. Work that remains incomplete

The following must not be represented as finished until implemented and tested:

- Distinct functional pages behind every sidebar destination.
- Complete Founder Office modules with unique purpose-built interfaces and data workflows.
- Full Administrator operations and secure Administrator appointment/revocation.
- Department Director tools limited to their own department.
- Project Manager tools limited to assigned/delegated projects.
- HR workflows and protected personnel records.
- Finance budgets, transactions, requests, approvals and reporting.
- Employee collaboration, deadlines, learning and document workflows.
- Complete role-by-role Firestore/backend permission alignment.
- End-to-end browser tests for all seven roles and mobile navigation.
- Production verification of every privileged API operation.

The existing navigation, some Firebase-connected modules, project/task assignment code, security rules, and Cloudflare health endpoint are useful foundations; they are not proof that all the work above is complete.

## 7. Operating rules for future MIG development

- Preserve existing Firebase accounts, records and working website features.
- Do not replace real data with demo data.
- Do not perform destructive migrations without a backup, migration plan and verification.
- Do not grant Administrator or Founder privileges from browser code.
- Do not treat a sidebar item as a permission.
- Keep the exact seven agreed workspace structures unless the Founder explicitly approves a change.
- Give every module its own purpose, data model, actions and tests; do not reuse one generic record form for unrelated pages.
- Separate code committed, checks passed, deployment completed, endpoint health, and real-user workflow verification in all status reports.
- Never publish secrets, service-account JSON, private keys, access tokens or personal credentials in GitHub.

## 8. Current status at a glance

| Component | Verified status |
|---|---|
| Firebase Hosting | Existing site; latest observed deployment workflow succeeded |
| Firebase Authentication | Existing identity provider |
| Firestore | Existing database and rules retained |
| Seven role navigation definitions | Present in source; many destination modules incomplete |
| Project/task assignment | Implemented in source with prior automated checks; live role testing still required |
| Founder Office | Navigation and some connected modules exist; several workflows remain incomplete |
| Firebase Functions source | Present in `functions/` |
| Firebase Functions production deployment | Not deployed according to supplied Firebase Console screenshot |
| Cloudflare Worker | Deployed; `/health` manually verified |
| Cloudflare admin operations | Not operational through current proxy until callable functions are deployed |
| Direct Cloudflare-to-Firestore backend | Recommended next implementation; not yet implemented or deployed |
| All seven role permissions | Not fully aligned or verified |
| Full MIG platform | Not complete |

---

**Bottom line:** MIG has a working hosted foundation and a verified Cloudflare Worker health endpoint. The next engineering task is to replace the Worker’s dependency on undeployed Firebase callables with a carefully secured Cloudflare backend, while preserving Firebase Authentication and Firestore. That backend and the seven complete role workspaces remain unfinished.