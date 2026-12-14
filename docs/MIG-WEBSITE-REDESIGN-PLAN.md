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

## Current change
The redesign/mig-modern-foundation branch introduces the first shared visual layer and applies it to the public site, sign-in page, member portal, administrator console and main workspace. This is a foundation, not a claim that the full redesign or role workflow audit is complete.
