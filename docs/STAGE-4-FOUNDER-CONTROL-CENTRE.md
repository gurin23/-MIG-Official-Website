# Stage 4 — Founder Control Centre

## Status
**SOURCE IMPLEMENTATION PRESENT — SECURITY-RULES CORRECTION AND AUTOMATED EMULATOR VERIFICATION IN PROGRESS; PRODUCTION FUNCTIONS DEPLOYMENT PENDING.**

Stage 4 builds on the verified Stage 3 Firebase foundation. It adds a Founder Control Centre to the existing unified MIG Workspace and trusted Firebase Cloud Functions for membership administration.

## Implemented in the repository

### Founder interface
- Founder-only navigation entry in the unified workspace.
- Member directory showing real profile records only.
- Search by name, email or UID and filter by membership status.
- Approve or reject pending member profiles.
- Assign approved operational roles during approval.
- Change roles for active members.
- Assign or change departments using existing department records.
- Suspend and reactivate active member profiles.
- Recent administrative audit history.
- Responsive styling consistent with the existing MIG design system.
- Empty and backend-unavailable states; no seeded demo members or fabricated activity.

### Trusted backend
The Cloud Functions source in `functions/index.js` provides:
- `createMyPendingProfile`: an authenticated user can create their own initial pending profile; role and status are not accepted from the client.
- `listMembers`: Founder-only member directory data.
- `listDepartments`: Founder-only approved department list.
- `approveMember`: approves a pending profile with an allowlisted operational role and optional existing department.
- `rejectMember`: rejects a pending profile.
- `updateMemberRole`: changes an active member's operational role.
- `updateMemberDepartment`: changes an active member's department.
- `updateMemberStatus`: suspends or reactivates an active membership.
- `listAuditLogs`: returns recent administrative events.

Privileged operations verify the signed-in caller, the designated Founder email, and the active matching `admins/{uid}` marker on the server. Mutations use Firestore transactions and write audit events through the Admin SDK.

### Firestore security
- Users can read their own profile; active administrators can read profiles.
- Browsers cannot create, update or delete member profiles. The trusted `createMyPendingProfile` callable creates pending profiles using the Admin SDK.
- Audit history is readable by active administrators but cannot be created, changed or deleted by clients, including administrators.
- Admin markers remain non-writable from clients.
- Default-deny behaviour is preserved.
- The dedicated Stage 4 Firestore Rules emulator suite verifies these client access boundaries.

### Deployment configuration
- `functions/package.json` declares Node.js 22 and the Firebase Admin/Functions dependencies.
- `firebase.json` declares the Functions source and excludes backend source from Hosting.
- `.github/workflows/deploy-mig-functions.yml` provides a manual deployment workflow. It does not deploy automatically on every website commit.
- `.github/workflows/test-firestore-rules.yml` runs Firestore Rules tests in the local emulator without requiring production billing.

## Role and authority policy
Ordinary member approval can assign only:
- `department_director`
- `project_manager`
- `employee`
- `hr_manager`
- `finance_manager`
- `viewer`

The `founder` and `admin` authority markers are deliberately excluded from ordinary role assignment. Administrator authority remains a separate trusted provisioning process; the current Founder Control Centre does not grant or revoke `admins/{uid}` documents.

## Deployment and verification still required
This source implementation is not yet a live, production-ready service. Before use:
1. Review any Firebase billing change with the Firebase project owner and a trusted adult; do not enable paid billing solely to complete this stage.
2. Confirm required Google Cloud APIs are enabled if production Functions deployment is approved.
3. Grant the GitHub Actions service account only the minimum required deployment permissions. Never paste credentials into chat or commit them.
4. Run the local Firestore Rules emulator suite and confirm the GitHub Actions test workflow passes.
5. Test callable functions with the Firebase Emulator Suite or a controlled test project before using real member records.
6. If production Functions deployment is approved, deploy Cloud Functions first using the manual `Deploy MIG Cloud Functions` workflow.
7. Deploy the corrected Firestore rules only after the trusted callables are live; this release intentionally removes browser-side profile and audit writes.
8. Deploy the matching website frontend after the backend and rules are ready.
9. Verify unauthenticated, non-Founder, inactive-admin, mismatched-email, invalid-role, unknown-department, self-target, and administrator-target attempts are rejected.
10. Verify audit entries are written for every successful change and are not client-writable.
11. Test the deployed Founder interface on desktop and mobile.

**Important deployment order:** Do not deploy the stricter Firestore rules or the updated frontend to production before the callable Functions are available. Doing so would block member onboarding and Founder membership actions. Keep this PR unmerged until the project owner has approved a viable Functions deployment path.

## Known limitations
- Member profiles are created when a signed-in user reaches the workspace and the `createMyPendingProfile` callable is available; there is no Auth creation trigger or email invitation flow yet.
- The member directory is limited to the latest 100 profiles.
- Department records must already exist; this interface does not create or archive departments.
- Administrator marker grant/revocation remains a separate trusted manual process.
- Role-specific member data access is not enabled by this stage. Existing operational collections remain administrator-only until scoped Firestore rules are designed and tested.
- App Check enforcement, automated rate limiting, email notifications, and a full automated callable-function security test suite remain to be configured.
- No claim of production readiness or Stage 4 completion should be made until deployment and verification are complete.

## Acceptance criteria
- A new account receives no organisational role from browser-supplied data.
- Only the designated Founder with an active matching admin marker can invoke Founder callables.
- Ordinary role assignment cannot grant Founder or administrator authority.
- Invalid roles, unknown departments, self-targets and protected administrator targets are rejected.
- Approval, rejection, role changes, department changes, suspension and reactivation create audit events.
- Clients cannot create, update or delete profiles, write admin markers, or create/update/delete audit records.
- A non-admin cannot list member profiles or invoke privileged operations.
- Existing public website and sign-in routes continue to work.
