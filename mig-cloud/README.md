# MIG Cloud — Member authentication preview

Independent backend for Modern Innovation Group. This increment adds a pending membership application flow, secure password hashing, server-side sessions, role-scoped approval and audit records. It does **not** replace the live Firebase website yet.

## Requirements
- Windows 11
- Docker Desktop with WSL 2
- Node.js 22 LTS for local development

## Start locally
1. Copy `.env.example` to `.env`.
2. Generate a strong random database password and set it in `.env`. Never commit `.env`.
3. From this directory:
   ```powershell
   docker compose up -d --build
   docker compose exec api npx prisma migrate deploy
   ```
4. Confirm `/health/live`, `/health/ready`, and `/api/v1/system` respond on localhost.

## One-time Founder bootstrap
Only after the database is running and the migration is applied, set these variables in the current PowerShell session:
```powershell
$env:MIG_BOOTSTRAP_EMAIL="your-founder-email"
$env:MIG_BOOTSTRAP_NAME="Founder name"
$env:MIG_BOOTSTRAP_PASSWORD="a-unique-password-of-at-least-12-characters"
npm run admin:bootstrap
Remove-Item Env:MIG_BOOTSTRAP_PASSWORD
Remove-Item Env:MIG_BOOTSTRAP_EMAIL
Remove-Item Env:MIG_BOOTSTRAP_NAME
```
The script refuses to create a second Founder or overwrite an existing account. Do not put bootstrap credentials in GitHub, source files, screenshots, or chat messages.

## API preview
- `POST /api/v1/auth/register`: creates a PENDING application; never assigns privileged roles.
- `POST /api/v1/auth/login`: creates an HttpOnly session cookie only for ACTIVE accounts.
- `GET /api/v1/auth/me`: returns the current authenticated account.
- `POST /api/v1/auth/logout`: revokes the current session.
- `GET /api/v1/admin/membership-applications`: Founder/Administrator only.
- `PATCH /api/v1/admin/membership-applications/:id`: approve or reject; approval may assign only Department Director, Project Manager, Employee, HR Manager, Finance Manager or Viewer.

Passwords are hashed with bcrypt. Raw session tokens are never stored; only SHA-256 hashes are persisted. Sessions are revocable and expire after seven days. Browser sessions use HttpOnly cookies. Production requires HTTPS and the exact website origin in `CORS_ORIGINS`.

## Important release gates
- This API is still local-only. Do not expose port 4000 or configure router port forwarding.
- Do not switch the live website to this API until Docker runtime tests, registration/login/approval end-to-end tests, backup/restore checks and HTTPS tunnel configuration pass.
- The existing Firebase authentication and data remain unchanged during this preview. Existing Firebase accounts are not automatically migrated; a deliberate password-reset/account-linking plan is required.
- Email verification and password reset delivery are not implemented yet. Do not treat a submitted email address as verified.
- Do not collect unnecessary personal information from applicants. Limit application access to authorised MIG administrators.
- Back up the database before applying production migrations.
