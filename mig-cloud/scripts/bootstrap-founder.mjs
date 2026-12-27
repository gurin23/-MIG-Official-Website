import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { initializeApp, applicationDefault, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const prisma = new PrismaClient();
const projectId = process.env.FIREBASE_PROJECT_ID;
const uid = process.env.MIG_BOOTSTRAP_FIREBASE_UID?.trim();
const name = process.env.MIG_BOOTSTRAP_NAME?.trim();

try {
  if (!projectId || !uid || !name) {
    throw new Error("Set FIREBASE_PROJECT_ID, MIG_BOOTSTRAP_FIREBASE_UID and MIG_BOOTSTRAP_NAME in the local environment.");
  }
  if (!getApps().length) {
    let credential = applicationDefault();
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      let serviceAccount;
      try { serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON); }
      catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON."); }
      if (serviceAccount.project_id !== projectId) throw new Error("Firebase service-account project_id does not match FIREBASE_PROJECT_ID.");
      credential = cert(serviceAccount);
    }
    initializeApp({ credential, projectId });
  }
  const identity = await getAuth().getUser(uid);
  if (identity.disabled) throw new Error("The Firebase identity is disabled.");
  if (!identity.email || identity.emailVerified !== true) {
    throw new Error("The Founder Firebase account must have a verified email address.");
  }
  const email = identity.email.trim().toLowerCase();
  const existingFounder = await prisma.user.findFirst({ where: { role: "FOUNDER" } });
  if (existingFounder && existingFounder.firebaseUid !== uid) {
    throw new Error("A different Founder record already exists. No account was changed.");
  }
  const linked = await prisma.user.findUnique({ where: { firebaseUid: uid } });
  if (linked && linked.role !== "FOUNDER") {
    throw new Error("This Firebase identity is already linked to a non-Founder MIG account.");
  }
  const emailRecord = await prisma.user.findUnique({ where: { email } });
  if (emailRecord && emailRecord.firebaseUid && emailRecord.firebaseUid !== uid) {
    throw new Error("This email is already linked to a different Firebase identity.");
  }
  if (existingFounder && existingFounder.id !== emailRecord?.id && existingFounder.id !== linked?.id) {
    throw new Error("A Founder record exists but does not match the Firebase identity or verified email.");
  }
  const founder = linked || emailRecord || await prisma.user.create({
    data: { email, firebaseUid: uid, displayName: name, passwordHash: null, status: "ACTIVE", role: "FOUNDER", emailVerifiedAt: new Date() }
  });
  const updated = await prisma.user.update({
    where: { id: founder.id },
    data: { email, firebaseUid: uid, displayName: name, passwordHash: null, status: "ACTIVE", role: "FOUNDER", emailVerifiedAt: new Date() }
  });
  const activeCommerceAppointment = await prisma.commerceAdminAppointment.findFirst({
    where: { userId: updated.id, revokedAt: null, role: "ADMIN" }
  });
  if (!activeCommerceAppointment) {
    await prisma.commerceAdminAppointment.create({
      data: {
        userId: updated.id,
        appointedById: updated.id,
        role: "ADMIN",
        reason: "Initial Founder bootstrap for MIG Commerce administration."
      }
    });
  }
  await prisma.auditLog.create({
    data: { actorId: updated.id, action: "FOUNDER_FIREBASE_IDENTITY_LINKED", entityType: "USER", entityId: updated.id, metadata: { authProvider: "FIREBASE" } }
  });
  process.stdout.write("Founder Firebase identity linked and Commerce administrator access ensured.\n");
} catch (error) {
  process.stderr.write("Founder bootstrap failed: " + error.message + "\n");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
