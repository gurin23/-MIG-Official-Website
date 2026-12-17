import test from "node:test";
import assert from "node:assert/strict";
import {
  MEMBER_ASSIGNABLE_ROLES,
  isActiveMember,
  hasAdministratorAccess,
  isAssignableMemberRole
} from "../src/access-policy.mjs";

test("only ACTIVE accounts pass the membership gate", () => {
  for (const status of ["PENDING", "SUSPENDED", "DISABLED"]) {
    assert.equal(isActiveMember({ status, role: "EMPLOYEE" }), false);
  }
  assert.equal(isActiveMember({ status: "ACTIVE", role: "EMPLOYEE" }), true);
  assert.equal(isActiveMember(null), false);
});

test("administrator access requires ACTIVE status and a privileged role", () => {
  assert.equal(hasAdministratorAccess({ status: "ACTIVE", role: "FOUNDER" }), true);
  assert.equal(hasAdministratorAccess({ status: "ACTIVE", role: "ADMINISTRATOR" }), true);
  assert.equal(hasAdministratorAccess({ status: "PENDING", role: "FOUNDER" }), false);
  assert.equal(hasAdministratorAccess({ status: "SUSPENDED", role: "ADMINISTRATOR" }), false);
  assert.equal(hasAdministratorAccess({ status: "ACTIVE", role: "EMPLOYEE" }), false);
  assert.equal(hasAdministratorAccess(null), false);
});

test("membership approvals cannot assign Founder or Administrator roles", () => {
  assert.deepEqual(MEMBER_ASSIGNABLE_ROLES, [
    "DEPARTMENT_DIRECTOR", "PROJECT_MANAGER", "EMPLOYEE",
    "HR_MANAGER", "FINANCE_MANAGER", "VIEWER"
  ]);
  for (const role of MEMBER_ASSIGNABLE_ROLES) assert.equal(isAssignableMemberRole(role), true);
  assert.equal(isAssignableMemberRole("FOUNDER"), false);
  assert.equal(isAssignableMemberRole("ADMINISTRATOR"), false);
  assert.equal(isAssignableMemberRole("owner"), false);
});
