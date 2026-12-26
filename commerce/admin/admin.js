import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "../../firebase-config.js";
import { MIG_CLOUD_API_BASE_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const base = MIG_CLOUD_API_BASE_URL.replace(/\/$/, "");
let user = null;

async function api(path, options = {}) {
  if (!base) throw new Error("MIG Cloud API URL has not been configured.");
  if (!user) throw new Error("Sign in with your MIG administrator account.");
  const headers = new Headers({ Authorization: "Bearer " + await user.getIdToken() });
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(base + path, { method: options.method || "GET", headers, body: options.body ? JSON.stringify(options.body) : undefined });
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "Request failed.");
  return data;
}
function status(text) { $("adminStatus").textContent = text; }
function render(stores) {
  const list = $("storeApplications");
  list.replaceChildren();
  if (!stores.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "There are no pending store applications.";
    list.append(empty);
    return;
  }
  stores.forEach((store) => {
    const card = document.createElement("article");
    card.className = "moderation-card";
    const details = document.createElement("div");
    const name = document.createElement("h2");
    name.textContent = store.name;
    const owner = document.createElement("p");
    owner.textContent = "Applicant: " + (store.owner.displayName || "MIG Commerce account") + " · " + store.owner.email;
    const description = document.createElement("p");
    description.textContent = store.description || "No store description supplied.";
    const created = document.createElement("p");
    created.textContent = "Submitted: " + new Date(store.createdAt).toLocaleString();
    details.append(name, owner, description, created);
    const actions = document.createElement("div");
    actions.className = "moderation-actions";
    for (const [label, nextStatus, cls] of [["Approve","ACTIVE","approve"],["Reject","REJECTED",""],["Suspend","SUSPENDED",""]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = cls;
      button.textContent = label;
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await api("/api/v1/commerce/admin/stores/" + store.id, { method: "PATCH", body: { status: nextStatus } });
          await load();
        } catch (error) { status(error.message); button.disabled = false; }
      });
      actions.append(button);
    }
    card.append(details, actions);
    list.append(card);
  });
}
async function load() {
  try {
    const result = await api("/api/v1/commerce/admin/stores");
    render(result.stores);
    status(result.stores.length + " pending store application(s).");
  } catch (error) {
    status(error.message);
  }
}
if (!firebaseReady) {
  status("Firebase is not configured.");
} else {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  onAuthStateChanged(auth, async (current) => {
    user = current;
    if (!user) {
      status("Sign in through the MIG membership portal first.");
      return;
    }
    await load();
  });
}
