# MIG — Modern Innovation Group

**Building technology. Creating solutions. Shaping the future.**

The official website and early administration workspace for Modern Innovation Group, an emerging global technology organisation.

## Repository

- Repository: https://github.com/gurin23/-MIG-Official-Website
- Public website (after enabling GitHub Pages): https://gurin23.github.io/-MIG-Official-Website/
- Previous repository retained as an archive: https://github.com/gurin23/My-MIG

## Structure

- `index.html` — responsive public website.
- `platform/index.html` — administrator sign-in and workspace interface.
- `firebase-config.js` — Firebase Web App configuration placeholders.
- `firebase-auth.js` — email/password, Google and phone OTP authentication.
- `firestore.rules` — restrictive Firestore security rules.
- `docs/PROJECT-STATUS.md` — implementation status and known limitations.
- `.github/workflows/pages.yml` — GitHub Pages deployment workflow.

## Run locally

From the repository root:

```bash
python -m http.server 8000
```

Open http://localhost:8000.

The site uses static HTML, CSS and JavaScript. No npm install or build step is currently required.

## GitHub Pages

In the repository, open **Settings → Pages** and select **GitHub Actions** as the build and deployment source. The workflow deploys on pushes to `main`.

## Firebase setup

1. Create or select the Firebase project for MIG and register one Web App.
2. Replace the placeholders in `firebase-config.js` with that Web App's configuration.
3. In Firebase Authentication, enable Email/Password, Google and Phone providers.
4. Add the deployed website host to Firebase Authentication's authorised domains.
5. Create the Firestore database and deploy `firestore.rules`.
6. Sign in once using an intended administrator identity. The access-denied screen shows that account's UID.
7. In Firestore, create `admins/{UID}` and set the boolean field `active` to `true`.

Authentication does not automatically grant administrator permissions. Admin records must be provisioned through a trusted administrative process. Never put service-account keys or private credentials in this repository.

Phone sign-in uses SMS and reCAPTCHA. SMS availability, quotas and billing depend on Firebase configuration and current project limits.

## Important implementation status

The administrator sign-in gate is designed to verify an active Firestore admin marker before showing the workspace. The workspace's existing project/department/record data layer is still browser-local storage. It is **not yet synchronised with Firestore** and should not be used for confidential records or treated as a multi-user cloud system. Cloud data operations, audit logging and server-side validation remain future implementation work.

## Development principles

- Keep the public identity global and technology-focused.
- Preserve working history in the previous repository.
- Never grant administrator permissions based only on client-side state.
- Prefer verifiable working features over placeholder claims.
- Test authentication and Firestore rules before handling internal information.

**MIG — Modern Innovation Group**  
*The beginning of something bigger.*
