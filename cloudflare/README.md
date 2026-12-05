# Cloudflare Worker gateway for MIG

This Worker is a narrow HTTPS gateway to the existing Firebase callable functions. Firebase Authentication, Firestore, and the Firebase callable functions remain the identity, data, and authorization systems.

## Deployment

The repository-root `wrangler.toml` points Wrangler at `cloudflare/worker.js`. In the existing Cloudflare Workers & Pages Git integration, keep the production branch set to `main` and the deploy command set to:

```sh
npx wrangler deploy
```

Do not set a static asset directory or move the Firebase `functions/` directory. The explicit Wrangler configuration tells Wrangler to deploy only the Worker entry point, avoiding the Pages Functions auto-detection error.

## Routes

- `GET /health` — public, non-sensitive service health.
- `POST /api/admin/{callableName}` — forwards only the allowlisted Firebase callable names listed in `cloudflare/worker.js`.

The browser must send a Firebase ID token as `Authorization: Bearer <token>` and the Firebase callable request body shape `{ "data": ... }`. Only the two production Firebase Hosting origins are allowed by CORS.

## Security boundary

The Worker does not hold a Firebase service-account key and does not bypass Firestore rules. It forwards the caller's Firebase ID token to the existing callable endpoint. The callable function remains responsible for verifying the token and applying its existing Founder/Administrator checks. The Worker allowlist is not an authorization substitute.

Never add service-account private keys, Firebase Admin credentials, or other secrets to this repository or to browser code.

## Deployment prerequisite and current limitation

The Worker can deploy independently. Administrative actions will return `firebase_function_unavailable` until their corresponding Firebase callable functions are deployed to project `modern-innovation-group`. The repository's Firebase Functions source is in `functions/`; Cloudflare does not deploy that directory. If Firebase Functions deployment is blocked by the current Firebase billing/Cloud Build configuration, the gateway will still report healthy but the proxied actions will remain unavailable. Do not weaken Firestore rules to work around this.

## Smoke test

After Cloudflare deploys the Worker and enables its `workers.dev` URL:

```sh
curl https://<your-worker-host>/health
```

Expected response includes `"ok": true` and `"firebaseProject": "modern-innovation-group"`.
