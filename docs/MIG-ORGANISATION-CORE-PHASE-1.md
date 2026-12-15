# MIG Organisation Core — Phase 1

## Purpose
The Founder workspace now includes an Organisation Chart that reads live MIG records and presents the group structure in one place.

## Data sources
- `subsidiaries`: Founder-controlled business-unit register.
- `departments`: canonical department register.
- `userProfiles`: active member role and department assignments.

## What the chart displays
- Registered business units and their operating status.
- Active and archived departments.
- Active leadership roles recorded in member profiles.
- Department Directors matched to departments by `departmentId`.
- Shortcuts to the existing Business Units, Departments and People & Membership management pages.

## Data integrity rules
- No sample records are created.
- No existing account, profile, role, department or business-unit record is changed by opening the chart.
- A Director is associated with a department only when an active profile has role `department_director` and the matching `departmentId`.
- Business-unit-to-department ownership is not inferred because the current data model does not contain that relationship.
- The chart is Founder-only, consistent with the current Firestore read permissions for `subsidiaries` and `userProfiles`.

## Existing operational workflows reused
- Department creation, editing, publishing and archiving remain in the existing Departments page.
- Business-unit registration remains in the existing Founder-only Business Units page.
- Member approval, role assignment and department assignment remain in the existing Founder Control Centre and trusted backend workflows.
- Role and department changes continue to use existing trusted functions and audit logging.

## Scope boundary
This phase provides a live organisational overview and connects it to existing management workflows. It does not add new reporting-line fields, manager appointment types, subsidiaries, or new privileged backend operations. Those require a separately reviewed data model and trusted server-side enforcement.


## Phase 2 — Leadership and reporting register

The Founder workspace now includes a dedicated Leadership Directory.

### Appointment records
- The Founder can select an active member from the verified member directory.
- Each appointment records a formal title, responsibilities, optional department, optional business unit, and optional reporting manager.
- The app validates that the selected member and reporting manager are active.
- Department and business-unit references are checked against current Firestore records.
- Self-reporting and reporting cycles are rejected before saving.
- The register is backed by the existing Founder-only `records` collection using the `leadership_directory` section; no new public collection or broad Firestore rule is introduced.

### Security and scope
- These records are governance metadata, not authentication roles.
- Recording a title does not grant administrator access, change a member's application role, or expand their Firestore permissions.
- Platform access remains governed by the existing Founder-controlled membership and administrator appointment workflows.
- No sample appointments or reporting lines are inserted.
- Historical appointment records are retained; the current UI is append-only and does not yet provide end-date, amendment, or revocation controls.

### Next governance work
1. Add trusted backend controls for appointment changes and revocation.
2. Add a first-class department-to-business-unit ownership field with migration and validation.
3. Add approval requests with explicit submitter, reviewer, decision, timestamps and audit history.
4. Add a visual reporting tree based only on verified, current appointment records.


## Phase 3 — Verified leadership reporting tree

The Founder Organisation Chart now includes a visual reporting tree built from the Leadership Directory.

### Inclusion rules
- Only records in the leadership_directory section with appointmentType: formal_leadership and status: active are considered.
- The appointed member must still have an active userProfiles record.
- A reporting edge is nested only when the manager also has a current formal appointment in the register.
- If a manager is an active member but has no current formal appointment, the app shows the reporting reference without inventing a manager node.
- Legacy or incomplete cycles are surfaced separately with a warning instead of being silently presented as a valid hierarchy.

### Security and scope
- The reporting tree is read-only and Founder-only, using the same records and profile access already used by the Founder Organisation Chart.
- It does not create or modify appointments, profiles, application roles, administrator markers or Firestore permissions.
- The tree is a visual view of recorded governance metadata, not an access-control hierarchy.


## Phase 4 — Leadership appointment amendment and revocation

The Founder Leadership Directory now supports controlled amendment and revocation of formal appointments.

### Amendment
- The Founder can amend the appointment title, responsibilities, reporting manager, department and business unit.
- The backend verifies the signed-in Firebase identity, verified email, active Founder administrator marker and appointment type/status.
- The appointed member and any selected reporting manager must have active membership profiles.
- Department and business-unit references are checked against current records.
- Duplicate active appointments, self-reporting and reporting cycles are rejected by the backend.

### Revocation
- Revocation requires a recorded reason.
- The appointment is marked as revoked; it is not deleted.
- The original appointment identity and details remain available for historical review.
- Revocation does not suspend the member, change their application role or alter administrator access.

### Audit integrity
- Each amendment or revocation and its audit event are committed together in one Firestore transaction.
- Audit events include the actor, target member, appointment ID, action, timestamp, reason where applicable, and before/after snapshots.
- The client cannot write audit events directly. The operation uses the existing authenticated Cloudflare backend and service-account Firestore access.
- Only the verified Founder with an active Founder marker can use this endpoint.
- Audit history is displayed within each appointment card and remains available in the Founder Audit Logs.

### Scope boundary
These governance records do not grant platform permissions and do not replace membership role management. No Firestore rules were broadened and no member profile, application role or administrator marker is changed by appointment amendment or revocation.


## Phase 5 — Department operating register

The department register now supports structured operating information in addition to a name and public purpose:
- Optional short department code.
- Mandate and authority statement.
- Core responsibilities.
- Initial objectives and priorities.
- The same structured summary is synchronised to the published organisation directory.
- Archive and restore preserve the operating metadata.
- Editing loads the canonical department record first, with the public directory as a compatibility fallback.

Department records remain distinct from access control. This work does not appoint a Director, change member roles, grant platform permissions, or alter Firestore security rules. Leadership appointments and membership authority continue through their existing Founder-controlled workflows.


## Phase 6 — Department staff allocation and reporting

### Staff allocation
- Active Administrators can assign ordinary active members to an active department through the trusted Cloudflare backend.
- The assignment operation changes only the member's department reference; it does not grant a role or administrator access.
- Only the Founder can change the department scope of an existing Department Director.
- The callable returns a limited member directory and does not expose personal email addresses or private profile fields.
- Department changes are written to the existing membership audit log.

### Department reporting
- Department Directors can submit periodic reports covering objectives, completed work, pending work, blockers and support required.
- Reports are stamped with the Director's verified profile and department by the trusted Cloudflare backend; the browser cannot choose another department or submit as another member.
- Directors can read reports only for their assigned department. The Founder can read reports across the organisation.
- Reports are append-only in this phase; edits and deletion are not exposed.
- Firestore rules enforce the same department boundary independently of the user interface.

### Scope boundary
This release adds staff-to-department allocation and read-only department oversight reporting. It does not yet connect formal leadership appointment amendments/revocations to platform role changes, nor does it give Directors authority to alter project ownership, task assignments or staff roles.


## Phase 7 — Formal Department Director appointment integration

- The Founder can explicitly activate Department Director platform access while recording a formal leadership appointment.
- The trusted Cloudflare backend validates the active member, active department, reporting manager, business-unit reference and Founder marker.
- The member's prior role and department are stored with the appointment for safe restoration.
- The formal appointment record, member role/department update and audit event are committed in one Firestore transaction.
- A department can have only one active Director through this appointment workflow; active Administrator accounts are protected from conversion.
- Amending the department on an integrated appointment updates the member's department assignment in the same transaction.
- Revocation restores the prior role and department only if the member profile still matches the active Director appointment. If another authorised change has altered that profile, revocation is blocked for manual reconciliation rather than overwriting newer work.
- Legacy formal leadership records remain governance-only unless the Founder creates a new integrated Director appointment. They are not silently converted into platform access.
