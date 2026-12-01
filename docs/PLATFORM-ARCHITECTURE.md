# MIG Platform Architecture

## Purpose
Modern Innovation Group (MIG) uses one global design system and one application architecture. Each signed-in person receives a workspace determined by their verified role and permissions.

## Current implementation baseline
- Public website: `index.html`
- Authentication page: `platform/index.html` and `platform/auth.js`
- Member workspace: `member/index.html`
- Administration workspace: `admin/index.html`
- Firebase browser configuration: `firebase-config.js`
- Firebase authentication integration: `firebase-auth.js`
- Firestore security rules: `firestore.rules`

The current pages are static HTML/JavaScript. This architecture pass adds shared foundations; it does not yet migrate the pages into a single-page application or claim that role-based backend enforcement is complete.

## Target structure

```text
/
├── index.html                  # Public website
├── platform/                   # Sign in, registration, recovery
├── workspaces/
│   ├── founder/                # Founder workspace
│   ├── admin/                  # Administration workspace
│   ├── director/               # Department director workspace
│   ├── manager/                # Project manager workspace
│   ├── employee/               # Employee workspace
│   ├── hr/                     # Human resources workspace
│   ├── finance/                # Finance workspace
│   └── viewer/                 # Read-only workspace
├── shared/
│   ├── css/design-system.css   # Shared tokens and primitives
│   └── js/
│       ├── routes.js           # Canonical route registry
│       └── components.js       # Shared accessible UI helpers
├── admin/                      # Existing workspace during migration
├── member/                     # Existing workspace during migration
├── docs/                       # Product and technical documentation
├── firebase-config.js
├── firebase-auth.js
├── firestore.rules
└── firebase.json
```

The existing `admin/` and `member/` routes remain in place during migration to avoid breaking current links. The target `workspaces/` routes will be introduced incrementally.

## Route registry
The shared route registry defines canonical paths and the role groups allowed to request each workspace. This is navigation metadata only. It is not an authorization boundary.

## Design system
All pages should consume shared colour, typography, spacing, radius, elevation, focus and motion tokens. Components must be responsive, keyboard accessible, and respect reduced-motion preferences. Hover-only interactions must have equivalent focus and touch states.

## Role model
Initial role vocabulary:
- `founder`
- `admin`
- `department_director`
- `project_manager`
- `employee`
- `hr_manager`
- `finance_manager`
- `viewer`

A user may have scoped permissions in addition to a role. Department and project access must be checked against membership and resource scope.

## Security principles
1. Firebase Authentication establishes identity, not organisational authority.
2. Role assignments must be written only by trusted server-side code or a controlled administrative process.
3. Firestore and Storage security rules enforce access on every request.
4. Hiding a page or button in the browser never grants or denies data access by itself.
5. Admin bootstrap must be explicit and auditable; no client may self-promote.
6. Audit sensitive changes such as role assignments, employee status, financial approvals and security settings.
7. Never put service-account credentials or private keys in browser code or this repository.

## Migration sequence
1. Shared architecture, route registry and design tokens.
2. Firebase data model and security review.
3. Employee identity, invitation and verified role assignment.
4. Role-specific workspaces and scoped navigation.
5. Projects, tasks, records, communication, finance and reporting.
6. Tests, backup/restore and production hardening.

## Stage 2 acceptance criteria
- Shared design-system stylesheet is loaded by all existing website areas.
- One canonical route registry exists.
- Shared UI helpers are available without replacing existing pages.
- Existing public URLs continue to work.
- No demo records are introduced.


## Stage 3 — Firebase backend foundation
The Stage 3 baseline is documented in `docs/FIRESTORE-DATA-MODEL.md`. Firestore rules establish private user profiles, trusted admin markers, published public content, admin-only operational collections, and default-deny behaviour. Member-scoped access is intentionally deferred until membership, role and resource-scope records can be enforced and tested.

## Stage 3 — Firebase foundation verification record
**Status: VERIFIED for the Stage 3 foundation scope.**

Verification recorded on 1 December 2026:
- Firestore rules deployment workflow completed successfully (GitHub Actions run 12).
- The founder account was provisioned through the trusted Firebase Console process using its Authentication UID as the `admins/{uid}` document ID.
- The admin marker contains `active: true` and the matching authenticated email.
- The founder signed in to MIG Workspace and the application displayed the Administrator role.
- Stage 3 data-model and security-baseline documentation is committed in `docs/FIRESTORE-DATA-MODEL.md`.

**Scope note:** This verifies the deployed rules foundation and founder administrator sign-in path. It does not claim that every negative-access test in the Stage 3 acceptance list has been independently executed, nor that member-scoped permissions, automated onboarding, Cloud Functions, Storage rules, or role-specific workspaces are implemented. Those remain future work. The Founder Control Centre and employee approval interface are Stage 4 work and are intentionally excluded from Stage 3.

## Stage 4 — Founder Control Centre
Stage 4 source implementation is in `functions/` and the Founder-only view in `workspace/`. The callable backend owns profile creation and membership changes; Firestore client rules deny profile and audit writes. The member directory supports approval/rejection, operational role and department assignment, suspension/reactivation, search/filter, and recent audit history.

**Status: implemented in source; Cloud Functions deployment and security verification remain pending.** The Functions deployment workflow is manual. Billing-plan, API, IAM, emulator/security testing, and deployment requirements are tracked in `docs/STAGE-4-FOUNDER-CONTROL-CENTRE.md`.
