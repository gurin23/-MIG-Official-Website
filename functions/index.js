const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

if (!getApps().length) initializeApp();
const db = getFirestore();
const REGION = "europe-west1";
const FOUNDER_EMAIL = "ibrahimgurinmuhammad@gmail.com";
const ASSIGNABLE_ROLES = [
  "department_director",
  "project_manager",
  "employee",
  "hr_manager",
  "finance_manager",
  "viewer"
];

function requireUser(request) {
  if (!request.auth || !request.auth.uid || !request.auth.token.email) {
    throw new HttpsError("unauthenticated", "Sign in is required.");
  }
  return {
    uid: request.auth.uid,
    email: String(request.auth.token.email).toLowerCase()
  };
}

async function requireFounder(request) {
  const caller = requireUser(request);
  if (caller.email !== FOUNDER_EMAIL) {
    throw new HttpsError("permission-denied", "Founder authority is required.");
  }
  const markerRef = db.collection("admins").doc(caller.uid);
  const marker = await markerRef.get();
  const data = marker.exists ? marker.data() : {};
  if (data.active !== true || String(data.email || "").toLowerCase() !== caller.email) {
    throw new HttpsError("permission-denied", "Your active Founder administrator marker could not be verified.");
  }
  return caller;
}

async function requireOrganisationAdmin(request) {
  const caller = requireUser(request);
  const marker = await db.collection("admins").doc(caller.uid).get();
  const data = marker.exists ? marker.data() : {};
  const markerMatches = data.active === true && String(data.email || "").toLowerCase() === caller.email;
  const founder = caller.email === FOUNDER_EMAIL && markerMatches;
  const administrator = caller.email !== FOUNDER_EMAIL && markerMatches && data.accessLevel === "administrator";
  if (!founder && !administrator) {
    throw new HttpsError("permission-denied", "Active Founder or Administrator access is required.");
  }
  return caller;
}

async function writeRecordAudit(tx, actor, kind, id, action, before) {
  tx.create(db.collection("auditLogs").doc(), {
    actorUid: actor.uid,
    targetType: kind,
    targetId: id,
    action,
    before: before || null,
    after: null,
    createdAt: FieldValue.serverTimestamp()
  });
}

function requiredString(value, label, max = 160) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new HttpsError("invalid-argument", label + " is invalid.");
  }
  return value.trim();
}

async function assertOrdinaryMemberTarget(tx, actor, uid, message) {
  if (uid === actor.uid) {
    throw new HttpsError("failed-precondition", message);
  }
  const adminSnap = await tx.get(db.collection("admins").doc(uid));
  if (adminSnap.exists && adminSnap.data().active === true) {
    throw new HttpsError("failed-precondition", message);
  }
}

async function writeAudit(tx, actor, targetUid, action, before, after) {
  const auditRef = db.collection("auditLogs").doc();
  tx.create(auditRef, {
    actorUid: actor.uid,
    targetUid,
    action,
    before: before || null,
    after: after || null,
    createdAt: FieldValue.serverTimestamp()
  });
}

exports.createMyPendingProfile = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const user = requireUser(request);
  const profileRef = db.collection("userProfiles").doc(user.uid);
  const displayName = String(request.auth.token.name || "").trim().slice(0, 120);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(profileRef);
    if (!snap.exists) {
      tx.create(profileRef, {
        uid: user.uid,
        displayName,
        email: user.email,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
    } else {
      const current = snap.data();
      if (String(current.email || "").toLowerCase() !== user.email) {
        tx.update(profileRef, {
          email: user.email,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }
  });
  const result = await profileRef.get();
  return { status: result.data().status || "pending" };
});

exports.listDepartmentMembers = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const caller = requireUser(request);
  const profileSnap = await db.collection("userProfiles").doc(caller.uid).get();
  const profile = profileSnap.exists ? profileSnap.data() : null;
  if (!profile || profile.status !== "active" || profile.role !== "department_director") {
    throw new HttpsError("permission-denied", "Active Department Director access is required.");
  }
  const departmentId = String(profile.departmentId || "").trim();
  if (!departmentId || departmentId.length > 128) {
    throw new HttpsError("failed-precondition", "Your account does not have an assigned department.");
  }
  const departmentSnap = await db.collection("departments").doc(departmentId).get();
  if (!departmentSnap.exists || departmentSnap.data().active === false) {
    throw new HttpsError("failed-precondition", "Your assigned department is unavailable.");
  }
  const membersSnap = await db.collection("userProfiles")
    .where("departmentId", "==", departmentId)
    .limit(100)
    .get();
  const members = membersSnap.docs
    .filter((doc) => doc.data().status === "active")
    .map((doc) => ({
      uid: doc.id,
      displayName: String(doc.data().displayName || "MIG member").slice(0, 120),
      role: String(doc.data().role || "unassigned").slice(0, 40)
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  return {
    departmentId,
    departmentName: String(departmentSnap.data().name || departmentSnap.data().title || "Department").slice(0, 120),
    members
  };
});

exports.listDepartmentTasks = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const caller = requireUser(request);
  const profileSnap = await db.collection("userProfiles").doc(caller.uid).get();
  const profile = profileSnap.exists ? profileSnap.data() : null;
  if (!profile || profile.status !== "active" || profile.role !== "department_director") {
    throw new HttpsError("permission-denied", "Active Department Director access is required.");
  }
  const departmentId = String(profile.departmentId || "").trim();
  if (!departmentId || departmentId.length > 128) {
    throw new HttpsError("failed-precondition", "Your account does not have an assigned department.");
  }
  const departmentSnap = await db.collection("departments").doc(departmentId).get();
  if (!departmentSnap.exists || departmentSnap.data().active === false) {
    throw new HttpsError("failed-precondition", "Your assigned department is unavailable.");
  }
  const projectSnap = await db.collection("projects")
    .where("departmentId", "==", departmentId)
    .limit(100)
    .get();
  const projectTitles = new Map(projectSnap.docs.map((doc) => [doc.id, String(doc.data().title || "Project").slice(0, 140)]));
  const projectIds = Array.from(projectTitles.keys());
  const taskSnapshots = [];
  for (let index = 0; index < projectIds.length; index += 30) {
    const group = projectIds.slice(index, index + 30);
    taskSnapshots.push(await db.collection("tasks").where("projectId", "in", group).limit(100).get());
  }
  const tasksById = new Map();
  for (const snapshot of taskSnapshots) {
    for (const doc of snapshot.docs) {
      const data = doc.data();
      tasksById.set(doc.id, {
        id: doc.id,
        title: String(data.title || "Untitled task").slice(0, 140),
        description: String(data.description || "").slice(0, 2000),
        status: String(data.status || "open").slice(0, 32),
        dueDate: String(data.dueDate || "").slice(0, 10),
        projectId: String(data.projectId || ""),
        projectTitle: String(data.projectTitle || projectTitles.get(String(data.projectId || "")) || "Project").slice(0, 140),
        assigneeCount: Array.isArray(data.assigneeUids) ? data.assigneeUids.length : 0
      });
    }
  }
  const tasks = Array.from(tasksById.values()).sort((a, b) => {
    const aDate = a.dueDate || "9999-12-31";
    const bDate = b.dueDate || "9999-12-31";
    return aDate.localeCompare(bDate) || a.title.localeCompare(b.title);
  });
  return {
    departmentId,
    departmentName: String(departmentSnap.data().name || departmentSnap.data().title || "Department").slice(0, 120),
    projectCount: projectIds.length,
    tasks
  };
});

exports.listMembers = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  await requireFounder(request);
  const snap = await db.collection("userProfiles").orderBy("createdAt", "desc").limit(100).get();
  return {
    members: snap.docs.map((doc) => {
      const data = doc.data();
      return {
        uid: doc.id,
        displayName: String(data.displayName || ""),
        email: String(data.email || ""),
        status: String(data.status || "pending"),
        role: String(data.role || ""),
        departmentId: String(data.departmentId || ""),
        createdAt: data.createdAt && typeof data.createdAt.toMillis === "function" ? data.createdAt.toMillis() : null
      };
    })
  };
});

exports.listDepartments = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  await requireFounder(request);
  const snap = await db.collection("departments").orderBy("name").limit(100).get();
  return { departments: snap.docs.map((doc) => ({ id: doc.id, name: String(doc.data().name || doc.id) })) };
});

exports.approveMember = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireFounder(request);
  const uid = requiredString(request.data && request.data.uid, "Member UID", 128);
  const role = requiredString(request.data && request.data.role, "Role", 40);
  const departmentId = request.data && request.data.departmentId ? requiredString(request.data.departmentId, "Department ID", 128) : null;
  if (!ASSIGNABLE_ROLES.includes(role)) throw new HttpsError("invalid-argument", "This role cannot be assigned through member approval.");
  const profileRef = db.collection("userProfiles").doc(uid);
  const deptRef = departmentId ? db.collection("departments").doc(departmentId) : null;
  await db.runTransaction(async (tx) => {
    await assertOrdinaryMemberTarget(tx, actor, uid, "Founder and administrator accounts cannot be changed through ordinary member approval.");
    const profileSnap = await tx.get(profileRef);
    if (!profileSnap.exists) throw new HttpsError("not-found", "Member profile was not found.");
    const before = profileSnap.data();
    if (before.status !== "pending") throw new HttpsError("failed-precondition", "Only pending members can be approved.");
    if (deptRef) {
      const deptSnap = await tx.get(deptRef);
      if (!deptSnap.exists) throw new HttpsError("invalid-argument", "The selected department does not exist.");
    }
    const after = { status: "active", role, departmentId };
    tx.update(profileRef, {
      ...after,
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedBy: actor.uid,
      updatedAt: FieldValue.serverTimestamp()
    });
    await writeAudit(tx, actor, uid, "member.approved", { status: before.status, role: before.role || null }, after);
  });
  return { ok: true };
});

exports.rejectMember = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireFounder(request);
  const uid = requiredString(request.data && request.data.uid, "Member UID", 128);
  const ref = db.collection("userProfiles").doc(uid);
  await db.runTransaction(async (tx) => {
    await assertOrdinaryMemberTarget(tx, actor, uid, "This account cannot be rejected through ordinary member review.");
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Member profile was not found.");
    const before = snap.data();
    if (before.status !== "pending") throw new HttpsError("failed-precondition", "Only pending members can be rejected.");
    tx.update(ref, { status: "rejected", reviewedAt: FieldValue.serverTimestamp(), reviewedBy: actor.uid, updatedAt: FieldValue.serverTimestamp() });
    await writeAudit(tx, actor, uid, "member.rejected", { status: before.status }, { status: "rejected" });
  });
  return { ok: true };
});

exports.updateMemberRole = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireFounder(request);
  const uid = requiredString(request.data && request.data.uid, "Member UID", 128);
  const role = requiredString(request.data && request.data.role, "Role", 40);
  if (!ASSIGNABLE_ROLES.includes(role)) throw new HttpsError("invalid-argument", "This role cannot be assigned.");
  const ref = db.collection("userProfiles").doc(uid);
  await db.runTransaction(async (tx) => {
    await assertOrdinaryMemberTarget(tx, actor, uid, "Founder and administrator roles are managed separately.");
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().status !== "active") throw new HttpsError("failed-precondition", "Only active members can have their role changed.");
    const before = snap.data();
    tx.update(ref, { role, updatedAt: FieldValue.serverTimestamp(), reviewedBy: actor.uid });
    await writeAudit(tx, actor, uid, "member.role_changed", { role: before.role || null }, { role });
  });
  return { ok: true };
});

exports.updateMemberStatus = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireFounder(request);
  const uid = requiredString(request.data && request.data.uid, "Member UID", 128);
  const status = requiredString(request.data && request.data.status, "Status", 20);
  if (!["active", "suspended"].includes(status)) throw new HttpsError("invalid-argument", "Status must be active or suspended.");
  const ref = db.collection("userProfiles").doc(uid);
  await db.runTransaction(async (tx) => {
    await assertOrdinaryMemberTarget(tx, actor, uid, "Founder and administrator accounts are managed separately.");
    const snap = await tx.get(ref);
    if (!snap.exists || !["active", "suspended"].includes(snap.data().status)) throw new HttpsError("failed-precondition", "Only active or suspended members can be changed.");
    const before = snap.data();
    tx.update(ref, { status, updatedAt: FieldValue.serverTimestamp(), reviewedBy: actor.uid });
    await writeAudit(tx, actor, uid, status === "suspended" ? "member.suspended" : "member.reactivated", { status: before.status }, { status });
  });
  return { ok: true };
});

exports.updateMemberDepartment = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireFounder(request);
  const uid = requiredString(request.data && request.data.uid, "Member UID", 128);
  const departmentId = request.data && request.data.departmentId ? requiredString(request.data.departmentId, "Department ID", 128) : null;
  const ref = db.collection("userProfiles").doc(uid);
  await db.runTransaction(async (tx) => {
    await assertOrdinaryMemberTarget(tx, actor, uid, "Founder and administrator accounts are managed separately.");
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().status !== "active") throw new HttpsError("failed-precondition", "Only active members can be assigned to a department.");
    if (departmentId) {
      const deptSnap = await tx.get(db.collection("departments").doc(departmentId));
      if (!deptSnap.exists) throw new HttpsError("invalid-argument", "The selected department does not exist.");
    }
    const before = snap.data();
    tx.update(ref, { departmentId, updatedAt: FieldValue.serverTimestamp(), reviewedBy: actor.uid });
    await writeAudit(tx, actor, uid, "member.department_changed", { departmentId: before.departmentId || null }, { departmentId });
  });
  return { ok: true };
});

exports.listAdministrators = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  await requireFounder(request);
  const snap = await db.collection("admins")
    .where("accessLevel", "==", "administrator")
    .limit(100)
    .get();
  return {
    administrators: snap.docs.map((doc) => {
      const data = doc.data();
      return {
        uid: doc.id,
        email: String(data.email || ""),
        active: data.active === true,
        updatedAt: data.updatedAt && typeof data.updatedAt.toMillis === "function" ? data.updatedAt.toMillis() : null
      };
    })
  };
});

exports.setAdministratorAccess = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireFounder(request);
  const uid = requiredString(request.data && request.data.uid, "Member UID", 128);
  const active = request.data && request.data.active;
  if (typeof active !== "boolean") {
    throw new HttpsError("invalid-argument", "Administrator status must be true or false.");
  }
  if (uid === actor.uid) {
    throw new HttpsError("failed-precondition", "Founder authority cannot be changed through administrator management.");
  }

  const profileRef = db.collection("userProfiles").doc(uid);
  const adminRef = db.collection("admins").doc(uid);
  let verifiedEmail = "";
  if (active) {
    const targetUser = await getAuth().getUser(uid);
    if (targetUser.disabled || !targetUser.emailVerified || !targetUser.email) {
      throw new HttpsError("failed-precondition", "Administrator accounts must have an enabled Auth account and verified email.");
    }
    verifiedEmail = targetUser.email.trim().toLowerCase();
  }
  await db.runTransaction(async (tx) => {
    const profileSnap = await tx.get(profileRef);
    const adminSnap = await tx.get(adminRef);
    const existing = adminSnap.exists ? adminSnap.data() : null;

    if (active) {
      if (!profileSnap.exists || profileSnap.data().status !== "active" || !ASSIGNABLE_ROLES.includes(profileSnap.data().role)) {
        throw new HttpsError("failed-precondition", "Only active approved members with an operational role can become administrators.");
      }
      const email = String(profileSnap.data().email || "").trim().toLowerCase();
      if (!email || email !== verifiedEmail || email === FOUNDER_EMAIL) {
        throw new HttpsError("failed-precondition", "The approved profile must match an enabled Auth account with a verified email.");
      }
      if (existing && existing.accessLevel !== "administrator") {
        throw new HttpsError("failed-precondition", "This account already has a protected administrator marker.");
      }
      tx.set(adminRef, {
        active: true,
        email,
        accessLevel: "administrator",
        createdAt: existing && existing.createdAt ? existing.createdAt : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        grantedBy: actor.uid
      }, { merge: true });
      await writeAudit(
        tx,
        actor,
        uid,
        "administrator.granted",
        existing ? { active: existing.active === true, accessLevel: existing.accessLevel || null } : null,
        { active: true, accessLevel: "administrator" }
      );
    } else {
      if (!adminSnap.exists || existing.accessLevel !== "administrator") {
        throw new HttpsError("not-found", "A separately provisioned administrator account was not found.");
      }
      tx.update(adminRef, {
        active: false,
        updatedAt: FieldValue.serverTimestamp(),
        revokedBy: actor.uid
      });
      await writeAudit(
        tx,
        actor,
        uid,
        "administrator.revoked",
        { active: existing.active === true, accessLevel: existing.accessLevel },
        { active: false, accessLevel: "administrator" }
      );
    }
  });
  return { ok: true };
});

exports.deleteOrganisationRecord = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  const actor = await requireOrganisationAdmin(request);
  const kind = requiredString(request.data && request.data.kind, "Record type", 24);
  const id = requiredString(request.data && request.data.id, "Record ID", 128);
  // Department removal is a Founder-only governance action. This check is
  // enforced by the trusted backend, not merely by hiding the UI control.
  if (kind === "department") await requireFounder(request);
  if (request.data.confirmDelete !== true) {
    throw new HttpsError("failed-precondition", "Explicit deletion confirmation is required.");
  }
  if (!["project", "department", "resource"].includes(kind)) {
    throw new HttpsError("invalid-argument", "This record type cannot be deleted through this operation.");
  }

  await db.runTransaction(async (tx) => {
    if (kind === "project") {
      const ref = db.collection("projects").doc(id);
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpsError("not-found", "Project record was not found.");
      const linkedTasks = await tx.get(db.collection("tasks").where("projectId", "==", id).limit(1));
      if (!linkedTasks.empty) {
        throw new HttpsError("failed-precondition", "This project has linked task records. Remove or reassign those records before deleting the project.");
      }
      const data = snap.data();
      tx.delete(ref);
      await writeRecordAudit(tx, actor, kind, id, "project.deleted", { title: String(data.title || ""), status: String(data.status || "") });
      return;
    }

    const publicRef = db.collection("publicContent").doc(id);
    const publicSnap = await tx.get(publicRef);
    let canonicalRef = null;
    let canonicalSnap = null;
    if (kind === "department") {
      canonicalRef = db.collection("departments").doc(id);
      canonicalSnap = await tx.get(canonicalRef);
      if (!publicSnap.exists && !canonicalSnap.exists) {
        throw new HttpsError("not-found", "Department record was not found.");
      }
      if (publicSnap.exists && publicSnap.data().type !== "department") {
        throw new HttpsError("failed-precondition", "The matching public-content record is not a department.");
      }
      const assignedMembers = await tx.get(db.collection("userProfiles").where("departmentId", "==", id).limit(1));
      if (!assignedMembers.empty) {
        throw new HttpsError("failed-precondition", "This department still has assigned member profiles. Reassign those members before deleting the department.");
      }
      const linkedProjects = await tx.get(db.collection("projects").where("departmentIds", "array-contains", id).limit(1));
      const legacyLinkedProject = await tx.get(db.collection("projects").where("departmentId", "==", id).limit(1));
      if (!linkedProjects.empty || !legacyLinkedProject.empty) {
        throw new HttpsError("failed-precondition", "This department is still referenced by a project. Remove the department from those projects before deleting it.");
      }
      const data = canonicalSnap.exists ? canonicalSnap.data() : publicSnap.data();
      if (canonicalSnap.exists) tx.delete(canonicalRef);
      if (publicSnap.exists) tx.delete(publicRef);
      await writeRecordAudit(tx, actor, kind, id, "department.deleted", {
        title: String(data.title || ""),
        name: String(data.name || ""),
        published: data.published === true
      });
      return;
    }

    if (!publicSnap.exists) throw new HttpsError("not-found", "Published content record was not found.");
    const data = publicSnap.data();
    if (data.type !== kind) {
      throw new HttpsError("failed-precondition", "The selected record does not match the requested type.");
    }
    tx.delete(publicRef);
    await writeRecordAudit(tx, actor, kind, id, `${kind}.deleted`, {
      title: String(data.title || ""),
      name: String(data.name || ""),
      published: data.published === true
    });
  });

  return { ok: true, kind, id };
});

exports.listAuditLogs = onCall({ region: REGION, cors: ["https://modern-innovation-group.web.app", "https://modern-innovation-group.firebaseapp.com"] }, async (request) => {
  await requireFounder(request);
  const snap = await db.collection("auditLogs").orderBy("createdAt", "desc").limit(30).get();
  return {
    events: snap.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        actorUid: String(data.actorUid || ""),
        targetUid: String(data.targetUid || ""),
        action: String(data.action || ""),
        createdAt: data.createdAt && typeof data.createdAt.toMillis === "function" ? data.createdAt.toMillis() : null
      };
    })
  };
});
