# MIG Digital Agency

Standalone agency website source for Modern Innovation Group.

## Local preview
Open `index.html in a browser, or serve this folder with any static HTTP server.

## Hosting
This folder is intended to be deployed as a separate Firebase Hosting site so it can use:
`agency.modern-innovation-group.com`

The Firebase Hosting site must first be created in the Firebase Console for project `modern-innovation-group`. Then configure a Hosting target named `agency` and map it to the new site ID:

```bash
firebase target:apply hosting agency YOUR_AGENCY_HOSTING_SITE_ID
```

Add a second hosting entry to the repository's root `firebase.json` with target `agency` and public directory `agency`. Keep the existing default hosting entry unchanged. Deploy only the agency target after domain verification:

```bash
firebase deploy --only hosting:agency
```

Then add `agency.modern-innovation-group.com` as a custom domain in Firebase Hosting and apply the DNS records Firebase provides. Do not guess DNS records or site IDs.

## Contact form
The form opens a pre-addressed email draft. It does not store submissions or send email automatically.
