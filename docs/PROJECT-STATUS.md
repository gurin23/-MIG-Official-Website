# MIG repository status — audit update

Last audited: 27 December 2026

This section records the current repository-level findings. Older dated notes below are historical snapshots and must not be read as the current release status.

## Current verified state

- MIG Commerce customer dashboard, seller workspace and administrator console are present in the repository.
- MIG Cloud uses Firebase Authentication for identity and PostgreSQL/Prisma for marketplace and internal account records.
- MIG Commerce administrator access is separate from the MIG Digital Headquarters Firestore administrator marker and requires an active `CommerceAdminAppointment`.
- The Founder identity bootstrap and initial Commerce administrator appointment are separate commands. See [MIG Cloud setup](../mig-cloud/README.md#initial-administrator-setup).
- The customer marketplace V1 supports seller applications, store moderation, product listings, carts and unpaid order requests. It does not collect payments or provide delivery integration.
- The latest administrator-boundary/configuration alignment change was merged as commit `b7dd0f8827e903c0d53d85dd7acb29f4037671e7`. Its MIG Cloud Foundation, MIG Commerce Cloud validation and Stage 4 security/syntax workflows all passed.
- The previous deployment workflows for Firebase Hosting and GitHub Pages passed for commit `f22a2dd050b67da844ad0d787e1105be2bdb3e1a`. This does not prove the authenticated production workflows are fully tested.

## Audit findings still requiring work

1. **Production database state is not independently verified.** A successful database connection is not proof that every migration has been applied or that the live schema matches Prisma. Do not reset the database or edit `_prisma_migrations` manually. Before further production schema changes, obtain a backup and compare migration status/schema read-only.
2. **Commerce integration coverage is limited.** The current route tests cover a Viewer permission denial, separation from the internal MIG Administrator role, and a Product Manager update. They do not yet provide end-to-end coverage for checkout/order concurrency, seller approval, store moderation, appointments, customer cancellation, or browser authentication.
3. **Production administrator provisioning is unconfirmed.** Passing CI does not create a Founder record or Commerce appointment in the live database. Run the documented bootstrap only after confirming the local environment points to the intended production database and the correct Firebase identities.
4. **Headquarters is not complete.** Several member-role workspaces and operational modules remain unfinished, as described in the historical Stage 4 notes below. Do not advertise the internal headquarters as a complete HR, finance, task or organisation-management system.
5. **Repository merge protection could not be verified.** The GitHub integration could not read the branch-protection endpoint. An owner should review repository Settings → Branches and require passing pull-request checks before merging.
6. **Live browser journeys remain unverified.** CI syntax, unit and schema checks do not replace testing registration, sign-in, customer account, seller application, seller store/product workflows and admin moderation with dedicated test accounts.

## Release discipline

- Keep production secrets out of Git and chat.
- Use pull requests and passing checks for code changes.
- Treat database migrations and administrator appointments as separate controlled operations.
- Use synthetic accounts for end-to-end tests; do not use real customer records.
- Do not announce payment, escrow, refunds, shipping or delivery functionality until those services are implemented and independently tested.

---

# MIG Website — Project Status

Last updated: 2 December 2026

## Implemented in this repository

- Responsive public-facing website for Modern Innovation Group.
- Shared registration and sign-in page.
- Member portal and protected administrator entry page.
- Firebase Web App configuration.
- Email/password, Google and phone/SMS authentication flow.
- Administrator allowlist check using `admins/{uid}` with an active marker.
- Restrictive Firestore rules with default-deny behaviour.
- GitHub Pages deployment workflow.
- Firebase CLI configuration for the `modern-innovation-group` project.
- GitHub Actions workflow to deploy Firestore rules when relevant files change.

## Newly added: Firestore deployment automation

The repository now contains:

- `firebase.json` — points Firebase CLI to `firestore.rules`.
- `.firebaserc` — selects `modern-innovation-group`.
- `.github/workflows/deploy-firestore-rules.yml` — deploys only Firestore rules on relevant pushes to `main`, or by manual workflow dispatch.

**Still required:** create a dedicated Google Cloud service account with Firebase Rules Admin permission, store its JSON key in GitHub Actions as the repository secret `FIREBASE_SERVICE_ACCOUNT_MIG`, and run the workflow once. The secret must never be committed to the repository or shared in chat.

## Not yet implemented or verified

- GitHub Actions deployment has not yet been verified against the live Firebase project.
- Firebase Authentication providers have not been fully tested against the live MIG project.
- The intended administrator UID marker has not been confirmed as provisioned.
- **Projects:** the Stage 4 Founder workspace now reads, creates and updates project records in the Firestore `projects` collection. Access is restricted to the verified Founder administrator by the existing Firestore rules. This frontend integration has been committed; live database behaviour still requires emulator/live-project testing.
- Departments, records and reports are not yet fully integrated as shared Firestore-backed modules.
- Project mutations currently use the authenticated Firestore Web SDK and the existing administrator-only rules. Project-specific server-side audit events are not yet implemented.
- The noticeboard and assistant interface are placeholders.
- Account recovery, member profile management, server-side validation and audit logging are incomplete.
- No full production security or accessibility review has been completed.

## Stage 4 branch update — role-based and multidisciplinary project foundation

The `stage-4-frontend-integration` branch now includes a role-specific workspace view for approved member profiles, member routing after approval, primary project discipline metadata, optional project team UID assignment, and a Firestore rule allowing approved members to read only projects whose `teamUids` explicitly includes them. The supported disciplines include software, AI, hardware/electronics, robotics, R&D, cybersecurity, product/industrial design and business operations. See `docs/MIG-ROLE-AND-PROJECT-MODEL.md`.

This branch update is not live on the production website. The project remains in Stage 4: the operational HR, finance, task, department and administrator workflows are not complete; scoped security and emulator/browser verification remain outstanding.

## Recommended next milestones

1. Configure the GitHub Actions service-account secret and verify rules deployment.
2. Confirm Firebase Authentication providers and authorised domains.
3. Provision the administrator marker for the correct UID.
4. Test registration, login, Google sign-in, logout and access denial.
5. Design and implement a Firestore-backed data model for projects, departments, records, team and reports.
6. Replace browser-local workspace storage with authenticated cloud operations.
7. Add member profile and noticeboard functionality with explicit access rules.
8. Complete mobile, accessibility, security and recovery testing before launch.

## Local integration and verification status

The local development configuration now supports Firebase Emulator Suite for Authentication, Firestore and Cloud Functions. Emulator connections are activated only when the site is served from `localhost` or `127.0.0.1` with the `?emulator=1` query parameter. Normal hosted sessions continue to use the configured Firebase services. The sign-in route preserves this local-only parameter when redirecting to the Founder workspace or member portal.

Local emulator ports: Authentication `9099`, Firestore `8080`, Cloud Functions `5001`, Emulator UI `4000`.

Static validation recorded during this integration: JavaScript syntax checks passed for `platform/auth.js` and `workspace/app.js`; `firebase.json` parsed successfully; Git whitespace checks passed. These checks do not prove browser behaviour or successful Firestore operations.

## Stage 4 project register

The Founder Projects view uses the Firestore Web SDK to:

- List up to 50 project documents.
- Create a project with title, summary, status, owner identity and server timestamps.
- Update project status through an allowlisted set: proposed, active, paused, completed or archived.
- Escape user-provided text before rendering it into the page.
- Hide the management interface from accounts that do not pass the Founder access check.

The `projects` collection remains protected by the existing `isActiveAdmin()` Firestore rule. The client-side Founder check is a user-interface gate only; Firestore Security Rules remain the actual access boundary. Project writes do not yet create dedicated audit-log events.

## Security model

A valid Firebase sign-in is necessary but not sufficient for administrator access. The app checks the signed-in user's email and active Firestore admin record. Client users may read only their own admin marker; they cannot create or modify admin markers. Internal collections are restricted to active administrators. Public content must be explicitly published. Do not add service credentials to client-side files.

## Stage 4 implementation and deployment update — 3 December 2026

### Verified repository changes
- PR #9 merged the trusted callable integration and Firestore client-write restrictions. The Firestore Rules emulator suite passed (11 tests), and workspace/Functions syntax checks passed.
- PR #10 merged the coordinated release controls: Firestore rules deployment is manual, workspace/backend changes are excluded from automatic Firebase Hosting and GitHub Pages deployment, and the Stage 4 release workflow deploys Functions before rules and Hosting.
- PR #11 merged Founder register improvements: project editing and reversible archiving; department editing, archiving and restoration; resource publishing, editing, unpublishing and republishing. The previously unwired resource form submit and refresh controls are now connected. Workspace syntax and Firestore Rules emulator checks passed.
- PR #13 merged a distinct Administrator identity and workspace, with Founder-only grant/revoke callables, verified-email checks, audit events, and separate Firestore access. The 14-test Firestore Rules emulator suite and Cloud Functions/workspace syntax checks passed.

### Production deployment facts
- The PR #9 merge triggered successful Firebase Hosting and Firestore Rules deployment workflows.
- The same merge triggered a successful Cloud Functions **validation** workflow only. It did not deploy Cloud Functions.
- The PR #10 merge triggered a successful GitHub Pages deployment.
- The coordinated Stage 4 production release workflow has not been run. PR #11 and PR #13 workspace/security changes are intentionally not auto-deployed to Firebase Hosting or GitHub Pages.

### Important live integration limitation
The current production rules deny browser-side profile and audit writes, and the deployed workspace frontend calls trusted Cloud Functions for pending-profile creation and Founder membership actions. Until the matching Cloud Functions are deployed and verified, do not assume those onboarding and membership actions work in production. Do not weaken the rules to make the UI appear functional.

### Remaining Stage 4 completion work
1. Resolve the approved Cloud Functions deployment path with the Firebase project owner. The existing Spark/free-plan decision must not be changed without owner and trusted-adult review.
2. Deploy Functions first, then Firestore rules, then Firebase Hosting using the coordinated workflow; manually deploy GitHub Pages only after the Firebase release is verified.
3. Add Functions-emulator integration tests for Administrator grant/revoke, verified-email enforcement, Founder-only restrictions and audit events; then verify the distinct Administrator workspace end to end.
4. Replace the six member-role dashboard description cards with operational, role-scoped workflows for Department Director, Project Manager, Employee, HR Manager, Finance Manager and Viewer.
5. Implement and test role-scoped data permissions and trusted operations before exposing HR, finance, task or confidential department data.
6. Run synthetic-account end-to-end tests for all eight roles and verify desktop/mobile behaviour.

**Stage 4 remains IN PROGRESS.** Passing syntax and Firestore Rules tests is not equivalent to production callable deployment or end-to-end role verification.


## Permanent delete controls — implementation branch

The branch `feat/stage4-audited-delete-actions` adds explicit permanent-delete controls to the project, department and resource registers. The UI asks for confirmation and calls a trusted `deleteOrganisationRecord` callable rather than deleting directly from the browser. The callable accepts only the three supported record types, verifies an active Founder or Administrator marker, writes an audit event, blocks project deletion when linked task records exist, and blocks department deletion while member profiles remain assigned. Department deletion removes the canonical department and its public mirror in one transaction.

The Firestore Rules suite has been extended to cover Administrator delete permissions and denial of direct deletion by ordinary members. These are rules-level tests only; the callable's transaction behaviour still requires Functions-emulator integration tests. This branch has not been merged or deployed, and no production data has been changed.


## Production release guard — 3 December 2026

The audited permanent-delete callable and UI controls are merged to `main`. GitHub Actions verified the feature on the Firebase Emulator Suite: 16 Firestore Rules tests and 8 callable integration tests passed (24 total), plus Functions and workspace JavaScript syntax checks. The callable is not deployed to production. Therefore `ENABLE_PERMANENT_DELETE` is intentionally `false` in the workspace UI; permanent-delete buttons remain hidden until the callable is deployed and verified. Archive/unpublish remain available as reversible controls.

A documentation-only README change previously triggered Firebase Hosting and GitHub Pages because README was missing from the deployment workflows' path exclusions. Both deployments completed successfully. The follow-up release-guard change adds README to both path exclusions and publishes the explicit UI feature gate. No Functions, Firestore rules, production data or billing changes were made in that deployment.


## Digital Headquarters target architecture — 5 December 2026

The agreed product direction is a **complete internal digital headquarters** for Modern Innovation Group using a **hybrid group structure**. The headquarters is for internal organisational management only. Customers use separate product/subsidiary platforms; any connection to headquarters must use narrow, authenticated integrations.

Added on the `feat/mig-digital-headquarters-foundation` branch:
- `docs/MIG-DIGITAL-HEADQUARTERS-ARCHITECTURE.md` — product boundary, hybrid organisational model, target modules, role authority, proposed data boundaries, integration security, delivery sequence and completion criteria.
- `docs/MIG-HEADQUARTERS-VERIFICATION-PLAN.md` — synthetic role fixtures and verification gates for identity, group structure, projects, confidential modules and integrations.

These documents define the target architecture. They do not claim that all target modules are implemented. The existing workspace already contains overview, profile, organisation, projects, resources, tasks/calendar, documents, announcements, chat, settings and Founder Control views. Several of those views and the six non-Founder member-role workspaces still need complete backend workflows, scoped permissions and end-to-end tests.

The Cloudflare Worker migration remains under review in PR #48. Its two GitHub Actions checks passed and Cloudflare created a branch preview, but PR #48 is not merged and no production deployment is authorised by this work. The Worker currently supports only its documented health and permanent-delete operation; do not assume legacy membership administration or audit-listing operations have migrated.

**Next implementation milestone:** translate the approved architecture into a verified group-structure module (departments and subsidiaries), including schema, role matrix, Firestore/Worker enforcement and emulator tests before exposing management controls.
