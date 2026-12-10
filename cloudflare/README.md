# MIG Cloudflare backend

The production Worker is the backend entry point for the MIG website. Firebase Authentication remains the sign-in provider and Firestore remains the existing database. This implementation removes the Worker’s dependency on undeployed Firebase callable functions for the supported deletion operation.

## Current supported route

- `GET /health` — reports service identity and whether required configuration is present. It never returns secret values.
- `POST /api/admin/deleteOrganisationRecord` — authenticates the Firebase user, checks the active Founder/Administrator marker in Firestore, applies the Founder-only department deletion rule, checks linked records in a Firestore transaction, and commits the deletion with an audit event.\n- `POST /api/admin/listAdministrators` — Founder-only read of the separate Administrator register.\n- `POST /api/admin/setAdministratorAccess` — Founder-only appointment and revocation. It requires an active approved member, a matching enabled Firebase Authentication account with verified email, and a non-Founder target. The access marker and audit event are committed together in Firestore.

The existing frontend already calls this route and expects the Firebase callable response shape `{ "data": ... }`; no frontend route change is needed for this operation.

Membership approval/rejection, ordinary role/status/department changes, and audit-log listing are not exposed by this Worker yet. They must not be pointed at placeholder routes or treated as migrated. Administrator appointment is a separate Founder-only operation and does not give the Administrator membership approval, role assignment, or Founder powers.

## Required Cloudflare configuration

In the Cloudflare dashboard, open the `mig-official-website` Worker and configure:

1. A secret named `FIREBASE_SERVICE_ACCOUNT_JSON` containing the complete JSON key for a dedicated Google service account.
2. The non-secret `FIREBASE_WEB_API_KEY` variable is defined in `wrangler.toml` and is the public Firebase Web API key used by the existing web app.

Never place the service-account JSON or private key in GitHub, `wrangler.toml`, frontend files, screenshots, or chat. Do not use the GitHub Actions secret as a substitute for a Cloudflare Worker secret.

## Google Cloud permissions and security review

The Worker uses the service account to call the Firestore REST API. The service account must have Firestore data access in project `modern-innovation-group` and permission to look up Firebase Authentication users for eligibility checks (for example, the narrowly scoped Firebase Authentication user-read permission supported by the project IAM configuration). The OAuth token requests the Firestore Datastore and Identity Toolkit scopes. Google’s standard Firestore data role is database-wide rather than collection-scoped; it can access more data than this Worker route needs. Therefore:

- Use a dedicated service account that is not used by other applications.
- Grant only the minimum Firestore data role needed; do not grant Owner, Editor, Firebase Admin, or service-account key administration roles to the runtime identity.
- Understand that the Worker enforces the application-level Founder/Administrator checks because service-account Firestore requests bypass Firestore Security Rules.
- Restrict who can edit/deploy the Worker and who can view or rotate its secrets.
- Rotate the key immediately if it is exposed.
- Do not configure this secret or enable production writes until the project owner has reviewed the database-wide permission trade-off and approved the credential setup.

The Worker verifies Firebase ID tokens by asking Firebase Authentication's Identity Toolkit to validate the token. It then independently checks the caller's active `admins/{uid}` marker and email before allowing a privileged operation. CORS is not treated as an authorization control.

## Deployment

The repository-root `wrangler.toml` points Wrangler at `cloudflare/worker.js`. In the existing Cloudflare Workers & Pages Git integration, keep the production branch set to `main` and deploy command set to:

```sh
npx wrangler deploy
```

This branch is a proposed change. Review and merge it only after the code checks pass and the project owner approves the service-account permission model. Configure the Worker secret in Cloudflare before expecting the admin deletion route to work.

## Smoke tests

Check the health endpoint:

```sh
curl https://<your-worker-host>/health
```

Before production use, test with non-production records and test accounts:

- unauthenticated request is rejected;
- ordinary member request is rejected;
- inactive administrator request is rejected;
- Founder can appoint only an active approved member whose verified Firebase email matches the member profile;\n- ordinary members, Administrators, disabled accounts, unverified accounts, mismatched emails, and the Founder account cannot be appointed through this route;\n- Founder can revoke an existing Administrator appointment, and revocation leaves ordinary membership unchanged;\n- Administrator appointment and revocation each write an audit event;\n- active Administrator can delete an eligible project;
- Administrator cannot delete a department;
- Founder can delete an eligible department;
- linked tasks, assigned members, or linked projects prevent deletion;
- every successful deletion creates an audit event in the same Firestore transaction.

A green health endpoint is not proof that privileged operations have passed these tests.
