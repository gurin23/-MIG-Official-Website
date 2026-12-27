import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const actorUid = process.env.MIG_COMMERCE_BOOTSTRAP_ACTOR_UID?.trim();
const adminUid = process.env.MIG_COMMERCE_BOOTSTRAP_ADMIN_UID?.trim();
const reason = process.env.MIG_COMMERCE_BOOTSTRAP_REASON?.trim() || "Initial MIG Commerce administrator appointment.";

try {
  if (!actorUid || !adminUid) {
    throw new Error("Set MIG_COMMERCE_BOOTSTRAP_ACTOR_UID and MIG_COMMERCE_BOOTSTRAP_ADMIN_UID in the local environment.");
  }
  const actor = await prisma.user.findUnique({ where: { firebaseUid: actorUid } });
  if (!actor || actor.status !== "ACTIVE" || actor.role !== "FOUNDER") {
    throw new Error("The bootstrap actor must be the active MIG Founder account. This Founder check is only for the one-time first appointment.");
  }
  const subject = await prisma.user.findUnique({ where: { firebaseUid: adminUid } });
  if (!subject || subject.status !== "ACTIVE") {
    throw new Error("The selected Commerce administrator must already have an active MIG account.");
  }
  await prisma.$transaction(async (tx) => {
    const existingAdmins = await tx.commerceAdminAppointment.count({ where: { role: "ADMIN", revokedAt: null, user: { status: "ACTIVE" } } });
    if (existingAdmins > 0) throw new Error("A Commerce administrator is already appointed. Use the Commerce administration interface for later appointments.");
    const existing = await tx.commerceAdminAppointment.findFirst({ where: { userId: subject.id, revokedAt: null } });
    if (existing) throw new Error("This person already has an active Commerce appointment.");
    const appointment = await tx.commerceAdminAppointment.create({
      data: { userId: subject.id, appointedById: actor.id, role: "ADMIN", reason }
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "COMMERCE_INITIAL_ADMIN_APPOINTED",
        entityType: "COMMERCE_ADMIN_APPOINTMENT",
        entityId: appointment.id,
        metadata: { appointedUserId: subject.id, appointedEmail: subject.email }
      }
    });
  });
  process.stdout.write("Initial MIG Commerce administrator appointment created. Internal MIG roles do not grant ongoing Commerce access.\n");
} catch (error) {
  process.stderr.write("Commerce administrator bootstrap failed: " + error.message + "\n");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
