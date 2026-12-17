const { before, after, beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where } = require("firebase/firestore");

const PROJECT_ID = "demo-mig-stage4";
const FOUNDER_UID = "founder-uid";
const FOUNDER_EMAIL = "ibrahimgurinmuhammad@gmail.com";
const ADMIN_UID = "administrator-uid";
const ADMIN_EMAIL = "administrator@example.test";
const INACTIVE_ADMIN_UID = "inactive-administrator-uid";
const SUSPENDED_ADMIN_UID = "suspended-administrator-uid";
const LEGACY_ADMIN_UID = "legacy-admin-uid";
const MEMBER_UID = "member-uid";
const OTHER_UID = "other-uid";
const PROJECT_MANAGER_UID = "project-manager-uid";
const PROJECT_MANAGER_EMAIL = "project-manager@example.test";
const HR_UID = "hr-manager-uid";
const HR_EMAIL = "hr-manager@example.test";
const FINANCE_UID = "finance-manager-uid";
const FINANCE_EMAIL = "finance-manager@example.test";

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
    await adminSetDoc(adminDoc(db, "admins", SUSPENDED_ADMIN_UID), {
      active: true,
      email: "suspended-admin@example.test",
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
    await adminSetDoc(adminDoc(db, "userProfiles", ADMIN_UID), {
      uid: ADMIN_UID,
      email: ADMIN_EMAIL,
      status: "active",
      role: "employee"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", SUSPENDED_ADMIN_UID), {
      uid: SUSPENDED_ADMIN_UID,
      email: "suspended-admin@example.test",
      status: "suspended",
      role: "employee",
      suspensionReason: "Repeated policy violations",
      suspendedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "userProfiles", MEMBER_UID), {
      uid: MEMBER_UID,
      email: "member@example.test",
      status: "active",
      role: "employee",
      departmentId: "engineering"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", "pending-applicant-uid"), {
      uid: "pending-applicant-uid", email: "applicant@example.test", status: "pending"
    });
    await adminSetDoc(adminDoc(db, "announcements", "published-member-update"), {
      title: "MIG update", message: "Welcome to MIG.", important: false, published: true,
      createdBy: FOUNDER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "announcements", "draft-member-update"), {
      title: "Draft", message: "Not published.", important: false, published: false,
      createdBy: FOUNDER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "userProfiles", OTHER_UID), {
      uid: OTHER_UID,
      email: "other@example.test",
      status: "active",
      role: "viewer"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", PROJECT_MANAGER_UID), {
      uid: PROJECT_MANAGER_UID,
      email: PROJECT_MANAGER_EMAIL,
      status: "active",
      role: "project_manager"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", FINANCE_UID), {uid: FINANCE_UID, email: FINANCE_EMAIL, status: "active", role: "finance_manager"});
    await adminSetDoc(adminDoc(db, "userProfiles", HR_UID), {
      uid: HR_UID, email: HR_EMAIL, status: "active", role: "hr_manager"
    });
    await adminSetDoc(adminDoc(db, "userProfiles", "department-director-uid"), {
      uid: "department-director-uid",
      email: "director@example.test",
      status: "active",
      role: "department_director",
      departmentId: "engineering"
    });
    await adminSetDoc(adminDoc(db, "auditLogs", "existing-event"), {
      actorUid: FOUNDER_UID,
      targetUid: MEMBER_UID,
      action: "member.approved",
      createdAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "tasks", "confidential-task"), {
      title: "Unassigned private task", assigneeUids: []
    });
    await adminSetDoc(adminDoc(db, "tasks", "assigned-task"), {
      title: "Member task", description: "Prepare a status update", assigneeUid: MEMBER_UID,
      assigneeUids: [MEMBER_UID], dueDate: "2026-12-10", status: "open",
      createdBy: FOUNDER_UID, createdAt: new Date(), updatedAt: new Date()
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
      teamUids: [OTHER_UID],
      departmentId: "finance"
    });
    await adminSetDoc(adminDoc(db, "projects", "engineering-project"), {
      title: "Engineering project",
      teamUids: [OTHER_UID],
      departmentId: "engineering"
    });
    await adminSetDoc(adminDoc(db, "projects", "pm-project"), {
      title: "PM Project", teamUids: [PROJECT_MANAGER_UID, MEMBER_UID], departmentId: "engineering"
    });
    await adminSetDoc(adminDoc(db, "projectMilestones", "pm-existing-milestone"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "Prototype approved",
      description: "Prototype meets agreed criteria", dueDate: "2026-12-20", status: "planned",
      createdBy: PROJECT_MANAGER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "projectMilestones", "pm-completed-milestone"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "Beta release",
      description: "Beta release meets acceptance criteria", dueDate: "2026-12-22", status: "completed",
      createdBy: PROJECT_MANAGER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "projectMilestones", "private-completed-milestone"), {
      projectId: "private-project", projectTitle: "Private Project", title: "Finance pilot",
      description: "Pilot ready for review", dueDate: "2026-12-24", status: "completed",
      createdBy: OTHER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "projectReviews", "pm-pending-review"), {
      projectId: "pm-project", projectTitle: "PM Project", milestoneId: "pm-completed-milestone",
      milestoneTitle: "Beta release", requestNote: "Please review the completed beta release.",
      status: "pending", requestedBy: PROJECT_MANAGER_UID, requestedByName: "Project Manager",
      requestedAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "projectReviews", "private-pending-review"), {
      projectId: "private-project", projectTitle: "Private Project", milestoneId: "private-completed-milestone",
      milestoneTitle: "Finance pilot", requestNote: "Please review the finance pilot.",
      status: "pending", requestedBy: OTHER_UID, requestedByName: "Other member",
      requestedAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "projectRisks", "pm-existing-risk"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "Supplier delay",
      description: "A supplier may miss the delivery window", impact: "medium",
      mitigation: "Identify an alternative supplier", status: "open",
      createdBy: PROJECT_MANAGER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "tasks", "pm-existing-task"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "PM task", description: "",
      assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID], dueDate: "2026-12-12", status: "open",
      createdBy: PROJECT_MANAGER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "taskUpdates", "pm-existing-update"), {
      taskId: "pm-existing-task", projectId: "pm-project", status: "in_progress",
      note: "Initial implementation is underway", createdBy: MEMBER_UID,
      createdByName: "Member", createdAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "taskUpdates", "pm-existing-update"), {
      taskId: "pm-existing-task", projectId: "pm-project", status: "in_progress",
      note: "Initial implementation is underway", createdBy: MEMBER_UID,
      createdByName: "Member", createdAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "tasks", "other-project-task"), {
      projectId: "private-project", projectTitle: "Private Project", title: "Private task", description: "",
      assigneeUid: OTHER_UID, assigneeUids: [OTHER_UID], dueDate: "2026-12-12", status: "open",
      createdBy: OTHER_UID, createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "leaveRequests", "member-leave"), {
      requesterUid: MEMBER_UID, displayName: "Member", leaveType: "annual",
      startDate: "2026-12-20", endDate: "2026-12-22", reason: "Family matter",
      status: "pending", createdAt: new Date(), updatedAt: new Date()
    });
    await adminSetDoc(adminDoc(db, "leaveRequests", "other-leave"), {
      requesterUid: OTHER_UID, displayName: "Other member", leaveType: "personal",
      startDate: "2026-12-24", endDate: "2026-12-24", reason: "Personal matter",
      status: "pending", createdAt: new Date(), updatedAt: new Date()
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

  it("allows pending applicants to read published noticeboard updates only", async () => {
    const db = userDb("pending-applicant-uid", "applicant@example.test");
    await assertSucceeds(getDoc(doc(db, "announcements", "published-member-update")));
    const published = await assertSucceeds(getDocs(query(collection(db, "announcements"), where("published", "==", true))));
    assert.equal(published.size, 1);
    await assertFails(getDoc(doc(db, "announcements", "draft-member-update")));
  });

  it("denies unauthenticated profile reads", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "userProfiles", MEMBER_UID)));
  });

  it("allows a signed-in user to create only their own initial pending profile", async () => {
    const db = userDb("new-user", "new@example.test");
    await assertSucceeds(setDoc(doc(db, "userProfiles", "new-user"), {
      uid: "new-user",
      email: "new@example.test",
      displayName: "New User",
      status: "pending",
      termsAcceptance: { accepted: true, version: "1.0", acceptedAt: new Date() },
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(db, "userProfiles", "no-terms"), {
      uid: "no-terms", email: "new@example.test", displayName: "No Terms",
      status: "pending", createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(db, "userProfiles", "someone-else"), {
      uid: "someone-else",
      email: "new@example.test",
      displayName: "New User",
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(db, "userProfiles", "another-user"), {
      uid: "another-user",
      email: "new@example.test",
      displayName: "New User",
      status: "active",
      role: "administrator",
      createdAt: new Date(),
      updatedAt: new Date()
    }));
  });

  it("allows a member to submit a validated membership application with their pending profile", async () => {
    const db = userDb("applicant-uid", "applicant@example.test");
    await assertSucceeds(setDoc(doc(db, "userProfiles", "applicant-uid"), {
      uid: "applicant-uid", email: "applicant@example.test", displayName: "Applicant",
      status: "pending", termsAcceptance: { accepted: true, version: "1.0", acceptedAt: new Date() }, application: {
        joinReason: "I want to contribute to MIG projects.",
        preferredDepartment: "Technology & Engineering",
        skills: "Basic web development",
        availability: "Part-time"
      }, createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(db, "userProfiles", "bad-applicant"), {
      uid: "bad-applicant", email: "applicant@example.test", displayName: "Applicant",
      status: "pending", application: { joinReason: "x".repeat(1600), preferredDepartment: "", skills: "", availability: "" },
      createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("allows members to change only their own display name", async () => {
    const db = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(updateDoc(doc(db, "userProfiles", MEMBER_UID), {
      displayName: "Updated Member",
      updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(db, "userProfiles", MEMBER_UID), {
      role: "finance_manager",
      updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(db, "userProfiles", OTHER_UID), {
      displayName: "Impersonated",
      updatedAt: new Date()
    }));
  });

  it("allows only the Founder to approve a pending member with a valid role and audit event", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "departments", "engineering"), { name: "Engineering" });
      await adminSetDoc(adminDoc(db, "userProfiles", "pending-applicant"), {
        uid: "pending-applicant", email: "pending@example.test", status: "pending", role: null, departmentId: null
      });
    });
    const profileRef = doc(founderDb, "userProfiles", "pending-applicant");
    const auditRef = doc(collection(founderDb, "auditLogs"));
    const { runTransaction, serverTimestamp } = require("firebase/firestore");
    await assertSucceeds(runTransaction(founderDb, async tx => {
      tx.update(profileRef, {
        status: "active", role: "employee", departmentId: "engineering",
        reviewedAt: serverTimestamp(), reviewedBy: FOUNDER_UID, updatedAt: serverTimestamp()
      });
      tx.set(auditRef, {
        actorUid: FOUNDER_UID, targetUid: "pending-applicant", action: "member.approved",
        before: { status: "pending", role: null },
        after: { status: "active", role: "employee", departmentId: "engineering" },
        createdAt: serverTimestamp()
      });
    }));
    await assertFails(updateDoc(profileRef, { role: "administrator" }));
  });

  it("allows the Founder to reject a pending member with a matching audit event", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "userProfiles", "reject-applicant"), {
        uid: "reject-applicant", email: "reject@example.test", status: "pending", role: null
      });
    });
    const profileRef = doc(founderDb, "userProfiles", "reject-applicant");
    const auditRef = doc(collection(founderDb, "auditLogs"));
    const { runTransaction, serverTimestamp } = require("firebase/firestore");
    await assertSucceeds(runTransaction(founderDb, async tx => {
      tx.update(profileRef, {
        status: "rejected", role: null, departmentId: null,
        reviewedAt: serverTimestamp(), reviewedBy: FOUNDER_UID, updatedAt: serverTimestamp()
      });
      tx.set(auditRef, {
        actorUid: FOUNDER_UID, targetUid: "reject-applicant", action: "member.rejected",
        before: { status: "pending", role: null, departmentId: null },
        after: { status: "rejected", role: null, departmentId: null },
        createdAt: serverTimestamp()
      });
    }));
  });

  it("allows audited Founder role and status changes but rejects unmatched audit events", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const profileRef = doc(founderDb, "userProfiles", MEMBER_UID);
    const auditRef = doc(collection(founderDb, "auditLogs"));
    const { runTransaction, serverTimestamp } = require("firebase/firestore");
    await assertSucceeds(runTransaction(founderDb, async tx => {
      const snap = await tx.get(profileRef);
      const before = snap.data();
      const after = { status: "active", role: "project_manager", departmentId: null };
      tx.update(profileRef, {
        ...after, reviewedAt: serverTimestamp(), reviewedBy: FOUNDER_UID, updatedAt: serverTimestamp()
      });
      tx.set(auditRef, {
        actorUid: FOUNDER_UID, targetUid: MEMBER_UID, action: "member.role_updated",
        before: { status: before.status, role: before.role, departmentId: before.departmentId || null },
        after, createdAt: serverTimestamp()
      });
    }));
    await assertFails(setDoc(doc(collection(founderDb, "auditLogs")), {
      actorUid: FOUNDER_UID, targetUid: MEMBER_UID, action: "member.suspended",
      before: { status: "active", role: "employee", departmentId: null },
      after: { status: "active", role: "employee", departmentId: null },
      createdAt: new Date()
    }));
  });

  it("requires a suspension reason, blocks suspended member access, and allows audited reactivation", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const profileRef = doc(founderDb, "userProfiles", MEMBER_UID);
    const auditRef = doc(collection(founderDb, "auditLogs"));
    const { runTransaction, serverTimestamp } = require("firebase/firestore");

    await assertFails(updateDoc(profileRef, {
      status: "suspended", role: "employee", departmentId: "engineering",
      reviewedAt: new Date(), reviewedBy: FOUNDER_UID, updatedAt: new Date()
    }));

    await assertSucceeds(runTransaction(founderDb, async tx => {
      const snap = await tx.get(profileRef);
      const before = snap.data();
      const after = { status: "suspended", role: before.role, departmentId: before.departmentId };
      tx.update(profileRef, {
        ...after,
        suspensionReason: "Repeated policy violations",
        suspendedAt: serverTimestamp(),
        reviewedAt: serverTimestamp(),
        reviewedBy: FOUNDER_UID,
        updatedAt: serverTimestamp()
      });
      tx.set(auditRef, {
        actorUid: FOUNDER_UID, targetUid: MEMBER_UID, action: "member.suspended",
        before: { status: before.status, role: before.role, departmentId: before.departmentId },
        after, createdAt: serverTimestamp()
      });
    }));

    await assertFails(getDoc(doc(memberDb, "projects", "assigned-project")));
    await assertFails(getDocs(collection(memberDb, "announcements")));

    const reactivationAudit = doc(collection(founderDb, "auditLogs"));
    await assertSucceeds(runTransaction(founderDb, async tx => {
      const snap = await tx.get(profileRef);
      const before = snap.data();
      const after = { status: "active", role: before.role, departmentId: before.departmentId };
      tx.update(profileRef, {
        ...after, suspensionReason: "", suspendedAt: null,
        reviewedAt: serverTimestamp(), reviewedBy: FOUNDER_UID, updatedAt: serverTimestamp()
      });
      tx.set(reactivationAudit, {
        actorUid: FOUNDER_UID, targetUid: MEMBER_UID, action: "member.reactivated",
        before: { status: before.status, role: before.role, departmentId: before.departmentId },
        after, createdAt: serverTimestamp()
      });
    }));
    await assertSucceeds(getDoc(doc(memberDb, "projects", "assigned-project")));
  });

  it("denies organisation-wide access to an Administrator whose membership is suspended", async () => {
    const db = userDb(SUSPENDED_ADMIN_UID, "suspended-admin@example.test");
    await assertFails(getDoc(doc(db, "projects", "private-project")));
    await assertFails(setDoc(doc(db, "tasks", "blocked-admin-task"), {
      title: "Must be blocked", description: "", assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID],
      dueDate: "2026-12-15", status: "open", createdBy: SUSPENDED_ADMIN_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("rejects approval audit entries that do not match a pending-to-active transition", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "userProfiles", "already-active"), {
        uid: "already-active", email: "active@example.test", status: "active",
        role: "employee", departmentId: "engineering", reviewedBy: FOUNDER_UID,
        reviewedAt: new Date()
      });
    });
    await assertFails(setDoc(doc(collection(founderDb, "auditLogs")), {
      actorUid: FOUNDER_UID, targetUid: "already-active", action: "member.approved",
      before: { status: "pending", role: null },
      after: { status: "active", role: "employee", departmentId: "engineering" },
      createdAt: new Date()
    }));
  });

  it("does not recognise the Founder when the administrator marker email differs", async () => {
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "admins", FOUNDER_UID), {
        active: true, email: "different@example.test"
      });
    });
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertFails(getDoc(doc(founderDb, "userProfiles", MEMBER_UID)));
  });

  it("denies ordinary members and the Founder from making unapproved role-only changes", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    await assertFails(updateDoc(doc(founderDb, "userProfiles", MEMBER_UID), {
      role: "finance_manager"
    }));
    await assertFails(updateDoc(doc(memberDb, "userProfiles", MEMBER_UID), {
      status: "active", role: "administrator"
    }));
  });

  it("allows pending applicants to message only the Founder through their own private inbox", async () => {
    const applicantUid = "pending-applicant";
    const applicantDb = userDb(applicantUid, "applicant@example.test");
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const otherApplicantDb = userDb("other-applicant", "other-applicant@example.test");
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "userProfiles", applicantUid), {uid:applicantUid,email:"applicant@example.test",displayName:"Applicant",status:"pending"});
      await adminSetDoc(adminDoc(db, "userProfiles", "other-applicant"), {uid:"other-applicant",email:"other-applicant@example.test",displayName:"Other Applicant",status:"pending"});
    });
    const conversation = doc(applicantDb, "founderConversations", applicantUid);
    await assertSucceeds(setDoc(conversation, {applicantUid,applicantName:"Applicant",applicantEmail:"applicant@example.test",status:"open",createdAt:new Date(),updatedAt:new Date()}));
    await assertSucceeds(getDoc(conversation));
    await assertFails(getDoc(doc(otherApplicantDb, "founderConversations", applicantUid)));
    await assertFails(getDocs(collection(otherApplicantDb, "founderConversations")));
    await assertSucceeds(addDoc(collection(applicantDb, "founderConversations", applicantUid, "messages"), {text:"Hello Founder",senderUid:applicantUid,senderName:"Applicant",senderRole:"applicant",createdAt:new Date()}));
    const messages = await getDocs(collection(founderDb, "founderConversations", applicantUid, "messages"));
    assert.equal(messages.size, 1);
    await assertSucceeds(addDoc(collection(founderDb, "founderConversations", applicantUid, "messages"), {text:"Thank you for contacting MIG.",senderUid:FOUNDER_UID,senderName:"Founder",senderRole:"founder",createdAt:new Date()}));
    await assertFails(addDoc(collection(otherApplicantDb, "founderConversations", applicantUid, "messages"), {text:"Intrusion",senderUid:"other-applicant",senderName:"Other Applicant",senderRole:"applicant",createdAt:new Date()}));
    await assertFails(getDoc(doc(applicantDb, "chatRooms", "general")));
    await assertFails(setDoc(doc(applicantDb, "chatRooms", "fake-direct"), {type:"direct",members:[applicantUid,FOUNDER_UID],createdBy:applicantUid,createdAt:new Date()}));
  });

  it("does not allow approved members or suspended applicants to use the applicant inbox", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const suspendedDb = userDb("suspended-applicant", "suspended@example.test");
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "userProfiles", "suspended-applicant"), {uid:"suspended-applicant",email:"suspended@example.test",displayName:"Suspended",status:"suspended"});
    });
    await assertFails(setDoc(doc(memberDb, "founderConversations", MEMBER_UID), {applicantUid:MEMBER_UID,applicantName:"Member",applicantEmail:"member@example.test",status:"open",createdAt:new Date(),updatedAt:new Date()}));
    await assertFails(setDoc(doc(suspendedDb, "founderConversations", "suspended-applicant"), {applicantUid:"suspended-applicant",applicantName:"Suspended",applicantEmail:"suspended@example.test",status:"open",createdAt:new Date(),updatedAt:new Date()}));
  });

  it("restricts chat rooms and messages to approved room participants", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const otherDb = userDb(OTHER_UID, "other@example.test");
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "userProfiles", OTHER_UID), {
        uid: OTHER_UID, email: "other@example.test", status: "active", role: "employee"
      });
    });
    await assertSucceeds(setDoc(doc(founderDb, "chatRooms", "general"), {
      title: "General", type: "public", createdBy: FOUNDER_UID, createdAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(memberDb, "chatRooms", "general")));
    await assertSucceeds(setDoc(doc(memberDb, "chatRooms", "dm_member_other"), {
      type: "direct", title: "Private conversation",
      members: [MEMBER_UID, OTHER_UID], createdBy: MEMBER_UID, createdAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(otherDb, "chatRooms", "dm_member_other")));
    const memberReceipt = doc(memberDb, "chatRooms", "dm_member_other", "readReceipts", MEMBER_UID);
    await assertSucceeds(setDoc(memberReceipt, {uid:MEMBER_UID,lastReadAt:new Date()}));
    await assertSucceeds(getDoc(memberReceipt));
    await assertFails(setDoc(doc(otherDb, "chatRooms", "dm_member_other", "readReceipts", MEMBER_UID), {uid:MEMBER_UID,lastReadAt:new Date()}));
    const memberTyping = doc(memberDb, "chatRooms", "dm_member_other", "typing", MEMBER_UID);
    await assertSucceeds(setDoc(memberTyping, {uid:MEMBER_UID,displayName:"Member",typing:true,updatedAt:new Date()}));
    await assertSucceeds(deleteDoc(memberTyping));
    await assertFails(setDoc(doc(otherDb, "chatRooms", "dm_member_other", "typing", MEMBER_UID), {uid:MEMBER_UID,displayName:"Member",typing:true,updatedAt:new Date()}));
    await assertFails(getDoc(doc(userDb("outsider-uid", "outsider@example.test"), "chatRooms", "dm_member_other")));
    const messageRef = doc(memberDb, "chatRooms", "dm_member_other", "messages", "message-1");
    await assertSucceeds(setDoc(messageRef, {
      text: "Hello", senderUid: MEMBER_UID, senderName: "Member",
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(updateDoc(messageRef, {
      text: "Edited message", updatedAt: new Date(), editedAt: new Date()
    }));
    await assertFails(updateDoc(messageRef, { senderUid: OTHER_UID, text: "Impersonated" }));
    await assertFails(deleteDoc(doc(otherDb, "chatRooms", "dm_member_other", "messages", "message-1")));
    await assertSucceeds(deleteDoc(messageRef));
  });

  it("allows verified administrators to access only chat rooms they belong to", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    const outsiderDb = userDb(OTHER_UID, "other@example.test");
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "chatRooms", "admin-group"), {
        type: "group", title: "Admin team", members: [MEMBER_UID, ADMIN_UID],
        createdBy: MEMBER_UID, createdAt: new Date()
      });
    });
    await assertSucceeds(getDoc(doc(adminDb, "chatRooms", "admin-group")));
    await assertSucceeds(getDocs(query(collection(adminDb, "chatRooms"), where("members", "array-contains", ADMIN_UID))));
    await assertFails(getDoc(doc(outsiderDb, "chatRooms", "admin-group")));
    await assertSucceeds(setDoc(doc(adminDb, "chatRooms", "admin-group", "messages", "admin-message"), {
      text: "Hello team", senderUid: ADMIN_UID, senderName: "Administrator",
      createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("denies pending members from creating or reading chat rooms", async () => {
    const pendingDb = userDb("pending-uid", "pending@example.test");
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "userProfiles", "pending-uid"), {
        uid: "pending-uid", email: "pending@example.test", status: "pending"
      });
    });
    await assertFails(setDoc(doc(pendingDb, "chatRooms", "general"), {
      type: "public", title: "General"
    }));
  });

  it("allows the Founder to publish announcements and approved members to read them", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const announcement = {
      title: "MIG update",
      message: "The member workspace is ready.",
      important: true,
      published: true,
      createdBy: FOUNDER_UID,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    await assertSucceeds(setDoc(doc(founderDb, "announcements", "welcome"), announcement));
    await assertSucceeds(getDoc(doc(memberDb, "announcements", "welcome")));
    await assertFails(setDoc(doc(memberDb, "announcements", "forged"), announcement));
    await assertFails(updateDoc(doc(memberDb, "announcements", "welcome"), { message: "Changed" }));
  });

  it("allows members to write only their own announcement dismissal receipt", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(setDoc(doc(memberDb, "announcementReads", "welcome_member-uid"), {
      announcementId: "welcome",
      uid: MEMBER_UID,
      dismissedAt: new Date()
    }));
    await assertFails(setDoc(doc(memberDb, "announcementReads", "welcome_other-uid"), {
      announcementId: "welcome",
      uid: OTHER_UID,
      dismissedAt: new Date()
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
    await assertSucceeds(getDoc(doc(db, "tasks", "confidential-task")));
    await assertSucceeds(getDoc(doc(db, "tasks", "assigned-task")));
    await assertFails(getDoc(doc(db, "settings", "internal-settings")));
  });

  it("allows an Administrator when the Firebase email differs only by letter case", async () => {
    const db = userDb(ADMIN_UID, ADMIN_EMAIL.toUpperCase());
    await assertSucceeds(setDoc(doc(db, "departments", "case-insensitive-admin"), {
      name: "Case-insensitive administrator department"
    }));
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

  it("allows active members to read only their assigned department record", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(getDoc(doc(memberDb, "departments", "engineering")));
    await assertFails(getDoc(doc(memberDb, "departments", "another-department")));
    await assertFails(getDocs(collection(memberDb, "departments")));
  });

  it("scopes Department Director project visibility to their assigned department", async () => {
    const directorDb = userDb("department-director-uid", "director@example.test");
    const result = await assertSucceeds(getDocs(query(
      collection(directorDb, "projects"), where("departmentId", "==", "engineering")
    )));
    assert.deepEqual(result.docs.map(item => item.id).sort(), ["engineering-project", "pm-project"]);
    await assertSucceeds(getDoc(doc(directorDb, "projects", "engineering-project")));
    await assertFails(getDoc(doc(directorDb, "projects", "private-project")));
    const employeeDb = userDb(MEMBER_UID, "member@example.test");
    await assertFails(getDocs(query(
      collection(employeeDb, "projects"), where("departmentId", "==", "engineering")
    )));
  });

  it("allows active members to read only projects assigned to their UID", async () => {
    const db = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(getDoc(doc(db, "projects", "assigned-project")));
    await assertFails(getDoc(doc(db, "projects", "private-project")));
  });

  it("allows a member workspace query to return only projects containing that member UID", async () => {
    const db = userDb(MEMBER_UID, "member@example.test");
    const result = await assertSucceeds(getDocs(query(
      collection(db, "projects"),
      where("teamUids", "array-contains", MEMBER_UID)
    )));
    assert.deepEqual(result.docs.map(item => item.id).sort(), ["assigned-project", "pm-project"]);
  });

  it("allows members to read only assigned tasks and update only their own progress", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    await assertSucceeds(getDoc(doc(memberDb, "tasks", "assigned-task")));
    const assignedTasks = await assertSucceeds(getDocs(query(
      collection(memberDb, "tasks"), where("assigneeUids", "array-contains", MEMBER_UID)
    )));
    assert.deepEqual(assignedTasks.docs.map(item => item.id).sort(), ["assigned-task", "pm-existing-task"]);
    await assertFails(getDocs(query(
      collection(memberDb, "tasks"), where("assigneeUids", "array-contains", OTHER_UID)
    )));
    await assertFails(getDoc(doc(memberDb, "tasks", "confidential-task")));
    await assertSucceeds(updateDoc(doc(memberDb, "tasks", "assigned-task"), {
      status: "in_progress", updatedAt: new Date()
    }));
    await assertSucceeds(updateDoc(doc(memberDb, "tasks", "assigned-task"), {
      status: "blocked", updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(memberDb, "tasks", "assigned-task"), {
      title: "Take ownership of another task", updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(memberDb, "tasks", "confidential-task"), {
      status: "completed", updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(memberDb, "tasks", "member-task"), {
      title: "Unauthorised", description: "", assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID], dueDate: "",
      status: "open", createdBy: MEMBER_UID, createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("scopes Project Manager task creation, assignment, reads and deletion to their project team", async () => {
    const pmDb = userDb(PROJECT_MANAGER_UID, PROJECT_MANAGER_EMAIL);
    await assertSucceeds(setDoc(doc(pmDb, "tasks", "pm-created-task"), {
      projectId: "pm-project", projectTitle: "PM Project",
      title: "Prepare prototype", description: "Build the first prototype",
      assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID],
      dueDate: "2026-12-15", status: "open", createdBy: PROJECT_MANAGER_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(pmDb, "tasks", "wrong-project-task"), {
      projectId: "private-project", projectTitle: "Private Project",
      title: "Out of scope", description: "",
      assigneeUid: OTHER_UID, assigneeUids: [OTHER_UID],
      dueDate: "2026-12-15", status: "open", createdBy: PROJECT_MANAGER_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(pmDb, "tasks", "wrong-assignee-task"), {
      projectId: "pm-project", projectTitle: "PM Project",
      title: "Invalid assignee", description: "",
      assigneeUid: OTHER_UID, assigneeUids: [OTHER_UID],
      dueDate: "2026-12-15", status: "open", createdBy: PROJECT_MANAGER_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(pmDb, "tasks", "pm-existing-task")));
    await assertFails(getDoc(doc(pmDb, "tasks", "other-project-task")));
    const result = await assertSucceeds(getDocs(query(
      collection(pmDb, "tasks"), where("projectId", "==", "pm-project")
    )));
    assert.deepEqual(result.docs.map(item => item.id).sort(), ["pm-created-task", "pm-existing-task"]);
    await assertSucceeds(updateDoc(doc(pmDb, "tasks", "pm-existing-task"), {
      title: "Updated PM task", updatedAt: new Date()
    }));
    await assertFails(deleteDoc(doc(pmDb, "tasks", "other-project-task")));
    await assertSucceeds(deleteDoc(doc(pmDb, "tasks", "pm-existing-task")));
  });

  it("scopes project milestones and delivery risks to project teams and their Department Director", async () => {
    const pmDb = userDb(PROJECT_MANAGER_UID, PROJECT_MANAGER_EMAIL);
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const directorDb = userDb("department-director-uid", "director@example.test");
    const outsiderDb = userDb(OTHER_UID, "other@example.test");

    await assertSucceeds(setDoc(doc(pmDb, "projectMilestones", "pm-new-milestone"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "Beta release",
      description: "Release candidate is accepted", dueDate: "2026-12-22", status: "planned",
      createdBy: PROJECT_MANAGER_UID, createdAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(setDoc(doc(pmDb, "projectRisks", "pm-new-risk"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "Testing delay",
      description: "Testing capacity may delay delivery", impact: "high",
      mitigation: "Reserve a test window", status: "open",
      createdBy: PROJECT_MANAGER_UID, createdAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(memberDb, "projectMilestones", "pm-existing-milestone")));
    await assertSucceeds(getDoc(doc(memberDb, "projectRisks", "pm-existing-risk")));
    await assertSucceeds(getDoc(doc(directorDb, "projectMilestones", "pm-existing-milestone")));
    await assertSucceeds(getDoc(doc(directorDb, "projectRisks", "pm-existing-risk")));
    await assertFails(getDoc(doc(outsiderDb, "projectMilestones", "pm-existing-milestone")));
    await assertFails(getDoc(doc(outsiderDb, "projectRisks", "pm-existing-risk")));
    await assertSucceeds(updateDoc(doc(pmDb, "projectMilestones", "pm-existing-milestone"), {
      status: "in_progress", updatedAt: new Date()
    }));
    await assertSucceeds(updateDoc(doc(pmDb, "projectRisks", "pm-existing-risk"), {
      status: "mitigating", updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(memberDb, "projectMilestones", "pm-existing-milestone"), {
      status: "completed", updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(outsiderDb, "projectRisks", "foreign-risk"), {
      projectId: "pm-project", projectTitle: "PM Project", title: "Unauthorised risk",
      description: "Should be denied", impact: "low", mitigation: "",
      status: "open", createdBy: OTHER_UID, createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("records immutable task progress updates for assignees and exposes project history to authorised leads", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const outsiderDb = userDb(OTHER_UID, "other@example.test");
    const pmDb = userDb(PROJECT_MANAGER_UID, PROJECT_MANAGER_EMAIL);
    const directorDb = userDb("department-director-uid", "director@example.test");

    await assertSucceeds(setDoc(doc(memberDb, "taskUpdates", "member-progress-update"), {
      taskId: "assigned-task", status: "blocked", note: "Waiting for approved source material",
      createdBy: MEMBER_UID, createdByName: "Member", createdAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(memberDb, "taskUpdates", "member-progress-update")));
    await assertFails(getDoc(doc(outsiderDb, "taskUpdates", "member-progress-update")));
    await assertFails(updateDoc(doc(memberDb, "taskUpdates", "member-progress-update"), {
      note: "Altered after submission"
    }));
    await assertFails(deleteDoc(doc(memberDb, "taskUpdates", "member-progress-update")));
    await assertSucceeds(getDoc(doc(pmDb, "taskUpdates", "pm-existing-update")));
    await assertSucceeds(getDoc(doc(directorDb, "taskUpdates", "pm-existing-update")));
    await assertFails(setDoc(doc(outsiderDb, "taskUpdates", "foreign-progress-update"), {
      taskId: "assigned-task", status: "completed", note: "Unauthorised update",
      createdBy: OTHER_UID, createdByName: "Outsider", createdAt: new Date()
    }));
  });

  it("accepts supported task priority values and rejects unknown values", async () => {
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    await assertSucceeds(setDoc(doc(adminDb, "tasks", "high-priority-task"), {
      title: "Critical release review", description: "Review the release",
      assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID], dueDate: "2026-12-20",
      priority: "high", status: "open", createdBy: ADMIN_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(adminDb, "tasks", "invalid-priority-task"), {
      title: "Invalid priority", description: "",
      assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID], dueDate: "",
      priority: "critical", status: "open", createdBy: ADMIN_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("records immutable task progress updates for assignees and exposes project history to authorised leads", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const outsiderDb = userDb(OTHER_UID, "other@example.test");
    const pmDb = userDb(PROJECT_MANAGER_UID, PROJECT_MANAGER_EMAIL);
    const directorDb = userDb("department-director-uid", "director@example.test");

    await assertSucceeds(setDoc(doc(memberDb, "taskUpdates", "member-progress-update"), {
      taskId: "assigned-task", status: "blocked", note: "Waiting for approved source material",
      createdBy: MEMBER_UID, createdByName: "Member", createdAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(memberDb, "taskUpdates", "member-progress-update")));
    await assertFails(getDoc(doc(outsiderDb, "taskUpdates", "member-progress-update")));
    await assertFails(updateDoc(doc(memberDb, "taskUpdates", "member-progress-update"), {
      note: "Altered after submission"
    }));
    await assertFails(deleteDoc(doc(memberDb, "taskUpdates", "member-progress-update")));
    await assertSucceeds(getDoc(doc(pmDb, "taskUpdates", "pm-existing-update")));
    await assertSucceeds(getDoc(doc(directorDb, "taskUpdates", "pm-existing-update")));
    await assertFails(setDoc(doc(outsiderDb, "taskUpdates", "foreign-progress-update"), {
      taskId: "assigned-task", status: "completed", note: "Unauthorised update",
      createdBy: OTHER_UID, createdByName: "Outsider", createdAt: new Date()
    }));
  });

  it("accepts supported task priority values and rejects unknown values", async () => {
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    await assertSucceeds(setDoc(doc(adminDb, "tasks", "high-priority-task"), {
      title: "Critical release review", description: "Review the release",
      assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID], dueDate: "2026-12-20",
      priority: "high", status: "open", createdBy: ADMIN_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(adminDb, "tasks", "invalid-priority-task"), {
      title: "Invalid priority", description: "",
      assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID], dueDate: "",
      priority: "critical", status: "open", createdBy: ADMIN_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
  });

  it("enforces project milestone review requests and scoped immutable decisions", async () => {
    const pmDb = userDb(PROJECT_MANAGER_UID, PROJECT_MANAGER_EMAIL);
    const directorDb = userDb("department-director-uid", "director@example.test");
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const outsiderDb = userDb(OTHER_UID, "other@example.test");

    await assertSucceeds(setDoc(doc(pmDb, "projectReviews", "pm-new-review"), {
      projectId: "pm-project", projectTitle: "PM Project",
      milestoneId: "pm-completed-milestone", milestoneTitle: "Beta release",
      requestNote: "The completed beta is ready for review.", status: "pending",
      requestedBy: PROJECT_MANAGER_UID, requestedByName: "Project Manager",
      requestedAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(pmDb, "projectReviews", "pm-review-not-complete"), {
      projectId: "pm-project", projectTitle: "PM Project",
      milestoneId: "pm-existing-milestone", milestoneTitle: "Prototype approved",
      requestNote: "Review this milestone.", status: "pending",
      requestedBy: PROJECT_MANAGER_UID, requestedByName: "Project Manager",
      requestedAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(getDoc(doc(directorDb, "projectReviews", "pm-pending-review")));
    await assertFails(getDoc(doc(directorDb, "projectReviews", "private-pending-review")));
    await assertFails(updateDoc(doc(pmDb, "projectReviews", "pm-pending-review"), {
      status: "approved", decisionNote: "Self-approved", reviewedBy: PROJECT_MANAGER_UID,
      reviewedByName: "Project Manager", reviewedAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(updateDoc(doc(directorDb, "projectReviews", "pm-pending-review"), {
      status: "approved", decisionNote: "The beta meets the stated acceptance criteria.",
      reviewedBy: "department-director-uid", reviewedByName: "Department Director",
      reviewedAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(directorDb, "projectReviews", "private-pending-review"), {
      status: "rejected", decisionNote: "Outside my department.",
      reviewedBy: "department-director-uid", reviewedByName: "Department Director",
      reviewedAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(updateDoc(doc(founderDb, "projectReviews", "private-pending-review"), {
      status: "rejected", decisionNote: "Revise the pilot scope before approval.",
      reviewedBy: FOUNDER_UID, reviewedByName: "Founder",
      reviewedAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(updateDoc(doc(outsiderDb, "projectReviews", "pm-new-review"), {
      status: "approved", decisionNote: "Unauthorised decision.",
      reviewedBy: OTHER_UID, reviewedByName: "Outsider",
      reviewedAt: new Date(), updatedAt: new Date()
    }));
  });

  it("allows an active Administrator to create valid operational records", async () => {
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    await assertSucceeds(setDoc(doc(adminDb, "tasks", "approved-task"), {
      title: "Prepare weekly report", description: "Collect updates", assigneeUid: MEMBER_UID, assigneeUids: [MEMBER_UID],
      dueDate: "2026-12-10", status: "open", createdBy: ADMIN_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(setDoc(doc(adminDb, "calendarEvents", "team-meeting"), {
      title: "Team meeting", description: "Weekly check-in", startsAt: "2026-12-10T10:00",
      createdBy: ADMIN_UID, createdAt: new Date(), updatedAt: new Date()
    }));
    await assertSucceeds(setDoc(doc(adminDb, "documents", "handbook"), {
      title: "Member handbook", description: "Internal guide", url: "https://example.test/handbook",
      createdBy: ADMIN_UID, createdAt: new Date(), updatedAt: new Date()
    }));
  });


  it("restricts leave requests to the requester, HR Manager and Founder", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const otherDb = userDb(OTHER_UID, "other@example.test");
    const hrDb = userDb(HR_UID, HR_EMAIL);
    await assertSucceeds(getDoc(doc(memberDb, "leaveRequests", "member-leave")));
    await assertFails(getDoc(doc(memberDb, "leaveRequests", "other-leave")));
    await assertSucceeds(getDoc(doc(hrDb, "leaveRequests", "member-leave")));
    await assertSucceeds(getDocs(query(collection(hrDb, "leaveRequests"))));
    await assertSucceeds(getDocs(query(collection(memberDb, "leaveRequests"), where("requesterUid", "==", MEMBER_UID))));
    await assertFails(getDocs(query(collection(otherDb, "leaveRequests"), where("requesterUid", "==", MEMBER_UID))));
  });

  it("allows employees to submit only their own valid leave requests", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const payload = {
      requesterUid: MEMBER_UID, displayName: "Member", leaveType: "annual",
      startDate: "2026-12-20", endDate: "2026-12-22", reason: "Family matter",
      status: "pending", createdAt: new Date(), updatedAt: new Date()
    };
    await assertSucceeds(setDoc(doc(memberDb, "leaveRequests", "new-request"), payload));
    await assertFails(setDoc(doc(memberDb, "leaveRequests", "for-someone-else"), {...payload, requesterUid: OTHER_UID}));
    await assertFails(setDoc(doc(memberDb, "leaveRequests", "invalid-dates"), {...payload, endDate: "2026-12-01"}));
  });

  it("allows only HR or Founder to decide a pending leave request", async () => {
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const hrDb = userDb(HR_UID, HR_EMAIL);
    const decision = {status:"approved", reviewedBy:HR_UID, reviewedAt:new Date(), updatedAt:new Date()};
    await assertFails(updateDoc(doc(memberDb, "leaveRequests", "member-leave"), decision));
    await assertSucceeds(updateDoc(doc(hrDb, "leaveRequests", "member-leave"), decision));
    await assertFails(deleteDoc(doc(hrDb, "leaveRequests", "member-leave")));
  });

  it("allows HR Managers to list membership profiles but not Administrators", async () => {
    const hrDb = userDb(HR_UID, HR_EMAIL);
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    await assertSucceeds(getDocs(query(collection(hrDb, "userProfiles"))));
    await assertFails(getDocs(query(collection(adminDb, "userProfiles"))));
  });


  it("restricts finance registers to Finance Manager and Founder", async () => {
    const financeDb=userDb(FINANCE_UID,FINANCE_EMAIL);
    const memberDb=userDb(MEMBER_UID,"member@example.test");
    const hrDb=userDb(HR_UID,HR_EMAIL);
    const adminDb=userDb(ADMIN_UID,ADMIN_EMAIL);
    await assertSucceeds(getDocs(query(collection(financeDb,"financeTransactions"))));
    await assertSucceeds(getDocs(query(collection(financeDb,"financeBudgets"))));
    for(const db of [memberDb,hrDb,adminDb]){
      await assertFails(getDocs(query(collection(db,"financeTransactions"))));
      await assertFails(getDocs(query(collection(db,"financeBudgets"))));
    }
  });
  it("allows Finance Manager to create valid append-only transactions", async () => {
    const db=userDb(FINANCE_UID,FINANCE_EMAIL);
    const entry={type:"income",title:"Membership dues",category:"Membership",amount:25000,currency:"NGN",transactionDate:"2026-12-10",reference:"RCPT-001",notes:"Verified receipt",createdBy:FINANCE_UID,createdAt:new Date()};
    await assertSucceeds(setDoc(doc(db,"financeTransactions","valid-income"),entry));
    await assertSucceeds(setDoc(doc(db,"financeTransactions","valid-expense"),{...entry,type:"expenditure"}));
    await assertFails(setDoc(doc(db,"financeTransactions","invalid-amount"),{...entry,amount:-10}));
    await assertFails(setDoc(doc(db,"financeTransactions","wrong-creator"),{...entry,createdBy:MEMBER_UID}));
    await assertFails(updateDoc(doc(db,"financeTransactions","valid-income"),{amount:1}));
    await assertFails(deleteDoc(doc(db,"financeTransactions","valid-income")));
  });
  it("allows only Finance Manager and Founder to create valid budgets", async () => {
    const db=userDb(FINANCE_UID,FINANCE_EMAIL),memberDb=userDb(MEMBER_UID,"member@example.test");
    const budget={title:"Engineering Q1",scope:"department",period:"2027-Q1",amount:500000,currency:"NGN",notes:"Planning allocation",createdBy:FINANCE_UID,createdAt:new Date(),updatedAt:new Date()};
    await assertSucceeds(setDoc(doc(db,"financeBudgets","engineering-q1"),budget));
    await assertFails(setDoc(doc(memberDb,"financeBudgets","unauthorised"),{...budget,createdBy:MEMBER_UID}));
    await assertFails(setDoc(doc(db,"financeBudgets","invalid-scope"),{...budget,scope:"personal"}));
    await assertSucceeds(updateDoc(doc(db,"financeBudgets","engineering-q1"),{amount:550000,updatedAt:new Date()}));
    await assertFails(deleteDoc(doc(db,"financeBudgets","engineering-q1")));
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

  it("denies direct client deletion of projects, departments and public content for administrators and the Founder", async () => {
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    for (const db of [adminDb, founderDb]) {
      await assertFails(deleteDoc(doc(db, "projects", "private-project")));
      await assertFails(deleteDoc(doc(db, "departments", "engineering")));
      await assertFails(deleteDoc(doc(db, "publicContent", "draft")));
    }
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
  it("allows only the Founder to create and read valid subsidiary records", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    const adminDb = userDb(ADMIN_UID, ADMIN_EMAIL);
    const memberDb = userDb(MEMBER_UID, "member@example.test");
    const subsidiary = {
      name: "MIG Data Sub",
      summary: "Digital data services business unit.",
      website: "https://example.test",
      status: "planning",
      parentGroup: "Modern Innovation Group",
      createdBy: FOUNDER_UID,
      updatedBy: FOUNDER_UID,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    await assertSucceeds(setDoc(doc(founderDb, "subsidiaries", "mig-data-sub"), subsidiary));
    await assertSucceeds(getDoc(doc(founderDb, "subsidiaries", "mig-data-sub")));
    await assertFails(getDoc(doc(adminDb, "subsidiaries", "mig-data-sub")));
    await assertFails(getDoc(doc(memberDb, "subsidiaries", "mig-data-sub")));
    await assertFails(setDoc(doc(adminDb, "subsidiaries", "unauthorised"), {
      ...subsidiary, name: "Unauthorised", createdBy: ADMIN_UID, updatedBy: ADMIN_UID
    }));
  });

  it("rejects invalid subsidiary fields and prevents subsidiary deletion", async () => {
    const founderDb = userDb(FOUNDER_UID, FOUNDER_EMAIL);
    await assertFails(setDoc(doc(founderDb, "subsidiaries", "invalid-status"), {
      name: "Invalid", summary: "Invalid status test", status: "secret",
      parentGroup: "Modern Innovation Group", createdBy: FOUNDER_UID, updatedBy: FOUNDER_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await assertFails(setDoc(doc(founderDb, "subsidiaries", "wrong-parent"), {
      name: "Invalid", summary: "Wrong parent group", status: "planning",
      parentGroup: "Other Group", createdBy: FOUNDER_UID, updatedBy: FOUNDER_UID,
      createdAt: new Date(), updatedAt: new Date()
    }));
    await testEnv.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const { setDoc: adminSetDoc, doc: adminDoc } = require("firebase/firestore");
      await adminSetDoc(adminDoc(db, "subsidiaries", "protected"), {
        name: "Protected", summary: "Deletion must be disabled", status: "active",
        parentGroup: "Modern Innovation Group", createdBy: FOUNDER_UID, updatedBy: FOUNDER_UID,
        createdAt: new Date(), updatedAt: new Date()
      });
    });
    await assertFails(deleteDoc(doc(founderDb, "subsidiaries", "protected")));
  });

});
