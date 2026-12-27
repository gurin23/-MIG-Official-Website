import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { COMMERCE_ADMIN_EMAIL, isCommerceAdminEmail, hasStorePermission, hasActiveCommerceAppointment, hasCommerceAdminRole } from "./commerce-policy.mjs";

const applicationInput = z.object({
  businessName: z.string().trim().min(2).max(160),
  businessDescription: z.string().trim().max(1500).optional().default(""),
  contactPhone: z.string().trim().max(32).optional().default(""),
  businessAddress: z.string().trim().max(300).optional().default("")
});
const storeInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1200).optional().default("")
});
const productInput = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(3000).optional().default(""),
  category: z.string().trim().min(2).max(80),
  price: z.coerce.number().positive().max(1_000_000_000),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  imageUrl: z.string().url().max(2048).refine((v) => v.startsWith("https://"), "Product images must use HTTPS.").optional().or(z.literal(""))
});
const cartInput = z.object({ productId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(99) });
const quantityInput = z.object({ quantity: z.coerce.number().int().min(1).max(99) });
const decisionInput = z.object({ decision: z.enum(["APPROVE", "REJECT"]) });
const storeDecisionInput = z.object({ status: z.enum(["ACTIVE", "REJECTED", "SUSPENDED"]) });
const teamInput = z.object({ email: z.string().email().max(254), role: z.enum(["MANAGER", "PRODUCT_MANAGER", "ORDER_MANAGER", "VIEWER"]) });
const teamRoleInput = z.object({ role: z.enum(["MANAGER", "PRODUCT_MANAGER", "ORDER_MANAGER", "VIEWER"]) });
const orderDecisionInput = z.object({ decision: z.enum(["ACCEPT", "REJECT"]), note: z.string().trim().max(1000).optional().default("") });
const checkoutInput = z.object({ customerMessage: z.string().trim().max(1000).optional().default("") });

function slugify(value) {
  return value.normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 110);
}
function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}
function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}
async function getAccount(req, prisma) {
  const identity = req.firebaseUser;
  const email = typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "";
  if (!email || identity.email_verified !== true) throw fail(403, "VERIFIED_EMAIL_REQUIRED", "A verified email address is required for MIG Commerce.");
  return prisma.commerceAccount.upsert({
    where: { firebaseUid: identity.uid },
    create: { firebaseUid: identity.uid, email, displayName: typeof identity.name === "string" ? identity.name.slice(0, 120) : null },
    update: { email, ...(typeof identity.name === "string" ? { displayName: identity.name.slice(0, 120) } : {}) }
  });
}
async function getCommerceAdmin(req, prisma) {
  const identity = req.firebaseUser;
  if (identity.email_verified !== true || !isCommerceAdminEmail(identity.email)) {
    throw fail(403, "COMMERCE_ADMIN_REQUIRED", "Only the designated MIG Commerce administrator account can access this area.");
  }
  const user = await prisma.user.findUnique({ where: { firebaseUid: identity.uid } });
  if (!user || user.status !== "ACTIVE" || !isCommerceAdminEmail(user.email)) throw fail(403, "COMMERCE_ADMIN_REQUIRED", "The designated administrator must have an active, matching MIG account.");
  const appointment = await prisma.commerceAdminAppointment.findFirst({
    where: { userId: user.id, revokedAt: null, role: "ADMIN" }
  }) || await prisma.commerceAdminAppointment.findFirst({
    where: { userId: user.id, revokedAt: null, role: "MODERATOR" },
    orderBy: { appointedAt: "desc" }
  });
  if (!hasActiveCommerceAppointment(appointment)) throw fail(403, "COMMERCE_ADMIN_REQUIRED", "Your account has no active MIG Commerce administrator appointment.");
  return { user, appointment };
}
async function getMembership(req, prisma, storeId) {
  const account = await getAccount(req, prisma);
  const membership = await prisma.storeMembership.findFirst({
    where: { storeId, accountId: account.id, revokedAt: null },
    include: { store: true }
  });
  if (!membership) throw fail(403, "STORE_ACCESS_DENIED", "You do not have an active membership in this store.");
  return { account, membership, store: membership.store };
}
function requireRole(membership, permission) {
  if (!hasStorePermission(membership.role, permission)) throw fail(403, "STORE_PERMISSION_DENIED", "Your store role does not permit this action.");
}
function productSelect() {
  return { id: true, name: true, slug: true, description: true, category: true, price: true, currency: true, stock: true, imageUrl: true, status: true, createdAt: true };
}
async function writeCommerceAudit(tx, action, entityType, entityId, actorAccountId, details = {}) {
  await tx.auditLog.create({
    data: {
      action, entityType, entityId,
      metadata: { ...(actorAccountId ? { actorAccountId } : {}), ...details }
    }
  });
}

export function createCommerceRouter({ prisma, authenticate }) {
  const router = Router();

  router.get("/products", async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim().slice(0, 100);
      const category = String(req.query.category || "").trim().slice(0, 80);
      const take = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 24, 1), 60);
      const products = await prisma.commerceProduct.findMany({
        where: {
          status: "ACTIVE", store: { status: "ACTIVE" },
          ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
          ...(q ? { OR: [
            { name: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { category: { contains: q, mode: "insensitive" } },
            { store: { name: { contains: q, mode: "insensitive" }, status: "ACTIVE" } }
          ] } : {})
        },
        take, orderBy: { createdAt: "desc" },
        select: { ...productSelect(), store: { select: { id: true, name: true, slug: true } } }
      });
      res.json({ products });
    } catch (error) { next(error); }
  });

  router.get("/categories", async (_req, res, next) => {
    try {
      const rows = await prisma.commerceProduct.groupBy({
        by: ["category"], where: { status: "ACTIVE", store: { status: "ACTIVE" } },
        _count: { _all: true }, orderBy: { category: "asc" }
      });
      res.json({ categories: rows.map((row) => ({ name: row.category, productCount: row._count._all })) });
    } catch (error) { next(error); }
  });

  router.get("/stores", async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim().slice(0, 100);
      const stores = await prisma.commerceStore.findMany({
        where: { status: "ACTIVE", ...(q ? { name: { contains: q, mode: "insensitive" } } : {}) },
        take: 30, orderBy: { createdAt: "desc" },
        select: { id: true, name: true, slug: true, description: true, createdAt: true, _count: { select: { products: { where: { status: "ACTIVE" } } } } }
      });
      res.json({ stores });
    } catch (error) { next(error); }
  });

  router.get("/stores/:slug", async (req, res, next) => {
    try {
      const store = await prisma.commerceStore.findFirst({
        where: { slug: req.params.slug, status: "ACTIVE" },
        select: { id: true, name: true, slug: true, description: true, createdAt: true, _count: { select: { products: { where: { status: "ACTIVE" } } } } }
      });
      if (!store) return sendError(res, 404, "STORE_NOT_FOUND", "This store is not available.");
      res.json({ store });
    } catch (error) { next(error); }
  });

  router.get("/stores/:slug/products", async (req, res, next) => {
    try {
      const products = await prisma.commerceProduct.findMany({
        where: { store: { slug: req.params.slug, status: "ACTIVE" }, status: "ACTIVE" },
        take: 60, orderBy: { createdAt: "desc" }, select: productSelect()
      });
      res.json({ products });
    } catch (error) { next(error); }
  });

  router.get("/account", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      res.json({ account: { id: account.id, email: account.email, displayName: account.displayName, createdAt: account.createdAt } });
    } catch (error) { next(error); }
  });

  async function submitApplication(req, res, next, raw) {
    const parsed = applicationInput.safeParse(raw);
    if (!parsed.success) return sendError(res, 400, "INVALID_SELLER_APPLICATION", "Provide a business name and valid business details.");
    try {
      const account = await getAccount(req, prisma);
      const profile = await prisma.sellerProfile.findUnique({ where: { accountId: account.id } });
      if (profile) return sendError(res, 409, "SELLER_ALREADY_APPROVED", "Your account already has an approved seller profile.");
      const existing = await prisma.sellerApplication.findUnique({ where: { accountId: account.id } });
      if (existing?.status === "PENDING") return sendError(res, 409, "APPLICATION_PENDING", "Your seller application is already awaiting review.");
      const data = {
        businessName: parsed.data.businessName,
        businessDescription: parsed.data.businessDescription || null,
        contactPhone: parsed.data.contactPhone || null,
        businessAddress: parsed.data.businessAddress || null,
        status: "PENDING", submittedAt: new Date(), reviewedAt: null, reviewedById: null
      };
      const application = await prisma.$transaction(async (tx) => {
        const saved = existing
          ? await tx.sellerApplication.update({ where: { accountId: account.id }, data })
          : await tx.sellerApplication.create({ data: { accountId: account.id, ...data } });
        await writeCommerceAudit(tx, "COMMERCE_SELLER_APPLICATION_SUBMITTED", "SELLER_APPLICATION", saved.id, account.id);
        return saved;
      });
      res.status(202).json({ application, message: "Your seller application has been submitted for review." });
    } catch (error) { next(error); }
  }
  router.post("/seller/applications", authenticate, (req, res, next) => submitApplication(req, res, next, req.body));
  // Compatibility with the original V1 form: its store name becomes the proposed business name.
  router.post("/stores", authenticate, (req, res, next) => submitApplication(req, res, next, {
    businessName: req.body?.name, businessDescription: req.body?.description || ""
  }));

  router.get("/seller/application", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const [application, profile] = await Promise.all([
        prisma.sellerApplication.findUnique({ where: { accountId: account.id } }),
        prisma.sellerProfile.findUnique({ where: { accountId: account.id } })
      ]);
      res.json({ application, profile });
    } catch (error) { next(error); }
  });

  router.get("/seller/stores", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const memberships = await prisma.storeMembership.findMany({
        where: { accountId: account.id, revokedAt: null },
        include: { store: { select: { id: true, name: true, slug: true, description: true, status: true, createdAt: true } } },
        orderBy: { createdAt: "asc" }
      });
      res.json({ stores: memberships.map((m) => ({ ...m.store, role: m.role })) });
    } catch (error) { next(error); }
  });

  router.post("/seller/stores", authenticate, async (req, res, next) => {
    const parsed = storeInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_STORE", "Enter a valid store name and description.");
    try {
      const account = await getAccount(req, prisma);
      const profile = await prisma.sellerProfile.findUnique({ where: { accountId: account.id } });
      if (!profile) return sendError(res, 403, "SELLER_APPROVAL_REQUIRED", "Your seller application must be approved before creating stores.");
      const baseSlug = slugify(parsed.data.name);
      if (!baseSlug) return sendError(res, 400, "INVALID_STORE_NAME", "Choose a store name containing letters or numbers.");
      const slug = baseSlug + "-" + randomUUID().slice(0, 8);
      const store = await prisma.$transaction(async (tx) => {
        const created = await tx.commerceStore.create({
          data: { ownerId: account.id, sellerProfileId: profile.id, name: parsed.data.name, slug, description: parsed.data.description || null, status: "PENDING" }
        });
        await tx.storeMembership.create({ data: { storeId: created.id, accountId: account.id, role: "OWNER" } });
        await writeCommerceAudit(tx, "COMMERCE_STORE_CREATED", "COMMERCE_STORE", created.id, account.id, { status: "PENDING" });
        return created;
      });
      res.status(201).json({ store, message: "Store created and submitted for review." });
    } catch (error) { next(error); }
  });

  router.get("/seller/store", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const membership = await prisma.storeMembership.findFirst({
        where: { accountId: account.id, revokedAt: null },
        include: { store: true }, orderBy: { createdAt: "asc" }
      });
      res.json({ store: membership ? { id: membership.store.id, name: membership.store.name, slug: membership.store.slug, description: membership.store.description, status: membership.store.status, role: membership.role } : null });
    } catch (error) { next(error); }
  });

  async function listProductsForStore(storeId, res) {
    const products = await prisma.commerceProduct.findMany({ where: { storeId }, orderBy: { createdAt: "desc" }, select: productSelect() });
    return res.json({ products });
  }
  router.get("/seller/stores/:storeId/products", authenticate, async (req, res, next) => {
    try {
      await getMembership(req, prisma, req.params.storeId);
      await listProductsForStore(req.params.storeId, res);
    } catch (error) { next(error); }
  });
  router.post("/seller/stores/:storeId/products", authenticate, async (req, res, next) => {
    const parsed = productInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_PRODUCT", "Check the product name, category, price, stock and HTTPS image URL.");
    try {
      const { account, membership, store } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "products:write");
      if (store.status !== "ACTIVE") return sendError(res, 403, "STORE_NOT_APPROVED", "Your store must be approved before publishing products.");
      const input = parsed.data;
      const product = await prisma.$transaction(async (tx) => {
        const saved = await tx.commerceProduct.create({
          data: { storeId: store.id, name: input.name, slug: slugify(input.name) + "-" + randomUUID().slice(0, 8), description: input.description || null, category: input.category, price: input.price, stock: input.stock, imageUrl: input.imageUrl || null, status: "ACTIVE" },
          select: productSelect()
        });
        await writeCommerceAudit(tx, "COMMERCE_PRODUCT_CREATED", "COMMERCE_PRODUCT", saved.id, account.id, { storeId: store.id });
        return saved;
      });
      res.status(201).json({ product });
    } catch (error) { next(error); }
  });
  router.patch("/seller/stores/:storeId/products/:id", authenticate, async (req, res, next) => {
    const parsed = productInput.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data || {}).length === 0) return sendError(res, 400, "INVALID_PRODUCT", "Provide at least one valid product field.");
    try {
      const { account, membership, store } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "products:write");
      if (store.status !== "ACTIVE") return sendError(res, 403, "STORE_NOT_APPROVED", "An active store is required to manage products.");
      const data = { ...parsed.data };
      if (data.name) data.slug = slugify(data.name) + "-" + randomUUID().slice(0, 8);
      if (data.imageUrl === "") data.imageUrl = null;
      if (data.description === "") data.description = null;
      const product = await prisma.$transaction(async (tx) => {
        const changed = await tx.commerceProduct.updateMany({ where: { id: req.params.id, storeId: store.id }, data });
        if (changed.count !== 1) return null;
        const saved = await tx.commerceProduct.findUnique({ where: { id: req.params.id }, select: productSelect() });
        await writeCommerceAudit(tx, "COMMERCE_PRODUCT_UPDATED", "COMMERCE_PRODUCT", req.params.id, account.id, { storeId: store.id });
        return saved;
      });
      if (!product) return sendError(res, 404, "PRODUCT_NOT_FOUND", "This product was not found in your store.");
      res.json({ product });
    } catch (error) { next(error); }
  });
  router.delete("/seller/stores/:storeId/products/:id", authenticate, async (req, res, next) => {
    try {
      const { account, membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "products:write");
      const changed = await prisma.$transaction(async (tx) => {
        const result = await tx.commerceProduct.updateMany({ where: { id: req.params.id, storeId: req.params.storeId }, data: { status: "ARCHIVED" } });
        if (result.count !== 1) return false;
        await writeCommerceAudit(tx, "COMMERCE_PRODUCT_ARCHIVED", "COMMERCE_PRODUCT", req.params.id, account.id, { storeId: req.params.storeId });
        return true;
      });
      if (!changed) return sendError(res, 404, "PRODUCT_NOT_FOUND", "This product was not found in your store.");
      res.status(204).end();
    } catch (error) { next(error); }
  });

  // Legacy single-store product routes continue to work but are now membership-scoped.
  router.get("/seller/products", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const membership = await prisma.storeMembership.findFirst({ where: { accountId: account.id, revokedAt: null }, include: { store: true }, orderBy: { createdAt: "asc" } });
      if (!membership) return sendError(res, 404, "STORE_NOT_FOUND", "You do not belong to a store yet.");
      const products = await prisma.commerceProduct.findMany({ where: { storeId: membership.storeId }, orderBy: { createdAt: "desc" }, select: productSelect() });
      res.json({ products, store: { id: membership.store.id, name: membership.store.name, status: membership.store.status, role: membership.role } });
    } catch (error) { next(error); }
  });
  router.post("/seller/products", authenticate, async (req, res, next) => {
    const parsed = productInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_PRODUCT", "Check the product name, category, price, stock and HTTPS image URL.");
    try {
      const account = await getAccount(req, prisma);
      const membership = await prisma.storeMembership.findFirst({ where: { accountId: account.id, revokedAt: null }, include: { store: true }, orderBy: { createdAt: "asc" } });
      if (!membership) return sendError(res, 404, "STORE_NOT_FOUND", "You do not belong to a store yet.");
      requireRole(membership, "products:write");
      if (membership.store.status !== "ACTIVE") return sendError(res, 403, "STORE_NOT_APPROVED", "Your store must be approved before publishing products.");
      const input = parsed.data;
      const product = await prisma.commerceProduct.create({
        data: { storeId: membership.storeId, name: input.name, slug: slugify(input.name) + "-" + randomUUID().slice(0, 8), description: input.description || null, category: input.category, price: input.price, stock: input.stock, imageUrl: input.imageUrl || null, status: "ACTIVE" },
        select: productSelect()
      });
      res.status(201).json({ product });
    } catch (error) { next(error); }
  });
  router.patch("/seller/products/:id", authenticate, async (req, res, next) => {
    const parsed = productInput.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data || {}).length === 0) return sendError(res, 400, "INVALID_PRODUCT", "Provide at least one valid product field.");
    try {
      const account = await getAccount(req, prisma);
      const membership = await prisma.storeMembership.findFirst({ where: { accountId: account.id, revokedAt: null }, include: { store: true }, orderBy: { createdAt: "asc" } });
      if (!membership) return sendError(res, 404, "STORE_NOT_FOUND", "You do not belong to a store yet.");
      requireRole(membership, "products:write");
      const data = { ...parsed.data };
      if (data.name) data.slug = slugify(data.name) + "-" + randomUUID().slice(0, 8);
      if (data.imageUrl === "") data.imageUrl = null;
      if (data.description === "") data.description = null;
      const changed = await prisma.commerceProduct.updateMany({ where: { id: req.params.id, storeId: membership.storeId }, data });
      if (changed.count !== 1) return sendError(res, 404, "PRODUCT_NOT_FOUND", "This product was not found in your store.");
      const product = await prisma.commerceProduct.findUnique({ where: { id: req.params.id }, select: productSelect() });
      res.json({ product });
    } catch (error) { next(error); }
  });
  router.delete("/seller/products/:id", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const membership = await prisma.storeMembership.findFirst({ where: { accountId: account.id, revokedAt: null }, orderBy: { createdAt: "asc" } });
      if (!membership) return sendError(res, 404, "STORE_NOT_FOUND", "You do not belong to a store yet.");
      requireRole(membership, "products:write");
      const changed = await prisma.commerceProduct.updateMany({ where: { id: req.params.id, storeId: membership.storeId }, data: { status: "ARCHIVED" } });
      if (changed.count !== 1) return sendError(res, 404, "PRODUCT_NOT_FOUND", "This product was not found in your store.");
      res.status(204).end();
    } catch (error) { next(error); }
  });

  router.get("/seller/stores/:storeId/team", authenticate, async (req, res, next) => {
    try {
      const { membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "team:manage");
      const members = await prisma.storeMembership.findMany({
        where: { storeId: req.params.storeId },
        include: { account: { select: { id: true, email: true, displayName: true } } },
        orderBy: { createdAt: "asc" }
      });
      res.json({ members: members.map((m) => ({ id: m.id, role: m.role, revokedAt: m.revokedAt, account: m.account })) });
    } catch (error) { next(error); }
  });
  router.post("/seller/stores/:storeId/team", authenticate, async (req, res, next) => {
    const parsed = teamInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_TEAM_MEMBER", "Provide an existing MIG Commerce account email and a permitted store role.");
    try {
      const { account, membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "team:manage");
      const target = await prisma.commerceAccount.findFirst({ where: { email: parsed.data.email.trim().toLowerCase() } });
      if (target?.id === account.id) return sendError(res, 409, "OWNER_ROLE_PROTECTED", "The store owner cannot change their own membership through team management.");
      if (!target) return sendError(res, 404, "COMMERCE_ACCOUNT_NOT_FOUND", "The person must create a MIG Commerce account before being added to a store.");
      const member = await prisma.$transaction(async (tx) => {
        const saved = await tx.storeMembership.upsert({
          where: { storeId_accountId: { storeId: req.params.storeId, accountId: target.id } },
          create: { storeId: req.params.storeId, accountId: target.id, role: parsed.data.role },
          update: { role: parsed.data.role, revokedAt: null },
          include: { account: { select: { id: true, email: true, displayName: true } } }
        });
        await writeCommerceAudit(tx, "COMMERCE_STORE_MEMBER_ADDED_OR_UPDATED", "STORE_MEMBERSHIP", saved.id, account.id, { storeId: req.params.storeId, targetAccountId: target.id, role: saved.role });
        return saved;
      });
      res.status(201).json({ member: { id: member.id, role: member.role, account: member.account } });
    } catch (error) { next(error); }
  });
  router.patch("/seller/stores/:storeId/team/:membershipId", authenticate, async (req, res, next) => {
    const parsed = teamRoleInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_TEAM_ROLE", "Choose a permitted non-owner role.");
    try {
      const { membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "team:manage");
      const changed = await prisma.$transaction(async (tx) => {
        const target = await tx.storeMembership.findFirst({ where: { id: req.params.membershipId, storeId: req.params.storeId, role: { not: "OWNER" } } });
        if (!target) return false;
        await tx.storeMembership.update({ where: { id: target.id }, data: { role: parsed.data.role, revokedAt: null } });
        await writeCommerceAudit(tx, "COMMERCE_STORE_MEMBER_ROLE_CHANGED", "STORE_MEMBERSHIP", target.id, membership.accountId, { storeId: req.params.storeId, targetAccountId: target.accountId, role: parsed.data.role });
        return true;
      });
      if (!changed) return sendError(res, 404, "TEAM_MEMBER_NOT_FOUND", "This team member was not found.");
      res.json({ success: true });
    } catch (error) { next(error); }
  });
  router.delete("/seller/stores/:storeId/team/:membershipId", authenticate, async (req, res, next) => {
    try {
      const { membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "team:manage");
      const changed = await prisma.$transaction(async (tx) => {
        const target = await tx.storeMembership.findFirst({ where: { id: req.params.membershipId, storeId: req.params.storeId, role: { not: "OWNER" }, revokedAt: null } });
        if (!target) return false;
        await tx.storeMembership.update({ where: { id: target.id }, data: { revokedAt: new Date() } });
        await writeCommerceAudit(tx, "COMMERCE_STORE_MEMBER_REVOKED", "STORE_MEMBERSHIP", target.id, membership.accountId, { storeId: req.params.storeId, targetAccountId: target.accountId });
        return true;
      });
      if (!changed) return sendError(res, 404, "TEAM_MEMBER_NOT_FOUND", "This active team member was not found.");
      res.status(204).end();
    } catch (error) { next(error); }
  });

  router.get("/cart", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const items = await prisma.commerceCartItem.findMany({
        where: { accountId: account.id }, orderBy: { createdAt: "desc" },
        include: { product: { select: { id: true, name: true, price: true, currency: true, stock: true, imageUrl: true, status: true, store: { select: { id: true, name: true, slug: true, status: true } } } } }
      });
      const available = items.filter((item) => item.product.status === "ACTIVE" && item.product.store.status === "ACTIVE");
      const unavailableIds = items.filter((item) => item.product.status !== "ACTIVE" || item.product.store.status !== "ACTIVE").map((item) => item.id);
      if (unavailableIds.length) await prisma.commerceCartItem.deleteMany({ where: { accountId: account.id, id: { in: unavailableIds } } });
      res.json({ items: available });
    } catch (error) { next(error); }
  });
  router.post("/cart/items", authenticate, async (req, res, next) => {
    const parsed = cartInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_CART_ITEM", "Choose a valid product and quantity.");
    try {
      const account = await getAccount(req, prisma);
      const product = await prisma.commerceProduct.findFirst({ where: { id: parsed.data.productId, status: "ACTIVE", store: { status: "ACTIVE" } }, select: { id: true, stock: true } });
      if (!product) return sendError(res, 404, "PRODUCT_NOT_AVAILABLE", "This product is no longer available.");
      const current = await prisma.commerceCartItem.findUnique({ where: { accountId_productId: { accountId: account.id, productId: product.id } } });
      const nextQuantity = (current?.quantity || 0) + parsed.data.quantity;
      if (nextQuantity > product.stock) return sendError(res, 409, "INSUFFICIENT_STOCK", "The requested quantity is greater than the available stock.");
      const item = await prisma.commerceCartItem.upsert({
        where: { accountId_productId: { accountId: account.id, productId: product.id } },
        create: { accountId: account.id, productId: product.id, quantity: parsed.data.quantity },
        update: { quantity: nextQuantity },
        include: { product: { select: { id: true, name: true, price: true, currency: true, stock: true, imageUrl: true } } }
      });
      res.status(201).json({ item });
    } catch (error) { next(error); }
  });
  router.patch("/cart/items/:id", authenticate, async (req, res, next) => {
    const parsed = quantityInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_QUANTITY", "Quantity must be a whole number from 1 to 99.");
    try {
      const account = await getAccount(req, prisma);
      const item = await prisma.commerceCartItem.findFirst({ where: { id: req.params.id, accountId: account.id }, include: { product: { select: { stock: true, status: true, store: { select: { status: true } } } } } });
      if (!item) return sendError(res, 404, "CART_ITEM_NOT_FOUND", "This item is not in your cart.");
      if (item.product.status !== "ACTIVE" || item.product.store.status !== "ACTIVE") return sendError(res, 409, "PRODUCT_NOT_AVAILABLE", "This product is no longer available.");
      if (parsed.data.quantity > item.product.stock) return sendError(res, 409, "INSUFFICIENT_STOCK", "The requested quantity is greater than available stock.");
      const updated = await prisma.commerceCartItem.update({ where: { id: item.id }, data: { quantity: parsed.data.quantity }, include: { product: { select: { id: true, name: true, price: true, currency: true, stock: true, imageUrl: true } } } });
      res.json({ item: updated });
    } catch (error) { next(error); }
  });
  router.delete("/cart/items/:id", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const changed = await prisma.commerceCartItem.deleteMany({ where: { id: req.params.id, accountId: account.id } });
      if (changed.count !== 1) return sendError(res, 404, "CART_ITEM_NOT_FOUND", "This item is not in your cart.");
      res.status(204).end();
    } catch (error) { next(error); }
  });

  router.post("/orders/requests", authenticate, async (req, res, next) => {
    const parsed = checkoutInput.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, "INVALID_ORDER_REQUEST", "Check the customer message.");
    try {
      const account = await getAccount(req, prisma);
      const requests = await prisma.$transaction(async (tx) => {
        const cart = await tx.commerceCartItem.findMany({
          where: { accountId: account.id },
          include: { product: { include: { store: true } } },
          orderBy: { createdAt: "asc" }
        });
        if (!cart.length) throw fail(400, "CART_EMPTY", "Add products to your cart before submitting an order request.");
        const groups = new Map();
        for (const item of cart) {
          const p = item.product;
          if (p.status !== "ACTIVE" || p.store.status !== "ACTIVE") throw fail(409, "PRODUCT_NOT_AVAILABLE", "A product in your cart is no longer available.");
          if (item.quantity > p.stock) throw fail(409, "INSUFFICIENT_STOCK", "A product in your cart no longer has enough stock.");
          if (!groups.has(p.storeId)) groups.set(p.storeId, []);
          groups.get(p.storeId).push(item);
        }
        const created = [];
        for (const [storeId, items] of groups) {
          const lineItems = items.map((item) => {
            const unit = Number(item.product.price);
            const line = Math.round(unit * 100 * item.quantity) / 100;
            return { productId: item.productId, productName: item.product.name, quantity: item.quantity, unitPrice: unit.toFixed(2), lineTotal: line.toFixed(2) };
          });
          const subtotal = lineItems.reduce((sum, item) => sum + Number(item.lineTotal), 0).toFixed(2);
          const request = await tx.commerceOrderRequest.create({
            data: {
              reference: "MIG-" + randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase(),
              customerAccountId: account.id, storeId, subtotal,
              customerMessage: parsed.data.customerMessage || null,
              items: { create: lineItems },
              history: { create: { status: "PENDING", actorAccountId: account.id, note: "Order request submitted by customer." } }
            },
            include: { items: true, store: { select: { id: true, name: true, slug: true } } }
          });
          created.push(request);
          await writeCommerceAudit(tx, "COMMERCE_ORDER_REQUEST_SUBMITTED", "COMMERCE_ORDER_REQUEST", request.id, account.id, { storeId });
        }
        await tx.commerceCartItem.deleteMany({ where: { accountId: account.id } });
        return created;
      });
      res.status(201).json({ requests, message: "Your order request(s) were sent to the relevant store(s). No payment has been taken." });
    } catch (error) { next(error); }
  });
  router.get("/orders/requests", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const requests = await prisma.commerceOrderRequest.findMany({
        where: { customerAccountId: account.id }, orderBy: { createdAt: "desc" },
        include: { store: { select: { id: true, name: true, slug: true } }, items: true, history: { orderBy: { createdAt: "asc" } } }
      });
      res.json({ requests });
    } catch (error) { next(error); }
  });
  router.get("/seller/stores/:storeId/orders", authenticate, async (req, res, next) => {
    try {
      const { membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "orders:read");
      const requests = await prisma.commerceOrderRequest.findMany({
        where: { storeId: req.params.storeId }, orderBy: { createdAt: "desc" },
        include: { customer: { select: { displayName: true, email: true } }, items: true, history: { orderBy: { createdAt: "asc" } } }
      });
      res.json({ requests });
    } catch (error) { next(error); }
  });
  router.patch("/seller/stores/:storeId/orders/:orderId", authenticate, async (req, res, next) => {
    const parsed = orderDecisionInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_ORDER_DECISION", "Choose ACCEPT or REJECT and an optional note.");
    try {
      const { account, membership } = await getMembership(req, prisma, req.params.storeId);
      requireRole(membership, "orders:decide");
      const result = await prisma.$transaction(async (tx) => {
        const order = await tx.commerceOrderRequest.findFirst({
          where: { id: req.params.orderId, storeId: req.params.storeId, status: "PENDING" },
          include: { items: true }
        });
        if (!order) return null;
        const nextStatus = parsed.data.decision === "ACCEPT" ? "ACCEPTED" : "REJECTED";
        if (nextStatus === "ACCEPTED") {
          for (const item of order.items) {
            if (!item.productId) throw fail(409, "PRODUCT_UNAVAILABLE", "An item in this request is no longer available.");
            const updated = await tx.commerceProduct.updateMany({
              where: { id: item.productId, storeId: req.params.storeId, status: "ACTIVE", stock: { gte: item.quantity } },
              data: { stock: { decrement: item.quantity } }
            });
            if (updated.count !== 1) throw fail(409, "INSUFFICIENT_STOCK", "There is not enough stock to accept this order request.");
          }
        }
        const changed = await tx.commerceOrderRequest.updateMany({
          where: { id: order.id, status: "PENDING" },
          data: { status: nextStatus, sellerResponse: parsed.data.note || null, ...(nextStatus === "ACCEPTED" ? { acceptedAt: new Date() } : { rejectedAt: new Date() }) }
        });
        if (changed.count !== 1) throw fail(409, "ORDER_REQUEST_NOT_PENDING", "This order request was handled by another action. No stock change was committed.");
        const updated = await tx.commerceOrderRequest.findUnique({ where: { id: order.id }, include: { items: true } });
        await tx.commerceOrderStatusHistory.create({
          data: { orderRequestId: order.id, status: nextStatus, actorAccountId: account.id, note: parsed.data.note || null }
        });
        await writeCommerceAudit(tx, "COMMERCE_ORDER_REQUEST_" + nextStatus, "COMMERCE_ORDER_REQUEST", order.id, account.id, { storeId: req.params.storeId });
        return updated;
      });
      if (!result) return sendError(res, 404, "ORDER_REQUEST_NOT_PENDING", "This order request was not found or has already been handled.");
      res.json({ request: result });
    } catch (error) { next(error); }
  });
  router.patch("/orders/requests/:id/cancel", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const result = await prisma.$transaction(async (tx) => {
        const changed = await tx.commerceOrderRequest.updateMany({
          where: { id: req.params.id, customerAccountId: account.id, status: "PENDING" },
          data: { status: "CANCELLED", cancelledAt: new Date() }
        });
        if (changed.count !== 1) return false;
        await tx.commerceOrderStatusHistory.create({ data: { orderRequestId: req.params.id, status: "CANCELLED", actorAccountId: account.id, note: "Cancelled by customer." } });
        await writeCommerceAudit(tx, "COMMERCE_ORDER_REQUEST_CANCELLED", "COMMERCE_ORDER_REQUEST", req.params.id, account.id);
        return true;
      });
      if (!result) return sendError(res, 404, "ORDER_REQUEST_NOT_CANCELLABLE", "This pending order request was not found.");
      res.json({ success: true });
    } catch (error) { next(error); }
  });

  router.get("/admin/seller-applications", authenticate, async (req, res, next) => {
    try {
      const { appointment } = await getCommerceAdmin(req, prisma);
      const status = ["PENDING", "APPROVED", "REJECTED"].includes(String(req.query.status)) ? String(req.query.status) : "PENDING";
      const applications = await prisma.sellerApplication.findMany({
        where: { status }, orderBy: { submittedAt: "asc" }, take: 100,
        include: { account: { select: { id: true, email: true, displayName: true } } }
      });
      res.json({ applications, administratorRole: appointment.role });
    } catch (error) { next(error); }
  });
  router.patch("/admin/seller-applications/:id", authenticate, async (req, res, next) => {
    const parsed = decisionInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_SELLER_DECISION", "Choose APPROVE or REJECT.");
    try {
      const { user } = await getCommerceAdmin(req, prisma);
      const application = await prisma.$transaction(async (tx) => {
        const current = await tx.sellerApplication.findFirst({ where: { id: req.params.id, status: "PENDING" } });
        if (!current) return null;
        const status = parsed.data.decision === "APPROVE" ? "APPROVED" : "REJECTED";
        const updated = await tx.sellerApplication.update({
          where: { id: current.id },
          data: { status, reviewedAt: new Date(), reviewedById: user.id }
        });
        if (status === "APPROVED") {
          const profile = await tx.sellerProfile.upsert({
            where: { accountId: current.accountId },
            create: {
              accountId: current.accountId, businessName: current.businessName,
              businessDescription: current.businessDescription, contactPhone: current.contactPhone,
              businessAddress: current.businessAddress, approvedAt: new Date()
            },
            update: {
              businessName: current.businessName, businessDescription: current.businessDescription,
              contactPhone: current.contactPhone, businessAddress: current.businessAddress, approvedAt: new Date()
            }
          });
          const legacyStores = await tx.commerceStore.findMany({ where: { ownerId: current.accountId } });
          for (const store of legacyStores) {
            await tx.commerceStore.update({ where: { id: store.id }, data: { sellerProfileId: profile.id } });
            await tx.storeMembership.upsert({
              where: { storeId_accountId: { storeId: store.id, accountId: current.accountId } },
              create: { storeId: store.id, accountId: current.accountId, role: "OWNER" },
              update: { role: "OWNER", revokedAt: null }
            });
          }
        }
        await tx.auditLog.create({
          data: { actorId: user.id, action: "COMMERCE_SELLER_APPLICATION_" + status, entityType: "SELLER_APPLICATION", entityId: current.id, metadata: { accountId: current.accountId } }
        });
        return updated;
      });
      if (!application) return sendError(res, 404, "APPLICATION_NOT_PENDING", "This seller application was not found or has already been reviewed.");
      res.json({ application });
    } catch (error) { next(error); }
  });

  router.get("/admin/stores", authenticate, async (req, res, next) => {
    try {
      await getCommerceAdmin(req, prisma);
      const stores = await prisma.commerceStore.findMany({
        where: { status: "PENDING" }, orderBy: { createdAt: "asc" },
        include: { owner: { select: { email: true, displayName: true } }, sellerProfile: { select: { businessName: true } } }
      });
      res.json({ stores });
    } catch (error) { next(error); }
  });
  router.patch("/admin/stores/:id", authenticate, async (req, res, next) => {
    const parsed = storeDecisionInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_STORE_DECISION", "Choose ACTIVE, REJECTED or SUSPENDED.");
    try {
      const { user } = await getCommerceAdmin(req, prisma);
      if (parsed.data.status === "SUSPENDED") {
        const { appointment } = await getCommerceAdmin(req, prisma);
        if (!hasCommerceAdminRole(appointment, "ADMIN")) return sendError(res, 403, "COMMERCE_ADMIN_ROLE_REQUIRED", "Only a Commerce administrator can suspend a store.");
      }
      const result = await prisma.$transaction(async (tx) => {
        const changed = await tx.commerceStore.updateMany({
          where: { id: req.params.id, status: { in: ["PENDING", "ACTIVE", "SUSPENDED"] } },
          data: { status: parsed.data.status }
        });
        if (changed.count !== 1) return null;
        const store = await tx.commerceStore.findUnique({ where: { id: req.params.id }, select: { id: true, name: true, slug: true, status: true } });
        await tx.auditLog.create({ data: { actorId: user.id, action: "COMMERCE_STORE_STATUS_CHANGED", entityType: "COMMERCE_STORE", entityId: store.id, metadata: { status: store.status } } });
        return store;
      });
      if (!result) return sendError(res, 404, "STORE_NOT_FOUND", "This store was not found or is no longer awaiting review.");
      res.json({ store: result });
    } catch (error) { next(error); }
  });

  router.get("/admin/appointments", authenticate, async (req, res, next) => {
    try {
      const { appointment } = await getCommerceAdmin(req, prisma);
      if (appointment.role !== "ADMIN") return sendError(res, 403, "COMMERCE_ADMIN_ROLE_REQUIRED", "Only a Commerce administrator can manage appointments.");
      const appointments = await prisma.commerceAdminAppointment.findMany({
        where: { revokedAt: null, role: "ADMIN", user: { email: { equals: COMMERCE_ADMIN_EMAIL, mode: "insensitive" } } },
        include: { user: { select: { id: true, email: true, displayName: true, status: true } }, appointedBy: { select: { id: true, displayName: true } } },
        orderBy: { appointedAt: "desc" }
      });
      res.json({ appointments });
    } catch (error) { next(error); }
  });
  router.post("/admin/appointments", authenticate, async (req, res, next) => {
    const parsed = z.object({ email: z.string().email().max(254), role: z.literal("ADMIN"), reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
    if (!parsed.success || !isCommerceAdminEmail(parsed.data?.email)) return sendError(res, 400, "INVALID_APPOINTMENT", "MIG Commerce has one administrator account only: " + COMMERCE_ADMIN_EMAIL + ".");
    try {
      const { user: actor, appointment } = await getCommerceAdmin(req, prisma);
      if (appointment.role !== "ADMIN") return sendError(res, 403, "COMMERCE_ADMIN_ROLE_REQUIRED", "Only a Commerce administrator can appoint administrators.");
      const subject = await prisma.user.findUnique({ where: { email: parsed.data.email.trim().toLowerCase() } });
      if (!subject || subject.status !== "ACTIVE" || !subject.firebaseUid) return sendError(res, 404, "ACTIVE_MIG_USER_REQUIRED", "The selected person must have an active MIG account linked to Firebase.");
      const created = await prisma.$transaction(async (tx) => {
        const activeAppointment = await tx.commerceAdminAppointment.findFirst({ where: { userId: subject.id, revokedAt: null } });
        if (activeAppointment) throw fail(409, "ACTIVE_APPOINTMENT_EXISTS", "This person already has an active Commerce appointment.");
        const appointmentRecord = await tx.commerceAdminAppointment.create({
          data: { userId: subject.id, appointedById: actor.id, role: parsed.data.role, reason: parsed.data.reason }
        });
        await tx.auditLog.create({ data: { actorId: actor.id, action: "COMMERCE_ADMIN_APPOINTED", entityType: "COMMERCE_ADMIN_APPOINTMENT", entityId: appointmentRecord.id, metadata: { userId: subject.id, role: appointmentRecord.role } } });
        return appointmentRecord;
      });
      res.status(201).json({ appointment: created });
    } catch (error) { next(error); }
  });
  router.delete("/admin/appointments/:id", authenticate, async (req, res, next) => {
    try {
      const { user: actor, appointment } = await getCommerceAdmin(req, prisma);
      if (appointment.role !== "ADMIN") return sendError(res, 403, "COMMERCE_ADMIN_ROLE_REQUIRED", "Only a Commerce administrator can revoke appointments.");
      const result = await prisma.$transaction(async (tx) => {
        const target = await tx.commerceAdminAppointment.findFirst({ where: { id: req.params.id, revokedAt: null } });
        if (!target) return null;
        if (target.role === "ADMIN") {
          const admins = await tx.commerceAdminAppointment.count({ where: { role: "ADMIN", revokedAt: null, user: { status: "ACTIVE" } } });
          if (admins <= 1) throw fail(409, "LAST_COMMERCE_ADMIN", "The last active Commerce administrator cannot be revoked.");
        }
        const revoked = await tx.commerceAdminAppointment.update({ where: { id: target.id }, data: { revokedAt: new Date() } });
        await tx.auditLog.create({ data: { actorId: actor.id, action: "COMMERCE_ADMIN_REVOKED", entityType: "COMMERCE_ADMIN_APPOINTMENT", entityId: target.id, metadata: { userId: target.userId, role: target.role } } });
        return revoked;
      }, { isolationLevel: "Serializable" });
      if (!result) return sendError(res, 404, "APPOINTMENT_NOT_FOUND", "This active appointment was not found.");
      res.status(204).end();
    } catch (error) { next(error); }
  });

  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status) return sendError(res, error.status, error.code || "COMMERCE_ERROR", error.message);
    return next(error);
  });
  return router;
}
