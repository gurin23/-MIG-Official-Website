-- Align the status index with the current Prisma schema.
-- The initial migration created a status-only index; the schema now expects
-- status + created_at for stable pending-member listing and pagination.
DROP INDEX IF EXISTS "users_status_idx";
CREATE INDEX "users_status_created_at_idx" ON "users"("status", "created_at");
