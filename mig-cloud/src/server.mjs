import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { PrismaClient } from "@prisma/client";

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
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true
}));
app.use(express.json({ limit: "256kb" }));
app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false
}));

app.get("/health/live", (_req, res) => {
  res.status(200).json({ status: "ok", service: "mig-cloud", check: "live" });
});

app.get("/health/ready", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", service: "mig-cloud", database: "connected" });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/system", (_req, res) => {
  res.json({
    name: "MIG Cloud",
    organisation: "Modern Innovation Group",
    version: "0.1.0",
    status: "foundation",
    capabilities: ["health-checks", "postgresql-connectivity"]
  });
});

app.use((_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found." } });
});

app.use((error, _req, res, _next) => {
  const isOriginError = error.message?.includes("CORS policy");
  if (process.env.NODE_ENV !== "production") {
    console.error("[MIG Cloud]", error);
  } else {
    console.error("[MIG Cloud] Request failed:", error.name || "Error");
  }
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
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
