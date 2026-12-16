import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

const app = express();
const prisma = new PrismaClient();
const port = Number(process.env.PORT || 4000);
const host = process.env.HOST || "127.0.0.1";
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",").map((value) => value.trim()).filter(Boolean);
const isProduction = process.env.NODE_ENV === "production";
const cookieName = "mig_session";
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
const memberRoles = [
  "DEPARTMENT_DIRECTOR", "PROJECT_MANAGER", "EMPLOYEE",
  "HR_MANAGER", "FINANCE_MANAGER", "VIEWER"
];

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by MIG Cloud CORS policy."));
  },
  methods: ["GET", "POST", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
  credentials: true
}));
app.use(express.json({ limit: "32kb" }));

const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false
});
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many authentication attempts. Try again later." } }
});
app.use("/api", apiLimiter);
app.use("/api/v1/auth", authLimiter);

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}
function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
function setSessionCookie(res, token, maxAge) {
  const secure = isProduction ? "; Secure; SameSite=None" : "; SameSite=Lax";
  res.setHeader("Set-Cookie", `${cookieName}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${Math.floor(maxAge / 1000)}${secure}`);
}
function clearSessionCookie(res) {
  const secure = isProduction ? "; Secure; SameSite=None" : "; SameSite=Lax";
  res.setHeader("Set-Cookie", `${cookieName}=; HttpOnly; Path=/; Max-Age=0${secure}`);
}
function requireAllowedOrigin(req, res, next) {
  const safeMethods = ["GET", "HEAD", "OPTIONS"];
  if (safeMethods.includes(req.method)) return next();

  const origin = req.get("origin");
  if (!origin || !allowedOrigins.includes(origin)) {
    return res.status(403).json({
      error: {
        code: "ORIGIN_NOT_ALLOWED",
        message: "A valid, approved website origin is required for this request."
      }
    });
  }

  next();
}
app.use("/api/v1", requireAllowedOrigin);

const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  fullName: z.string().trim().min(2).max(120),
  joinReason: z.string().trim().min(10).max(1500),
  preferredDepartment: z.string().trim().max(120).optional().default(""),
  skills: z.string().trim().max(1200).optional().default(""),
  availability: z.string().trim().max(80).optional().default("")
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});

async function authenticate(req, res, next) {
  try {
    const token = readCookie(req, cookieName);
    if (!token || token.length > 200) {
      return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
    }
    const session = await prisma.session.findFirst({
      where: { tokenHash: hashToken(token), revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true }
    });
    if (!session || session.user.status !== "ACTIVE") {
      return res.status(401).json({ error: { code: "SESSION_INVALID", message: "Your session is no longer valid." } });
    }
    req.auth = { user: session.user, sessionId: session.id };
    next();
  } catch (error) { next(error); }
}
function requireAdministrator(req, res, next) {
  if (!["FOUNDER", "ADMINISTRATOR"].includes(req.auth?.user?.role)) {
    return res.status(403).json({ error: { code: "FORBIDDEN", message: "Administrator access is required." } });
  }
  next();
}

app.get("/health/live", (_req, res) => {
  res.status(200).json({ status: "ok", service: "mig-cloud", check: "live" });
});
app.get("/health/ready", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", service: "mig-cloud", database: "connected" });
  } catch (error) { next(error); }
});
app.get("/api/v1/system", (_req, res) => {
  res.json({
    name: "MIG Cloud",
    organisation: "Modern Innovation Group",
    version: "0.2.0",
    status: "member-auth-preview",
    capabilities: ["health-checks", "postgresql-connectivity", "member-registration", "session-authentication", "membership-approval"]
  });
});

app.post("/api/v1/auth/register", async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "INVALID_REGISTRATION", message: "Check the registration fields and password requirements.", fields: parsed.error.flatten().fieldErrors } });
  }
  try {
    const input = parsed.data;
    const email = input.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return res.status(409).json({ error: { code: "EMAIL_ALREADY_REGISTERED", message: "An account with this email already exists." } });
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({
      data: {
        email, passwordHash, displayName: input.fullName,
        applicationReason: input.joinReason,
        preferredDepartment: input.preferredDepartment || null,
        skills: input.skills || null,
        availability: input.availability || null,
        status: "PENDING", role: "EMPLOYEE"
      },
      select: { id: true, email: true, displayName: true, status: true, createdAt: true }
    });
    await prisma.auditLog.create({
      data: { action: "MEMBERSHIP_APPLICATION_SUBMITTED", entityType: "USER", entityId: user.id, metadata: { preferredDepartment: input.preferredDepartment || null } }
    });
    return res.status(202).json({ message: "Your MIG membership application has been received. You can sign in after it is approved.", user });
  } catch (error) { next(error); }
});

app.post("/api/v1/auth/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_CREDENTIALS", message: "Enter a valid email and password." } });
  try {
    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
    if (!valid) return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } });
    if (user.status === "PENDING") return res.status(403).json({ error: { code: "MEMBERSHIP_PENDING", message: "Your membership application is awaiting approval." } });
    if (user.status !== "ACTIVE") return res.status(403).json({ error: { code: "ACCOUNT_UNAVAILABLE", message: "This account is not active. Contact MIG administration." } });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + sessionDurationMs);
    await prisma.session.create({ data: { userId: user.id, tokenHash: hashToken(token), expiresAt } });
    setSessionCookie(res, token, sessionDurationMs);
    return res.json({ user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } });
  } catch (error) { next(error); }
});

app.get("/api/v1/auth/me", authenticate, (req, res) => {
  const { id, email, displayName, role, status } = req.auth.user;
  res.json({ user: { id, email, displayName, role, status } });
});
app.post("/api/v1/auth/logout", authenticate, async (req, res, next) => {
  try {
    await prisma.session.update({ where: { id: req.auth.sessionId }, data: { revokedAt: new Date() } });
    clearSessionCookie(res);
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get("/api/v1/admin/membership-applications", authenticate, requireAdministrator, async (req, res, next) => {
  try {
    const applications = await prisma.user.findMany({
      where: { status: "PENDING" },
      select: { id: true, email: true, displayName: true, applicationReason: true, preferredDepartment: true, skills: true, availability: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: 100
    });
    res.json({ applications });
  } catch (error) { next(error); }
});

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  role: z.enum(memberRoles).optional()
});
app.patch("/api/v1/admin/membership-applications/:id", authenticate, requireAdministrator, async (req, res, next) => {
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

      const changed = await tx.user.updateMany({
        where: { id: req.params.id, status: "PENDING" },
        data
      });

      if (changed.count !== 1) return null;

      const updated = await tx.user.findUnique({
        where: { id: req.params.id },
        select: { id: true, email: true, displayName: true, status: true, role: true }
      });

      await tx.auditLog.create({
        data: {
          actorId: req.auth.user.id,
          action: parsed.data.decision === "APPROVE"
            ? "MEMBERSHIP_APPLICATION_APPROVED"
            : "MEMBERSHIP_APPLICATION_REJECTED",
          entityType: "USER",
          entityId: req.params.id,
          metadata: { role: updated.role }
        }
      });

      return updated;
    });

    if (!result) {
      return res.status(404).json({
        error: {
          code: "APPLICATION_NOT_FOUND",
          message: "This pending application was not found."
        }
      });
    }

    res.json({ user: result });
  } catch (error) {
    next(error);
  }
});
app.use((_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found." } });
});
app.use((error, _req, res, _next) => {
  const isOriginError = error.message?.includes("CORS policy");
  if (process.env.NODE_ENV !== "production") console.error("[MIG Cloud]", error);
  else console.error("[MIG Cloud] Request failed:", error.name || "Error");
  res.status(isOriginError ? 403 : 503).json({
    error: {
      code: isOriginError ? "ORIGIN_NOT_ALLOWED" : "SERVICE_UNAVAILABLE",
      message: isOriginError ? "This website origin is not allowed." : "The service is temporarily unavailable."
    }
  });
});

const server = app.listen(port, host, () => {
  console.log(`MIG Cloud listening on http://${host}:${port}`);
});
async function shutdown(signal) {
  console.log(`Received ${signal}; shutting down MIG Cloud.`);
  server.close(async () => { await prisma.$disconnect(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
