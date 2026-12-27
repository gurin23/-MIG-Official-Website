# MIG Cloud — hosted marketplace API

MIG Cloud provides the API behind MIG Commerce. Firebase Authentication verifies customer and seller identities; PostgreSQL stores Commerce accounts, seller applications and profiles, multiple stores, store-team memberships, products, carts and unpaid order requests. Explicit Commerce administrator appointments are separate from internal MIG staff roles.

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
6. Test public catalogue reads, Firebase sign-in, seller applications, multi-store management, team permissions, explicit Commerce administrator appointments, store moderation, product management, customer order requests and seller accept/reject workflows before announcing the marketplace as live.

Do not share service-account JSON, database URLs, passwords, API tokens or Firebase user tokens in ChatGPT or GitHub. Enter secrets only in the hosting provider's secret/environment settings.

## Commerce API

Public:
- `GET /api/v1/commerce/products?q=&category=&limit=`
- `GET /api/v1/commerce/categories`
- `GET /api/v1/commerce/stores`
- `GET /api/v1/commerce/stores/:slug`
- `GET /api/v1/commerce/stores/:slug/products`

Firebase-authenticated customer:
- `GET /api/v1/commerce/account`
- `GET /api/v1/commerce/cart`
- `POST /api/v1/commerce/cart/items`
- `PATCH /api/v1/commerce/cart/items/:id`
- `DELETE /api/v1/commerce/cart/items/:id`
- `POST /api/v1/commerce/orders/requests` — creates one unpaid request per seller represented in the cart.
- `GET /api/v1/commerce/orders/requests`
- `PATCH /api/v1/commerce/orders/requests/:id/cancel` — customers may cancel only pending requests.

Seller:
- `POST /api/v1/commerce/seller/applications`
- `GET /api/v1/commerce/seller/application`
- `GET /api/v1/commerce/seller/stores`
- `POST /api/v1/commerce/seller/stores` — requires an approved SellerProfile; each new store enters review as PENDING.
- `GET /api/v1/commerce/seller/stores/:storeId/products`
- `POST /api/v1/commerce/seller/stores/:storeId/products`
- `PATCH /api/v1/commerce/seller/stores/:storeId/products/:id`
- `DELETE /api/v1/commerce/seller/stores/:storeId/products/:id`
- `GET /api/v1/commerce/seller/stores/:storeId/team`
- `POST /api/v1/commerce/seller/stores/:storeId/team`
- `PATCH /api/v1/commerce/seller/stores/:storeId/team/:membershipId`
- `DELETE /api/v1/commerce/seller/stores/:storeId/team/:membershipId`
- `GET /api/v1/commerce/seller/stores/:storeId/orders`
- `PATCH /api/v1/commerce/seller/stores/:storeId/orders/:orderId` — seller accepts or rejects a pending request.

Commerce administration:
- `GET /api/v1/commerce/admin/seller-applications?status=PENDING`
- `PATCH /api/v1/commerce/admin/seller-applications/:id`
- `GET /api/v1/commerce/admin/stores`
- `PATCH /api/v1/commerce/admin/stores/:id`
- `GET /api/v1/commerce/admin/appointments`
- `POST /api/v1/commerce/admin/appointments`
- `DELETE /api/v1/commerce/admin/appointments/:id`

Store access is scoped by an active StoreMembership. OWNER and MANAGER can manage products and order requests; PRODUCT_MANAGER can manage products; ORDER_MANAGER can manage order requests; VIEWER is read-only. Only the OWNER can manage the store team. A user cannot grant the OWNER role through team management.

Commerce administration is separate from internal MIG job roles. An active MIG account receives Commerce privileges only through an active CommerceAdminAppointment. The first ADMIN appointment is bootstrapped once through the protected command below; later appointments are managed by an appointed Commerce ADMIN.

### Initial Commerce administrator

Run this only in a trusted environment with access to the intended MIG Cloud database. Do not place UIDs or database credentials in source control.

1. Confirm the bootstrap actor is the active MIG Founder record and the intended first administrator already has an active MIG account.
2. Set `DATABASE_URL`, `MIG_COMMERCE_BOOTSTRAP_ACTOR_UID` and `MIG_COMMERCE_BOOTSTRAP_ADMIN_UID` in the secure local environment. The optional `MIG_COMMERCE_BOOTSTRAP_REASON` records the reason.
3. From `mig-cloud`, run `npm run commerce:bootstrap-admin` once.
4. After the first appointment, use the Commerce administration page to appoint or revoke further Commerce administrators. Internal MIG roles do not grant ongoing Commerce access.

All writes require an approved website origin and a verified Firebase identity. Seller applications and new stores remain pending until separately reviewed. Products are public only when their store and product statuses are ACTIVE.

## V1 order-request boundaries

V1 supports an unpaid request workflow. A mixed cart is split into separate requests per store. Sellers may accept or reject a pending request. Stock is checked and reduced only when a seller accepts. Customers can view their requests and cancel a request while it is pending. The interface clearly states that no payment is collected.

There is no payment processor, wallet, escrow, refund, delivery integration, shipping label or product-image storage service in V1. Do not describe an accepted request as paid or as a completed purchase.

## Database safety

The marketplace migration is additive: it adds seller applications/profiles, store memberships, Commerce administrator appointments and order-request records without dropping MIG membership, department, project or audit data. It also preserves existing store records and creates migration-time seller records for existing sellers. Never reset the hosted database to fix a migration error. Back up the database before future schema changes.
