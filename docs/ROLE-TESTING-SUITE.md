# MIG Role Testing Suite — Stage 4

**Repository:** `gurin23/-MIG-Official-Website`  
**Branch:** `stage-4-floating-ui-refinement`  
**Environment:** Firebase Local Emulator Suite only  
**Status:** Test plan prepared; execution evidence pending

## Purpose and safety boundary

Verify role routing, navigation visibility, profile status handling, Firestore access and the current role-workspace presentation without creating test users or records in the production Firebase project.

Use only the local Auth, Firestore and Functions emulators. The hosted Firebase preview is a frontend preview and currently uses the configured Firebase project services; it is not a separate backend. Do not use the hosted preview to create role-test accounts until it is connected to a dedicated non-production Firebase project.

Never add test credentials, service-account keys or private tokens to the repository.

## Roles and current implementation status

| Role | Current representation | What can be tested now |
|---|---|---|
| Founder | Designated Founder email plus active `admins/{uid}` marker | Founder routing, Founder Control navigation, member approval and project-register access |
| Administrator | Active `admins/{uid}` marker with matching email and `accessLevel: "administrator"` | Separate Administrator workspace; organisation record management; no Founder Control or member-approval authority |
| Department Director | Active `userProfiles/{uid}` with role `department_director` | Member routing, My Workspace visibility and role-module presentation |
| Project Manager | Active profile with role `project_manager` | Member routing, My Workspace visibility and role-module presentation |
| Employee | Active profile with role `employee` | Member routing, My Workspace visibility and role-module presentation |
| HR Manager | Active profile with role `hr_manager` | Member routing, My Workspace visibility and role-module presentation |
| Finance Manager | Active profile with role `finance_manager` | Member routing, My Workspace visibility and role-module presentation |
| Viewer | Active profile with role `viewer` | Member routing, My Workspace visibility and role-module presentation |

**Important scope note:** The six member-role workspaces currently render descriptive module cards. They are not yet complete HR, finance, department, project-management or employee task systems. This suite must record that distinction rather than mark placeholder modules as functional.

## Test environment

Start from the repository root in PowerShell:

```powershell
firebase.cmd emulators:start --project modern-innovation-group --only auth,firestore,functions
```

In a second PowerShell window:

```powershell
py -m http.server 8000
```

Use only these local addresses:

- Sign-in: `http://127.0.0.1:8000/platform/?emulator=1`
- Workspace: `http://127.0.0.1:8000/workspace/?emulator=1`
- Emulator UI: `http://127.0.0.1:4000/`
- Auth emulator: `http://127.0.0.1:4000/auth`
- Firestore emulator: `http://127.0.0.1:4000/firestore`

Confirm the browser address contains `127.0.0.1` and `emulator=1` before creating any test account. Do not use the hosted preview or production domain for account provisioning.

## Provisioning member-role test accounts

For each member role (Department Director, Project Manager, Employee, HR Manager, Finance Manager, Viewer):

1. Create a unique synthetic test account in the Auth Emulator UI. Use an email under a reserved test domain such as `example.test`; do not use a real person's email.
2. Set a test-only password locally and do not commit or share it.
3. Use the local sign-in page to sign in once. The callable `createMyPendingProfile` creates the member's pending profile through the Functions emulator.
4. Sign out and sign in with the local Founder test account.
5. Open Founder Control, locate the pending test member, select the intended role and approve.
6. Sign out and sign in as that member. Confirm the member workspace and role title/module descriptions appear.
7. Record the outcome in the test evidence table below.
8. Repeat with the next role, reusing the local Founder test account for approval.

Do not directly edit production documents. Do not attempt to write `userProfiles` from the browser console; Firestore rules intentionally deny client writes.

### Founder test account

Use the existing Founder account only in the Auth Emulator, with its matching local `admins/{uid}` marker. The marker must be present in the Firestore Emulator and contain `active: true` and the exact Founder email. Never create or edit an admin marker in production for this test.

### Administrator identity and authority

A separate Administrator account uses an active `admins/{uid}` marker whose `email` matches the signed-in Firebase email and whose `accessLevel` is `administrator`. The designated Founder account remains identified separately by the Founder email plus its active marker. An Administrator receives the organisation-record workspace, but cannot open Founder Control, approve members, or grant/revoke Administrator access.

Founder-only callable Functions `listAdministrators` and `setAdministratorAccess` manage the separate marker. Granting access requires an already-approved active member profile. Revocation deactivates the marker and preserves the member profile. The browser cannot write admin markers directly.

The new role and provisioning source must still be exercised with synthetic accounts in the Auth, Firestore and Functions emulators. Do not create or edit production administrator markers for testing.

## Test cases and expected results

| ID | Test | Expected result | Status |
|---|---|---|---|
| RT-01 | Founder signs in using local emulator | Founder workspace opens; Founder Control is visible | Not run |
| RT-02 | Pending member signs in | Member access is not granted as active role workspace | Not run |
| RT-03 | Approve Department Director | Profile becomes active with exact role; My Workspace visible | Not run |
| RT-04 | Approve Project Manager | Profile becomes active with exact role; My Workspace visible | Not run |
| RT-05 | Approve Employee | Profile becomes active with exact role; My Workspace visible | Not run |
| RT-06 | Approve HR Manager | Profile becomes active with exact role; My Workspace visible | Not run |
| RT-07 | Approve Finance Manager | Profile becomes active with exact role; My Workspace visible | Not run |
| RT-08 | Approve Viewer | Profile becomes active with exact role; My Workspace visible | Not run |
| RT-09 | Member opens Founder Control URL/view | Founder-only navigation and callable operations remain unavailable | Not run |
| RT-10 | Member attempts to read another member's profile | Firestore denies the read | Not run |
| RT-11 | Member attempts to create/update a profile from client | Firestore denies the write | Not run |
| RT-12 | Member reads project not assigned to their UID | Firestore denies the read | Not run |
| RT-13 | Member reads project whose `teamUids` contains their UID | Read is allowed for active member | Not run |
| RT-14 | Sign out | Firebase session ends and sign-in page appears | Not run |
| RT-15 | Separate Administrator login | Administrator workspace opens; Founder Control and membership approval are unavailable | Not run |
| RT-16 | Administrator attempts Founder-only member approval or administrator grant/revoke | Callable Functions reject the request | Not run |
| RT-17 | Founder grants Administrator access to an active approved member with verified email | Trusted callable writes an active matching marker and audit event | Not run |
| RT-18 | Founder revokes Administrator access | Marker becomes inactive; member profile remains active and unchanged | Not run |
| RT-19 | Inactive Administrator signs in | Administrator workspace and organisation-wide data access are denied | Not run |
| RT-20 | Administrator reads a Founder-only task, setting, member profile or audit event | Firestore denies the read | Not run |
| RT-21 | Administrator manages projects, departments and published/unpublished resources | Access is allowed only through the explicit organisation-record rules | Not run |
| RT-22 | Founder attempts to grant Administrator access to an unverified or disabled Auth account | Callable rejects the grant and creates no active admin marker | Not run |

## Permission checks

The current Firestore rules require:

- Active member status and an allowed member role for member access.
- Explicit UID membership in `projects.teamUids` to read a project as a member.
- Active admin marker for organisation-wide administrative reads and writes.
- No client-side writes to `userProfiles`, `admins` or `auditLogs`.

Use emulator logs and the Emulator UI to inspect denials. A hidden button alone is not proof of security; the Firestore Rules and callable Functions must reject unauthorised requests.

## Evidence log

Record date, test account alias (never password), role, expected result, actual result, pass/fail, and any screenshot or emulator log reference. Keep evidence local and synthetic.

| Date | Test ID / role | Result | Evidence / notes |
|---|---|---|---|
| Pending | — | Not run | — |

## Known gaps to carry forward

1. The distinct Administrator identity and Founder-controlled provisioning are implemented in source but still need Functions-emulator and end-to-end verification.
2. The six member-role workspaces are descriptive cards, not operational modules.
3. Role-specific Firestore collections and scoped access policies for HR, Finance, departments and tasks need design and security review before sensitive data is introduced.
4. End-to-end role testing and Firestore Rules verification are still pending.

## Completion rule

Do not mark Stage 4 complete from the existence of this test plan. Stage 4 role verification is complete only after all eight roles have been exercised in the local emulators, permission tests have passed, defects have been fixed, and evidence has been recorded. The Administrator source implementation is not considered complete until its trusted provisioning callables and access boundaries pass emulator tests.
