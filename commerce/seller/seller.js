import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "../../firebase-config.js";
import { MIG_CLOUD_API_BASE_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const base = MIG_CLOUD_API_BASE_URL.replace(/\/$/, "");
let user = null;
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
function resetForm() {
  editingId = null;
  $("productForm").reset();
  $("formHeading").textContent = "Add a product";
  $("saveProduct").textContent = "Publish product";
  $("cancelEdit").hidden = true;
}
function renderProducts(products) {
  const list = $("sellerProducts");
  list.replaceChildren();
  if (!products.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "You have not published any products yet.";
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
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Archive";
    remove.addEventListener("click", async () => {
      if (!window.confirm("Archive this product? It will no longer appear in the public marketplace.")) return;
      try {
        await api("/api/v1/commerce/seller/products/" + product.id, { method: "DELETE" });
        await loadProducts();
      } catch (error) { message("productStatus", error.message); }
    });
    actions.append(edit, remove);
    row.append(details, actions);
    list.append(row);
  });
}
async function loadProducts() {
  try {
    const result = await api("/api/v1/commerce/seller/products");
    $("accessPanel").hidden = true;
    $("productPanel").hidden = false;
    $("listPanel").hidden = false;
    renderProducts(result.products);
    message("accessStatus", "Store: " + result.store.name + " · " + result.store.status);
  } catch (error) {
    message("accessStatus", error.message);
  }
}
$("productForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const body = {
    name: $("productName").value.trim(),
    category: $("productCategory").value.trim(),
    price: Number($("productPrice").value),
    stock: Number($("productStock").value),
    description: $("productDescription").value.trim(),
    imageUrl: $("productImage").value.trim()
  };
  try {
    if (editingId) await api("/api/v1/commerce/seller/products/" + editingId, { method: "PATCH", body });
    else await api("/api/v1/commerce/seller/products", { method: "POST", body });
    resetForm();
    message("productStatus", "Product saved to MIG Cloud.");
    await loadProducts();
  } catch (error) { message("productStatus", error.message); }
});
$("cancelEdit").addEventListener("click", resetForm);

if (!firebaseReady) {
  message("accessStatus", "Firebase is not configured. Return to the marketplace after configuration.");
} else {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  onAuthStateChanged(auth, async (current) => {
    user = current;
    if (!user) {
      message("accessStatus", "Sign in to your MIG Commerce account first.");
      return;
    }
    try {
      const result = await api("/api/v1/commerce/seller/store");
      if (!result.store) {
        message("accessStatus", "No store application was found. Submit one from the marketplace.");
      } else if (result.store.status !== "ACTIVE") {
        message("accessStatus", "Your store application is " + result.store.status + ". Product publishing opens after approval.");
      } else {
        await loadProducts();
      }
    } catch (error) { message("accessStatus", error.message); }
  });
}
