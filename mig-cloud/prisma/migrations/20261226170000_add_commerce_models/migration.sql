CREATE TYPE "CommerceStoreStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED');
CREATE TYPE "CommerceProductStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

CREATE TABLE "commerce_accounts" (
  "id" UUID NOT NULL,
  "firebase_uid" VARCHAR(128) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "display_name" VARCHAR(120),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_stores" (
  "id" UUID NOT NULL,
  "owner_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "slug" VARCHAR(140) NOT NULL,
  "description" VARCHAR(1200),
  "status" "CommerceStoreStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_stores_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_products" (
  "id" UUID NOT NULL,
  "store_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "description" VARCHAR(3000),
  "category" VARCHAR(80) NOT NULL,
  "price" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'NGN',
  "stock" INTEGER NOT NULL DEFAULT 0,
  "image_url" VARCHAR(2048),
  "status" "CommerceProductStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "commerce_cart_items" (
  "id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "commerce_cart_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "commerce_accounts_firebase_uid_key" ON "commerce_accounts"("firebase_uid");
CREATE INDEX "commerce_accounts_email_idx" ON "commerce_accounts"("email");
CREATE UNIQUE INDEX "commerce_stores_slug_key" ON "commerce_stores"("slug");
CREATE INDEX "commerce_stores_owner_id_status_idx" ON "commerce_stores"("owner_id", "status");
CREATE INDEX "commerce_stores_status_created_at_idx" ON "commerce_stores"("status", "created_at");
CREATE UNIQUE INDEX "commerce_products_store_id_slug_key" ON "commerce_products"("store_id", "slug");
CREATE INDEX "commerce_products_status_category_created_at_idx" ON "commerce_products"("status", "category", "created_at");
CREATE INDEX "commerce_products_store_id_status_idx" ON "commerce_products"("store_id", "status");
CREATE UNIQUE INDEX "commerce_cart_items_account_id_product_id_key" ON "commerce_cart_items"("account_id", "product_id");
CREATE INDEX "commerce_cart_items_account_id_created_at_idx" ON "commerce_cart_items"("account_id", "created_at");

ALTER TABLE "commerce_stores" ADD CONSTRAINT "commerce_stores_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "commerce_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_products" ADD CONSTRAINT "commerce_products_store_id_fkey"
  FOREIGN KEY ("store_id") REFERENCES "commerce_stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_cart_items" ADD CONSTRAINT "commerce_cart_items_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "commerce_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "commerce_cart_items" ADD CONSTRAINT "commerce_cart_items_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "commerce_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
