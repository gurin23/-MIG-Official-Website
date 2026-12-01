import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";
import { firebaseConfig, firebaseReady } from "../firebase-config.js";

const $ = (id) => document.getElementById(id);
const ADMIN_EMAIL = "ibrahimgurinmuhammad@gmail.com";
const ROLES = ["department_director","project_manager","employee","hr_manager","finance_manager","viewer"];
let auth;
let functions;
let currentView = "overview";
let departments = [];
let memberCache = [];

function showMessage(message) {
  const toast = $("message");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3200);
}
function setView(name) {
  const target = document.getElementById("view-" + name);
  if (!target) return;
  currentView = name;
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view === target));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === name));
  const labels = {overview:"Overview",profile:"My profile",organisation:"Organisation",projects:"Projects",resources:"Resources",settings:"Settings",founder:"Founder Control Centre"};
  $("pageTitle").textContent = labels[name] || "Workspace";
  $("sidebar").classList.remove("open");
  $("menuToggle").setAttribute("aria-expanded","false");
  if (name === "founder") loadFounderPanel();
}
function setAccount(user, isAdmin, isFounder, profile) {
  const identity = user.displayName || user.email || user.phoneNumber || "MIG member";
  const role = isFounder ? "Founder" : isAdmin ? "Administrator" : (profile && profile.role) || "Member";
  $("accountName").textContent = identity;
  $("accountRole").textContent = role;
  $("avatar").textContent = identity.slice(0,1).toUpperCase();
  $("profileAvatar").textContent = identity.slice(0,1).toUpperCase();
  $("profileName").textContent = identity;
  $("profileEmail").textContent = user.email || user.phoneNumber || "No email address on account";
  $("rolePill").textContent = role + " access";
  $("profileRole").textContent = role + " access";
  $("profileAccess").textContent = role;
  $("accountStatus").textContent = profile && profile.status ? profile.status : "Authenticated";
  $("providerName").textContent = user.providerData.map((p) => p.providerId).join(", ") || "Firebase Authentication";
  $("userId").textContent = user.uid;
  $("founderNav").hidden = !isFounder;
}
async function resolveAccess(user, db) {
  const marker = await getDoc(doc(db, "admins", user.uid));
  const data = marker.exists() ? marker.data() : {};
  const isAdmin = Boolean(user.email?.toLowerCase() === ADMIN_EMAIL && data.active === true && data.email?.toLowerCase() === ADMIN_EMAIL);
  return { isAdmin, isFounder: isAdmin && user.email?.toLowerCase() === ADMIN_EMAIL };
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
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function roleOptions(selected) {
  return ROLES.map(role => `<option value="${role}" ${role===selected?"selected":""}>${role.replaceAll("_"," ")}</option>`).join("");
}
function departmentOptions(selected) {
  return '<option value="">No department</option>' + departments.map(d => `<option value="${escapeHtml(d.id)}" ${d.id===selected?"selected":""}>${escapeHtml(d.name)}</option>`).join("");
}
function renderMemberRows() {
  const query = $("memberSearch").value.trim().toLowerCase();
  const statusFilter = $("memberStatusFilter").value;
  const members = memberCache.filter(member => {
    const matchesText = !query || (member.displayName+" "+member.email+" "+member.uid).toLowerCase().includes(query);
    return matchesText && (statusFilter === "all" || member.status === statusFilter);
  });
  if (!members.length) {
    $("memberRows").innerHTML = '<tr><td colspan="5">No members match this filter.</td></tr>';
    return;
  }
  $("memberRows").innerHTML = members.map(member => {
    const uid = escapeHtml(member.uid);
    const status = escapeHtml(member.status);
    const protectedAccount = member.uid === auth.currentUser.uid;
    let actions = '<span class="muted">No action available</span>';
    if (!protectedAccount && member.status === "pending") {
      actions = `<button class="table-action approve" data-action="approve" data-uid="${uid}">Approve</button><button class="table-action reject" data-action="reject" data-uid="${uid}">Reject</button>`;
    } else if (!protectedAccount && member.status === "active") {
      actions = `<button class="table-action" data-action="change-role" data-uid="${uid}">Save role</button><button class="table-action" data-action="change-department" data-uid="${uid}">Save dept.</button><button class="table-action reject" data-action="suspend" data-uid="${uid}">Suspend</button>`;
    } else if (!protectedAccount && member.status === "suspended") {
      actions = `<button class="table-action approve" data-action="reactivate" data-uid="${uid}">Reactivate</button>`;
    }
    return `<tr data-member="${uid}"><td><strong>${escapeHtml(member.displayName || "Unnamed account")}</strong><small>${escapeHtml(member.email)}</small><small class="uid-short">${uid}</small></td><td><span class="status-chip status-${status}">${status}</span></td><td><select class="member-role" aria-label="Role for ${escapeHtml(member.email)}" ${member.status==="pending"||member.status==="active"?"":"disabled"}>${roleOptions(member.role)}</select></td><td><select class="member-department" aria-label="Department for ${escapeHtml(member.email)}" ${member.status==="pending"||member.status==="active"?"":"disabled"}>${departmentOptions(member.departmentId)}</select></td><td class="action-cell">${actions}</td></tr>`;
  }).join("");
}
async function loadFounderPanel() {
  if (!functions) return;
  $("memberRows").innerHTML = '<tr><td colspan="5">Loading member directory…</td></tr>';
  $("auditRows").innerHTML = '<tr><td colspan="4">Loading audit history…</td></tr>';
  try {
    const [memberResult, departmentResult, auditResult] = await Promise.all([
      httpsCallable(functions,"listMembers")({}),
      httpsCallable(functions,"listDepartments")({}),
      httpsCallable(functions,"listAuditLogs")({})
    ]);
    memberCache = memberResult.data.members || [];
    departments = departmentResult.data.departments || [];
    $("memberCount").textContent = `${memberCache.length} member profile${memberCache.length===1?"":"s"}`;
    renderMemberRows();
    const events = auditResult.data.events || [];
    $("auditRows").innerHTML = events.length ? events.map(event => `<tr><td>${escapeHtml(event.action)}</td><td><small>${escapeHtml(event.actorUid)}</small></td><td><small>${escapeHtml(event.targetUid)}</small></td><td>${event.createdAt ? new Date(event.createdAt).toLocaleString() : "—"}</td></tr>`).join("") : '<tr><td colspan="4">No administrative activity recorded yet.</td></tr>';
  } catch (error) {
    console.error("Founder member directory failed:", error);
    $("memberRows").innerHTML = '<tr><td colspan="5">The member directory could not load. Confirm that Stage 4 Cloud Functions have been deployed and try again.</td></tr>';
    $("auditRows").innerHTML = '<tr><td colspan="4">Audit history is unavailable until the backend is deployed.</td></tr>';
    showMessage(error.message || "Could not load member directory.");
  }
}
async function runMemberAction(button) {
  const row = button.closest("tr");
  const uid = button.dataset.uid;
  const role = row.querySelector(".member-role")?.value;
  const departmentId = row.querySelector(".member-department")?.value || null;
  const action = button.dataset.action;
  const names = {approve:"approveMember",reject:"rejectMember","change-role":"updateMemberRole","change-department":"updateMemberDepartment",suspend:"updateMemberStatus",reactivate:"updateMemberStatus"};
  const callable = httpsCallable(functions,names[action]);
  button.disabled = true;
  try {
    if (action === "approve") await callable({uid,role,departmentId});
    else if (action === "change-role") await callable({uid,role});
    else if (action === "change-department") await callable({uid,departmentId});
    else if (action === "suspend") await callable({uid,status:"suspended"});
    else if (action === "reactivate") await callable({uid,status:"active"});
    else await callable({uid});
    showMessage(action === "approve" ? "Member approved." : action === "reject" ? "Member rejected." : "Member record updated.");
    await loadFounderPanel();
  } catch (error) {
    console.error("Founder member action failed:", error);
    showMessage(error.message || "The action could not be completed.");
    button.disabled = false;
  }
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
    functions = getFunctions(app,"europe-west1");
    onAuthStateChanged(auth, async (user) => {
      if (!user) { showSignIn(); return; }
      try {
        const access = await resolveAccess(user, db);
        let profile = null;
        try {
          const createProfile = httpsCallable(functions,"createMyPendingProfile");
          await createProfile({});
          const profileSnap = await getDoc(doc(db,"userProfiles",user.uid));
          profile = profileSnap.exists() ? profileSnap.data() : null;
        } catch (profileError) {
          console.warn("Pending profile setup is not available yet:", profileError);
        }
        setAccount(user, access.isAdmin, access.isFounder, profile);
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
$("refreshMembers").addEventListener("click", loadFounderPanel);
$("memberSearch").addEventListener("input", renderMemberRows);
$("memberStatusFilter").addEventListener("change", renderMemberRows);
$("memberRows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) runMemberAction(button);
});
$("signOut").addEventListener("click", async () => {
  if (!auth) return;
  try { await signOut(auth); location.replace("../platform/"); }
  catch (error) { console.error(error); showMessage("Sign out failed. Please try again."); }
});
start();
