# MIG Deployment Log

This file records verified releases of the MIG Official Website and Digital Headquarters. A successful workflow is recorded only for the components it actually deployed.

## 2026-12-06 — Main branch release

- **Repository:** `gurin23/-MIG-Official-Website`
- **Branch:** `main`
- **Commit deployed by website workflow:** `f78c09942c52613f96a2bbb1baaf386ae3a04775`
- **Firebase Hosting:** successful — [workflow run 47652615065](https://github.com/gurin23/-MIG-Official-Website/actions/runs/47652615065)
- **GitHub Pages:** successful — [workflow run 47652615009](https://github.com/gurin23/-MIG-Official-Website/actions/runs/47652615009)
- **Stage 4 syntax and Firestore/Functions emulator checks:** successful — [workflow run 47652615023](https://github.com/gurin23/-MIG-Official-Website/actions/runs/47652615023)
- **Deployment scope:** the Firebase Hosting workflow is the public website workflow. Its path filters intentionally exclude `workspace/**`, `functions/**`, `firestore.rules`, tests and documentation. Therefore this successful Hosting run does **not** prove that the latest Headquarters workspace, Cloud Functions or Firestore rules were deployed.
- **Production Cloud Functions:** not deployed by this workflow.
- **Coordinated Stage 4 release workflow:** not run; it requires manual dispatch and the exact confirmation input `RELEASE-MIG-STAGE4`, plus the GitHub secret `FIREBASE_SERVICE_ACCOUNT_MIG`.
- **Result:** public website deployment verified; Digital Headquarters production release remains pending.

## Branch promotion audit — 2026-12-06

- PR #48 was merged into `main`.
- PR #49 was merged into `feat/cloudflare-admin-api-phase-2`, not directly into `main`.
- PR #50 was merged into `feat/mig-digital-headquarters-foundation`, not directly into `main`.
- Comparing `main` with `feat/mig-digital-headquarters-foundation` shows 7 commits ahead and 1 behind, with changes to the headquarters architecture documentation, project status, Firestore rules, rules tests and workspace application.
- These stacked changes must be reviewed and promoted to `main` before they can be included in the production Headquarters release.

## Required entry for every future deployment

Add a new dated section after each deployment containing:

- Exact branch and commit SHA.
- Deployment target (Firebase Hosting, GitHub Pages, Firestore Rules, Cloud Functions, or Cloudflare Worker).
- GitHub Actions run URL and final conclusion.
- Components deployed and components intentionally not deployed.
- Verification performed, including role and security tests.
- Known issues, rollback reference, and follow-up work.

Never record a deployment as successful solely because a build or syntax check passed.
