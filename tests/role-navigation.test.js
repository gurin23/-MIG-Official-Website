import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../workspace/app.js", import.meta.url), "utf8");
const workspaceHtml = readFileSync(new URL("../workspace/index.html", import.meta.url), "utf8");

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

test("navigation rejects stale role-page content instead of only changing the topbar", () => {
  assert.match(source, /const expectedLabel = \(ROLE_NAVIGATION\[currentRole\] \|\| \[\]\)/);
  assert.match(source, /actualHeading\.toLocaleLowerCase\(\) !== expectedLabel\.toLocaleLowerCase\(\)/);
  assert.match(source, /target\.remove\(\);\s*target = ensureRolePageView\(name\)/);
  assert.match(source, /target\.classList\.add\("view","active"\)/);
  assert.match(source, /data-current-view/);
});


test("workspace routing exposes exactly one content page and records the role route", () => {
  assert.match(source, /#workspace \.content-area > \.view/);
  assert.match(source, /target\.dataset\.routeKey = \(isFounder \? "founder" : currentRole\) \+ ":" \+ name/);
  assert.match(source, /view\.hidden = !active/);
  assert.match(source, /view\.setAttribute\("aria-hidden", String\(!active\)\)/);
});

test("workspace route resolution validates page identity rather than editorial heading text", () => {
  assert.match(source, /target\.dataset\.role !== currentRole \|\| target\.dataset\.roleView !== name/);
  assert.doesNotMatch(source, /actualHeading\.toLocaleLowerCase\(\) !== expectedLabel\.toLocaleLowerCase\(\)/);
});

test("workspace mobile layout has a single-column fallback for role dashboards", () => {
  const css = readFileSync(new URL("../workspace/workspace.css", import.meta.url), "utf8");
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /\.role-dashboard-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
});
