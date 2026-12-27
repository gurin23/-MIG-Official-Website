import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider,
  sendEmailVerification, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseReady } from "../../firebase-config.js";
import { MIG_CLOUD_API_BASE_URL } from "../config.js";

const $ = (id) => document.getElementById(id);
const apiBase = MIG_CLOUD_API_BASE_URL.replace(/\/$/, "");
let auth = null;
let currentUser = null;
let authMode = "login";
let activeCategory = "";
let productSort = "newest";
let sellerIntent = new URLSearchParams(location.search).get("seller") === "1";

function setStatus(id, message) {
  const node = $(id);
  if (node) node.textContent = message || "";
}
function showDialog(dialog) {
  if (dialog && !dialog.open) dialog.showModal();
}
function closeDialog(dialog) {
  if (dialog?.open) dialog.close();
}
function requireApi() {
  if (!apiBase) throw new Error("MIG Cloud has not been deployed or its URL has not been added to commerce/config.js yet.");
}
async function request(path, options = {}) {
  requireApi();
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.auth) {
    if (!currentUser) throw new Error("Sign in to continue.");
    headers.set("Authorization", "Bearer " + await currentUser.getIdToken());
  }
  const response = await fetch(apiBase + path, {
    method: options.method || "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || "The request could not be completed.");
  return data;
}
function formatPrice(value, currency = "NGN") {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Price unavailable";
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return currency + " " + amount.toFixed(2);
  }
}
function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
}
function makeEmpty(message) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = message;
  return p;
}
function productCard(product) {
  const card = document.createElement("article");
  card.className = "product-card live-product-card";
  const art = document.createElement("div");
  art.className = "live-product-art";
  const imageUrl = safeHttpsUrl(product.imageUrl);
  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = product.name;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    art.append(img);
  } else {
    const fallback = document.createElement("span");
    fallback.className = "product-image-fallback";
    fallback.textContent = "MIG";
    art.append(fallback);
  }
  const info = document.createElement("div");
  info.className = "product-info";
  const category = document.createElement("span");
  category.className = "product-category";
  category.textContent = product.category;
  const name = document.createElement("h3");
  name.textContent = product.name;
  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = formatPrice(product.price, product.currency);
  const seller = document.createElement("span");
  seller.className = "seller-name";
  seller.textContent = product.store?.name || "MIG Commerce seller";
  const quickView = document.createElement("button");
  quickView.className = "button button-quiet quick-view-button";
  quickView.type = "button";
  quickView.textContent = "Quick view";
  quickView.addEventListener("click", () => openProductDetails(product));
  const add = document.createElement("button");
  add.className = "button button-primary add-cart-button";
  add.type = "button";
  add.textContent = "Add to cart";
  add.addEventListener("click", async () => {
    if (!currentUser) {
      setStatus("authStatus", "Sign in or create an account to add items to your cart.");
      $("authPanel").hidden = false;
      $("sellerPanel").hidden = true;
      showDialog($("accountDialog"));
      return;
    }
    try {
      await request("/api/v1/commerce/cart/items", {
        method: "POST", auth: true,
        body: { productId: product.id, quantity: 1 }
      });
      await refreshCartCount();
      setStatus("cartStatus", product.name + " added to your cart.");
    } catch (error) {
      setStatus("searchMessage", error.message);
    }
  });
  info.append(category, name, price, seller, quickView, add);
  card.append(art, info);
  return card;
}
function openProductDetails(product) {
  const image = $("productDialogImage");
  image.replaceChildren();
  const imageUrl = safeHttpsUrl(product.imageUrl);
  if (imageUrl) {
    const img = document.createElement("img");
    img.src = imageUrl;
    img.alt = product.name;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    image.append(img);
  } else {
    const fallback = document.createElement("span");
    fallback.className = "product-image-fallback";
    fallback.textContent = "MIG";
    image.append(fallback);
  }
  $("productDialogCategory").textContent = product.category || "PRODUCT DETAILS";
  $("productDialogTitle").textContent = product.name || "Product";
  $("productDialogPrice").textContent = formatPrice(product.price, product.currency);
  $("productDialogStore").textContent = "Sold by " + (product.store?.name || "MIG Commerce seller");
  $("productDialogDescription").textContent = product.description || "Contact the seller for more information about this listing.";
  $("productDialogStock").textContent = Number.isFinite(Number(product.stock)) ? (Number(product.stock) > 0 ? Number(product.stock) + " available" : "Currently out of stock") : "";
  const add = $("productDialogAdd");
  add.disabled = Number.isFinite(Number(product.stock)) && Number(product.stock) < 1;
  add.textContent = add.disabled ? "Out of stock" : "Add to cart";
  add.onclick = async () => {
    if (!currentUser) {
      closeDialog($("productDialog"));
      showAuthDialog();
      setStatus("authStatus", "Sign in or create an account to add items to your cart.");
      return;
    }
    add.disabled = true;
    try {
      await request("/api/v1/commerce/cart/items", { method: "POST", auth: true, body: { productId: product.id, quantity: 1 } });
      await refreshCartCount();
      setStatus("cartStatus", product.name + " added to your cart.");
      closeDialog($("productDialog"));
    } catch (error) { setStatus("searchMessage", error.message); add.disabled = false; }
  };
  showDialog($("productDialog"));
}
async function loadProducts(query = "") {
  const grid = $("productGrid");
  grid.replaceChildren(makeEmpty("Loading live product listings…"));
  try {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (activeCategory) params.set("category", activeCategory);
    const result = await request("/api/v1/commerce/products" + (params.size ? "?" + params : ""));
    grid.replaceChildren();
    if (!result.products.length) {
      grid.append(makeEmpty("No products match this search yet. Try another keyword or category, or check back as sellers publish new listings."));
      $("resultCount").textContent = "No matching products";
      setStatus("searchMessage", "");
      return;
    }
    const products = [...result.products];
    if (productSort === "price-low") products.sort((a,b) => Number(a.price) - Number(b.price));
    else if (productSort === "price-high") products.sort((a,b) => Number(b.price) - Number(a.price));
    else if (productSort === "name") products.sort((a,b) => String(a.name).localeCompare(String(b.name)));
    products.forEach((product) => grid.append(productCard(product)));
    $("resultCount").textContent = products.length + " product" + (products.length === 1 ? "" : "s") + " found";
    setStatus("searchMessage", "Showing live listings from approved sellers.");
  } catch (error) {
    grid.replaceChildren(makeEmpty(error.message));
    $("resultCount").textContent = "Products unavailable";
    setStatus("searchMessage", "Product listings are temporarily unavailable.");
  }
}
async function loadCategories() {
  const grid = $("categoryGrid");
  try {
    const result = await request("/api/v1/commerce/categories");
    grid.replaceChildren();
    if (!result.categories.length) {
      grid.append(makeEmpty("Categories will appear when approved sellers publish products."));
      return;
    }
    result.categories.forEach((item) => {
      const button = document.createElement("button");
      button.className = "category-card" + (activeCategory === item.name ? " active" : "");
      button.type = "button";
      button.setAttribute("aria-pressed", String(activeCategory === item.name));
      const icon = document.createElement("span");
      icon.className = "category-icon";
      icon.setAttribute("aria-hidden", "true");
      const key = item.name.toLowerCase();
      icon.textContent = /fashion|clothing|wear/.test(key) ? "◈" : /home|living|furniture/.test(key) ? "⌂" : /electronic|tech|computer|phone/.test(key) ? "▣" : /beauty|health|care/.test(key) ? "✧" : "◇";
      const title = document.createElement("strong");
      title.textContent = item.name;
      const count = document.createElement("small");
      count.textContent = item.productCount + " product" + (item.productCount === 1 ? "" : "s");
      button.append(icon, title, count);
      button.addEventListener("click", () => {
        activeCategory = activeCategory === item.name ? "" : item.name;
        loadCategories();
        loadProducts($("searchInput").value.trim());
        $("products").scrollIntoView({ behavior: "smooth" });
      });
      grid.append(button);
    });
  } catch (error) {
    grid.replaceChildren(makeEmpty(error.message));
  }
}
async function loadStores() {
  const grid = $("storeGrid");
  try {
    const result = await request("/api/v1/commerce/stores");
    grid.replaceChildren();
    if (!result.stores.length) {
      grid.append(makeEmpty("There are no approved stores yet. Seller applications are reviewed before stores become public."));
      return;
    }
    result.stores.forEach((store) => {
      const card = document.createElement("article");
      card.className = "store-card";
      const title = document.createElement("h3");
      title.textContent = store.name;
      const description = document.createElement("p");
      description.textContent = store.description || "MIG Commerce seller store.";
      const count = document.createElement("span");
      count.textContent = store._count.products + " published products";
      const link = document.createElement("a");
      link.href = "#products";
      link.textContent = "View products";
      link.addEventListener("click", () => {
        activeCategory = "";
        $("searchInput").value = "";
        loadStoreProducts(store.slug);
      });
      card.append(title, description, count, link);
      grid.append(card);
    });
  } catch (error) {
    grid.replaceChildren(makeEmpty(error.message));
  }
}
async function loadStoreProducts(slug) {
  try {
    const result = await request("/api/v1/commerce/stores/" + encodeURIComponent(slug) + "/products");
    const grid = $("productGrid");
    grid.replaceChildren();
    if (!result.products.length) grid.append(makeEmpty("This store has no published products."));
    else result.products.forEach((product) => grid.append(productCard(product)));
    $("products").scrollIntoView({ behavior: "smooth" });
  } catch (error) { setStatus("searchMessage", error.message); }
}
async function refreshCartCount() {
  if (!currentUser) { $("cartCount").textContent = "0"; return; }
  try {
    const result = await request("/api/v1/commerce/cart", { auth: true });
    const count = result.items.reduce((total, item) => total + item.quantity, 0);
    $("cartCount").textContent = String(count);
  } catch { $("cartCount").textContent = "—"; }
}
async function openCart() {
  showDialog($("cartDialog"));
  const list = $("cartItems");
  list.replaceChildren(makeEmpty("Loading your cart…"));
  if (!currentUser) {
    list.replaceChildren(makeEmpty("Sign in to view your cart."));
    return;
  }
  try {
    const result = await request("/api/v1/commerce/cart", { auth: true });
    list.replaceChildren();
    if (!result.items.length) {
      list.append(makeEmpty("Your cart is empty."));
      return;
    }
    result.items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "cart-row";
      const summary = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = item.product.name;
      const price = document.createElement("span");
      price.textContent = formatPrice(item.product.price, item.product.currency) + " each";
      summary.append(name, price);
      const controls = document.createElement("div");
      controls.className = "cart-controls";
      const quantity = document.createElement("input");
      quantity.type = "number";
      quantity.min = "1";
      quantity.max = "99";
      quantity.value = String(item.quantity);
      quantity.setAttribute("aria-label", "Quantity");
      quantity.addEventListener("change", async () => {
        try {
          await request("/api/v1/commerce/cart/items/" + item.id, { method: "PATCH", auth: true, body: { quantity: quantity.value } });
          await refreshCartCount();
          await openCart();
        } catch (error) { setStatus("cartStatus", error.message); }
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "dialog-text-button";
      remove.textContent = "Remove";
      remove.addEventListener("click", async () => {
        try {
          await request("/api/v1/commerce/cart/items/" + item.id, { method: "DELETE", auth: true });
          await refreshCartCount();
          await openCart();
        } catch (error) { setStatus("cartStatus", error.message); }
      });
      controls.append(quantity, remove);
      row.append(summary, controls);
      list.append(row);
    });
  } catch (error) {
    list.replaceChildren(makeEmpty(error.message));
  }
}
async function loadCustomerOrders() {
  const panel = $("customerOrders");
  panel.hidden = false;
  panel.replaceChildren(makeEmpty("Loading your order requests…"));
  try {
    const result = await request("/api/v1/commerce/orders/requests", { auth: true });
    panel.replaceChildren();
    if (!result.requests.length) {
      panel.append(makeEmpty("You have not sent any order requests yet."));
      return;
    }
    result.requests.forEach((order) => {
      const row = document.createElement("article");
      row.className = "cart-row";
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = order.reference + " · " + order.status;
      const store = document.createElement("span");
      store.textContent = "Store: " + order.store.name + " · " + formatPrice(order.subtotal, order.currency);
      const items = document.createElement("span");
      items.textContent = order.items.map((item) => item.productName + " × " + item.quantity).join(" · ");
      details.append(title, store, items);
      row.append(details);
      if (order.status === "PENDING") {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "dialog-text-button";
        cancel.textContent = "Cancel request";
        cancel.addEventListener("click", async () => {
          try {
            await request("/api/v1/commerce/orders/requests/" + order.id + "/cancel", { method: "PATCH", auth: true });
            await loadCustomerOrders();
          } catch (error) { setStatus("cartStatus", error.message); }
        });
        row.append(cancel);
      }
      panel.append(row);
    });
  } catch (error) {
    panel.replaceChildren(makeEmpty(error.message));
  }
}
$("viewOrderRequests").addEventListener("click", async () => {
  if (!currentUser) { setStatus("cartStatus", "Sign in to view your order requests."); return; }
  await loadCustomerOrders();
});
$("submitOrderRequest").addEventListener("click", async () => {
  if (!currentUser) {
    setStatus("cartStatus", "Sign in before sending an order request.");
    return;
  }
  const button = $("submitOrderRequest");
  button.disabled = true;
  try {
    const result = await request("/api/v1/commerce/orders/requests", {
      method: "POST", auth: true, body: { customerMessage: $("orderMessage").value.trim() }
    });
    $("orderMessage").value = "";
    await refreshCartCount();
    const list = $("cartItems");
    list.replaceChildren(makeEmpty("Your order request has been sent. You can track its status after signing in."));
    setStatus("cartStatus", result.message || "Your request has been sent. No payment was collected.");
  } catch (error) {
    setStatus("cartStatus", error.message);
  } finally {
    button.disabled = false;
  }
});
function showAuthDialog() {
  $("authPanel").hidden = false;
  $("sellerPanel").hidden = true;
  setStatus("authStatus", "");
  showDialog($("accountDialog"));
}
function setAuthMode(mode) {
  authMode = mode;
  $("authTitle").textContent = mode === "login" ? "Sign in" : "Create your account";
  $("authSubmit").textContent = mode === "login" ? "Sign in" : "Create account";
  $("toggleAuth").textContent = mode === "login" ? "Create an account" : "I already have an account";
  $("authPassword").autocomplete = mode === "login" ? "current-password" : "new-password";
  setStatus("authStatus", "");
}
async function showSellerApplication() {
  if (!currentUser) {
    showAuthDialog();
    setStatus("authStatus", "Sign in first. Your seller application will be linked to your MIG Commerce account.");
    return;
  }
  $("authPanel").hidden = true;
  $("sellerPanel").hidden = false;
  setStatus("sellerStatus", "Checking your seller application…");
  showDialog($("accountDialog"));
  try {
    const result = await request("/api/v1/commerce/seller/application", { auth: true });
    const link = $("sellerWorkspaceLink");
    link.hidden = false;
    if (result.profile) {
      link.textContent = "Open seller workspace";
      setStatus("sellerStatus", "Your seller profile is approved. Manage your stores, products, team and customer requests in the seller workspace.");
    } else if (result.application?.status === "PENDING") {
      link.textContent = "View application status";
      setStatus("sellerStatus", "Your seller application is awaiting review. You can return to the seller workspace to check its status.");
    } else {
      link.textContent = result.application?.status === "REJECTED" ? "Update seller application" : "Start seller application";
      setStatus("sellerStatus", result.application?.status === "REJECTED"
        ? "Your previous application was not approved. Review the feedback and submit updated business details in the seller workspace."
        : "Apply once as a seller, then create and manage your stores from one workspace.");
    }
  } catch (error) {
    $("sellerWorkspaceLink").hidden = false;
    $("sellerWorkspaceLink").textContent = "Open seller workspace";
    setStatus("sellerStatus", error.message);
  }
}

if (firebaseReady) {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    $("openAccount").textContent = user ? "Sign out" : "Sign in";
    const existingDashboardLink = $("customerDashboardLink");
    if (user && !existingDashboardLink) {
      const dashboardLink = document.createElement("a");
      dashboardLink.id = "customerDashboardLink";
      dashboardLink.className = "account-link";
      dashboardLink.href = "./customer/";
      dashboardLink.textContent = "My account";
      $("openAccount").before(dashboardLink);
    } else if (!user && existingDashboardLink) {
      existingDashboardLink.remove();
    }
    await refreshCartCount();
    if (user && sellerIntent) { sellerIntent = false; await showSellerApplication(); }
  });
} else {
  $("openAccount").disabled = true;
  setStatus("searchMessage", "Firebase sign-in is not configured.");
}


const menuToggle = $("menuToggle");
const mobileNav = $("mobileNav");
menuToggle.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  menuToggle.setAttribute("aria-label", isExpanded ? "Open navigation" : "Close navigation");
  mobileNav.hidden = isExpanded;
});
mobileNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  mobileNav.hidden = true;
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Open navigation");
}));

$("openAccount").addEventListener("click", async () => {
  if (currentUser) {
    await signOut(auth);
    return;
  }
  showAuthDialog();
});
$("openCart").addEventListener("click", openCart);
$("openSeller").addEventListener("click", showSellerApplication);
$("sellerApplyButton").addEventListener("click", showSellerApplication);
$("toggleAuth").addEventListener("click", () => setAuthMode(authMode === "login" ? "register" : "login"));
$("googleSignIn").addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    closeDialog($("accountDialog"));
    window.location.assign("./customer/");
  } catch (error) { setStatus("authStatus", error.message); }
});
$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    if (!auth) throw new Error("Firebase sign-in is not configured.");
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;
    if (authMode === "login") {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      if (!credential.user.emailVerified) {
        await signOut(auth);
        throw new Error("Verify your email address before using MIG Commerce.");
      }
    } else {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(credential.user);
      await signOut(auth);
      setStatus("authStatus", "Account created. Check your email, verify the address, then sign in.");
      return;
    }
    closeDialog($("accountDialog"));
    window.location.assign("./customer/");
  } catch (error) { setStatus("authStatus", error.message); }
});

$("searchForm").addEventListener("submit", (event) => {
  event.preventDefault();
  activeCategory = "";
  loadProducts($("searchInput").value.trim());
});
$("sortSelect").addEventListener("change", () => {
  productSort = $("sortSelect").value;
  loadProducts($("searchInput").value.trim());
});
$("currentYear").textContent = String(new Date().getFullYear());

loadProducts();
loadCategories();
loadStores();
if (sellerIntent && !currentUser) showAuthDialog();
