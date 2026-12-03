# MIG Stage 4 — Safe Production Release Runbook

## Purpose

Stage 4 changes authentication-adjacent membership workflows, Firestore permissions and the unified workspace. These components must be released together in a controlled order.

## Required release order

1. Validate the Cloud Functions source and dependencies.
2. Deploy the trusted Cloud Functions.
3. Deploy Firestore rules that deny browser-side profile and audit writes.
4. Deploy the matching workspace frontend that calls those Functions.
5. Run the post-deployment checks in the Stage 4 acceptance checklist.

The release workflow is manual and requires the exact confirmation string `RELEASE-MIG-STAGE4`. It deploys Functions first. If Functions deployment fails because billing, APIs or permissions are unavailable, the job stops before rules and Hosting are deployed.

## Current deployment constraints

- Firebase project: `modern-innovation-group`.
- Functions region: `europe-west1`.
- The existing Spark/free-plan decision has been respected. Cloud Functions deployment may require a billing-enabled plan and Google Cloud APIs.
- A trusted project owner and trusted adult must review any billing change. Do not enable paid billing merely to make the workflow pass.
- The GitHub Actions secret `FIREBASE_SERVICE_ACCOUNT_MIG` must contain a valid service-account credential with least-privilege deployment permissions. Never commit or paste its value.
- No production data migration or deletion is part of this release.

## Workflow responsibilities

- `deploy-mig-functions.yml`: manual Functions-only deployment for controlled backend maintenance.
- `deploy-firestore-rules.yml`: manual rules-only deployment. Use only after confirming compatible trusted Functions are already deployed.
- `deploy-mig-website.yml`: Firebase Hosting deployment. Workspace/backend/rules-only changes are excluded from automatic Hosting deployment.
- `pages.yml`: GitHub Pages deployment. Workspace/backend/rules-only changes are excluded from automatic Pages deployment; run it manually only after the coordinated release is verified.
- `release-mig-stage4.yml`: coordinated Firebase production release in Functions → Firestore Rules → Firebase Hosting order. GitHub Pages is then deployed manually as the final static mirror.

## Post-release verification

Use synthetic test accounts and confirm:

- Founder can sign in and open Founder Control Centre.
- A new account can create a pending profile through `createMyPendingProfile`.
- Founder can approve/reject members and change allowed operational roles/departments/status through callable Functions.
- A non-Founder cannot invoke privileged callables.
- A member cannot read another member's profile or an unassigned project.
- A member can read only projects explicitly assigned to their UID.
- Audit events are written by trusted Functions and cannot be forged or changed by clients.
- Sign-out, mobile navigation and public pages continue to work.

## Known completion gaps

The current member-role dashboards are presentation shells, not complete operational workspaces. A separate Administrator identity/workspace and Founder-controlled grant/revoke callables are now implemented in source, but still require Functions-emulator and end-to-end verification. Department Director, Project Manager, Employee, HR Manager, Finance Manager and Viewer require their own scoped data workflows and server-enforced permissions. Administrator access is intentionally excluded from member profiles, audit history, tasks, settings and other Founder-only internal collections. Do not expose confidential HR or finance data until the corresponding rules and callable-function tests exist.

Stage 4 must remain open until those workspaces are implemented and tested, Functions are deployed, and the full role acceptance suite passes.

## Production state recorded 3 December 2026

The PR #9 merge successfully deployed Firebase Hosting and Firestore Rules. The Cloud Functions workflow on that merge completed validation only; it did not deploy the callable backend. Therefore the production workspace's callable onboarding and Founder membership operations remain unverified until Functions are deployed. Keep the strict client-write rules in place.

PR #10 and PR #11 are merged. The coordinated release controls are now in the repository, and the Founder project/department/resource edit and archive/restore controls are in source. PR #11's workspace changes have not been automatically deployed to Firebase Hosting or GitHub Pages; this is intentional. Run the coordinated release only after the Firebase project owner has approved a viable Functions deployment path.


## Administrator source update — 3 December 2026

PR #13 adds a separate Administrator marker and workspace. A grant requires an active approved member with an enabled Auth account and verified email. Only the designated Founder can list, grant, revoke or restore Administrator access through callable Functions. The Administrator can manage projects, departments and public content, but cannot read member profiles, audit history, tasks, settings or other Founder-only internal collections.

The Firestore Rules emulator suite now covers active, inactive and legacy admin markers and passed 14 tests. Cloud Functions syntax validation and workspace syntax checks passed. Dedicated Functions-emulator integration tests and production deployment remain outstanding. PR #13 is merged to source but has not been deployed to production.


## Permanent register deletion

The audited delete callable is available in the Stage 4 source branch for projects, departments and resources. It is restricted to active Founder or Administrator markers. Project deletion is blocked while linked task records exist. Department deletion is blocked while any member profile still references the department. Successful deletions write an immutable audit event through the Admin SDK. Keep the existing archive/unpublish controls for reversible removal; use permanent deletion only after an explicit confirmation. Do not expose these buttons in production until the Functions-emulator integration tests pass and the coordinated Functions → rules → Hosting release has completed.


## Automatic deployment path filter

README-only, documentation, workspace, backend and Firestore Rules changes must not trigger the standalone Hosting or Pages workflows. Keep `README.md` listed in `paths-ignore` alongside `workspace/**`, `functions/**`, `firestore.rules`, `tests/**`, `docs/**` and `.github/workflows/**`. The coordinated Stage 4 release remains the only approved route for deploying Functions, then rules, then the matching workspace. Keep the permanent-delete UI feature flag disabled until the callable is deployed and verified.
