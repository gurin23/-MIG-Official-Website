# MIG Firestore Data Model — Stage 3 Foundation

## Purpose
This document defines the first shared data contract for the Modern Innovation Group workspace. It is a foundation, not a claim that every collection or screen is already live.

## Identity and authority
Firebase Authentication establishes who signed in. It does not establish an MIG job title or permission.

- `admins/{uid}`: trusted administrator marker. The document ID must be the Firebase Authentication UID. Required fields: `active` (boolean), `email` (string, matching the authenticated email). Provision or revoke this document only through a trusted administrative process; never from browser code.
- `userProfiles/{uid}`: private organisation profile keyed by Firebase UID. Suggested fields: `displayName`, `email`, `status`, `role`, `departmentId`, `createdAt`, `updatedAt`. The role and status are assigned by trusted server-side administration, not by the account holder or browser.
- A newly registered account is not automatically an employee, administrator, or approved member. It remains unauthorised for internal organisational data until its profile and membership are approved.

## Initial collections

| Collection | Document ID | Purpose | Initial access |
|---|---|---|---|
| `admins` | Firebase UID | Trusted admin access marker | Owner can read own marker; no client writes |
| `userProfiles` | Firebase UID | Private account and organisation profile | Member reads own; active admin reads; trusted Functions mutate |
| `departments` | Generated ID | Approved organisational units | Admin only |
| `team` | Firebase UID | Approved team directory records | Admin only |
| `projects` | Generated ID | Multidisciplinary project metadata and team assignments | Admin manages; active approved members read only projects listing their UID in `teamUids` |
| `tasks` | Generated ID | Work items and assignments | Admin only initially |
| `resources` | Generated ID | Internal policies and files metadata | Admin only initially |
| `records` | Generated ID | Operational records | Admin only |
| `settings` | Document ID | Platform configuration | Admin only |
| `invitations` | Generated ID | Controlled onboarding invitations | Admin only |
| `auditLogs` | Generated ID | Security-sensitive activity history | Admin reads; trusted Functions append only |
| `publicContent` | Content ID/path | Approved public website content | Published content readable publicly; admin writes |

## Role vocabulary
The planned role vocabulary is `founder`, `admin`, `department_director`, `project_manager`, `employee`, `hr_manager`, `finance_manager`, and `viewer`.

Roles are labels, not sufficient permissions by themselves. Before member access is enabled, each role must map to explicit permissions and resource scope (for example, department membership or project assignment). The browser must never be the authority for those decisions.

## Security rules in this release
- Admin status requires an active `admins/{uid}` marker whose email matches the signed-in Firebase email.
- A signed-in user can read only their own `userProfiles/{uid}` document. Active administrators can read all profiles; profile creation and changes are performed only by trusted Cloud Functions using the Admin SDK.
- Public content is readable only when its document has `published: true`.
- Project documents are readable by active approved members only when their UID is explicitly included in the project `teamUids` array. Project writes remain administrator-only in this integration increment.
- Tasks, finance, HR, procurement, department and other operational records remain admin-only until separate scoped permissions are designed and tested.
- Clients cannot create, update or delete profiles, admin markers or audit records. Trusted Cloud Functions append audit records.
- All other paths are denied by default.
- Do not put service-account JSON, private keys, or other server credentials in the repository or browser.

## Provisioning workflow still required
A trusted process must create the admin marker and approved user profile. This should use a protected server environment (for example, Firebase Admin SDK in a secured Cloud Function or a controlled administrative process). Never let a public registration form write `role: "admin"`, `active: true`, or equivalent authority fields.

## Stage 3 acceptance checks
1. Firestore rules compile and deploy successfully.
2. A signed-in member can read their own profile but cannot read another member's profile.
3. A member cannot create or edit their role, admin marker, projects, tasks, or settings; a member cannot read a project unless their UID is listed in its `teamUids` array.
4. An active administrator with a matching email can manage approved internal collections.
5. An inactive marker, missing marker, or mismatched email does not grant administrator access.
6. Unpublished public content is not readable by unauthenticated users.
7. Unmatched collection paths remain denied.

## Not implemented yet
The initial foundation did not add Cloud Functions, automated invitations, member self-service profile writes, Storage rules, or task-level permissions. Later Stage 4 commits add trusted profile callables, role-specific dashboard foundations, project discipline metadata and scoped project reads. Those require separate implementation and tests before members are granted access.

## Stage 4 addendum — trusted membership administration
The Stage 4 implementation changes profile and audit write authority: client writes to `userProfiles` and `auditLogs` are denied. Trusted Cloud Functions using the Firebase Admin SDK create pending profiles and perform membership changes. Active administrators may read profiles and audit records; members may read only their own profile.

The Founder Control Centre uses server callables for member listing, approval/rejection, operational role assignment, department assignment, status changes, and recent audit history. The ordinary role allowlist excludes `founder` and `admin`; trusted administrator markers remain a separate provisioning process.

See `docs/STAGE-4-FOUNDER-CONTROL-CENTRE.md` for implementation status, limitations, deployment prerequisites, and verification steps. See `docs/MIG-ROLE-AND-PROJECT-MODEL.md` for the multidisciplinary project model and eight-role workspace target.
