# MIG Digital Headquarters — Target Architecture

**Organisation:** Modern Innovation Group (MIG)  
**Product:** Internal organisational headquarters  
**Operating model:** Hybrid group structure  
**Status:** Target architecture; implementation is staged and must be verified before production use.

## 1. Product boundary

The MIG Digital Headquarters is an internal platform for approved founders, administrators, managers, employees and authorised viewers. It is not a customer portal.

Customers use separate product or subsidiary platforms. Those platforms may exchange specifically approved information with the headquarters through authenticated, documented integrations. Customer accounts, payment credentials and customer-facing transactions must not be placed in the internal headquarters by default.

## 2. Organisational model

MIG uses a hybrid group structure:

- **Group leadership** sets direction, group policies and oversight.
- **Group departments** provide shared capabilities such as People/HR, Finance, Technology, Operations, Legal & Compliance, Research and Communications.
- **Subsidiaries and business units** operate their own products, teams and day-to-day plans within group policy.
- **Projects** may be cross-functional and include members from multiple departments or business units.

A department is a professional or functional home. A subsidiary is a business unit. A project is a time-bound or outcome-based body of work. These are different concepts and must not be represented as interchangeable records.

## 3. Main headquarters areas

| Area | Purpose | Initial access |
|---|---|---|
| Executive Office | Group overview, priorities, approvals and oversight | Founder; explicitly authorised group leaders |
| People & Membership | Applications, member directory, onboarding and role assignments | Founder; scoped HR access after implementation |
| Departments | Department directory, leadership, membership and goals | Founder; scoped department leaders after implementation |
| Subsidiaries | Business-unit directory, leadership, products and group relationship | Founder; authorised group leaders |
| Projects & Products | Portfolio, ownership, teams, milestones and delivery status | Founder/admin; assigned project members for permitted views |
| Operations | Tasks, calendar, dependencies and delivery updates | Scoped by role and assignment |
| Finance & Resources | Budgets, expenses, approvals and resource allocation | Finance-authorised users only |
| Documents & Knowledge | Policies, agreements, decisions, procedures and archive | Access based on document classification |
| Communications | Announcements and internal conversations | Approved members, with private-room membership checks |
| Reports & Governance | Performance summaries, audit history and compliance evidence | Founder and explicitly authorised readers |

These are target capabilities. A navigation item or mock dashboard is not evidence that its workflow or permissions are implemented.

## 4. Roles and authority

The current role model is:

- **Founder:** group-wide authority and governance.
- **Administrator:** limited platform/organisation administration; not automatically Founder.
- **Department Director:** manages one or more assigned departments.
- **Project Manager:** coordinates assigned projects.
- **Employee:** performs assigned work.
- **HR Manager:** handles authorised people operations.
- **Finance Manager:** handles authorised financial operations.
- **Viewer:** read-only access to explicitly approved information.

Every permission must be enforced by Firestore Security Rules or a trusted server operation. Hiding a button is not an access-control mechanism. Founder-only actions must remain Founder-only unless a separately approved policy changes them.

## 5. Data model boundaries

Proposed core collections and relationships:

- `userProfiles/{uid}`: identity reference, approved role, status and department assignment.
- `departments/{departmentId}`: functional department, director UID and status.
- `subsidiaries/{subsidiaryId}`: legal/operating identity, parent group, leaders, status and approved metadata.
- `projects/{projectId}`: project ownership, discipline, participating departments, assigned member UIDs, status and dates.
- `tasks/{taskId}`: project reference, assignees, due date, status and creator.
- `documents/{documentId}`: metadata, classification, owner and secure file reference.
- `auditLogs/{eventId}`: append-only record of privileged changes.
- `integrationClients/{clientId}`: server-managed integration identity and permitted scopes; never expose secrets to browsers.

The collection names above are a target proposal, not a claim that every collection currently exists. Before adding a collection, define its fields, ownership, read/write matrix, retention rules and emulator tests.

## 6. External product integrations

A product platform must not receive broad access to the headquarters database. Each integration should have:

1. A distinct server-side identity.
2. A narrow list of allowed operations and data fields.
3. Authentication and credential rotation.
4. Request validation, rate limits and audit events.
5. No direct access to HR, finance, private documents or unrelated subsidiaries.
6. A documented owner, purpose and revocation procedure.

The browser must never contain service-account keys or integration secrets.

## 7. Technical architecture

- **Workspace frontend:** existing static HTML, CSS and JavaScript application.
- **Firebase Authentication:** verifies user identity.
- **Firestore:** stores approved organisational records under restrictive rules.
- **Cloudflare Worker:** trusted server-side gateway for operations deliberately migrated from Firebase Functions.
- **GitHub:** source control, review and automated validation.
- **Cloudflare preview deployments:** safe branch-level testing; not production approval.

Service-account access bypasses Firestore Security Rules. Therefore, every Worker operation must perform its own authorization checks, and its service-account IAM scope must be reviewed before production writes are enabled.

## 8. Delivery sequence

1. **Foundation:** agree on organisational boundaries, navigation, role matrix and data contracts.
2. **Identity and access:** verify sign-in, pending/active membership, role routing and Founder/Administrator separation.
3. **Group structure:** implement departments and subsidiaries with scoped leadership and membership.
4. **Delivery operations:** implement projects, tasks, milestones and calendar with assignment-based access.
5. **People and finance:** implement separate HR and Finance workflows with strict confidentiality.
6. **Knowledge and governance:** implement document classification, audit history and reporting.
7. **Integrations:** connect separate product platforms through narrow server-to-server contracts.
8. **Release verification:** emulator tests, synthetic-account end-to-end tests, mobile/accessibility checks and owner-approved deployment.

## 9. Completion criteria

The headquarters is not complete until each visible workflow has a real persistence path, server/rules-enforced permissions, meaningful loading/empty/error states, audit coverage where appropriate, automated tests, and a verified end-to-end test using the intended role. Placeholder cards, local-only data and successful static builds do not count as completed operations.
