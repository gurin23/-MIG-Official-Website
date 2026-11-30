# MIG Website — Project Status

Last updated: 30 November 2026

## Implemented in this repository

- Responsive public-facing website for Modern Innovation Group.
- Protected administrator entry page.
- Firebase Web App configuration placeholders.
- Email/password, Google and phone/SMS authentication flow.
- Administrator allowlist check using `admins/{uid}` with `active: true`.
- Firestore rules with default-deny behaviour and admin-only internal collections.
- GitHub Pages deployment workflow.

## Not yet implemented or verified

- Firebase configuration has not been populated in this repository.
- Firebase Authentication providers have not been tested against the live MIG Firebase project.
- Firestore rules have not been deployed or emulator-tested.
- Workspace records are not yet synchronised with Firestore.
- No production deployment has been verified.

## Required before launch

1. Populate the Firebase Web App config.
2. Enable the intended providers and authorise the site domain.
3. Deploy and test Firestore rules.
4. Provision the intended administrator UID from a trusted process.
5. Test sign-in, denied access, sign-out and mobile layouts.
6. Migrate workspace records to Firestore before treating the workspace as a shared organisation system.

## Security model

A valid Firebase sign-in is necessary but not sufficient. The app checks for an active admin record in Firestore. Client users may read only their own marker; they cannot create or modify admin markers. Internal collections are restricted to active administrators. Do not add secret service credentials to client-side files.


## Recent website expansion

- Public navigation now includes the MIG ecosystem and proposed organisation functions.
- Added a richer member portal with account identity, noticeboard placeholder and links to the public roadmap.
- The designated administrator email is `ibrahimgurinmuhammad@gmail.com`; admin access still requires a matching active Firestore UID record.
- These pages remain within the same website/domain.
