import test from "node:test";
import assert from "node:assert/strict";
import { hasStorePermission, hasActiveCommerceAppointment, hasCommerceAdminRole } from "../src/commerce-policy.mjs";

test("store owners can manage products, teams and orders", () => {
  for (const permission of ["products:read", "products:write", "team:manage", "orders:read", "orders:decide"]) {
    assert.equal(hasStorePermission("OWNER", permission), true);
  }
});

test("managers can manage products and orders but cannot change the team", () => {
  assert.equal(hasStorePermission("MANAGER", "products:write"), true);
  assert.equal(hasStorePermission("MANAGER", "orders:decide"), true);
  assert.equal(hasStorePermission("MANAGER", "team:manage"), false);
});

test("product managers cannot access order management", () => {
  assert.equal(hasStorePermission("PRODUCT_MANAGER", "products:write"), true);
  assert.equal(hasStorePermission("PRODUCT_MANAGER", "orders:read"), false);
});

test("order managers cannot edit products or manage the team", () => {
  assert.equal(hasStorePermission("ORDER_MANAGER", "orders:decide"), true);
  assert.equal(hasStorePermission("ORDER_MANAGER", "products:write"), false);
  assert.equal(hasStorePermission("ORDER_MANAGER", "team:manage"), false);
});

test("viewers are read-only", () => {
  assert.equal(hasStorePermission("VIEWER", "products:read"), true);
  assert.equal(hasStorePermission("VIEWER", "products:write"), false);
  assert.equal(hasStorePermission("VIEWER", "orders:decide"), false);
  assert.equal(hasStorePermission("VIEWER", "team:manage"), false);
});

test("unknown roles and permissions are denied", () => {
  assert.equal(hasStorePermission("ADMINISTRATOR", "team:manage"), false);
  assert.equal(hasStorePermission("OWNER", "billing:refund"), false);
});

test("only active Commerce appointments grant Commerce administration", () => {
  assert.equal(hasCommerceAdminRole({ role: "MODERATOR", revokedAt: null }, "MODERATOR"), true);
  assert.equal(hasCommerceAdminRole({ role: "MODERATOR", revokedAt: null }, "ADMIN"), false);
  assert.equal(hasCommerceAdminRole({ role: "ADMIN", revokedAt: null }, "ADMIN"), true);
  assert.equal(hasActiveCommerceAppointment({ role: "ADMIN", revokedAt: new Date() }), false);
  assert.equal(hasActiveCommerceAppointment({ role: "ADMIN" }), false);
  assert.equal(hasCommerceAdminRole({ role: "ADMIN", revokedAt: undefined }, "ADMIN"), false);
  assert.equal(hasCommerceAdminRole(null), false);
});
