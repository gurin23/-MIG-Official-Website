const { before, after, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection } = require("firebase/firestore");

const PROJECT_ID = "demo-mig-stage4";
const FOUNDER_UID = "founder-uid";
const FOUNDER_EMAIL = "ibrahimgurinmuhammad@gmail.com";
const ADMIN_UID = "administrator-uid";
const ADMIN_EMAIL = "administrator@example.test";
const INACTIVE_ADMIN_UID = "inactive-administrator-uid";
const LEGACY_ADMIN_UID = "legacy-admin-uid";
const MEMBER_UID = "member-uid";
const OTHER_UID = "other-uid";

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8")
    }
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
    await adminSetDoc(adminDoc(db, "admins", FOUNDER_UID), {
      active: true,
      email: FOUNDER_EMAIL
    });
    await adminSetDoc(adminDoc(db, "admins", ADMIN_UID), {
      active: true,
      email: ADMIN_EMAIL,
      accessLevel: "administrator"
    });
    await adminSetDoc(adminDoc(db, "admins", INACTIVE_ADMIN_UID), {
      active: false,
      email: "inactive@example.test",
      accessLevel: "administrator"
    });
    await adminSetDoc(adminDoc(db, "admins", LEGACY_ADMIN_UID), {
      active: true,
      email: "legacy-admin@example.test"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", FOUNDER_UID), {
      uid: FOUNDER_UID,
      email: FOUNDER_EMAIL,
      status: "active",
      role: "founder"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", MEMBER_UID), {
      uid: MEMBER_UID,
      email: "member@example.test",
      status: "active",
      role: "employee"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", OTHER_UID), {
      uid: OTHER_UID,
      email: "other@example.test",
      status: "active",
      role: "viewer"
    });
    await adminSetDoc(adminDoc(db, "auditLogs", "existing-event"), {
      actorUid: FOUNDER_UID,
      targetUid: MEMBER_UID,
      action: "member.approved",
      createdAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "tasks", "confidential-task"), {
      title: "Founder-only task record"
    });
    await adminSetDoc(adminDoc(db, "departments", "engineering"), {
      name: "Engineering",
      active: true
    });
    await adminSetDoc(adminDoc(db, "settings", "internal-settings"), {
      name: "Founder-only settings"
    });
    await adminSetDoc(adminDoc(db, "projects", "assigned-project"), {
      teamUids: [MEMBER_UID]
    });
    await adminSetDoc(adminDoc(db, "projects", "private-project"), {
      teamUids: [OTHER_UID]
    });
    await adminSetDoc(adminDoc(db, "publicContent", "published"), {
      published: true,
      title: "Public"
    });
    await adminSetDoc(adminDoc(db, "publicContent", "draft"), {
      published: false,
      title: "Draft"
    });
  });
});

function userDb(uid, email) {
  return testEnv.authenticatedContext(uid, { email }).firestore();
}

describe("MIG Firestore Stage 4 security rules", () => {
  it("allows a signed-in member to read only their own profile", async () => {
    const db = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(getDoc(doc(db, "userProfiles", MEMBER_UID)));
    await assertFails(getDoc(doc(db, "userProfiles", OTHER_UID)));
  });

  it("denies unauthenticated profile reads", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "userProfiles", MEMBER_UID)));
  });

  it("denies browser-side profile creation, even for a pending self-profile", async () => {
    const db = userDb("new-user", "new@example.test");
    await assertFails(setDoc(doc(db, "userProfiles", "new-user"), {
      uid: "new-user",
      email: "new@example.test",
      displayName: "New User",
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date()
    }));
  });

  it("denies browser-side profile changes by the member and by the Founder", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertFails(updateDoc(doc(memberDb, "userProfiles", MEMBER_UID), {
      role: "finance_manager"
    }));
    await assertFails(updateDoc(doc(founderDb, "userProfiles", MEMBER_UID), {
      role: "finance_manager"
    }));
  });

  it("allows the verified Founder to read the member directory", async () => {
    const db = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertSucceeds(getDoc(doc(db, "userProfiles", MEMBER_UID)));
  });

  it("allows a separately provisioned Administrator to access organisation records without Founder identity", async () => {
    const db = userDb(ADMIN_UID, ADMIN_EMAIL);
    await assertSucceeds(getDoc(doc(db, "projects", "private-project")));
    await assertSucceeds(setDoc(doc(db, "departments", "admin-managed"), {
      name: "Admin-managed department"
    }));
    await assertSucceeds(getDoc(doc(db, "publicContent", "draft")));
    await assertFails(getDoc(doc(db, "userProfiles", MEMBER_UID)));
    await assertFails(getDoc(doc(db, "auditLogs", "existing-event")));
    await assertFails(getDoc(doc(db, "tasks", "confidential-task")));
    await assertFails(getDoc(doc(db, "settings", "internal-settings")));
  });

  it("denies organisation-wide access to an inactive Administrator marker", async () => {
    const db = userDb(INACTIVE_ADMIN_UID, "inactive@example.test");
    await assertFails(getDoc(doc(db, "projects", "private-project")));
    await assertFails(getDoc(doc(db, "auditLogs", "existing-event")));
  });
  it("denies organisation-wide access to an active marker without Founder identity or Administrator access level", async () => {
    const db = userDb(LEGACY_ADMIN_UID, "legacy-admin@example.test");
    await assertFails(getDoc(doc(db, "projects", "private-project")));
    await assertFails(getDoc(doc(db, "auditLogs", "existing-event")));
  });



  it("denies all client creation, update and deletion of audit history", async () => {
    const db = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertFails(addDoc(collection(db, "auditLogs"), {
      actorUid: FOUNDER_UID,
      targetUid: MEMBER_UID,
      action: "forged.event",
      createdAt: new Date()
    }));
    await assertFails(updateDoc(doc(db, "auditLogs", "existing-event"), {
      action: "rewritten.event"
    }));
    const { deleteDoc } = require("firebase/firestore");
    await assertFails(deleteDoc(doc(db, "auditLogs", "existing-event")));
  });

  it("denies client changes to administrator markers", async () => {
    const db = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertFails(updateDoc(doc(db, "admins", FOUNDER_UID), {
      active: false
    }));
    await assertFails(setDoc(doc(db, "admins", "new-admin"), {
      active: true,
      email: "new-admin@example.test"
    }));
  });

  it("allows active members to read only projects assigned to their UID", async () => {
    const db = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(getDoc(doc(db, "projects", "assigned-project")));
    await assertFails(getDoc(doc(db, "projects", "private-project")));
  });

  it("allows public reads only for published content", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, "publicContent", "published")));
    await assertFails(getDoc(doc(db, "publicContent", "draft")));
  });

  it("preserves Founder access to internal department administration", async () => {
    const db = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertSucceeds(setDoc(doc(db, "departments", "engineering"), {
      name: "Engineering"
    }));
  });

  it("allows an active Administrator to delete organisation register records through the permitted data boundary", async () => {
    const db = userDb(ADMIN_UID, ADMIN_EMAIL);
    await assertSucceeds(deleteDoc(doc(db, "projects", "private-project")));
    await assertSucceeds(deleteDoc(doc(db, "departments", "engineering")));
    await assertSucceeds(deleteDoc(doc(db, "publicContent", "draft")));
  });

  it("denies an ordinary member from deleting projects, departments or public content", async () => {
    const db = userDb(MEMBER_UID, "member@example.test");
    await assertFails(deleteDoc(doc(db, "projects", "assigned-project")));
    await assertFails(deleteDoc(doc(db, "departments", "engineering")));
    await assertFails(deleteDoc(doc(db, "publicContent", "published")));
  });

  it("denies unmatched collections by default", async () => {
    const db = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertFails(getDoc(doc(db, "privateSecrets", "anything")));
  });
});
