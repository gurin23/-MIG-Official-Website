# Stage 4 — Frontend Integration

**Project:** MIG — Modern Innovation Group  
**Repository:** `gurin23/-MIG-Official-Website`  
**Status:** Implementation integrated; verification still in progress  
**Updated:** 2 December 2026

## Objective

Connect the approved frontend workspace to the existing Firebase backend while preserving the role-based access model and keeping local testing isolated from production services.

## Integrated frontend areas

### 1. Authentication and workspace routing

- The shared authentication page initialises Firebase Authentication and Firestore.
- A signed-in account is checked against its administrator marker before routing.
- The designated, active administrator is routed to the Founder workspace; other signed-in accounts are routed to the member portal.
- When local emulator mode is explicitly enabled, the `emulator=1` query parameter is preserved through the redirect.
- User-facing authentication progress messages use plain-text ellipses to avoid encoding artefacts.

### 2. Founder project register

The Founder Projects view is connected to the Firestore `projects` collection.

- Reads up to 50 project records.
- Creates records with title, summary, status, owner identity and server timestamps.
- Updates project status using the supported values: `proposed`, `active`, `paused`, `completed`, and `archived`.
- Escapes user-supplied text before rendering it into the page.
- Restricts the management interface to accounts that pass the Founder access check.

### 3. Firebase Emulator Suite

Local emulator support is configured for:

| Service | Port |
|---|---:|
| Authentication | 9099 |
| Firestore | 8080 |
| Cloud Functions | 5001 |
| Emulator UI | 4000 |

Emulators are used only on `localhost` or `127.0.0.1` when the page URL includes `?emulator=1`. Hosted sessions continue to use the normal Firebase configuration. The workspace connects to the Auth, Firestore and Functions emulators; the sign-in page connects to Auth and Firestore emulators.

## Additional workspace modules integrated

### 4. Organisation directory
- The Organisation view reads published department records from `publicContent`.
- Founder-only publishing form creates department entries with a title, purpose, publisher UID and server timestamps.
- Empty and error states are displayed without inserting demonstration departments.

### 5. Resource library
- The Resources view reads published resource entries from `publicContent`.
- Founder-only publishing form accepts a title, description and HTTPS link.
- Resource links open in a separate tab with `noopener noreferrer`.
- Only published records are queried by the client; Firestore Rules restrict writes to the active administrator.

### 6. Personal profile settings
- The Settings view allows the signed-in user to update their Firebase Authentication display name.
- The view displays the current sign-in email, provider and account UID.
- Email and password changes are deliberately not exposed in this basic settings form.

## Security boundaries

- The client-side Founder check controls presentation only; it is not the security boundary.
- Firestore Security Rules remain responsible for protecting the `projects` collection and internal data.
- Administrator markers must be provisioned through a trusted administrative process; client code must not create or modify them.
- Emulator mode is opt-in and hostname-restricted. Do not put service-account credentials, passwords or private keys in frontend files.
- No production Firebase deployment or billing change is part of this integration.

## Validation recorded

The following local static checks were reported as successful during implementation:

- `node --check platform/auth.js`
- `node --check workspace/app.js`
- Parsing `firebase.json` as JSON
- `git diff --check` against the current remote baseline
- `git diff --cached --check`

These are syntax and formatting checks only. They do not demonstrate that the browser UI, emulator sign-in, Firestore reads/writes, role routing or responsive layouts work end to end.

## Outstanding verification before Stage 4 can be marked complete

1. Start the Auth, Firestore and Functions emulators and confirm all services boot successfully.
2. Serve the repository locally and open the sign-in page with `?emulator=1`.
3. Verify Founder sign-in routes to the Founder workspace and retains emulator mode.
4. Verify a non-Founder account routes to the member portal and cannot access Founder-only controls.
5. Verify project listing, creation, refresh and status updates against emulator Firestore.
6. Verify unauthorised reads and writes are rejected by Firestore Security Rules.
7. Check desktop and mobile layouts, loading states, empty states and error messages.
8. Record test evidence and resolve any defects.

## Stage gate

**Stage 4 is not yet declared complete.** The frontend integration and local emulator wiring are documented and static checks have passed, but end-to-end emulator and browser verification remains outstanding. Stage 5 (Testing and Security) must not be treated as started or completed by this document. Once the Stage 4 checks above pass, record the evidence and formally close Stage 4 before moving to Stage 5.


## Multidisciplinary, project-centred workspace foundation — 2 December 2026

### Organisational model
MIG is not limited to software development. The project model supports software engineering, artificial intelligence, hardware and electronics, robotics and automation, research and development, cybersecurity, product and industrial design, business and operations, and multidisciplinary projects. Each project records a primary `discipline`, while `projectType: "cross-functional"` and `teamUids` establish the intended cross-discipline collaboration model.

### Role-based workspace experience
The shared workspace now includes a role-specific dashboard view for approved profiles with these assignable roles: Department Director, Project Manager, Employee, HR Manager, Finance Manager and Viewer. Founder and Administrator remain separately trusted roles. Each role view has distinct responsibilities and navigation content while using the same authentication, organisation shell and project system. A member account is routed from the member portal to the shared workspace only after its profile is active and has an assigned role.

### Project assignments
The shared workspace includes a project assignment view for approved members. It queries projects whose `teamUids` array includes the signed-in UID. Project creation now records a primary discipline and initializes the cross-functional team field. The Founder project register remains the organisation-wide management interface.

### Important limits
This is the frontend and data-contract foundation, not a claim that all department tools, task workflows, finance/HR records, team assignment controls, or role-scoped backend permissions are complete. Existing operational Firestore rules remain restrictive. Project team reads and role-specific writes must be implemented and verified in the next security pass before any confidential records are exposed. No production deployment or billing changes are included.


## Floating shell and responsive interaction refinement — 2 December 2026

A first focused UI refinement has been added on the `stage-4-floating-ui-refinement` branch:

- Desktop workspace navigation is presented as a contained floating panel with a clear viewport inset, border, depth and backdrop treatment.
- The workspace header remains available as a floating sticky surface without covering the content region.
- Mobile navigation opens as an inset drawer with a dimmed backdrop; it closes from the backdrop or Escape key, and view navigation closes it consistently.
- A floating back-to-top control appears only after the page has been scrolled, with reduced-motion support.
- Toast notifications are layered above page content and positioned separately from the floating scroll control, including mobile safe-area spacing.
- Focus-visible states and reduced-motion preferences are respected.

This is a visual and interaction foundation only. It does not close Stage 4. Browser testing is still required at desktop, tablet and mobile widths, including long Founder tables, drawer focus/keyboard behaviour, toast overlap and actual device safe areas.
