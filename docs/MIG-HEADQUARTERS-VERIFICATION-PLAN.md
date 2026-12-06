# MIG Headquarters — Verification Plan

This checklist distinguishes source-level implementation from verified behaviour. Use Firebase Emulator Suite and synthetic accounts first. Do not test destructive actions against production records.

## Account fixtures

Create separate test identities for:
- Founder with the designated Founder email and matching active admin marker.
- Active Administrator with a matching active administrator marker.
- Department Director with an active approved profile and department assignment.
- Project Manager with an active approved profile and one explicitly assigned project.
- Employee with an active approved profile and assigned tasks.
- HR Manager and Finance Manager with synthetic records only.
- Viewer with read-only access.
- Pending member, suspended member and ordinary unauthorised account.

Never use one account to represent multiple roles during an access-control test.

## Required test groups

### Identity and routing
- Signed-out users cannot enter protected workspace views.
- Pending and suspended profiles do not receive active-member access.
- Each approved role is routed to the correct workspace.
- Founder and Administrator remain distinct.
- A client-side role label cannot grant privileges.

### Group structure
- Only authorised users can create or change departments and subsidiaries.
- A department director cannot manage another department.
- A subsidiary manager cannot read unrelated subsidiary-private data.
- Parent-group reports expose only approved aggregate data.
- Deactivation/archive behaviour is reversible where intended.

### Projects and operations
- Assigned members can read only their permitted projects.
- Unassigned members cannot read project details by guessing document IDs.
- Task assignment, status updates and due dates follow role policy.
- Linked records prevent unsafe permanent deletion.
- Privileged mutations produce audit events.

### Confidential modules
- HR records are unavailable to ordinary employees and unrelated managers.
- Finance records are available only to explicitly authorised finance roles and group approvers.
- Viewers cannot create, update or delete records.
- Document classification is enforced by backend rules, not just hidden links.

### Integrations
- A product integration can access only its documented endpoints and fields.
- Invalid, expired or revoked credentials are rejected.
- Integration requests are validated, rate-limited and audited.
- No integration can read HR, Finance or unrelated business-unit records without explicit scope.

## Release gate

A module may be marked complete only after:
1. Firestore Rules or Worker authorization tests pass.
2. Emulator integration tests pass.
3. Synthetic-account browser tests pass on desktop and mobile.
4. Error, empty and loading states are verified.
5. Audit behaviour is verified for privileged changes.
6. The project owner approves production deployment.

A Cloudflare preview or successful syntax/build check is useful evidence, but is not a production security certification.
