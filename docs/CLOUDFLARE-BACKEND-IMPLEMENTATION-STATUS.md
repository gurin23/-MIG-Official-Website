# MIG Platform — Cloudflare backend implementation status

**Repository:** `gurin23/-MIG-Official-Website`  
**Firebase project:** `modern-innovation-group`  
**Implementation branch:** `feat/cloudflare-firestore-admin-backend`  
**Status:** code proposed; not deployed or production-verified.

## What changed in this branch

- Replaced the Cloudflare Worker’s proxy to Firebase callable endpoints with a direct Firestore REST implementation for `deleteOrganisationRecord`.
- The Worker validates Firebase ID tokens through Firebase Authentication's Identity Toolkit endpoint.
- It checks the caller's active `admins/{uid}` marker and matching email.
- Project deletion is available to active Founder/Administrator accounts; department deletion is Founder-only.
- It checks linked tasks, assigned members, and linked projects inside a Firestore transaction before deleting.
- It writes the audit event in the same transaction as the deletion.
- It exposes a health endpoint that reports configuration presence without revealing secrets.
- The existing frontend already calls the Worker route, so no frontend change is needed for this operation.
- Added deployment and secret-configuration instructions.

## Important deployment gate

This Worker requires a dedicated Google service-account JSON key stored as the Cloudflare secret `FIREBASE_SERVICE_ACCOUNT_JSON`. The key must never be committed to GitHub or placed in browser code.

The standard Firestore data role is database-wide, not collection-scoped. Although the Worker only exposes a narrow operation and performs its own authorization checks, a compromised service-account key could access more Firestore data than this route needs. The project owner must review and approve this permission trade-off before configuring the secret or enabling production writes. Do not grant Owner, Editor, Firebase Admin, or service-account key administration permissions to the runtime identity.

The Worker does not require Firebase Cloud Functions or the Cloud Build API for this route. It still relies on Firebase Authentication and Firestore, so those existing services remain in use.

## Not migrated yet

The Worker currently implements only `deleteOrganisationRecord`. Other functions previously listed in the proxy allowlist are not migrated by this branch. Existing frontend Firestore workflows remain as they were. Do not describe all MIG administration as Cloudflare-native until each operation is migrated, tested, and deployed.

## Release sequence

1. Review this branch and the service-account permission model.
2. Run the Cloudflare Worker validation workflow.
3. Configure the dedicated service-account key as a Cloudflare secret only after owner approval.
4. Deploy to a non-production Worker environment and run the positive and negative security tests listed in `cloudflare/README.md`.
5. Confirm Firestore audit events and record safeguards with test records.
6. Merge and deploy production only after the release checks pass.
7. Remove or retire the Firebase Functions deployment workflow only after all required operations have been migrated and the old functions are no longer part of the release path.

