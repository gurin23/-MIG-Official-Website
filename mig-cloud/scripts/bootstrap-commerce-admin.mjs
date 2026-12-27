import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { COMMERCE_ADMIN_EMAIL, isCommerceAdminEmail } from "../src/commerce-policy.mjs";

const prisma = new PrismaClient();
const actorUid = process.env.MIG_COMMERCE_BOOTSTRAP_ACTOR_UID?.trim();
const adminUid = process.env.MIG_COMMERCE_BOOTSTRAP_ADMIN_UID?.trim();
const reason = process.env.MIG_COMMERCE_BOOTSTRAP_REASON?.trim() || "Initial single-account MIG Commerce administrator appointment.";

try {
  if (!actorUid || !adminUid) {
    throw new Error("Set MIG_COMMERCE_BOOTSTRAP_ACTOR_UID and MIG_COMMERCE_BOOTSTRAP_ADMIN_UID in the local environment.");
  }
  const actor = await prisma.user.findUnique({ where: { firebaseUid: actorUid } });
  if (!actor || actor.status !== "ACTIVE" || actor.role !== "FOUNDER") {
    throw new Error("The bootstrap actor must be the active MIG Founder account. This Founder check is only for the one-time bootstrap.");
  }
  const subject = await prisma.user.findUnique({ where: { firebaseUid: adminUid } });
  if (!subject || subject.status !== "ACTIVE" || !isCommerceAdminEmail(subject.email)) {
    throw new Error("The only permitted MIG Commerce administrator is " + COMMERCE_ADMIN_EMAIL + ". Create/verify that exact MIG account before bootstrapping.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.commerceAdminAppointment.updateMany({
      where: { revokedAt: null, userId: { not: subject.id } },
      data: { revokedAt: new Date() }
    });
    const existing = await tx.commerceAdminAppointment.findFirst({ where: { userId: subject.id, revokedAt: null } });
    let appointment;
    if (existing) {
      appointment = await tx.commerceAdminAppointment.update({ where: { id: existing.id }, data: { role: "ADMIN", reason } });
    } else {
      appointment = await tx.commerceAdminAppointment.create({
        data: { userId: subject.id, appointedById: actor.id, role: "ADMIN", reason }
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "COMMERCE_SINGLE_ADMIN_BOOTSTRAPPED",
        entityType: "COMMERCE_ADMIN_APPOINTMENT",
        entityId: appointment.id,
        metadata: { appointedUserId: subject.id, appointedEmail: COMMERCE_ADMIN_EMAIL, otherAppointmentsRevoked: true }
      }
    });
  });
  process.stdout.write("Single MIG Commerce administrator configured for " + COMMERCE_ADMIN_EMAIL + ". Other active appointments were revoked.\n");
} catch (error) {
  process.stderr.write("Commerce administrator bootstrap failed: " + error.message + "\n");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
