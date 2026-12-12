import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../workspace/app.js", import.meta.url), "utf8");

test("operational-role sidebar destinations use role-scoped page IDs", () => {
  assert.match(source, /const roleViewId = "view-role-" \+ currentRole \+ "-" \+ name/);
  assert.match(source, /view\.dataset\.rolePageKey = currentRole \+ ":" \+ name/);
  assert.ok(source.includes(`document.querySelector('.role-page-view[data-role="' + currentRole + '"][data-role-view="' + name + '"]')`));
});

test("operational-role navigation never falls back to a shared role page", () => {
  assert.match(source, /let target = !isFounder\s*\? \(document\.getElementById\("view-role-" \+ currentRole \+ "-" \+ name\) \|\| ensureRolePageView\(name\)\)/);
  assert.doesNotMatch(source, /const sharedRoleViews = new Set\(\)/);
});

test("the topbar title follows the selected page heading", () => {
  assert.match(source, /\$\("pageTitle"\)\.textContent = target\.querySelector\("\.page-heading h1"\)/);
});
