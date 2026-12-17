export const MEMBER_ASSIGNABLE_ROLES = Object.freeze([
  "DEPARTMENT_DIRECTOR",
  "PROJECT_MANAGER",
  "EMPLOYEE",
  "HR_MANAGER",
  "FINANCE_MANAGER",
  "VIEWER"
]);

const ADMINISTRATOR_ROLES = new Set(["FOUNDER", "ADMINISTRATOR"]);

export function isActiveMember(user) {
  return Boolean(user && user.status === "ACTIVE");
}

export function hasAdministratorAccess(user) {
  return isActiveMember(user) && ADMINISTRATOR_ROLES.has(user.role);
}

export function isAssignableMemberRole(role) {
  return MEMBER_ASSIGNABLE_ROLES.includes(role);
}
