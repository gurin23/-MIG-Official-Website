import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { PrismaClient } from "@prisma/client";
import { initializeApp, applicationDefault, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { z } from "zod";
import { MEMBER_ASSIGNABLE_ROLES, isActiveMember, hasAdministratorAccess } from "./access-policy.mjs";
import { createCommerceRouter } from "./commerce-routes-v2.mjs";

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) throw new Error("FIREBASE_PROJECT_ID must be configured.");
if (!getApps().length) {
  let credential = applicationDefault();
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    let serviceAccount;
    try {
      serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    } catch {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.");
    }
    if (serviceAccount.project_id !== projectId) {
      throw new Error("Firebase service-account project_id does not match FIREBASE_PROJECT_ID.");
    }
    credential = cert(serviceAccount);
  }
  initializeApp({ credential, projectId });
}
const firebaseAuth = getAuth();
const app = express();
const prisma = new PrismaClient();
const port = Number(process.env.PORT || 4000);
const host = process.env.HOST || "127.0.0.1";
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",").map((value) => value.trim()).filter(Boolean);
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by MIG Cloud CORS policy."));
  },
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: false
}));
app.use(express.json({ limit: "32kb" }));

const apiLimiter = rateLimit({
  windowMs: 60_000, limit: 120,
  standardHeaders: "draft-7", legacyHeaders: false
});
const authLimiter = rateLimit({
  windowMs: 15 * 60_000, limit: 20,
  standardHeaders: "draft-7", legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many authentication requests. Try again later." } }
});
app.use("/api", apiLimiter);
app.use("/api/v1/auth", authLimiter);

function requireAllowedOrigin(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (!origin || !allowedOrigins.includes(origin)) {
    return res.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "A valid, approved website origin is required." } });
  }
  next();
}
app.use("/api/v1", requireAllowedOrigin);

async function authenticate(req, res, next) {
  try {
    const header = req.get("authorization") || "";
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match || match[1].length > 8192) {
      return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "A Firebase ID token is required." } });
    }
    const decoded = await firebaseAuth.verifyIdToken(match[1], true);
    if (decoded.aud !== projectId || decoded.iss !== "https://securetoken.google.com/" + projectId) {
      return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "The identity token is not valid for this MIG project." } });
    }
    req.firebaseUser = decoded;
    next();
  } catch {
    return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Your sign-in has expired or is no longer valid. Sign in again." } });
  }
}

async function loadMember(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { firebaseUid: req.firebaseUser.uid } });
    if (!user) return res.status(404).json({ error: { code: "MEMBERSHIP_NOT_REGISTERED", message: "Submit a MIG membership application to continue." } });
    req.auth = { user };
    next();
  } catch (error) { next(error); }
}
function requireActiveMember(req, res, next) {
  if (!isActiveMember(req.auth?.user)) {
    const pending = req.auth?.user?.status === "PENDING";
    return res.status(403).json({ error: {
      code: pending ? "MEMBERSHIP_PENDING" : "ACCOUNT_UNAVAILABLE",
      message: pending ? "Your MIG membership application is awaiting approval." : "This MIG account is not active. Contact MIG administration."
    } });
  }
  next();
}
function requireAdministrator(req, res, next) {
  if (!hasAdministratorAccess(req.auth?.user)) {
    return res.status(403).json({ error: { code: "FORBIDDEN", message: "Administrator access is required." } });
  }
  next();
}

app.get("/health/live", (_req, res) => {
  res.status(200).json({ status: "ok", service: "mig-cloud", check: "live" });
});
app.get("/health/ready", async (_req, res, next) => {
  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    res.status(200).json({ status: "ok", service: "mig-cloud", database: "connected" });
  } catch (error) { next(error); }
});
app.get("/api/v1/system", (_req, res) => {
  res.json({
    name: "MIG Cloud",
    organisation: "Modern Innovation Group",
    version: "0.4.0",
    status: "marketplace-api-preview",
    capabilities: ["health-checks", "postgresql-connectivity", "firebase-id-token-verification", "membership-registration", "role-based-access", "membership-approval", "commerce-accounts", "seller-applications", "seller-profiles", "multi-store-management", "store-team-memberships", "commerce-admin-appointments", "product-catalogue", "seller-product-management", "customer-cart", "order-requests", "store-moderation"]
  });
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  joinReason: z.string().trim().min(10).max(1500),
  preferredDepartment: z.string().trim().max(120).optional().default(""),
  skills: z.string().trim().max(1200).optional().default(""),
  availability: z.string().trim().max(80).optional().default("")
});

app.post("/api/v1/auth/register", authenticate, async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "INVALID_REGISTRATION", message: "Check the membership application fields.", fields: parsed.error.flatten().fieldErrors } });
  }
  const identity = req.firebaseUser;
  const email = typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "";
  if (!email || identity.email_verified !== true) {
    return res.status(403).json({ error: { code: "VERIFIED_EMAIL_REQUIRED", message: "Verify the email address on your Firebase account before applying for MIG membership." } });
  }
  try {
    const existingByUid = await prisma.user.findUnique({ where: { firebaseUid: identity.uid } });
    if (existingByUid) {
      return res.status(200).json({ message: "A MIG membership application already exists for this account.", user: {
        id: existingByUid.id, email: existingByUid.email, displayName: existingByUid.displayName,
        status: existingByUid.status, role: existingByUid.role, createdAt: existingByUid.createdAt
      } });
    }
    const existingByEmail = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existingByEmail) {
      return res.status(409).json({ error: { code: "ACCOUNT_LINK_REQUIRED", message: "This email is already associated with a MIG record. Contact MIG administration for secure account linking." } });
    }
    const input = parsed.data;
    const user = await prisma.user.create({
      data: {
        firebaseUid: identity.uid, email, passwordHash: null,
        displayName: input.fullName,
        applicationReason: input.joinReason,
        preferredDepartment: input.preferredDepartment || null,
        skills: input.skills || null,
        availability: input.availability || null,
        emailVerifiedAt: new Date(), status: "PENDING", role: "EMPLOYEE"
      },
      select: { id: true, email: true, displayName: true, status: true, role: true, createdAt: true }
    });
    await prisma.auditLog.create({
      data: { action: "MEMBERSHIP_APPLICATION_SUBMITTED", entityType: "USER", entityId: user.id, metadata: { preferredDepartment: input.preferredDepartment || null, authProvider: "FIREBASE" } }
    });
    return res.status(202).json({ message: "Your MIG membership application has been received and is awaiting approval.", user });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ error: { code: "ACCOUNT_ALREADY_REGISTERED", message: "This Firebase account is already linked to a MIG record." } });
    next(error);
  }
});

app.get("/api/v1/auth/me", authenticate, loadMember, (req, res) => {
  const { id, email, displayName, role, status, createdAt } = req.auth.user;
  res.json({ user: { id, email, displayName, role, status, createdAt } });
});

// Firebase client SDK owns sign-out and refresh-token lifecycle. This endpoint
// confirms the caller's identity but deliberately does not revoke all devices.
app.post("/api/v1/auth/logout", authenticate, (_req, res) => res.status(204).end());

app.get("/api/v1/admin/membership-applications", authenticate, loadMember, requireActiveMember, requireAdministrator, async (_req, res, next) => {
  try {
    const applications = await prisma.user.findMany({
      where: { status: "PENDING" },
      select: { id: true, email: true, displayName: true, applicationReason: true, preferredDepartment: true, skills: true, availability: true, createdAt: true },
      orderBy: { createdAt: "asc" }, take: 100
    });
    res.json({ applications });
  } catch (error) { next(error); }
});

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  role: z.enum(MEMBER_ASSIGNABLE_ROLES).optional()
});
app.patch("/api/v1/admin/membership-applications/:id", authenticate, loadMember, requireActiveMember, requireAdministrator, async (req, res, next) => {
  const parsed = decisionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_DECISION", message: "Choose APPROVE or REJECT and, when approving, a permitted member role." } });
  if (parsed.data.decision === "APPROVE" && !parsed.data.role) {
    return res.status(400).json({ error: { code: "ROLE_REQUIRED", message: "Choose a member role before approving." } });
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      const data = parsed.data.decision === "APPROVE"
        ? { status: "ACTIVE", role: parsed.data.role, approvedAt: new Date(), approvedById: req.auth.user.id }
        : { status: "DISABLED", approvedAt: new Date(), approvedById: req.auth.user.id };
      const changed = await tx.user.updateMany({ where: { id: req.params.id, status: "PENDING" }, data });
      if (changed.count !== 1) return null;
      const updated = await tx.user.findUnique({
        where: { id: req.params.id },
        select: { id: true, email: true, displayName: true, status: true, role: true }
      });
      await tx.auditLog.create({
        data: {
          actorId: req.auth.user.id,
          action: parsed.data.decision === "APPROVE" ? "MEMBERSHIP_APPLICATION_APPROVED" : "MEMBERSHIP_APPLICATION_REJECTED",
          entityType: "USER", entityId: req.params.id, metadata: { role: updated.role }
        }
      });
      return updated;
    });
    if (!result) return res.status(404).json({ error: { code: "APPLICATION_NOT_FOUND", message: "This pending application was not found." } });
    res.json({ user: result });
  } catch (error) { next(error); }
});

app.use("/api/v1/commerce", createCommerceRouter({ prisma, authenticate }));

app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found." } }));
app.use((error, _req, res, _next) => {
  const isOriginError = error.message?.includes("CORS policy");
  if (process.env.NODE_ENV !== "production") console.error("[MIG Cloud]", error);
  else console.error("[MIG Cloud] Request failed:", error.name || "Error");
  res.status(isOriginError ? 403 : 503).json({ error: {
    code: isOriginError ? "ORIGIN_NOT_ALLOWED" : "SERVICE_UNAVAILABLE",
    message: isOriginError ? "This website origin is not allowed." : "The service is temporarily unavailable."
  } });
});

const server = app.listen(port, host, () => console.log("MIG Cloud listening on " + host + ":" + port));
async function shutdown(signal) {
  console.log("Received " + signal + "; shutting down MIG Cloud.");
  server.close(async () => { await prisma.$disconnect(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
