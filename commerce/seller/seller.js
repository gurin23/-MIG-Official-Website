import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "../../firebase-config.js";
import { MIG_CLOUD_API_BASE_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const base = MIG_CLOUD_API_BASE_URL.replace(/\/$/, "");
let user = null;
let activeStore = null;
let editingId = null;

async function api(path, options = {}) {
  if (!base) throw new Error("MIG Cloud API URL has not been configured yet.");
  if (!user) throw new Error("Sign in to continue.");
  const headers = new Headers({ Authorization: "Bearer " + await user.getIdToken() });
  if (options.body) headers.set("Content-Type", "application/json");
  const response = await fetch(base + path, { method: options.method || "GET", headers, body: options.body ? JSON.stringify(options.body) : undefined });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "Request failed.");
  return data;
}
function message(id, text) { $(id).textContent = text || ""; }
function visible(id, show) { $(id).hidden = !show; }
function resetProductForm() {
  editingId = null;
  $("productForm").reset();
  $("formHeading").textContent = "Add a product";
  $("saveProduct").textContent = "Publish product";
  $("cancelEdit").hidden = true;
}
function renderProducts(products, canManage) {
  const list = $("sellerProducts");
  list.replaceChildren();
  if (!products.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No products have been added to this store yet.";
    list.append(empty);
    return;
  }
  products.forEach((product) => {
    const row = document.createElement("article");
    row.className = "seller-product";
    const details = document.createElement("div");
    const name = document.createElement("h3");
    name.textContent = product.name;
    const meta = document.createElement("p");
    meta.textContent = product.category + " · " + new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(Number(product.price)) + " · Stock: " + product.stock + " · " + product.status;
    details.append(name, meta);
    const actions = document.createElement("div");
    actions.className = "seller-actions";
    if (!canManage) { row.append(details); list.append(row); return; }
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => {
      editingId = product.id;
      $("productName").value = product.name;
      $("productCategory").value = product.category;
      $("productPrice").value = String(product.price);
      $("productStock").value = String(product.stock);
      $("productDescription").value = product.description || "";
      $("productImage").value = product.imageUrl || "";
      $("formHeading").textContent = "Edit product";
      $("saveProduct").textContent = "Save changes";
      $("cancelEdit").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    const archive = document.createElement("button");
    archive.type = "button";
    archive.textContent = "Archive";
    archive.addEventListener("click", async () => {
      if (!window.confirm("Archive this product? It will no longer appear in the public marketplace.")) return;
      try {
        await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/products/" + product.id, { method: "DELETE" });
        await loadProducts();
      } catch (error) { message("productStatus", error.message); }
    });
    actions.append(edit, archive);
    row.append(details, actions);
    list.append(row);
  });
}
async function loadProducts() {
  if (!activeStore || activeStore.status !== "ACTIVE") {
    visible("productPanel", false);
    visible("listPanel", false);
    visible("teamPanel", false);
    visible("ordersPanel", false);
    return;
  }
  try {
    const result = await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/products");
    const canManageProducts = ["OWNER", "MANAGER", "PRODUCT_MANAGER"].includes(activeStore.role);
    visible("productPanel", canManageProducts);
    visible("listPanel", true);
    renderProducts(result.products, canManageProducts);
    message("storeStatus", "Selected store: " + activeStore.name + " · " + activeStore.status + " · Role: " + activeStore.role);
    await loadTeam();
    await loadOrders();
  } catch (error) { message("productStatus", error.message); }
}
async function loadStores(preferredId) {
  const result = await api("/api/v1/commerce/seller/stores");
  const select = $("storeSelect");
  select.replaceChildren();
  result.stores.forEach((store) => {
    const option = document.createElement("option");
    option.value = store.id;
    option.textContent = store.name + " · " + store.status + " · " + store.role;
    select.append(option);
  });
  const chosen = result.stores.find((store) => store.id === preferredId) || result.stores[0] || null;
  activeStore = chosen;
  if (chosen) select.value = chosen.id;
  visible("storesPanel", true);
  if (!chosen) {
    message("storeStatus", "Your seller profile is approved. Create your first store to continue.");
    visible("productPanel", false);
    visible("listPanel", false);
    visible("teamPanel", false);
    visible("ordersPanel", false);
    return;
  }
  message("storeStatus", "Selected store: " + chosen.name + " · " + chosen.status + " · Role: " + chosen.role + (chosen.status === "PENDING" ? " · Awaiting store review." : ""));
  await loadProducts();
}
async function loadTeam() {
  const isOwner = activeStore?.role === "OWNER";
  visible("teamPanel", isOwner);
  if (!isOwner) return;
  try {
    const result = await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/team");
    const list = $("teamMembers");
    list.replaceChildren();
    result.members.forEach((member) => {
      const row = document.createElement("article");
      row.className = "seller-product";
      const details = document.createElement("div");
      const name = document.createElement("h3");
      name.textContent = member.account.displayName || member.account.email;
      const meta = document.createElement("p");
      meta.textContent = member.account.email + " · " + member.role + (member.revokedAt ? " · Revoked" : "");
      details.append(name, meta);
      row.append(details);
      if (member.role !== "OWNER" && !member.revokedAt) {
        const roleSelect = document.createElement("select");
        for (const role of ["MANAGER", "PRODUCT_MANAGER", "ORDER_MANAGER", "VIEWER"]) {
          const option = document.createElement("option");
          option.value = role;
          option.textContent = role.replaceAll("_", " ");
          roleSelect.append(option);
        }
        roleSelect.value = member.role;
        const saveRole = document.createElement("button");
        saveRole.type = "button";
        saveRole.textContent = "Save role";
        saveRole.addEventListener("click", async () => {
          try {
            await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/team/" + member.id, { method: "PATCH", body: { role: roleSelect.value } });
            message("teamStatus", "Team role updated.");
            await loadTeam();
          } catch (error) { message("teamStatus", error.message); }
        });
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        remove.addEventListener("click", async () => {
          try {
            await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/team/" + member.id, { method: "DELETE" });
            await loadTeam();
          } catch (error) { message("teamStatus", error.message); }
        });
        row.append(roleSelect, saveRole, remove);
      }
      list.append(row);
    });
    if (!result.members.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No team members have been added.";
      list.append(empty);
    }
  } catch (error) { message("teamStatus", error.message); }
}
async function loadOrders() {
  const canManageOrders = ["OWNER", "MANAGER", "ORDER_MANAGER"].includes(activeStore?.role);
  visible("ordersPanel", canManageOrders);
  if (!canManageOrders) return;
  try {
    const result = await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/orders");
    const list = $("orderRequests");
    list.replaceChildren();
    if (!result.requests.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No customer order requests yet.";
      list.append(empty);
      return;
    }
    result.requests.forEach((request) => {
      const card = document.createElement("article");
      card.className = "seller-product";
      const details = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = request.reference + " · " + request.status;
      const customer = document.createElement("p");
      customer.textContent = "Customer: " + (request.customer.displayName || request.customer.email) + " · " + request.customer.email;
      const items = document.createElement("p");
      items.textContent = request.items.map((item) => item.productName + " × " + item.quantity).join(" · ");
      const total = document.createElement("p");
      total.textContent = "Request total: " + new Intl.NumberFormat("en-NG", { style: "currency", currency: request.currency }).format(Number(request.subtotal));
      details.append(title, customer, items, total);
      card.append(details);
      if (request.status === "PENDING") {
        const actions = document.createElement("div");
        actions.className = "seller-actions";
        for (const decision of ["ACCEPT", "REJECT"]) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = decision === "ACCEPT" ? "Accept request" : "Reject";
          button.addEventListener("click", async () => {
            try {
              await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/orders/" + request.id, { method: "PATCH", body: { decision } });
              await loadOrders();
            } catch (error) { message("storeStatus", error.message); }
          });
          actions.append(button);
        }
        card.append(actions);
      }
      list.append(card);
    });
  } catch (error) { message("storeStatus", error.message); }
}
async function loadSellerState() {
  const result = await api("/api/v1/commerce/seller/application");
  if (!result.profile) {
    visible("applicationPanel", true);
    visible("storesPanel", false);
    visible("productPanel", false);
    visible("listPanel", false);
    if (result.application?.status === "PENDING") {
      $("applicationForm").hidden = true;
      message("applicationStatus", "Your seller application is awaiting review.");
    } else {
      $("applicationForm").hidden = false;
      if (result.application?.status === "REJECTED") message("applicationStatus", "Your previous application was not approved. You may submit an updated application.");
    }
    return;
  }
  visible("applicationPanel", false);
  await loadStores();
}
$("applicationForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = {
    businessName: $("businessName").value.trim(),
    businessDescription: $("businessDescription").value.trim(),
    contactPhone: $("contactPhone").value.trim(),
    businessAddress: $("businessAddress").value.trim()
  };
  try {
    await api("/api/v1/commerce/seller/applications", { method: "POST", body });
    $("applicationForm").hidden = true;
    message("applicationStatus", "Your seller application has been submitted for review.");
  } catch (error) { message("applicationStatus", error.message); }
});
$("createStoreForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const result = await api("/api/v1/commerce/seller/stores", { method: "POST", body: { name: $("newStoreName").value.trim(), description: $("newStoreDescription").value.trim() } });
    $("createStoreForm").reset();
    await loadStores(result.store.id);
    message("storeStatus", "Store created. It will become publicly available after review.");
  } catch (error) { message("storeStatus", error.message); }
});
$("storeSelect").addEventListener("change", async () => {
  const result = await api("/api/v1/commerce/seller/stores");
  activeStore = result.stores.find((store) => store.id === $("storeSelect").value) || null;
  if (!activeStore) return;
  message("storeStatus", "Selected store: " + activeStore.name + " · " + activeStore.status + " · Role: " + activeStore.role + (activeStore.status === "PENDING" ? " · Awaiting store review." : ""));
  await loadProducts();
});
$("teamForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await api("/api/v1/commerce/seller/stores/" + activeStore.id + "/team", {
      method: "POST", body: { email: $("teamEmail").value.trim(), role: $("teamRole").value }
    });
    $("teamForm").reset();
    message("teamStatus", "Team membership saved.");
    await loadTeam();
  } catch (error) { message("teamStatus", error.message); }
});
$("productForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeStore) return;
  const body = {
    name: $("productName").value.trim(), category: $("productCategory").value.trim(),
    price: Number($("productPrice").value), stock: Number($("productStock").value),
    description: $("productDescription").value.trim(), imageUrl: $("productImage").value.trim()
  };
  try {
    const path = "/api/v1/commerce/seller/stores/" + activeStore.id + "/products";
    if (editingId) await api(path + "/" + editingId, { method: "PATCH", body });
    else await api(path, { method: "POST", body });
    resetProductForm();
    message("productStatus", "Product saved to MIG Cloud.");
    await loadProducts();
  } catch (error) { message("productStatus", error.message); }
});
$("cancelEdit").addEventListener("click", resetProductForm);

if (!firebaseReady) {
  message("accessStatus", "Firebase is not configured. Return to the marketplace after configuration.");
} else {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  onAuthStateChanged(auth, async (current) => {
    user = current;
    if (!user) {
      visible("accessPanel", true);
      message("accessStatus", "Sign in to your MIG Commerce account first.");
      return;
    }
    visible("accessPanel", false);
    $("sellerSignOut").hidden = false;
    try { await loadSellerState(); }
    catch (error) { visible("accessPanel", true); message("accessStatus", error.message); }
  });
}

$("sellerSignOut").addEventListener("click", async () => {
  const button = $("sellerSignOut");
  button.disabled = true;
  try { if (user) await signOut(getAuth(getApps()[0])); }
  finally { window.location.replace("../"); }
});
