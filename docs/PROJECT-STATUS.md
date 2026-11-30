# MIG Website — Project Status

Last updated: 30 November 2026

## Implemented in this repository

- Responsive public-facing website for Modern Innovation Group.
- Shared registration and sign-in page.
- Member portal and protected administrator entry page.
- Firebase Web App configuration.
- Email/password, Google and phone/SMS authentication flow.
- Administrator allowlist check using `admins/{uid}` with an active marker.
- Restrictive Firestore rules with default-deny behaviour.
- GitHub Pages deployment workflow.
- Firebase CLI configuration for the `modern-innovation-group` project.
- GitHub Actions workflow to deploy Firestore rules when relevant files change.

## Newly added: Firestore deployment automation

The repository now contains:

- `firebase.json` — points Firebase CLI to `firestore.rules`.
- `.firebaserc` — selects `modern-innovation-group`.
- `.github/workflows/deploy-firestore-rules.yml` — deploys only Firestore rules on relevant pushes to `main`, or by manual workflow dispatch.

**Still required:** create a dedicated Google Cloud service account with Firebase Rules Admin permission, store its JSON key in GitHub Actions as the repository secret `FIREBASE_SERVICE_ACCOUNT_MIG`, and run the workflow once. The secret must never be committed to the repository or shared in chat.

## Not yet implemented or verified

- GitHub Actions deployment has not yet been verified against the live Firebase project.
- Firebase Authentication providers have not been fully tested against the live MIG project.
- The intended administrator UID marker has not been confirmed as provisioned.
- Workspace projects, departments, records and reports remain in browser-local storage; they are not shared or synchronised with Firestore.
- The noticeboard and assistant interface are placeholders.
- Account recovery, member profile management, server-side validation and audit logging are incomplete.
- No full production security or accessibility review has been completed.

## Recommended next milestones

1. Configure the GitHub Actions service-account secret and verify rules deployment.
2. Confirm Firebase Authentication providers and authorised domains.
3. Provision the administrator marker for the correct UID.
4. Test registration, login, Google sign-in, logout and access denial.
5. Design and implement a Firestore-backed data model for projects, departments, records, team and reports.
6. Replace browser-local workspace storage with authenticated cloud operations.
7. Add member profile and noticeboard functionality with explicit access rules.
8. Complete mobile, accessibility, security and recovery testing before launch.

## Security model

A valid Firebase sign-in is necessary but not sufficient for administrator access. The app checks the signed-in user's email and active Firestore admin record. Client users may read only their own admin marker; they cannot create or modify admin markers. Internal collections are restricted to active administrators. Public content must be explicitly published. Do not add service credentials to client-side files.
