export const COMMERCE_ADMIN_EMAIL = "ibrahimgurinmuhammad@gmail.com";

export function isCommerceAdminEmail(email) {
  return typeof email === "string" && email.trim().toLowerCase() === COMMERCE_ADMIN_EMAIL;
}

const STORE_PERMISSIONS = Object.freeze({
  OWNER: Object.freeze(["products:read", "products:write", "team:manage", "orders:read", "orders:decide"]),
  MANAGER: Object.freeze(["products:read", "products:write", "orders:read", "orders:decide"]),
  PRODUCT_MANAGER: Object.freeze(["products:read", "products:write"]),
  ORDER_MANAGER: Object.freeze(["products:read", "orders:read", "orders:decide"]),
  VIEWER: Object.freeze(["products:read"])
});

export function hasStorePermission(role, permission) {
  return STORE_PERMISSIONS[role]?.includes(permission) === true;
}

export function hasActiveCommerceAppointment(appointment) {
  return Boolean(appointment && appointment.revokedAt === null && ["ADMIN", "MODERATOR"].includes(appointment.role));
}

export function hasCommerceAdminRole(appointment, requiredRole = "MODERATOR") {
  if (!hasActiveCommerceAppointment(appointment)) return false;
  return requiredRole === "MODERATOR" || appointment.role === "ADMIN";
}
