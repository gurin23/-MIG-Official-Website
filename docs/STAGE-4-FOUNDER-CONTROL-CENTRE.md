# Stage 4 — Founder Control Centre

## Status
**IN PROGRESS — planning and secure foundation.**

Stage 4 begins after the Stage 3 Firebase foundation was verified. Its purpose is to give the Founder a controlled interface for organisational onboarding and administration without weakening the security model.

## Stage 4 outcome
A Founder Control Centre inside the unified MIG Workspace. The Founder can review onboarding requests, approve or reject them, assign an approved role and department, change a member's status, and review an audit history.

The control centre is not a separate application. It must use the existing MIG workspace shell, shared design system, Firebase Authentication identity, and server-enforced permissions.

## Scope

### 4.1 Identity and onboarding
- Establish a trusted onboarding path for newly registered accounts.
- A new account starts as **pending** and receives no internal operational access.
- Create or update the private `userProfiles/{uid}` record through trusted server-side code only.
- Store the minimum profile fields needed for review: UID, display name, email, status, requested role (if any), assigned role, department ID, created timestamp, and updated timestamp.
- Never accept a role, active flag, or approval status as authoritative merely because it came from a browser form.

### 4.2 Founder Control Centre
- Show a summary of pending requests and current approved members.
- Provide a member directory with search and status filters.
- Open a member detail view before making a decision.
- Approve or reject pending requests.
- Assign only approved role values: `admin`, `department_director`, `project_manager`, `employee`, `hr_manager`, `finance_manager`, or `viewer`.
- Assign a department only from an existing approved department record.
- Suspend or reactivate an account's organisational membership.
- Keep the Founder-only authority to grant or revoke administrator status separate from ordinary role assignment.

### 4.3 Audit and accountability
- Record each approval, rejection, role change, department change, suspension, and reactivation.
- Each audit record must identify the actor UID, target UID, action, timestamp, and relevant before/after values.
- Audit records are append-only from the client perspective.
- Do not expose private member information to non-administrators.

### 4.4 Security and reliability
- Use Firebase Cloud Functions with the Firebase Admin SDK for privileged operations.
- Callable functions must verify the caller's authenticated identity and trusted administrator marker on the server.
- Validate every input server-side, including role allowlists and department existence.
- Use transactions or equivalent atomic operations for profile changes and audit records.
- Apply Firebase App Check where supported and configure rate limits/abuse protections.
- Keep service-account credentials and server secrets out of browser code, GitHub commits, and chat.
- Preserve default-deny Firestore rules. Do not make client writes to admin markers, profiles, invitations, or audit logs public.
- Test unauthorised, unauthenticated, inactive-admin, mismatched-email, and invalid-role cases before production use.

## Proposed data contract

### `userProfiles/{uid}`
- `uid`: Firebase Authentication UID
- `displayName`: string
- `email`: string
- `status`: `pending` | `active` | `rejected` | `suspended`
- `role`: one approved role value; absent until assigned
- `departmentId`: existing department ID or null
- `createdAt`, `updatedAt`: server timestamps
- `reviewedAt`: server timestamp when reviewed
- `reviewedBy`: reviewer UID

### `auditLogs/{eventId}`
- `actorUid`: administrator UID
- `targetUid`: affected account UID
- `action`: allowlisted action name
- `before`, `after`: minimal relevant state snapshots
- `createdAt`: server timestamp

### `admins/{uid}`
This remains a trusted authority marker. It is never written by browser code. Granting or revoking this marker is a separate, tightly controlled Founder-only operation and must not be conflated with assigning the `admin` profile role.

## Implementation sequence
1. **Stage 4A — Secure backend design:** choose and configure the Cloud Functions runtime, define callable operations, validate caller authority, and write automated security tests.
2. **Stage 4B — Pending onboarding:** connect registration to a trusted pending-profile creation path. Registration alone must not grant organisational access.
3. **Stage 4C — Founder interface:** add a Founder-only Control Centre view to the existing workspace shell, backed by server-verified data and actions.
4. **Stage 4D — Role and department administration:** implement allowlisted role assignment, department assignment, status changes, and a separate Founder-only administrator-marker workflow.
5. **Stage 4E — Verification:** run positive and negative security tests, confirm audit events, check mobile layout and accessibility, then deploy.

## Explicit exclusions
- No public self-approval or self-assigned roles.
- No client-side creation or modification of `admins/{uid}`.
- No broadening Firestore rules to allow all signed-in users to read internal collections.
- No fake members, sample requests, placeholder activity, or fabricated metrics.
- No automated email invitations until a trusted delivery provider and its secrets are configured securely.
- No claim of production readiness until security tests and deployment checks pass.

## Acceptance criteria
- A new registration cannot access internal MIG data by default.
- Only an authenticated, active administrator can open the Control Centre.
- The server independently verifies administrator authority for every privileged action.
- Invalid roles, unknown departments, and attempts to grant Founder authority are rejected.
- Approval/rejection and membership changes produce audit records.
- A non-admin cannot list profiles, read another member's private profile, or invoke privileged operations.
- An inactive or mismatched admin marker cannot invoke privileged operations.
- The interface displays real records only and clearly handles empty states.
- Existing public website and sign-in routes continue to work.
