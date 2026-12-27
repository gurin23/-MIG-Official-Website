import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createCommerceRouter } from "../src/commerce-routes-v2.mjs";

async function withApi(prisma, run, identity = { uid: "firebase-test-user", email: "test@example.com", email_verified: true }) {
  const app = express();
  app.use(express.json());
  const authenticate = (req, _res, next) => {
    req.firebaseUser = identity;
    next();
  };
  app.use("/api/commerce", createCommerceRouter({ prisma, authenticate }));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try {
    await run("http://127.0.0.1:" + server.address().port);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("a Viewer cannot create products in a store", async () => {
  let productCreated = false;
  const prisma = {
    commerceAccount: {
      upsert: async () => ({ id: "account-1", email: "test@example.com", displayName: "Test" })
    },
    storeMembership: {
      findFirst: async () => ({ accountId: "account-1", role: "VIEWER", store: { id: "store-1", status: "ACTIVE" } })
    },
    commerceProduct: {
      create: async () => { productCreated = true; return {}; }
    }
  };
  await withApi(prisma, async (base) => {
    const response = await fetch(base + "/api/commerce/seller/stores/store-1/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test product", category: "Books", price: 100, stock: 1 })
    });
    const body = await response.json();
    assert.equal(response.status, 403);
    assert.equal(body.error.code, "STORE_PERMISSION_DENIED");
    assert.equal(productCreated, false);
  });
});

test("an internal MIG Administrator without a Commerce appointment is denied", async () => {
  let storesRead = false;
  const prisma = {
    user: {
      findUnique: async () => ({ id: "mig-user-1", status: "ACTIVE", role: "ADMINISTRATOR" })
    },
    commerceAdminAppointment: {
      findFirst: async () => null
    },
    commerceStore: {
      findMany: async () => { storesRead = true; return []; }
    }
  };
  await withApi(prisma, async (base) => {
    const response = await fetch(base + "/api/commerce/admin/stores");
    const body = await response.json();
    assert.equal(response.status, 403);
    assert.equal(body.error.code, "COMMERCE_ADMIN_REQUIRED");
    assert.equal(storesRead, false);
  });
});


test("a store product manager can update a product in their own store", async () => {
  const prisma = {
    commerceAccount: {
      upsert: async () => ({ id: "account-1", email: "test@example.com", displayName: "Test" })
    },
    storeMembership: {
      findFirst: async () => ({
        accountId: "account-1",
        role: "PRODUCT_MANAGER",
        store: { id: "store-1", status: "ACTIVE" }
      })
    },
    $transaction: async (callback) => callback({
      commerceProduct: {
        updateMany: async () => ({ count: 1 }),
        findUnique: async () => ({ id: "product-1", name: "Updated product" })
      },
      auditLog: { create: async () => ({}) }
    })
  };
  await withApi(prisma, async (base) => {
    const response = await fetch(base + "/api/commerce/seller/stores/store-1/products/product-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Updated product" })
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.product.name, "Updated product");
  });
});


test("an account with another email is denied even if it has an active Commerce ADMIN appointment", async () => {
  let storesRead = false;
  const prisma = {
    user: { findUnique: async () => ({ id: "other-user", email: "other@example.com", status: "ACTIVE" }) },
    commerceAdminAppointment: { findFirst: async () => ({ role: "ADMIN", revokedAt: null }) },
    commerceStore: { findMany: async () => { storesRead = true; return []; } }
  };
  await withApi(prisma, async (base) => {
    const response = await fetch(base + "/api/commerce/admin/stores");
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error.code, "COMMERCE_ADMIN_REQUIRED");
    assert.equal(storesRead, false);
  });
});

test("the designated verified email with an active ADMIN appointment can access Commerce administration", async () => {
  const prisma = {
    user: { findUnique: async () => ({ id: "designated-user", email: "ibrahimgurinmuhammad@gmail.com", status: "ACTIVE" }) },
    commerceAdminAppointment: { findFirst: async () => ({ role: "ADMIN", revokedAt: null }) },
    commerceStore: { findMany: async () => [] }
  };
  await withApi(prisma, async (base) => {
    const response = await fetch(base + "/api/commerce/admin/stores");
    assert.equal(response.status, 200);
  }, { uid: "designated-firebase-user", email: "ibrahimgurinmuhammad@gmail.com", email_verified: true });
});

test("the designated email is still denied when Firebase has not verified it", async () => {
  const prisma = { user: { findUnique: async () => ({ id: "designated-user", email: "ibrahimgurinmuhammad@gmail.com", status: "ACTIVE" }) } };
  await withApi(prisma, async (base) => {
    const response = await fetch(base + "/api/commerce/admin/stores");
    assert.equal(response.status, 403);
  }, { uid: "designated-firebase-user", email: "ibrahimgurinmuhammad@gmail.com", email_verified: false });
});
