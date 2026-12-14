const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const PROJECT_ID = "demo-mig-stage4";
const REGION = "europe-west1";
const API_KEY = "fake-api-key";
const PASSWORD = "MIG-test-password-123";

let app;
let auth;
let db;
let administrator;
let founder;
let member;
let director;
let administratorToken;
let founderToken;
let memberToken;
let directorToken;

async function createIdentity(email) {
  const user = await auth.createUser({ email, password: PASSWORD, emailVerified: true });
  const response = await fetch(
    `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true })
    }
  );
  const payload = await response.json();
  assert.equal(response.ok, true, JSON.stringify(payload));
  return { uid: user.uid, token: payload.idToken };
}

async function callDelete(token, data) {
  const response = await fetch(
    `http://127.0.0.1:5001/${PROJECT_ID}/${REGION}/deleteOrganisationRecord`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ data })
    }
  );
  return { status: response.status, body: await response.json() };
}

async function callDepartmentDirectory(token) {
  const response = await fetch(
    `http://127.0.0.1:5001/${PROJECT_ID}/${REGION}/listDepartmentMembers`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ data: {} })
    }
  );
  return { status: response.status, body: await response.json() };
}

async function callDepartmentTasks(token) {
  const response = await fetch(
    `http://127.0.0.1:5001/${PROJECT_ID}/${REGION}/listDepartmentTasks`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ data: {} })
    }
  );
  return { status: response.status, body: await response.json() };
}

async function assertAudit(kind, id, action, actor = administrator) {
  const snapshot = await db.collection("auditLogs")
    .where("targetType", "==", kind)
    .where("targetId", "==", id)
    .get();
  assert.equal(snapshot.size, 1, "exactly one audit event should be written");
  assert.equal(snapshot.docs[0].data().action, action);
  assert.equal(snapshot.docs[0].data().actorUid, actor.uid);
}

before(async () => {
  app = initializeApp({ projectId: PROJECT_ID }, "mig-delete-callable-tests");
  auth = getAuth(app);
  db = getFirestore(app);
  administrator = await createIdentity("admin-delete@example.test");
  founder = await createIdentity("ibrahimgurinmuhammad@gmail.com");
  member = await createIdentity("member-delete@example.test");
  director = await createIdentity("director-members@example.test");
  administratorToken = administrator.token;
  founderToken = founder.token;
  memberToken = member.token;
  directorToken = director.token;
  await db.collection("admins").doc(administrator.uid).set({
    active: true,
    email: "admin-delete@example.test",
    accessLevel: "administrator"
  });
  await db.collection("admins").doc(founder.uid).set({
    active: true,
    email: "ibrahimgurinmuhammad@gmail.com",
    accessLevel: "founder"
  });
  await db.collection("userProfiles").doc(member.uid).set({
    uid: member.uid,
    email: "member-delete@example.test",
    status: "active",
    role: "employee"
  });
  await db.collection("departments").doc("department-directory-test").set({ name: "Directory Test Department", active: true });
  await db.collection("userProfiles").doc(director.uid).set({
    uid: director.uid, email: "director-members@example.test", displayName: "Department Director",
    status: "active", role: "department_director", departmentId: "department-directory-test"
  });
  await db.collection("userProfiles").doc("directory-test-member").set({
    uid: "directory-test-member", email: "private@example.test", displayName: "Directory Test Member",
    status: "active", role: "employee", departmentId: "department-directory-test"
  });
  await db.collection("userProfiles").doc("other-department-member").set({
    uid: "other-department-member", email: "private2@example.test", displayName: "Other Department Member",
    status: "active", role: "employee", departmentId: "finance"
  });
  await db.collection("projects").doc("directory-test-project").set({
    title: "Directory Test Project", departmentId: "department-directory-test", teamUids: [director.uid]
  });
  await db.collection("projects").doc("finance-project").set({
    title: "Finance Project", departmentId: "finance", teamUids: ["other-department-member"]
  });
  await db.collection("tasks").doc("directory-test-task").set({
    title: "Directory delivery task", description: "Scoped task", projectId: "directory-test-project",
    projectTitle: "Directory Test Project", assigneeUids: ["directory-test-member"], status: "in_progress", dueDate: "2026-12-20"
  });
  await db.collection("tasks").doc("finance-department-task").set({
    title: "Finance private task", description: "Out of scope", projectId: "finance-project",
    projectTitle: "Finance Project", assigneeUids: ["other-department-member"], status: "open", dueDate: "2026-12-21"
  });
});

after(async () => {
  if (administrator?.uid) await auth.deleteUser(administrator.uid).catch(() => {});
  if (founder?.uid) await auth.deleteUser(founder.uid).catch(() => {});
  if (member?.uid) await auth.deleteUser(member.uid).catch(() => {});
  if (director?.uid) await auth.deleteUser(director.uid).catch(() => {});
  if (app) await deleteApp(app);
});

test("Department Director directory returns only active members from the director's assigned department", async () => {
  const result = await callDepartmentDirectory(directorToken);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.result.departmentId, "department-directory-test");
  assert.equal(result.body.result.departmentName, "Directory Test Department");
  const names = result.body.result.members.map((item) => item.displayName);
  assert.deepEqual(names, ["Department Director", "Directory Test Member"]);
  assert.equal(result.body.result.members.some((item) => "email" in item), false);
  assert.equal(result.body.result.members.some((item) => item.displayName === "Other Department Member"), false);
});

test("Department Director task oversight returns only tasks linked to department projects", async () => {
  const result = await callDepartmentTasks(directorToken);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.result.departmentId, "department-directory-test");
  assert.equal(result.body.result.projectCount, 1);
  assert.deepEqual(result.body.result.tasks.map((item) => item.id), ["directory-test-task"]);
  assert.equal(result.body.result.tasks[0].projectTitle, "Directory Test Project");
});

test("Non-directors cannot call department task oversight", async () => {
  const result = await callDepartmentTasks(memberToken);
  assert.equal(result.status, 403, JSON.stringify(result.body));
});

test("Non-directors cannot call the department member directory", async () => {
  const result = await callDepartmentDirectory(memberToken);
  assert.equal(result.status, 403, JSON.stringify(result.body));
});

test("Administrator can permanently delete an unreferenced project and the operation is audited", async () => {
  const id = "project-delete-happy-path";
  await db.collection("projects").doc(id).set({ title: "Delete test project", status: "completed" });
  const result = await callDelete(administratorToken, { kind: "project", id, confirmDelete: true });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal((await db.collection("projects").doc(id).get()).exists, false);
  await assertAudit("project", id, "project.deleted");
});

test("Project deletion is blocked while linked tasks exist", async () => {
  const id = "project-delete-with-task";
  await db.collection("projects").doc(id).set({ title: "Protected project" });
  await db.collection("tasks").doc("linked-task").set({ projectId: id, title: "Linked task" });
  const result = await callDelete(administratorToken, { kind: "project", id, confirmDelete: true });
  assert.notEqual(result.status, 200);
  assert.equal((await db.collection("projects").doc(id).get()).exists, true);
  await db.collection("tasks").doc("linked-task").delete();
});

test("Administrator cannot permanently delete a department", async () => {
  const id = "department-delete-admin-denied";
  await db.collection("departments").doc(id).set({ name: "Protected department" });
  await db.collection("publicContent").doc(id).set({ type: "department", title: "Protected department", published: true });
  const result = await callDelete(administratorToken, { kind: "department", id, confirmDelete: true });
  assert.equal(result.status, 403, JSON.stringify(result.body));
  assert.equal((await db.collection("departments").doc(id).get()).exists, true);
  assert.equal((await db.collection("publicContent").doc(id).get()).exists, true);
});

test("Founder can delete a department and its public mirror when no members or projects reference it", async () => {
  const id = "department-delete-happy-path";
  await db.collection("departments").doc(id).set({ name: "Temporary department" });
  await db.collection("publicContent").doc(id).set({ type: "department", title: "Temporary department", published: true });
  const result = await callDelete(founderToken, { kind: "department", id, confirmDelete: true });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal((await db.collection("departments").doc(id).get()).exists, false);
  assert.equal((await db.collection("publicContent").doc(id).get()).exists, false);
  await assertAudit("department", id, "department.deleted", founder);
});

test("Department deletion is blocked while a project references it", async () => {
  const id = "department-delete-with-project";
  await db.collection("departments").doc(id).set({ name: "Project-linked department" });
  await db.collection("publicContent").doc(id).set({ type: "department", title: "Project-linked department", published: true });
  await db.collection("projects").doc("department-linked-project").set({ title: "Linked project", departmentIds: [id] });
  const result = await callDelete(founderToken, { kind: "department", id, confirmDelete: true });
  assert.notEqual(result.status, 200);
  assert.equal((await db.collection("departments").doc(id).get()).exists, true);
  await db.collection("projects").doc("department-linked-project").delete();
});

test("Department deletion is blocked while a member profile remains assigned", async () => {
  const id = "department-delete-with-member";
  await db.collection("departments").doc(id).set({ name: "Assigned department" });
  await db.collection("publicContent").doc(id).set({ type: "department", title: "Assigned department", published: true });
  await db.collection("userProfiles").doc(member.uid).update({ departmentId: id });
  const result = await callDelete(administratorToken, { kind: "department", id, confirmDelete: true });
  assert.notEqual(result.status, 200);
  assert.equal((await db.collection("departments").doc(id).get()).exists, true);
  await db.collection("userProfiles").doc(member.uid).update({ departmentId: null });
});

test("Resource deletion validates record type and writes an audit event", async () => {
  const id = "resource-delete-happy-path";
  await db.collection("publicContent").doc(id).set({ type: "resource", title: "Temporary resource", published: false });
  const result = await callDelete(administratorToken, { kind: "resource", id, confirmDelete: true });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal((await db.collection("publicContent").doc(id).get()).exists, false);
  await assertAudit("resource", id, "resource.deleted");
});

test("Ordinary members cannot call the permanent deletion operation", async () => {
  const id = "protected-project-from-member";
  await db.collection("projects").doc(id).set({ title: "Protected project" });
  const result = await callDelete(memberToken, { kind: "project", id, confirmDelete: true });
  assert.notEqual(result.status, 200);
  assert.equal((await db.collection("projects").doc(id).get()).exists, true);
});

test("Permanent deletion requires explicit confirmation and rejects unsupported record types", async () => {
  const id = "must-not-delete";
  await db.collection("projects").doc(id).set({ title: "Must remain" });
  const noConfirmation = await callDelete(administratorToken, { kind: "project", id, confirmDelete: false });
  assert.notEqual(noConfirmation.status, 200);
  const unsupported = await callDelete(administratorToken, { kind: "userProfiles", id, confirmDelete: true });
  assert.notEqual(unsupported.status, 200);
  assert.equal((await db.collection("projects").doc(id).get()).exists, true);
});
