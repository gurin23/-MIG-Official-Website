# MIG — Modern Innovation Group

**Building technology. Creating solutions. Shaping the future.**

The official website and early administration workspace for Modern Innovation Group, an emerging global technology organisation.

## Repository

- Repository: https://github.com/gurin23/-MIG-Official-Website
- Public website (after enabling GitHub Pages): https://gurin23.github.io/-MIG-Official-Website/
- Previous repository retained as an archive: https://github.com/gurin23/My-MIG

## Structure

- `index.html` — responsive public website.
- `platform/index.html` — shared registration and sign-in page.
- `member/index.html` — member portal on the same website.
- `admin/index.html` — protected administrator workspace on the same website.
- `platform/auth.js` — authentication and role-based routing.
- `firebase-config.js` — Firebase Web App configuration (public client-side metadata).
- `firestore.rules` — restrictive Firestore security rules.
- `firebase.json` and `.firebaserc` — Firebase CLI deployment configuration.
- `.github/workflows/pages.yml` — GitHub Pages deployment workflow.
- `.github/workflows/deploy-firestore-rules.yml` — automated Firestore rules deployment.
- `docs/PROJECT-STATUS.md` — implementation status and known limitations.

## Run locally

From the repository root:

```bash
python -m http.server 8000
```

Open http://localhost:8000.

The site uses static HTML, CSS and JavaScript. No npm install or build step is currently required for the website itself.

## GitHub Pages

In the repository, open **Settings → Pages** and select **GitHub Actions** as the build and deployment source. The website workflow deploys on pushes to `main`.

## Firebase setup

1. Select the Firebase project `modern-innovation-group` and register its Web App.
2. Confirm `firebase-config.js` contains that Web App's configuration.
3. In Firebase Authentication, enable the providers you intend to use and authorise the deployed website host.
4. Create the Firestore database.
5. Deploy the rules using the GitHub Actions setup below.
6. Provision the intended administrator UID through a trusted administrative process.
7. Test registration, sign-in, denied access and sign-out before using the system.

### Automatic Firestore rules deployment

The repository is configured to deploy `firestore.rules` whenever that file (or its Firebase deployment configuration) changes on `main`. You can also start the workflow manually from **Actions → Deploy MIG Firestore Rules → Run workflow**.

One-time setup is required:

1. In Google Cloud Console, select project `modern-innovation-group`.
2. Create a dedicated service account for GitHub Actions. Give it only the permissions needed to deploy Firestore rules: **Firebase Rules Admin** (`roles/firebaserules.admin`) and, if Google authentication reports it is required, **Service Usage Consumer** (`roles/serviceusage.serviceUsageConsumer`).
3. Create a JSON key for that service account and download it. Treat this file as a password: do not commit it, upload it to the repository, or send it in chat.
4. In GitHub, open this repository's **Settings → Secrets and variables → Actions → New repository secret**.
5. Set the secret name to exactly `FIREBASE_SERVICE_ACCOUNT_MIG` and paste the complete JSON key as its value.
6. Save the secret. Then open **Actions → Deploy MIG Firestore Rules** and run the workflow once to verify the connection.

The workflow authenticates using that GitHub secret and deploys only Firestore security rules to the fixed project `modern-innovation-group`. It does not deploy website files or change Authentication settings. If a service-account key is ever exposed, revoke it immediately and create a replacement.

### Designated administrator

The designated administrator email is `ibrahimgurinmuhammad@gmail.com`. After Firebase Authentication is configured, sign in with this account, copy its UID from **Authentication → Users**, then create a Firestore document at `admins/{UID}` with:

- `active`: Boolean `true`
- `email`: String `ibrahimgurinmuhammad@gmail.com`

The document ID must exactly match the Firebase Auth UID. The website requires both the exact email and matching active UID record. An email address alone does not grant administrator access. Clients cannot create or edit admin markers.

Phone sign-in uses SMS and reCAPTCHA. SMS availability, quotas and billing depend on Firebase configuration and current project limits.

## Separate administration systems

MIG has separate internal and customer-facing systems. Their administrator permissions are not interchangeable.

- **MIG Digital Headquarters** is the internal organisation workspace. Its administrator access is governed by the Firestore-backed identity described above.
- **MIG Commerce** is the customer marketplace at `/commerce/`. Its customer accounts use Firebase Authentication, while marketplace data and administrator appointments are stored by MIG Cloud in PostgreSQL.
- **MIG Commerce administrator access** requires an active, explicit Commerce administrator appointment. A headquarters Firestore admin marker or a successful customer sign-in does not grant Commerce administration.

The Commerce administrator console is `https://modern-innovation-group.web.app/commerce/admin/`. The customer account dashboard is `https://modern-innovation-group.web.app/commerce/customer/`. See [MIG Cloud setup and Commerce administrator bootstrap](mig-cloud/README.md#initial-administrator-setup) for the two-step Founder and Commerce administrator provisioning process. Do not manually create a Firestore `admins/{uid}` record to grant Commerce access.

## Important implementation status

The workspace now uses Firestore for the project register, canonical departments and published public content. Founder project, department and resource edit/archive/restore controls are implemented in source. A separate Administrator identity can manage projects, departments and public content without receiving Founder membership or audit authority. Six member-role workspaces remain descriptive shells rather than complete operational modules.

Permanent deletion is implemented in source through a trusted Cloud Function. The callable requires an active Founder or Administrator marker, writes an audit event, checks for linked tasks and project references before deleting projects or departments, and prevents department deletion while member profiles remain assigned. The permanent-delete controls are intentionally hidden in the live workspace until the callable is deployed and verified through the coordinated Stage 4 release.

Production callable onboarding and membership actions are not verified because the trusted Cloud Functions have not been deployed. Do not weaken Firestore rules to bypass this limitation. Full Functions-emulator integration, end-to-end role tests, account recovery, accessibility review and production verification remain outstanding.

## Development principles

- Keep the public identity global and technology-focused.
- Preserve working history in the previous repository.
- Never grant administrator permissions based only on client-side state.
- Never commit service-account keys, passwords or private credentials.
- Prefer verifiable working features over placeholder claims.
- Test authentication and Firestore rules before handling internal information.

**MIG — Modern Innovation Group**  
*The beginning of something bigger.*
