import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";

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
  imageUrl: z.string().url().max(2048).refine((value) => value.startsWith("https://"), "Product images must use HTTPS.").optional().or(z.literal(""))
});
const cartInput = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(99)
});
const quantityInput = z.object({
  quantity: z.coerce.number().int().min(1).max(99)
});
const storeDecision = z.object({
  status: z.enum(["ACTIVE", "REJECTED", "SUSPENDED"])
});

function slugify(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
}

function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

async function getAccount(req, prisma) {
  const identity = req.firebaseUser;
  const email = typeof identity.email === "string" ? identity.email.trim().toLowerCase() : "";
  if (!email || identity.email_verified !== true) {
    const error = new Error("A verified email address is required for MIG Commerce.");
    error.status = 403;
    error.code = "VERIFIED_EMAIL_REQUIRED";
    throw error;
  }
  return prisma.commerceAccount.upsert({
    where: { firebaseUid: identity.uid },
    create: {
      firebaseUid: identity.uid,
      email,
      displayName: typeof identity.name === "string" ? identity.name.slice(0, 120) : null
    },
    update: {
      email,
      ...(typeof identity.name === "string" ? { displayName: identity.name.slice(0, 120) } : {})
    }
  });
}

export function createCommerceRouter({ prisma, authenticate, loadMember, requireActiveMember, requireAdministrator }) {
  const router = Router();

  router.get("/products", async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim().slice(0, 100);
      const category = String(req.query.category || "").trim().slice(0, 80);
      const take = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 24, 1), 60);
      const where = {
        status: "ACTIVE",
        store: { status: "ACTIVE" },
        ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
        ...(q ? { OR: [
          { name: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { store: { name: { contains: q, mode: "insensitive" }, status: "ACTIVE" } }
        ] } : {})
      };
      const products = await prisma.commerceProduct.findMany({
        where, take, orderBy: { createdAt: "desc" },
        select: {
          id: true, name: true, slug: true, description: true, category: true,
          price: true, currency: true, stock: true, imageUrl: true, createdAt: true,
          store: { select: { id: true, name: true, slug: true } }
        }
      });
      res.json({ products });
    } catch (error) { next(error); }
  });

  router.get("/categories", async (_req, res, next) => {
    try {
      const rows = await prisma.commerceProduct.groupBy({
        by: ["category"],
        where: { status: "ACTIVE", store: { status: "ACTIVE" } },
        _count: { _all: true },
        orderBy: { category: "asc" }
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
        select: {
          id: true, name: true, slug: true, description: true, createdAt: true,
          _count: { select: { products: { where: { status: "ACTIVE" } } } }
        }
      });
      res.json({ stores });
    } catch (error) { next(error); }
  });

  router.get("/stores/:slug", async (req, res, next) => {
    try {
      const store = await prisma.commerceStore.findFirst({
        where: { slug: req.params.slug, status: "ACTIVE" },
        select: {
          id: true, name: true, slug: true, description: true, createdAt: true,
          _count: { select: { products: { where: { status: "ACTIVE" } } } }
        }
      });
      if (!store) return sendError(res, 404, "STORE_NOT_FOUND", "This store is not available.");
      res.json({ store });
    } catch (error) { next(error); }
  });

  router.get("/stores/:slug/products", async (req, res, next) => {
    try {
      const products = await prisma.commerceProduct.findMany({
        where: { store: { slug: req.params.slug, status: "ACTIVE" }, status: "ACTIVE" },
        take: 60, orderBy: { createdAt: "desc" },
        select: {
          id: true, name: true, slug: true, description: true, category: true,
          price: true, currency: true, stock: true, imageUrl: true, createdAt: true
        }
      });
      res.json({ products });
    } catch (error) { next(error); }
  });

  router.get("/account", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      res.json({ account: { id: account.id, email: account.email, displayName: account.displayName, createdAt: account.createdAt } });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.post("/stores", authenticate, async (req, res, next) => {
    const parsed = storeInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_STORE", "Enter a store name and a description no longer than 1,200 characters.");
    try {
      const account = await getAccount(req, prisma);
      const existingStore = await prisma.commerceStore.findFirst({ where: { ownerId: account.id } });
      if (existingStore) return sendError(res, 409, "STORE_ALREADY_EXISTS", "This account already has a store application. Check its status in the seller workspace.");
      const slug = slugify(parsed.data.name);
      if (!slug) return sendError(res, 400, "INVALID_STORE_NAME", "Choose a store name containing letters or numbers.");
      const store = await prisma.commerceStore.create({
        data: { ownerId: account.id, name: parsed.data.name, slug, description: parsed.data.description || null, status: "PENDING" },
        select: { id: true, name: true, slug: true, description: true, status: true, createdAt: true }
      });
      res.status(201).json({ store, message: "Your store application has been submitted for review." });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      if (error.code === "P2002") return sendError(res, 409, "STORE_NAME_TAKEN", "That store address is already in use. Choose a different store name.");
      next(error);
    }
  });

  router.get("/seller/store", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const store = await prisma.commerceStore.findFirst({
        where: { ownerId: account.id }, orderBy: { createdAt: "desc" },
        select: { id: true, name: true, slug: true, description: true, status: true, createdAt: true }
      });
      res.json({ store });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.get("/seller/products", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const store = await prisma.commerceStore.findFirst({ where: { ownerId: account.id }, orderBy: { createdAt: "desc" } });
      if (!store) return sendError(res, 404, "STORE_NOT_FOUND", "Apply for a store before managing products.");
      const products = await prisma.commerceProduct.findMany({
        where: { storeId: store.id }, orderBy: { createdAt: "desc" },
        select: { id: true, name: true, slug: true, description: true, category: true, price: true, currency: true, stock: true, imageUrl: true, status: true, createdAt: true }
      });
      res.json({ products, store: { id: store.id, name: store.name, status: store.status } });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.post("/seller/products", authenticate, async (req, res, next) => {
    const parsed = productInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_PRODUCT", "Check the product name, category, price, stock and HTTPS image URL.");
    try {
      const account = await getAccount(req, prisma);
      const store = await prisma.commerceStore.findFirst({ where: { ownerId: account.id }, orderBy: { createdAt: "desc" } });
      if (!store) return sendError(res, 404, "STORE_NOT_FOUND", "Apply for a store before adding products.");
      if (store.status !== "ACTIVE") return sendError(res, 403, "STORE_NOT_APPROVED", "Your store must be approved before you can publish products.");
      const input = parsed.data;
      const product = await prisma.commerceProduct.create({
        data: {
          storeId: store.id, name: input.name, slug: slugify(input.name) + "-" + randomUUID().slice(0, 8),
          description: input.description || null, category: input.category,
          price: input.price, stock: input.stock, imageUrl: input.imageUrl || null, status: "ACTIVE"
        },
        select: { id: true, name: true, slug: true, description: true, category: true, price: true, currency: true, stock: true, imageUrl: true, status: true }
      });
      res.status(201).json({ product });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.patch("/seller/products/:id", authenticate, async (req, res, next) => {
    const parsed = productInput.partial().safeParse(req.body);
    if (!parsed.success || Object.keys(parsed.data || {}).length === 0) return sendError(res, 400, "INVALID_PRODUCT", "Provide at least one valid product field.");
    try {
      const account = await getAccount(req, prisma);
      const store = await prisma.commerceStore.findFirst({ where: { ownerId: account.id, status: "ACTIVE" } });
      if (!store) return sendError(res, 403, "STORE_NOT_APPROVED", "An approved store is required to manage products.");
      const data = { ...parsed.data };
      if (data.name) data.slug = slugify(data.name) + "-" + randomUUID().slice(0, 8);
      if (data.imageUrl === "") data.imageUrl = null;
      if (data.description === "") data.description = null;
      const changed = await prisma.commerceProduct.updateMany({
        where: { id: req.params.id, storeId: store.id },
        data: { ...data, price: data.price === undefined ? undefined : data.price }
      });
      if (changed.count !== 1) return sendError(res, 404, "PRODUCT_NOT_FOUND", "This product was not found in your store.");
      const product = await prisma.commerceProduct.findUnique({ where: { id: req.params.id } });
      res.json({ product });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.delete("/seller/products/:id", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const store = await prisma.commerceStore.findFirst({ where: { ownerId: account.id } });
      if (!store) return sendError(res, 404, "STORE_NOT_FOUND", "Store not found.");
      const changed = await prisma.commerceProduct.updateMany({
        where: { id: req.params.id, storeId: store.id },
        data: { status: "ARCHIVED" }
      });
      if (changed.count !== 1) return sendError(res, 404, "PRODUCT_NOT_FOUND", "This product was not found in your store.");
      res.status(204).end();
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.get("/cart", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const items = await prisma.commerceCartItem.findMany({
        where: { accountId: account.id },
        orderBy: { createdAt: "desc" },
        include: { product: { select: { id: true, name: true, price: true, currency: true, stock: true, imageUrl: true, status: true, store: { select: { name: true, slug: true, status: true } } } } }
      });
      const availableItems = items.filter((item) => item.product.status === "ACTIVE" && item.product.store.status === "ACTIVE");
      res.json({ items: availableItems });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.post("/cart/items", authenticate, async (req, res, next) => {
    const parsed = cartInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_CART_ITEM", "Choose a valid product and quantity.");
    try {
      const account = await getAccount(req, prisma);
      const product = await prisma.commerceProduct.findFirst({
        where: { id: parsed.data.productId, status: "ACTIVE", store: { status: "ACTIVE" } },
        select: { id: true, stock: true }
      });
      if (!product) return sendError(res, 404, "PRODUCT_NOT_AVAILABLE", "This product is no longer available.");
      const current = await prisma.commerceCartItem.findUnique({
        where: { accountId_productId: { accountId: account.id, productId: product.id } }
      });
      const nextQuantity = (current?.quantity || 0) + parsed.data.quantity;
      if (nextQuantity > product.stock) return sendError(res, 409, "INSUFFICIENT_STOCK", "The requested quantity is greater than the available stock.");
      const item = await prisma.commerceCartItem.upsert({
        where: { accountId_productId: { accountId: account.id, productId: product.id } },
        create: { accountId: account.id, productId: product.id, quantity: parsed.data.quantity },
        update: { quantity: nextQuantity },
        include: { product: { select: { id: true, name: true, price: true, currency: true, stock: true, imageUrl: true } } }
      });
      res.status(201).json({ item });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.patch("/cart/items/:id", authenticate, async (req, res, next) => {
    const parsed = quantityInput.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_QUANTITY", "Quantity must be a whole number from 1 to 99.");
    try {
      const account = await getAccount(req, prisma);
      const item = await prisma.commerceCartItem.findFirst({
        where: { id: req.params.id, accountId: account.id },
        include: { product: { select: { stock: true, status: true, store: { select: { status: true } } } } }
      });
      if (!item) return sendError(res, 404, "CART_ITEM_NOT_FOUND", "This item is not in your cart.");
      if (item.product.status !== "ACTIVE" || item.product.store.status !== "ACTIVE") return sendError(res, 409, "PRODUCT_NOT_AVAILABLE", "This product is no longer available.");
      if (parsed.data.quantity > item.product.stock) return sendError(res, 409, "INSUFFICIENT_STOCK", "The requested quantity is greater than the available stock.");
      const updated = await prisma.commerceCartItem.update({
        where: { id: item.id }, data: { quantity: parsed.data.quantity },
        include: { product: { select: { id: true, name: true, price: true, currency: true, stock: true, imageUrl: true } } }
      });
      res.json({ item: updated });
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.delete("/cart/items/:id", authenticate, async (req, res, next) => {
    try {
      const account = await getAccount(req, prisma);
      const changed = await prisma.commerceCartItem.deleteMany({ where: { id: req.params.id, accountId: account.id } });
      if (changed.count !== 1) return sendError(res, 404, "CART_ITEM_NOT_FOUND", "This item is not in your cart.");
      res.status(204).end();
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.code, error.message);
      next(error);
    }
  });

  router.get("/admin/stores", authenticate, loadMember, requireActiveMember, requireAdministrator, async (_req, res, next) => {
    try {
      const stores = await prisma.commerceStore.findMany({
        where: { status: "PENDING" }, orderBy: { createdAt: "asc" },
        select: { id: true, name: true, slug: true, description: true, status: true, createdAt: true, owner: { select: { email: true, displayName: true } } }
      });
      res.json({ stores });
    } catch (error) { next(error); }
  });

  router.patch("/admin/stores/:id", authenticate, loadMember, requireActiveMember, requireAdministrator, async (req, res, next) => {
    const parsed = storeDecision.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, "INVALID_STORE_DECISION", "Choose ACTIVE, REJECTED or SUSPENDED.");
    try {
      const result = await prisma.$transaction(async (tx) => {
        const changed = await tx.commerceStore.updateMany({
          where: { id: req.params.id, status: { in: ["PENDING", "ACTIVE"] } },
          data: { status: parsed.data.status }
        });
        if (changed.count !== 1) return null;
        const store = await tx.commerceStore.findUnique({ where: { id: req.params.id }, select: { id: true, name: true, slug: true, status: true } });
        await tx.auditLog.create({
          data: {
            actorId: req.auth.user.id,
            action: "COMMERCE_STORE_STATUS_CHANGED",
            entityType: "COMMERCE_STORE",
            entityId: store.id,
            metadata: { status: store.status }
          }
        });
        return store;
      });
      if (!result) return sendError(res, 404, "STORE_NOT_FOUND", "This store was not found or is no longer awaiting review.");
      res.json({ store: result });
    } catch (error) { next(error); }
  });

  return router;
}
