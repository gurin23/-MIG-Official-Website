-- Firebase Authentication becomes the identity provider.
-- Keep legacy sessions and password hashes intact for rollback/audit; new Firebase users have no password hash.
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "firebase_uid" VARCHAR(128);
CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users"("firebase_uid");
