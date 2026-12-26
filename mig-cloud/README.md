# MIG Cloud — hosted marketplace API

MIG Cloud provides the API behind MIG Commerce. Firebase Authentication verifies customer and seller identities; PostgreSQL stores commerce accounts, seller stores, products and carts. MIG staff roles remain separate from customer/seller accounts.

## Local development

- Node.js 22–24
- Docker Desktop with WSL 2
- A Firebase Admin service identity for project `modern-innovation-group`

Copy `.env.example` to `.env`, configure the database password and Firebase Admin credentials, then start the local stack with Docker Compose. Keep the local API bound to `127.0.0.1:4000`.

## Hosted deployment

The repository includes a Render Blueprint at `/render.yaml`. It creates the MIG Cloud API as a Docker web service. The current Blueprint uses Render's free web-service plan, which can sleep after inactivity; it is for an early test environment, not an always-on production guarantee.

1. Create a PostgreSQL project on Neon and copy its pooled or standard connection string. Keep the password private.
2. Connect this GitHub repository to Render and deploy the Blueprint from the repository root.
3. In the Render service environment, set:
   - `DATABASE_URL`: the Neon PostgreSQL connection string, including SSL requirements.
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete Firebase Admin service-account JSON as a secret environment variable. Never commit it or paste it into chat.
   - `FIREBASE_PROJECT_ID`: `modern-innovation-group`.
   - `CORS_ORIGINS`: `https://modern-innovation-group.web.app`.
   - `HOST`: `0.0.0.0`.
4. Wait for the `/health/ready` check to pass. The container runs only the committed Prisma migrations before starting the API.
5. Copy the exact Render HTTPS service URL into `commerce/config.js` as `MIG_CLOUD_API_BASE_URL`, commit that change, and redeploy the static website.
6. Test public product/category/store reads, Firebase sign-in, seller applications, store moderation, seller product management and cart operations before announcing the marketplace as live.

Do not share service-account JSON, database URLs, passwords, API tokens or Firebase user tokens in ChatGPT or GitHub. Enter secrets only in the hosting provider's secret/environment settings.

## Commerce API

Public:
- `GET /api/v1/commerce/products?q=&category=&limit=`
- `GET /api/v1/commerce/categories`
- `GET /api/v1/commerce/stores`
- `GET /api/v1/commerce/stores/:slug`
- `GET /api/v1/commerce/stores/:slug/products`

Firebase-authenticated:
- `GET /api/v1/commerce/account`
- `POST /api/v1/commerce/stores` — submit a seller store application.
- `GET /api/v1/commerce/seller/store`
- `GET /api/v1/commerce/seller/products`
- `POST /api/v1/commerce/seller/products`
- `PATCH /api/v1/commerce/seller/products/:id`
- `DELETE /api/v1/commerce/seller/products/:id`
- `GET /api/v1/commerce/cart`
- `POST /api/v1/commerce/cart/items`
- `PATCH /api/v1/commerce/cart/items/:id`
- `DELETE /api/v1/commerce/cart/items/:id`

Founder/Administrator:
- `GET /api/v1/commerce/admin/stores`
- `PATCH /api/v1/commerce/admin/stores/:id` — approve, reject or suspend a store.

All writes require an approved website origin and a verified Firebase identity. Store applications remain pending until an authorised MIG administrator approves them. Products are public only when their store is active and the product is active.

## Not yet enabled

There is no payment processor, checkout/order workflow, refunds, delivery integration or product-image storage service in this release. The storefront does not pretend those functions are available. Cart operations are persisted in PostgreSQL, but payment and order placement remain disabled until those integrations are implemented and tested.

## Database safety

The marketplace migration is additive: it creates new commerce tables and does not drop or rewrite existing MIG membership, department, project or audit tables. Never reset the hosted database to fix a migration error. Back up the database before future schema changes.
