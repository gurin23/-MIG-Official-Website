const FIREBASE_FUNCTIONS_BASE =
  "https://europe-west1-modern-innovation-group.cloudfunctions.net";

const ALLOWED_ORIGINS = new Set([
  "https://modern-innovation-group.web.app",
  "https://modern-innovation-group.firebaseapp.com"
]);

// These names map only to existing Firebase callable functions. Firebase
// remains responsible for validating the ID token and enforcing each
// function's Founder/Administrator authorization checks.
const ADMIN_FUNCTIONS = new Set([
  "listMembers",
  "listDepartments",
  "approveMember",
  "rejectMember",
  "updateMemberRole",
  "updateMemberStatus",
  "updateMemberDepartment",
  "listAdministrators",
  "setAdministratorAccess",
  "deleteOrganisationRecord",
  "listAuditLogs"
]);

function corsHeaders(origin) {
  const headers = new Headers({
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Firebase-AppCheck",
    "Access-Control-Max-Age": "86400"
  });
  if (ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }
  return headers;
}

function json(body, status, origin, extraHeaders = {}) {
  const headers = corsHeaders(origin);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  return new Response(JSON.stringify(body), { status, headers });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (request.method === "OPTIONS") {
      if (!ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        ok: true,
        service: "MIG Firebase Admin Gateway",
        firebaseProject: "modern-innovation-group",
        mode: "firebase-callable-proxy"
      }, 200, origin);
    }

    if (!ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "origin_not_allowed" }, 403, origin);
    }

    if (request.method !== "POST") {
      return json({ error: "method_not_allowed" }, 405, origin, { Allow: "GET, POST, OPTIONS" });
    }

    const match = url.pathname.match(/^\/api\/admin\/([A-Za-z0-9]+)$/);
    if (!match || !ADMIN_FUNCTIONS.has(match[1])) {
      return json({ error: "route_not_found" }, 404, origin);
    }

    const authorization = request.headers.get("Authorization") || "";
    if (!/^Bearer\s+\S+$/i.test(authorization)) {
      return json({ error: "unauthenticated", message: "A Firebase ID token is required." }, 401, origin);
    }

    const contentType = request.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return json({ error: "invalid_content_type" }, 415, origin);
    }

    const body = await request.text();
    if (body.length > 64 * 1024) {
      return json({ error: "payload_too_large" }, 413, origin);
    }

    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return json({ error: "invalid_json" }, 400, origin);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || !("data" in payload)) {
      return json({ error: "invalid_callable_payload", message: "Send the Firebase callable request shape: { data: ... }." }, 400, origin);
    }

    const headers = new Headers({
      "Authorization": authorization,
      "Content-Type": "application/json",
      // The upstream callable is configured to accept the production Firebase
      // hosting origins. This is a server-to-server request; the browser never
      // contacts the Cloud Functions endpoint directly.
      "Origin": "https://modern-innovation-group.web.app"
    });
    const appCheck = request.headers.get("X-Firebase-AppCheck");
    if (appCheck) headers.set("X-Firebase-AppCheck", appCheck);

    let upstream;
    try {
      upstream = await fetch(`${FIREBASE_FUNCTIONS_BASE}/${match[1]}`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        redirect: "manual"
      });
    } catch {
      return json({
        error: "firebase_functions_unreachable",
        message: "The Firebase callable service could not be reached. Confirm the callable function is deployed."
      }, 502, origin);
    }

    const responseText = await upstream.text();
    const responseHeaders = corsHeaders(origin);
    responseHeaders.set("Content-Type", upstream.headers.get("Content-Type") || "application/json; charset=utf-8");
    responseHeaders.set("Cache-Control", "no-store");
    if (upstream.status === 404 || upstream.status === 502 || upstream.status === 503) {
      return new Response(JSON.stringify({
        error: "firebase_function_unavailable",
        function: match[1],
        message: "This Firebase callable is not currently available. The Cloudflare gateway is running, but the corresponding Firebase Function must be deployed."
      }), { status: 503, headers: responseHeaders });
    }
    return new Response(responseText, { status: upstream.status, headers: responseHeaders });
  }
};
