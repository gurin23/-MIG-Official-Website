CREATE TYPE "SellerApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "StoreMembershipRole" AS ENUM ('OWNER', 'MANAGER', 'PRODUCT_MANAGER', 'ORDER_MANAGER', 'VIEWER');
CREATE TYPE "CommerceAdminRole" AS ENUM ('ADMIN', 'MODERATOR');
CREATE TYPE "CommerceOrderStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

ALTER TABLE "commerce_stores" ADD COLUMN "seller_profile_id" UUID;
CREATE INDEX "commerce_stores_seller_profile_id_status_idx" ON "commerce_stores"("seller_profile_id", "status");

CREATE TABLE "seller_applications" (
  "id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "business_name" VARCHAR(160) NOT NULL,
  "business_description" VARCHAR(1500),
  "contact_phone" VARCHAR(32),
  "business_address" VARCHAR(300),
  "status" "SellerApplicationStatus" NOT NULL DEFAULT 'PENDING',
  "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMP(3),
  "reviewed_by_id" UUID,
  CONSTRAINT "seller_applications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "seller_profiles" (
  "id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "business_name" VARCHAR(160) NOT NULL,
  "business_description" VARCHAR(1500),
  "contact_phone" VARCHAR(32),
  "business_address" VARCHAR(300),
  "approved_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "seller_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "store_memberships" (
  "id" UUID NOT NULL,
  "store_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "role" "StoreMembershipRole" NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "store_memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_admin_appointments" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "CommerceAdminRole" NOT NULL DEFAULT 'MODERATOR',
  "appointed_by_id" UUID NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "appointed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  CONSTRAINT "commerce_admin_appointments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_order_requests" (
  "id" UUID NOT NULL,
  "reference" VARCHAR(32) NOT NULL,
  "customer_account_id" UUID NOT NULL,
  "store_id" UUID NOT NULL,
  "status" "CommerceOrderStatus" NOT NULL DEFAULT 'PENDING',
  "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
  "subtotal" DECIMAL(12,2) NOT NULL,
  "customer_message" VARCHAR(1000),
  "seller_response" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3),
  "rejected_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  CONSTRAINT "commerce_order_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_order_request_items" (
  "id" UUID NOT NULL,
  "order_request_id" UUID NOT NULL,
  "product_id" UUID,
  "product_name" VARCHAR(160) NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unit_price" DECIMAL(12,2) NOT NULL,
  "line_total" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "commerce_order_request_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_order_status_history" (
  "id" UUID NOT NULL,
  "order_request_id" UUID NOT NULL,
  "status" "CommerceOrderStatus" NOT NULL,
  "actor_account_id" UUID,
  "note" VARCHAR(1000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_order_status_history_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seller_applications_account_id_key" ON "seller_applications"("account_id");
CREATE INDEX "seller_applications_status_submitted_at_idx" ON "seller_applications"("status", "submitted_at");
CREATE INDEX "seller_applications_reviewed_by_id_reviewed_at_idx" ON "seller_applications"("reviewed_by_id", "reviewed_at");
CREATE UNIQUE INDEX "seller_profiles_account_id_key" ON "seller_profiles"("account_id");
CREATE UNIQUE INDEX "store_memberships_store_id_account_id_key" ON "store_memberships"("store_id", "account_id");
CREATE INDEX "store_memberships_account_id_revoked_at_idx" ON "store_memberships"("account_id", "revoked_at");
CREATE INDEX "store_memberships_store_id_role_revoked_at_idx" ON "store_memberships"("store_id", "role", "revoked_at");
CREATE INDEX "commerce_admin_appointments_user_id_revoked_at_idx" ON "commerce_admin_appointments"("user_id", "revoked_at");
CREATE INDEX "commerce_admin_appointments_appointed_by_id_appointed_at_idx" ON "commerce_admin_appointments"("appointed_by_id", "appointed_at");
CREATE UNIQUE INDEX "commerce_order_requests_reference_key" ON "commerce_order_requests"("reference");
CREATE INDEX "commerce_order_requests_customer_account_id_created_at_idx" ON "commerce_order_requests"("customer_account_id", "created_at");
CREATE INDEX "commerce_order_requests_store_id_status_created_at_idx" ON "commerce_order_requests"("store_id", "status", "created_at");
CREATE INDEX "commerce_order_request_items_order_request_id_idx" ON "commerce_order_request_items"("order_request_id");
CREATE INDEX "commerce_order_request_items_product_id_idx" ON "commerce_order_request_items"("product_id");
CREATE INDEX "commerce_order_status_history_order_request_id_created_at_idx" ON "commerce_order_status_history"("order_request_id", "created_at");
CREATE INDEX "commerce_order_status_history_actor_account_id_created_at_idx" ON "commerce_order_status_history"("actor_account_id", "created_at");

-- Preserve existing seller records while separating applications from approved seller profiles.
WITH ranked AS (
  SELECT s."owner_id", s."name", s."description", s."status", s."created_at", s."updated_at",
         ROW_NUMBER() OVER (
           PARTITION BY s."owner_id"
           ORDER BY CASE s."status" WHEN 'ACTIVE' THEN 0 WHEN 'SUSPENDED' THEN 1 WHEN 'PENDING' THEN 2 ELSE 3 END,
                    s."created_at" ASC
         ) AS rn
  FROM "commerce_stores" s
)
INSERT INTO "seller_applications" (
  "id", "account_id", "business_name", "business_description", "status", "submitted_at", "reviewed_at"
)
SELECT gen_random_uuid(), "owner_id", "name", "description",
       CASE WHEN "status" IN ('ACTIVE', 'SUSPENDED') THEN 'APPROVED'::"SellerApplicationStatus"
            WHEN "status" = 'REJECTED' THEN 'REJECTED'::"SellerApplicationStatus"
            ELSE 'PENDING'::"SellerApplicationStatus" END,
       "created_at",
       CASE WHEN "status" IN ('ACTIVE', 'SUSPENDED', 'REJECTED') THEN "updated_at" ELSE NULL END
FROM ranked WHERE rn = 1;

INSERT INTO "seller_profiles" (
  "id", "account_id", "business_name", "business_description", "approved_at", "created_at", "updated_at"
)
SELECT gen_random_uuid(), a."account_id", a."business_name", a."business_description",
       COALESCE(a."reviewed_at", a."submitted_at"), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "seller_applications" a
WHERE a."status" = 'APPROVED';

UPDATE "commerce_stores" s
SET "seller_profile_id" = p."id"
FROM "seller_profiles" p
WHERE p."account_id" = s."owner_id";

INSERT INTO "store_memberships" (
  "id", "store_id", "account_id", "role", "created_at", "updated_at"
)
SELECT gen_random_uuid(), s."id", s."owner_id", 'OWNER'::"StoreMembershipRole", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "commerce_stores" s
WHERE s."seller_profile_id" IS NOT NULL;

ALTER TABLE "seller_applications"
  ADD CONSTRAINT "seller_applications_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "commerce_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "seller_applications"
  ADD CONSTRAINT "seller_applications_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "seller_profiles"
  ADD CONSTRAINT "seller_profiles_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "commerce_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_stores"
  ADD CONSTRAINT "commerce_stores_seller_profile_id_fkey"
  FOREIGN KEY ("seller_profile_id") REFERENCES "seller_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "store_memberships"
  ADD CONSTRAINT "store_memberships_store_id_fkey"
  FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "store_memberships"
  ADD CONSTRAINT "store_memberships_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "commerce_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_admin_appointments"
  ADD CONSTRAINT "commerce_admin_appointments_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "commerce_admin_appointments"
  ADD CONSTRAINT "commerce_admin_appointments_appointed_by_id_fkey"
  FOREIGN KEY ("appointed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "commerce_order_requests"
  ADD CONSTRAINT "commerce_order_requests_customer_account_id_fkey"
  FOREIGN KEY ("customer_account_id") REFERENCES "commerce_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "commerce_order_requests"
  ADD CONSTRAINT "commerce_order_requests_store_id_fkey"
  FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "commerce_order_request_items"
  ADD CONSTRAINT "commerce_order_request_items_order_request_id_fkey"
  FOREIGN KEY ("order_request_id") REFERENCES "commerce_order_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_order_request_items"
  ADD CONSTRAINT "commerce_order_request_items_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "commerce_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "commerce_order_status_history"
  ADD CONSTRAINT "commerce_order_status_history_order_request_id_fkey"
  FOREIGN KEY ("order_request_id") REFERENCES "commerce_order_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_order_status_history"
  ADD CONSTRAINT "commerce_order_status_history_actor_account_id_fkey"
  FOREIGN KEY ("actor_account_id") REFERENCES "commerce_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
