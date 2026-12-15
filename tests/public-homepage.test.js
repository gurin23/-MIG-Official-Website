import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("public homepage exposes the main MIG information sections", () => {
  for (const id of ["home","about","work","principles","ecosystem","organisation","contact"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing homepage section: " + id);
  }
});

test("public homepage keeps account registration and workspace sign-in routes", () => {
  assert.match(html, /platform\/\?mode=register/);
  assert.match(html, /platform\/\?mode=login/);
});

test("public homepage labels product initiatives as concepts, not launched services", () => {
  assert.match(html, /developing initiatives and product concepts/);
  assert.match(html, /MIG Digital School/);
  assert.match(html, /MIG Data Sub/);
  assert.match(html, /MIG Life/);
});

test("public department directory reads only published department summaries", () => {
  assert.match(html, /collection\(db,"publicContent"\)/);
  assert.match(html, /where\("published","==",true\)/);
  assert.match(html, /filter\(x=>x\.type==="department"\)/);
  assert.match(html, /department\.summary/);
  assert.match(html, /The department directory is temporarily unavailable/);
});

test("public directory renders Firestore text using DOM text nodes", () => {
  assert.match(html, /heading\.textContent=item\.title/);
  assert.match(html, /p\.textContent=item\.summary/);
  assert.doesNotMatch(html, /innerHTML\s*=\s*.*department\.(title|summary)/);
});

test("homepage mobile menu exposes its expanded state accessibly", () => {
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /menu\.setAttribute\("aria-expanded",String\(open\)\)/);
});
