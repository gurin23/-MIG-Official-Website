import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "../../firebase-config.js";
import { MIG_CLOUD_API_BASE_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const base = MIG_CLOUD_API_BASE_URL.replace(/\/$/, "");
let user = null;
function status(message) { $("pageStatus").textContent = message || ""; }
function money(value, currency = "NGN") {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value) || 0);
}
function empty(container, message) {
  const p = document.createElement("p");
  p.className = "customer-meta";
  p.textContent = message;
  container.replaceChildren(p);
}
async function api(path, options = {}) {
  if (!user) throw new Error("Sign in to continue.");
  const headers = new Headers({ Authorization: "Bearer " + await user.getIdToken() });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(base + path, {
    method: options.method || "GET", headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const data = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "Unable to load this section.");
  return data;
}
async function loadDiscovery() {
  const grid = $("customerProductGrid");
  if (!grid) return;
  try {
    const response = await fetch(base + "/api/v1/commerce/products");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error?.message || "Products are temporarily unavailable.");
    grid.replaceChildren();
    const products = (data.products || []).slice(0, 8);
    if (!products.length) {
      empty(grid, "New products from approved sellers will appear here as they are published.");
      return;
    }
    for (const product of products) {
      const card = document.createElement("article");
      card.className = "customer-product-card";
      const media = document.createElement("div");
      media.className = "customer-product-media";
      if (typeof product.imageUrl === "string" && /^https:\/\//i.test(product.imageUrl)) {
        const img = document.createElement("img");
        img.src = product.imageUrl; img.alt = product.name || "Marketplace product"; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
        media.append(img);
      } else {
        const fallback = document.createElement("span"); fallback.textContent = "MIG"; media.append(fallback);
      }
      const body = document.createElement("div"); body.className = "customer-product-body";
      const category = document.createElement("span"); category.className = "eyebrow"; category.textContent = product.category || "Marketplace";
      const name = document.createElement("h3"); name.textContent = product.name || "Untitled product";
      const price = document.createElement("strong"); price.textContent = money(product.price, product.currency || "NGN");
      const seller = document.createElement("p"); seller.className = "workspace-muted"; seller.textContent = product.store?.name || product.seller?.businessName || "Independent seller";
      const add = document.createElement("button"); add.type = "button"; add.className = "button button-secondary"; add.textContent = "Add to bag +";
      add.addEventListener("click", async () => {
        add.disabled = true;
        try { await api("/api/v1/commerce/cart/items", { method: "POST", body: { productId: product.id, quantity: 1 } }); status(product.name + " added to your bag."); await loadCart(); }
        catch (error) { status(error.message); }
        finally { add.disabled = false; }
      });
      body.append(category, name, price, seller, add); card.append(media, body); grid.append(card);
    }
  } catch (error) { empty(grid, error.message); }
}

async function loadAccount() {
  const result = await api("/api/v1/commerce/account");
  const account = result.account;
  $("welcome").textContent = "Welcome" + (account.displayName ? ", " + account.displayName : "");
  $("accountEmail").textContent = account.email;
  $("accountDetails").textContent = "Customer account · Joined " + new Date(account.createdAt).toLocaleDateString();
  $("sellerLink").hidden = false;
  // This is only a navigation convenience. The MIG Cloud API independently
  // enforces the same single-account allowlist on every privileged request.
  $("adminLink").hidden = !(user.emailVerified && user.email?.trim().toLowerCase() === "ibrahimgurinmuhammad@gmail.com");
}
async function loadCart() {
  const result = await api("/api/v1/commerce/cart");
  const list = $("cartList");
  if (!result.items.length) {
    empty(list, "Your cart is empty. Explore the marketplace to find something you need.");
    $("cartTotal").textContent = "";
    return;
  }
  list.replaceChildren();
  let total = 0;
  for (const item of result.items) {
    const line = Number(item.product.price) * item.quantity;
    total += line;
    const row = document.createElement("div");
    row.className = "customer-row";
    const details = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = item.product.name;
    const meta = document.createElement("small");
    meta.textContent = item.quantity + " × " + money(item.product.price, item.product.currency);
    details.append(name, meta);
    const price = document.createElement("strong");
    price.textContent = money(line, item.product.currency);
    row.append(details, price);
    list.append(row);
  }
  $("cartTotal").textContent = "Estimated cart subtotal: " + money(total);
}
async function loadOrders() {
  const result = await api("/api/v1/commerce/orders/requests");
  const list = $("orderList");
  if (!result.requests.length) {
    empty(list, "You have not made any order requests yet.");
    return;
  }
  list.replaceChildren();
  for (const order of result.requests) {
    const row = document.createElement("article");
    row.className = "customer-row";
    const details = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = order.reference + " · " + order.status;
    const store = document.createElement("small");
    store.textContent = order.store.name + " · " + money(order.subtotal, order.currency);
    const items = document.createElement("small");
    items.textContent = order.items.map(item => item.productName + " × " + item.quantity).join(" · ");
    details.append(title, store, items);
    row.append(details);
    if (order.status === "PENDING") {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "button button-quiet";
      cancel.textContent = "Cancel request";
      cancel.addEventListener("click", async () => {
        cancel.disabled = true;
        try {
          await api("/api/v1/commerce/orders/requests/" + order.id + "/cancel", { method: "PATCH" });
          await loadOrders();
          status("Order request cancelled.");
        } catch (error) { status(error.message); cancel.disabled = false; }
      });
      row.append(cancel);
    }
    list.append(row);
  }
}
async function load() {
  try {
    await loadAccount();
    const results = await Promise.allSettled([loadCart(), loadOrders(), loadDiscovery()]);
    for (const result of results) if (result.status === "rejected") status(result.reason.message);
  } catch (error) {
    status(error.message);
  }
}
$("signOut").addEventListener("click", async () => {
  if (user) await signOut(getAuth(getApps()[0]));
  window.location.replace("../");
});
if (!firebaseReady) {
  status("Sign-in is not configured. Return to the marketplace.");
} else {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  onAuthStateChanged(auth, async (current) => {
    user = current;
    if (!user) {
      status("Please sign in to view your customer dashboard.");
      window.location.replace("../");
      return;
    }
    await load();
  });
}