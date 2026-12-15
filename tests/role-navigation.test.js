import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../workspace/app.js", import.meta.url), "utf8");
const workspaceHtml = readFileSync(new URL("../workspace/index.html", import.meta.url), "utf8");
const workerSource = readFileSync(new URL("../cloudflare/worker.js", import.meta.url), "utf8");
const rulesSource = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");

test("Project Manager overview renders live delivery metrics and upcoming dates", () => {
  assert.match(source, /loadProjectManagerOverviewMetrics/);
  assert.match(source, /pmOverviewOpenTasks/);
  assert.match(source, /pmOverviewCompletedTasks/);
  assert.match(source, /pmOverviewBlockedTasks/);
  assert.match(source, /pmOverviewOverdueTasks/);
  assert.match(source, /pmOverviewTimeline/);
  assert.match(source, /projectMilestones/);
  assert.match(source, /projectRisks/);
});

test("project review workflows connect Project Managers, Directors and Founder governance", () => {
  assert.match(source, /createProjectReview/);
  assert.match(source, /loadDepartmentProjectReviews/);
  assert.match(source, /loadFounderProjectReviews/);
  assert.match(source, /submitProjectReviewDecision/);
  assert.match(source, /projectReviews/);
  assert.match(source, /department-reviews/);
  assert.match(workspaceHtml, /founderProjectReviewSection/);
});

test("task workspaces capture priority and immutable progress notes", () => {
  assert.match(source, /priority:form\.elements\.priority\.value/);
  assert.match(source, /taskUpdates/);
  assert.match(source, /Progress note \/ blocker update/);
  assert.match(source, /batch\.set\(updateRef, updateData\)/);
  assert.match(source, /data-workhub-task-update/);
});

test("task workspaces capture priority and immutable progress notes", () => {
  assert.match(source, /priority:form\.elements\.priority\.value/);
  assert.match(source, /taskUpdates/);
  assert.match(source, /Progress note \/ blocker update/);
  assert.match(source, /batch\.set\(updateRef, updateData\)/);
  assert.match(source, /data-workhub-task-update/);
});

test("Project Manager workbench exposes project-scoped milestones and delivery risks", () => {
  assert.match(source, /loadProjectDeliveryRegisters/);
  assert.match(source, /createProjectMilestone/);
  assert.match(source, /createProjectRisk/);
  assert.match(source, /projectMilestones/);
  assert.match(source, /projectRisks/);
  assert.match(source, /data-pm-milestone-status/);
  assert.match(source, /data-pm-risk-status/);
  assert.match(source, /Milestones/);
  assert.match(source, /Delivery risks/);
});

test("project editor captures, validates and persists a structured delivery charter", () => {
  for (const field of ["projectObjective","projectSuccessCriteria","projectStartDate","projectTargetDate"]) {
    assert.match(workspaceHtml, new RegExp('id="' + field + '"'));
    assert.match(source, new RegExp(field));
  }
  assert.match(source, /targetDate < startDate/);
  assert.match(source, /objective,successCriteria,startDate:startDate \|\| "",targetDate:targetDate \|\| ""/);
  assert.match(source, /project\.successCriteria/);
});

test("operational-role sidebar destinations use role-scoped page IDs", () => {
  assert.match(source, /const roleViewId = "view-role-" \+ currentRole \+ "-" \+ name/);
  assert.match(source, /view\.dataset\.rolePageKey = currentRole \+ ":" \+ name/);
  assert.ok(source.includes(`document.querySelector('.role-page-view[data-role="' + currentRole + '"][data-role-view="' + name + '"]')`));
});

test("operational-role navigation never falls back to a shared role page", () => {
  assert.match(source, /let target = !isFounder\s*\? \(document\.getElementById\("view-role-" \+ currentRole \+ "-" \+ name\) \|\| ensureRolePageView\(name\)\)/);
  assert.doesNotMatch(source, /const sharedRoleViews = new Set\(\)/);
});

test("the topbar title follows the selected page heading", () => {
  assert.match(source, /\$\("pageTitle"\)\.textContent = target\.querySelector\("\.page-heading h1"\)/);
});

test("active operational pages have page-specific workflow definitions", () => {
  assert.match(source, /const ROLE_PAGE_EXPERIENCES = \{/);
  for (const key of [
    "department_director:department-information",
    "department_director:department-members",
    "department_director:department-projects",
    "department_director:department-tasks",
    "project_manager:overview",
    "project_manager:my-projects",
    "project_manager:project-details",
    "project_manager:project-team",
    "project_manager:task-centre",
    "employee:overview",
    "employee:my-tasks",
    "employee:my-projects",
    "employee:my-deadlines",
    "employee:my-department",
    "employee:leave-requests",
    "viewer:overview",
    "viewer:organisation"
  ]) {
    assert.ok(source.includes('"' + key + '": {'), "missing page experience: " + key);
  }
});

test("operational overview pages load only their role-appropriate data source", () => {
  assert.match(source, /currentRole === "project_manager" && name === "overview"\) \? "projects"/);
  assert.match(source, /currentRole === "employee" && name === "overview"\) \? "tasks"/);
  assert.match(source, /currentRole === "viewer" && name === "overview"\) \? "resources"/);
});

test("page-specific workflow steps render as a separate section", () => {
  assert.match(source, /How to use this page/);
  assert.match(source, /pageExperience\.steps\.map/);
});


test("each generated operational destination receives its own page workbench identity", () => {
  assert.match(source, /const pageBlueprint = \{ key: currentRole \+ ":" \+ name/);
  assert.match(source, /data-page-blueprint=/);
  assert.match(source, /\(pageExperience \? "" : pageBlueprintPanel\)/);
  assert.match(source, /role-page-blueprint-grid/);
});

test("pages with dedicated experiences do not repeat generic workbench panels", () => {
  assert.match(source, /\(pageExperience \? "" : pageBlueprintPanel\)/);
  assert.match(source, /pageExperience \? "" : '<section class="surface role-workbench-intro"/);
  assert.match(source, /pageExperience \? "" : '<section class="surface role-workbench-boundary"/);
});

test("page workbench distinguishes purpose, live capability and access boundary", () => {
  assert.match(source, /PAGE PURPOSE/);
  assert.match(source, /LIVE CAPABILITY/);
  assert.match(source, /ACCESS BOUNDARY/);
  assert.match(source, /pageBlueprint\.status/);
});

test("Department Director member directory uses a trusted department-scoped callable", () => {
  assert.match(source, /currentRole === "department_director" && name === "department-members"/);
  assert.match(source, /listDepartmentMembers/);
  assert.match(source, /data-refresh-department-members/);
  assert.match(source, /Personal email addresses and private profile fields are not exposed/);
});

test("Viewer organisation directory reads published department summaries, not the viewer's own department", () => {
  assert.match(source, /currentRole === "viewer" && name === "organisation"/);
  assert.match(source, /collection\(db,"publicContent"\),where\("published","==",true\)/);
  assert.match(source, /item\.type === "department"/);
});

test("Department Director task oversight uses a trusted department-scoped callable", () => {
  assert.match(source, /currentRole === "department_director" && name === "department-tasks"/);
  assert.match(source, /listDepartmentTasks/);
  assert.match(source, /data-refresh-department-tasks/);
  assert.match(source, /Tasks are scoped to projects linked to your assigned department/);
});

test("project editor assigns records to departments for Director workspaces", () => {
  assert.match(workspaceHtml, /id="projectDepartment"/);
  assert.match(source, /function renderProjectDepartmentOptions/);
  assert.match(source, /departmentId:departmentId \|\| null/);
  assert.match(source, /departmentName:assignedDepartment\?\.name \|\| ""/);
  assert.match(source, /Department: \$\{escapeHtml\(project\.departmentName \|\| "Unassigned"\)\}/);
});


test("every non-account sidebar destination has a role-specific page experience", () => {
  for (const key of [
    "admin:overview","admin:departments","admin:projects","admin:resources","admin:announcements","admin:chat",
    "department_director:overview","department_director:department-information","department_director:department-members",
    "department_director:department-projects","department_director:department-tasks","department_director:resources",
    "project_manager:overview","project_manager:my-projects","project_manager:project-details","project_manager:project-team",
    "project_manager:task-centre","project_manager:chat",
    "hr_manager:overview","hr_manager:workforce-overview","hr_manager:leave-requests",
    "finance_manager:overview","finance_manager:transaction-register","finance_manager:organisation-budget",
    "employee:overview","employee:my-tasks","employee:my-projects","employee:my-deadlines","employee:leave-requests",
    "employee:my-department","employee:resources","employee:chat",
    "viewer:overview","viewer:organisation","viewer:resources","viewer:announcements"
  ]) {
    assert.ok(source.includes('"' + key + '": {'), "missing dedicated purpose for " + key);
  }
});

test("shared account pages receive role-specific purpose text", () => {
  assert.match(source, /const accountPagePurposes = \{/);
  for (const role of ["admin","department_director","project_manager","hr_manager","finance_manager","employee","viewer"]) {
    assert.ok(source.includes(role + ':"'), "missing account purpose for " + role);
  }
  assert.match(source, /purposeNode\.textContent = purposeText/);
});

test("workspace navigation isolates the selected page inside the content canvas", () => {
  assert.match(source, /const canvas = document\.querySelector\("#workspace \.content-area"\)/);
  assert.match(source, /canvas\.querySelectorAll\(":scope > \.view"\)/);
  assert.match(source, /view\.hidden = !selected/);
  assert.match(source, /view\.setAttribute\("aria-hidden", String\(!selected\)\)/);
  assert.match(source, /target\.dataset\.routeKey =/);
  assert.match(source, /data-current-view/);
});

test("workspace navigation validates role and route identity before activation", () => {
  assert.match(source, /target\.dataset\.role && target\.dataset\.role !== currentRole/);
  assert.match(source, /target\.dataset\.roleView && target\.dataset\.roleView !== name/);
  assert.doesNotMatch(source, /actualHeading\.toLocaleLowerCase\(\) !== expectedLabel\.toLocaleLowerCase\(\)/);
});

test("every operational role receives the shared Work Hub destination", () => {
  for (const role of ["admin","department_director","project_manager","hr_manager","finance_manager","employee","viewer"]) {
    const roleBlock = source.slice(source.indexOf("  " + role + ": ["), source.indexOf("  " + role + ": [") + 260);
    assert.ok(roleBlock.includes('"work-hub","My Work"'), "missing Work Hub for " + role);
  }
  assert.match(source, /\["MY WORK", \[\["work-hub","Work Hub"\]\]\]/);
  assert.match(workspaceHtml, /id="view-work-hub"/);
});

test("Work Hub uses role-scoped project and task queries", () => {
  assert.match(source, /function workHubRouteFor\(key\)/);
  assert.match(source, /where\("assigneeUids","array-contains",uid\)/);
  assert.match(source, /where\("teamUids","array-contains",uid\)/);
  assert.match(source, /where\("departmentId","==",currentProfile\.departmentId\)/);
  assert.match(source, /data-workhub-task-update/);
  assert.match(source, /You can update only tasks assigned to your account/);
});

test("Work Hub quick links resolve to destinations allowed by each role", () => {
  assert.match(source, /function configureWorkHubLinks\(\)/);
  assert.match(source, /button\.hidden=!route/);
  assert.match(source, /button\?\.dataset\.workhubRoute\)setView\(button\.dataset\.workhubRoute\)/);
});


test("Founder Organisation Chart is a dedicated live-data page", () => {
  assert.match(source, /\[\["organisation-chart","Organisation Chart"\]/);
  assert.match(source, /"organisation-chart": \{title:"Organisation Chart"/);
  assert.match(source, /data-view="organisation">Manage departments/);
  assert.match(source, /data-view="founder">Manage membership/);
  assert.match(source, /collection\(db,"subsidiaries"\)/);
  assert.match(source, /collection\(db,"departments"\)/);
  assert.match(source, /collection\(db,"userProfiles"\)/);
  assert.match(source, /item\.role==="department_director" && item\.departmentId===departmentId/);
  assert.match(source, /does not assume that a business unit owns a department/);
});

test("Founder Leadership Directory is a dedicated governance workspace", () => {
  assert.match(source, /\["leadership-directory","Leadership Directory"\]/);
  assert.match(source, /"leadership-directory": \{title:"Leadership Directory"/);
  assert.match(source, /data-founder-record-form="leadership-directory"/);
  assert.match(source, /name="memberUid"/);
  assert.match(source, /name="reportsToUid"/);
  assert.match(source, /name="departmentId"/);
  assert.match(source, /name="businessUnitId"/);
  assert.match(source, /appointmentType:"formal_leadership"/);
});

test("Leadership register validates active members, reporting loops and current organisational scope", () => {
  assert.match(source, /getDoc\(doc\(db,"userProfiles",memberUid\)\)/);
  assert.match(source, /getDoc\(doc\(db,"userProfiles",reportsToUid\)\)/);
  assert.match(source, /already has an active leadership appointment/);
  assert.match(source, /const existingRows = existing\.docs/);
  assert.match(source, /reportsToUid===memberUid/);
  assert.match(source, /This reporting line would create a management cycle/);
  assert.match(source, /getDoc\(doc\(db,"departments",departmentId\)\)/);
  assert.match(source, /getDoc\(doc\(db,"subsidiaries",businessUnitId\)\)/);
  assert.match(source, /Platform permissions were not changed/);
});


test("Founder Organisation Chart renders a reporting tree from current verified appointments only", () => {
  assert.match(source, /id="orgChartReportingTree"/);
  assert.match(source, /where\("section","==","leadership_directory"\)/);
  assert.match(source, /row\.status==="active" && row\.appointmentType==="formal_leadership"/);
  assert.match(source, /activeProfileByUid\.has\(row\.memberUid\)/);
  assert.match(source, /const appointmentByUid = new Map\(appointmentRows\.map/);
  assert.match(source, /const renderAppointmentNode = \(row,path=new Set\(\)\)/);
  assert.match(source, /Reporting cycle detected/);
  assert.match(source, /legacy or incomplete reporting cycle/);
  assert.match(source, /No active formal appointments are available for the reporting tree/);
});


test("Founder Leadership Directory exposes amendment, revocation and per-appointment history", () => {
  assert.match(source, /data-leadership-amend-form/);
  assert.match(source, /data-leadership-revoke-form/);
  assert.match(source, /Audit history \(/);
  assert.match(source, /callMigAdminFunction\("manageLeadershipAppointment"/);
  assert.match(source, /action:"amend"/);
  assert.match(source, /action:"revoke"/);
  assert.match(workerSource, /leadership\.appointment_amended/);
});

test("leadership governance actions use a Founder-verified transactional backend", () => {
  assert.match(workerSource, /"\/api\/admin\/manageLeadershipAppointment"/);
  assert.match(workerSource, /async function manageLeadershipAppointment/);
  assert.match(workerSource, /actor\.email !== FOUNDER_EMAIL/);
  assert.match(workerSource, /readBoolean\(markerFields, "active"\)/);
  assert.match(workerSource, /readString\(markerFields, "email"\)\.toLowerCase\(\) !== actor\.email/);
  assert.match(workerSource, /appointmentType"\) !== "formal_leadership"/);
  assert.match(workerSource, /status"\) !== "active"/);
  assert.match(workerSource, /"leadership\.appointment_amended"/);
  assert.match(workerSource, /"leadership\.appointment_revoked"/);
  assert.match(workerSource, /transaction,\s*writes:\s*\[/);
  assert.match(workerSource, /before: mapValue\(before\)/);
  assert.match(workerSource, /after: mapValue\(after\)/);
});

test("leadership amendments validate current members, organisation scope and reporting cycles", () => {
  assert.match(workerSource, /"userProfiles", memberUid/);
  assert.match(workerSource, /"userProfiles", reportsToUid/);
  assert.match(workerSource, /"departments", departmentId/);
  assert.match(workerSource, /"subsidiaries", businessUnitId/);
  assert.match(workerSource, /duplicate_active_appointment/);
  assert.match(workerSource, /reporting_cycle/);
  assert.match(workerSource, /reportsToUid === memberUid/);
});

test("leadership revocation preserves the appointment and requires a reason", () => {
  assert.match(workerSource, /reason\.length < 10 \|\| reason\.length > 1000/);
  assert.match(workerSource, /status: stringValue\("revoked"\)/);
  assert.match(workerSource, /revocationReason: stringValue\(reason\)/);
  assert.doesNotMatch(workerSource, /delete:\s*recordName/);
});

test("department register captures and displays structured operating information", () => {
  for (const field of ["departmentCode","departmentMandate","departmentResponsibilities","departmentObjectives"]) {
    assert.match(workspaceHtml, new RegExp('id="' + field + '"'));
    assert.match(source, new RegExp(field));
  }
  assert.match(source, /departmentCode,mandate,responsibilities,objectives/);
  assert.match(source, /item\.responsibilities/);
  assert.match(source, /item\.objectives/);
  assert.match(source, /departmentSnapshot\.exists\(\) \? departmentSnapshot\.data\(\)/);
});

test("department operating metadata survives archive and restoration", () => {
  assert.match(source, /responsibilities:String\(department\.responsibilities \|\| ""\)/);
  assert.match(source, /objectives:String\(department\.objectives \|\| ""\)/);
  assert.match(source, /published:false/);
  assert.match(source, /published:true/);
});

test("Administrators can manage ordinary department assignments through the trusted Cloudflare backend", () => {
  assert.match(source, /"department-assignments","Department Assignments"/);
  assert.match(source, /callMigCallable\("listDepartmentAssignments"\)/);
  assert.match(source, /callMigCallable\("updateMemberDepartment"/);
  assert.match(workerSource, /async function listDepartmentAssignments\(actor, env\)/);
  assert.match(workerSource, /async function updateMemberDepartment\(actor, data, env\)/);
  assert.match(workerSource, /requireOrganisationAdminMarker\(token, actor\)/);
  assert.match(workerSource, /Only the Founder can change a Department Director's department assignment/);
});

test("Department Directors can submit and read only their own department reports", () => {
  assert.match(source, /"department-reports","Department Reports"/);
  assert.match(source, /callMigCallable\("submitDepartmentReport"/);
  assert.match(source, /callMigCallable\("listDepartmentReports"/);
  assert.match(workerSource, /async function submitDepartmentReport\(actor, data, env\)/);
  assert.match(workerSource, /async function listDepartmentReports\(actor, env\)/);
  assert.match(workerSource, /async function directorProfile\(token, actor\)/);
  assert.match(rulesSource, /match \/departmentReports\/\{reportId\}/);
  assert.match(rulesSource, /isDepartmentDirectorFor\(resource\.data\.departmentId\)/);
  assert.match(rulesSource, /allow create, update, delete: if false/);
});


test("Founder can activate Director platform access through the formal appointment transaction", () => {
  assert.match(source, /leadershipGrantDirectorAccess/);
  assert.match(source, /callMigAdminFunction\("createDepartmentDirectorAppointment"/);
  assert.match(workerSource, /async function createDepartmentDirectorAppointment\(actor, data, env\)/);
  assert.match(workerSource, /grantsDirectorAccess: \{ booleanValue: true \}/);
  assert.match(workerSource, /previousRole: stringValue\(previousRole\)/);
  assert.match(workerSource, /previousDepartmentId/);
  assert.match(workerSource, /leadership\.department_director_appointed/);
  assert.match(workerSource, /Only the verified Founder can appoint a Department Director/);
});

test("Director appointment amendment and revocation keep profile scope synchronised safely", () => {
  assert.match(workerSource, /const grantsDirectorAccess = readBoolean\(fields, "grantsDirectorAccess"\)/);
  assert.match(workerSource, /director_profile_changed/);
  assert.match(workerSource, /previous_role_unavailable/);
  assert.match(workerSource, /profileUpdate \? \[profileUpdate\] : \[\]/);
  assert.match(source, /Revocation restores the member’s previous role and department/);
});


test("department assignment provides a searchable member picker for Founder and Administrators", () => {
  assert.match(source, /departmentAssignmentSearch/);
  assert.match(source, /departmentAssignmentDirectory\.filter/);
  assert.match(source, /member\.displayName, member\.role, departmentName\(member\.departmentId\)/);
  assert.match(source, /window\.confirm\(prompt\)/);
  assert.match(source, /member\.uid !== auth\.currentUser\.uid/);
  assert.match(source, /\[\["organisation-chart","Organisation Chart"\].*\["department-assignments","Department Assignments"\]/);
  assert.match(source, /currentRole === "admin" \|\| isFounder/);
  assert.match(source, /currentRole !== "admin" && !isFounder/);
});

test("department assignment directory excludes inactive, self, administrator and unpermitted Director targets", () => {
  assert.match(workerSource, /requireOrganisationAdminMarker\(token, actor\)/);
  assert.match(workerSource, /activeAdministratorUids/);
  assert.match(workerSource, /uid !== actor\.uid/);
  assert.match(workerSource, /!activeAdministratorUids\.has\(uid\)/);
  assert.match(workerSource, /access\.founder \|\| role !== "department_director"/);
  assert.match(workerSource, /readString\(fields, "status"\) === "active"/);
  assert.match(workerSource, /member\.department_changed/);
  assert.match(workerSource, /before: mapValue\(/);
  assert.match(workerSource, /after: mapValue\(/);
});

test("Founder can build the department assignment page from Founder navigation", () => {
  assert.match(source, /const groups = isFounder \? FOUNDER_NAVIGATION : \(ROLE_NAVIGATION\[currentRole\] \|\| \[\]\)/);
  assert.match(source, /founder:"Founder", admin:"Administrator"/);
  assert.match(source, /name === "department-assignments" \? ensureRolePageView\(name\)/);
});


test("private and group chat room list entries reopen the selected conversation", () => {
  assert.match(source, /\$\("chatRoomList"\)\.addEventListener\("click", async event =>/);
  assert.match(source, /event\.target\.closest\("\[data-chat-room\]"\)/);
  assert.match(source, /await openChatRoom\(roomId, resolvedRoom\)/);
  assert.match(source, /resolvedRoom\.type !== "public"/);
  assert.match(source, /Array\\.isArray\\(resolvedRoom\\.members\\)/);
  assert.match(source, /resolvedRoom\\.members\\.includes\\(auth\\.currentUser\\.uid\\)/);
});

test("the last private or group conversation is restored after workspace refresh", () => {
  assert.match(source, /localStorage\.setItem\("mig:lastChatRoom:" \+ auth\.currentUser\.uid, roomId\)/);
  assert.match(source, /localStorage\.getItem\("mig:lastChatRoom:" \+ auth\.currentUser\.uid\)/);
  assert.match(source, /if \(savedRoom && \(!activeChatRoom \|\| activeChatRoom\.id === "general"\)\)/);
  assert.match(source, /openChatRoom\(savedRoom\.id, savedRoom\)/);
});
