CREATE TYPE "UserRole" AS ENUM ('FOUNDER', 'ADMINISTRATOR', 'DEPARTMENT_DIRECTOR', 'PROJECT_MANAGER', 'EMPLOYEE', 'HR_MANAGER', 'FINANCE_MANAGER', 'VIEWER');

ALTER TABLE "users"
  ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'EMPLOYEE',
  ADD COLUMN "application_reason" VARCHAR(1500),
  ADD COLUMN "preferred_department" VARCHAR(120),
  ADD COLUMN "skills" VARCHAR(1200),
  ADD COLUMN "availability" VARCHAR(80),
  ADD COLUMN "approved_at" TIMESTAMP(3),
  ADD COLUMN "approved_by_id" UUID;

CREATE INDEX "users_role_status_idx" ON "users"("role", "status");
ALTER TABLE "sessions" ALTER COLUMN "token_hash" TYPE VARCHAR(64);
