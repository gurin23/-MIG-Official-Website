# MIG Role and Project Operating Model

**Organisation:** Modern Innovation Group (MIG)  
**Scope:** Stage 4 frontend integration and Stage 5 security design  
**Status:** Approved target architecture; implementation is incremental

## 1. Operating principle

MIG is a multidisciplinary, project-centred technology organisation. It is not limited to software. People belong to professional departments and contribute to one or more cross-functional projects. A department is a person's professional home; a project is the team assembled to deliver a defined outcome.

One shared MIG platform provides role-specific workspaces. These are experiences within one application, not eight disconnected websites.

## 2. Eight role workspaces

| Role | Primary responsibility | Workspace capabilities |
|---|---|---|
| Founder | Organisation-wide leadership | Strategy, organisation-wide projects, departments, membership oversight, approvals, reports and governance |
| Administrator | Platform and organisational administration | Accounts, access requests, approved role assignment, departments, platform settings, activity and audit monitoring |
| Department Director | Department leadership | Department members, goals, work allocation, departmental projects, resources and progress reports |
| Project Manager | Project delivery | Project plans, cross-functional teams, tasks, milestones, dependencies, risks, resources and project reporting |
| Employee | Individual contribution | Assigned projects and tasks, team collaboration, files, deadlines, progress updates and learning |
| HR Manager | People operations | Recruitment, onboarding, employee directory, training, skills, leave and workforce reporting |
| Finance Manager | Financial operations | Budgets, expenses, procurement, approvals, cost tracking, forecasts and financial reporting |
| Viewer | Read-only access | Approved projects, published reports, authorised documents and announcements |

Founder and Administrator authority must be provisioned through a trusted process. Ordinary member approval may assign only Department Director, Project Manager, Employee, HR Manager, Finance Manager or Viewer. No client-side role label grants authority.

## 3. Professional disciplines

MIG project records support these disciplines:

- Software Engineering: web, mobile, desktop, backend, cloud and infrastructure.
- Artificial Intelligence: machine learning, deep learning, AI agents, computer vision and language systems.
- Hardware and Electronics: circuit design, embedded systems, electronics and physical prototyping.
- Robotics and Automation: robotics, control systems, mechatronics and automation.
- Research and Development: scientific, technical and product research, experiments and validation.
- Cybersecurity: application, network, infrastructure and product security.
- Product and Industrial Design: industrial design, CAD, product experience, prototyping and testing.
- Business and Operations: business development, operations, marketing, legal/compliance, finance and procurement.
- Other / Multidisciplinary: projects whose primary scope spans disciplines or is not yet classified.

These are professional disciplines, not additional account roles. Project teams may include specialists from multiple departments.

## 4. Project data contract

A project record should include:

- `title`, `summary`, `status`;
- `discipline` — primary discipline from the list above;
- `projectType` — currently `cross-functional` by default;
- `ownerUid`, `ownerName`;
- `teamUids` — Firebase UIDs of approved members explicitly assigned to the project;
- `createdAt`, `updatedAt`.

Future project extensions include a project manager UID, participating department IDs, milestones, tasks, deliverables, risk register, budget references and project files. Do not store sensitive financial or HR records in public project metadata.

## 5. Access principles

- Firebase Authentication proves identity; the trusted profile and admin marker determine organisational access.
- Member access requires an active `userProfiles/{uid}` profile and an approved role.
- A member may read a project only when its `teamUids` explicitly contains that member's UID.
- Founder/admin project writes remain restricted in this integration increment.
- Task, finance, HR, procurement and department-specific permissions require separate scoped rules and tests before confidential data is exposed.
- Hiding a menu item is not security. Firestore rules and trusted Cloud Functions must enforce every permission.

## 6. Implementation status

The Stage 4 source now distinguishes Founder authority from a separately provisioned Administrator. Founder-only callable Functions can grant or revoke an `admins/{uid}` marker with `accessLevel: "administrator"`; the marker must match the signed-in email. Administrators receive a separate organisation-record workspace but cannot use Founder Control or member-approval callables. The Founder can manage the separate Administrator directory from Founder Control Centre.

The six member-role dashboards (Department Director, Project Manager, Employee, HR Manager, Finance Manager and Viewer) still contain descriptive module cards rather than complete operational systems. Department-specific access, task workflows, HR and Finance data, and role-scoped project operations require their own trusted backend workflows, security rules and emulator tests. The Administrator provisioning callables and role routing also require emulator and end-to-end verification. Stage 4 remains open until all eight roles are operational and verified.
