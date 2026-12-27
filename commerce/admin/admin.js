import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "../../firebase-config.js";
import { MIG_CLOUD_API_BASE_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const base = MIG_CLOUD_API_BASE_URL.replace(/\/$/, "");
let user = null;
async function api(path, options = {}) {
  if (!base) throw new Error("MIG Cloud API URL has not been configured.");
  if (!user) throw new Error("Sign in to continue.");
  const headers = new Headers({ Authorization: "Bearer " + await user.getIdToken() });
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(base + path, { method: options.method || "GET", headers, body: options.body ? JSON.stringify(options.body) : undefined });
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "Request failed.");
  return data;
}
function status(text) { $("adminStatus").textContent = text; }
function denyAccess() {
  $("adminWorkspace").hidden = true;
  $("adminAccessGate").innerHTML = '<span class="eyebrow">ACCESS RESTRICTED</span><h1>Workspace unavailable</h1><p class="section-description">This page is not available for this account. Return to the marketplace to continue.</p><a class="button button-primary" href="../">Return to marketplace</a>';
}
function visibleAppointments(show) { $("appointmentsSection").hidden = !show; }
function emptyState(container, text) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = text;
  container.append(p);
}
function actionButton(label, className, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (className) button.className = className;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { await handler(); }
    catch (error) { status(error.message); button.disabled = false; }
  });
  return button;
}
function renderSellerApplications(applications) {
  const list = $("sellerApplications");
  list.replaceChildren();
  if (!applications.length) return emptyState(list, "There are no pending seller applications.");
  applications.forEach((application) => {
    const card = document.createElement("article");
    card.className = "moderation-card";
    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = application.businessName;
    const owner = document.createElement("p");
    owner.textContent = "Applicant: " + (application.account.displayName || "MIG Commerce account") + " · " + application.account.email;
    const description = document.createElement("p");
    description.textContent = application.businessDescription || "No business description supplied.";
    const contact = document.createElement("p");
    contact.textContent = [application.contactPhone, application.businessAddress].filter(Boolean).join(" · ") || "No additional contact details.";
    details.append(title, owner, description, contact);
    const actions = document.createElement("div");
    actions.className = "moderation-actions";
    actions.append(
      actionButton("Approve seller", "approve", async () => { await api("/api/v1/commerce/admin/seller-applications/" + application.id, { method: "PATCH", body: { decision: "APPROVE" } }); await load(); }),
      actionButton("Reject", "", async () => { await api("/api/v1/commerce/admin/seller-applications/" + application.id, { method: "PATCH", body: { decision: "REJECT" } }); await load(); })
    );
    card.append(details, actions);
    list.append(card);
  });
}
function renderStores(stores) {
  const list = $("storeApplications");
  list.replaceChildren();
  if (!stores.length) return emptyState(list, "There are no pending store reviews.");
  stores.forEach((store) => {
    const card = document.createElement("article");
    card.className = "moderation-card";
    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = store.name;
    const owner = document.createElement("p");
    owner.textContent = "Store owner: " + (store.owner.displayName || "MIG Commerce account") + " · " + store.owner.email;
    const business = document.createElement("p");
    business.textContent = "Seller: " + (store.sellerProfile?.businessName || "Legacy seller record");
    const description = document.createElement("p");
    description.textContent = store.description || "No store description supplied.";
    details.append(title, owner, business, description);
    const actions = document.createElement("div");
    actions.className = "moderation-actions";
    actions.append(
      actionButton("Approve store", "approve", async () => { await api("/api/v1/commerce/admin/stores/" + store.id, { method: "PATCH", body: { status: "ACTIVE" } }); await load(); }),
      actionButton("Reject", "", async () => { await api("/api/v1/commerce/admin/stores/" + store.id, { method: "PATCH", body: { status: "REJECTED" } }); await load(); })
    );
    card.append(details, actions);
    list.append(card);
  });
}
function renderAppointments(appointments) {
  const list = $("adminAppointments");
  list.replaceChildren();
  if (!appointments.length) return emptyState(list, "No active Commerce administrator appointments.");
  appointments.forEach((appointment) => {
    const card = document.createElement("article");
    card.className = "moderation-card";
    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = appointment.user.displayName || appointment.user.email;
    const meta = document.createElement("p");
    meta.textContent = appointment.user.email + " · " + appointment.role + " · Appointed " + new Date(appointment.appointedAt).toLocaleDateString();
    const reason = document.createElement("p");
    reason.textContent = appointment.reason;
    details.append(title, meta, reason);
    const actions = document.createElement("div");
    actions.className = "moderation-actions";
    actions.append(actionButton("Revoke appointment", "", async () => {
      await api("/api/v1/commerce/admin/appointments/" + appointment.id, { method: "DELETE" });
      await load();
    }));
    card.append(details, actions);
    list.append(card);
  });
}
async function load() {
  try {
    const [sellerResult, storeResult] = await Promise.all([
      api("/api/v1/commerce/admin/seller-applications?status=PENDING"),
      api("/api/v1/commerce/admin/stores")
    ]);
    renderSellerApplications(sellerResult.applications);
    renderStores(storeResult.stores);
    if (sellerResult.administratorRole === "ADMIN") {
      visibleAppointments(true);
      const appointmentResult = await api("/api/v1/commerce/admin/appointments");
      renderAppointments(appointmentResult.appointments);
    } else {
      visibleAppointments(false);
    }
    status(sellerResult.applications.length + " seller application(s) and " + storeResult.stores.length + " store(s) awaiting review.");
    $("adminWorkspace").hidden = false;
    $("adminSignOut").hidden = false;
  } catch (error) {
    denyAccess();
    console.info("MIG Commerce private workspace access check did not pass.");
  }
}
$("appointmentForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await api("/api/v1/commerce/admin/appointments", {
      method: "POST",
      body: { email: $("appointmentEmail").value.trim(), role: $("appointmentRole").value, reason: $("appointmentReason").value.trim() }
    });
    $("appointmentForm").reset();
    status("Commerce administrator appointment created.");
    await load();
  } catch (error) { status(error.message); }
});
if (!firebaseReady) {
  denyAccess();
} else {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  onAuthStateChanged(auth, async (current) => {
    user = current;
    if (!user) { window.location.replace("../"); return; }
    await load();
    if (!$("adminWorkspace").hidden) $("adminAccessGate").hidden = true;
  });
}

$("adminSignOut").addEventListener("click", async () => {
  const button = $("adminSignOut");
  button.disabled = true;
  try { await signOut(getAuth(getApps()[0])); }
  finally { window.location.replace("../"); }
});
