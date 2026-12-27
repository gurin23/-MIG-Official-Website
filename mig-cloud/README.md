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

Commerce administration is separate from the internal MIG headquarters administrator system and from ordinary MIG job roles. A valid Firebase login alone does not grant either administrator role.

- **MIG headquarters administrator:** controlled by the headquarters' Firestore-backed administrator identity and its own trusted provisioning workflow.
- **MIG Cloud Founder:** an active `User` record with role `FOUNDER`, linked to a verified Firebase identity.
- **MIG Commerce administrator:** an active `CommerceAdminAppointment` for an active MIG Cloud user. This is the only authority that grants Commerce moderation access.

### Initial administrator setup

Run these commands only in a trusted local environment connected to the intended MIG Cloud database. Never commit UIDs, database credentials or service-account credentials.

1. If the Founder Firebase identity has not yet been linked, configure `DATABASE_URL`, `FIREBASE_PROJECT_ID`, Firebase Admin credentials, `MIG_BOOTSTRAP_FIREBASE_UID` and `MIG_BOOTSTRAP_NAME`. From `mig-cloud`, run `npm run admin:bootstrap`. This creates or links the active MIG Founder identity; it does **not** grant Commerce administrator access.
2. Configure `MIG_COMMERCE_BOOTSTRAP_ACTOR_UID` with the active Founder's Firebase UID and `MIG_COMMERCE_BOOTSTRAP_ADMIN_UID` with the intended administrator's Firebase UID. The optional `MIG_COMMERCE_BOOTSTRAP_REASON` records the reason. Both identities must already be active MIG Cloud users.
3. From `mig-cloud`, run `npm run commerce:bootstrap-admin` once. This creates the first Commerce ADMIN appointment and writes an audit event. It refuses to create a second initial ADMIN if one is already active.
4. Sign in to MIG Commerce with the Firebase account linked to the appointed MIG Cloud user, then open `https://modern-innovation-group.web.app/commerce/admin/`.
5. After the initial appointment, use the Commerce administration page to appoint or revoke further Commerce administrators.

The `admin:bootstrap` and `commerce:bootstrap-admin` commands have different purposes and must not be treated as interchangeable. The Commerce command requires the Founder identity to exist first.

All writes require an approved website origin and a verified Firebase identity. Seller applications and new stores remain pending until separately reviewed. Products are public only when their store and product statuses are ACTIVE.

## V1 order-request boundaries

V1 supports an unpaid request workflow. A mixed cart is split into separate requests per store. Sellers may accept or reject a pending request. Stock is checked and reduced only when a seller accepts. Customers can view their requests and cancel a request while it is pending. The interface clearly states that no payment is collected.

There is no payment processor, wallet, escrow, refund, delivery integration, shipping label or product-image storage service in V1. Do not describe an accepted request as paid or as a completed purchase.

## Database safety

The marketplace migration is additive: it adds seller applications/profiles, store memberships, Commerce administrator appointments and order-request records without dropping MIG membership, department, project or audit data. It also preserves existing store records and creates migration-time seller records for existing sellers. Never reset the hosted database to fix a migration error. Back up the database before future schema changes.
