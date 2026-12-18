# MIG Digital Agency

Standalone agency website source for Modern Innovation Group.

## Local preview

Open `index.html` in a browser, or serve this folder with any static HTTP server.

## Separate Firebase Hosting site

The agency is deployed as a separate Firebase Hosting site in the existing Firebase project `modern-innovation-group`.

- Main site target: `main` → `modern-innovation-group`
- Agency target: `agency` → `mig-digital-agency`
- Agency public directory: `agency/`

The site ID `mig-digital-agency` must first be created in Firebase Console under Hosting. The repository already maps the agency target to that ID in `.firebaserc`.

## GitHub Actions deployment

The workflow `.github/workflows/deploy-mig-agency.yml` deploys only the agency site when files under `agency/` change on `main`. It uses the existing repository Actions secret `FIREBASE_SERVICE_ACCOUNT_MIG`, also used by the main website deployment.

If that secret is missing or expired, a repository administrator must add/renew it in GitHub → Settings → Secrets and variables → Actions. Never commit service-account JSON or other credentials.

The main website workflow explicitly deploys only `hosting:main`; the agency workflow deploys only `hosting:agency`. This keeps the two deployments isolated.

## Custom domain

After the agency Hosting site has been created and deployed, add `agency.modern-innovation-group.com` in Firebase Hosting → agency site → Add custom domain. Apply the DNS records Firebase provides; do not guess DNS records.

## Contact form

The form opens a pre-addressed email draft. It does not store submissions or send email automatically.
