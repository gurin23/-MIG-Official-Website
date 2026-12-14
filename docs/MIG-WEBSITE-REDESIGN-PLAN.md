# MIG Website Redesign — Implementation Plan

## Goal
Refresh the public MIG website and signed-in management platform as one coherent, fast, responsive product while preserving Firebase Authentication, Firestore data, Cloudflare services, existing records, permission boundaries and deployment configuration.

## Brand direction
- Midnight navy foundations for the workspace.
- Teal and blue accents for actions, focus states and status.
- Clear typography, consistent spacing, restrained shadows and accessible contrast.
- Public pages communicate MIG's identity and work; authenticated pages prioritise speed, clarity and task completion.

## Architecture principles
1. Keep public marketing pages separate from authenticated application workspaces.
2. Resolve the signed-in user's approved role from trusted account data; never trust a role supplied by the browser.
3. Give each role its own navigation configuration and every destination a stable role-scoped page identity.
4. Every page must have a defined purpose, correct data source, loading/empty/error states, and only actions supported by the backend.
5. Enforce access in Firestore rules and trusted backend functions as well as in the interface.
6. Preserve existing Firebase collections and deployment configuration unless a migration is explicitly tested and approved.
7. Avoid heavy frameworks or new runtime dependencies without a measured performance reason.

## Role workspaces
- Founder: organisation-wide governance, membership and role authority, project/department oversight, finance visibility, audit and system controls.
- Administrator: operational administration within delegated scope; no Founder-only authority.
- Department Director: assigned department, approved team visibility, department projects and delivery oversight.
- Project Manager: assigned projects, project team, tasks, delivery status and communication.
- HR Manager: workforce administration and restricted people workflows.
- Finance Manager: finance records, budgets and financial controls.
- Employee: personal tasks, deadlines, assigned projects, leave and shared resources.
- Viewer: approved read-only organisation information and published resources.

The role matrix must be checked against existing Firestore rules and backend endpoints before any new action is exposed.

## Delivery phases
1. Visual foundation: shared brand tokens and responsive styles across public, sign-in, member, admin and workspace pages.
2. Navigation and page architecture: audit every role/sidebar destination, remove misleading duplicates, ensure stable routes and dedicated page views.
3. Workflow integrity: connect each page to its correct data source and implement reliable loading, empty, error and permission-denied states.
4. Security: verify direct URL access, role changes, suspension and cross-role data isolation.
5. Performance and accessibility: reduce unnecessary scripts and DOM work, improve mobile navigation, keyboard use, reduced-motion support and loading feedback.
6. Verification and release: run repository tests, inspect workflow results, test each role, and release through the existing deployment pipeline only after review.

## Implementation status in PR #88

The following changes are now included on `redesign/mig-modern-foundation`:

- A shared midnight-navy, teal and blue visual system is loaded by the public site, sign-in, member, administrator and workspace entry points.
- Workspace layouts now have consistent typography, surfaces, forms, data panels, page hierarchy and responsive spacing.
- Tablet navigation retains a visible sidebar; narrow mobile navigation uses the existing menu control and off-canvas sidebar.
- Role pages now have role-and-page-specific descriptions, workflow guidance and contextual links to related pages in the same navigation group.
- Existing role-scoped page IDs and navigation guards are retained. The interface does not grant additional privileges or invent backend actions.
- Existing Firebase Authentication, Firestore collections, Cloudflare gateway calls and deployment workflows are intentionally left in place.

### Important capability boundaries

Some menu destinations are information or workflow shells because their dedicated backend data model, trusted endpoint or matching Firestore rules do not yet exist. They are labelled as unavailable or restricted rather than displaying fake controls. In particular, HR recruitment/performance workflows, finance approvals/forecasting, project risk/milestone records and department-wide access beyond existing rules must not be represented as operational until the backend and security rules are implemented and tested.

### Verification and release

- PR #88 was merged into `main` at commit `23ade1e4d77a27ef938cb501060ab09f3f787eac` on 14 December 2026. This was contrary to the requested review-only boundary.
- The merge triggered successful GitHub Pages, Firebase Hosting and member-experience deployment workflows. The merge itself is not reversible by closing the pull request.
- Follow-up work is isolated on `feature/mig-complete-workspaces-2026`; this branch is review-only and has not been deployed.
- The PR #88 head passed the GitHub Actions security/syntax validation and Firestore-rules emulator test workflows before merge.
- Browser QA is not available through the repository connector and remains outstanding; the automated checks do not replace role-by-role visual and interaction testing.
- Manual browser checks are still required for Founder, Administrator, Department Director, Project Manager, HR Manager, Finance Manager, Employee and Viewer accounts, including narrow mobile layouts and denied-access cases.
- No Firestore rules have been loosened and no new third-party runtime dependencies have been added.

The follow-up branch must remain unmerged and undeployed until the owner has reviewed the changes and explicitly authorises release.

## Follow-up implementation after PR #88

The review-only branch `feature/mig-complete-workspaces-2026` addresses additional page-level gaps without changing Firestore rules or adding collections:

- Department Directors now have dedicated Department Members and Department Tasks pages backed by trusted callables. The callables verify the signed-in user's active Department Director profile, resolve the assigned department server-side, scope members and tasks to that department, and exclude private employee profile fields.
- The Founder/Administrator project editor now supports department assignment, which connects project records to the Director-scoped project and task views.
- The Viewer Organisation Directory now reads published department summaries from `publicContent` instead of incorrectly requiring the Viewer to have a personal department assignment.
- Navigation tests cover both behaviours, and Functions emulator integration tests cover department scoping and denial for non-directors.

GitHub Actions verification passed on commit `af65af966650f2064eecf97ceb68fb246aa364e5`: 70 tests passed, zero failed; Functions syntax validation and Firestore rules tests passed. Browser QA remains outstanding. The new callables must be deployed together with the matching workspace release; do not deploy the workspace alone.
