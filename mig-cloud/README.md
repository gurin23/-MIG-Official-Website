# MIG Cloud — Firebase Authentication integration preview

MIG Cloud is the backend for Modern Innovation Group. Firebase Authentication handles identity and sign-in; MIG Cloud verifies Firebase ID tokens and PostgreSQL controls membership status, roles, approvals and audit records.

## Requirements
- Windows 11
- Docker Desktop with WSL 2
- Node.js 22–24
- A Firebase Admin service identity for the project \`modern-innovation-group\`

## Configure locally
1. Copy \`.env.example\` to \`.env\` and set the database password.
2. Set \`FIREBASE_PROJECT_ID=modern-innovation-group\`.
3. Configure Application Default Credentials for Firebase Admin. In Docker, mount the service-account file read-only and set \`GOOGLE_APPLICATION_CREDENTIALS\` to its container path. Never commit the JSON key, place it in the image, or paste it into chat.
4. Keep the API bound to \`127.0.0.1:4000\`; do not expose the port publicly or configure router port forwarding.

## Start and migrate
From the \`mig-cloud\` directory:
\`\`\`powershell
docker compose up -d --build
docker compose exec api npx prisma migrate deploy
docker compose exec api npx prisma generate
\`\`\`
Check \`/health/live\`, \`/health/ready\`, and \`/api/v1/system\` on localhost.

## One-time Founder identity bootstrap
The Founder must first have a Firebase account with a verified email. Set the UID from the Firebase Console (do not share it in chat):
\`\`\`powershell
$env:MIG_BOOTSTRAP_FIREBASE_UID="YOUR_FIREBASE_UID"
$env:MIG_BOOTSTRAP_NAME="Founder display name"
npm run admin:bootstrap
Remove-Item Env:MIG_BOOTSTRAP_FIREBASE_UID
Remove-Item Env:MIG_BOOTSTRAP_NAME
\`\`\`
The script validates the identity through Firebase Admin, refuses to replace a different Founder, and links only the explicitly supplied Firebase UID. Do not bootstrap from an email match alone.

## API
All authenticated requests use \`Authorization: Bearer <Firebase ID token>\`.
- \`POST /api/v1/auth/register\`: submits a PENDING application for the verified Firebase identity. Body fields: \`fullName\`, \`joinReason\`, \`preferredDepartment\`, \`skills\`, \`availability\`.
- \`GET /api/v1/auth/me\`: returns the MIG membership record and its status.
- \`POST /api/v1/auth/logout\`: identity confirmation endpoint; the browser must call Firebase client \`signOut()\` to sign out.
- \`GET /api/v1/admin/membership-applications\`: Founder/Administrator only.
- \`PATCH /api/v1/admin/membership-applications/:id\`: approve or reject; approval may assign only Department Director, Project Manager, Employee, HR Manager, Finance Manager or Viewer.

Firebase verifies credentials and token validity. PostgreSQL is authoritative for MIG roles and account status. A valid Firebase login does not grant MIG membership or administrative privileges. Email-only matching never grants a role.

## Release gates
- This is a preview, not a production cutover.
- Existing Firebase Auth users are not automatically provisioned or granted roles. Use explicit UID linking and review every privileged account.
- Existing password hashes and session rows are retained for rollback/audit, but the new API does not accept legacy password sessions.
- Do not switch the live website to this API until frontend integration, Firebase token verification, authorization tests, backup/restore, monitoring and HTTPS tunnel checks pass.
- Keep the live Firebase website unchanged until those gates are complete.
