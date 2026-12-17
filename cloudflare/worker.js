const PROJECT_ID = "modern-innovation-group";
const DATABASE = "(default)";
const FOUNDER_EMAIL = "ibrahimgurinmuhammad@gmail.com";
const ALLOWED_ORIGINS = new Set([
  "https://modern-innovation-group.web.app",
  "https://modern-innovation-group.firebaseapp.com"
]);
const FIRESTORE_ROOT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE}/documents`;
let cachedAccessToken = "";
let cachedAccessTokenExpiry = 0;

function corsHeaders(origin) {
  const headers = new Headers({
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400"
  });
  if (ALLOWED_ORIGINS.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function json(body, status, origin) {
  const headers = corsHeaders(origin);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

function fail(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeJson(value) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function pemToBytes(pem) {
  const body = String(pem || "").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function getGoogleAccessToken(env) {
  const now = Date.now();
  if (cachedAccessToken && cachedAccessTokenExpiry > now + 60000) return cachedAccessToken;
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw fail("backend_not_configured", "The Cloudflare Firebase service credential has not been configured.", 503);
  }
  let account;
  try { account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON); }
  catch { throw fail("backend_configuration_invalid", "The Cloudflare service credential is not valid JSON.", 503); }
  if (!account.client_email || !account.private_key || !account.token_uri) {
    throw fail("backend_configuration_invalid", "The Cloudflare service credential is missing required fields.", 503);
  }

  const issuedAt = Math.floor(now / 1000);
  const unsigned = encodeJson({ alg: "RS256", typ: "JWT" }) + "." + encodeJson({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit",
    aud: account.token_uri,
    iat: issuedAt,
    exp: issuedAt + 3600
  });
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + base64Url(new Uint8Array(signature));
  const response = await fetch(account.token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw fail("google_auth_failed", "Cloudflare could not obtain a Google API access token. Check the service account configuration.", 503);
  }
  cachedAccessToken = payload.access_token;
  cachedAccessTokenExpiry = now + Math.max(60, Number(payload.expires_in || 3600)) * 1000;
  return cachedAccessToken;
}

async function verifyFirebaseUser(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) throw fail("unauthenticated", "A Firebase sign-in token is required.", 401);
  if (!env.FIREBASE_WEB_API_KEY) throw fail("backend_not_configured", "The Firebase Web API key is not configured in the Worker.", 503);

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: match[1] })
  });
  const payload = await response.json().catch(() => ({}));
  const user = payload.users && payload.users[0];
  if (!response.ok || !user || !user.localId || !user.email) {
    throw fail("unauthenticated", "Your Firebase session is invalid or expired. Sign in again.", 401);
  }
  if (user.disabled === true) throw fail("permission-denied", "This account is disabled.", 403);
  if (user.emailVerified !== true) throw fail("permission-denied", "A verified email address is required for privileged MIG actions.", 403);
  return { uid: user.localId, email: String(user.email).trim().toLowerCase() };
}

async function firestoreRequest(path, token, body, method = "POST") {
  const response = await fetch(FIRESTORE_ROOT + path, {
    method,
    headers: {
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const status = response.status === 404 ? 404 : response.status === 403 ? 403 : 502;
    throw fail("firestore_request_failed", status === 403
      ? "The Cloudflare service account does not have the required Firestore permissions."
      : status === 404 ? "The requested MIG record was not found." : "The Firestore service could not complete the request.", status);
  }
  return payload;
}

function docName(collection, id) {
  return `projects/${PROJECT_ID}/databases/${DATABASE}/documents/${collection}/${id}`;
}

function stringValue(value) { return { stringValue: String(value) }; }
function timestampValue(value) { return { timestampValue: value }; }
function mapValue(fields) { return { mapValue: { fields } }; }
function nullableMap(value) { return value ? mapValue(value) : { nullValue: null }; }

async function beginTransaction(token) {
  const result = await firestoreRequest(":beginTransaction", token, { options: { readWrite: {} } });
  if (!result.transaction) throw fail("transaction_failed", "Firestore did not start a transaction.", 502);
  return result.transaction;
}

async function batchGet(token, transaction, names) {
  if (!names.length) return [];
  return firestoreRequest(":batchGet", token, { documents: names, ...(transaction ? { transaction } : {}) });
}

async function runQuery(token, transaction, collection, field, operator, value) {
  const result = await firestoreRequest(":runQuery", token, {
    structuredQuery: {
      from: [{ collectionId: collection }],
      where: {
        fieldFilter: {
          field: { fieldPath: field },
          op: operator,
          value: stringValue(value)
        }
      },
      limit: 1
    },
    transaction
  });
  return (Array.isArray(result) ? result : []).some(item => item.document);
}

function foundDocument(batch, name) {
  const item = batch.find(entry => entry.found && entry.found.name === name);
  return item ? item.found : null;
}

async function commitDeleteAndAudit(token, transaction, deleteNames, actor, kind, id, before) {
  const auditName = docName("auditLogs", crypto.randomUUID());
  const now = new Date().toISOString();
  const writes = deleteNames.map(name => ({
    delete: name,
    currentDocument: { exists: true }
  }));
  writes.push({
    update: {
      name: auditName,
      fields: {
        actorUid: stringValue(actor.uid),
        targetUid: stringValue(""),
        targetType: stringValue(kind),
        targetId: stringValue(id),
        action: stringValue(kind + ".deleted"),
        before: mapValue(before),
        after: { nullValue: null },
        createdAt: timestampValue(now)
      }
    },
    currentDocument: { exists: false }
  });
  await firestoreRequest(":commit", token, { transaction, writes });
}

async function deleteMemberAccount(actor, data, env) {
  const uid = typeof data.uid === "string" ? data.uid.trim() : "";
  const confirmUid = typeof data.confirmUid === "string" ? data.confirmUid.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || confirmUid !== uid) throw fail("invalid_argument", "A valid member UID and exact UID confirmation are required.");
  if (uid === actor.uid) throw fail("permission_denied", "You cannot delete your own signed-in account here.", 403);
  const token = await getGoogleAccessToken(env);
  const transaction = await beginTransaction(token);
  const access = await requireOrganisationAdminMarker(token, actor, transaction);
  const profileName = docName("userProfiles", uid);
  const targetAdminName = docName("admins", uid);
  const docs = await batchGet(token, transaction, [profileName, targetAdminName]);
  const profile = foundDocument(docs, profileName);
  if (!profile) throw fail("not_found", "The MIG member profile no longer exists.", 404);
  const fields = profile.fields || {};
  const email = String(fields.email?.stringValue || "").trim().toLowerCase();
  const targetAdmin = foundDocument(docs, targetAdminName);
  const targetAdminActive = targetAdmin?.fields?.active?.booleanValue === true;
  const targetAdminEmail = String(targetAdmin?.fields?.email?.stringValue || "").trim().toLowerCase();
  if (email === FOUNDER_EMAIL || targetAdminEmail === FOUNDER_EMAIL) throw fail("protected_account", "The Founder account is protected and cannot be deleted through member management.", 409);
  if (access.administrator && targetAdminActive) throw fail("protected_account", "Administrators cannot delete another active Administrator account. Ask the Founder to manage that account.", 409);

  // Delete Auth first. USER_NOT_FOUND is safe for orphan-profile cleanup;
  // USER_DISABLED is not: the identity still exists and must not be orphaned.
  const authDelete = await fetch("https://identitytoolkit.googleapis.com/v1/projects/" + PROJECT_ID + "/accounts:delete", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ localId: uid })
  });
  const authPayload = await authDelete.json().catch(() => ({}));
  const authCode = String(authPayload?.error?.message || "");
  if (!authDelete.ok && !/USER_NOT_FOUND/i.test(authCode)) {
    const permissionFailure = /PERMISSION_DENIED|INSUFFICIENT_PERMISSION|AUTHORIZATION_PERMISSION_DENIED/i.test(authCode);
    throw fail(permissionFailure ? "firebase_auth_permission_denied" : "auth_delete_failed",
      permissionFailure ? "The Cloudflare service account lacks Firebase Authentication user-deletion permission. Grant it the Firebase Authentication Admin role, then retry." : "Firebase Authentication could not delete this account. The MIG profile was left unchanged.",
      permissionFailure ? 403 : 502);
  }
  const before = {
    displayName: stringValue(fields.displayName?.stringValue || ""),
    email: stringValue(email),
    status: stringValue(fields.status?.stringValue || "unknown"),
    role: stringValue(fields.role?.stringValue || "")
  };
  const auditName = docName("auditLogs", crypto.randomUUID());
  const writes = [
    { delete: profileName, currentDocument: { exists: true } },
    ...(targetAdmin ? [{ delete: targetAdminName }] : []),
    { update: { name: auditName, fields: {
      actorUid: stringValue(actor.uid), targetUid: stringValue(uid),
      targetType: stringValue("member"), targetId: stringValue(uid),
      action: stringValue("member.deleted"), before: mapValue(before),
      after: { nullValue: null }, createdAt: timestampValue(new Date().toISOString())
    } }, currentDocument: { exists: false } }
  ];
  await firestoreRequest(":commit", token, { transaction, writes });
  return { ok: true, uid, authAccountDeleted: authDelete.ok, profileDeleted: true, actorRole: access.founder ? "founder" : "administrator" };
}

async function deleteChatMessage(actor, data, env) {
  const roomId = typeof data.roomId === "string" ? data.roomId.trim() : "";
  const messageId = typeof data.messageId === "string" ? data.messageId.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(roomId) || !/^[A-Za-z0-9_-]{1,128}$/.test(messageId)) {
    throw fail("invalid_argument", "A valid conversation and message ID are required.");
  }
  if (data.confirmDelete !== true) throw fail("confirmation_required", "Explicit message deletion confirmation is required.");
  const token = await getGoogleAccessToken(env);
  const transaction = await beginTransaction(token);
  const messageName = docName("chatRooms/" + roomId + "/messages", messageId);
  const docs = await batchGet(token, transaction, [docName("admins", actor.uid), messageName]);
  await requireOrganisationAdminMarker(token, actor, transaction);
  const message = foundDocument(docs, messageName);
  if (!message) throw fail("not_found", "This message no longer exists.", 404);
  const fields = message.fields || {};
  const senderUid = readString(fields, "senderUid");
  const senderName = readString(fields, "senderName").slice(0, 120);
  const auditName = docName("auditLogs", crypto.randomUUID());
  const now = new Date().toISOString();
  await firestoreRequest(":commit", token, {
    transaction,
    writes: [
      { delete: messageName, currentDocument: { exists: true } },
      { update: { name: auditName, fields: {
        actorUid: stringValue(actor.uid), targetUid: stringValue(senderUid),
        targetType: stringValue("chat_message"),
        targetId: stringValue("chatRooms/" + roomId + "/messages/" + messageId),
        action: stringValue("message.moderated_deleted"),
        before: mapValue({ senderUid: stringValue(senderUid), senderName: stringValue(senderName), roomId: stringValue(roomId) }),
        after: { nullValue: null }, createdAt: timestampValue(now)
      } }, currentDocument: { exists: false } }
    ]
  });
  return { ok: true, roomId, messageId, senderUid };
}

async function deleteOrganisationRecord(actor, data, env) {
  const kind = typeof data.kind === "string" ? data.kind : "";
  const id = typeof data.id === "string" ? data.id.trim() : "";
  if (!["project", "department", "resource"].includes(kind) || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    throw fail("invalid_argument", "The requested record type or ID is invalid.");
  }
  if (data.confirmDelete !== true) throw fail("confirmation_required", "Explicit deletion confirmation is required.");

  const accessToken = await getGoogleAccessToken(env);
  const transaction = await beginTransaction(accessToken);
  try {
    const adminName = docName("admins", actor.uid);
    const refs = kind === "project"
      ? [adminName, docName("projects", id)]
      : kind === "department"
        ? [adminName, docName("departments", id), docName("publicContent", id)]
        : [adminName, docName("publicContent", id)];
    const docs = await batchGet(accessToken, transaction, refs);
    const admin = foundDocument(docs, adminName);
    const adminData = admin && admin.fields ? admin.fields : {};
    const markerActive = adminData.active && adminData.active.booleanValue === true;
    const markerEmail = String(adminData.email && adminData.email.stringValue || "").toLowerCase();
    const isFounder = actor.email === FOUNDER_EMAIL && markerActive && markerEmail === actor.email;
    const isAdministrator = actor.email !== FOUNDER_EMAIL && markerActive
      && markerEmail === actor.email
      && adminData.accessLevel && adminData.accessLevel.stringValue === "administrator";
    if (!isFounder && !isAdministrator) throw fail("permission_denied", "Active Founder or Administrator access is required.", 403);
    if (kind === "department" && !isFounder) throw fail("permission_denied", "Only the Founder can permanently delete a department.", 403);

    const deleteNames = [];
    let before = {};
    if (kind === "project") {
      const projectName = docName("projects", id);
      const project = foundDocument(docs, projectName);
      if (!project) throw fail("not_found", "Project record was not found.", 404);
      if (await runQuery(accessToken, transaction, "tasks", "projectId", "EQUAL", id)) {
        throw fail("linked_records", "This project has linked task records. Remove or reassign those records before deleting the project.", 409);
      }
      const fields = project.fields || {};
      before = {
        title: fields.title || stringValue(""),
        status: fields.status || stringValue("")
      };
      deleteNames.push(projectName);
    } else if (kind === "resource") {
      const publicName = docName("publicContent", id);
      const publicEntry = foundDocument(docs, publicName);
      if (!publicEntry) throw fail("not_found", "Published content record was not found.", 404);
      const fields = publicEntry.fields || {};
      if (!fields.type || fields.type.stringValue !== "resource") {
        throw fail("record_type_mismatch", "The selected record is not a resource.", 409);
      }
      before = {
        title: fields.title || stringValue(""),
        name: fields.name || stringValue(""),
        published: fields.published || { booleanValue: false }
      };
      deleteNames.push(publicName);
    } else {
      const departmentName = docName("departments", id);
      const publicName = docName("publicContent", id);
      const department = foundDocument(docs, departmentName);
      const publicEntry = foundDocument(docs, publicName);
      if (!department && !publicEntry) throw fail("not_found", "Department record was not found.", 404);
      if (publicEntry && (!publicEntry.fields.type || publicEntry.fields.type.stringValue !== "department")) {
        throw fail("record_type_mismatch", "The matching public-content record is not a department.", 409);
      }
      if (await runQuery(accessToken, transaction, "userProfiles", "departmentId", "EQUAL", id)) {
        throw fail("linked_members", "This department still has assigned members. Reassign them before deleting the department.", 409);
      }
      if (await runQuery(accessToken, transaction, "projects", "departmentIds", "ARRAY_CONTAINS", id)
        || await runQuery(accessToken, transaction, "projects", "departmentId", "EQUAL", id)) {
        throw fail("linked_projects", "This department is still referenced by a project. Remove the department from those projects before deleting it.", 409);
      }
      const fields = (department || publicEntry).fields || {};
      before = {
        title: fields.title || stringValue(""),
        name: fields.name || stringValue(""),
        published: fields.published || { booleanValue: false }
      };
      if (department) deleteNames.push(departmentName);
      if (publicEntry) deleteNames.push(publicName);
    }
    await commitDeleteAndAudit(accessToken, transaction, deleteNames, actor, kind, id, before);
    return { ok: true, kind, id };
  } catch (error) {
    // Firestore transactions are abandoned automatically when not committed.
    throw error;
  }
}


function readString(fields, key) { return String(fields && fields[key] && fields[key].stringValue || ""); }
function readBoolean(fields, key) { return Boolean(fields && fields[key] && fields[key].booleanValue === true); }
function readMap(fields, key) { return fields && fields[key] && fields[key].mapValue ? fields[key].mapValue.fields || {} : {}; }

async function requireFounderMarker(token, actor) {
  if (actor.email !== FOUNDER_EMAIL) throw fail("permission_denied", "Founder authority is required.", 403);
  const name = docName("admins", actor.uid);
  const docs = await batchGet(token, null, [name]);
  const marker = foundDocument(docs, name);
  const fields = marker && marker.fields || {};
  if (!readBoolean(fields, "active") || readString(fields, "email").toLowerCase() !== actor.email) {
    throw fail("permission_denied", "Your active Founder marker could not be verified.", 403);
  }
  return true;
}

async function lookupAuthUser(token, uid) {
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/projects/" + PROJECT_ID + "/accounts:lookup", {
    method: "POST",
    headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ localId: [uid] })
  });
  const payload = await response.json().catch(() => ({}));
  const user = payload.users && payload.users[0];

  // Record only provider diagnostics in Worker logs. Never send raw provider
  // payloads, account identifiers, or internal error details to the browser.
  if (!response.ok) {
    const providerError = payload && payload.error || {};
    console.error("MIG_ADMIN_AUTH_LOOKUP_FAILED", JSON.stringify({
      httpStatus: response.status,
      providerStatus: String(providerError.status || ""),
      providerCode: Number(providerError.code || response.status),
      providerMessage: String(providerError.message || "").slice(0, 240)
    }));
  }

  // Keep IAM/API failures distinct from a genuinely missing member account.
  if (response.status === 403) {
    throw fail("auth_lookup_permission_denied", "The secure account lookup service is missing permission to verify member accounts. Ask the MIG technical administrator to check its Firebase Authentication access.", 503);
  }
  if (response.status === 404 || response.ok && (!user || user.localId !== uid)) {
    throw fail("target_auth_not_found", "No Firebase Authentication account matches this member's UID. Confirm that the member has completed account registration and that the profile UID is correct.", 404);
  }
  if (!response.ok) {
    throw fail("auth_lookup_unavailable", "The secure account verification service could not complete the lookup. No Administrator access was changed. Try again later or contact the MIG technical administrator.", 503);
  }
  const eligibility = {
    uidMatched: user.localId === uid,
    disabled: user.disabled === true,
    emailVerified: user.emailVerified === true,
    emailVerifiedFieldPresent: typeof user.emailVerified === "boolean",
    emailPresent: typeof user.email === "string" && user.email.trim().length > 0
  };
  if (eligibility.disabled || !eligibility.emailVerified || !eligibility.emailPresent) {
    console.error("MIG_ADMIN_AUTH_ACCOUNT_INELIGIBLE", JSON.stringify(eligibility));
    if (eligibility.disabled) {
      throw fail("target_auth_disabled", "The selected Firebase Authentication account is disabled. No Administrator access was changed.", 409);
    }
    if (!eligibility.emailPresent) {
      throw fail("target_email_missing", "The selected Firebase account does not have an email address. No Administrator access was changed.", 409);
    }
    if (!eligibility.emailVerified) {
      throw fail("target_email_unverified", "The member's email address is not verified. Ask the member to open the Firebase verification email while signed in, then try granting Administrator access again. MIG will not mark an email as verified on the member's behalf.", 409);
    }
  }
  return { email: String(user.email).trim().toLowerCase() };
}

async function listAdministrators(actor, env) {
  const token = await getGoogleAccessToken(env);
  await requireFounderMarker(token, actor);
  const response = await firestoreRequest(":runQuery", token, {
    structuredQuery: {
      from: [{ collectionId: "admins" }],
      where: { fieldFilter: { field: { fieldPath: "accessLevel" }, op: "EQUAL", value: stringValue("administrator") } },
      limit: 100
    }
  });
  const rows = (Array.isArray(response) ? response : []).filter(item => item.document).map(item => {
    const doc = item.document;
    const fields = doc.fields || {};
    return {
      uid: doc.name.split("/").pop(),
      email: readString(fields, "email"),
      active: readBoolean(fields, "active"),
      updatedAt: fields.updatedAt && fields.updatedAt.timestampValue || null
    };
  });
  return { administrators: rows };
}

async function requireOrganisationAdminMarker(token, actor, transaction = null) {
  const name = docName("admins", actor.uid);
  const docs = await batchGet(token, transaction, [name]);
  const marker = foundDocument(docs, name);
  const fields = marker && marker.fields || {};
  const active = readBoolean(fields, "active") && readString(fields, "email").toLowerCase() === actor.email;
  const founder = active && actor.email === FOUNDER_EMAIL;
  const administrator = active && actor.email !== FOUNDER_EMAIL && readString(fields, "accessLevel") === "administrator";
  if (!founder && !administrator) throw fail("permission_denied", "Active Founder or Administrator access is required.", 403);
  return { founder, administrator };
}

async function listMemberAccountsForDeletion(actor, env) {
  await requireOrganisationAdminMarker(await getGoogleAccessToken(env), actor);
  const token = await getGoogleAccessToken(env);
  const result = await firestoreRequest(":runQuery", token, {
    structuredQuery: { from: [{ collectionId: "userProfiles" }], limit: 200,
      select: { fields: [{ fieldPath: "displayName" }, { fieldPath: "email" }, { fieldPath: "status" }, { fieldPath: "role" }] } }
  });
  const members = (Array.isArray(result) ? result : []).filter(row => row.document?.name).map(row => {
    const fields = row.document.fields || {};
    return { uid: row.document.name.split("/").pop(), displayName: readString(fields, "displayName"),
      email: readString(fields, "email"), status: readString(fields, "status") || "pending", role: readString(fields, "role") };
  });
  return { members };
}

async function listChatMembers(actor, env) {
  const token = await getGoogleAccessToken(env);
  const profileName = docName("userProfiles", actor.uid);
  const adminName = docName("admins", actor.uid);
  const identityDocs = await batchGet(token, null, [profileName, adminName]);
  const profileDoc = foundDocument(identityDocs, profileName);
  const adminDoc = foundDocument(identityDocs, adminName);
  const profile = profileDoc && profileDoc.fields || {};
  const admin = adminDoc && adminDoc.fields || {};
  const markerActive = readBoolean(admin, "active") && readString(admin, "email").toLowerCase() === actor.email;
  const founder = markerActive && actor.email === FOUNDER_EMAIL;
  const administrator = markerActive && actor.email !== FOUNDER_EMAIL && readString(admin, "accessLevel") === "administrator";
  const activeMember = readString(profile, "status") === "active"
    && ["department_director", "project_manager", "employee", "hr_manager", "finance_manager", "viewer"].includes(readString(profile, "role"));
  if (!founder && !administrator && !activeMember) {
    throw fail("permission_denied", "Active MIG membership is required to browse the member directory.", 403);
  }
  const result = await firestoreRequest(":runQuery", token, {
    structuredQuery: {
      from: [{ collectionId: "userProfiles" }],
      where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: stringValue("active") } },
      limit: 200,
      select: { fields: [{ fieldPath: "displayName" }, { fieldPath: "role" }, { fieldPath: "departmentId" }, { fieldPath: "status" }] }
    }
  });
  const members = (Array.isArray(result) ? result : [])
    .filter(row => row.document)
    .map(row => {
      const fields = row.document.fields || {};
      return {
        uid: row.document.name.split("/").pop(),
        displayName: readString(fields, "displayName") || "MIG member",
        role: readString(fields, "role") || "member",
        departmentId: readNullableString(fields, "departmentId")
      };
    })
    .filter(member => member.uid)
    .sort((left,right) => left.displayName.localeCompare(right.displayName));
  return { members };
}

async function listDepartmentAssignments(actor, env) {
  const token = await getGoogleAccessToken(env);
  const access = await requireOrganisationAdminMarker(token, actor);
  const [profileResult, departmentResult, administratorResult] = await Promise.all([
    firestoreRequest(":runQuery", token, { structuredQuery: { from: [{ collectionId: "userProfiles" }], limit: 200 } }),
    firestoreRequest(":runQuery", token, { structuredQuery: { from: [{ collectionId: "departments" }], limit: 100 } }),
    firestoreRequest(":runQuery", token, {
      structuredQuery: {
        from: [{ collectionId: "admins" }],
        where: { fieldFilter: { field: { fieldPath: "active" }, op: "EQUAL", value: { booleanValue: true } } },
        limit: 200
      }
    })
  ]);
  const profileRows = (Array.isArray(profileResult) ? profileResult : []).filter(row => row.document);
  const activeAdministratorUids = new Set(
    (Array.isArray(administratorResult) ? administratorResult : [])
      .filter(row => row.document && readBoolean(row.document.fields || {}, "active"))
      .map(row => row.document.name.split("/").pop())
  );
  const members = profileRows.filter(row => {
    const fields = row.document.fields || {};
    const uid = row.document.name.split("/").pop();
    const role = readString(fields, "role");
    return readString(fields, "status") === "active"
      && uid !== actor.uid
      && !activeAdministratorUids.has(uid)
      && (access.founder || role !== "department_director");
  }).map(row => {
    const fields = row.document.fields || {};
    return {
      uid: row.document.name.split("/").pop(),
      displayName: readString(fields, "displayName") || "MIG member",
      role: readString(fields, "role") || "unassigned",
      departmentId: readNullableString(fields, "departmentId"),
      status: "active"
    };
  }).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const departments = (Array.isArray(departmentResult) ? departmentResult : []).filter(row => row.document).map(row => {
    const fields = row.document.fields || {};
    return {
      id: row.document.name.split("/").pop(),
      name: readString(fields, "name") || readString(fields, "title") || "Department",
      active: fields.active?.booleanValue !== false
    };
  }).filter(item => item.active).sort((a, b) => a.name.localeCompare(b.name));
  return { members, departments };
}

async function updateMemberDepartment(actor, data, env) {
  const uid = typeof data.uid === "string" ? data.uid.trim() : "";
  const departmentId = typeof data.departmentId === "string" ? data.departmentId.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || departmentId && !/^[A-Za-z0-9_-]{1,128}$/.test(departmentId)) {
    throw fail("invalid_argument", "Choose a valid member and department.");
  }
  if (uid === actor.uid) throw fail("permission_denied", "You cannot change your own department assignment.", 403);
  const token = await getGoogleAccessToken(env);
  const transaction = await beginTransaction(token);
  const names = [
    docName("admins", actor.uid),
    docName("userProfiles", uid),
    docName("admins", uid)
  ];
  if (departmentId) names.push(docName("departments", departmentId));
  const docs = await batchGet(token, transaction, names);
  const access = await requireOrganisationAdminMarker(token, actor, transaction);
  const profile = foundDocument(docs, docName("userProfiles", uid));
  const targetAdmin = foundDocument(docs, docName("admins", uid));
  const fields = profile && profile.fields || {};
  if (!profile || readString(fields, "status") !== "active") throw fail("target_not_active", "Only active approved members can be assigned.", 409);
  if (targetAdmin && readBoolean(targetAdmin.fields || {}, "active")) throw fail("protected_admin_target", "Administrator accounts cannot be changed through ordinary department assignment.", 409);
  if (readString(fields, "role") === "department_director" && !access.founder) {
    throw fail("director_scope_protected", "Only the Founder can change a Department Director's department assignment.", 403);
  }
  let department = null;
  if (departmentId) {
    department = foundDocument(docs, docName("departments", departmentId));
    if (!department || department.fields?.active?.booleanValue === false) throw fail("invalid_department", "Choose a current active department.", 409);
  }
  const previousDepartmentId = readNullableString(fields, "departmentId");
  const now = new Date().toISOString();
  const nextDepartment = departmentId ? stringValue(departmentId) : { nullValue: null };
  const auditName = docName("auditLogs", crypto.randomUUID());
  await firestoreRequest(":commit", token, {
    transaction,
    writes: [
      {
        update: {
          name: docName("userProfiles", uid),
          fields: {
            departmentId: nextDepartment,
            updatedAt: timestampValue(now),
            reviewedBy: stringValue(actor.uid)
          }
        },
        updateMask: { fieldPaths: ["departmentId", "updatedAt", "reviewedBy"] }
      },
      {
        update: {
          name: auditName,
          fields: {
            actorUid: stringValue(actor.uid),
            targetUid: stringValue(uid),
            action: stringValue("member.department_changed"),
            before: mapValue({ departmentId: previousDepartmentId ? stringValue(previousDepartmentId) : { nullValue: null } }),
            after: mapValue({ departmentId: nextDepartment }),
            createdAt: timestampValue(now)
          }
        },
        currentDocument: { exists: false }
      }
    ]
  });
  return { ok: true, uid, departmentId };
}

async function directorProfile(token, actor) {
  const name = docName("userProfiles", actor.uid);
  const docs = await batchGet(token, null, [name]);
  const profile = foundDocument(docs, name);
  const fields = profile && profile.fields || {};
  const departmentId = readNullableString(fields, "departmentId");
  if (!profile || readString(fields, "status") !== "active" || readString(fields, "role") !== "department_director") {
    throw fail("permission_denied", "Active Department Director access is required.", 403);
  }
  if (!departmentId) throw fail("department_not_assigned", "Your account does not have an assigned department.", 409);
  return { fields, departmentId };
}

async function submitDepartmentReport(actor, data, env) {
  const token = await getGoogleAccessToken(env);
  const profile = await directorProfile(token, actor);
  const departmentName = docName("departments", profile.departmentId);
  const departmentDocs = await batchGet(token, null, [departmentName]);
  const department = foundDocument(departmentDocs, departmentName);
  if (!department || department.fields?.active?.booleanValue === false) throw fail("department_unavailable", "Your assigned department is unavailable.", 409);
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const reportingPeriod = typeof data.reportingPeriod === "string" ? data.reportingPeriod.trim() : "";
  const summary = typeof data.summary === "string" ? data.summary.trim() : "";
  const objectives = typeof data.objectives === "string" ? data.objectives.trim() : "";
  const completedWork = typeof data.completedWork === "string" ? data.completedWork.trim() : "";
  const pendingWork = typeof data.pendingWork === "string" ? data.pendingWork.trim() : "";
  const blockers = typeof data.blockers === "string" ? data.blockers.trim() : "";
  const supportNeeded = typeof data.supportNeeded === "string" ? data.supportNeeded.trim() : "";
  if (!title || title.length > 120 || !reportingPeriod || reportingPeriod.length > 60
    || !summary || summary.length > 3000 || !objectives || objectives.length > 2000
    || !completedWork || completedWork.length > 2000 || !pendingWork || pendingWork.length > 2000
    || blockers.length > 2000 || supportNeeded.length > 1500) {
    throw fail("invalid_argument", "Complete the required report fields and keep each section within its stated limit.");
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const fields = {
    departmentId: stringValue(profile.departmentId),
    departmentName: stringValue(readString(department.fields || {}, "name") || readString(department.fields || {}, "title") || "Department"),
    submittedBy: stringValue(actor.uid),
    submittedByName: stringValue(readString(profile.fields, "displayName") || "Department Director"),
    title: stringValue(title),
    reportingPeriod: stringValue(reportingPeriod),
    summary: stringValue(summary),
    objectives: stringValue(objectives),
    completedWork: stringValue(completedWork),
    pendingWork: stringValue(pendingWork),
    blockers: stringValue(blockers),
    supportNeeded: stringValue(supportNeeded),
    status: stringValue("submitted"),
    createdAt: timestampValue(now)
  };
  await firestoreRequest(":commit", token, {
    writes: [{ update: { name: docName("departmentReports", id), fields }, currentDocument: { exists: false } }]
  });
  return { ok: true, reportId: id };
}

async function listDepartmentReports(actor, env) {
  const token = await getGoogleAccessToken(env);
  const profile = await directorProfile(token, actor);
  const departmentName = docName("departments", profile.departmentId);
  const departmentDocs = await batchGet(token, null, [departmentName]);
  const department = foundDocument(departmentDocs, departmentName);
  if (!department || department.fields?.active?.booleanValue === false) throw fail("department_unavailable", "Your assigned department is unavailable.", 409);
  const result = await firestoreRequest(":runQuery", token, {
    structuredQuery: {
      from: [{ collectionId: "departmentReports" }],
      where: { fieldFilter: { field: { fieldPath: "departmentId" }, op: "EQUAL", value: stringValue(profile.departmentId) } },
      limit: 50
    }
  });
  const reports = (Array.isArray(result) ? result : []).filter(row => row.document).map(row => {
    const fields = row.document.fields || {};
    return {
      id: row.document.name.split("/").pop(),
      title: readString(fields, "title"),
      reportingPeriod: readString(fields, "reportingPeriod"),
      summary: readString(fields, "summary"),
      objectives: readString(fields, "objectives"),
      completedWork: readString(fields, "completedWork"),
      pendingWork: readString(fields, "pendingWork"),
      blockers: readString(fields, "blockers"),
      supportNeeded: readString(fields, "supportNeeded"),
      submittedByName: readString(fields, "submittedByName"),
      createdAt: fields.createdAt?.timestampValue || null
    };
  }).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  return { departmentId: profile.departmentId, reports };
}

async function setAdministratorAccess(actor, data, env) {
  const uid = typeof data.uid === "string" ? data.uid.trim() : "";
  const active = data.active;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || typeof active !== "boolean") {
    throw fail("invalid_argument", "A valid member UID and true/false access status are required.");
  }
  if (uid === actor.uid || actor.email === FOUNDER_EMAIL && uid === actor.uid) {
    throw fail("permission_denied", "Founder access cannot be changed through administrator management.", 403);
  }
  const token = await getGoogleAccessToken(env);
  const profileName = docName("userProfiles", uid);
  const adminName = docName("admins", uid);
  const founderName = docName("admins", actor.uid);
  const transaction = await beginTransaction(token);
  const docs = await batchGet(token, transaction, [founderName, profileName, adminName]);
  const founderMarker = foundDocument(docs, founderName);
  const founderFields = founderMarker && founderMarker.fields || {};
  if (actor.email !== FOUNDER_EMAIL || !readBoolean(founderFields, "active") || readString(founderFields, "email").toLowerCase() !== actor.email) {
    throw fail("permission_denied", "Founder authority could not be verified.", 403);
  }
  const profile = foundDocument(docs, profileName);
  const existing = foundDocument(docs, adminName);
  const profileFields = profile && profile.fields || {};
  const adminFields = existing && existing.fields || {};
  const existingAccess = readString(adminFields, "accessLevel");
  if (active) {
    if (!profile || readString(profileFields, "status") !== "active"
      || !["department_director", "project_manager", "employee", "hr_manager", "finance_manager", "viewer"].includes(readString(profileFields, "role"))) {
      throw fail("target_not_eligible", "Only active approved members with an operational role can become administrators.", 409);
    }
    const authUser = await lookupAuthUser(token, uid);
    const profileEmail = readString(profileFields, "email").trim().toLowerCase();
    if (!profileEmail || profileEmail !== authUser.email || authUser.email === FOUNDER_EMAIL) {
      throw fail("target_email_mismatch", "The approved member profile must match the verified Firebase account.", 409);
    }
    if (existing && existingAccess !== "administrator") {
      throw fail("protected_admin_marker", "This account already has a protected access marker.", 409);
    }
    if (existing && readBoolean(adminFields, "active")) {
      throw fail("already_administrator", "This member already has active Administrator access.", 409);
    }
    const now = new Date().toISOString();
    const writes = [{
      update: {
        name: adminName,
        fields: {
          active: { booleanValue: true },
          email: stringValue(profileEmail),
          accessLevel: stringValue("administrator"),
          createdAt: adminFields.createdAt || timestampValue(now),
          updatedAt: timestampValue(now),
          grantedBy: stringValue(actor.uid)
        }
      },
      updateMask: { fieldPaths: ["active","email","accessLevel","createdAt","updatedAt","grantedBy"] }
    }];
    writes.push({
      update: {
        name: docName("auditLogs", crypto.randomUUID()),
        fields: {
          actorUid: stringValue(actor.uid),
          targetUid: stringValue(uid),
          action: stringValue("administrator.granted"),
          before: existing ? mapValue({ active: adminFields.active || { booleanValue: false }, accessLevel: adminFields.accessLevel || stringValue("") }) : { nullValue: null },
          after: mapValue({ active: { booleanValue: true }, accessLevel: stringValue("administrator") }),
          createdAt: timestampValue(now)
        }
      },
      currentDocument: { exists: false }
    });
    await firestoreRequest(":commit", token, { transaction, writes });
    return { ok: true, uid, active: true };
  }
  if (!existing || existingAccess !== "administrator") throw fail("not_found", "This member does not have a separately appointed Administrator account.", 404);
  if (!readBoolean(adminFields, "active")) throw fail("already_revoked", "Administrator access is already inactive.", 409);
  const now = new Date().toISOString();
  await firestoreRequest(":commit", token, { transaction, writes: [
    {
      update: { name: adminName, fields: { active: { booleanValue: false }, updatedAt: timestampValue(now), revokedBy: stringValue(actor.uid) } },
      updateMask: { fieldPaths: ["active","updatedAt","revokedBy"] }
    },
    {
      update: {
        name: docName("auditLogs", crypto.randomUUID()),
        fields: {
          actorUid: stringValue(actor.uid), targetUid: stringValue(uid),
          action: stringValue("administrator.revoked"),
          before: mapValue({ active: { booleanValue: true }, accessLevel: stringValue("administrator") }),
          after: mapValue({ active: { booleanValue: false }, accessLevel: stringValue("administrator") }),
          createdAt: timestampValue(now)
        }
      },
      currentDocument: { exists: false }
    }
  ]});
  return { ok: true, uid, active: false };
}



function readNullableString(fields, key) {
  const value = fields && fields[key];
  if (!value || value.nullValue !== undefined) return "";
  return String(value.stringValue || "");
}

function leadershipSnapshot(fields) {
  return {
    title: stringValue(readString(fields, "title")),
    summary: stringValue(readString(fields, "summary")),
    memberUid: stringValue(readString(fields, "memberUid")),
    reportsToUid: readNullableString(fields, "reportsToUid") ? stringValue(readNullableString(fields, "reportsToUid")) : { nullValue: null },
    departmentId: readNullableString(fields, "departmentId") ? stringValue(readNullableString(fields, "departmentId")) : { nullValue: null },
    businessUnitId: readNullableString(fields, "businessUnitId") ? stringValue(readNullableString(fields, "businessUnitId")) : { nullValue: null },
    status: stringValue(readString(fields, "status") || "active")
  };
}

async function queryLeadershipAppointments(token, transaction) {
  const result = await firestoreRequest(":runQuery", token, {
    structuredQuery: {
      from: [{ collectionId: "records" }],
      where: { fieldFilter: { field: { fieldPath: "section" }, op: "EQUAL", value: stringValue("leadership_directory") } },
      limit: 200
    },
    transaction
  });
  return (Array.isArray(result) ? result : []).filter(item => item.document).map(item => ({
    id: item.document.name.split("/").pop(),
    fields: item.document.fields || {}
  }));
}

async function queryActiveDepartmentDirectors(token, transaction) {
  const result = await firestoreRequest(":runQuery", token, {
    structuredQuery: {
      from: [{ collectionId: "userProfiles" }],
      where: { fieldFilter: { field: { fieldPath: "role" }, op: "EQUAL", value: stringValue("department_director") } },
      limit: 200
    },
    transaction
  });
  return (Array.isArray(result) ? result : []).filter(item => item.document).map(item => ({
    uid: item.document.name.split("/").pop(),
    fields: item.document.fields || {}
  })).filter(item => readString(item.fields, "status") === "active");
}

async function createDepartmentDirectorAppointment(actor, data, env) {
  const memberUid = typeof data.memberUid === "string" ? data.memberUid.trim() : "";
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const summary = typeof data.summary === "string" ? data.summary.trim() : "";
  const departmentId = typeof data.departmentId === "string" ? data.departmentId.trim() : "";
  const reportsToUid = typeof data.reportsToUid === "string" ? data.reportsToUid.trim() : "";
  const businessUnitId = typeof data.businessUnitId === "string" ? data.businessUnitId.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(memberUid) || !/^[A-Za-z0-9_-]{1,128}$/.test(departmentId)
    || !title || title.length > 120 || !summary || summary.length > 3000
    || reportsToUid && !/^[A-Za-z0-9_-]{1,128}$/.test(reportsToUid)
    || businessUnitId && !/^[A-Za-z0-9_-]{1,128}$/.test(businessUnitId)) {
    throw fail("invalid_argument", "Select an active member and department, then enter a valid appointment title and mandate.");
  }
  if (memberUid === actor.uid || reportsToUid === memberUid) {
    throw fail("invalid_argument", "The Founder cannot be appointed through this workflow, and a member cannot report to themselves.");
  }

  const token = await getGoogleAccessToken(env);
  const transaction = await beginTransaction(token);
  const adminName = docName("admins", actor.uid);
  const memberName = docName("userProfiles", memberUid);
  const memberAdminName = docName("admins", memberUid);
  const departmentName = docName("departments", departmentId);
  const refs = [adminName, memberName, memberAdminName, departmentName];
  if (reportsToUid) refs.push(docName("userProfiles", reportsToUid));
  if (businessUnitId) refs.push(docName("subsidiaries", businessUnitId));
  const docs = await batchGet(token, transaction, refs);
  const marker = foundDocument(docs, adminName);
  const markerFields = marker && marker.fields || {};
  if (actor.email !== FOUNDER_EMAIL || !readBoolean(markerFields, "active") || readString(markerFields, "email").toLowerCase() !== actor.email) {
    throw fail("permission_denied", "Only the verified Founder can appoint a Department Director.", 403);
  }
  const member = foundDocument(docs, memberName);
  const memberFields = member && member.fields || {};
  const memberAdmin = foundDocument(docs, memberAdminName);
  if (memberAdmin && readBoolean(memberAdmin.fields || {}, "active")) throw fail("protected_admin_target", "An active Administrator cannot be converted through a Department Director appointment.", 409);
  if (!member || readString(memberFields, "status") !== "active") throw fail("member_inactive", "Select an active approved member.", 409);
  const previousRole = readString(memberFields, "role");
  const eligibleRoles = ["project_manager", "employee", "hr_manager", "finance_manager", "viewer"];
  if (!eligibleRoles.includes(previousRole)) throw fail("member_role_ineligible", "The selected member must have an ordinary active role before appointment.", 409);
  const department = foundDocument(docs, departmentName);
  if (!department || department.fields?.active?.booleanValue === false) throw fail("invalid_department", "Select a current active department.", 409);
  const manager = reportsToUid ? foundDocument(docs, docName("userProfiles", reportsToUid)) : null;
  if (reportsToUid && (!manager || readString(manager.fields || {}, "status") !== "active")) {
    throw fail("invalid_manager", "The selected reporting manager must be an active member.");
  }
  const businessUnit = businessUnitId ? foundDocument(docs, docName("subsidiaries", businessUnitId)) : null;
  if (businessUnitId && (!businessUnit || readString(businessUnit.fields || {}, "status") === "closed")) {
    throw fail("invalid_business_unit", "Select a current business unit.");
  }

  const appointmentRows = await queryLeadershipAppointments(token, transaction);
  const directorRows = await queryActiveDepartmentDirectors(token, transaction);
  const activeAppointments = appointmentRows.filter(row =>
    readString(row.fields, "appointmentType") === "formal_leadership" && readString(row.fields, "status") === "active"
  );
  if (activeAppointments.some(row => readString(row.fields, "memberUid") === memberUid)) {
    throw fail("duplicate_active_appointment", "This member already has an active formal leadership appointment.");
  }
  if (directorRows.some(row => readNullableString(row.fields, "departmentId") === departmentId)) {
    throw fail("department_director_exists", "This department already has an active Department Director. Revoke or amend the current appointment first.");
  }
  const reporting = new Map(activeAppointments.map(row => [readString(row.fields, "memberUid"), readNullableString(row.fields, "reportsToUid")]));
  reporting.set(memberUid, reportsToUid);
  let cursor = reportsToUid;
  let depth = 0;
  while (cursor && depth++ < 100) {
    if (cursor === memberUid) throw fail("reporting_cycle", "This reporting line would create a management cycle.");
    cursor = reporting.get(cursor) || "";
  }
  if (depth >= 100) throw fail("reporting_depth", "The reporting chain is too deep to validate safely.");

  const appointmentId = crypto.randomUUID();
  const now = new Date().toISOString();
  const previousDepartmentId = readNullableString(memberFields, "departmentId");
  const departmentLabel = readString(department.fields || {}, "name") || readString(department.fields || {}, "title") || "Department";
  const profileBefore = mapValue({
    role: stringValue(previousRole),
    departmentId: previousDepartmentId ? stringValue(previousDepartmentId) : { nullValue: null }
  });
  const profileAfter = mapValue({
    role: stringValue("department_director"),
    departmentId: stringValue(departmentId)
  });
  const recordFields = {
    section: stringValue("leadership_directory"),
    title: stringValue(title),
    summary: stringValue(summary),
    status: stringValue("active"),
    memberUid: stringValue(memberUid),
    reportsToUid: reportsToUid ? stringValue(reportsToUid) : { nullValue: null },
    departmentId: stringValue(departmentId),
    businessUnitId: businessUnitId ? stringValue(businessUnitId) : { nullValue: null },
    appointmentType: stringValue("formal_leadership"),
    grantsDirectorAccess: { booleanValue: true },
    previousRole: stringValue(previousRole),
    previousDepartmentId: previousDepartmentId ? stringValue(previousDepartmentId) : { nullValue: null },
    createdBy: stringValue(actor.uid),
    updatedBy: stringValue(actor.uid),
    createdAt: timestampValue(now),
    updatedAt: timestampValue(now)
  };
  const writes = [
    {
      update: {
        name: memberName,
        fields: {
          role: stringValue("department_director"),
          departmentId: stringValue(departmentId),
          reviewedBy: stringValue(actor.uid),
          updatedAt: timestampValue(now)
        }
      },
      updateMask: { fieldPaths: ["role", "departmentId", "reviewedBy", "updatedAt"] }
    },
    {
      update: { name: docName("records", appointmentId), fields: recordFields },
      currentDocument: { exists: false }
    },
    {
      update: {
        name: docName("auditLogs", crypto.randomUUID()),
        fields: {
          actorUid: stringValue(actor.uid),
          targetUid: stringValue(memberUid),
          targetType: stringValue("leadership_appointment"),
          targetId: stringValue(appointmentId),
          action: stringValue("leadership.department_director_appointed"),
          before: profileBefore,
          after: profileAfter,
          createdAt: timestampValue(now)
        }
      },
      currentDocument: { exists: false }
    }
  ];
  await firestoreRequest(":commit", token, { transaction, writes });
  return { ok: true, appointmentId, memberUid, departmentId, departmentName: departmentLabel };
}

async function manageLeadershipAppointment(actor, data, env) {
  const action = typeof data.action === "string" ? data.action : "";
  const id = typeof data.id === "string" ? data.id.trim() : "";
  if (!["amend", "revoke"].includes(action) || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    throw fail("invalid_argument", "Choose a valid appointment and governance action.");
  }
  const token = await getGoogleAccessToken(env);
  const transaction = await beginTransaction(token);
  const adminName = docName("admins", actor.uid);
  const recordName = docName("records", id);
  const refs = [adminName, recordName];
  const docs = await batchGet(token, transaction, refs);
  const marker = foundDocument(docs, adminName);
  const markerFields = marker && marker.fields || {};
  if (actor.email !== FOUNDER_EMAIL || !readBoolean(markerFields, "active") || readString(markerFields, "email").toLowerCase() !== actor.email) {
    throw fail("permission_denied", "Only the verified Founder can amend or revoke leadership appointments.", 403);
  }
  const record = foundDocument(docs, recordName);
  const fields = record && record.fields || {};
  if (!record || readString(fields, "section") !== "leadership_directory"
    || readString(fields, "appointmentType") !== "formal_leadership") {
    throw fail("not_found", "The formal leadership appointment could not be found.", 404);
  }
  if (readString(fields, "status") !== "active") {
    throw fail("already_inactive", "Only an active appointment can be changed.", 409);
  }

  const memberUid = readString(fields, "memberUid");
  const memberName = docName("userProfiles", memberUid);
  const memberBatch = await batchGet(token, transaction, [memberName]);
  const member = foundDocument(memberBatch, memberName);
  if (!member || readString(member.fields || {}, "status") !== "active") {
    throw fail("member_inactive", "The appointed member is no longer active. Review membership before changing this appointment.", 409);
  }

  const before = leadershipSnapshot(fields);
  const now = new Date().toISOString();
  let after;
  let updateFields;
  let updateMask;
  let profileUpdate = null;
  let profileAuditBefore = null;
  let profileAuditAfter = null;
  const grantsDirectorAccess = readBoolean(fields, "grantsDirectorAccess");
  const memberFields = member.fields || {};

  if (action === "revoke") {
    const reason = typeof data.reason === "string" ? data.reason.trim() : "";
    if (reason.length < 10 || reason.length > 1000) {
      throw fail("invalid_argument", "Enter a revocation reason between 10 and 1,000 characters.");
    }
    after = { ...before, status: stringValue("revoked") };
    updateFields = {
      status: stringValue("revoked"),
      revokedAt: timestampValue(now),
      revokedBy: stringValue(actor.uid),
      revocationReason: stringValue(reason),
      updatedBy: stringValue(actor.uid),
      updatedAt: timestampValue(now)
    };
    updateMask = ["status", "revokedAt", "revokedBy", "revocationReason", "updatedBy", "updatedAt"];
    if (grantsDirectorAccess) {
      const currentDepartmentId = readNullableString(memberFields, "departmentId");
      const appointmentDepartmentId = readNullableString(fields, "departmentId");
      const previousRole = readString(fields, "previousRole");
      const previousDepartmentId = readNullableString(fields, "previousDepartmentId");
      if (readString(memberFields, "role") !== "department_director" || currentDepartmentId !== appointmentDepartmentId) {
        throw fail("director_profile_changed", "The member's Director role or department has changed since appointment. Resolve the profile mismatch before revoking this appointment.", 409);
      }
      if (!["project_manager", "employee", "hr_manager", "finance_manager", "viewer"].includes(previousRole)) {
        throw fail("previous_role_unavailable", "The original membership role is missing or invalid. The appointment was not revoked.", 409);
      }
      profileUpdate = {
        update: {
          name: memberName,
          fields: {
            role: stringValue(previousRole),
            departmentId: previousDepartmentId ? stringValue(previousDepartmentId) : { nullValue: null },
            reviewedBy: stringValue(actor.uid),
            updatedAt: timestampValue(now)
          }
        },
        updateMask: { fieldPaths: ["role", "departmentId", "reviewedBy", "updatedAt"] }
      };
      profileAuditBefore = {
        role: stringValue("department_director"),
        departmentId: currentDepartmentId ? stringValue(currentDepartmentId) : { nullValue: null }
      };
      profileAuditAfter = {
        role: stringValue(previousRole),
        departmentId: previousDepartmentId ? stringValue(previousDepartmentId) : { nullValue: null }
      };
    }
  } else {
    const title = typeof data.title === "string" ? data.title.trim() : "";
    const summary = typeof data.summary === "string" ? data.summary.trim() : "";
    const reportsToUid = typeof data.reportsToUid === "string" ? data.reportsToUid.trim() : "";
    const departmentId = typeof data.departmentId === "string" ? data.departmentId.trim() : "";
    const businessUnitId = typeof data.businessUnitId === "string" ? data.businessUnitId.trim() : "";
    if (!title || title.length > 120 || !summary || summary.length > 3000) {
      throw fail("invalid_argument", "Enter an appointment title (1–120 characters) and mandate (1–3,000 characters).");
    }
    if (reportsToUid === memberUid) throw fail("invalid_reporting_line", "A member cannot report to themselves.");
    const relatedNames = [];
    if (reportsToUid) relatedNames.push(docName("userProfiles", reportsToUid));
    if (departmentId) relatedNames.push(docName("departments", departmentId));
    if (businessUnitId) relatedNames.push(docName("subsidiaries", businessUnitId));
    const related = await batchGet(token, transaction, relatedNames);
    const manager = reportsToUid ? foundDocument(related, docName("userProfiles", reportsToUid)) : null;
    const department = departmentId ? foundDocument(related, docName("departments", departmentId)) : null;
    const businessUnit = businessUnitId ? foundDocument(related, docName("subsidiaries", businessUnitId)) : null;
    if (reportsToUid && (!manager || readString(manager.fields || {}, "status") !== "active")) {
      throw fail("invalid_manager", "The selected reporting manager must be an active member.");
    }
    if (departmentId && (!department || department.fields.active?.booleanValue === false)) {
      throw fail("invalid_department", "Select a current department.");
    }
    if (grantsDirectorAccess) {
      const currentDepartmentId = readNullableString(memberFields, "departmentId");
      if (readString(memberFields, "role") !== "department_director" || currentDepartmentId !== readNullableString(fields, "departmentId")) {
        throw fail("director_profile_changed", "The member's Director role or department has changed since appointment. Resolve the profile mismatch before amending this appointment.", 409);
      }
      if (!departmentId) throw fail("invalid_department", "A Director appointment must remain assigned to a department.");
      if (departmentId !== currentDepartmentId) {
        const directorRows = await queryActiveDepartmentDirectors(token, transaction);
        if (directorRows.some(row => row.uid !== memberUid && readNullableString(row.fields, "departmentId") === departmentId)) {
          throw fail("department_director_exists", "The selected department already has an active Department Director.");
        }
        profileUpdate = {
          update: {
            name: memberName,
            fields: {
              departmentId: stringValue(departmentId),
              reviewedBy: stringValue(actor.uid),
              updatedAt: timestampValue(now)
            }
          },
          updateMask: { fieldPaths: ["departmentId", "reviewedBy", "updatedAt"] }
        };
        profileAuditBefore = {
          role: stringValue("department_director"),
          departmentId: currentDepartmentId ? stringValue(currentDepartmentId) : { nullValue: null }
        };
        profileAuditAfter = {
          role: stringValue("department_director"),
          departmentId: stringValue(departmentId)
        };
      }
    }
    if (businessUnitId && (!businessUnit || readString(businessUnit.fields || {}, "status") === "closed")) {
      throw fail("invalid_business_unit", "Select a current business unit.");
    }

    const appointmentRows = await queryLeadershipAppointments(token, transaction);
    const activeRows = appointmentRows.filter(row =>
      row.id !== id &&
      readString(row.fields, "appointmentType") === "formal_leadership" &&
      readString(row.fields, "status") === "active"
    );
    if (activeRows.some(row => readString(row.fields, "memberUid") === memberUid)) {
      throw fail("duplicate_active_appointment", "This member already has another active formal leadership appointment.");
    }
    const reporting = new Map(activeRows.map(row => [readString(row.fields, "memberUid"), readNullableString(row.fields, "reportsToUid")]));
    reporting.set(memberUid, reportsToUid);
    let cursor = reportsToUid;
    let depth = 0;
    while (cursor && depth++ < 100) {
      if (cursor === memberUid) throw fail("reporting_cycle", "This reporting line would create a management cycle.");
      cursor = reporting.get(cursor) || "";
    }
    if (depth >= 100) throw fail("reporting_depth", "The reporting chain is too deep to validate safely.");

    after = {
      title: stringValue(title),
      summary: stringValue(summary),
      memberUid: stringValue(memberUid),
      reportsToUid: reportsToUid ? stringValue(reportsToUid) : { nullValue: null },
      departmentId: departmentId ? stringValue(departmentId) : { nullValue: null },
      businessUnitId: businessUnitId ? stringValue(businessUnitId) : { nullValue: null },
      status: stringValue("active")
    };
    updateFields = {
      title: stringValue(title),
      summary: stringValue(summary),
      reportsToUid: reportsToUid ? stringValue(reportsToUid) : { nullValue: null },
      departmentId: departmentId ? stringValue(departmentId) : { nullValue: null },
      businessUnitId: businessUnitId ? stringValue(businessUnitId) : { nullValue: null },
      updatedBy: stringValue(actor.uid),
      updatedAt: timestampValue(now)
    };
    updateMask = ["title", "summary", "reportsToUid", "departmentId", "businessUnitId", "updatedBy", "updatedAt"];
  }

  const auditAction = action === "amend" ? "leadership.appointment_amended" : "leadership.appointment_revoked";
  const auditName = docName("auditLogs", crypto.randomUUID());
  const writes = [
    {
      update: { name: recordName, fields: updateFields },
      updateMask: { fieldPaths: updateMask }
    },
    ...(profileUpdate ? [profileUpdate] : []),
    {
      update: {
        name: auditName,
        fields: {
          actorUid: stringValue(actor.uid),
          targetUid: stringValue(memberUid),
          targetType: stringValue("leadership_appointment"),
          targetId: stringValue(id),
          action: stringValue(auditAction),
          before: mapValue(before),
          after: mapValue(after),
          ...(profileAuditBefore && profileAuditAfter ? { profileBefore: mapValue(profileAuditBefore), profileAfter: mapValue(profileAuditAfter) } : {}),
          ...(action === "revoke" ? { reason: stringValue(String(data.reason).trim()) } : {}),
          createdAt: timestampValue(now)
        }
      },
      currentDocument: { exists: false }
    }
  ];
  await firestoreRequest(":commit", token, { transaction, writes });
  return { ok: true, action, id, memberUid };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "MIG Cloudflare Admin Backend",
        firebaseProject: PROJECT_ID,
        mode: "cloudflare-firestore-rest",
        configured: Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON && env.FIREBASE_WEB_API_KEY)
      }, 200, origin);
    }
    if (!ALLOWED_ORIGINS.has(origin)) return json({ error: "origin_not_allowed" }, 403, origin);
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
    if (!["/api/admin/deleteOrganisationRecord", "/api/admin/deleteMemberAccount", "/api/admin/listMemberAccountsForDeletion", "/api/admin/deleteChatMessage", "/api/admin/listAdministrators", "/api/admin/setAdministratorAccess", "/api/admin/manageLeadershipAppointment", "/api/admin/listDepartmentAssignments", "/api/admin/updateMemberDepartment", "/api/admin/submitDepartmentReport", "/api/admin/listDepartmentReports", "/api/admin/createDepartmentDirectorAppointment", "/api/admin/listChatMembers"].includes(url.pathname)) {
      return json({ error: "route_not_found" }, 404, origin);
    }
    const contentType = request.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().includes("application/json")) return json({ error: "invalid_content_type" }, 415, origin);
    const raw = await request.text();
    if (raw.length > 16 * 1024) return json({ error: "payload_too_large" }, 413, origin);
    let payload;
    try { payload = JSON.parse(raw); }
    catch { return json({ error: "invalid_json" }, 400, origin); }
    if (!payload || typeof payload !== "object" || !payload.data || typeof payload.data !== "object") {
      return json({ error: "invalid_callable_payload" }, 400, origin);
    }
    try {
      const actor = await verifyFirebaseUser(request, env);
      const result = url.pathname === "/api/admin/deleteMemberAccount"
        ? await deleteMemberAccount(actor, payload.data, env)
        : url.pathname === "/api/admin/listMemberAccountsForDeletion"
          ? await listMemberAccountsForDeletion(actor, env)
        : url.pathname === "/api/admin/deleteChatMessage"
          ? await deleteChatMessage(actor, payload.data, env)
        : url.pathname === "/api/admin/listChatMembers"
        ? await listChatMembers(actor, env)
        : url.pathname === "/api/admin/deleteOrganisationRecord"
          ? await deleteOrganisationRecord(actor, payload.data, env)
          : url.pathname === "/api/admin/listAdministrators"
          ? await listAdministrators(actor, env)
          : url.pathname === "/api/admin/setAdministratorAccess"
            ? await setAdministratorAccess(actor, payload.data, env)
            : url.pathname === "/api/admin/manageLeadershipAppointment"
              ? await manageLeadershipAppointment(actor, payload.data, env)
              : url.pathname === "/api/admin/listDepartmentAssignments"
                ? await listDepartmentAssignments(actor, env)
                : url.pathname === "/api/admin/updateMemberDepartment"
                  ? await updateMemberDepartment(actor, payload.data, env)
                  : url.pathname === "/api/admin/submitDepartmentReport"
                    ? await submitDepartmentReport(actor, payload.data, env)
                    : url.pathname === "/api/admin/listDepartmentReports"
                      ? await listDepartmentReports(actor, env)
                      : await createDepartmentDirectorAppointment(actor, payload.data, env);
      return json({ result }, 200, origin);
    } catch (error) {
      return json({
        error: error.code || "backend_error",
        message: error.message || "The MIG backend could not complete the request."
      }, error.status || 500, origin);
    }
  }
};
