# How the MIG Cloudflare admin backend works

## The request path

1. A team member signs in through Firebase Authentication. The browser receives a Firebase ID token.
2. The MIG workspace sends an HTTPS POST request to the Cloudflare Worker. It sends the ID token in the `Authorization: Bearer ...` header and the operation data in a JSON `data` object.
3. The Worker checks the request origin, method, content type, and payload size.
4. Firebase Identity Toolkit validates the ID token. The Worker rejects disabled accounts and, for privileged requests, requires a verified email.
5. The Worker uses its server-side service-account credential to read the caller's `admins/{uid}` marker from Firestore. It checks that the marker is active, that its email matches the authenticated account, and that the access level is appropriate.
6. Only after those checks does the Worker perform the requested Firestore operation. The service-account credential is never sent to the browser.
7. For destructive operations, Firestore transactions keep the permission checks, linked-record checks, record deletion, and audit event together.
8. The Worker returns a JSON response. The workspace displays success or a useful error.

## What each credential does

- Firebase ID token: proves which signed-in user is making the request. It is short-lived and sent by the browser.
- Firebase Web API key: identifies the Firebase project for the Identity Toolkit token-validation request. It is public project configuration, not an administrator credential.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: private server-side credential used by the Worker to call Google APIs. It must exist only as a Cloudflare Worker secret. Never commit it, paste it into chat, or put it in frontend code.

## Founder and Administrator boundaries

- Founder authority is verified using the Founder email plus an active matching `admins/{uid}` marker.
- Administrator authority requires an active matching marker with `accessLevel: "administrator"`.
- Department permanent deletion remains Founder-only.
- The existing Firebase callable implementation reserves membership approval/rejection, member role/status/department changes, administrator grants/revocations, and audit-log listing for the Founder. This migration must preserve those restrictions unless the organisation formally changes its policy.

## Current implementation status

The Worker currently exposes:
- `GET /health`
- `POST /api/admin/deleteOrganisationRecord` for projects, departments, and published resources (with the same Founder/Administrator deletion boundaries as the legacy callable).

It does **not** yet expose the remaining legacy callable operations. Do not assume those actions work through Cloudflare until their routes, permission checks, frontend callers, and tests have been added.

## Why Firestore IAM matters

Requests made with a Google service account bypass Firestore Security Rules. That means the Worker must enforce every authorization check correctly. The service account also has database-level data permissions under the standard Firestore data role, so its access can be broader than one collection. Use a dedicated service account, restrict who can deploy the Worker and manage its secrets, and obtain the project owner's approval before enabling production writes.

## How to test safely

Use a non-production Firebase project and test accounts. Test at least:
- no token, expired token, disabled user, and unverified email are rejected;
- an ordinary member and an inactive administrator are rejected;
- active Administrator can delete an eligible project but cannot delete a department;
- Founder can delete an eligible department;
- linked tasks, members, and projects block deletion;
- successful deletion and its audit event commit together;
- failed operations do not leave partial writes.

A successful build or `/health` response only proves that the Worker starts and has configuration. It does not prove that privileged actions are secure or operational.
