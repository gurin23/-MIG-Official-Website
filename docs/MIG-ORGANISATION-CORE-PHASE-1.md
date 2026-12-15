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
