# MIG clean rebuild release checklist

## Public website
- [ ] Verify the homepage at desktop and mobile widths.
- [ ] Verify all section anchors and the mobile navigation menu.
- [ ] Verify published department summaries load from Firestore.
- [ ] Verify the empty and unavailable directory states.
- [ ] Verify registration and login links reach the existing platform.

## Workspace access
- [ ] Verify signed-out users are sent to the sign-in page.
- [ ] Verify the Founder account opens the Founder workspace.
- [ ] Verify each operational role sees only its authorised navigation.
- [ ] Verify each sidebar destination opens its own page and active state.
- [ ] Verify profile, settings and sign-out routes.
- [ ] Verify suspended accounts remain blocked with their existing notice.

## Role workflows
- [ ] Department Director: department information, scoped members, projects, tasks and resources.
- [ ] Project Manager: assigned projects, project details, team and task centre.
- [ ] HR Manager: workforce overview and leave register.
- [ ] Finance Manager: transaction register and budgets.
- [ ] Employee: assigned tasks, projects, deadlines, leave requests, department, resources and chat.
- [ ] Viewer: published organisation information, resources and announcements.
- [ ] Administrator: approved organisation, project and resource management.

## Security and release
- [ ] Run Firestore rules and callable integration tests against emulators only.
- [ ] Verify production reads/writes using authorised test accounts.
- [ ] Confirm no role boundary or Firestore security rule was weakened.
- [ ] Complete browser QA before merge.
- [ ] Deploy only after explicit production-release approval.
- [ ] Confirm the public site and workspace after deployment.
- [ ] Keep production accounts and records intact throughout the rebuild.

This checklist is a release gate. A checked CI run does not replace role-by-role browser QA.
