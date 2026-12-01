import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseReady } from "../firebase-config.js";

const $ = (id) => document.getElementById(id);
const ADMIN_EMAIL = "ibrahimgurinmuhammad@gmail.com";
let auth;
let currentView = "overview";

function showMessage(message) {
  const toast = $("message");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2600);
}
function setView(name) {
  const target = document.getElementById("view-" + name);
  if (!target) return;
  currentView = name;
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view === target));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === name));
  const labels = {overview:"Overview",profile:"My profile",organisation:"Organisation",projects:"Projects",resources:"Resources",settings:"Settings"};
  $("pageTitle").textContent = labels[name] || "Workspace";
  $("sidebar").classList.remove("open");
  $("menuToggle").setAttribute("aria-expanded","false");
}
function setAccount(user, isAdmin) {
  const identity = user.displayName || user.email || user.phoneNumber || "MIG member";
  const role = isAdmin ? "Administrator" : "Member";
  $("accountName").textContent = identity;
  $("accountRole").textContent = role;
  $("avatar").textContent = identity.slice(0,1).toUpperCase();
  $("profileAvatar").textContent = identity.slice(0,1).toUpperCase();
  $("profileName").textContent = identity;
  $("profileEmail").textContent = user.email || user.phoneNumber || "No email address on account";
  $("rolePill").textContent = role + " access";
  $("profileRole").textContent = role + " access";
  $("profileAccess").textContent = role;
  $("accountStatus").textContent = user.emailVerified ? "Authenticated · Email verified" : "Authenticated";
  $("providerName").textContent = user.providerData.map((p) => p.providerId).join(", ") || "Firebase Authentication";
  $("userId").textContent = user.uid;
}
async function resolveAccess(user, db) {
  const marker = await getDoc(doc(db, "admins", user.uid));
  const data = marker.exists() ? marker.data() : {};
  return Boolean(
    user.email?.toLowerCase() === ADMIN_EMAIL &&
    data.active === true &&
    data.email?.toLowerCase() === ADMIN_EMAIL
  );
}
function showWorkspace() {
  $("loading").hidden = true;
  $("signedOut").hidden = true;
  $("workspace").hidden = false;
}
function showSignIn() {
  $("loading").hidden = true;
  $("workspace").hidden = true;
  $("signedOut").hidden = false;
}
async function start() {
  if (!firebaseReady) {
    $("loading").textContent = "Firebase configuration is incomplete. Please contact the platform administrator.";
    return;
  }
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    const db = getFirestore(app);
    onAuthStateChanged(auth, async (user) => {
      if (!user) { showSignIn(); return; }
      try {
        const isAdmin = await resolveAccess(user, db);
        setAccount(user, isAdmin);
        showWorkspace();
      } catch (error) {
        console.error("MIG access verification failed:", error);
        $("loading").textContent = "We could not verify your access. Please refresh or contact the platform administrator.";
      }
    });
  } catch (error) {
    console.error("MIG workspace initialisation failed:", error);
    $("loading").textContent = "The workspace could not start. Check the Firebase configuration and reload.";
  }
}
document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
document.querySelectorAll("[data-open]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.open)));
$("menuToggle").addEventListener("click", () => {
  const open = $("sidebar").classList.toggle("open");
  $("menuToggle").setAttribute("aria-expanded", String(open));
});
$("signOut").addEventListener("click", async () => {
  if (!auth) return;
  try { await signOut(auth); location.replace("../platform/"); }
  catch (error) { console.error(error); showMessage("Sign out failed. Please try again."); }
});
start();