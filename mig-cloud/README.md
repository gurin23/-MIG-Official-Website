# MIG Cloud — Foundation

Independent backend foundation for Modern Innovation Group. This first phase adds a small Express API, PostgreSQL connectivity, a Prisma data model, container configuration, and health checks. It does **not** replace the live Firebase integration yet.

## Requirements

- Windows 11
- Docker Desktop with the WSL 2 backend
- Node.js 22 LTS (for local development)

## Start with Docker

1. Copy `.env.example` to `.env`.
2. Generate a strong random password locally and replace both password placeholders. Do not commit `.env`.
3. From this directory run:

   ```powershell
   docker compose up -d --build
   docker compose exec api npx prisma migrate deploy
   ```

4. Check:
   - `http://127.0.0.1:4000/health/live`
   - `http://127.0.0.1:4000/health/ready`
   - `http://127.0.0.1:4000/api/v1/system`

The API is deliberately bound to localhost only. Do not expose port 4000 to the public internet or configure router port-forwarding. Public access will be designed separately with HTTPS, authentication, rate limits, backups, and a secure tunnel/reverse proxy.

## Local development

Install PostgreSQL separately or use the Compose database, then install dependencies and generate the Prisma client:

```powershell
npm install
npx prisma generate
npm run dev
```

For local Node development, set `DATABASE_URL` to a reachable PostgreSQL connection string and set `HOST=127.0.0.1`.

## Data model in this foundation

- Users and account status
- Revocable sessions (token hashes only)
- Departments
- Projects
- Audit events

No default administrator, password, or production credential is created. Authentication endpoints and data migration are intentionally not enabled until the existing MIG roles, account lifecycle, and Firestore data shape have been mapped and tested.

## 8 GB host profile

The Compose profile caps PostgreSQL at 768 MB and the API at 512 MB. These are initial container limits, not performance guarantees. Monitor Windows memory usage before enabling more services.

## Migration safety

- Keep Firebase running while the new backend is developed and tested.
- Back up Firestore data before any migration.
- Build and verify import scripts before switching website reads/writes.
- Do not disable Firebase or delete existing data until parity tests and a rollback plan pass.
