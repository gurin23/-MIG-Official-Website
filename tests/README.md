# MIG Stage 4 emulator tests

These tests are isolated from the production Firebase project.

## Run locally

From the repository root, install the test and Functions dependencies:

```bash
npm install --prefix tests
npm install --prefix functions
npm install --global firebase-tools
firebase emulators:exec --only auth,firestore,functions --project demo-mig-stage4 "npm --prefix tests test"
```

The test runner executes files sequentially because the Firestore Rules suite clears the emulator database between cases. The callable integration suite then creates its own synthetic Auth users and Firestore fixtures.

The integration tests verify permission boundaries, explicit deletion confirmation, linked-record safeguards and audit events. They must never be pointed at a production Firebase project.
