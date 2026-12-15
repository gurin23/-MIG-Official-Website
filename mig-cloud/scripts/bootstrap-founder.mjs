import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const email = process.env.MIG_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const name = process.env.MIG_BOOTSTRAP_NAME?.trim();
const password = process.env.MIG_BOOTSTRAP_PASSWORD;

try {
  if (!email || !name || !password || password.length < 12) {
    throw new Error("Set MIG_BOOTSTRAP_EMAIL, MIG_BOOTSTRAP_NAME and a MIG_BOOTSTRAP_PASSWORD of at least 12 characters in the local environment.");
  }
  const existingFounder = await prisma.user.findFirst({ where: { role: "FOUNDER" }, select: { id: true } });
  if (existingFounder) throw new Error("A Founder account already exists. Bootstrap is one-time and cannot replace it.");
  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) throw new Error("That email already has an account. Do not overwrite an existing member.");
  const passwordHash = await bcrypt.hash(password, 12);
  const founder = await prisma.user.create({
    data: { email, displayName: name, passwordHash, status: "ACTIVE", role: "FOUNDER", emailVerifiedAt: new Date() },
    select: { id: true, email: true, displayName: true, role: true }
  });
  await prisma.auditLog.create({ data: { actorId: founder.id, action: "FOUNDER_BOOTSTRAPPED", entityType: "USER", entityId: founder.id } });
  process.stdout.write(`Founder account created for ${founder.email}. Clear MIG_BOOTSTRAP_PASSWORD from the environment now.\n`);
} catch (error) {
  process.stderr.write(`Founder bootstrap failed: ${error.message}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
