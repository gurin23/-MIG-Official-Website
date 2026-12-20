import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, updateProfile, getIdToken, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, getDocs, query, where, limit, addDoc, updateDoc, setDoc, deleteDoc, onSnapshot, orderBy, serverTimestamp, runTransaction, writeBatch, connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseReady, adminGatewayUrl } from "../firebase-config.js";

const $ = (id) => document.getElementById(id);
const ADMIN_EMAIL = "ibrahimgurinmuhammad@gmail.com";
const ROLES = ["department_director","project_manager","employee","hr_manager","finance_manager"];
// Permanent deletion is limited to projects and Founder-controlled departments.
const ENABLE_PROJECT_DEPARTMENT_DELETE = Boolean(adminGatewayUrl);
// Resources remain archive/unpublish-only in this release.
const ENABLE_PERMANENT_DELETE = false;
let auth;
let db;
let isFounder = false;
let isOrgAdmin = false;
let currentView = "overview";
let departments = [];
let editingDepartmentId = null;
let editingProjectId = null;
let editingResourceId = null;
let memberCache = [];
let administratorCache = [];
let administratorRequestSequence = 0;
let selectedProjectTeamUids = new Set();
let editingProjectTeamUids = [];
let selectedTaskAssigneeUids = new Set();
let projectManagerTaskProjects = [];
let memberDirectoryUnsubscribe = null;
let memberDirectoryState = "idle";
let ownProfileUnsubscribe = null;
let ownAdminMarkerUnsubscribe = null;
let projectsUnsubscribe = null;
let myProjectsUnsubscribe = null;
let announcementsUnsubscribe = null;
let announcementReceiptsUnsubscribe = null;
let chatRoomsUnsubscribe = null;
let currentRole = "viewer";
let currentProfile = null;
const ROLE_WORKSPACES = {
  department_director: {title:"Department Director Workspace",intro:"Lead your department, coordinate its people and align departmental work with MIG projects.",modules:[["Department operations","Review your department, goals and assigned responsibilities."],["Team coordination","Coordinate members and cross-functional contributions."],["Project oversight","Follow projects connected to your department."],["Department reporting","Prepare progress updates for organisational leadership."]],responsibilities:["Set departmental priorities and objectives.","Coordinate department members and distribute approved work.","Review delivery quality, deadlines and operational risks.","Submit progress, staffing and resource reports to the Founder.","Coordinate cross-functional work with project managers."]},
  project_manager: {title:"Project Manager Workspace",intro:"Coordinate delivery across software, AI, hardware, research and other disciplines.",modules:[["Project portfolio","Monitor projects you lead and their milestones."],["Team coordination","Coordinate specialists from multiple departments."],["Tasks and delivery","Organise responsibilities, deadlines and dependencies."],["Risks and reporting","Track blockers and prepare project updates."]],responsibilities:["Translate project goals into milestones and deliverables.","Coordinate assigned team members and clarify each person's contribution.","Track deadlines, dependencies, quality and risks.","Provide progress updates to the Founder and relevant directors.","Escalate scope, staffing or budget changes for approval."]},
  employee: {title:"Employee Workspace",intro:"Your assigned work, project teams and professional development in MIG.",modules:[["My assignments","Review the work assigned to you."],["Project teams","Collaborate with specialists across MIG."],["Shared resources","Find approved project documentation and resources."],["Progress updates","Submit work and communicate blockers."]],responsibilities:["Complete assigned tasks to the agreed quality and deadline.","Keep task progress accurate and report blockers early.","Follow department procedures and project documentation standards.","Collaborate with teammates and share relevant work updates.","Protect MIG accounts, data and confidential information."]},
  hr_manager: {title:"Human Resources Workspace",intro:"Support MIG people operations, recruitment, onboarding and development.",modules:[["People directory","Work with authorised employee information."],["Recruitment","Coordinate applications and hiring workflows."],["Onboarding","Support new member onboarding and training."],["People development","Coordinate skills and development programmes."]],responsibilities:["Coordinate recruitment, screening and onboarding.","Maintain accurate authorised membership and personnel records.","Support role orientation, training and development plans.","Coordinate attendance, engagement and people-related reporting.","Escalate sensitive personnel matters through approved leadership channels."]},
  finance_manager: {title:"Finance Workspace",intro:"Support responsible financial planning and project-level financial oversight.",modules:[["Financial overview","Review authorised financial summaries."],["Project budgets","Coordinate approved project budget records."],["Expenses and procurement","Track authorised expense and purchasing workflows."],["Financial reporting","Prepare finance reports for approved stakeholders."]],responsibilities:["Prepare budgets and track approved spending.","Maintain supporting records for income, expenses and procurement.","Review project funding needs and report variances.","Prepare periodic financial summaries for authorised leadership.","Do not approve commitments outside delegated authority."]},
  admin: {title:"Administrator Workspace",intro:"Manage approved organisation records and shared platform content. Founder-only membership authority remains separate.",modules:[["Organisation directory","Create, edit, archive and restore approved department records."],["Project register","Create, edit, assign teams and archive organisation projects."],["Resource library","Publish, edit, unpublish and restore approved resources."],["Account and access","Review your administrator status and personal account settings."]],responsibilities:["Maintain organisation records and published workspace content.","Support project and department administration within granted access.","Keep records accurate and follow data-handling rules.","Report platform issues and unusual access activity to the Founder.","Do not grant privileged access to yourself or others."]},
  viewer: {title:"Viewer Workspace",intro:"Explore the MIG information and project updates that have been shared with your account.",modules:[["Approved projects","View project information you are authorised to access."],["Published reports","Read approved organisational reports."],["Resources","Access published documents and learning resources."],["Announcements","Review organisation updates."]],responsibilities:["Read approved organisational information and published updates.","Use shared resources for legitimate MIG activities.","Respect access restrictions and keep internal information confidential.","Request additional access through the appropriate department lead."]}
};

const ROLE_NAVIGATION = {
  admin: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["ORGANISATION", [["overview","Administrator Overview"],["departments","Departments"],["department-assignments","Department Assignments"],["projects","Project Register"],["resources","Resource Library"]]],
    ["COMMUNICATION", [["announcements","Announcements"],["chat","Internal Communications"],["founder-inbox","New Member Inbox"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Security & Access"],["sign-out","Sign Out"]]]
  ],
  department_director: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["DEPARTMENT", [["overview","Department Overview"],["department-information","Department Information"],["department-members","Department Members"]]],
    ["DELIVERY", [["department-projects","Department Projects"],["department-reviews","Project Reviews"],["department-tasks","Department Tasks"],["department-reports","Department Reports"],["resources","Department Resources"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Security & Access"],["sign-out","Sign Out"]]]
  ],
  project_manager: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["PROJECT MANAGEMENT", [["overview","Project Dashboard"],["my-projects","My Projects"],["project-details","Project Details"],["project-team","Project Team"],["chat","Team Communication"]]],
    ["DELIVERY", [["task-centre","Task Centre"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Security & Access"],["sign-out","Sign Out"]]]
  ],
  hr_manager: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["PEOPLE OPERATIONS", [["overview","HR Overview"],["workforce-overview","Workforce Overview"],["leave-requests","Leave Register"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Security & Access"],["sign-out","Sign Out"]]]
  ],
  finance_manager: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["FINANCE", [["overview","Finance Overview"],["transaction-register","Transactions"],["organisation-budget","Budgets"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Security & Access"],["sign-out","Sign Out"]]]
  ],
  employee: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["MY WORK", [["overview","My Overview"],["my-tasks","My Tasks"],["my-projects","My Projects"],["my-deadlines","My Deadlines"],["leave-requests","My Leave"]]],
    ["MY ORGANISATION", [["my-department","My Department"],["resources","Organisation Resources"],["chat","Internal Communications"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Security & Access"],["sign-out","Sign Out"]]]
  ],
  viewer: [
    ["MY WORK", [["work-hub","My Work"]]],
    ["READ ONLY", [["overview","Overview"],["organisation","Organisation Directory"],["resources","Resources"],["announcements","Announcements"]]],
    ["ACCOUNT", [["profile","My Profile"],["settings","Settings"],["sign-out","Sign Out"]]]
  ]
};
const ROLE_NAV_ICONS = {"work-hub":"▦","organisation-overview":"◫","activity-monitor":"◷","members-directory":"◎","membership-approvals":"✓","role-management":"⚙","department-assignments":"⌘","departments":"⌘","task-monitoring":"▣","organisation-records":"▧","reports":"▤","audit-logs":"≡","department-information":"⌂","department-objectives":"◎","department-members":"◎","member-performance":"◷","team-directory":"◎","department-projects":"◇","create-project":"+","project-assignments":"◇","project-progress":"◷","department-tasks":"▣","department-reports":"▤","department-assignments":"⌘","task-assignments":"▣","calendar-meetings":"▦","resource-requests":"▤","department-reports":"▤","performance-analytics":"◷","submit-report":"↥","my-projects":"◇","project-details":"◇","project-team":"◎","responsibilities":"☷","task-board":"▣","create-task":"+","assign-tasks":"▣","task-progress":"◷","milestones":"◇","project-timeline":"▦","project-documents":"▧","risks-issues":"!","progress-reports":"▤","project-performance":"◷","workforce-overview":"◎","member-profiles":"◎","membership-records":"▧","applications":"＋","recruitment-pipeline":"⇢","interview-records":"▤","onboarding":"✓","training-development":"▤","performance-reviews":"◷","staff-development-plans":"▤","attendance-records":"▦","leave-requests":"▤","employee-concerns":"◎","workforce-reports":"▤","membership-statistics":"◷","financial-summary":"₦","organisation-budget":"₦","department-budgets":"₦","project-budgets":"₦","income-records":"₦","expenditure-records":"₦","transaction-register":"▤","budget-requests":"₦","expenditure-requests":"₦","pending-approvals":"✓","financial-forecasts":"◷","financial-planning":"▤","financial-controls":"⚙","financial-statements":"▤","monthly-reports":"▤","annual-reports":"▤","my-tasks":"▣","my-projects":"◇","my-deadlines":"▦","my-department":"⌂","department-announcements":"✦","meetings":"▦","learning-materials":"▤","notifications":"◉","sign-out":"↪",overview:"◫","my-workspace":"▦",profile:"◎",organisation:"⌘",projects:"◇",resources:"▤",operations:"▣",documents:"▧",announcements:"✦",chat:"◉",settings:"⚙"};

const FOUNDER_NAVIGATION = [
  ["EXECUTIVE", [["overview","Executive Overview"]]],
  ["MY WORK", [["work-hub","Work Hub"]]],
  ["ORGANISATION", [["organisation-chart","Organisation Chart"],["leadership-directory","Leadership Directory"],["founder","People & Membership"],["subsidiaries","Business Units"],["organisation","Departments"],["department-assignments","Department Assignments"],["projects","Project Portfolio"],["resources","Resources"]]],
  ["OPERATIONS", [["all-tasks","All Tasks"],["announcements","Announcements"],["chat","Internal Communications"],["founder-inbox","New Member Inbox"]]],
  ["GOVERNANCE & FINANCE", [["audit-logs","Audit Logs"],["financial-overview","Financial Overview"]]],
  ["ACCOUNT", [["profile","My Profile"],["settings","Settings"],["sign-out","Sign Out"]]]
];
const FOUNDER_MODULES = {
  "organisation-performance": {title:"Organisation Performance",description:"Founder Office register for organisation-wide performance reviews and decisions.",section:"organisation_performance"},
  "strategic-objectives": {title:"Strategic Objectives",description:"Record MIG strategic objectives, owners, measures and progress.",section:"strategic_objectives"},
  "leadership-directory": {title:"Leadership Directory",description:"Maintain leadership appointments and responsibilities.",section:"leadership_directory"},
  "subsidiaries": {title:"Business Units",description:"Create and maintain MIG group business units. This register is Founder-controlled until scoped subsidiary management permissions are implemented.",section:"subsidiaries"},
  "organisation-chart": {title:"Organisation Chart",description:"Live overview of MIG business units, departments and verified leadership assignments. This page reads existing records and does not invent reporting relationships.",section:"organisation_chart"},
  "all-tasks": {title:"All Tasks",description:"Organisation task oversight. Operational task assignments remain in the Tasks & Calendar module.",section:"founder_task_register"},
  "founder-inbox": {title:"New Member Inbox",description:"Private conversations with pending membership applicants.",section:"founder_inbox"},
  "reports-analytics": {title:"Reports & Analytics",description:"Register formal reports and analytical findings for the Founder Office.",section:"reports_analytics"},
  "policies-constitution": {title:"Policies & Constitution",description:"Maintain official policy and constitutional document records and their approved links.",section:"policies_constitution"},
  "approvals": {title:"Approvals",description:"Record approval requests, decisions and supporting notes. This register does not replace any separately enforced approval workflow.",section:"approvals"},
  "audit-logs": {title:"Audit Logs",description:"Read the platform audit history recorded by existing Founder-controlled workflows.",section:"audit_logs"},
  "financial-overview": {title:"Financial Overview",description:"Record financial summaries and references. This is not a live bank feed or accounting ledger.",section:"financial_overview"},
  "organisation-settings": {title:"Organisation Settings",description:"Maintain Founder-controlled organisation settings and operating notes.",section:"organisation_settings"}
};
const FOUNDER_NAV_ICONS = {"work-hub":"▦","overview":"◫","organisation-performance":"◷","strategic-objectives":"◎","founder":"◎","leadership-directory":"♙","organisation":"⌂","projects":"◇","resources":"▤","all-tasks":"▣","reports-analytics":"▤","announcements":"✦","chat":"◉","policies-constitution":"▧","approvals":"✓","audit-logs":"≡","financial-overview":"₦","organisation-settings":"⚙","profile":"◎","sign-out":"↪"};
function renderFounderNavigation() {
  const sidebar = $("founderSidebar");
  const nav = sidebar?.querySelector(".founder-nav-list");
  if (!sidebar || !nav) return;
  const label = sidebar.querySelector(".workspace-label");
  if (label) label.textContent = "FOUNDER WORKSPACE";
  let identity = sidebar.querySelector(".founder-identity");
  if (!identity) {
    identity = document.createElement("div");
    identity.className = "founder-identity";
    nav.before(identity);
  }
  identity.innerHTML = "<strong>Founder</strong><span>Executive Office</span>";
  nav.innerHTML = FOUNDER_NAVIGATION.map(([heading,items]) =>
    '<div class="nav-section-label">' + escapeHtml(heading) + '</div>' +
    items.map(([view,label]) => '<button class="nav-item" type="button" data-view="' + escapeHtml(view) + '"><span aria-hidden="true">' + (FOUNDER_NAV_ICONS[view] || "•") + '</span>' + escapeHtml(label) + '</button>').join("")
  ).join("");
  nav.querySelectorAll("[data-view]").forEach(item => item.classList.toggle("active",item.dataset.view === currentView));
}
function founderRelatedNavigation(name) {
  const group = FOUNDER_NAVIGATION.find(([,items]) => items.some(([viewId]) => viewId === name));
  const related = (group?.[1] || []).filter(([viewId]) => viewId !== name && viewId !== "sign-out").slice(0,4);
  if (!related.length) return "";
  return '<nav class="role-page-shortcuts" aria-label="Related Founder Office pages"><span class="eyebrow">RELATED FOUNDER OFFICE PAGES</span>' +
    related.map(([viewId,label]) => '<button type="button" class="role-page-shortcut" data-view="' + escapeHtml(viewId) + '">' + escapeHtml(label) + '<span aria-hidden="true">↗</span></button>').join("") +
    '</nav>';
}
function ensureFounderModuleView(name) {
  const config = FOUNDER_MODULES[name];
  if (!config) return null;
  let view = $("view-" + name);
  if (view) return view;
  const host = document.querySelector(".content-area");
  if (!host) return null;
  view = document.createElement("section");
  view.className = "view";
  view.id = "view-" + name;
  if (name === "founder-inbox") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">FOUNDER COMMUNICATION</div><h1>New Member Inbox</h1><p class="muted">Private conversations with pending applicants. Only the Founder and the applicant can access each conversation.</p></div><div class="founder-inbox-layout"><aside class="surface founder-inbox-list"><div class="module-toolbar founder-inbox-toolbar"><div><h2>Applicant messages</h2><p class="muted" id="founderInboxUnreadCount">Live inbox · waiting for messages</p></div><button class="table-action" id="refreshFounderInbox" type="button">Refresh</button></div><div id="founderInboxConversations" class="role-workbench-list"><div class="empty-state">Loading applicant conversations…</div></div></aside><section class="surface founder-inbox-thread"><header><span class="eyebrow" id="founderInboxApplicantStatus">SELECT A CONVERSATION</span><h2 id="founderInboxApplicantName">New Member</h2><p class="muted" id="founderInboxApplicantEmail">Choose an applicant to read and reply.</p></header><div id="founderInboxMessages" class="founder-inbox-messages"><div class="empty-state">No conversation selected.</div></div><form id="founderInboxReplyForm" class="founder-inbox-reply" hidden><textarea id="founderInboxReply" rows="3" maxlength="3000" required placeholder="Write a reply to this applicant…"></textarea><button class="primary-link" id="founderInboxSend" type="submit">Send reply</button></form></section></div>';
    host.append(view);
    return view;
  }
  if (name === "organisation-chart") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">FOUNDER EXECUTIVE OFFICE</div><h1>Organisation Chart</h1><p class="muted">A live view of the MIG group, its registered business units, departments and current leadership assignments. Reporting lines appear only where the underlying records support them.</p></div>' + founderRelatedNavigation(name) + '<div class="role-workbench-grid"><article class="surface role-workbench-panel"><span class="eyebrow">BUSINESS UNITS</span><h2 id="orgChartBusinessCount">—</h2></article><article class="surface role-workbench-panel"><span class="eyebrow">DEPARTMENTS</span><h2 id="orgChartDepartmentCount">—</h2></article><article class="surface role-workbench-panel"><span class="eyebrow">ACTIVE LEADERS</span><h2 id="orgChartLeaderCount">—</h2></article></div><section class="surface role-workbench-panel"><div class="module-toolbar"><h2>MIG Group</h2><span class="muted">Parent organisation</span></div><div id="orgChartBusinessUnits" class="role-workbench-list"><div class="empty-state">Loading business units…</div></div></section><section class="surface role-workbench-panel"><div class="module-toolbar"><h2>Corporate Departments</h2><button class="primary-link" type="button" data-view="organisation">Manage departments</button></div><div id="orgChartDepartments" class="role-workbench-list"><div class="empty-state">Loading departments…</div></div></section><section class="surface role-workbench-panel"><div class="module-toolbar"><h2>Leadership Directory</h2><button class="primary-link" type="button" data-view="founder">Manage membership</button></div><div id="orgChartLeaders" class="role-workbench-list"><div class="empty-state">Loading leadership assignments…</div></div></section><section class="surface role-workbench-panel"><div class="module-toolbar"><h2>Current reporting tree</h2><span class="muted">Verified active appointments only</span></div><div id="orgChartReportingTree" class="role-workbench-list"><div class="empty-state">Loading current reporting lines…</div></div></section><p class="muted">This chart reflects saved MIG records. A department director is identified by an active member profile with the Department Director role and matching department assignment. It does not assume that a business unit owns a department unless that relationship is explicitly recorded.</p>';
    host.append(view);
    return view;
  }
  if (name === "financial-overview") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">FOUNDER EXECUTIVE OFFICE</div><h1>Financial Overview</h1><p class="muted">Live totals from MIG Finance Manager transaction and budget registers. These are recorded entries, not bank balances or audited accounts.</p></div>' + founderRelatedNavigation(name) + '<div class="role-workbench-grid"><article class="surface role-workbench-panel"><span class="eyebrow">RECORDED INCOME</span><h2 id="founderFinanceIncome">Loading…</h2></article><article class="surface role-workbench-panel"><span class="eyebrow">RECORDED EXPENDITURE</span><h2 id="founderFinanceExpenditure">Loading…</h2></article><article class="surface role-workbench-panel"><span class="eyebrow">RECORDED BUDGETS</span><h2 id="founderFinanceBudgets">Loading…</h2></article></div><section class="surface role-workbench-panel"><h2>Recent transactions</h2><div id="founderFinanceRecent" class="role-workbench-list"><div class="empty-state">Loading finance records…</div></div></section><section class="surface role-workbench-panel"><h2>Budget allocations</h2><div id="founderFinanceBudgetList" class="role-workbench-list"><div class="empty-state">Loading budget records…</div></div></section>';
    host.append(view);
    return view;
  }
  const recordForm = name === "subsidiaries"
    ? '<form class="surface module-form founder-record-form" data-founder-record-form="subsidiaries">' +
      '<h2>Register a subsidiary or business unit</h2><label for="subsidiaryName">Business unit name</label><input id="subsidiaryName" name="title" maxlength="120" required>' +
      '<label for="subsidiarySummary">Purpose and activities</label><textarea id="subsidiarySummary" name="summary" maxlength="2000" rows="3" required></textarea>' +
      '<label for="subsidiaryWebsite">Official website (optional)</label><input id="subsidiaryWebsite" name="website" type="url" maxlength="500" placeholder="https://…">' +
      '<label for="subsidiaryStatus">Operating status</label><select id="subsidiaryStatus" name="status"><option value="planning">Planning</option><option value="active">Active</option><option value="paused">Paused</option><option value="closed">Closed</option></select>' +
      '<button class="primary-link" type="submit">Register business unit</button></form>'
    : name === "leadership-directory"
      ? '<form class="surface module-form founder-record-form" data-founder-record-form="leadership-directory">' +
        '<h2>Record a leadership appointment</h2><p class="muted">Formal appointments are governance records. For a Department Director appointment, you can optionally activate the matching platform role and department access in the same trusted transaction.</p>' +
        '<label for="leadershipMember">Appointed member</label><select id="leadershipMember" name="memberUid" required><option value="">Loading active members…</option></select>' +
        '<label for="leadershipTitle">Appointment title</label><input id="leadershipTitle" name="title" maxlength="120" placeholder="e.g. Director of Operations" required>' +
        '<label for="leadershipDepartment">Department (optional)</label><select id="leadershipDepartment" name="departmentId"><option value="">Group-wide / no department</option></select>' +
         '<label class="checkbox-row"><input id="leadershipGrantDirectorAccess" name="grantDirectorAccess" type="checkbox"> Activate Department Director platform access for this member</label><p class="muted">When selected, the appointment, Director role, department assignment and audit event are saved together. The member’s previous role and department are retained for safe revocation.</p>' +
        '<label for="leadershipBusinessUnit">Business unit (optional)</label><select id="leadershipBusinessUnit" name="businessUnitId"><option value="">Modern Innovation Group</option></select>' +
        '<label for="leadershipReportsTo">Reports to (optional)</label><select id="leadershipReportsTo" name="reportsToUid"><option value="">No reporting line recorded</option></select>' +
        '<label for="leadershipSummary">Responsibilities and mandate</label><textarea id="leadershipSummary" name="summary" maxlength="3000" rows="4" required></textarea>' +
        '<button class="primary-link" type="submit">Save leadership appointment</button></form>'
      : ["audit-logs","all-tasks"].includes(name) ? "" :
      '<form class="surface module-form founder-record-form" data-founder-record-form="' + escapeHtml(name) + '">' +
      '<h2>Add a record</h2><label>Title</label><input name="title" maxlength="140" required><label>Details / summary</label><textarea name="summary" maxlength="3000" rows="4" required></textarea>' +
      '<label>Status</label><select name="status"><option value="active">Active</option><option value="draft">Draft</option><option value="under_review">Under review</option><option value="approved">Approved</option><option value="completed">Completed</option></select>' +
      '<button class="primary-link" type="submit">Save to MIG records</button></form>';
  view.innerHTML = '<div class="page-heading"><div class="eyebrow">FOUNDER EXECUTIVE OFFICE</div><h1>' + escapeHtml(config.title) + '</h1><p class="muted">' + escapeHtml(config.description) + '</p></div>' +
    founderRelatedNavigation(name) +
    recordForm +
    '<div class="module-toolbar"><h2>Saved records</h2><button class="primary-link" type="button" data-refresh-founder-records="' + escapeHtml(name) + '">Refresh</button></div>' +
    '<div class="module-list" data-founder-record-list="' + escapeHtml(name) + '"><div class="surface empty-state">Loading records…</div></div>';
  host.append(view);
  return view;
}
async function loadFounderModuleRecords(name) {
  const config = FOUNDER_MODULES[name];
  const target = document.querySelector('[data-founder-record-list="' + name + '"]');
  if (!config || !db || !isFounder) return;
  if (name === "financial-overview") {
    try {
      const [transactionSnap,budgetSnap] = await Promise.all([
        getDocs(query(collection(db,"financeTransactions"),limit(200))),
        getDocs(query(collection(db,"financeBudgets"),limit(200)))
      ]);
      const transactions = transactionSnap.docs.map(item => ({id:item.id,...item.data()}));
      const budgets = budgetSnap.docs.map(item => ({id:item.id,...item.data()}));
      const income = transactions.filter(item => item.type === "income").reduce((sum,item) => sum + (Number(item.amount)||0),0);
      const expenditure = transactions.filter(item => item.type === "expenditure").reduce((sum,item) => sum + (Number(item.amount)||0),0);
      const amount = value => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(value)||0);
      $("founderFinanceIncome").textContent = amount(income);
      $("founderFinanceExpenditure").textContent = amount(expenditure);
      $("founderFinanceBudgets").textContent = amount(budgets.reduce((sum,item)=>sum+(Number(item.amount)||0),0));
      transactions.sort((a,b)=>String(b.transactionDate||"").localeCompare(String(a.transactionDate||"")));
      $("founderFinanceRecent").innerHTML = transactions.slice(0,8).map(item=>'<article class="role-work-item"><div><h3>'+escapeHtml(item.title||"Untitled transaction")+'</h3><small>'+escapeHtml(item.type||"")+' · '+escapeHtml(item.transactionDate||"No date")+'</small></div><strong>'+escapeHtml(amount(item.amount))+'</strong></article>').join("") || '<div class="empty-state">No transactions have been recorded.</div>';
      $("founderFinanceBudgetList").innerHTML = budgets.sort((a,b)=>String(b.period||"").localeCompare(String(a.period||""))).slice(0,8).map(item=>'<article class="role-work-item"><div><h3>'+escapeHtml(item.title||"Untitled budget")+'</h3><small>'+escapeHtml(item.scope||"")+' · '+escapeHtml(item.period||"")+'</small></div><strong>'+escapeHtml(amount(item.amount))+'</strong></article>').join("") || '<div class="empty-state">No budgets have been recorded.</div>';
    } catch(error) {
      console.error("Founder financial overview unavailable:",error);
      $("founderFinanceIncome").textContent = "Unavailable";
      $("founderFinanceExpenditure").textContent = "Unavailable";
      $("founderFinanceBudgets").textContent = "Unavailable";
      $("founderFinanceRecent").innerHTML = '<div class="empty-state">Finance records could not be loaded. Check Founder read access and Firestore rules.</div>';
      $("founderFinanceBudgetList").innerHTML = '<div class="empty-state">Finance records could not be loaded.</div>';
    }
    return;
  }
  if (!target) return;
  target.innerHTML = '<div class="surface empty-state">Loading live MIG records…</div>';
  try {
    if (name === "leadership-directory") {
      const [memberSnap, departmentSnap, unitSnap, appointmentSnap, auditSnap] = await Promise.all([
        getDocs(query(collection(db,"userProfiles"),limit(200))),
        getDocs(query(collection(db,"departments"),limit(100))),
        getDocs(query(collection(db,"subsidiaries"),limit(100))),
        getDocs(query(collection(db,"records"),where("section","==","leadership_directory"),limit(200))),
        getDocs(query(collection(db,"auditLogs"),limit(200)))
      ]);
      const activeMembers = memberSnap.docs.map(item=>({uid:item.id,...item.data()})).filter(item=>item.status==="active");
      const activeDepartments = departmentSnap.docs.map(item=>({id:item.id,...item.data()})).filter(item=>item.active!==false);
      const units = unitSnap.docs.map(item=>({id:item.id,...item.data()})).filter(item=>item.status!=="closed");
      const memberLabel = item => (item.displayName || item.email || item.uid) + " · " + String(item.role || "member").replaceAll("_"," ");
      const memberOptions = '<option value="">Select an active member</option>' + activeMembers.map(item=>'<option value="'+escapeHtml(item.uid)+'">'+escapeHtml(memberLabel(item))+'</option>').join("");
      const reportsOptions = '<option value="">No reporting line recorded</option>' + activeMembers.map(item=>'<option value="'+escapeHtml(item.uid)+'">'+escapeHtml(memberLabel(item))+'</option>').join("");
      $("leadershipMember").innerHTML = memberOptions;
      $("leadershipReportsTo").innerHTML = reportsOptions;
      $("leadershipDepartment").innerHTML = '<option value="">Group-wide / no department</option>' + activeDepartments.map(item=>'<option value="'+escapeHtml(item.id)+'">'+escapeHtml(item.name||item.title||item.id)+'</option>').join("");
      $("leadershipBusinessUnit").innerHTML = '<option value="">Modern Innovation Group</option>' + units.map(item=>'<option value="'+escapeHtml(item.id)+'">'+escapeHtml(item.name||item.id)+'</option>').join("");
      const names = new Map(activeMembers.map(item=>[item.uid,memberLabel(item)]));
      const deptNames = new Map(activeDepartments.map(item=>[item.id,item.name||item.title||item.id]));
      const unitNames = new Map(units.map(item=>[item.id,item.name||item.id]));
      const rows = appointmentSnap.docs.map(item=>({id:item.id,...item.data()})).sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
      const auditRows = auditSnap.docs.map(item=>({id:item.id,...item.data()}))
        .filter(item=>item.targetType==="leadership_appointment")
        .sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
      const selectOptions = (items, value, label, selected, emptyLabel) =>
        '<option value="">'+escapeHtml(emptyLabel)+'</option>' + items.map(item=>
          '<option value="'+escapeHtml(value(item))+'"'+(value(item)===selected?' selected':'')+'>'+escapeHtml(label(item))+'</option>'
        ).join("");
      const historyFor = id => auditRows.filter(item=>item.targetId===id).map(item=>{
        const beforeTitle=item.before?.title||"";
        const afterTitle=item.after?.title||"";
        const change=beforeTitle && afterTitle && beforeTitle!==afterTitle
          ? "Title: "+beforeTitle+" → "+afterTitle
          : item.action==="leadership.appointment_revoked" ? "Appointment revoked: "+(item.reason||"Reason recorded")
          : item.action==="leadership.department_director_appointed" ? "Formal appointment created and Department Director platform access activated"
          : "Appointment details or reporting scope updated";
        return '<li><strong>'+escapeHtml(item.action||"Governance event")+'</strong><p>'+escapeHtml(change)+'</p><small>'+escapeHtml(item.createdAt?.toDate?.().toLocaleString?.()||"Date unavailable")+' · Actor: '+escapeHtml(item.actorUid||"—")+'</small></li>';
      }).join("");
      target.innerHTML = rows.length ? rows.map(row=>{
        const active=row.status==="active" && row.appointmentType==="formal_leadership";
        const history=historyFor(row.id);
        const reportsOptions=selectOptions(activeMembers,item=>item.uid,memberLabel,row.reportsToUid||"","No reporting line recorded");
        const departmentOptions=selectOptions(activeDepartments,item=>item.id,item=>item.name||item.title||item.id,row.departmentId||"","Group-wide / no department");
        const unitOptions=selectOptions(units,item=>item.id,item=>item.name||item.id,row.businessUnitId||"","Modern Innovation Group");
        const directorAccessNote=row.grantsDirectorAccess ? '<p><strong>Platform access:</strong> Department Director role is linked to this appointment.</p>' : '';
        const amendForm=active ? '<details class="leadership-governance-action"><summary>Amend appointment</summary><form data-leadership-amend-form="'+escapeHtml(row.id)+'">'+(row.grantsDirectorAccess?'<p class="muted">Changing the department here also updates the Director’s department assignment in the same transaction.</p>':'')+'<label>Appointment title</label><input name="title" maxlength="120" required value="'+escapeHtml(row.title||"")+'"><label>Responsibilities and mandate</label><textarea name="summary" maxlength="3000" rows="4" required>'+escapeHtml(row.summary||"")+'</textarea><label>Reports to</label><select name="reportsToUid">'+reportsOptions+'</select><label>Department</label><select name="departmentId">'+departmentOptions+'</select><label>Business unit</label><select name="businessUnitId">'+unitOptions+'</select><button class="primary-link" type="submit">Save amendment</button></form></details>' : "";
        const revokeForm=active ? '<details class="leadership-governance-action"><summary>Revoke appointment</summary><form data-leadership-revoke-form="'+escapeHtml(row.id)+'"><p class="muted">'+(row.grantsDirectorAccess?'Revocation restores the member’s previous role and department, but only if the current Director profile still matches this appointment. The appointment and audit history are preserved.':'Revocation ends this governance appointment and preserves its record and history. It does not change platform permissions.')+'</p><label>Reason for revocation</label><textarea name="reason" minlength="10" maxlength="1000" rows="3" required></textarea><button class="primary-link" type="submit">Confirm revocation</button></form></details>' : "";
        return '<article class="surface operation-card"><div class="operation-meta"><span>'+escapeHtml(String(row.status||"active").replaceAll("_"," "))+'</span><span>'+escapeHtml(row.updatedAt?.toDate?.().toLocaleString?.()||"Date unavailable")+'</span></div><h3>'+escapeHtml(row.title||"Leadership appointment")+'</h3><p><strong>Appointee:</strong> '+escapeHtml(names.get(row.memberUid)||"Member profile unavailable")+'</p><p><strong>Scope:</strong> '+escapeHtml(row.departmentId?deptNames.get(row.departmentId)||"Department unavailable":"Group-wide")+' · '+escapeHtml(row.businessUnitId?unitNames.get(row.businessUnitId)||"Business unit unavailable":"Modern Innovation Group")+'</p><p><strong>Reports to:</strong> '+escapeHtml(row.reportsToUid?names.get(row.reportsToUid)||"Member profile unavailable":"Not recorded")+'</p><p>'+escapeHtml(row.summary||"")+'</p>'+directorAccessNote+amendForm+revokeForm+'<details class="leadership-governance-history"><summary>Audit history ('+auditRows.filter(item=>item.targetId===row.id).length+')</summary>'+(history?'<ol>'+history+'</ol>':'<p class="muted">No amendments or revocations have been recorded for this appointment.</p>')+'</details></article>';
      }).join("") : '<div class="surface empty-state"><h3>No leadership appointments recorded</h3><p>Use the form above to record verified appointments. No sample leadership structure is inserted.</p></div>';
      return;
    }
    if (name === "organisation-chart") {
      const [businessSnap,departmentSnap,profileSnap,appointmentSnap] = await Promise.all([
        getDocs(query(collection(db,"subsidiaries"),limit(100))),
        getDocs(query(collection(db,"departments"),limit(100))),
        getDocs(query(collection(db,"userProfiles"),limit(200))),
        getDocs(query(collection(db,"records"),where("section","==","leadership_directory"),limit(200)))
      ]);
      const businessUnits = businessSnap.docs.map(item => ({id:item.id,...item.data()})).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||"")));
      const departmentRows = departmentSnap.docs.map(item => ({id:item.id,...item.data()})).sort((a,b)=>String(a.name||a.title||"").localeCompare(String(b.name||b.title||"")));
      const activeProfiles = profileSnap.docs.map(item => ({uid:item.id,...item.data()})).filter(item=>item.status==="active");
      const leaders = activeProfiles.filter(item=>["department_director","project_manager","hr_manager","finance_manager"].includes(item.role));
      const directorFor = departmentId => activeProfiles.filter(item=>item.role==="department_director" && item.departmentId===departmentId);
      $("orgChartBusinessCount").textContent = String(businessUnits.filter(item=>item.status!=="closed").length);
      $("orgChartDepartmentCount").textContent = String(departmentRows.filter(item=>item.active!==false).length);
      $("orgChartLeaderCount").textContent = String(leaders.length);
      $("orgChartBusinessUnits").innerHTML = businessUnits.length ? businessUnits.map(item=>'<article class="role-work-item"><div><h3>'+escapeHtml(item.name||"Unnamed business unit")+'</h3><small>'+escapeHtml(item.status||"planning")+' · MIG Group</small><p>'+escapeHtml(item.summary||"")+'</p></div></article>').join("") : '<div class="empty-state">No business units are registered yet. Use Business Units to register one.</div>';
      $("orgChartDepartments").innerHTML = departmentRows.length ? departmentRows.map(item=>{const directors=directorFor(item.id);return '<article class="role-work-item"><div><h3>'+escapeHtml(item.name||item.title||"Unnamed department")+'</h3><small>'+(item.active===false?"Archived":"Active")+' · '+directors.length+' assigned director'+(directors.length===1?"":"s")+'</small><p>'+escapeHtml(item.summary||"")+'</p>'+(directors.length?directors.map(person=>'<p class="muted">Director: '+escapeHtml(person.displayName||person.email||"MIG member")+'</p>').join(""):'<p class="muted">No active Department Director is assigned.</p>')+'</div></article>';}).join("") : '<div class="empty-state">No departments are registered yet. Create departments from the Departments page.</div>';
      const roleLabels={department_director:"Department Director",project_manager:"Project Manager",hr_manager:"HR Manager",finance_manager:"Finance Manager"};
      $("orgChartLeaders").innerHTML = leaders.length ? leaders.sort((a,b)=>String(a.displayName||"").localeCompare(String(b.displayName||""))).map(person=>{const dept=departmentRows.find(item=>item.id===person.departmentId);return '<article class="role-work-item"><div><h3>'+escapeHtml(person.displayName||"MIG member")+'</h3><small>'+escapeHtml(roleLabels[person.role]||person.role)+' · '+escapeHtml(person.status)+'</small><p class="muted">'+escapeHtml(dept?(dept.name||dept.title):person.departmentId?"Assigned department unavailable":"No department assignment")+'</p></div></article>';}).join("") : '<div class="empty-state">No active leadership assignments are recorded yet.</div>';
      const activeProfileByUid = new Map(activeProfiles.map(person=>[person.uid,person]));
      const appointmentRows = appointmentSnap.docs.map(item=>({id:item.id,...item.data()})).filter(row=>row.status==="active" && row.appointmentType==="formal_leadership" && row.memberUid && activeProfileByUid.has(row.memberUid));
      const appointmentByUid = new Map(appointmentRows.map(row=>[row.memberUid,row]));
      const renderedAppointments = new Set();
      const renderAppointmentNode = (row,path=new Set()) => {
        if (path.has(row.memberUid)) return '<li class="muted">Reporting cycle detected; this branch is not expanded.</li>';
        renderedAppointments.add(row.id);
        const nextPath = new Set(path);
        nextPath.add(row.memberUid);
        const person = activeProfileByUid.get(row.memberUid);
        const manager = row.reportsToUid ? activeProfileByUid.get(row.reportsToUid) : null;
        const managerHasAppointment = row.reportsToUid && appointmentByUid.has(row.reportsToUid);
        const children = appointmentRows.filter(child=>child.reportsToUid===row.memberUid && !nextPath.has(child.memberUid));
        const scopeParts = [];
        if (row.departmentId) scopeParts.push(departmentRows.find(item=>item.id===row.departmentId)?.name || "Department scope");
        if (row.businessUnitId) scopeParts.push(businessUnits.find(item=>item.id===row.businessUnitId)?.name || "Business-unit scope");
        return '<li class="reporting-tree-node"><article class="role-work-item"><div><h3>'+escapeHtml(person?.displayName||"Active MIG member")+'</h3><strong>'+escapeHtml(row.title||"Leadership appointment")+'</strong><p class="muted">'+escapeHtml(scopeParts.join(" · ")||"Group-wide")+'</p><p>'+escapeHtml(row.summary||"")+'</p>'+(row.reportsToUid && !managerHasAppointment ? '<small class="muted">Reports to '+escapeHtml(manager?.displayName||"an active member without a current appointment in this register")+'</small>' : '')+'</div></article>'+(children.length?'<ul>'+children.map(child=>renderAppointmentNode(child,nextPath)).join("")+'</ul>':'')+'</li>';
      };
      const roots = appointmentRows.filter(row=>!row.reportsToUid || !appointmentByUid.has(row.reportsToUid));
      const treeMarkup = roots.map(row=>renderAppointmentNode(row)).join("");
      const unvisited = []; appointmentRows.forEach(row=>{if(!renderedAppointments.has(row.id)) unvisited.push('<li class="reporting-tree-orphan"><p class="muted">This record is part of a legacy or incomplete reporting cycle. It is shown separately so it is not mistaken for a verified reporting branch.</p>'+renderAppointmentNode(row)+'</li>');});
      $("orgChartReportingTree").innerHTML = appointmentRows.length ? '<ul class="reporting-tree">'+treeMarkup+unvisited+'</ul>' : '<div class="empty-state">No active formal appointments are available for the reporting tree. Record appointments in the Leadership Directory first.</div>';
      return;
    }
    if (name === "subsidiaries") {
      const snap = await getDocs(query(collection(db,"subsidiaries"),limit(100)));
      const rows = snap.docs.map(item => ({id:item.id,...item.data()})).sort((a,b) => String(a.name || "").localeCompare(String(b.name || "")));
      target.innerHTML = rows.length ? rows.map(row =>
        '<article class="surface operation-card"><div class="operation-meta"><span>' + escapeHtml(String(row.status || "planning").replaceAll("_"," ")) + '</span><span>Business unit</span></div><h3>' + escapeHtml(row.name || "Unnamed business unit") + '</h3><p>' + escapeHtml(row.summary || "") + '</p>' +
        (row.website ? '<p><a href="' + escapeHtml(row.website) + '" target="_blank" rel="noopener noreferrer">Official website</a></p>' : '') +
        '<p class="muted">Group: ' + escapeHtml(row.parentGroup || "Modern Innovation Group") + '</p></article>'
      ).join("") : '<div class="surface empty-state"><h3>No subsidiaries registered</h3><p>Register an existing or approved MIG business unit above. No sample businesses are inserted.</p></div>';
      return;
    }
    if (name === "audit-logs") {
      const snap = await getDocs(query(collection(db,"auditLogs"),limit(100)));
      const rows = snap.docs.map(item => ({id:item.id,...item.data()})).sort((a,b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      target.innerHTML = rows.length ? rows.map(row => '<article class="surface operation-card"><div class="operation-meta"><span>' + escapeHtml(row.action || "Audit event") + '</span><span>' + escapeHtml(row.createdAt?.toDate?.().toLocaleString?.() || "Date unavailable") + '</span></div><p><strong>Actor:</strong> ' + escapeHtml(row.actorUid || "—") + '</p><p><strong>Target:</strong> ' + escapeHtml(row.targetUid || row.targetId || "—") + '</p></article>').join("") : '<div class="surface empty-state">No audit events are recorded yet.</div>';
      return;
    }
    if (name === "all-tasks") {
      const snap = await getDocs(query(collection(db,"tasks"),limit(100)));
      const rows = snap.docs.map(item => ({id:item.id,...item.data()}));
      target.innerHTML = rows.length ? rows.map(row => '<article class="surface operation-card"><div class="operation-meta"><span>' + escapeHtml(row.status || "open") + '</span><span>Due: ' + escapeHtml(row.dueDate || "Not set") + '</span></div><h3>' + escapeHtml(row.title || "Untitled task") + '</h3><p>' + escapeHtml(row.description || "") + '</p><p class="muted">Assigned accounts: ' + escapeHtml((row.assigneeUids || [row.assigneeUid].filter(Boolean)).join(", ") || "Unassigned") + '</p></article>').join("") : '<div class="surface empty-state">No task records exist yet. Create tasks in the existing Tasks & Calendar workspace.</div>';
      return;
    }
    const snap = await getDocs(query(collection(db,"records"),where("section","==",config.section),limit(100)));
    const rows = snap.docs.map(item => ({id:item.id,...item.data()}));
    rows.sort((a,b) => (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0));
    target.innerHTML = rows.length ? rows.map(row => '<article class="surface operation-card"><div class="operation-meta"><span>' + escapeHtml(String(row.status || "active").replaceAll("_"," ")) + '</span><span>' + escapeHtml(row.updatedAt?.toDate?.().toLocaleString?.() || row.createdAt?.toDate?.().toLocaleString?.() || "Date unavailable") + '</span></div><h3>' + escapeHtml(row.title || "Untitled record") + '</h3><p>' + escapeHtml(row.summary || "") + '</p></article>').join("") : '<div class="surface empty-state"><h3>No records yet</h3><p>Create the first official record using the form above. No sample data is inserted.</p></div>';
  } catch(error) {
    console.error("Founder module records unavailable:",name,error);
    target.innerHTML = '<div class="surface empty-state"><h3>Records could not load</h3><p>' + escapeHtml(error.code || error.message || "Check Firestore access.") + '</p></div>';
  }
}
async function saveFounderModuleRecord(form) {
  const name = form.dataset.founderRecordForm;
  const config = FOUNDER_MODULES[name];
  if (!config || !isFounder || !auth?.currentUser) throw new Error("Founder access is required.");
  const data = new FormData(form);
  const title = String(data.get("title") || "").trim();
  const summary = String(data.get("summary") || "").trim();
  if (!title || !summary) throw new Error("Enter a title and details before saving.");
  if (name === "leadership-directory") {
    const memberUid = String(data.get("memberUid") || "").trim();
    const reportsToUid = String(data.get("reportsToUid") || "").trim();
    const departmentId = String(data.get("departmentId") || "").trim();
    const businessUnitId = String(data.get("businessUnitId") || "").trim();
    if (!memberUid) throw new Error("Select an active member from the verified member directory.");
    const memberSnap = await getDoc(doc(db,"userProfiles",memberUid));
    if (!memberSnap.exists() || memberSnap.data().status!=="active") throw new Error("Select an active member from the verified member directory.");
    if (reportsToUid && reportsToUid===memberUid) throw new Error("A member cannot report to themselves.");
    if (reportsToUid) {
      const managerSnap = await getDoc(doc(db,"userProfiles",reportsToUid));
      if (!managerSnap.exists() || managerSnap.data().status!=="active") throw new Error("The selected reporting manager is not an active member.");
    }
    if (departmentId) {
      const departmentSnap = await getDoc(doc(db,"departments",departmentId));
      if (!departmentSnap.exists() || departmentSnap.data().active===false) throw new Error("Select an active department.");
    }
    if (businessUnitId) {
      const businessUnitSnap = await getDoc(doc(db,"subsidiaries",businessUnitId));
      if (!businessUnitSnap.exists() || businessUnitSnap.data().status==="closed") throw new Error("Select a current business unit.");
    }
    const existing = await getDocs(query(collection(db,"records"),where("section","==","leadership_directory"),limit(200)));
    const existingRows = existing.docs.map(item=>item.data()).sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
    if (existingRows.some(row=>row.memberUid===memberUid && row.status==="active")) throw new Error("This member already has an active leadership appointment. A formal change or revocation workflow is required first.");
    if (data.get("grantDirectorAccess") === "on") {
      if (!departmentId) throw new Error("A Department Director appointment must be assigned to a department.");
      await callMigAdminFunction("createDepartmentDirectorAppointment", { memberUid, title, summary, reportsToUid, departmentId, businessUnitId });
      form.reset();
      showMessage("Department Director appointed. The formal appointment, platform role, department access and audit event were saved together.");
      await loadFounderModuleRecords(name);
      return;
    }
    const chain = new Map();
    existingRows.forEach(row=>{if(row.memberUid && !chain.has(row.memberUid))chain.set(row.memberUid,row.reportsToUid||"");});
    chain.set(memberUid,reportsToUid);
    let cursor=reportsToUid, depth=0;
    while(cursor && depth++<100){if(cursor===memberUid)throw new Error("This reporting line would create a management cycle.");cursor=chain.get(cursor)||"";}
    if(depth>=100) throw new Error("The reporting chain is too deep to validate safely.");
    await addDoc(collection(db,"records"),{
      section:config.section,title,summary,status:"active",memberUid,reportsToUid:reportsToUid||null,
      departmentId:departmentId||null,businessUnitId:businessUnitId||null,
      appointmentType:"formal_leadership",createdBy:auth.currentUser.uid,updatedBy:auth.currentUser.uid,
      createdAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    form.reset(); showMessage("Leadership appointment and reporting relationship recorded. Platform permissions were not changed.");
    await loadFounderModuleRecords(name); return;
  }
  if (name === "subsidiaries") {
    const rawWebsite = String(data.get("website") || "").trim();
    let website = "";
    if (rawWebsite) {
      const parsed = new URL(rawWebsite);
      if (parsed.protocol !== "https:") throw new Error("The official website must use HTTPS.");
      website = parsed.href;
    }
    const status = String(data.get("status") || "planning");
    if (!["planning","active","paused","closed"].includes(status)) throw new Error("Choose a valid business-unit status.");
    await addDoc(collection(db,"subsidiaries"),{name:title,summary,website,status,parentGroup:"Modern Innovation Group",createdBy:auth.currentUser.uid,updatedBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    form.reset(); showMessage("Business unit registered in the MIG group register."); await loadFounderModuleRecords(name); return;
  }

  await addDoc(collection(db,"records"),{
    section:config.section,title,summary,status:String(data.get("status") || "active"),
    createdBy:auth.currentUser.uid,updatedBy:auth.currentUser.uid,
    createdAt:serverTimestamp(),updatedAt:serverTimestamp()
  });
  form.reset();
  showMessage("Record saved to the MIG database.");
  await loadFounderModuleRecords(name);
}

function renderRoleNavigation(role) {
  const nav = $("sidebar")?.querySelector(".nav-list");
  if (!nav) return;
  const groups = ROLE_NAVIGATION[role] || ROLE_NAVIGATION.viewer;
  nav.innerHTML = groups.map(([heading,items]) =>
    '<div class="nav-section-label">' + escapeHtml(heading) + '</div>' +
    items.map(([view,label]) => '<button class="nav-item" type="button" data-view="' + escapeHtml(view) + '"><span aria-hidden="true">' + (ROLE_NAV_ICONS[view] || "•") + '</span>' + escapeHtml(label) + '</button>').join("")
  ).join("");
  const allowed = new Set(groups.flatMap(([,items]) => items.map(([view]) => view)));
  if (!allowed.has(currentView)) setView("overview");
  else nav.querySelectorAll("[data-view]").forEach(item => item.classList.toggle("active", item.dataset.view === currentView));
}
async function callMigAdminFunction(functionName, data) {
  const gateway = String(adminGatewayUrl || "").trim().replace(/\/+$/, "");
  if (!gateway) {
    throw new Error("The MIG admin gateway URL has not been configured.");
  }
  if (!auth?.currentUser) throw new Error("Sign in again before performing this action.");
  const token = await auth.currentUser.getIdToken();
  const response = await fetch(gateway + "/api/admin/" + encodeURIComponent(functionName), {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ data })
  });
  let payload = {};
  try { payload = await response.json(); } catch { /* handled below */ }
  if (!response.ok) {
    throw new Error(payload.message || payload.error || "The secure MIG backend rejected the request.");
  }
  return payload.result ?? payload.data ?? payload;
}

function showMessage(message) {
  const toast = $("message");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3200);
}

const ROLE_PAGE_PURPOSES = {
  "organisation-overview":"A high-level view of the organisation's structure, current activity and operational state.",
  "activity-monitor":"A chronological view of administrative activity available to this account.",
  "members-directory":"A role-scoped directory of MIG members and their approved membership information.",
  "membership-approvals":"Review membership applications and their current decision status. Final membership authority remains Founder-controlled.",
  "role-management":"Review role assignments within the permissions granted to this account. Privileged access remains Founder-controlled.",
  "department-assignments":"Review which approved members are assigned to departments.",
  "task-monitoring":"Monitor task status, ownership and due dates within your administrative scope.",
  "organisation-records":"Access formal organisation records relevant to administration and governance.",
  "department-information":"Review the purpose, scope and operating information for your assigned department.",
  "department-objectives":"Review the objectives and measures established for your assigned department.",
  "department-members":"Review members assigned to your department.",
  "member-performance":"Review work updates and performance information available to your department.",
  "team-directory":"Find the people assigned to your department or project team.",
  "department-projects":"Review projects connected to your department.",
  "department-reviews":"Review milestone completion requests and record project decisions for your assigned department.",
  "create-project":"Prepare a project proposal with its purpose, scope and intended team.",
  "project-assignments":"Review project responsibilities and member assignments.",
  "project-progress":"Review delivery progress, status and outstanding work for departmental projects.",
  "department-tasks":"Review tasks associated with your department.",
  "task-assignments":"Review task ownership and assignment coverage.",
  "calendar-meetings":"Coordinate departmental meetings, dates and upcoming activities.",
  "resource-requests":"Record and review requests for resources needed by your department.",
  "department-reports":"Review reports submitted for your department.",
  "performance-analytics":"Review departmental progress indicators and performance trends.",
  "submit-report":"Prepare a structured update for the appropriate organisational leadership.",
  "my-projects":"Review projects assigned to or led by your account.",
  "project-details":"Review the scope, status, objectives and key information for a selected project.",
  "project-team":"Review contributors and responsibilities within a project team.",
  "responsibilities":"Clarify your assigned responsibilities and expected project contributions.",
  "task-board":"Review project tasks by their current delivery status.",
  "create-task":"Prepare a task with a clear description, owner and due date.",
  "assign-tasks":"Coordinate task ownership across the authorised project team.",
  "task-progress":"Review the progress and blockers reported against project tasks.",
  "milestones":"Review project milestones, target dates and completion status.",
  "project-timeline":"Review the sequence of project activities and key dates.",
  "project-documents":"Access documents and reference material associated with your project.",
  "risks-issues":"Record and review project risks, blockers and issues requiring attention.",
  "progress-reports":"Review project progress updates and delivery reports.",
  "project-performance":"Review project delivery against its agreed objectives.",
  "workforce-overview":"Review workforce totals and membership status information available to HR.",
  "member-profiles":"Review authorised member profile information.",
  "membership-records":"Review membership history and supporting records available to HR.",
  "applications":"Review recruitment applications submitted to MIG.",
  "recruitment-pipeline":"Track recruitment stages and candidate progress.",
  "interview-records":"Maintain interview schedules, outcomes and authorised notes.",
  "onboarding":"Coordinate onboarding steps for newly approved members.",
  "training-development":"Coordinate learning activities and professional development.",
  "performance-reviews":"Organise performance review cycles and their recorded outcomes.",
  "staff-development-plans":"Maintain development objectives and agreed learning plans.",
  "attendance-records":"Review attendance information available to HR.",
  "leave-requests":"Submit your own leave request or review leave requests as an authorised HR Manager.",
  "employee-concerns":"Handle employee concerns through appropriately restricted HR processes.",
  "workforce-reports":"Prepare workforce summaries and HR operational reports.",
  "membership-statistics":"Review membership totals and status breakdowns.",
  "financial-summary":"Review authorised financial summary information.",
  "organisation-budget":"Review the organisation-wide budget and its approved allocations.",
  "department-budgets":"Review budget allocations and requests by department.",
  "project-budgets":"Review approved budgets and financial allocations for projects.",
  "income-records":"Review recorded income entries and their supporting references.",
  "expenditure-records":"Review expenditure entries and their supporting references.",
  "transaction-register":"Review the organisation's recorded financial transactions.",
  "budget-requests":"Review requests for new or adjusted budget allocations.",
  "expenditure-requests":"Review expenditure requests and supporting documentation.",
  "pending-approvals":"Review financial items awaiting an authorised decision.",
  "financial-forecasts":"Prepare forward-looking financial estimates based on approved information.",
  "financial-planning":"Coordinate financial plans and proposed allocations.",
  "financial-controls":"Review financial control procedures and delegated limits.",
  "financial-statements":"Prepare and review formal financial statements.",
  "monthly-reports":"Review monthly financial reporting periods.",
  "annual-reports":"Review annual financial reporting and summaries.",
  "my-tasks":"Review tasks assigned directly to your account.",
  "my-deadlines":"Review upcoming due dates and time-sensitive responsibilities.",
  "my-department":"Review your department and its published information.",
  "department-announcements":"Read announcements relevant to your department.",
  "meetings":"Review meetings and collaboration schedules shared with your account.",
  "learning-materials":"Access learning materials made available to MIG members.",
  "notifications":"Review updates and notifications relevant to your account."
};

const ROLE_PAGE_EXPERIENCES = {
  "admin:work-hub": {eyebrow:"DAILY OPERATIONS",title:"My work hub",description:"A single place to review the work, projects, schedule and shared resources available to your administrator account.",steps:["Review open tasks and delivery priorities","Check active projects and upcoming organisation events","Open team communication or shared documents when coordination is needed"],panelTitle:"Your work at MIG"},
  "department_director:work-hub": {eyebrow:"DAILY OPERATIONS",title:"Department work hub",description:"A single place to review your assigned work, department projects, schedule and shared resources.",steps:["Review tasks assigned to you and their due dates","Check projects linked to your department","Use team communication to coordinate follow-up"],panelTitle:"Your department work"},
  "project_manager:work-hub": {eyebrow:"DELIVERY OPERATIONS",title:"Project work hub",description:"A single place to review project tasks, your assigned projects, upcoming events and shared resources.",steps:["Review tasks in projects where you are an approved project manager","Check task ownership, status and due dates","Open the Task Centre to create and manage project work"],panelTitle:"Your delivery work"},
  "hr_manager:work-hub": {eyebrow:"PEOPLE OPERATIONS",title:"HR work hub",description:"A daily workspace for your assigned work, staff schedule, published resources and people operations.",steps:["Review tasks assigned to you","Check upcoming organisation events","Open the Leave Register for employee requests"],panelTitle:"Your HR work"},
  "finance_manager:work-hub": {eyebrow:"FINANCE OPERATIONS",title:"Finance work hub",description:"A daily workspace for your assigned work, organisation schedule, shared resources and finance registers.",steps:["Review tasks assigned to you","Check upcoming organisation events","Open Transactions and Budgets for finance records"],panelTitle:"Your finance work"},
  "employee:work-hub": {eyebrow:"MY DAILY WORK",title:"My work hub",description:"Start here to see what has been assigned to you, what is due next and where your projects stand.",steps:["Review assigned tasks and update your progress","Check due dates and upcoming organisation events","Open your projects, team chat and shared resources"],panelTitle:"My tasks and priorities"},
  "viewer:work-hub": {eyebrow:"MIG MEMBER HUB",title:"My MIG hub",description:"A personal starting point for published resources, organisation events and any work explicitly assigned to your account.",steps:["Review any tasks assigned to you","Check upcoming organisation events","Browse published MIG resources and announcements"],panelTitle:"Your available MIG work"},
  "project_manager:overview": {eyebrow:"PROJECT CONTROL",title:"Project management dashboard",description:"A portfolio-level view of projects assigned to your account. Open the Task Centre to manage delivery work within an approved project team.",steps:["Review projects where your account is an approved team member","Open project details to inspect scope and status","Use the Task Centre to create and follow up project tasks"],panelTitle:"Your active project portfolio"},
  "employee:overview": {eyebrow:"PERSONAL WORKSPACE",title:"My work dashboard",description:"A practical overview of tasks assigned to you. Use My Deadlines to focus on dated responsibilities and My Projects to review team participation.",steps:["Review your assigned tasks and current progress","Check My Deadlines for upcoming due dates","Open My Projects to review your project assignments"],panelTitle:"My assigned work"},
  "viewer:overview": {eyebrow:"MIG INFORMATION",title:"MIG information overview",description:"A read-only starting point for approved organisational information, published resources and announcements.",steps:["Review organisational information available to your account","Read current published announcements","Open the shared resource library for reference materials"],panelTitle:"Published organisation resources"},
  "department_director:department-information": {eyebrow:"DEPARTMENT PROFILE",title:"Department profile",description:"Review the approved purpose, scope and operating details of your assigned department.",steps:["Confirm the department identity and published purpose","Review the department's linked projects and responsibilities","Raise changes through the authorised organisation administrator"],panelTitle:"Your department record"},
  "department_director:department-members": {eyebrow:"TEAM DIRECTORY",title:"Department membership",description:"Review the membership information available within your department access.",steps:["Check the department assignment on your profile","Use approved team information to coordinate work","Request a scoped directory workflow if member-level records are unavailable"],panelTitle:"Department membership access"},
  "department_director:department-projects": {eyebrow:"DEPARTMENT PORTFOLIO",title:"Projects linked to your department",description:"Review project records explicitly linked to your assigned department.",steps:["Review each linked project's status and scope","Identify delivery items requiring departmental coordination","Escalate changes to project ownership or team membership"],panelTitle:"Department project register"},
  "department_director:department-reviews": {eyebrow:"PROJECT GOVERNANCE",title:"Department project reviews",description:"Review completed milestones submitted by Project Managers for projects assigned to your department.",steps:["Read the milestone and its acceptance notes","Check the Project Manager's review request and evidence summary","Approve or reject with a clear decision note"],panelTitle:"Pending milestone reviews"},
  "department_director:department-tasks": {eyebrow:"DEPARTMENT DELIVERY",title:"Department task visibility",description:"Review task records available to your account and identify work requiring follow-up.",steps:["Review tasks currently visible to your account","Check task ownership, progress and due dates","Request department-scoped task access for wider oversight"],panelTitle:"Tasks available to your account"},
  "department_director:resources": {eyebrow:"DEPARTMENT KNOWLEDGE",title:"Department resources",description:"Access published resources and reference material shared with MIG members.",steps:["Review available published materials","Open the approved reference relevant to your work","Use the communication channel for missing resources"],panelTitle:"Published department materials"},
  "project_manager:my-projects": {eyebrow:"PROJECT PORTFOLIO",title:"Projects assigned to you",description:"Review projects where your account is recorded as a team member.",steps:["Review each assigned project's scope and status","Open project details to inspect its saved record","Use the Task Centre for project-scoped delivery work"],panelTitle:"Your assigned projects"},
  "project_manager:project-details": {eyebrow:"PROJECT RECORD",title:"Project scope and status",description:"Inspect the saved details of a project assigned to your account.",steps:["Select one of your assigned projects","Review objectives, ownership, status and dates","Escalate changes to project scope through authorised leadership"],panelTitle:"Selected project record"},
  "project_manager:project-team": {eyebrow:"TEAM ROSTER",title:"Project team",description:"Review the recorded contributors for a project where you are an assigned team member.",steps:["Select an assigned project","Review the saved project roster","Request team membership changes through the Founder-controlled process"],panelTitle:"Recorded project contributors"},
  "project_manager:task-centre": {eyebrow:"DELIVERY CONTROL",title:"Project task centre",description:"Create and manage tasks only within projects where your account is on the approved team.",steps:["Select an assigned project","Create a task with a clear owner and due date","Review task progress and follow up with assignees"],panelTitle:"Project task register"},
  "hr_manager:overview": {eyebrow:"PEOPLE OPERATIONS",title:"HR management dashboard",description:"A workforce snapshot for authorised HR access, with a direct route to the Leave Register for employee requests.",steps:["Review workforce totals and membership status","Check the role distribution and recent profile activity","Open the Leave Register to review employee requests"],panelTitle:"Workforce status"},
  "hr_manager:workforce-overview": {eyebrow:"PEOPLE ANALYTICS",title:"Workforce overview",description:"Review workforce totals and membership status information available to HR.",steps:["Review total, active, pending and suspended profiles","Compare the role distribution","Use the Leave Register for employee leave requests"],panelTitle:"Workforce snapshot"},
  "hr_manager:leave-requests": {eyebrow:"STAFF SERVICES",title:"Leave register",description:"Review leave requests submitted by MIG employees and record decisions permitted by the HR workflow.",steps:["Review each pending request and its dates","Consider the request details supplied by the employee","Record an approved or rejected decision through the available control"],panelTitle:"Leave request register"},
  "finance_manager:overview": {eyebrow:"FINANCIAL CONTROL",title:"Finance dashboard",description:"A summary of recorded income, expenditure and budget allocations. These are MIG records, not bank balances or audited accounts.",steps:["Review recorded income and expenditure totals","Compare recorded budget allocations","Open Transactions or Budgets to inspect the underlying registers"],panelTitle:"Financial position from recorded entries"},
  "finance_manager:transaction-register": {eyebrow:"FINANCIAL RECORDS",title:"Transaction register",description:"Record and review income and expenditure entries stored in the MIG finance register.",steps:["Enter the transaction type and description","Record the amount, date and supporting reference","Review the saved entry in the transaction register"],panelTitle:"Recorded transactions"},
  "finance_manager:organisation-budget": {eyebrow:"BUDGET CONTROL",title:"Budget allocations",description:"Record and review organisation, department and project budget allocations.",steps:["Define the budget scope and reporting period","Record the approved allocation and notes","Review the saved allocation in the budget register"],panelTitle:"Budget allocation register"},
  "employee:my-tasks": {eyebrow:"PERSONAL DELIVERY",title:"My assigned tasks",description:"Review tasks assigned directly to your account and update your own progress.",steps:["Review each assigned task and its description","Check the due date and current status","Save progress updates or report blockers"],panelTitle:"Your task list"},
  "employee:my-projects": {eyebrow:"PROJECT PARTICIPATION",title:"My project assignments",description:"Review projects that include your account as an approved team member.",steps:["Review the project scope and current status","Identify your contribution within the project","Use the team communication channel when coordination is needed"],panelTitle:"Projects you belong to"},
  "employee:my-deadlines": {eyebrow:"DEADLINE TRACKER",title:"Upcoming task deadlines",description:"Focus on assigned tasks with a recorded due date, including overdue and due-today work.",steps:["Review dated tasks in due-date order","Prioritise overdue and upcoming responsibilities","Update task progress from My Tasks"],panelTitle:"Dated assignments"},
  "employee:my-department": {eyebrow:"ORGANISATION",title:"My department",description:"Review the department currently associated with your MIG member profile.",steps:["Confirm your department assignment","Review the department's published purpose","Contact your department lead if the assignment is incorrect"],panelTitle:"Your department record"},
  "employee:leave-requests": {eyebrow:"STAFF SERVICES",title:"My leave requests",description:"Submit a leave request and follow its status. Your account can access only requests you submitted.",steps:["Choose the leave type and requested dates","Provide a concise reason for the request","Track the decision in your personal leave register"],panelTitle:"Your leave history"},
  "employee:resources": {eyebrow:"LEARNING & REFERENCE",title:"Organisation resources",description:"Find published learning materials and shared reference documents available to MIG members.",steps:["Browse available published resources","Open the reference material relevant to your assignment","Ask your department lead about missing materials"],panelTitle:"Shared learning materials"},
  "viewer:organisation": {eyebrow:"ORGANISATION DIRECTORY",title:"MIG organisation information",description:"Review the organisation information your account is authorised to access.",steps:["Review available department information","Use published organisational descriptions as reference","Request additional access through the appropriate lead"],panelTitle:"Available organisation records"},
  "viewer:resources": {eyebrow:"PUBLISHED LIBRARY",title:"Shared resources",description:"Read published documents and learning materials made available to your account.",steps:["Review the published material list","Open an approved resource link","Use the relevant MIG contact for access questions"],panelTitle:"Published resources"},

  "admin:overview": {eyebrow:"ADMINISTRATIVE CONTROL",title:"Administrator overview",description:"A delegated operations dashboard for reviewing the organisation directory and project register without exercising Founder-only authority.",steps:["Review the department and project registers","Check operational announcements and internal communication","Escalate membership authority and privileged changes to the Founder"],panelTitle:"Organisation operations"},
  "admin:departments": {eyebrow:"ORGANISATION STRUCTURE",title:"Department register",description:"Review the approved departments and their published organisational information.",steps:["Review department names and descriptions","Open a department record to understand its remit","Route structural changes through the Founder-controlled process"],panelTitle:"Approved departments"},
  "admin:projects": {eyebrow:"DELIVERY PORTFOLIO",title:"Project register",description:"Review project records and their recorded status across the organisation.",steps:["Review project titles, status and ownership","Identify records that require operational follow-up","Keep project creation and membership changes within the authorised workflow"],panelTitle:"Organisation projects"},
  "admin:resources": {eyebrow:"KNOWLEDGE LIBRARY",title:"Resource library",description:"Review shared resources available to the Administrator role.",steps:["Browse published documents and materials","Check that a resource is relevant to the organisation","Escalate changes to official records through the proper authority"],panelTitle:"Published resources"},
  "admin:announcements": {eyebrow:"ORGANISATION COMMUNICATION",title:"Announcements",description:"Read and manage the organisation updates available to your delegated administrator access.",steps:["Review the latest published updates","Check the audience and relevance of each notice","Use the approved announcement workflow for authorised publishing"],panelTitle:"Organisation updates"},
  "admin:chat": {eyebrow:"INTERNAL COMMUNICATION",title:"Administrator communications",description:"Coordinate operational matters through MIG's internal communication workspace.",steps:["Review your available conversations","Keep messages relevant to authorised MIG work","Avoid sharing sensitive records outside approved channels"],panelTitle:"Your conversations"},
  "department_director:overview": {eyebrow:"DEPARTMENT LEADERSHIP",title:"Department operations dashboard",description:"A focused view of your assigned department, linked projects and the delivery information currently available to your account.",steps:["Confirm your department profile and objectives","Review projects linked to your department","Check task visibility and coordinate follow-up with project leads"],panelTitle:"Department delivery overview"},
  "project_manager:chat": {eyebrow:"PROJECT COLLABORATION",title:"Project team communication",description:"Coordinate delivery conversations with the people and groups available to your account.",steps:["Review project-related conversations","Share concise delivery updates and blockers","Keep decisions and assignments recorded in the approved project workflow"],panelTitle:"Project conversations"},
  "employee:chat": {eyebrow:"TEAM COLLABORATION",title:"Internal communications",description:"Use approved MIG communication channels to coordinate assigned work and ask for clarification.",steps:["Review conversations relevant to your work","Share progress updates with the appropriate team","Keep confidential information within authorised channels"],panelTitle:"Your conversations"},
  "viewer:announcements": {eyebrow:"PUBLISHED UPDATES",title:"MIG announcements",description:"Read organisation announcements published for your read-only access level.",steps:["Review current organisation updates","Check dates and intended audiences","Contact the appropriate MIG lead if you need clarification"],panelTitle:"Published announcements"},
  "admin:announcements": {eyebrow:"ADMINISTRATIVE COMMUNICATION",title:"Organisation announcements",description:"Review the official notices available to administrators, check their audience and publication status, and route any corrections through the authorised publishing process.",steps:["Review notices and their publication dates","Check which MIG audience each notice addresses","Use only the announcement controls available to your administrator permissions"],panelTitle:"Official organisation notices"},
  "admin:chat": {eyebrow:"ADMINISTRATIVE COORDINATION",title:"Internal communications",description:"Coordinate platform and organisation operations with conversations available to your administrator account. This page is for communication, not membership approval or privileged access changes.",steps:["Open the relevant operational conversation","Share concise updates and supporting context","Escalate privileged decisions to the Founder"],panelTitle:"Administrator conversations"},
  "department_director:overview": {eyebrow:"DEPARTMENT LEADERSHIP",title:"Department operations dashboard",description:"Start here to review your department identity, its linked project portfolio and the delivery information available within your department permissions.",steps:["Confirm the department assigned to your profile","Review projects explicitly linked to that department","Open Department Tasks for the task records available to your account"],panelTitle:"Department operations snapshot"},
  "project_manager:chat": {eyebrow:"PROJECT COLLABORATION",title:"Project team communication",description:"Coordinate project delivery with the conversations available to your account. Use this space for progress updates, questions and blockers; record assignments in the Task Centre.",steps:["Open a conversation relevant to an assigned project","Share progress, decisions and delivery blockers","Record actionable work in the Task Centre"],panelTitle:"Project conversations"},
  "employee:chat": {eyebrow:"TEAM COLLABORATION",title:"Internal communications",description:"Communicate with colleagues through the conversations available to your employee account. Use this page to ask work questions and share progress without exposing confidential information.",steps:["Review conversations available to your account","Share a concise update or ask the relevant colleague for clarification","Update the assigned task itself in My Tasks"],panelTitle:"Your team conversations"},
  "viewer:announcements": {eyebrow:"PUBLISHED UPDATES",title:"MIG announcements",description:"Read official organisation notices published for audiences that include your read-only account. You cannot edit or publish announcements from this workspace.",steps:["Review the published notice and its date","Check whether the notice applies to your audience","Contact the appropriate MIG lead if clarification is needed"],panelTitle:"Published announcements"}
};

function ensureRolePageView(name) {
  // Reuse the role-specific page for this navigation item. Generic shell pages
  // (for example the global Projects or Resources page) must not swallow a
  // role's own navigation destination.
  const roleViewId = "view-role-" + currentRole + "-" + name;
  const existingRoleView = document.getElementById(roleViewId);
  if (existingRoleView) return existingRoleView;
  // Every operational role owns its Overview, account and communication pages.
  // Adopt the existing fully wired sections instead of cloning controls; this
  // preserves existing DOM IDs, event listeners and Firebase workflows.
  const roleOwnedLegacyViews = new Set(["overview","work-hub","profile","settings","chat","announcements"]);
  const adminLegacyViewIds = currentRole === "admin"
    ? {departments:"view-organisation",projects:"view-projects",resources:"view-resources"}
    : {};
  const legacyViewId = name === "overview" ? "view-my-workspace"
    : name === "work-hub" ? "view-work-hub"
    : adminLegacyViewIds[name] || (roleOwnedLegacyViews.has(name) ? "view-" + name : "");
  if (legacyViewId || roleOwnedLegacyViews.has(name)) {
    const legacyView = (legacyViewId ? document.getElementById(legacyViewId) : null)
      || document.querySelector('.role-page-view[data-role="' + currentRole + '"][data-role-view="' + name + '"]');
    if (legacyView) {
      legacyView.id = roleViewId;
      legacyView.classList.add("role-page-view");
      legacyView.dataset.roleView = name;
      legacyView.dataset.role = currentRole;
      const roleLabels = {
        admin:"Administrator", department_director:"Department Director",
        project_manager:"Project Manager", hr_manager:"HR Manager",
        finance_manager:"Finance Manager", employee:"Employee", viewer:"Viewer"
      };
      const roleLabel = roleLabels[currentRole] || "MIG Member";
      const accountPagePurposes = {
        profile: {
          admin:"Review and maintain your own administrator profile details. This page does not grant or change organisation roles.",
          department_director:"Review your own member identity and department association. Ask the Founder or authorised administrator to correct an inaccurate assignment.",
          project_manager:"Review your own member identity and project-management account details. Project membership is managed separately from your profile.",
          hr_manager:"Review your own HR Manager account profile. Personnel records for other members belong in the restricted HR workflows.",
          finance_manager:"Review your own Finance Manager account profile. Financial permissions are controlled separately from personal profile details.",
          employee:"Review your own MIG member details and contact information. Your profile does not expose other employees' private records.",
          viewer:"Review the personal account details associated with your read-only MIG access."
        },
        settings: {
          admin:"Review your account security and sign-in settings. Role grants, suspensions and privileged access remain outside this page.",
          department_director:"Manage your own account security and sign-in preferences. Department membership and permissions cannot be changed here.",
          project_manager:"Manage your own account security and sign-in preferences. Project team assignments are managed separately.",
          hr_manager:"Manage your own account security and sign-in preferences. This page does not expose or alter employee security settings.",
          finance_manager:"Manage your own account security and sign-in preferences. Finance access is governed by your assigned role.",
          employee:"Review your own account security and sign-in settings. Never share your sign-in credentials with colleagues.",
          viewer:"Review your own account security and sign-in settings for read-only access."
        },
        chat: {
          admin:"Coordinate authorised organisation operations through the conversations available to your administrator account.",
          project_manager:"Coordinate delivery with project conversations available to your account. Record task ownership and due dates in the Task Centre.",
          employee:"Communicate with colleagues about assigned work, questions and blockers. Update task progress in My Tasks."
        },
        announcements: {
          admin:"Review organisation notices available to administrators and use only publishing controls granted to your account.",
          viewer:"Read published organisation notices intended for your audience. This is a read-only information page."
        }
      };
      const heading = legacyView.querySelector(".page-heading h1");
      const eyebrow = legacyView.querySelector(".page-heading .eyebrow");
      const purposeText = accountPagePurposes[name]?.[currentRole];
      const purposeNode = legacyView.querySelector(".page-heading p.muted");
      if (purposeNode && purposeText) purposeNode.textContent = purposeText;
      if (heading && name === "profile") heading.textContent = roleLabel + " Profile";
      if (heading && name === "settings") heading.textContent = roleLabel + " Security & Settings";
      if (heading && name === "chat") heading.textContent = currentRole === "project_manager" ? "Team Communication" : "Internal Communications";
      if (heading && name === "announcements") heading.textContent = currentRole === "admin" ? "Organisation Announcements" : "MIG Announcements";
      if (eyebrow) eyebrow.textContent = roleLabel.toUpperCase() + " · " + name.toUpperCase();
      return legacyView;
    }
  }
  const groups = isFounder ? FOUNDER_NAVIGATION : (ROLE_NAVIGATION[currentRole] || []);
  const entry = groups.flatMap(([,items]) => items).find(([view]) => view === name);
  if (!entry) return null;
  const [, label] = entry;
  const roleNames = {
    founder:"Founder", admin:"Administrator", department_director:"Department Director",
    project_manager:"Project Manager", hr_manager:"HR Manager",
    finance_manager:"Finance Manager", employee:"Employee"
  };
  const roleName = roleNames[currentRole] || "MIG Member";
  const purpose = ROLE_PAGE_PURPOSES[name] || (label + " is a dedicated work area for " + roleName.toLowerCase() + " responsibilities.");
  const host = document.querySelector(".content-area");
  if (!host) return null;
  const section = groups.find(([,items]) => items.some(([viewId]) => viewId === name))?.[0] || "WORKSPACE";
  const safe = value => escapeHtml(value);
  const view = document.createElement("section");
  view.className = "view role-page-view";
  view.id = roleViewId;
  view.dataset.roleView = name;
  view.dataset.role = currentRole;
  view.dataset.rolePageKey = currentRole + ":" + name;
  view.setAttribute("aria-label", roleName + " — " + label);

  if ((currentRole === "admin" || isFounder) && name === "department-assignments") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">ORGANISATION · PEOPLE ALLOCATION</div><h1>Department Assignments</h1><p class="muted">Assign active MIG members to departments. This workflow changes department scope only; it does not grant or change roles or administrator privileges.</p></div>' +
      '<section class="surface role-workbench-panel"><div class="module-toolbar"><h2>Active member assignments</h2><button class="primary-link" type="button" data-refresh-department-assignments>Refresh register</button></div><div id="adminDepartmentAssignments" class="role-workbench-list"><div class="empty-state">Loading authorised assignment records…</div></div></section>';
    host.append(view);
    return view;
  }

  if (currentRole === "department_director" && name === "department-members") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">DEPARTMENT LEADERSHIP · TEAM DIRECTORY</div><h1>Department Members</h1><p class="muted">A limited directory of active members assigned to your own department. Personal email addresses and private profile fields are not exposed.</p></div>' +
      '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">YOUR ASSIGNED DEPARTMENT</span><h2 id="directorMembersDepartment">Loading department…</h2><p class="muted">Only active members in your assigned department are listed.</p></div><span class="role-workbench-count" id="directorMembersCount">—</span></div><div id="directorDepartmentMembers" class="role-workbench-list"><div class="empty-state">Loading department members…</div></div><button class="primary-link" type="button" data-refresh-department-members>Refresh directory</button></section>';
    host.append(view);
    return view;
  }

  if (currentRole === "department_director" && name === "department-reports") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">DEPARTMENT LEADERSHIP · PERFORMANCE & ACCOUNTABILITY</div><h1>Department Reports</h1><p class="muted">Submit periodic reports covering objectives, completed work, pending work, blockers and support required. Reports are visible only to your department and the Founder.</p></div>' +
      '<form id="directorDepartmentReportForm" class="surface module-form"><h2>Prepare a department report</h2><label for="directorReportTitle">Report title</label><input id="directorReportTitle" name="title" maxlength="120" required placeholder="e.g. Engineering monthly report"><label for="directorReportPeriod">Reporting period</label><input id="directorReportPeriod" name="reportingPeriod" maxlength="60" required placeholder="e.g. December 2026"><label for="directorReportSummary">Executive summary</label><textarea id="directorReportSummary" name="summary" maxlength="3000" rows="3" required></textarea><label for="directorReportObjectives">Objective progress</label><textarea id="directorReportObjectives" name="objectives" maxlength="2000" rows="3" required></textarea><label for="directorReportCompleted">Completed work</label><textarea id="directorReportCompleted" name="completedWork" maxlength="2000" rows="3" required></textarea><label for="directorReportPending">Pending work and next steps</label><textarea id="directorReportPending" name="pendingWork" maxlength="2000" rows="3" required></textarea><label for="directorReportBlockers">Blockers and risks (optional)</label><textarea id="directorReportBlockers" name="blockers" maxlength="2000" rows="2"></textarea><label for="directorReportSupport">Support required (optional)</label><textarea id="directorReportSupport" name="supportNeeded" maxlength="1500" rows="2"></textarea><button class="primary-link" type="submit">Submit department report</button></form>' +
      '<section class="surface role-workbench-panel"><div class="module-toolbar"><h2>Submitted reports</h2><button class="primary-link" type="button" data-refresh-department-reports>Refresh reports</button></div><div id="directorDepartmentReports" class="role-workbench-list"><div class="empty-state">Loading department reports…</div></div></section>';
    host.append(view);
    return view;
  }

  if (currentRole === "department_director" && name === "department-tasks") {
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">DEPARTMENT DELIVERY · TASK OVERSIGHT</div><h1>Department Tasks</h1><p class="muted">Read-only delivery visibility for tasks linked to projects assigned to your department. Task ownership and project membership remain controlled by their authorised workflows.</p></div>' +
      '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">DEPARTMENT DELIVERY REGISTER</span><h2 id="directorTasksDepartment">Loading department…</h2><p class="muted">Tasks are scoped to projects linked to your assigned department.</p></div><span class="role-workbench-count" id="directorDepartmentTaskCount">—</span></div><p class="muted" id="directorDepartmentProjectCount">Loading project scope…</p><div id="directorDepartmentTasks" class="role-workbench-list"><div class="empty-state">Loading department tasks…</div></div><button class="primary-link" type="button" data-refresh-department-tasks>Refresh task register</button></section>';
    host.append(view);
    return view;
  }

  if (currentRole === "hr_manager" && (name === "overview" || name === "workforce-overview")) {
    const prefix = name === "overview" ? "hrOverview" : "hrWorkforce";
    const heading = name === "overview" ? "HR Management Dashboard" : "Workforce Overview";
    const eyebrow = name === "overview" ? "PEOPLE OPERATIONS · HR MANAGER" : "PEOPLE OPERATIONS · WORKFORCE REGISTER";
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">'+eyebrow+'</div><h1>'+heading+'</h1><p class="muted">A current snapshot of MIG membership records available to HR.</p></div>' +
      '<section class="role-dashboard-grid">' +
      '<article class="surface role-workbench-panel"><span class="eyebrow">TOTAL PROFILES</span><h2 id="'+prefix+'Total">—</h2><p class="muted">Profiles in the workforce register</p></article>' +
      '<article class="surface role-workbench-panel"><span class="eyebrow">ACTIVE MEMBERS</span><h2 id="'+prefix+'Active">—</h2><p class="muted">Approved and active profiles</p></article>' +
      '<article class="surface role-workbench-panel"><span class="eyebrow">PENDING REVIEW</span><h2 id="'+prefix+'Pending">—</h2><p class="muted">Profiles awaiting membership review</p></article>' +
      '<article class="surface role-workbench-panel"><span class="eyebrow">SUSPENDED</span><h2 id="'+prefix+'Suspended">—</h2><p class="muted">Profiles currently suspended</p></article></section>' +
      '<section class="surface role-workbench-panel"><h2>Membership by role</h2><div id="'+prefix+'Roles" class="role-workbench-list"><div class="empty-state">Loading workforce information…</div></div></section>' +
      '<section class="surface role-workbench-panel"><h2>Recent workforce profiles</h2><div id="'+prefix+'List" class="role-workbench-list"><div class="empty-state">Loading workforce records…</div></div></section>' +
      '<section class="surface role-workbench-panel"><span class="eyebrow">HR WORKFLOW</span><h2>How to use this page</h2><ol class="role-page-steps">' + ROLE_PAGE_EXPERIENCES["hr_manager:" + name].steps.map(step => '<li>'+escapeHtml(step)+'</li>').join("") + '</ol></section>';
    host.append(view);
    return view;
  }

  if (currentRole === "finance_manager") {
    const financePage = name === "overview" ? "overview" : name === "transaction-register" ? "transactions" : name === "organisation-budget" ? "budgets" : "";
    if (!financePage) return null;
    const financeTitle = financePage === "overview" ? "Finance Overview" : financePage === "transactions" ? "Transactions" : "Budgets";
    const financeExperience = ROLE_PAGE_EXPERIENCES["finance_manager:" + name] || null;
    const financeDescription = financePage === "overview"
      ? "A concise snapshot of recorded MIG income, expenditure and budget allocations."
      : financePage === "transactions"
        ? "The single source of truth for recorded income and expenditure entries."
        : "The single register for organisation, department and project budget allocations.";
    const financeBody = financePage === "overview"
      ? '<div class="role-workbench-grid"><article class="surface role-workbench-panel"><span class="eyebrow">RECORDED INCOME</span><h2 id="financeOverviewIncome">—</h2><p class="muted">Total recorded income</p></article><article class="surface role-workbench-panel"><span class="eyebrow">RECORDED EXPENDITURE</span><h2 id="financeOverviewExpenditure">—</h2><p class="muted">Total recorded expenditure</p></article><article class="surface role-workbench-panel"><span class="eyebrow">BUDGET ALLOCATIONS</span><h2 id="financeOverviewBudgets">—</h2><p class="muted">Total allocated budgets</p></article></div><div class="surface role-workbench-panel"><h2>Recent transactions</h2><div id="financeOverviewRecent" class="role-workbench-list"><div class="empty-state">Loading finance summary…</div></div></div>'
      : financePage === "transactions"
        ? '<form id="financeTransactionForm" class="surface module-form"><h2>Record a transaction</h2><label for="financeTransactionType">Type</label><select id="financeTransactionType" name="type" required><option value="income">Income</option><option value="expenditure">Expenditure</option></select><label for="financeTransactionTitle">Description</label><input id="financeTransactionTitle" name="title" maxlength="140" required><label for="financeTransactionCategory">Category</label><input id="financeTransactionCategory" name="category" maxlength="80" required><label for="financeTransactionAmount">Amount (NGN)</label><input id="financeTransactionAmount" name="amount" type="number" min="0.01" step="0.01" required><label for="financeTransactionDate">Transaction date</label><input id="financeTransactionDate" name="transactionDate" type="date" required><label for="financeTransactionReference">Reference (optional)</label><input id="financeTransactionReference" name="reference" maxlength="100"><label for="financeTransactionNotes">Notes (optional)</label><textarea id="financeTransactionNotes" name="notes" rows="2" maxlength="1000"></textarea><button class="primary-link" type="submit">Save transaction</button></form><div class="surface role-workbench-panel"><h2>Transaction register</h2><p class="muted">Income and expenditure entries are listed together here.</p><div id="financeList-transaction-register" class="role-workbench-list"><div class="empty-state">Loading transactions…</div></div></div>'
        : '<form id="financeBudgetForm" class="surface module-form"><h2>Record a budget allocation</h2><label for="financeBudgetTitle">Budget name</label><input id="financeBudgetTitle" name="title" maxlength="140" required><label for="financeBudgetScope">Scope</label><select id="financeBudgetScope" name="scope" required><option value="organisation">Organisation</option><option value="department">Department</option><option value="project">Project</option></select><label for="financeBudgetPeriod">Period</label><input id="financeBudgetPeriod" name="period" maxlength="30" placeholder="e.g. 2027 or Q1 2027" required><label for="financeBudgetAmount">Allocation (NGN)</label><input id="financeBudgetAmount" name="amount" type="number" min="0.01" step="0.01" required><label for="financeBudgetNotes">Notes (optional)</label><textarea id="financeBudgetNotes" name="notes" rows="2" maxlength="1000"></textarea><button class="primary-link" type="submit">Save budget</button></form><div class="surface role-workbench-panel"><h2>Budget register</h2><p class="muted">All approved scope categories are shown in one register.</p><div id="financeList-all-budgets" class="role-workbench-list"><div class="empty-state">Loading budgets…</div></div></div>';
    view.innerHTML = '<div class="page-heading"><div class="eyebrow">FINANCE MANAGER</div><h1>' + financeTitle + '</h1><p class="muted">' + financeDescription + '</p></div>' + financeBody +
      (financeExperience ? '<section class="surface role-workbench-panel"><span class="eyebrow">'+escapeHtml(financeExperience.eyebrow)+' · WORKFLOW</span><h2>How to use this page</h2><ol class="role-page-steps">'+financeExperience.steps.map(step=>'<li>'+escapeHtml(step)+'</li>').join("")+'</ol></section>' : '');
    host.append(view);
    return view;
  }

  // Each navigation item gets its own module brief and work area. Only verified
  // Firestore sources are shown; unsupported workflows are explicitly marked.
  // Explicit page-to-data mapping: never infer a page's data source from
  // matching words in its title. This keeps HR, finance and governance pages
  // from accidentally displaying unrelated project or department records.
  const PAGE_DATA_SOURCE = {
    "task-centre":"tasks",
    "department-tasks":"tasks",
    "my-tasks":"tasks",
    "my-deadlines":"tasks",
    "responsibilities":"tasks",
    "task-board":"tasks",
    "my-projects":"projects",
    "project-details":"projects",
    "project-team":"projects",
    "department-projects":"projects",
    "project-register":"projects",
    "projects":"projects",
    "department-information":"department",
    "my-department":"department",
    "organisation":"department",
    "departments":"department",
    "resources":"resources",
    "department-resources":"resources",
    "learning-materials":"resources"
  };
  const dataKey = (currentRole === "project_manager" && name === "overview") ? "projects"
    : (currentRole === "employee" && name === "overview") ? "tasks"
    : (currentRole === "viewer" && name === "overview") ? "resources"
    : (PAGE_DATA_SOURCE[name] || "");
  const dataLabels = {
    tasks:["LIVE TASK RECORDS","Tasks in your authorised scope","The records below come from the existing MIG task collection."],
    projects:["PROJECT REGISTER","Projects in your authorised scope","The records below come from the existing MIG project collection."],
    department:["ORGANISATION DIRECTORY","Department and team context","Only department information permitted for your account is shown."],
    resources:["PUBLISHED MATERIALS","Available reference materials","Only published shared materials currently available to your account are shown."]
  };
  const data = dataKey ? dataLabels[dataKey] : null;

  const roleWork = {
    admin:["Administrative control","Review organisation records and operational status within the separate Administrator permission boundary.","Membership approval and Founder authority are not granted by this workspace."],
    department_director:["Department operations","Review your assigned department, its projects and delivery status.","This release provides read-only project oversight. Creating projects, changing team assignments and editing department records remain restricted to authorised administration."],
    project_manager:["Project delivery management","Coordinate approved projects, delivery work, project records and team follow-up.","You can create, assign, and manage tasks only in projects whose team includes your account. Employees update only their own assigned task progress."],
    hr_manager:["People operations","Coordinate workforce information, recruitment, onboarding and development processes.","Sensitive HR records and decisions require dedicated HR collections and security rules."],
    finance_manager:["Financial operations","Record and review finance transactions and budget allocations within the Finance Manager access boundary.","Finance records are restricted to Finance Manager and Founder access. Approval, reconciliation and forecasting workflows are not implemented here."],
    employee:["Personal work and collaboration","Follow assigned work, organisation information and published learning materials.","Employees can update only their own assigned task status where that control is available."]
  };
  const work = roleWork[currentRole] || ["MIG workspace",purpose,"Access is limited to the permissions granted to this account."];

  const pageExperience = ROLE_PAGE_EXPERIENCES[currentRole + ":" + name] || null;
  const pagePurpose = pageExperience?.description || purpose;
  const relatedItems = (groups.find(([,items]) => items.some(([viewId]) => viewId === name))?.[1] || [])
    .filter(([viewId]) => viewId !== name && viewId !== "sign-out")
    .slice(0, 4);
  const relatedLinks = relatedItems.length
    ? '<nav class="role-page-shortcuts" aria-label="Related workspace pages"><span class="eyebrow">RELATED IN THIS WORKSPACE</span>' +
      relatedItems.map(([viewId,viewLabel]) => '<button type="button" class="role-page-shortcut" data-view="' + safe(viewId) + '">' + safe(viewLabel) + '<span aria-hidden="true">↗</span></button>').join("") +
      '</nav>'
    : "";
  const moduleSteps = {
    admin:["Review the records visible to your administrator access","Confirm the scope and status of the selected module","Escalate Founder-only decisions through the Founder workspace"],
    department_director:["Review your assigned department and its project register","Track project status and identify delivery follow-up","Escalate requests to create projects or change assignments through authorised administration"],
    project_manager:["Review project scope, ownership and delivery evidence","Follow up task status and due dates within your own assignment scope","Escalate team assignment, milestone and risk decisions through authorised channels"],
    hr_manager:["Review workforce information available to HR","Track the relevant people-process stage and supporting records","Keep sensitive employee information within approved HR access"],
    finance_manager:["Review approved budget and finance information when available","Check supporting records before any financial decision","Use formal approval controls; do not treat an unimplemented workflow as approved"],
    employee:["Review your assigned responsibilities and due dates","Update only work assigned to your account","Use published organisation resources and approved communication channels"]
  };
  const steps = moduleSteps[currentRole] || moduleSteps.employee;
  const availability = {
    "task-centre":"Create and manage tasks only inside projects where you are an assigned team member. Assignees are restricted to that project team.",
    "assign-tasks":"Manage task ownership only within projects assigned to you. Project membership remains Founder-controlled.",
    "milestones":"Milestone records are not yet implemented in the live data model.",
    "project-timeline":"A verified timeline requires milestone and schedule records that are not yet available.",
    "risks-issues":"A structured risk and issue register is not yet connected to the live database.",
    "progress-reports":"Formal progress-report submission and approval are not yet implemented.",
    "submit-report":"Report submission is not yet connected to a trusted save and approval workflow.",
    "project-documents":"Project-linked document folders and upload permissions are not yet implemented.",
    "project-team":"The recorded team roster is read-only here. Changing project membership remains a Founder-controlled operation.",
    "role-management":"Role changes remain restricted to the Founder-controlled process.",
    "membership-approvals":"Final membership approval remains Founder-controlled.",
    "department-assignments":"Changing department assignments requires a trusted audited workflow.",
    "applications":"Recruitment application records are not yet connected to a dedicated HR data workflow.",
    "recruitment-pipeline":"Recruitment stage tracking is not yet connected to a dedicated HR data workflow.",
    "interview-records":"Interview scheduling and outcome records are not yet connected to a dedicated HR workflow.",
    "onboarding":"Onboarding checklists are not yet connected to a dedicated HR workflow.",
    "training-development":"Training enrolment and completion records are not yet connected to a dedicated HR workflow.",
    "performance-reviews":"Formal performance-review records are not yet connected to a dedicated HR workflow.",
    "attendance-records":"Attendance records are not yet connected to a dedicated HR workflow.",
    "leave-requests":"Leave requests are stored in a restricted workflow. Employees can submit and view only their own requests; HR Managers can review and decide requests.",
    "employee-concerns":"Restricted employee-concern case management is not yet implemented.",
    "income-records":"Income transaction entry is not enabled; no financial records can be created here.",
    "expenditure-records":"Expenditure transaction entry is not enabled; no financial records can be created here.",
    "budget-requests":"Budget request submission and approval are not yet implemented.",
    "expenditure-requests":"Expenditure request submission and approval are not yet implemented.",
    "pending-approvals":"Finance approval controls are not yet implemented.",
    "financial-forecasts":"Forecast calculations require verified finance data that is not yet connected.",
    "financial-planning":"Financial planning records are not yet connected to a dedicated finance workflow.",
    "financial-controls":"Financial control and reconciliation workflows are not yet implemented."
  };
  if (name === "department-members" && currentRole === "department_director") {
    availability[name] = "The current Firestore rules do not permit Department Directors to list workforce profiles. This page will remain read-only until a scoped department-member query and matching security rule are implemented.";
  }
  if (name === "department-tasks" && currentRole === "department_director") {
    availability[name] = "The current task query shows only tasks assigned directly to your account. It does not expose every task in the department; broader department-wide task access requires a matching security-rule change.";
  }
  const statusNote = availability[name] || (data ? "This page displays only the verified records listed below. Editing and approval actions are available only where an explicit control is shown." : "This module is defined in the role navigation, but its dedicated data workflow is not yet connected. No placeholder action is presented as functional.");
  // Give each role/sidebar destination a distinct, traceable page workbench.
  // These descriptions do not imply that unsupported backend actions exist.
  const pageBlueprint = { key: currentRole + ":" + name, title: label, purpose: pagePurpose, status: statusNote, section: section, role: roleName };
  const pageBlueprintPanel = '<section class="surface role-page-blueprint" data-page-blueprint="' + safe(pageBlueprint.key) + '"><div class="role-page-blueprint-heading"><span class="eyebrow">' + safe(pageBlueprint.section) + ' · ' + safe(pageBlueprint.role).toUpperCase() + '</span><h2>' + safe(pageBlueprint.title) + ' workspace</h2><p class="muted">' + safe(pageBlueprint.purpose) + '</p></div><div class="role-page-blueprint-grid"><article class="role-page-blueprint-card"><span class="eyebrow">PAGE PURPOSE</span><h3>What belongs here</h3><p>' + safe(pageBlueprint.purpose) + '</p></article><article class="role-page-blueprint-card"><span class="eyebrow">LIVE CAPABILITY</span><h3>Available information</h3><p>' + safe(data ? data[2] : pageBlueprint.status) + '</p></article><article class="role-page-blueprint-card"><span class="eyebrow">ACCESS BOUNDARY</span><h3>What this role can do</h3><p>' + safe(pageBlueprint.status) + '</p></article></div></section>';

  const panel = (key, title, description, countId, targetId, loading) => {
    // Keep the expected target in the DOM for the shared loader, but never
    // display unrelated registers on a page whose module has another purpose.
    const hidden = !dataKey || key !== dataKey;
    const panelTitle = pageExperience?.panelTitle || title;
    const panelDescription = pageExperience?.description || description;
    return '<section class="surface role-workbench-panel"' + (hidden ? ' hidden aria-hidden="true"' : '') + '><div class="role-workbench-panel-heading"><div><span class="eyebrow">' + safe(data?.[0] || "LIVE RECORDS") + '</span><h2>' + safe(panelTitle) + '</h2><p class="muted">' + safe(panelDescription) + '</p></div><span class="role-workbench-count" id="' + countId + name + '">—</span></div><div id="' + targetId + name + '" class="role-workbench-list"><div class="empty-state">' + safe(loading) + '</div></div></section>';
  };

  const managementDashboard = name === "overview" && currentRole === "admin"
    ? '<section class="role-dashboard-grid"><article class="surface role-workbench-panel"><span class="eyebrow">ORGANISATION DIRECTORY</span><h2 id="adminDepartmentTotal">—</h2><p class="muted">Departments in the register</p></article><article class="surface role-workbench-panel"><span class="eyebrow">PROJECT PORTFOLIO</span><h2 id="adminProjectTotal">—</h2><p class="muted">Projects in the register</p></article></section><section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">ORGANISATION STRUCTURE</span><h2>Department register</h2><p class="muted">Review approved department records available to your administrator access.</p></div></div><div id="rolePageDepartment-' + name + '" class="role-workbench-list"><div class="empty-state">Loading department register…</div></div></section><section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">DELIVERY PORTFOLIO</span><h2>Project register</h2><p class="muted">Review project status and ownership across the organisation.</p></div></div><div id="rolePageProjects-' + name + '" class="role-workbench-list"><div class="empty-state">Loading project register…</div></div></section>'
    : name === "overview" && currentRole === "department_director"
      ? '<section class="role-dashboard-grid"><article class="surface role-workbench-panel"><span class="eyebrow">MY DEPARTMENT</span><h2 id="directorDepartmentName">Loading…</h2><p class="muted" id="directorDepartmentSummary">Your assigned department information.</p></article><article class="surface role-workbench-panel"><span class="eyebrow">DEPARTMENT PROJECTS</span><h2 id="directorProjectTotal">—</h2><p class="muted">Projects linked to your department</p></article></section><section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">DELIVERY OVERSIGHT</span><h2>Department project portfolio</h2><p class="muted">Projects linked to your assigned department, using the department identifier on each project record.</p></div></div><div id="rolePageProjects-' + name + '" class="role-workbench-list"><div class="empty-state">Loading department projects…</div></div></section><section class="surface role-workbench-panel"><span class="eyebrow">DEPARTMENT INFORMATION</span><h2>Department profile</h2><div id="rolePageDepartment-' + name + '" class="role-workbench-list"><div class="empty-state">Loading department profile…</div></div></section>'
      : "";
  const primaryPanel = managementDashboard || (name === "project-details" || name === "project-team"
    ? '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">SELECTED PROJECT</span><h2>' + (name === "project-team" ? "Project team" : "Project details") + '</h2><p class="muted">' + (name === "project-team" ? "Choose an assigned project to review its recorded team roster." : "Choose one of your assigned projects to inspect its saved record.") + '</p></div><span class="role-workbench-count" id="roleProjectCount-' + name + '">—</span></div><label for="roleProjectDetailSelect-' + name + '">Your projects</label><select id="roleProjectDetailSelect-' + name + '" class="form-control"><option value="">Loading assigned projects…</option></select><div id="roleProjectDetail-' + name + '" class="role-workbench-list"><div class="empty-state">Loading selected project…</div></div></section>'
    : currentRole === "department_director" && name === "department-reviews"
      ? '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">MILESTONE APPROVALS</span><h2>Department project reviews</h2><p class="muted">Review requests for projects assigned to your department. Decisions are recorded permanently.</p></div></div><div id="departmentProjectReviews" class="role-workbench-list"><div class="empty-state">Loading project reviews…</div></div></section>'
    : currentRole === "project_manager" && name === "overview"
      ? '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">DELIVERY PERFORMANCE</span><h2>Project delivery snapshot</h2><p class="muted">Live totals from the tasks, milestones, risks and review requests in your assigned projects.</p></div><span class="role-workbench-count" id="pmOverviewProgress">—</span></div><div class="project-overview-metrics"><article><span>Projects</span><strong id="pmOverviewProjects">—</strong></article><article><span>Open tasks</span><strong id="pmOverviewOpenTasks">—</strong></article><article><span>Completed tasks</span><strong id="pmOverviewCompletedTasks">—</strong></article><article><span>Blocked tasks</span><strong id="pmOverviewBlockedTasks">—</strong></article><article><span>Overdue tasks</span><strong id="pmOverviewOverdueTasks">—</strong></article><article><span>Completed milestones</span><strong id="pmOverviewMilestones">—</strong></article><article><span>Open risks</span><strong id="pmOverviewRisks">—</strong></article><article><span>Pending reviews</span><strong id="pmOverviewReviews">—</strong></article></div><div class="project-overview-timeline"><h3>Upcoming delivery dates</h3><div id="pmOverviewTimeline" class="role-workbench-list"><div class="empty-state">Loading project deadlines…</div></div></div><div class="project-register-heading"><div><h2>Assigned project portfolio</h2><p class="muted">Projects where your account is an approved team member.</p></div><span id="roleProjectCount-overview" class="role-workbench-count">—</span></div><div id="rolePageProjects-overview" class="role-workbench-list"><div class="empty-state">Loading assigned projects…</div></div></section>'
    : currentRole === "project_manager" && name === "task-centre"
      ? '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">PROJECT-SCOPED TASKS</span><h2>Task management</h2><p class="muted">Create and assign work only inside projects where you are an assigned team member.</p></div></div><label for="pmTaskProjectSelect-' + name + '">Assigned project</label><select id="pmTaskProjectSelect-' + name + '" class="form-control"><option value="">Loading assigned projects…</option></select><form id="pmTaskForm-' + name + '" class="module-form" data-pm-task-form="' + name + '" hidden><h3>Create a project task</h3><label for="pmTaskTitle-' + name + '">Task title</label><input id="pmTaskTitle-' + name + '" name="title" maxlength="140" required><label for="pmTaskDescription-' + name + '">Description</label><textarea id="pmTaskDescription-' + name + '" name="description" rows="3" maxlength="2000"></textarea><label for="pmTaskDueDate-' + name + '">Due date</label><input id="pmTaskDueDate-' + name + '" name="dueDate" type="date"><label for="pmTaskPriority-' + name + '">Priority</label><select id="pmTaskPriority-' + name + '" name="priority"><option value="normal">Normal</option><option value="low">Low</option><option value="high">High</option><option value="urgent">Urgent</option></select><div class="project-team-picker"><div class="project-team-picker-heading"><strong>Assign to project members</strong></div><div id="pmTaskMembers-' + name + '" class="member-picker-list"></div></div><button class="primary-link" type="submit">Create task</button></form><div id="pmTaskList-' + name + '" class="announcement-list"><div class="empty-state">Select an assigned project to view its tasks.</div></div><h3>Progress updates</h3><div id="pmTaskUpdates-' + name + '" class="announcement-list"><div class="empty-state">Select a project to view progress updates.</div></div><div class="project-delivery-registers"><section><h3>Milestones</h3><form class="module-form" data-pm-milestone-form="' + name + '" hidden><label>Milestone title<input name="title" maxlength="140" required></label><label>Deliverable / acceptance notes<textarea name="description" maxlength="1200" rows="2"></textarea></label><label>Target date<input name="dueDate" type="date"></label><button class="primary-link" type="submit">Add milestone</button></form><div id="pmMilestoneList-' + name + '" class="announcement-list"><div class="empty-state">Select a project to view milestones.</div></div></section><section><h3>Delivery risks</h3><form class="module-form" data-pm-risk-form="' + name + '" hidden><label>Risk title<input name="title" maxlength="140" required></label><label>Description<textarea name="description" maxlength="1200" rows="2" required></textarea></label><label>Impact<select name="impact"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><label>Mitigation plan<textarea name="mitigation" maxlength="1200" rows="2"></textarea></label><button class="primary-link" type="submit">Record risk</button></form><div id="pmRiskList-' + name + '" class="announcement-list"><div class="empty-state">Select a project to view delivery risks.</div></div></section></div></section>'
      : dataKey === "tasks" ? panel("tasks","Task records",data[2],"roleTaskCount-","rolePageTasks-","Loading authorised task records…")
      : dataKey === "projects" ? panel("projects","Project records",data[2],"roleProjectCount-","rolePageProjects-","Loading authorised project records…")
      : dataKey === "department" ? panel("department","Department records",data[2],"roleDepartmentCount-","rolePageDepartment-","Loading authorised department records…")
      : dataKey === "resources" ? panel("resources","Published resources",data[2],"roleResourceCount-","rolePageResources-","Loading authorised shared materials…")
      : '<section class="surface role-workbench-panel role-module-specific"><span class="eyebrow">' + safe(pageExperience?.eyebrow || (section + ' WORKSPACE')) + '</span><h2>' + safe(pageExperience?.title || label) + '</h2><p class="muted">' + safe(pagePurpose) + '</p><div class="role-workbench-boundary"><strong>Current capability</strong><p>' + safe(statusNote) + '</p></div></section>');
  const leavePanel = name === "leave-requests" ? '<section class="surface role-workbench-panel"><div class="role-workbench-panel-heading"><div><span class="eyebrow">STAFF SERVICES</span><h2>' + (currentRole === "hr_manager" ? "Leave request register" : "My leave requests") + '</h2><p class="muted">' + (currentRole === "hr_manager" ? "Review requests submitted by MIG employees. Only HR and the Founder can access the organisation-wide register." : "Submit a request and follow its decision. You can access only requests submitted by your account.") + '</p></div><span class="role-workbench-count" id="leaveRequestCount">—</span></div>' + (currentRole === "employee" ? '<form id="leaveRequestForm" class="module-form"><h3>Submit a leave request</h3><label for="leaveType">Leave type</label><select id="leaveType" name="leaveType" required><option value="">Choose leave type</option><option value="annual">Annual</option><option value="sick">Sick</option><option value="personal">Personal</option><option value="emergency">Emergency</option></select><label for="leaveStart">Start date</label><input id="leaveStart" name="startDate" type="date" required><label for="leaveEnd">End date</label><input id="leaveEnd" name="endDate" type="date" required><label for="leaveReason">Reason (do not include unnecessary medical details)</label><textarea id="leaveReason" name="reason" rows="3" maxlength="1000" required></textarea><button class="primary-link" type="submit">Submit leave request</button></form>' : '') + '<div id="leaveRequestList" class="role-workbench-list"><div class="empty-state">Loading leave requests…</div></div></section>' : '';
  view.innerHTML =
    '<div class="page-heading"><div class="eyebrow">' + safe(section) + ' · ' + safe(roleName).toUpperCase() + '</div><h1>' + safe(label) + '</h1><p class="muted">' + safe(pagePurpose) + '</p></div>' +
    relatedLinks +
    (pageExperience ? "" : pageBlueprintPanel) +
    (pageExperience ? "" : '<section class="surface role-workbench-intro"><div><span class="eyebrow">' + safe(work[0]) + '</span><h2>' + safe(label) + '</h2><p>' + safe(work[1]) + '</p></div><div class="role-workbench-focus"><span class="eyebrow">ACCESS</span><strong>' + safe(roleName) + '</strong><p class="muted">' + safe(work[2]) + '</p></div></section>') +
    (managementDashboard ? primaryPanel : '<div class="role-workbench-grid">' + primaryPanel + leavePanel + '</div>') +
    '<div hidden aria-hidden="true">' +
      (dataKey === "tasks" && !(currentRole === "project_manager" && name === "task-centre") ? "" : '<span id="roleTaskCount-' + name + '"></span><div id="rolePageTasks-' + name + '"></div>') +
      (dataKey === "projects" || name === "project-details" || name === "project-team" || (name === "overview" && ["admin","department_director"].includes(currentRole)) ? "" : '<span id="roleProjectCount-' + name + '"></span><div id="rolePageProjects-' + name + '"></div>') +
      (dataKey === "department" || (name === "overview" && ["admin","department_director"].includes(currentRole)) ? "" : '<span id="roleDepartmentCount-' + name + '"></span><div id="rolePageDepartment-' + name + '"></div>') +
      (dataKey === "resources" ? "" : '<span id="roleResourceCount-' + name + '"></span><div id="rolePageResources-' + name + '"></div>') +
    '</div>' +
    (pageExperience ? '<section class="surface role-workbench-panel"><span class="eyebrow">' + safe(pageExperience.eyebrow) + ' · WORKFLOW</span><h2>How to use this page</h2><ol class="role-page-steps">' + pageExperience.steps.map(step => '<li>' + safe(step) + '</li>').join('') + '</ol></section>' : '') +
    (pageExperience ? "" : '<section class="surface role-workbench-boundary"><span class="eyebrow">WORKFLOW AVAILABILITY</span><h2>' + safe(label) + '</h2><p>' + safe(statusNote) + '</p></section>');
  host.append(view);
  return view;
}

async function loadProjectManagerTaskWorkbench(name) {
  if (currentRole !== "project_manager" || !auth?.currentUser || !db) return;
  const select = $("pmTaskProjectSelect-" + name);
  const form = $("pmTaskForm-" + name);
  const membersHost = $("pmTaskMembers-" + name);
  const list = $("pmTaskList-" + name);
  const milestoneForm = document.querySelector('[data-pm-milestone-form="' + name + '"]');
  const riskForm = document.querySelector('[data-pm-risk-form="' + name + '"]');
  if (!select || !form || !membersHost || !list || !milestoneForm || !riskForm) return;
  list.innerHTML = '<div class="empty-state">Loading your assigned projects…</div>';
  try {
    const projectSnap = await getDocs(query(collection(db,"projects"),where("teamUids","array-contains",auth.currentUser.uid),limit(50)));
    projectManagerTaskProjects = projectSnap.docs.map(item => ({id:item.id,...item.data()}));
    const previous = select.value;
    select.innerHTML = projectManagerTaskProjects.length
      ? '<option value="">Choose a project…</option>' + projectManagerTaskProjects.map(project => '<option value="' + escapeHtml(project.id) + '">' + escapeHtml(project.title || "Untitled project") + '</option>').join("")
      : '<option value="">No assigned projects</option>';
    if (projectManagerTaskProjects.some(item => item.id === previous)) select.value = previous;
    const renderMembers = () => {
      const project = projectManagerTaskProjects.find(item => item.id === select.value);
      form.hidden = !project;
      milestoneForm.hidden = !project;
      riskForm.hidden = !project;
      if (!project) {
        $("pmMilestoneList-" + name).innerHTML = '<div class="empty-state">Select a project to view milestones.</div>';
        $("pmRiskList-" + name).innerHTML = '<div class="empty-state">Select a project to view delivery risks.</div>';
        membersHost.innerHTML = '<p class="muted">Choose a project to load its approved team.</p>';
        list.innerHTML = '<div class="empty-state">Select an assigned project to view its tasks.</div>';
        return;
      }
      const team = Array.isArray(project.teamUids) ? project.teamUids : [];
      const roster = Array.isArray(project.teamRoster) ? project.teamRoster : [];
      const names = new Map(roster.filter(member => member && typeof member.uid === "string").map(member => [member.uid,member.displayName || "MIG member"]));
      membersHost.innerHTML = team.length ? team.map(uid => '<label class="member-picker-option"><input type="checkbox" name="assigneeUids" value="' + escapeHtml(uid) + '"><span><strong>' + escapeHtml(names.get(uid) || "MIG member") + '</strong><small>Project team member · ' + escapeHtml(uid.slice(0,8)) + '…</small></span></label>').join("") : '<p class="muted">This project has no assigned team members.</p>';
      loadSelectedProjectTasks(name,project);
      loadProjectDeliveryRegisters(name,project);
    };
    select.onchange = renderMembers;
    renderMembers();
  } catch(error) {
    console.error("Project Manager task workspace failed:",error);
    list.innerHTML = '<div class="empty-state"><h3>Project tasks unavailable</h3><p>' + escapeHtml(error.code || error.message || "Check your project access.") + '</p></div>';
  }
}
async function loadSelectedProjectTasks(name,project) {
  const list = $("pmTaskList-" + name);
  if (!list) return;
  list.innerHTML = '<div class="empty-state">Loading project tasks…</div>';
  try {
    const snap = await getDocs(query(collection(db,"tasks"),where("projectId","==",project.id),limit(100)));
    const tasks = snap.docs.map(item => ({id:item.id,...item.data()})).sort((a,b) => String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999")));
    list.innerHTML = tasks.length ? tasks.map(task => '<article class="surface operation-card"><h3>' + escapeHtml(task.title || "Untitled task") + '</h3><p class="muted">' + escapeHtml(task.description || "") + '</p><div class="operation-meta"><span>Status: ' + escapeHtml(String(task.status || "open").replaceAll("_"," ")) + '</span><span>Priority: ' + escapeHtml(task.priority || "normal") + '</span><span>Due: ' + escapeHtml(task.dueDate || "Not set") + '</span><span>Assigned: ' + escapeHtml((task.assigneeUids || []).length) + ' member(s)</span></div><button type="button" class="table-action reject" data-pm-delete-task="' + escapeHtml(task.id) + '" data-pm-task-page="' + escapeHtml(name) + '" data-pm-project-id="' + escapeHtml(project.id) + '">Delete task</button></article>').join("") : '<div class="empty-state"><h3>No tasks for this project yet</h3><p>Create the first task using the form above.</p></div>';
    const updatesHost=$("pmTaskUpdates-"+name);
    if(updatesHost){
      const updatesSnap=await getDocs(query(collection(db,"taskUpdates"),where("projectId","==",project.id),limit(100)));
      const updates=updatesSnap.docs.map(item=>({id:item.id,...item.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
      updatesHost.innerHTML=updates.length?updates.map(item=>'<article class="surface operation-card"><p>'+escapeHtml(item.note||"Progress update")+'</p><div class="operation-meta"><span>Status: '+escapeHtml(String(item.status||"updated").replaceAll("_"," "))+'</span><span>By: '+escapeHtml(item.createdByName||"Project team member")+'</span><span>'+escapeHtml(formatOperationDate(item.createdAt))+'</span></div></article>').join(""):'<div class="empty-state">No progress updates have been submitted yet.</div>';
    }
  } catch(error) {
    console.error("Project task query failed:",error);
    list.innerHTML = '<div class="empty-state"><h3>Could not load project tasks</h3><p>' + escapeHtml(error.code || error.message || "Check Firestore permissions.") + '</p></div>';
  }
}
async function loadProjectDeliveryRegisters(name,project) {
  const milestoneHost=$("pmMilestoneList-"+name),riskHost=$("pmRiskList-"+name);
  if(!milestoneHost||!riskHost)return;
  milestoneHost.innerHTML='<div class="empty-state">Loading milestones…</div>';
  riskHost.innerHTML='<div class="empty-state">Loading delivery risks…</div>';
  try{
    const [milestoneSnap,riskSnap,reviewSnap]=await Promise.all([
      getDocs(query(collection(db,"projectMilestones"),where("projectId","==",project.id),limit(100))),
      getDocs(query(collection(db,"projectRisks"),where("projectId","==",project.id),limit(100))),
      getDocs(query(collection(db,"projectReviews"),where("projectId","==",project.id),limit(100)))
    ]);
    const milestones=milestoneSnap.docs.map(item=>({id:item.id,...item.data()})).sort((a,b)=>String(a.dueDate||"9999").localeCompare(String(b.dueDate||"9999")));
    const risks=riskSnap.docs.map(item=>({id:item.id,...item.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    const reviews=reviewSnap.docs.map(item=>({id:item.id,...item.data()})).sort((a,b)=>(b.requestedAt?.seconds||0)-(a.requestedAt?.seconds||0));
    milestoneHost.innerHTML=milestones.length?milestones.map(item=>{
      const review=reviews.find(entry=>entry.milestoneId===item.id);
      const reviewLabel=review?'<p><strong>Review:</strong> '+escapeHtml(review.status||"pending")+(review.decisionNote?' · '+escapeHtml(review.decisionNote):"")+'</p>':'<p class="muted">No review requested.</p>';
      const requestForm=item.status==="completed"&&(!review||review.status==="rejected")
        ? '<form class="module-form" data-pm-review-request="'+escapeHtml(item.id)+'" data-project-id="'+escapeHtml(project.id)+'" data-milestone-title="'+escapeHtml(item.title||"Milestone")+'"><label>Request review note<textarea name="requestNote" maxlength="1200" rows="2" required placeholder="Summarise the completed deliverable and what needs approval."></textarea></label><button class="table-action" type="submit">Request approval</button></form>'
        : "";
      return '<article class="surface operation-card"><h4>'+escapeHtml(item.title||"Milestone")+'</h4><p class="muted">'+escapeHtml(item.description||"No acceptance notes.")+'</p><div class="operation-meta"><span>Target: '+escapeHtml(item.dueDate||"Not set")+'</span><span>Status: '+escapeHtml(item.status||"planned")+'</span></div>'+reviewLabel+'<label>Update milestone status<select data-pm-milestone-status="'+escapeHtml(item.id)+'"><option value="planned" '+(item.status==="planned"?"selected":"")+'>Planned</option><option value="in_progress" '+(item.status==="in_progress"?"selected":"")+'>In progress</option><option value="blocked" '+(item.status==="blocked"?"selected":"")+'>Blocked</option><option value="completed" '+(item.status==="completed"?"selected":"")+'>Completed</option></select></label>'+requestForm+'</article>';
    }).join(""):'<div class="empty-state">No milestones recorded for this project.</div>';
    riskHost.innerHTML=risks.length?risks.map(item=>'<article class="surface operation-card"><h4>'+escapeHtml(item.title||"Delivery risk")+'</h4><p class="muted">'+escapeHtml(item.description||"")+'</p><p><strong>Mitigation:</strong> '+escapeHtml(item.mitigation||"Not yet recorded")+'</p><div class="operation-meta"><span>Impact: '+escapeHtml(item.impact||"medium")+'</span><span>Status: '+escapeHtml(item.status||"open")+'</span></div><label>Update risk status<select data-pm-risk-status="'+escapeHtml(item.id)+'"><option value="open" '+(item.status==="open"?"selected":"")+'>Open</option><option value="mitigating" '+(item.status==="mitigating"?"selected":"")+'>Mitigating</option><option value="resolved" '+(item.status==="resolved"?"selected":"")+'>Resolved</option></select></label></article>').join(""):'<div class="empty-state">No delivery risks recorded for this project.</div>';
  }catch(error){
    console.error("Project delivery registers unavailable:",error);
    milestoneHost.innerHTML='<div class="empty-state">Milestones unavailable: '+escapeHtml(error.code||"Check project access.")+'</div>';
    riskHost.innerHTML='<div class="empty-state">Risks unavailable: '+escapeHtml(error.code||"Check project access.")+'</div>';
  }
}

function projectReviewDecisionForm(review) {
  return '<form class="project-review-decision-form" data-project-review-decision="'+escapeHtml(review.id)+'"><label>Decision note<textarea name="decisionNote" maxlength="1200" rows="2" required placeholder="Explain the approval decision or required changes."></textarea></label><div class="operation-actions"><button class="primary-link" type="submit" name="decision" value="approved">Approve</button><button class="table-action" type="submit" name="decision" value="rejected">Request changes</button></div></form>';
}
function renderProjectReviewCard(review) {
  return '<article class="surface operation-card"><h3>'+escapeHtml(review.milestoneTitle||"Milestone review")+'</h3><p><strong>Project:</strong> '+escapeHtml(review.projectTitle||"MIG project")+'</p><p><strong>Requested by:</strong> '+escapeHtml(review.requestedByName||"Project Manager")+'</p><p>'+escapeHtml(review.requestNote||"No review note supplied.")+'</p><div class="operation-meta"><span>Status: '+escapeHtml(review.status||"pending")+'</span></div>'+projectReviewDecisionForm(review)+'</article>';
}
async function createProjectReview(event) {
  event.preventDefault();
  const form=event.target;
  if(currentRole!=="project_manager"||!auth?.currentUser)return;
  const projectId=form.dataset.projectId,milestoneId=form.dataset.pmReviewRequest;
  const project=projectManagerTaskProjects.find(item=>item.id===projectId);
  const requestNote=String(new FormData(form).get("requestNote")||"").trim();
  if(!project||!milestoneId||!requestNote||requestNote.length>1200){showMessage("Select a project and provide a clear review note.");return;}
  const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
  try{
    const milestoneSnap=await getDoc(doc(db,"projectMilestones",milestoneId));
    if(!milestoneSnap.exists()||milestoneSnap.data().projectId!==projectId||milestoneSnap.data().status!=="completed")throw new Error("Only a completed milestone in this project can be submitted for review.");
    await addDoc(collection(db,"projectReviews"),{
      projectId,projectTitle:String(project.title||"MIG project").slice(0,140),
      milestoneId,milestoneTitle:String(form.dataset.milestoneTitle||milestoneSnap.data().title||"Milestone").slice(0,140),
      requestNote,status:"pending",requestedBy:auth.currentUser.uid,
      requestedByName:String(auth.currentUser.displayName||"Project Manager").slice(0,120),
      requestedAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    showMessage("Milestone review request submitted.");
    await loadProjectDeliveryRegisters("task-centre",project);
  }catch(error){console.error("Project review request failed:",error);showMessage(error.message||"The review request could not be submitted.");}
  finally{if(button)button.disabled=false;}
}
async function loadFounderProjectReviews() {
  const target=$("founderProjectReviews");
  if(!target||!isFounder||!db)return;
  target.innerHTML='<div class="empty-state">Loading pending milestone reviews…</div>';
  try{
    const snap=await getDocs(query(collection(db,"projectReviews"),where("status","==","pending"),limit(100)));
    const reviews=snap.docs.map(item=>({id:item.id,...item.data()}));
    target.innerHTML=reviews.length?reviews.map(renderProjectReviewCard).join(""):'<div class="empty-state"><h3>No pending project reviews</h3><p>New milestone approval requests will appear here.</p></div>';
  }catch(error){console.error("Founder project reviews unavailable:",error);target.innerHTML='<div class="empty-state">Project reviews unavailable: '+escapeHtml(error.code||"Check Founder access.")+'</div>';}
}
async function loadDepartmentProjectReviews() {
  const target=$("departmentProjectReviews");
  if(!target||currentRole!=="department_director"||!currentProfile?.departmentId||!db)return;
  target.innerHTML='<div class="empty-state">Loading department project reviews…</div>';
  try{
    const projectsSnap=await getDocs(query(collection(db,"projects"),where("departmentId","==",currentProfile.departmentId),limit(100)));
    const projects=projectsSnap.docs.map(item=>({id:item.id,...item.data()}));
    const reviewSnaps=await Promise.all(projects.map(project=>getDocs(query(collection(db,"projectReviews"),where("projectId","==",project.id),limit(100)))));
    const reviews=reviewSnaps.flatMap(snap=>snap.docs.map(item=>({id:item.id,...item.data()}))).filter(item=>item.status==="pending");
    target.innerHTML=reviews.length?reviews.map(renderProjectReviewCard).join(""):'<div class="empty-state"><h3>No pending reviews for your department</h3><p>Requests for completed milestones in your department will appear here.</p></div>';
  }catch(error){console.error("Department project reviews unavailable:",error);target.innerHTML='<div class="empty-state">Project reviews unavailable: '+escapeHtml(error.code||"Check department access.")+'</div>';}
}
async function submitProjectReviewDecision(event) {
  event.preventDefault();
  const form=event.target.closest("[data-project-review-decision]");
  if(!form||(!isFounder&&currentRole!=="department_director")||!auth?.currentUser)return;
  const decision=String(event.submitter?.value||"");
  const decisionNote=String(new FormData(form).get("decisionNote")||"").trim();
  if(!["approved","rejected"].includes(decision)||!decisionNote||decisionNote.length>1200){showMessage("Choose a decision and provide a note of up to 1,200 characters.");return;}
  const button=event.submitter;if(button)button.disabled=true;
  try{
    await updateDoc(doc(db,"projectReviews",form.dataset.projectReviewDecision),{
      status:decision,decisionNote,reviewedBy:auth.currentUser.uid,
      reviewedByName:String(auth.currentUser.displayName||"MIG reviewer").slice(0,120),
      reviewedAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    showMessage(decision==="approved"?"Milestone approved.":"Changes requested. The decision has been recorded.");
    if(isFounder)await loadFounderProjectReviews();else await loadDepartmentProjectReviews();
  }catch(error){console.error("Project review decision failed:",error);showMessage(error.message||"The review decision could not be recorded.");}
  finally{if(button)button.disabled=false;}
}
async function createProjectMilestone(event) {
  event.preventDefault();
  if(currentRole!=="project_manager"||!auth?.currentUser)return;
  const form=event.target,name=form.dataset.pmMilestoneForm,projectId=$("pmTaskProjectSelect-"+name)?.value;
  const project=projectManagerTaskProjects.find(item=>item.id===projectId);
  const title=form.elements.title.value.trim();
  if(!project||!title){showMessage("Choose a project and enter a milestone title.");return;}
  try{
    await addDoc(collection(db,"projectMilestones"),{projectId:project.id,projectTitle:String(project.title||"MIG project").slice(0,140),title,description:form.elements.description.value.trim(),dueDate:form.elements.dueDate.value||"",status:"planned",createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    form.reset();await loadProjectDeliveryRegisters(name,project);showMessage("Project milestone recorded.");
  }catch(error){console.error("Milestone creation failed:",error);showMessage(error.message||"Milestone could not be saved.");}
}
async function createProjectRisk(event) {
  event.preventDefault();
  if(currentRole!=="project_manager"||!auth?.currentUser)return;
  const form=event.target,name=form.dataset.pmRiskForm,projectId=$("pmTaskProjectSelect-"+name)?.value;
  const project=projectManagerTaskProjects.find(item=>item.id===projectId);
  const title=form.elements.title.value.trim(),description=form.elements.description.value.trim();
  if(!project||!title||!description){showMessage("Choose a project and complete the risk title and description.");return;}
  try{
    await addDoc(collection(db,"projectRisks"),{projectId:project.id,projectTitle:String(project.title||"MIG project").slice(0,140),title,description,impact:form.elements.impact.value,mitigation:form.elements.mitigation.value.trim(),status:"open",createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    form.reset();await loadProjectDeliveryRegisters(name,project);showMessage("Delivery risk recorded.");
  }catch(error){console.error("Project risk creation failed:",error);showMessage(error.message||"Risk could not be saved.");}
}
async function updateProjectDeliveryStatus(select,kind) {
  if(currentRole!=="project_manager"||!select)return;
  const collectionName=kind==="milestone"?"projectMilestones":"projectRisks";
  const allowed=kind==="milestone"?["planned","in_progress","blocked","completed"]:["open","mitigating","resolved"];
  if(!allowed.includes(select.value))return;
  try{await updateDoc(doc(db,collectionName,select.dataset["pm"+(kind==="milestone"?"Milestone":"Risk")+"Status"]),{status:select.value,updatedAt:serverTimestamp()});showMessage("Delivery record updated.");}
  catch(error){console.error("Delivery status update failed:",error);showMessage(error.message||"Status could not be updated.");}
}

async function createProjectManagerTask(event) {
  event.preventDefault();
  const form = event.target;
  if (currentRole !== "project_manager" || !auth?.currentUser || !db) return;
  const name = form.dataset.pmTaskForm;
  const projectId = $("pmTaskProjectSelect-" + name)?.value;
  const project = projectManagerTaskProjects.find(item => item.id === projectId);
  const title = form.elements.title.value.trim();
  const assigneeUids = Array.from(form.querySelectorAll('input[name="assigneeUids"]:checked')).map(input => input.value).filter(uid => (project?.teamUids || []).includes(uid)).slice(0,30);
  if (!project || !title) { showMessage("Choose a project and enter a task title."); return; }
  try {
    await addDoc(collection(db,"tasks"),{
      projectId:project.id,
      projectTitle:String(project.title || "MIG project").slice(0,140),
      title,
      description:form.elements.description.value.trim(),
      assigneeUid:assigneeUids[0] || "",
      assigneeUids,
      dueDate:form.elements.dueDate.value || "",
      priority:form.elements.priority.value || "normal",
      status:"open",
      createdBy:auth.currentUser.uid,
      createdAt:serverTimestamp(),
      updatedAt:serverTimestamp()
    });
    form.reset();
    await loadSelectedProjectTasks(name,project);
    showMessage("Task created for the selected project.");
  } catch(error) {
    console.error("Project Manager task creation failed:",error);
    showMessage(error.message || "Task could not be created. Confirm that you are assigned to this project.");
  }
}
async function deleteProjectManagerTask(button) {
  if (currentRole !== "project_manager" || !button?.dataset.pmDeleteTask) return;
  if (!window.confirm("Delete this project task? This cannot be undone.")) return;
  try {
    await deleteDoc(doc(db,"tasks",button.dataset.pmDeleteTask));
    const project = projectManagerTaskProjects.find(item => item.id === button.dataset.pmProjectId);
    if (project) await loadSelectedProjectTasks(button.dataset.pmTaskPage,project);
    showMessage("Project task deleted.");
  } catch(error) {
    console.error("Project Manager task deletion failed:",error);
    showMessage(error.message || "Task could not be deleted.");
  }
}


function leaveDateLabel(value) {
  if (!value) return "Not set";
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
}
async function loadLeaveRequests() {
  const target = $("leaveRequestList");
  const count = $("leaveRequestCount");
  if (!target || !auth?.currentUser || !db) return;
  target.innerHTML = '<div class="empty-state">Loading leave requests…</div>';
  try {
    const requestQuery = currentRole === "hr_manager"
      ? query(collection(db,"leaveRequests"),limit(100))
      : query(collection(db,"leaveRequests"),where("requesterUid","==",auth.currentUser.uid),limit(50));
    const snapshot = await getDocs(requestQuery);
    const requests = snapshot.docs.map(item => ({id:item.id,...item.data()}))
      .sort((a,b) => String(b.createdAt?.toMillis?.() || 0).localeCompare(String(a.createdAt?.toMillis?.() || 0)));
    if (count) count.textContent = String(requests.length);
    target.innerHTML = requests.length ? requests.map(item => {
      const status = String(item.status || "pending");
      const actions = currentRole === "hr_manager" && status === "pending"
        ? '<div class="operation-actions"><button type="button" data-leave-decision="approved" data-leave-id="' + escapeHtml(item.id) + '">Approve</button><button type="button" data-leave-decision="rejected" data-leave-id="' + escapeHtml(item.id) + '">Decline</button></div>'
        : "";
      return '<article class="role-work-item"><div><h3>' + escapeHtml(String(item.leaveType || "Leave").replaceAll("_"," ")) + ' leave · ' + escapeHtml(item.displayName || "MIG member") + '</h3><p>' + escapeHtml(item.reason || "No reason supplied.") + '</p><small>' + escapeHtml(leaveDateLabel(item.startDate)) + ' – ' + escapeHtml(leaveDateLabel(item.endDate)) + ' · Status: ' + escapeHtml(status) + '</small></div>' + actions + '</article>';
    }).join("") : '<div class="empty-state"><h3>No leave requests yet</h3><p>Submitted requests will appear here.</p></div>';
  } catch(error) {
    console.error("MIG leave request query failed:",error);
    target.innerHTML = '<div class="empty-state"><h3>Leave requests unavailable</h3><p>' + escapeHtml(error.code || "Check your HR or account permissions.") + '</p></div>';
  }
}
async function submitLeaveRequest(event) {
  event.preventDefault();
  if (currentRole !== "employee" || !auth?.currentUser || !db) return;
  const form = event.target;
  const data = new FormData(form);
  const leaveType = String(data.get("leaveType") || "");
  const startDate = String(data.get("startDate") || "");
  const endDate = String(data.get("endDate") || "");
  const reason = String(data.get("reason") || "").trim();
  if (!["annual","sick","personal","emergency"].includes(leaveType) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate || !reason || reason.length > 1000) {
    showMessage("Check the leave type, dates and reason. The end date must not be before the start date."); return;
  }
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  try {
    await addDoc(collection(db,"leaveRequests"),{
      requesterUid:auth.currentUser.uid,
      displayName:String(currentProfile?.displayName || auth.currentUser.displayName || auth.currentUser.email || "MIG member").slice(0,120),
      leaveType,startDate,endDate,reason,status:"pending",
      createdAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    form.reset();
    showMessage("Leave request submitted to HR.");
    await loadLeaveRequests();
  } catch(error) {
    console.error("MIG leave request submission failed:",error);
    showMessage(error.message || "Leave request could not be submitted.");
  } finally { if (button) button.disabled = false; }
}
async function decideLeaveRequest(button) {
  if (currentRole !== "hr_manager" || !button?.dataset.leaveId || !["approved","rejected"].includes(button.dataset.leaveDecision)) return;
  button.disabled = true;
  try {
    await updateDoc(doc(db,"leaveRequests",button.dataset.leaveId),{
      status:button.dataset.leaveDecision,reviewedBy:auth.currentUser.uid,
      reviewedAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    showMessage("Leave request " + button.dataset.leaveDecision + ".");
    await loadLeaveRequests();
  } catch(error) {
    console.error("MIG leave decision failed:",error);
    showMessage(error.message || "The leave decision could not be saved.");
    button.disabled = false;
  }
}


async function loadFinanceWorkspace(name) {
  if (currentRole !== "finance_manager" || !auth?.currentUser || !db) return;
  try {
    if (name === "overview") {
      const [transactions, budgets] = await Promise.all([
        getDocs(query(collection(db,"financeTransactions"),limit(200))),
        getDocs(query(collection(db,"financeBudgets"),limit(200)))
      ]);
      const rows = transactions.docs.map(item => item.data());
      const income = rows.filter(item => item.type === "income").reduce((sum,item) => sum + (Number(item.amount)||0),0);
      const expenditure = rows.filter(item => item.type === "expenditure").reduce((sum,item) => sum + (Number(item.amount)||0),0);
      const allocation = budgets.docs.reduce((sum,item) => sum + (Number(item.data().amount)||0),0);
      $("financeOverviewIncome").textContent = formatFinanceAmount(income);
      $("financeOverviewExpenditure").textContent = formatFinanceAmount(expenditure);
      $("financeOverviewBudgets").textContent = formatFinanceAmount(allocation);
      const recent = $("financeOverviewRecent");
      const latest = transactions.docs.map(item => ({id:item.id,...item.data()})).sort((a,b) => String(b.transactionDate||"").localeCompare(String(a.transactionDate||""))).slice(0,5);
      recent.innerHTML = latest.length ? latest.map(item => '<article class="role-work-item"><div><h3>' + escapeHtml(item.title||"Untitled transaction") + '</h3><small>' + escapeHtml(item.type||"") + ' · ' + escapeHtml(item.transactionDate||"No date") + '</small></div><strong>' + escapeHtml(formatFinanceAmount(item.amount)) + '</strong></article>').join("") : '<div class="empty-state">No transactions have been recorded yet.</div>';
    } else if (name === "transaction-register") {
      await loadFinancePage("transaction-register");
    } else if (name === "organisation-budget") {
      await loadFinancePage("all-budgets");
    }
  } catch(error) {
    console.error("Finance overview failed:",error);
    showMessage(error.message || "Finance information could not be loaded.");
  }
}

function formatFinanceAmount(value) {
  return new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(value)||0);
}
async function loadFinancePage(name) {
  if(currentRole!=="finance_manager"||!auth?.currentUser||!db)return;
  const target=$("financeList-"+name),count=$("financeCount-"+name);
  if(!target)return;
  target.innerHTML='<div class="empty-state">Loading finance records…</div>';
  const budget=name.includes("budget");
  try{
    const snap=await getDocs(query(collection(db,budget?"financeBudgets":"financeTransactions"),limit(200)));
    let rows=snap.docs.map(d=>({id:d.id,...d.data()}));
    if(budget && name !== "all-budgets"){const scope=name==="organisation-budget"?"organisation":name==="department-budgets"?"department":"project";rows=rows.filter(x=>x.scope===scope);}
    else if(name==="income-records")rows=rows.filter(x=>x.type==="income");
    else if(name==="expenditure-records")rows=rows.filter(x=>x.type==="expenditure");
    rows.sort((a,b)=>String(b.transactionDate||b.period||"").localeCompare(String(a.transactionDate||a.period||"")));
    if(count)count.textContent=String(rows.length);
    target.innerHTML=rows.length?rows.map(x=>'<article class="role-work-item"><div><h3>'+escapeHtml(x.title||"Untitled record")+'</h3><p>'+escapeHtml(x.notes||x.category||"No additional notes.")+'</p><small>'+(budget?"Scope: "+escapeHtml(x.scope)+" · Period: "+escapeHtml(x.period):escapeHtml(x.type)+" · "+escapeHtml(x.category||"Uncategorised")+" · "+escapeHtml(x.transactionDate||"No date"))+(x.reference?" · Ref: "+escapeHtml(x.reference):"")+'</small></div><strong>'+escapeHtml(formatFinanceAmount(x.amount))+'</strong></article>').join(""):'<div class="empty-state"><h3>No records yet</h3><p>Add a verified '+(budget?"budget allocation":"transaction")+' using the form above.</p></div>';
  }catch(error){console.error("Finance register load failed:",error);target.innerHTML='<div class="empty-state"><h3>Finance records unavailable</h3><p>'+escapeHtml(error.code||"Check Finance Manager access.")+'</p></div>';}
}
async function saveFinanceTransaction(event) {
  event.preventDefault();
  if(currentRole!=="finance_manager"||!auth?.currentUser||!db)return;
  const form=event.target,d=new FormData(form),type=String(d.get("type")||""),title=String(d.get("title")||"").trim(),category=String(d.get("category")||"").trim(),amount=Number(d.get("amount")),transactionDate=String(d.get("transactionDate")||""),reference=String(d.get("reference")||"").trim(),notes=String(d.get("notes")||"").trim();
  if(!["income","expenditure"].includes(type)||!title||title.length>140||!category||category.length>80||!Number.isFinite(amount)||amount<=0||amount>1e12||!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)||reference.length>100||notes.length>1000){showMessage("Enter a valid transaction type, description, category, positive amount and date.");return;}
  const button=form.querySelector("button[type=submit]");if(button)button.disabled=true;
  const page="transaction-register";
  try{await addDoc(collection(db,"financeTransactions"),{type,title,category,amount,currency:"NGN",transactionDate,reference,notes,createdBy:auth.currentUser.uid,createdAt:serverTimestamp()});form.reset();showMessage("Transaction saved.");await loadFinancePage(page);}
  catch(error){console.error("Finance transaction save failed:",error);showMessage(error.message||"Transaction could not be saved.");}
  finally{if(button)button.disabled=false;}
}
async function saveFinanceBudget(event) {
  event.preventDefault();
  if(currentRole!=="finance_manager"||!auth?.currentUser||!db)return;
  const form=event.target,d=new FormData(form),title=String(d.get("title")||"").trim(),scope=String(d.get("scope")||""),period=String(d.get("period")||"").trim(),amount=Number(d.get("amount")),notes=String(d.get("notes")||"").trim();
  if(!title||title.length>140||!["organisation","department","project"].includes(scope)||!period||period.length>30||!Number.isFinite(amount)||amount<=0||amount>1e12||notes.length>1000){showMessage("Enter a valid budget name, scope, period and positive allocation.");return;}
  const button=form.querySelector("button[type=submit]");if(button)button.disabled=true;
  const page="all-budgets";
  try{await addDoc(collection(db,"financeBudgets"),{title,scope,period,amount,currency:"NGN",notes,createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});form.reset();showMessage("Budget allocation saved.");await loadFinancePage(page);}
  catch(error){console.error("Finance budget save failed:",error);showMessage(error.message||"Budget could not be saved.");}
  finally{if(button)button.disabled=false;}
}

document.addEventListener("submit", event => {
  if (event.target?.id === "financeTransactionForm") saveFinanceTransaction(event);
  if (event.target?.id === "financeBudgetForm") saveFinanceBudget(event);
});

async function loadHRWorkforceOverview() {
  if (currentRole !== "hr_manager" || !auth?.currentUser || !db) return;
  const prefix = currentView === "overview" ? "hrOverview" : "hrWorkforce";
  const rolesTarget = $(prefix + "Roles");
  const listTarget = $(prefix + "List");
  try {
    const snapshot = await getDocs(query(collection(db,"userProfiles"),limit(200)));
    const profiles = snapshot.docs.map(item => ({id:item.id,...item.data()}));
    const count = status => profiles.filter(profile => profile.status === status).length;
    if ($(prefix + "Total")) $(prefix + "Total").textContent = String(profiles.length);
    if ($(prefix + "Active")) $(prefix + "Active").textContent = String(count("active"));
    if ($(prefix + "Pending")) $(prefix + "Pending").textContent = String(count("pending"));
    if ($(prefix + "Suspended")) $(prefix + "Suspended").textContent = String(count("suspended"));
    const roleCounts = new Map();
    profiles.forEach(profile => {
      const role = String(profile.role || "unassigned").replaceAll("_"," ");
      roleCounts.set(role,(roleCounts.get(role)||0)+1);
    });
    if (rolesTarget) {
      const roles = Array.from(roleCounts.entries()).sort((a,b)=>a[0].localeCompare(b[0]));
      rolesTarget.innerHTML = roles.length
        ? roles.map(([role,total])=>'<article class="role-work-item"><div><h3>'+escapeHtml(role.replace(/\b\w/g,char=>char.toUpperCase()))+'</h3><small>Profiles assigned to this role</small></div><strong>'+total+'</strong></article>').join("")
        : '<div class="empty-state">No role assignments have been recorded.</div>';
    }
    if (listTarget) {
      const profileTime = profile => {
        const value = profile.updatedAt || profile.createdAt;
        if (value && typeof value.toMillis === "function") return value.toMillis();
        if (value instanceof Date) return value.getTime();
        const parsed = value ? Date.parse(value) : 0;
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const recent = profiles.slice().sort((a,b)=>profileTime(b)-profileTime(a)).slice(0,20);
      listTarget.innerHTML = recent.length
        ? recent.map(profile=>'<article class="role-work-item"><div><h3>'+escapeHtml(profile.displayName||"MIG member")+'</h3><small>'+escapeHtml(String(profile.role||"Unassigned").replaceAll("_"," "))+' · '+escapeHtml(profile.status||"Unknown status")+'</small></div></article>').join("")
        : '<div class="empty-state">No workforce profiles are available.</div>';
    }
  } catch(error) {
    console.error("HR workforce overview failed:",error);
    if (rolesTarget) rolesTarget.innerHTML = '<div class="empty-state">Workforce information is unavailable for this account.</div>';
    if (listTarget) listTarget.innerHTML = '<div class="empty-state">'+escapeHtml(error.code||"Check HR Manager access.")+'</div>';
    showMessage(error.message || "Workforce information could not be loaded.");
  }
}

async function callMigCallable(name, data = {}) {
  return callMigAdminFunction(name, data);
}

let departmentAssignmentDirectory = [];

async function loadDepartmentAssignments() {
  if ((currentRole !== "admin" && !isFounder) || !auth?.currentUser) return;
  const target = $("adminDepartmentAssignments");
  if (!target) return;
  target.innerHTML = '<div class="empty-state">Loading active member assignments…</div>';
  try {
    const result = await callMigCallable("listDepartmentAssignments");
    const departments = Array.isArray(result.departments) ? result.departments : [];
    departmentAssignmentDirectory = Array.isArray(result.members) ? result.members.filter(member => member.uid !== auth.currentUser.uid).map(member => ({ ...member, departmentName: departments.find(item => item.id === member.departmentId)?.name || (member.departmentId ? "Unavailable department" : "Unassigned") })) : [];
    const optionsFor = selected => '<option value="">Unassigned</option>' + (selected && !departments.some(item => item.id === selected) ? '<option value="' + escapeHtml(selected) + '" selected>Previously assigned department (unavailable)</option>' : '') + departments.map(item => '<option value="' + escapeHtml(item.id) + '"' + (item.id === selected ? ' selected' : '') + '>' + escapeHtml(item.name) + '</option>').join("");
    const departmentName = id => departments.find(item => item.id === id)?.name || (id ? "Unavailable department" : "Unassigned");
    target.innerHTML = '<div class="department-assignment-toolbar"><label for="departmentAssignmentSearch">Find a member</label><input id="departmentAssignmentSearch" type="search" autocomplete="off" placeholder="Search by member name, role or current department"><span class="muted" id="departmentAssignmentCount">' + departmentAssignmentDirectory.length + ' active members</span></div><div id="departmentAssignmentRows" class="department-assignment-rows">' + renderDepartmentAssignmentRows(departmentAssignmentDirectory, optionsFor, departmentName) + '</div>';
    $("departmentAssignmentSearch")?.addEventListener("input", event => {
      const query = String(event.target.value || "").trim().toLowerCase();
      const filtered = departmentAssignmentDirectory.filter(member => [member.displayName, member.role, departmentName(member.departmentId)].some(value => String(value || "").toLowerCase().includes(query)));
      $("departmentAssignmentRows").innerHTML = renderDepartmentAssignmentRows(filtered, optionsFor, departmentName);
      $("departmentAssignmentCount").textContent = filtered.length + " of " + departmentAssignmentDirectory.length + " active members";
    });
  } catch (error) {
    console.error("Department assignment register failed:", error);
    target.innerHTML = '<div class="empty-state"><h3>Assignments unavailable</h3><p>' + escapeHtml(error.message || "Check Administrator access.") + '</p></div>';
  }
}

function renderDepartmentAssignmentRows(members, optionsFor, departmentName) {
  return members.length ? members.map(member =>
    '<form class="role-work-item department-assignment-form" data-department-assignment-uid="' + escapeHtml(member.uid) + '"><div class="department-assignment-member"><h3>' + escapeHtml(member.displayName || "MIG member") + '</h3><small>' + escapeHtml(String(member.role || "unassigned").replaceAll("_", " ")) + ' · Active member · Currently: ' + escapeHtml(departmentName(member.departmentId)) + '</small></div><label>Assign department<select name="departmentId">' + optionsFor(member.departmentId) + '</select></label><button class="table-action" type="submit">Save assignment</button></form>'
  ).join("") : '<div class="empty-state">No active members match this search.</div>';
}

async function saveDepartmentAssignment(form) {
  if ((currentRole !== "admin" && !isFounder) || !form?.dataset.departmentAssignmentUid) return;
  const button = form.querySelector('button[type="submit"]');
  const member = departmentAssignmentDirectory.find(item => item.uid === form.dataset.departmentAssignmentUid);
  const departmentId = String(new FormData(form).get("departmentId") || "");
  if (!member) { showMessage("Refresh the member directory and select an active member."); return; }
  if (departmentId === String(member.departmentId || "")) { showMessage("No department change was made."); return; }
  const previousName = member.departmentName || (member.departmentId ? "another department" : "Unassigned");
  const selectedName = form.querySelector('[name="departmentId"] option:checked')?.textContent || "Unassigned";
  const prompt = member.departmentId
    ? "Move " + member.displayName + " from " + previousName + " to " + selectedName + "?"
    : "Assign " + member.displayName + " to " + selectedName + "?";
  if (!window.confirm(prompt)) return;
  if (button) button.disabled = true;
  try {
    await callMigCallable("updateMemberDepartment", { uid: form.dataset.departmentAssignmentUid, departmentId });
    showMessage("Department assignment saved. The member's role and administrator access were not changed.");
    await loadDepartmentAssignments();
  } catch (error) {
    console.error("Department assignment update failed:", error);
    showMessage(error.message || "Department assignment could not be saved.");
  } finally { if (button) button.disabled = false; }
}

async function loadDepartmentReports() {
  if (currentRole !== "department_director" || !auth?.currentUser) return;
  const target = $("directorDepartmentReports");
  if (!target) return;
  target.innerHTML = '<div class="empty-state">Loading submitted reports…</div>';
  try {
    const result = await callMigCallable("listDepartmentReports");
    const reports = Array.isArray(result.reports) ? result.reports : [];
    target.innerHTML = reports.length ? reports.map(report =>
      '<article class="role-work-item"><div><h3>' + escapeHtml(report.title || "Department report") + '</h3><small>' + escapeHtml(report.reportingPeriod || "Period not specified") + ' · Submitted by ' + escapeHtml(report.submittedByName || "Department Director") + '</small><p><strong>Summary:</strong> ' + escapeHtml(report.summary || "") + '</p><p><strong>Objectives:</strong> ' + escapeHtml(report.objectives || "") + '</p><p><strong>Completed:</strong> ' + escapeHtml(report.completedWork || "") + '</p><p><strong>Pending:</strong> ' + escapeHtml(report.pendingWork || "") + '</p>' + (report.blockers ? '<p><strong>Blockers:</strong> ' + escapeHtml(report.blockers) + '</p>' : '') + (report.supportNeeded ? '<p><strong>Support required:</strong> ' + escapeHtml(report.supportNeeded) + '</p>' : '') + '</div></article>'
    ).join("") : '<div class="empty-state"><h3>No reports submitted yet</h3><p>Submit the first report using the form above.</p></div>';
  } catch (error) {
    console.error("Department reports unavailable:", error);
    target.innerHTML = '<div class="empty-state"><h3>Reports unavailable</h3><p>' + escapeHtml(error.message || "Check your Department Director access.") + '</p></div>';
  }
}

async function submitDepartmentReport(event) {
  event.preventDefault();
  if (currentRole !== "department_director") return;
  const form = event.target;
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  const data = new FormData(form);
  const report = Object.fromEntries(["title","reportingPeriod","summary","objectives","completedWork","pendingWork","blockers","supportNeeded"].map(key => [key, String(data.get(key) || "").trim()]));
  try {
    await callMigCallable("submitDepartmentReport", report);
    form.reset();
    showMessage("Department report submitted to the restricted reporting register.");
    await loadDepartmentReports();
  } catch (error) {
    console.error("Department report submission failed:", error);
    showMessage(error.message || "The report could not be submitted.");
  } finally { if (button) button.disabled = false; }
}

async function loadDepartmentMembers() {
  if (currentRole !== "department_director" || !auth?.currentUser) return;
  const target = $("directorDepartmentMembers");
  const departmentLabel = $("directorMembersDepartment");
  const count = $("directorMembersCount");
  if (!target) return;
  target.innerHTML = '<div class="empty-state">Loading your department directory…</div>';
  try {
    const token = await auth.currentUser.getIdToken();
    const response = await fetch("https://europe-west1-modern-innovation-group.cloudfunctions.net/listDepartmentMembers", {
      method: "POST",
      headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ data: {} })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      throw new Error(payload.error?.message || "The secure department directory could not be loaded.");
    }
    const result = payload.result || {};
    if (departmentLabel) departmentLabel.textContent = String(result.departmentName || "Your department");
    const members = Array.isArray(result.members) ? result.members : [];
    if (count) count.textContent = String(members.length);
    target.innerHTML = members.length ? members.map(member =>
      '<article class="role-work-item"><div><h3>' + escapeHtml(member.displayName || "MIG member") + '</h3><small>' +
      escapeHtml(String(member.role || "Unassigned").replaceAll("_", " ")) + '</small></div><span class="badge">Active</span></article>'
    ).join("") : '<div class="empty-state"><h3>No active members found</h3><p>Active members assigned to your department will appear here.</p></div>';
  } catch (error) {
    console.error("Department member directory failed:", error);
    if (departmentLabel) departmentLabel.textContent = "Directory unavailable";
    if (count) count.textContent = "—";
    target.innerHTML = '<div class="empty-state"><h3>Department directory unavailable</h3><p>' + escapeHtml(error.message || "Check your Department Director access and try again.") + '</p></div>';
  }
}

async function loadDepartmentTasks() {
  if (currentRole !== "department_director" || !auth?.currentUser) return;
  const target = $("directorDepartmentTasks");
  const departmentLabel = $("directorTasksDepartment");
  const count = $("directorDepartmentTaskCount");
  const projectCount = $("directorDepartmentProjectCount");
  if (!target) return;
  target.innerHTML = '<div class="empty-state">Loading department delivery records…</div>';
  try {
    const token = await auth.currentUser.getIdToken();
    const response = await fetch("https://europe-west1-modern-innovation-group.cloudfunctions.net/listDepartmentTasks", {
      method: "POST",
      headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ data: {} })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      throw new Error(payload.error?.message || "The secure department task register could not be loaded.");
    }
    const result = payload.result || {};
    if (departmentLabel) departmentLabel.textContent = String(result.departmentName || "Your department");
    const tasks = Array.isArray(result.tasks) ? result.tasks : [];
    if (count) count.textContent = String(tasks.length);
    if (projectCount) projectCount.textContent = String(Number(result.projectCount) || 0) + " linked project(s) in scope";
    target.innerHTML = tasks.length ? tasks.map(task =>
      '<article class="role-work-item"><div><h3>' + escapeHtml(task.title || "Untitled task") + '</h3><p>' + escapeHtml(task.description || "No task description provided.") + '</p><small>' +
      escapeHtml(task.projectTitle || "Project") + ' · ' + escapeHtml(String(task.status || "open").replaceAll("_", " ")) +
      ' · Due: ' + escapeHtml(task.dueDate || "Not set") + ' · ' + escapeHtml(String(task.assigneeCount || 0)) + ' assignee(s)</small></div></article>'
    ).join("") : '<div class="empty-state"><h3>No department tasks yet</h3><p>Tasks attached to projects in your department will appear here.</p></div>';
  } catch (error) {
    console.error("Department task register failed:", error);
    if (departmentLabel) departmentLabel.textContent = "Task register unavailable";
    if (count) count.textContent = "—";
    if (projectCount) projectCount.textContent = "";
    target.innerHTML = '<div class="empty-state"><h3>Department tasks unavailable</h3><p>' + escapeHtml(error.message || "Check your Department Director access and try again.") + '</p></div>';
  }
}

async function loadProjectManagerOverviewMetrics(projects) {
  const ids=projects.slice(0,30).map(project=>project.id);
  const targets={
    projects:$("pmOverviewProjects"),open:$("pmOverviewOpenTasks"),completed:$("pmOverviewCompletedTasks"),
    blocked:$("pmOverviewBlockedTasks"),overdue:$("pmOverviewOverdueTasks"),milestones:$("pmOverviewMilestones"),
    risks:$("pmOverviewRisks"),reviews:$("pmOverviewReviews"),progress:$("pmOverviewProgress"),timeline:$("pmOverviewTimeline")
  };
  if(!targets.timeline)return;
  if(!ids.length){
    for(const target of Object.values(targets))if(target&&target!==targets.timeline)target.textContent="0";
    targets.timeline.innerHTML='<div class="empty-state">No assigned projects yet. Your delivery timeline will appear when you join a project.</div>';
    return;
  }
  targets.timeline.innerHTML='<div class="empty-state">Calculating project delivery status…</div>';
  try{
    const projectNames=new Map(projects.map(project=>[project.id,project.title||"MIG project"]));
    const [taskSnap,milestoneSnap,riskSnap,reviewSnap]=await Promise.all([
      getDocs(query(collection(db,"tasks"),where("projectId","in",ids),limit(250))),
      getDocs(query(collection(db,"projectMilestones"),where("projectId","in",ids),limit(250))),
      getDocs(query(collection(db,"projectRisks"),where("projectId","in",ids),limit(250))),
      getDocs(query(collection(db,"projectReviews"),where("projectId","in",ids),limit(250)))
    ]);
    const tasks=taskSnap.docs.map(item=>({id:item.id,...item.data()}));
    const milestones=milestoneSnap.docs.map(item=>({id:item.id,...item.data()}));
    const risks=riskSnap.docs.map(item=>({id:item.id,...item.data()}));
    const reviews=reviewSnap.docs.map(item=>({id:item.id,...item.data()}));
    const today=new Date().toISOString().slice(0,10);
    const openTasks=tasks.filter(item=>item.status!=="completed");
    const completedTasks=tasks.filter(item=>item.status==="completed");
    const blockedTasks=tasks.filter(item=>item.status==="blocked");
    const overdueTasks=tasks.filter(item=>item.status!=="completed"&&/^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate||""))&&item.dueDate<today);
    const completedMilestones=milestones.filter(item=>item.status==="completed");
    const openRisks=risks.filter(item=>item.status!=="resolved");
    const pendingReviews=reviews.filter(item=>item.status==="pending");
    const values={
      projects:projects.length>30?"30+":String(projects.length),
      open:String(openTasks.length),completed:String(completedTasks.length),blocked:String(blockedTasks.length),
      overdue:String(overdueTasks.length),milestones:String(completedMilestones.length)+"/"+String(milestones.length),
      risks:String(openRisks.length),reviews:String(pendingReviews.length),
      progress:(tasks.length?Math.round(completedTasks.length/tasks.length*100):0)+"% task completion"
    };
    for(const [key,value] of Object.entries(values))if(targets[key])targets[key].textContent=value;
    const timeline=[
      ...tasks.filter(item=>item.status!=="completed"&&/^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate||""))).map(item=>({title:item.title||"Task",date:item.dueDate,status:item.status||"open",kind:"Task",project:projectNames.get(item.projectId)||item.projectTitle||"MIG project"})),
      ...milestones.filter(item=>item.status!=="completed"&&/^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate||""))).map(item=>({title:item.title||"Milestone",date:item.dueDate,status:item.status||"planned",kind:"Milestone",project:projectNames.get(item.projectId)||item.projectTitle||"MIG project"}))
    ].sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8);
    targets.timeline.innerHTML=timeline.length?timeline.map(item=>'<article class="role-work-item"><div><h3>'+escapeHtml(item.title)+'</h3><p>'+escapeHtml(item.project)+'</p><small>'+escapeHtml(item.kind)+' · '+escapeHtml(item.status.replaceAll("_"," "))+'</small></div><span class="project-timeline-date">'+escapeHtml(item.date)+'</span></article>').join(""):'<div class="empty-state"><h3>No upcoming delivery dates</h3><p>Open task and milestone deadlines will appear here.</p></div>';
  }catch(error){
    console.error("Project Manager delivery dashboard failed:",error);
    for(const target of Object.values(targets))if(target&&target!==targets.timeline)target.textContent="—";
    targets.timeline.innerHTML='<div class="empty-state">Delivery metrics unavailable: '+escapeHtml(error.code||"Check project access.")+'</div>';
  }
}

async function loadRolePageWorkbench(name) {
  const taskTarget = $("rolePageTasks-" + name);
  const projectTarget = $("rolePageProjects-" + name);
  const departmentTarget = $("rolePageDepartment-" + name);
  const resourceTarget = $("rolePageResources-" + name);
  if (currentRole === "finance_manager") { await loadFinanceWorkspace(name); return; }
  if (!auth?.currentUser || !db) return;
  const isVisibleTarget = element => Boolean(element && !element.closest("[hidden]"));
  const needsTasks = isVisibleTarget(taskTarget);
  const needsProjects = isVisibleTarget(projectTarget) || Boolean($("roleProjectDetailSelect-" + name));
  const needsDepartments = isVisibleTarget(departmentTarget);
  const needsResources = isVisibleTarget(resourceTarget);
  if (!needsTasks && !needsProjects && !needsDepartments && !needsResources &&
      !["income-records","expenditure-records","transaction-register","organisation-budget","department-budgets","project-budgets","leave-requests"].includes(name)) return;
  if (["income-records","expenditure-records","transaction-register","organisation-budget","department-budgets","project-budgets"].includes(name)) { await loadFinancePage(name); return; }
  if (name === "leave-requests") { await loadLeaveRequests(); return; }
  const uid = auth.currentUser.uid;
  const adminAccess = Boolean(isOrgAdmin);
  if (needsTasks && taskTarget) {
  taskTarget.innerHTML = '<div class="empty-state">Loading tasks…</div>';
  if (projectTarget) projectTarget.innerHTML = '<div class="empty-state">Loading projects…</div>';
  try {
    const taskQuery = adminAccess
      ? query(collection(db,"tasks"),limit(50))
      : query(collection(db,"tasks"),where("assigneeUids","array-contains",uid),limit(50));
    const taskSnap = await getDocs(taskQuery);
    const allTasks = taskSnap.docs.map(item => ({id:item.id,...item.data()}))
      .sort((a,b) => String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999")));
    const tasks = currentRole === "employee" && name === "my-deadlines"
      ? allTasks.filter(item => /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate || "")))
      : allTasks;
    $("roleTaskCount-" + name).textContent = String(tasks.length);
    const today = new Date();
    today.setHours(0,0,0,0);
    taskTarget.innerHTML = tasks.length ? tasks.map(item => {
      const status = String(item.status || "open");
      const due = /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate || "")) ? new Date(item.dueDate + "T00:00:00") : null;
      const dueLabel = status === "completed" ? "Completed" : due && due < today ? "Overdue" : due && due.getTime() === today.getTime() ? "Due today" : due ? "Upcoming" : "No due date";
      return '<article class="role-work-item"><div><h3>' + escapeHtml(item.title || "Untitled task") + '</h3><p>' + escapeHtml(item.description || "No task description provided.") + '</p><small>Status: ' + escapeHtml(status.replaceAll("_"," ")) + ' · Due: ' + escapeHtml(item.dueDate || "Not set") + (currentRole === "employee" ? ' · ' + dueLabel : '') + (item.projectTitle ? ' · Project: ' + escapeHtml(item.projectTitle) : '') + '</small></div>' +
        (!adminAccess && name !== "my-deadlines" ? '<form class="role-task-progress-form" data-role-task-id="' + escapeHtml(item.id) + '"><label for="role-task-status-' + escapeHtml(name) + '-' + escapeHtml(item.id) + '">Progress</label><select id="role-task-status-' + escapeHtml(name) + '-' + escapeHtml(item.id) + '" name="status"><option value="open" ' + (status==="open"?"selected":"") + '>Not started</option><option value="in_progress" ' + (status==="in_progress"?"selected":"") + '>In progress</option><option value="blocked" ' + (status==="blocked"?"selected":"") + '>Blocked</option><option value="completed" ' + (status==="completed"?"selected":"") + '>Completed</option></select><button type="submit" class="table-action">Save progress</button></form>' : '') +
        '</article>';
    }).join("") : '<div class="empty-state"><h3>' + (name === "my-deadlines" ? "No dated tasks" : "No assigned tasks yet") + '</h3><p>' + (name === "my-deadlines" ? "Tasks with a recorded due date will appear here." : adminAccess ? "No tasks have been recorded." : "Tasks assigned to your account will appear here.") + '</p></div>';
  } catch(error) {
    console.error("Role workspace task query failed:",error);
    taskTarget.innerHTML = '<div class="empty-state"><h3>Tasks unavailable</h3><p>' + escapeHtml(error.code || "Check your account permissions.") + '</p></div>';
  }
  }
  if (needsProjects) {
  try {
    const departmentId = currentProfile?.departmentId;
    const projectQuery = adminAccess
      ? query(collection(db,"projects"),limit(50))
      : currentRole === "department_director" && departmentId
        ? query(collection(db,"projects"),where("departmentId","==",departmentId),limit(50))
        : query(collection(db,"projects"),where("teamUids","array-contains",uid),limit(50));
    const projectSnap = await getDocs(projectQuery);
    const projects = projectSnap.docs.map(item => ({id:item.id,...item.data()}));
    if (currentRole === "project_manager" && name === "overview") await loadProjectManagerOverviewMetrics(projects);
    const projectCount = $("roleProjectCount-" + name);
    if (projectCount) projectCount.textContent = String(projects.length);
    if (name === "overview" && currentRole === "admin" && $("adminProjectTotal")) $("adminProjectTotal").textContent = String(projects.length);
    if (name === "overview" && currentRole === "department_director" && $("directorProjectTotal")) $("directorProjectTotal").textContent = String(projects.length);
    if (name === "project-details" || name === "project-team") {
      const select = $("roleProjectDetailSelect-" + name);
      const detail = $("roleProjectDetail-" + name);
      if (select && detail) {
        const previousProjectId = select.value;
        select.innerHTML = projects.length
          ? '<option value="">Select a project…</option>' + projects.map(item => '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.title || "Untitled project") + '</option>').join("")
          : '<option value="">No assigned projects</option>';
        const renderSelectedProject = () => {
          const item = projects.find(project => project.id === select.value);
          if (!item) {
            detail.innerHTML = '<div class="empty-state"><h3>' + (projects.length ? "Select a project" : "No project assignments yet") + '</h3><p>' + (projects.length ? "The saved project record will appear here." : "Projects that include your account will appear here.") + '</p></div>';
            return;
          }
          if (name === "project-team") {
            const teamUids = Array.isArray(item.teamUids) ? item.teamUids : [];
            const roster = Array.isArray(item.teamRoster) ? item.teamRoster : [];
            const rosterByUid = new Map(roster.filter(member => member && typeof member.uid === "string").map(member => [member.uid, member]));
            detail.innerHTML = teamUids.length
              ? teamUids.map(uid => {
                  const member = rosterByUid.get(uid);
                  const hasName = Boolean(member && typeof member.displayName === "string" && member.displayName.trim());
                  const memberName = hasName ? member.displayName.trim() : "MIG member";
                  const identity = hasName ? "Name recorded" : "Member ID " + uid.slice(0,8) + "…";
                  return '<article class="role-work-item"><div><h3>' + escapeHtml(memberName) + '</h3><small>Team membership · ' + escapeHtml(identity) + '</small></div></article>';
                }).join("")
              : '<div class="empty-state"><h3>No team members assigned</h3><p>This project currently has no recorded team members.</p></div>';
            return;
          }
          const fields = [
            ["Project name", item.title || "Untitled project"],
            ["Summary", item.summary || "No project summary provided."],
            ["Status", String(item.status || "Not set").replaceAll("_"," ")],
            ["Discipline", String(item.discipline || "Not specified").replaceAll("_"," ")],
            ["Project type", item.projectType || "Not specified"],
            ["Project owner", item.ownerName || "Not specified"],
            ["Team members", Array.isArray(item.teamUids) ? String(item.teamUids.length) : "Not recorded"],
            ["Created", projectDate(item.createdAt)],
            ["Last updated", projectDate(item.updatedAt || item.createdAt)]
          ];
          if (item.objective) fields.splice(2, 0, ["Objective", item.objective]);
          if (item.successCriteria) fields.push(["Success criteria", item.successCriteria]);
          if (item.departmentName || item.departmentId) fields.push(["Department", item.departmentName || item.departmentId]);
          if (item.startDate) fields.push(["Start date", item.startDate]);
          if (item.targetDate || item.dueDate) fields.push(["Target date", item.targetDate || item.dueDate]);
          detail.innerHTML = '<article class="role-work-item"><div>' + fields.map(([label,value]) => '<p><strong>' + escapeHtml(label) + ':</strong> ' + escapeHtml(value) + '</p>').join("") + '<small>Record ID: ' + escapeHtml(item.id) + '</small></div></article>';
        };
        select.onchange = renderSelectedProject;
        if (projects.some(item => item.id === previousProjectId)) select.value = previousProjectId;
        else if (projects.length === 1) select.value = projects[0].id;
        renderSelectedProject();
      }
    } else {
      projectTarget.innerHTML = projects.length ? projects.map(item =>
        '<article class="role-work-item"><div><h3>' + escapeHtml(item.title || "Untitled project") + '</h3><p>' + escapeHtml(item.summary || "No project summary provided.") + '</p><small>Status: ' + escapeHtml(item.status || "Not set") + '</small></div></article>'
      ).join("") : '<div class="empty-state"><h3>No project assignments yet</h3><p>Projects that include your account will appear here.</p></div>';
    }
  } catch(error) {
    console.error("Role workspace project query failed:",error);
    if (projectTarget) projectTarget.innerHTML = '<div class="empty-state"><h3>Projects unavailable</h3><p>' + escapeHtml(error.code || "Check project membership and permissions.") + '</p></div>';
    const detail = $("roleProjectDetail-" + name);
    if (detail) detail.innerHTML = '<div class="empty-state"><h3>Projects unavailable</h3><p>' + escapeHtml(error.code || "Check project membership and permissions.") + '</p></div>';
  }
  }
  if (needsDepartments && departmentTarget) {
  try {
    const departmentId = currentProfile?.departmentId;
    if (currentRole === "viewer" && name === "organisation") {
      const snap = await getDocs(query(collection(db,"publicContent"),where("published","==",true),limit(100)));
      const publishedDepartments = snap.docs.map(item => ({id:item.id,...item.data()}))
        .filter(item => item.type === "department")
        .sort((a,b) => String(a.title || a.name || "").localeCompare(String(b.title || b.name || "")));
      departmentTarget.innerHTML = publishedDepartments.length
        ? publishedDepartments.map(item => '<article class="role-work-item"><div><h3>' + escapeHtml(item.title || item.name || "Department") + '</h3><p>' + escapeHtml(item.summary || "No department description has been published.") + '</p></div><small>Published department</small></article>').join("")
        : '<div class="empty-state"><h3>No published departments yet</h3><p>The organisation directory will show departments once they are published by an authorised administrator.</p></div>';
    } else if (adminAccess) {
      const snap = await getDocs(query(collection(db,"departments"),limit(50)));
      const rows = snap.docs.map(item => ({id:item.id,...item.data()}));
      if (name === "overview" && $("adminDepartmentTotal")) $("adminDepartmentTotal").textContent = String(rows.length);
      departmentTarget.innerHTML = rows.length ? rows.map(item => '<article class="role-work-item"><div><h3>' + escapeHtml(item.name || item.title || "Department") + '</h3><p>' + escapeHtml(item.summary || "No department summary provided.") + '</p></div></article>').join("") : '<div class="empty-state">No departments have been published.</div>';
    } else if (departmentId) {
      const snap = await getDoc(doc(db,"departments",departmentId));
      const item = snap.exists() ? snap.data() : null;
      if (name === "overview" && $("directorDepartmentName")) $("directorDepartmentName").textContent = item ? String(item.name || item.title || "My department") : "Department not found";
      if (name === "overview" && $("directorDepartmentSummary")) $("directorDepartmentSummary").textContent = item ? String(item.summary || "No department purpose statement has been published.") : "Your assigned department record could not be found.";
      departmentTarget.innerHTML = item ? '<article class="role-work-item"><div><h3>' + escapeHtml(item.name || item.title || "My department") + '</h3><p>' + escapeHtml(item.summary || "No department summary provided.") + '</p><small>Department record · ' + escapeHtml(departmentId) + '</small></div></article>' : '<div class="empty-state">Your assigned department record was not found.</div>';
    } else {
      departmentTarget.innerHTML = '<div class="empty-state">No department has been assigned to your account yet.</div>';
    }
  } catch(error) {
    console.error("Role workspace department query failed:",error);
    departmentTarget.innerHTML = '<div class="empty-state">Department information is unavailable for your access level.</div>';
  }
  }
  if (needsResources && resourceTarget) {
  try {
    const [resourceSnap, documentSnap] = await Promise.all([
      getDocs(query(collection(db,"publicContent"),where("published","==",true),limit(30))),
      getDocs(query(collection(db,"documents"),limit(30)))
    ]);
    const resources = resourceSnap.docs.map(item => ({id:item.id,...item.data()}))
      .filter(item => ["resource","learning_material","announcement"].includes(item.type));
    const docs = documentSnap.docs.map(item => ({id:item.id,...item.data()}));
    const materials = [...resources,...docs].slice(0,8);
    resourceTarget.innerHTML = materials.length ? materials.map(item => {
      const href = String(item.url || "");
      const link = /^https:\/\//i.test(href) ? '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">Open material</a>' : "";
      return '<article class="role-work-item"><div><h3>' + escapeHtml(item.title || "Shared material") + '</h3><p>' + escapeHtml(item.description || "") + '</p>' + link + '</div></article>';
    }).join("") : '<div class="empty-state">No shared materials are available yet.</div>';
  } catch(error) {
    console.error("Role workspace materials query failed:",error);
    resourceTarget.innerHTML = '<div class="empty-state">Shared materials could not be loaded.</div>';
  }
  }
  if (needsTasks && taskTarget && taskTarget.dataset.progressHandlerAttached !== "true") {
    taskTarget.dataset.progressHandlerAttached = "true";
    taskTarget.addEventListener("submit", async event => {
      const form = event.target.closest("[data-role-task-id]");
      if (!form) return;
      event.preventDefault();
      const status = String(new FormData(form).get("status") || "");
      if (!["open","in_progress","blocked","completed"].includes(status)) return;
      const button = form.querySelector("button");
      if (button) button.disabled = true;
      try {
        await updateDoc(doc(db,"tasks",form.dataset.roleTaskId),{status,updatedAt:serverTimestamp()});
        showMessage("Task progress updated.");
        await loadRolePageWorkbench(name);
      } catch(error) {
        console.error("Role page task update failed:",error);
        showMessage(error.message || "Task progress could not be saved.");
      } finally {
        if (button) button.disabled = false;
      }
    });
  }
}
function setView(name) {
  if (!isFounder) {
    const allowedViews = new Set((ROLE_NAVIGATION[currentRole] || ROLE_NAVIGATION.viewer).flatMap(([,items]) => items.map(([view]) => view)));
    if (!allowedViews.has(name)) { showMessage("This section is not available for your role."); return; }
  }
  if (name === "sign-out") { handleSignOut(); return; }
  let target = !isFounder
    ? (document.getElementById("view-role-" + currentRole + "-" + name) || ensureRolePageView(name))
    : (name === "department-assignments" ? ensureRolePageView(name) : document.getElementById("view-" + name));
  if (!target && isFounder) target = ensureFounderModuleView(name);
  if (!target && !isFounder) target = ensureRolePageView(name);
  const canvas = document.querySelector("#workspace .content-area");
  if (!target || !canvas?.contains(target)) {
    showMessage("This workspace section is not available for this account.");
    return;
  }
  if (!isFounder && target.dataset.role && target.dataset.role !== currentRole) {
    showMessage("This page belongs to a different workspace role.");
    return;
  }
  if (!isFounder && target.dataset.roleView && target.dataset.roleView !== name) {
    showMessage("This page does not match the selected section.");
    return;
  }
  currentView = name;
  canvas.querySelectorAll(":scope > .view").forEach((view) => {
    const selected = view === target;
    view.hidden = !selected;
    view.setAttribute("aria-hidden", String(!selected));
    view.classList.toggle("active", selected);
  });
  target.hidden = false;
  target.setAttribute("aria-hidden", "false");
  target.classList.add("view","active");
  target.dataset.activeRoute = name;
  target.dataset.routeKey = (isFounder ? "founder" : currentRole) + ":" + name;
  $("workspace")?.setAttribute("data-current-role", isFounder ? "founder" : currentRole);
  $("workspace")?.setAttribute("data-current-view", name);
  const activeSidebar = getActiveSidebar();
  activeSidebar?.querySelectorAll(".nav-item").forEach((item) => {
    const selected = item.dataset.view === name;
    item.classList.toggle("active", selected);
    if (selected) item.setAttribute("aria-current","page");
    else item.removeAttribute("aria-current");
  });
  const labels = {overview:"Overview","my-workspace":"My Workspace","work-hub":"My Work",profile:"My profile",organisation:"Organisation",projects:"Projects",resources:"Resources",operations:"Tasks & Calendar",documents:"Document Centre",announcements:"Announcements",settings:"Settings",founder:"Founder Control Centre"};
  $("pageTitle").textContent = target.querySelector(".page-heading h1")?.textContent || labels[name] || "Workspace";
  closeMobileNavigation();
  if (name === "founder") loadFounderPanel();
  if (FOUNDER_MODULES[name]) loadFounderModuleRecords(name);
  if (name === "all-tasks") loadTasks();
  if (name === "projects" && isFounder && !["loading","ready"].includes(memberDirectoryState)) loadFounderPanel();
  if (name === "my-workspace") { loadMyProjects(); loadMyAssignedTasks(); if (isOrgAdmin && !isFounder) loadAdminMemberDeletionDirectory(); }
  if (name === "work-hub") loadWorkHub();
  if (currentRole === "project_manager" && name === "task-centre") loadProjectManagerTaskWorkbench(name);
  if (currentRole === "department_director" && name === "department-members") loadDepartmentMembers();
  if (currentRole === "department_director" && name === "department-tasks") loadDepartmentTasks();
  if (currentRole === "department_director" && name === "department-reports") loadDepartmentReports();
  if ((currentRole === "admin" || isFounder) && name === "department-assignments") loadDepartmentAssignments();
  if (name === "projects") loadProjects();
  if (name === "projects" && isFounder) { setOptionalHidden("founderProjectReviewSection", false); loadFounderProjectReviews(); }
  else setOptionalHidden("founderProjectReviewSection", true);
  if ((name === "organisation" || name === "departments") && (isFounder || isOrgAdmin)) loadDepartments();
  if (currentRole === "hr_manager" && ["overview","workforce-overview"].includes(name)) loadHRWorkforceOverview();
  if (name === "resources" && (isFounder || isOrgAdmin)) loadResources();
  if (name === "operations") { loadTasks(); loadCalendarEvents(); renderTaskAssigneePicker(); }
  if (name === "documents") loadDocuments();
  if (name === "announcements") loadAnnouncements();
  if (name === "chat") loadChat();
  if (name === "founder-inbox" && isFounder) loadFounderInbox();
  if (target.classList.contains("role-page-view")) loadRolePageWorkbench(name);
  if (currentRole === "department_director" && name === "department-reviews") loadDepartmentProjectReviews();
}
function setOptionalHidden(id, hidden) {
  const element = $(id);
  if (element) element.hidden = hidden;
}
function setAccount(user, isAdmin, isFounder, profile) {
  currentProfile = profile || null;
  currentRole = isFounder ? "founder" : isAdmin ? "admin" : (profile && profile.role) || "viewer";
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
  $("providerName").textContent = "Secure sign-in";
  $("userId").textContent = user.uid;
  $("displayNameInput").value = user.displayName || "";
  $("settingsEmail").textContent = user.email || user.phoneNumber || "Not available";
  $("settingsProvider").textContent = "Account security managed by MIG";
  $("settingsUid").textContent = user.uid;
  setOptionalHidden("founderNav", !isFounder);
  setOptionalHidden("adminMemberDeletionSection", !isAdmin || isFounder);
  $("workspace").classList.toggle("founder-mode", isFounder);
  setOptionalHidden("sidebar", isFounder);
  setOptionalHidden("founderSidebar", !isFounder);
  if (isFounder) renderFounderNavigation();
  else renderRoleNavigation(currentRole);
  setOptionalHidden("chatNav", !(isFounder || (profile && profile.status === "active")));
  setOptionalHidden("announcementsNav", !(isFounder || (profile && profile.status === "active")));
  window.migIsFounder = isFounder;
  const hasRoleWorkspace = Boolean(ROLE_WORKSPACES[currentRole] && (isAdmin || (profile && profile.status === "active")));
  setOptionalHidden("roleWorkspaceNav", !hasRoleWorkspace);
  if (hasRoleWorkspace) renderRoleWorkspace(currentRole);
}
async function resolveAccess(user, db) {
  const marker = await getDoc(doc(db, "admins", user.uid));
  const data = marker.exists() ? marker.data() : {};
  const email = String(user.email || "").toLowerCase();
  const markerMatches = Boolean(marker.exists() && data.active === true && String(data.email || "").toLowerCase() === email);
  const isFounder = markerMatches && email === ADMIN_EMAIL;
  const isAdministrator = markerMatches && data.accessLevel === "administrator" && email !== ADMIN_EMAIL;
  return { isAdmin: isFounder || isAdministrator, isFounder, isAdministrator };
}
function renderRoleWorkspace(role) {
  const config = ROLE_WORKSPACES[role];
  if (!config) return;
  const layouts = {
    admin: {
      eyebrow: "PLATFORM OPERATIONS",
      heading: "Administration control room",
      intro: "Maintain approved organisation records and platform operations without inheriting Founder authority.",
      sections: [
        ["Directory & access", "Maintain approved member records and department assignments within your granted permissions.", "Organisation records"],
        ["Project administration", "Keep the project register accurate, coordinate teams and monitor delivery records.", "Project register"],
        ["Publishing & communication", "Maintain shared resources and official announcements for approved members.", "Resources and announcements"],
        ["Security boundary", "Founder-only membership decisions, administrator grants and governance controls remain restricted.", "Access separation"]
      ]
    },
    department_director: {
      eyebrow: "DEPARTMENT LEADERSHIP",
      heading: "Department operations centre",
      intro: "Coordinate your assigned department, its people, priorities and contributions to MIG projects.",
      sections: [
        ["Department mandate", "Review your assigned department's purpose, scope and current priorities.", "Department information"],
        ["People & coordination", "Understand the team assigned to your department and coordinate its work.", "Team coordination"],
        ["Cross-functional delivery", "Follow projects and tasks that involve your department.", "Project coordination"],
        ["Department reporting", "Prepare clear progress, staffing and resource updates for group leadership.", "Reporting"]
      ]
    },
    project_manager: {
      eyebrow: "PROJECT DELIVERY",
      heading: "Project delivery centre",
      intro: "Coordinate project scope, team contributions, task progress, deadlines and delivery risks.",
      sections: [
        ["Project portfolio", "Review projects assigned to your account and understand their delivery status.", "Project portfolio"],
        ["Team & responsibilities", "Coordinate contributors and clarify ownership across the project team.", "Team coordination"],
        ["Task execution", "Track assignments, due dates, progress and blockers.", "Delivery tracking"],
        ["Project records", "Keep project decisions, documents, risks and progress updates organised.", "Project records"]
      ]
    },
    hr_manager: {
      eyebrow: "PEOPLE OPERATIONS",
      heading: "People and workforce centre",
      intro: "Coordinate authorised people operations while respecting Founder-controlled membership and access decisions.",
      sections: [
        ["Workforce directory", "Review the organisation directory and the people information available to your role.", "Workforce directory"],
        ["Recruitment & onboarding", "Coordinate candidate, recruitment and onboarding processes when the relevant workflows are enabled.", "Recruitment operations"],
        ["Learning & development", "Organise training needs, development plans and capability-building activity.", "People development"],
        ["Workforce reporting", "Prepare accurate people summaries and raise sensitive matters through approved channels.", "Workforce reporting"]
      ]
    },
    finance_manager: {
      eyebrow: "FINANCE OPERATIONS",
      heading: "Financial management centre",
      intro: "Coordinate financial planning and reporting. Financial records remain restricted until their dedicated secure workflows are released.",
      sections: [
        ["Financial planning", "Structure budgets and forecast requirements for approved organisational activity.", "Budget planning"],
        ["Project cost oversight", "Review project funding needs and document approved cost assumptions.", "Project finance"],
        ["Transactions & controls", "Maintain supporting evidence and apply delegated financial controls.", "Financial controls"],
        ["Management reporting", "Prepare clear financial summaries for authorised leadership review.", "Financial reporting"]
      ]
    },
    employee: {
      eyebrow: "PERSONAL WORKSPACE",
      heading: "My work and collaboration",
      intro: "Focus on your assignments, project contributions, department information and learning resources.",
      sections: [
        ["Assigned work", "Review tasks assigned to your account and update progress or blockers.", "My assignments"],
        ["Project participation", "See the projects that include your account and understand your responsibilities.", "My projects"],
        ["Team communication", "Use approved internal channels to coordinate with colleagues.", "Collaboration"],
        ["Knowledge & learning", "Find shared documents, approved resources and learning material.", "Learning"]
      ]
    },
    viewer: {
      eyebrow: "READ-ONLY ACCESS",
      heading: "Organisation information centre",
      intro: "Access approved MIG information and published updates. This workspace does not provide editing privileges.",
      sections: [
        ["Organisation directory", "Explore organisation information that has been shared with your account.", "Organisation information"],
        ["Approved resources", "Read published resources and shared documents.", "Resources"],
        ["Project visibility", "Review only project information your account is authorised to access.", "Project information"],
        ["Official updates", "Stay informed through published organisation announcements.", "Announcements"]
      ]
    }
  };
  const layout = layouts[role];
  if (!layout) return;
  $("roleWorkspaceModules").dataset.role = role;
  $("roleWorkspaceTitle").textContent = layout.heading;
  $("roleWorkspaceIntro").textContent = layout.intro;
  $("roleWorkspaceModules").innerHTML =
    '<div class="role-dashboard-intro"><span class="eyebrow">' + escapeHtml(layout.eyebrow) + '</span><p>' + escapeHtml(layout.intro) + '</p></div>' +
    '<div class="role-dashboard-grid">' + layout.sections.map(([title,description,label],index) =>
      '<article class="workspace-card role-module role-module-' + (index + 1) + '"><span class="card-icon">' + (index + 1).toString().padStart(2,"0") + '</span><strong>' + escapeHtml(title) + '</strong><small>' + escapeHtml(description) + '</small><span class="role-module-label">' + escapeHtml(label) + '</span></article>'
    ).join("") + '</div>';
  $("roleResponsibilities").innerHTML = config.responsibilities.map(item => '<li>' + escapeHtml(item) + '</li>').join("");
  $("roleDepartmentName").textContent = departments.find(item => item.id === currentProfile?.departmentId)?.name || "Your assigned department";
  $("roleDepartmentSummary").textContent = currentProfile?.departmentId ? "Loading your department's purpose and scope…" : "No department has been assigned to your profile yet. Ask the Founder to assign one.";
  if (db && currentProfile?.departmentId) {
    const departmentId = currentProfile.departmentId;
    getDoc(doc(db,"departments",departmentId)).then(snapshot => {
      if (currentRole !== role || currentProfile?.departmentId !== departmentId || !snapshot.exists()) return;
      const data = snapshot.data();
      $("roleDepartmentName").textContent = String(data.name || data.title || "Assigned department");
      $("roleDepartmentSummary").textContent = String(data.summary || "This department has not published a purpose statement yet.");
    }).catch(error => console.warn("Department workspace details unavailable:",error));
  }
  const taskHeading = $("myAssignedTaskList")?.previousElementSibling;
  const projectHeading = $("myProjectList")?.previousElementSibling;
  const showPersonalDelivery = ["employee","project_manager","department_director"].includes(role);
  if (taskHeading) taskHeading.hidden = !showPersonalDelivery;
  if ($("myAssignedTaskList")) $("myAssignedTaskList").hidden = !showPersonalDelivery;
  if (projectHeading) projectHeading.hidden = !["employee","project_manager"].includes(role);
  if ($("myProjectList")) $("myProjectList").hidden = !["employee","project_manager"].includes(role);
  if (showPersonalDelivery) loadMyAssignedTasks();
  if (["employee","project_manager"].includes(role)) loadMyProjects();
}

async function saveMyTaskProgress(event) {
  event.preventDefault();
  const form = event.target.closest("[data-my-task-status-form]");
  if (!form || !auth?.currentUser || !db) return;
  const taskId = form.dataset.myTaskStatusForm;
  const data = new FormData(form);
  const status = String(data.get("status") || "");
  const note = String(data.get("note") || "").trim();
  if (!["open", "in_progress", "blocked", "completed"].includes(status)) {
    showMessage("Choose a valid task status.");
    return;
  }
  if (!note || note.length > 1200) {
    showMessage("Add a progress note of 1–1200 characters so the project team has a clear update.");
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  try {
    const taskRef = doc(db, "tasks", taskId);
    const taskSnap = await getDoc(taskRef);
    if (!taskSnap.exists() || !Array.isArray(taskSnap.data().assigneeUids) || !taskSnap.data().assigneeUids.includes(auth.currentUser.uid)) {
      throw new Error("You can update only tasks assigned to your account.");
    }
    const task = taskSnap.data();
    const updateRef = doc(collection(db, "taskUpdates"));
    const updateData = {
      taskId,
      status,
      note,
      createdBy: auth.currentUser.uid,
      createdByName: String(auth.currentUser.displayName || "MIG member").slice(0,120),
      createdAt: serverTimestamp()
    };
    if (typeof task.projectId === "string" && task.projectId) updateData.projectId = task.projectId;
    const batch = writeBatch(db);
    batch.set(updateRef, updateData);
    batch.update(taskRef, { status, updatedAt: serverTimestamp() });
    await batch.commit();
    showMessage("Progress update submitted and task status saved.");
    await loadMyAssignedTasks();
  } catch (error) {
    console.error("MIG task progress update failed:", error);
    showMessage(error.message || "Task progress could not be saved. Check that this task is assigned to your account.");
  } finally {
    if (button) button.disabled = false;
  }
}
async function loadMyAssignedTasks() {
  const target = $("myAssignedTaskList");
  if (!target || !db || !auth?.currentUser) return;
  if (currentRole === "founder" || currentRole === "admin") {
    target.innerHTML = '<div class="surface empty-state">Use Tasks & Calendar to manage organisation-wide tasks.</div>';
    return;
  }
  target.innerHTML = '<div class="surface empty-state">Loading your assigned tasks…</div>';
  try {
    const snap = await getDocs(query(collection(db,"tasks"),where("assigneeUids","array-contains",auth.currentUser.uid),limit(50)));
    const items = snap.docs.map(item => ({id:item.id,...item.data()})).sort((a,b) => String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999")));
    target.innerHTML = items.length ? items.map(item => `<article class="surface operation-card"><h3>${escapeHtml(item.title || "Untitled task")}</h3><p class="muted">${escapeHtml(item.description || "")}</p><div class="operation-meta"><span>Status: ${escapeHtml(String(item.status || "open").replaceAll("_"," "))}</span><span>Priority: ${escapeHtml(item.priority || "normal")}</span><span>Due: ${escapeHtml(item.dueDate || "Not set")}</span></div><form class="my-task-status-form" data-my-task-status-form="${escapeHtml(item.id)}"><label for="task-status-${escapeHtml(item.id)}">Update progress</label><select id="task-status-${escapeHtml(item.id)}" name="status"><option value="open" ${item.status==="open"?"selected":""}>Not started</option><option value="in_progress" ${item.status==="in_progress"?"selected":""}>In progress</option><option value="blocked" ${item.status==="blocked"?"selected":""}>Blocked</option><option value="completed" ${item.status==="completed"?"selected":""}>Completed</option></select><label for="task-note-\${escapeHtml(item.id)}">Progress note / blocker update</label><textarea id="task-note-\${escapeHtml(item.id)}" name="note" maxlength="1200" rows="2" required placeholder="What changed? Mention completed work or any blocker."></textarea><button class="table-action" type="submit">Submit progress update</button></form></article>`).join("") : '<div class="surface empty-state"><h3>No tasks assigned yet</h3><p>When the Founder or an authorised manager assigns work to your account, it will appear here.</p></div>';
  } catch(error) {
    console.error("MIG personal task list failed:",error);
    target.innerHTML = `<div class="surface empty-state"><h3>Your task list is unavailable</h3><p>${escapeHtml(error.code || error.message || "Check your account permissions.")}</p></div>`;
  }
}
async function loadMyProjects() {
  const target = $("myProjectList");
  if (!db || !auth?.currentUser) return;
  if (currentRole === "founder" || currentRole === "admin") { target.innerHTML = '<div class="surface empty-state">Use the organisation-wide project register to review all projects.</div>'; return; }
  if (myProjectsUnsubscribe) myProjectsUnsubscribe();
  target.innerHTML = '<div class="surface empty-state">Connecting to live project assignments…</div>';
  const assignedQuery = query(collection(db,"projects"),where("teamUids","array-contains",auth.currentUser.uid),limit(50));
  myProjectsUnsubscribe = onSnapshot(assignedQuery, snap => {
    const assigned = snap.docs.map(d => ({id:d.id,...d.data()}));
    renderPublishedCards(target,assigned,"No project assignments yet","When a project manager or Founder adds your account to a project team, it will appear here automatically.","project");
  }, error => {
    console.error("MIG assigned project listener failed:",error);
    target.innerHTML = `<div class="surface empty-state"><h2>Project assignments unavailable</h2><p>Firestore returned ${escapeHtml(error.code || "an error")}: ${escapeHtml(error.message || "Could not load assigned projects.")}</p><p>Check that your membership is approved and that your signed-in account UID is included in the project team. Ask the Founder to compare the UID shown on your profile with the project assignment.</p><button type="button" class="table-action" id="retryMyProjects">Retry project assignments</button></div>`;
  });
}
function showSuspendedAccount(profile) {
  window.__migWorkspaceReady = true;
  $("loading").hidden = true;
  $("signedOut").hidden = true;
  $("workspace").hidden = true;
  const gate = $("suspendedGate");
  if (!gate) return;
  $("suspensionReason").textContent = String(profile?.suspensionReason || "No reason was provided. Contact MIG management for clarification.");
  const rawDate = profile?.suspendedAt;
  const date = rawDate && typeof rawDate.toDate === "function" ? rawDate.toDate() : rawDate ? new Date(rawDate) : null;
  $("suspensionDate").textContent = date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Not recorded";
  gate.hidden = false;
}
function hideSuspendedAccount() {
  const gate = $("suspendedGate");
  if (gate) gate.hidden = true;
}
function showWorkspace() {
  window.__migWorkspaceReady = true;
  $("loading").hidden = true;
  $("signedOut").hidden = true;
  hideSuspendedAccount();
  $("workspace").hidden = false;
}
function showSignIn() {
  window.__migWorkspaceReady = true;
  $("loading").hidden = true;
  hideSuspendedAccount();
  $("workspace").hidden = true;
  $("signedOut").hidden = false;
}
function showStartupError(message) {
  window.__migWorkspaceReady = true;
  const loading = $("loading");
  loading.replaceChildren();
  const heading = document.createElement("strong");
  heading.textContent = "MIG workspace could not start";
  const detail = document.createElement("p");
  detail.textContent = message;
  const signIn = document.createElement("a");
  signIn.href = "../platform/";
  signIn.className = "primary-link";
  signIn.textContent = "Return to sign in";
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "primary-link";
  retry.style.marginLeft = "8px";
  retry.textContent = "Reload workspace";
  retry.addEventListener("click", () => location.reload());
  loading.append(heading, detail, signIn, retry);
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
function activeProjectMembers() {
  return memberCache.filter(member => member.status === "active");
}
function renderProjectMemberPicker() {
  const host = $("projectTeamPicker");
  if (!host) return;
  const search = $("projectTeamSearch");
  const term = search ? search.value.trim().toLowerCase() : "";
  const eligible = activeProjectMembers();
  const visible = eligible.filter(member => `${member.displayName} ${member.email}`.toLowerCase().includes(term));
  const selectedIds = [...selectedProjectTeamUids];
  const selectedMembers = selectedIds.map(uid => memberCache.find(member => member.uid === uid));
  $("projectTeamCount").textContent = `${selectedIds.length} selected`;
  $("projectTeamSelected").innerHTML = selectedIds.length ? selectedIds.map((uid,index) => {
    const member = selectedMembers[index];
    const label = member ? (member.displayName || member.email || uid) : `Previously assigned member (${uid.slice(0,8)}…)`;
    return `<span class="member-selection-chip">${escapeHtml(label)}<button type="button" data-remove-project-member="${escapeHtml(uid)}" aria-label="Remove ${escapeHtml(label)}">×</button></span>`;
  }).join("") : '<span class="muted">No team members selected yet.</span>';
  if (memberDirectoryState === "loading" || memberDirectoryState === "idle") {
    host.innerHTML = '<p class="muted">Loading approved member accounts… Existing project assignments will be preserved.</p>';
    return;
  }
  if (memberDirectoryState === "error") {
    host.innerHTML = '<p class="muted">The approved member directory could not load. Existing assignments are preserved, but new member selection is unavailable. Open Founder Control Centre and retry.</p>';
    return;
  }
  if (!eligible.length) {
    host.innerHTML = '<p class="muted">No approved member accounts are available yet. Approve members in Founder Control Centre first.</p>';
    return;
  }
  host.innerHTML = visible.length ? visible.map(member => `<label class="member-picker-option"><input type="checkbox" data-project-member="${escapeHtml(member.uid)}" ${selectedProjectTeamUids.has(member.uid) ? "checked" : ""}><span><strong>${escapeHtml(member.displayName || "Unnamed member")}</strong><small>${escapeHtml(member.email)} · ${escapeHtml(member.role.replaceAll("_"," ") || "Member")}</small></span></label>`).join("") : '<p class="muted">No approved members match that search.</p>';
}
function setProjectTeamSelection(uids) {
  // Preserve stored IDs even while the asynchronous member directory is loading.
  // Filtering against an empty cache here previously erased project teams on edit.
  selectedProjectTeamUids = new Set((Array.isArray(uids) ? uids : []).filter(uid => typeof uid === "string" && uid).slice(0,30));
  renderProjectMemberPicker();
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
    if ((isFounder || isOrgAdmin) && !protectedAccount) actions += `<button class="table-action reject" data-action="delete-account" data-uid="${uid}">Delete account</button>`;
    return `<tr data-member="${uid}"><td><strong>${escapeHtml(member.displayName || "Unnamed account")}</strong><small>${escapeHtml(member.email)}</small><small class="uid-short">${uid}</small>${member.application ? `<details class="application-review"><summary>View application</summary><p><strong>Reason:</strong> ${escapeHtml(member.application.joinReason || "Not supplied")}</p><p><strong>Department:</strong> ${escapeHtml(member.application.preferredDepartment || "Not specified")}</p><p><strong>Skills:</strong> ${escapeHtml(member.application.skills || "Not supplied")}</p><p><strong>Availability:</strong> ${escapeHtml(member.application.availability || "Not specified")}</p></details>` : ""}</td><td><span class="status-chip status-${status}">${status}</span></td><td><select class="member-role" aria-label="Role for ${escapeHtml(member.email)}" ${member.status==="pending"||member.status==="active"?"":"disabled"}>${roleOptions(member.role)}</select></td><td><select class="member-department" aria-label="Department for ${escapeHtml(member.email)}" ${member.status==="pending"||member.status==="active"?"":"disabled"}>${departmentOptions(member.departmentId)}</select></td><td class="action-cell">${actions}</td></tr>`;
  }).join("");
}
async function callFounderAdminGateway(route, data = {}) {
  if (!adminGatewayUrl || !auth?.currentUser) throw new Error('The secure MIG administration gateway is not configured.');
  const token = await getIdToken(auth.currentUser, true);
  const base = adminGatewayUrl.endsWith('/') ? adminGatewayUrl.slice(0, -1) : adminGatewayUrl;
  const response = await fetch(base + route, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.error || 'The secure administration request failed.');
  return payload.result || {};
}
function renderAdministratorControls() {
  const candidate = $('administratorCandidate');
  const eligible = memberCache.filter(member => member.status === 'active' && ROLES.includes(member.role) && member.uid !== auth?.currentUser?.uid && member.email.toLowerCase() !== ADMIN_EMAIL && !administratorCache.some(entry => entry.uid === member.uid && entry.active));
  if (candidate) { const previous = candidate.value; candidate.innerHTML = '<option value="">Select an approved member</option>' + eligible.map(member => '<option value="' + escapeHtml(member.uid) + '">' + escapeHtml((member.displayName || member.email) + ' · ' + member.email) + '</option>').join(''); if (eligible.some(member => member.uid === previous)) candidate.value = previous; $('grantAdministratorButton').disabled = eligible.length === 0; }
  const rows = $('administratorRows'); if (!rows) return;
  rows.innerHTML = administratorCache.length ? administratorCache.map(item => { const member = memberCache.find(entry => entry.uid === item.uid); const label = member ? (member.displayName || item.email) : item.email; return '<tr><td><strong>' + escapeHtml(label || 'Account') + '</strong><small>' + escapeHtml(item.email) + '</small><small class="uid-short">' + escapeHtml(item.uid) + '</small></td><td><span class="status-chip status-' + (item.active ? 'active' : 'suspended') + '">' + (item.active ? 'Active' : 'Revoked') + '</span></td><td>' + (item.active ? '<button class="table-action reject" type="button" data-revoke-administrator="' + escapeHtml(item.uid) + '">Revoke access</button>' : '<span class="muted">Access revoked</span>') + '</td></tr>'; }).join('') : '<tr><td colspan="3">No separately appointed administrators yet.</td></tr>';
}
async function loadAdministratorDirectory() {
  const requestId = ++administratorRequestSequence;
  const rows = $('administratorRows');
  const form = $('administratorForm');
  if (!rows || !form || !isFounder) return;
  form.hidden = false;
  rows.innerHTML = '<tr><td colspan="3">Checking secure Administrator access…</td></tr>';
  try {
    const result = await callFounderAdminGateway('/api/admin/listAdministrators');
    if (requestId !== administratorRequestSequence || !isFounder) return;
    administratorCache = Array.isArray(result.administrators) ? result.administrators : [];
    renderAdministratorControls();
  } catch (error) {
    if (requestId !== administratorRequestSequence || !isFounder) return;
    console.warn("Administrator directory request failed:", error);
    rows.innerHTML = '<tr><td colspan="3"><span>Administrator access could not be loaded. No access changes have been made.</span> <button class="table-action" type="button" data-retry-administrator-directory>Retry</button></td></tr>';
    form.hidden = false;
    const candidate = $('administratorCandidate');
    if (candidate && !candidate.options.length) candidate.innerHTML = '<option value="">Member list unavailable</option>';
    const grant = $('grantAdministratorButton');
    if (grant) grant.disabled = true;
  }
}
async function submitAdministratorAppointment(event) {
  event.preventDefault(); if (!isFounder) return; const uid = $('administratorCandidate').value; if (!uid) return showMessage('Select an approved member first.');
  const button = $('grantAdministratorButton'); button.disabled = true;
  try { await callFounderAdminGateway('/api/admin/setAdministratorAccess', { uid, active: true }); showMessage('Administrator access granted and recorded.'); $('administratorForm').reset(); await loadAdministratorDirectory(); }
  catch (error) { showMessage(error.message || 'Administrator access could not be granted.'); }
  finally { button.disabled = false; renderAdministratorControls(); }
}
async function revokeAdministratorAppointment(uid, button) {
  if (!isFounder || !uid || !window.confirm('Revoke this member’s Administrator access? Their ordinary membership remains unchanged.')) return; button.disabled = true;
  try { await callFounderAdminGateway('/api/admin/setAdministratorAccess', { uid, active: false }); showMessage('Administrator access revoked and recorded.'); await loadAdministratorDirectory(); }
  catch (error) { showMessage(error.message || 'Administrator access could not be revoked.'); button.disabled = false; }
}

async function deleteMemberAccountFromFounderPanel(uid, button, suppliedMember = null) {
  if ((!isFounder && !isOrgAdmin) || !uid || uid === auth?.currentUser?.uid) return;
  const member = suppliedMember || memberCache.find(item => item.uid === uid);
  if (!member) { showMessage("This member is no longer in the directory. Refresh and try again."); return; }
  const displayName = String(member.displayName || member.email || "this member").trim();
  if (!window.confirm("Permanently delete " + displayName + " from Firebase Authentication and MIG? This cannot be undone.")) return;
  const typed = window.prompt("Type this member's exact Firebase UID to confirm deletion:\n" + uid);
  if (typed === null || typed.trim() !== uid) { showMessage("Deletion cancelled. The UID did not match."); return; }
  button.disabled = true;
  try {
    await callFounderAdminGateway("/api/admin/deleteMemberAccount", { uid, confirmUid: uid });
    showMessage("Firebase account and MIG member profile deleted. Historical messages and audit records are retained.");
    if (isFounder) await loadFounderPanel(); else await loadAdminMemberDeletionDirectory();
  } catch (error) {
    console.error("MIG member account deletion failed:", error);
    showMessage(error.message || "The member account could not be deleted.");
    button.disabled = false;
  }
}
let adminDeletionMemberCache = [];
async function loadAdminMemberDeletionDirectory() {
  const host = $("adminMemberAccountRows");
  if (!host || !isOrgAdmin || isFounder) return;
  host.innerHTML = '<tr><td colspan="4">Loading member accounts…</td></tr>';
  try {
    const result = await callFounderAdminGateway("/api/admin/listMemberAccountsForDeletion");
    adminDeletionMemberCache = Array.isArray(result.members) ? result.members : [];
    renderAdminMemberDeletionRows();
  } catch (error) {
    console.error("Administrator member directory failed:", error);
    host.innerHTML = '<tr><td colspan="4">Member accounts could not be loaded. Check backend permissions and retry.</td></tr>';
  }
}
function renderAdminMemberDeletionRows() {
  const host = $("adminMemberAccountRows");
  if (!host) return;
  const query = String($("adminMemberSearch")?.value || "").trim().toLowerCase();
  const members = adminDeletionMemberCache.filter(member =>
    !query || [member.displayName, member.email, member.uid, member.status, member.role].join(" ").toLowerCase().includes(query)
  );
  host.innerHTML = members.length ? members.map(member => {
    const uid = escapeHtml(member.uid);
    return '<tr><td><strong>' + escapeHtml(member.displayName || "Unnamed account") + '</strong><small>' + escapeHtml(member.email || "Phone-based / no email") + '</small><small class="uid-short">' + uid + '</small></td><td>' + escapeHtml(member.status) + '</td><td>' + escapeHtml(String(member.role || "Member").replaceAll("_"," ")) + '</td><td><button type="button" class="table-action reject" data-admin-delete-member="' + uid + '">Delete account</button></td></tr>';
  }).join("") : '<tr><td colspan="4">No member accounts match this search.</td></tr>';
}

async function loadFounderPanel() {
  if (!db || !auth?.currentUser || !isFounder) return;
  memberDirectoryState = "loading";
  renderProjectMemberPicker();

  $("memberRows").innerHTML = '<tr><td colspan="5">Loading member directory…</td></tr>';
  $("auditRows").innerHTML = '<tr><td colspan="4">Loading audit history…</td></tr>';

  // Load each Founder panel section independently. Optional department or
  // audit failures must not prevent the member directory from rendering.
  try {
    if (memberDirectoryUnsubscribe) memberDirectoryUnsubscribe();
    memberDirectoryUnsubscribe = onSnapshot(
      query(collection(db, "userProfiles"), limit(100)),
      memberSnapshot => {
        memberCache = memberSnapshot.docs.map((item) => {
          const data = item.data();
          return {
            uid: item.id,
            displayName: String(data.displayName || ""),
            email: String(data.email || ""),
            status: String(data.status || "pending"),
            role: String(data.role || ""),
            departmentId: String(data.departmentId || ""),
            application: data.application && typeof data.application === "object" ? data.application : null,
            suspensionReason: String(data.suspensionReason || ""),
            suspendedAt: data.suspendedAt && typeof data.suspendedAt.toMillis === "function" ? data.suspendedAt.toMillis() : null,
            createdAt: data.createdAt && typeof data.createdAt.toMillis === "function"
              ? data.createdAt.toMillis()
              : null
          };
        }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        memberDirectoryState = "ready";
        $("memberCount").textContent =
          `${memberCache.length} member profile${memberCache.length === 1 ? "" : "s"}`;
        renderMemberRows();
        renderAdministratorControls();
        renderProjectMemberPicker();
        if (projectsUnsubscribe) loadProjects();
        renderTaskAssigneePicker();
      },
      error => {
        console.error("Founder live member directory failed:", error);
        memberDirectoryState = "error";
        memberCache = [];
        if (memberDirectoryUnsubscribe) memberDirectoryUnsubscribe();
        memberDirectoryUnsubscribe = null;
        renderProjectMemberPicker();
        $("memberCount").textContent = "Member directory unavailable";
        $("memberRows").innerHTML = '<tr><td colspan="5">The member directory is temporarily unavailable. Refresh the workspace or contact the Founder Office.</td></tr>';
      }
    );
  } catch (error) {
    console.error("Founder member directory failed:", error);
    memberDirectoryState = "error";
    memberDirectoryUnsubscribe = null;
    memberCache = [];
    $("memberCount").textContent = "Member directory unavailable";
    $("memberRows").innerHTML =
      '<tr><td colspan="5">The member directory could not load. Check the active Founder marker and Firestore read rules, then refresh.</td></tr>';
    showMessage(error.message || "Could not load member directory.");
  }

  try {
    const departmentSnapshot = await getDocs(
      query(collection(db, "departments"), limit(100))
    );
    departments = departmentSnapshot.docs.map((item) => ({
      id: item.id,
      name: String(item.data().name || item.data().title || item.id),
      active: item.data().active !== false
    })).filter((item) => item.active).sort((a, b) => a.name.localeCompare(b.name));
    renderMemberRows();
  } catch (error) {
    console.warn("Founder department directory unavailable:", error);
    departments = [];
    renderMemberRows();
  }

  try {
    const auditSnapshot = await getDocs(
      query(collection(db, "auditLogs"), limit(30))
    );
    const events = auditSnapshot.docs.map((item) => {
      const data = item.data();
      return {
        id: item.id,
        actorUid: String(data.actorUid || ""),
        targetUid: String(data.targetUid || ""),
        targetType: String(data.targetType || ""),
        targetId: String(data.targetId || ""),
        action: String(data.action || ""),
        createdAt: data.createdAt && typeof data.createdAt.toMillis === "function"
          ? data.createdAt.toMillis()
          : null
      };
    }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    $("auditRows").innerHTML = events.length
      ? events.map((event) => `<tr><td>${escapeHtml(event.action)}</td><td><small>${escapeHtml(event.actorUid)}</small></td><td><small>${escapeHtml(event.targetType ? event.targetType + ":" + event.targetId : event.targetUid)}</small></td><td>${event.createdAt ? new Date(event.createdAt).toLocaleString() : "—"}</td></tr>`).join("")
      : '<tr><td colspan="4">No administrative activity recorded yet.</td></tr>';
  } catch (error) {
    console.warn("Founder audit history unavailable:", error);
    $("auditRows").innerHTML =
      '<tr><td colspan="4">Audit history is currently unavailable.</td></tr>';
  }
  $("administratorForm").hidden = false;
  await loadAdministratorDirectory();
}
async function runMemberAction(button) {
  const row = button.closest("tr");
  const uid = button.dataset.uid;
  const role = row.querySelector(".member-role")?.value;
  const departmentId = row.querySelector(".member-department")?.value || null;
  const action = button.dataset.action;
  const suspensionReason = action === "suspend"
    ? String(window.prompt("Enter the reason for suspending this MIG member (required):") || "").trim()
    : "";
  if (action === "suspend" && (suspensionReason.length < 5 || suspensionReason.length > 500)) {
    showMessage("Enter a suspension reason between 5 and 500 characters. No changes were made.");
    return;
  }
  button.disabled = true;
  try {
    if (["approve", "change-role"].includes(action) && !ROLES.includes(role)) {
      throw new Error("Select an allowed operational role.");
    }
    const transitions = {
      approve: { from: "pending", to: "active", audit: "member.approved" },
      reject: { from: "pending", to: "rejected", audit: "member.rejected" },
      "change-role": { from: "active", to: "active", audit: "member.role_updated" },
      "change-department": { from: "active", to: "active", audit: "member.department_updated" },
      suspend: { from: "active", to: "suspended", audit: "member.suspended" },
      reactivate: { from: "suspended", to: "active", audit: "member.reactivated" }
    };
    const transition = transitions[action];
    if (!transition) throw new Error("Unsupported member action.");

    const profileRef = doc(db, "userProfiles", uid);
    const auditRef = doc(collection(db, "auditLogs"));
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(profileRef);
      if (!snapshot.exists() || snapshot.data().status !== transition.from) {
        throw new Error("This member's status has changed. Refresh the directory and try again.");
      }
      const beforeProfile = snapshot.data();
      if (action === "change-role" && beforeProfile.role === role) {
        throw new Error("That role is already assigned.");
      }
      if (action === "change-department" && (beforeProfile.departmentId || null) === departmentId) {
        throw new Error("That department is already assigned.");
      }
      const nextRole = action === "approve" || action === "change-role"
        ? role
        : (beforeProfile.role || null);
      const nextDepartment = action === "approve" || action === "change-department"
        ? departmentId
        : (beforeProfile.departmentId || null);
      const after = {
        status: transition.to,
        role: nextRole,
        departmentId: nextDepartment
      };
      const profileUpdate = {
        ...after,
        reviewedAt: serverTimestamp(),
        reviewedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp()
      };
      if (action === "suspend") {
        profileUpdate.suspensionReason = suspensionReason;
        profileUpdate.suspendedAt = serverTimestamp();
      } else if (action === "reactivate") {
        profileUpdate.suspensionReason = "";
        profileUpdate.suspendedAt = null;
      }
      transaction.update(profileRef, profileUpdate);
      transaction.set(auditRef, {
        actorUid: auth.currentUser.uid,
        targetUid: uid,
        action: transition.audit,
        before: {
          status: beforeProfile.status,
          role: beforeProfile.role || null,
          departmentId: beforeProfile.departmentId || null
        },
        after,
        createdAt: serverTimestamp()
      });
    });
    const successMessages = {
      approve: "Member approved.",
      reject: "Membership application rejected.",
      "change-role": "Member role updated.",
      "change-department": "Member department updated.",
      suspend: "Member access suspended.",
      reactivate: "Member access restored."
    };
    showMessage(successMessages[action]);
    await loadFounderPanel();
  } catch (error) {
    console.error("Founder member action failed:", error);
    showMessage(error.message || "The action could not be completed.");
    button.disabled = false;
  }
}
function projectDate(value) {
  if (!value) return "Date unavailable";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString();
}
function renderProjects(projects) {
  $("projectCount").textContent = `${projects.length} project record${projects.length === 1 ? "" : "s"}`;
  if (!projects.length) {
    $("projectList").innerHTML = '<div class="surface empty-state project-empty"><h2>No projects yet</h2><p>Create the first official MIG project record using the form above. No demonstration records are inserted.</p></div>';
    return;
  }
  $("projectList").innerHTML = projects.map(project => {
    const status = ["proposed","active","paused","completed","archived"].includes(project.status) ? project.status : "proposed";
    const discipline = String(project.discipline || "other").replaceAll("_"," ");
    const teamUids = Array.isArray(project.teamUids) ? project.teamUids : [];
    const teamNames = teamUids.map(uid => memberCache.find(member => member.uid === uid)?.displayName || memberCache.find(member => member.uid === uid)?.email || `Member ${uid.slice(0,8)}…`);
    return `<article class="project-card" data-project-id="${escapeHtml(project.id)}">
      <div class="project-card-meta"><span class="status-chip status-${status}">${status}</span><small>${escapeHtml(discipline)}</small><small>Department: ${escapeHtml(project.departmentName || "Unassigned")}</small><small>Updated ${escapeHtml(projectDate(project.updatedAt || project.createdAt))}</small></div>
      <h3>${escapeHtml(project.title || "Untitled project")}</h3>
      <p>${escapeHtml(project.summary || "No summary supplied.")}</p>
      ${project.objective ? `<p><strong>Delivery objective:</strong> ${escapeHtml(project.objective)}</p>` : ""}
      ${project.successCriteria ? `<p><strong>Success criteria:</strong> ${escapeHtml(project.successCriteria)}</p>` : ""}
      ${project.startDate || project.targetDate ? `<p class="muted">Planned: ${escapeHtml(project.startDate || "Not set")} · Target: ${escapeHtml(project.targetDate || "Not set")}</p>` : ""}
      <p class="muted project-team-summary"><strong>Team (${teamUids.length}):</strong> ${escapeHtml(teamNames.join(", ") || "No members assigned")}</p>
      <div class="project-card-actions"><select aria-label="Status for ${escapeHtml(project.title)}" data-project-status>${["proposed","active","paused","completed","archived"].map(value => `<option value="${value}" ${value === status ? "selected" : ""}>${value[0].toUpperCase()+value.slice(1)}</option>`).join("")}</select><button type="button" class="table-action" data-save-project-status>Save status</button><button type="button" class="table-action" data-edit-project="${escapeHtml(project.id)}">Edit</button><button type="button" class="table-action reject" data-archive-project="${escapeHtml(project.id)}" ${status === "archived" ? "disabled" : ""}>Archive</button>${ENABLE_PROJECT_DEPARTMENT_DELETE ? `<button type="button" class="table-action reject" data-delete-record="project" data-record-id="${escapeHtml(project.id)}">Delete permanently</button>` : ""}</div>
    </article>`;
  }).join("");
}
async function loadProjects() {
  if (!isOrgAdmin || !db) {
    $("projectsManager").hidden = true;
    $("projectsRestricted").hidden = false;
    return;
  }
  await loadDepartments();
  $("projectsRestricted").hidden = true;
  $("projectsManager").hidden = false;
  if (projectsUnsubscribe) projectsUnsubscribe();
  $("projectList").innerHTML = '<div class="surface empty-state">Connecting to live project records…</div>';
  const projectsQuery = query(collection(db,"projects"),limit(50));
  projectsUnsubscribe = onSnapshot(projectsQuery, snapshot => {
    const projects = snapshot.docs.map(item => ({id:item.id,...item.data()}));
    projects.sort((a,b) => {
      const time = value => value && typeof value.toMillis === "function" ? value.toMillis() : new Date(value || 0).getTime();
      return time(b.updatedAt || b.createdAt) - time(a.updatedAt || a.createdAt);
    });
    renderProjects(projects);
  }, error => {
    console.error("MIG project register listener failed:", error);
    $("projectCount").textContent = "Project register unavailable";
    $("projectList").innerHTML = '<div class="surface empty-state"><h2>Could not load projects</h2><p>Firestore denied or could not complete this request. Confirm your active Administrator marker, Firestore rules deployment and database availability, then retry.</p></div>';
    showMessage(error.message || "Could not connect to live project updates.");
  });
}
function resetProjectEditor() {
  editingProjectId = null;
  editingProjectTeamUids = [];
  $("projectForm").reset();
  renderProjectDepartmentOptions();
  selectedProjectTeamUids.clear();
  renderProjectMemberPicker();
  $("projectForm").querySelector("h2").textContent = "Create a project";
  $("projectForm").querySelector('button[type="submit"]').textContent = "Create project";
  $("cancelProjectEdit").hidden = true;
}

async function editProject(id) {
  if (!isOrgAdmin || !db || !id) return;
  try {
    const snapshot = await getDoc(doc(db,"projects",id));
    if (!snapshot.exists()) { showMessage("This project could not be found."); return; }
    const data = snapshot.data();
    editingProjectId = id;
    editingProjectTeamUids = Array.isArray(data.teamUids) ? [...data.teamUids] : [];
    $("projectTitle").value = String(data.title || "");
    $("projectSummary").value = String(data.summary || "");
    $("projectObjective").value = String(data.objective || "");
    $("projectSuccessCriteria").value = String(data.successCriteria || "");
    $("projectStartDate").value = String(data.startDate || "");
    $("projectTargetDate").value = String(data.targetDate || "");
    renderProjectDepartmentOptions(String(data.departmentId || ""), String(data.departmentName || ""));
    $("projectDiscipline").value = data.discipline || "other";
    $("projectDiscipline").dispatchEvent(new Event("change",{bubbles:true}));
    setProjectTeamSelection(Array.isArray(data.teamUids) ? data.teamUids : []);
    $("projectStatus").value = data.status || "proposed";
    $("projectForm").querySelector("h2").textContent = "Edit project";
    $("projectForm").querySelector('button[type="submit"]').textContent = "Save changes";
    $("cancelProjectEdit").hidden = false;
    $("projectForm").scrollIntoView({behavior:"smooth",block:"center"});
    $("projectTitle").focus();
  } catch(error) {
    console.error("MIG project load for editing failed:",error);
    showMessage(error.message || "Project could not be opened for editing.");
  }
}

async function archiveProject(id) {
  if (!isOrgAdmin || !db || !id) return;
  if (!window.confirm("Archive this project? It will remain in the register and can be restored later.")) return;
  try {
    await updateDoc(doc(db,"projects",id),{status:"archived",updatedAt:serverTimestamp()});
    if (editingProjectId === id) resetProjectEditor();
    showMessage("Project archived. Its record has been preserved.");
    await loadProjects();
  } catch(error) {
    console.error("MIG project archive failed:",error);
    showMessage(error.message || "Project could not be archived.");
  }
}

async function createProject(event) {
  event.preventDefault();
  if (!isOrgAdmin || !auth?.currentUser || !db) return;
  const title = $("projectTitle").value.trim();
  const summary = $("projectSummary").value.trim();
  const objective = $("projectObjective").value.trim();
  const successCriteria = $("projectSuccessCriteria").value.trim();
  const startDate = $("projectStartDate").value;
  const targetDate = $("projectTargetDate").value;
  const status = $("projectStatus").value;
  const discipline = $("projectDiscipline").value;
  const departmentId = $("projectDepartment")?.value || "";
  const assignedDepartment = departments.find(item => item.id === departmentId);
  const teamUids = (isFounder ? [...selectedProjectTeamUids] : [...editingProjectTeamUids]).slice(0,30);
  if (isFounder && memberDirectoryState !== "ready") { showMessage("The approved member directory is still loading or unavailable. Wait for it to load before saving a project team."); return; }
  if (!title || !summary) { showMessage("Enter a project name and summary."); return; }
  if (startDate && targetDate && targetDate < startDate) { showMessage("The target delivery date cannot be earlier than the planned start date."); return; }
  const submit = $("projectForm").querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const payload = {title,summary,objective,successCriteria,startDate:startDate || "",targetDate:targetDate || "",status,discipline,teamUids,departmentId:departmentId || null,departmentName:assignedDepartment?.name || "",updatedAt:serverTimestamp()};
    if (isFounder) {
      payload.teamRoster = teamUids.map(uid => {
        const member = memberCache.find(item => item.uid === uid);
        return {uid,displayName:String(member?.displayName || "MIG member").trim().slice(0,120)};
      });
    }
    if (editingProjectId) {
      await updateDoc(doc(db,"projects",editingProjectId),payload);
      showMessage("Project details updated.");
    } else {
      await addDoc(collection(db,"projects"),{
        ...payload,
        projectType:"cross-functional",
        ownerUid:auth.currentUser.uid,
        ownerName:auth.currentUser.displayName || auth.currentUser.email || "MIG Founder",
        createdAt:serverTimestamp()
      });
      showMessage("Project saved to the MIG register.");
    }
    resetProjectEditor();
    await loadProjects();
  } catch(error) {
    console.error("MIG project save failed:",error);
    showMessage(`Project save failed (${error.code || "unknown"}): ${error.message || "Check project permissions and try again."}`);
  } finally {
    submit.disabled = false;
  }
}
async function saveProjectStatus(button) {
  if (!isOrgAdmin || !db) return;
  const card = button.closest("[data-project-id]");
  const id = card?.dataset.projectId;
  const status = card?.querySelector("[data-project-status]")?.value;
  if (!id || !["proposed","active","paused","completed","archived"].includes(status)) return;
  button.disabled = true;
  try {
    await updateDoc(doc(db,"projects",id), {status,updatedAt:serverTimestamp()});
    showMessage("Project status updated.");
    await loadProjects();
  } catch (error) {
    console.error("MIG project update failed:", error);
    showMessage(error.message || "Project status could not be updated.");
    button.disabled = false;
  }
}


function renderPublishedCards(target, items, emptyTitle, emptyText, kind) {
  if (!items.length) {
    target.innerHTML = `<div class="surface empty-state"><h2>${emptyTitle}</h2><p>${emptyText}</p></div>`;
    return;
  }
  target.innerHTML = items.map(item => {
    const link = kind === "resource" && /^https:\/\//i.test(item.url || "")
      ? `<a class="module-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Open resource ↗</a>`
      : "";
    let actions = "";
    if (isOrgAdmin && kind === "department") {
      const archived = item.active === false;
      actions = `<div class="project-card-actions"><button type="button" class="table-action" data-edit-department="${escapeHtml(item.id)}">Edit</button>${archived ? `<button type="button" class="table-action approve" data-restore-department="${escapeHtml(item.id)}">Restore</button>` : `<button type="button" class="table-action reject" data-archive-department="${escapeHtml(item.id)}">Archive</button>`}${isFounder && ENABLE_PROJECT_DEPARTMENT_DELETE ? `<button type="button" class="table-action reject" data-delete-record="department" data-record-id="${escapeHtml(item.id)}">Delete permanently</button>` : ""}</div>`;
    } else if (isOrgAdmin && kind === "resource") {
      const unpublished = item.published === false;
      actions = `<div class="project-card-actions"><button type="button" class="table-action" data-edit-resource="${escapeHtml(item.id)}">Edit</button>${unpublished ? `<button type="button" class="table-action approve" data-republish-resource="${escapeHtml(item.id)}">Republish</button>` : `<button type="button" class="table-action reject" data-unpublish-resource="${escapeHtml(item.id)}">Unpublish</button>`}${ENABLE_PERMANENT_DELETE ? `<button type="button" class="table-action reject" data-delete-record="resource" data-record-id="${escapeHtml(item.id)}">Delete permanently</button>` : ""}</div>`;
    }
    const stateLabel = kind === "department" && item.active === false ? "Archived" : kind === "resource" && item.published === false ? "Unpublished" : "Published";
    const departmentDetails = kind === "department" ? [
      item.departmentCode ? `<span class="role-pill">${escapeHtml(item.departmentCode)}</span>` : "",
      item.mandate ? `<p><strong>Mandate:</strong> ${escapeHtml(item.mandate)}</p>` : "",
      item.responsibilities ? `<p><strong>Responsibilities:</strong> ${escapeHtml(item.responsibilities)}</p>` : "",
      item.objectives ? `<p><strong>Objectives:</strong> ${escapeHtml(item.objectives)}</p>` : ""
    ].join("") : "";
    return `<article class="surface module-card" data-record-id="${escapeHtml(item.id || "")}"><h3>${escapeHtml(item.title || item.name || "Untitled")}</h3>${departmentDetails}<p>${escapeHtml(item.summary || "No description supplied.")}</p>${link}<small>${stateLabel} · ${escapeHtml(projectDate(item.updatedAt || item.createdAt))}</small>${actions}</article>`;
  }).join("");
}
async function deleteOrganisationRecord(kind, id) {
  if (!ENABLE_PROJECT_DEPARTMENT_DELETE || !isOrgAdmin || !db || !id) return;
  if (!["project", "department"].includes(kind)) return;
  if (kind === "department" && !isFounder) {
    showMessage("Only the Founder can permanently delete a department.");
    return;
  }

  try {
    let title = "";
    if (kind === "project") {
      const snapshot = await getDoc(doc(db, "projects", id));
      if (!snapshot.exists()) { showMessage("This project no longer exists."); return; }
      title = String(snapshot.data().title || "Untitled project");
      if (!window.confirm("Permanently delete “" + title + "”? Assigned members will immediately lose access to this project.")) return;
    } else {
      const [departmentSnap, publicSnap] = await Promise.all([
        getDoc(doc(db, "departments", id)),
        getDoc(doc(db, "publicContent", id))
      ]);
      if (!departmentSnap.exists() && !publicSnap.exists()) {
        showMessage("This department no longer exists.");
        return;
      }
      if (publicSnap.exists() && publicSnap.data().type !== "department") {
        throw new Error("The matching public-content record is not a department. Nothing was deleted.");
      }
      const data = departmentSnap.exists() ? departmentSnap.data() : publicSnap.data();
      title = String(data.name || data.title || "Untitled department");
      if (!window.confirm("Permanently delete the department “" + title + "” and its published directory entry? This cannot be undone.")) return;
    }

    const confirmation = window.prompt("Type the exact " + kind + " name to permanently delete it:\n" + title);
    if (confirmation !== title) {
      showMessage("Deletion cancelled. The name did not match.");
      return;
    }

    // All destructive checks, permission enforcement, deletion and audit
    // recording happen in the trusted Firebase callable, never in the browser.
    await callMigAdminFunction("deleteOrganisationRecord", {
      kind,
      id,
      confirmDelete: true
    });

    if (kind === "project") {
      if (editingProjectId === id) resetProjectEditor();
      showMessage("Project permanently deleted.");
      await loadProjects();
    } else {
      if (editingDepartmentId === id) resetDepartmentEditor();
      showMessage("Department and its public directory entry permanently deleted.");
      await Promise.all([loadDepartments(), loadFounderPanel()]);
    }
  } catch (error) {
    console.error("MIG organisation-record deletion failed:", error);
    showMessage(error.message || "The record could not be deleted.");
  }
}
function renderProjectDepartmentOptions(selectedId = "", selectedName = "") {
  const select = $("projectDepartment");
  if (!select) return;
  const options = ['<option value="">No department assignment</option>'];
  const activeDepartments = Array.isArray(departments) ? departments : [];
  activeDepartments.forEach(item => {
    options.push('<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.name) + '</option>');
  });
  if (selectedId && !activeDepartments.some(item => item.id === selectedId)) {
    options.push('<option value="' + escapeHtml(selectedId) + '">' + escapeHtml(selectedName || "Previously assigned department") + '</option>');
  }
  select.innerHTML = options.join("");
  select.value = selectedId || "";
}

async function loadDepartments() {
  const target = $("departmentList");
  if (!db) return;
  target.innerHTML = '<div class="surface empty-state">Loading departments from Firestore…</div>';
  try {
    let items = [];
    if (isOrgAdmin) {
      const [departmentSnap, publicSnap] = await Promise.all([
        getDocs(query(collection(db,"departments"),limit(100))),
        getDocs(query(collection(db,"publicContent"),where("published","==",true),limit(100)))
      ]);
      const canonicalIds = new Set(departmentSnap.docs.map(item => item.id));
      const legacy = publicSnap.docs
        .map(item => ({id:item.id,...item.data()}))
        .filter(item => item.type === "department");
      const migration = writeBatch(db);
      let migrationCount = 0;
      for (const item of legacy) {
        if (canonicalIds.has(item.id)) continue;
        migration.set(doc(db,"departments",item.id), {
          name:String(item.title || item.name || "Untitled department"),
          title:String(item.title || item.name || "Untitled department"),
          summary:String(item.summary || ""),
          published:true,
          active:true,
          createdAt:item.createdAt || serverTimestamp(),
          updatedAt:item.updatedAt || serverTimestamp(),
          createdBy:String(item.createdBy || auth.currentUser.uid)
        },{merge:true});
        migrationCount++;
      }
      if (migrationCount) await migration.commit();
      const refreshed = migrationCount
        ? await getDocs(query(collection(db,"departments"),limit(100)))
        : departmentSnap;
      items = refreshed.docs.map(item => ({id:item.id,...item.data()}));
      departments = refreshed.docs.map(item => ({
        id:item.id,
        name:String(item.data().name || item.data().title || item.id),
        active:item.data().active !== false
      })).filter(item => item.active).sort((a,b) => a.name.localeCompare(b.name));
    } else {
      const snap = await getDocs(query(collection(db,"publicContent"),where("published","==",true),limit(100)));
      items = snap.docs.map(item => ({id:item.id,...item.data()})).filter(item => item.type === "department");
    }
    renderProjectDepartmentOptions($("projectDepartment")?.value || "");
    items.sort((a,b) => String(a.title || a.name || "").localeCompare(String(b.title || b.name || "")));
    renderPublishedCards(target,items,"No departments available","The organisation directory has no department records yet.","department");
  } catch (error) {
    console.error("MIG departments failed:",error);
    target.innerHTML = `<div class="surface empty-state"><h2>Department register unavailable</h2><p>Firestore returned ${escapeHtml(error.code || "an error")}: ${escapeHtml(error.message || "Could not load departments.")}</p><p>Check the signed-in account's active Administrator marker and the deployed department/publicContent rules.</p></div>`;
    showMessage(error.message || "Could not load departments.");
  }
}
async function loadResources() {
  const target = $("resourceList");
  if (!db) return;
  target.innerHTML = '<div class="surface empty-state">Loading resources…</div>';
  try {
    const source = isOrgAdmin
      ? query(collection(db,"publicContent"),limit(100))
      : query(collection(db,"publicContent"),where("published","==",true),limit(100));
    const snap = await getDocs(source);
    const items = snap.docs.map(d => ({id:d.id,...d.data()}))
      .filter(d => d.type === "resource" && (isOrgAdmin || d.published === true));
    items.sort((a,b) => String(a.title || "").localeCompare(String(b.title || "")));
    renderPublishedCards(target,items,"No published resources","The resource library is empty until an administrator publishes its first item.","resource");
  } catch (error) {
    console.error("MIG resources failed:",error);
    target.innerHTML = '<div class="surface empty-state"><h2>Resource library unavailable</h2><p>Could not load resources. Check Firestore connectivity and access rules.</p></div>';
    showMessage(error.message || "Could not load resources.");
  }
}
async function publishDepartment(event) {
  event.preventDefault();
  if (!isOrgAdmin || !auth?.currentUser || !db) return;
  const title = $("departmentName").value.trim();
  const summary = $("departmentSummary").value.trim();
  const departmentCode = $("departmentCode").value.trim().toUpperCase();
  const mandate = $("departmentMandate").value.trim();
  const responsibilities = $("departmentResponsibilities").value.trim();
  const objectives = $("departmentObjectives").value.trim();
  if (!title || !summary) { showMessage("Enter a department name and purpose."); return; }
  if (departmentCode && !/^[A-Z0-9-]{2,16}$/.test(departmentCode)) { showMessage("Department code must use 2–16 letters, numbers or hyphens."); return; }
  const submit = $("departmentForm").querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const departmentRef = editingDepartmentId
      ? doc(db,"departments",editingDepartmentId)
      : doc(collection(db,"departments"));
    const publicRef = doc(db,"publicContent",departmentRef.id);
    const now = serverTimestamp();
    const departmentPayload = {
      name:title,title,summary,departmentCode,mandate,responsibilities,objectives,
      published:true,active:true,updatedAt:now,updatedBy:auth.currentUser.uid
    };
    const publicPayload = {
      type:"department",title,summary,departmentCode,mandate,responsibilities,objectives,
      published:true,updatedAt:now,updatedBy:auth.currentUser.uid
    };
    const batch = writeBatch(db);
    batch.set(departmentRef,{
      ...departmentPayload,
      ...(editingDepartmentId ? {} : {createdAt:now,createdBy:auth.currentUser.uid})
    },{merge:true});
    batch.set(publicRef,{
      ...publicPayload,
      ...(editingDepartmentId ? {} : {createdAt:now,createdBy:auth.currentUser.uid})
    },{merge:true});
    await batch.commit();
    showMessage(editingDepartmentId ? "Department updated in the organisation register." : "Department created in Firestore and published.");
    resetDepartmentEditor();
    await Promise.all([loadDepartments(),loadFounderPanel()]);
  } catch(error) {
    console.error("MIG department save failed:",error);
    showMessage(error.message || "Department could not be saved.");
  } finally {
    submit.disabled = false;
  }
}
function resetDepartmentEditor() {
  editingDepartmentId = null;
  $("departmentForm").reset();
  $("departmentForm").querySelector("h2").textContent = "Create a department";
  $("departmentForm").querySelector('button[type="submit"]').textContent = "Create department";
  $("cancelDepartmentEdit").hidden = true;
}
async function restoreDepartment(id) {
  if (!isOrgAdmin || !db || !id || !auth?.currentUser) return;
  try {
    const departmentRef = doc(db,"departments",id);
    const snapshot = await getDoc(departmentRef);
    if (!snapshot.exists()) throw new Error("The canonical department record was not found.");
    const department = snapshot.data();
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(departmentRef,{active:true,published:true,updatedAt:now,updatedBy:auth.currentUser.uid});
    batch.set(doc(db,"publicContent",id),{
      type:"department",
      title:String(department.title || department.name || id),
      summary:String(department.summary || ""),
      departmentCode:String(department.departmentCode || ""),
      mandate:String(department.mandate || ""),
      responsibilities:String(department.responsibilities || ""),
      objectives:String(department.objectives || ""),
      published:true,
      updatedAt:now,
      updatedBy:auth.currentUser.uid
    },{merge:true});
    await batch.commit();
    showMessage("Department restored to the published directory.");
    await Promise.all([loadDepartments(),loadFounderPanel()]);
  } catch(error) {
    console.error("MIG department restore failed:",error);
    showMessage(error.message || "Department could not be restored.");
  }
}

async function archiveDepartment(id) {
  if (!isOrgAdmin || !db || !id || !auth?.currentUser) return;
  if (!window.confirm("Archive this department? Its history and member references will be preserved, but it will disappear from the public directory.")) return;
  try {
    const departmentRef = doc(db,"departments",id);
    const departmentSnap = await getDoc(departmentRef);
    if (!departmentSnap.exists()) throw new Error("The canonical department record was not found.");
    const department = departmentSnap.data();
    const publicRef = doc(db,"publicContent",id);
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(departmentRef,{active:false,updatedAt:now,updatedBy:auth.currentUser.uid});
    batch.set(publicRef,{
      type:"department",
      title:String(department.title || department.name || id),
      summary:String(department.summary || ""),
      departmentCode:String(department.departmentCode || ""),
      mandate:String(department.mandate || ""),
      responsibilities:String(department.responsibilities || ""),
      objectives:String(department.objectives || ""),
      published:false,
      updatedAt:now,
      updatedBy:auth.currentUser.uid
    },{merge:true});
    await batch.commit();
    showMessage("Department archived. Its records have been preserved.");
    await Promise.all([loadDepartments(),loadFounderPanel()]);
  } catch(error) {
    console.error("MIG department archive failed:",error);
    showMessage(error.message || "Department could not be archived.");
  }
}

async function editDepartment(id) {
  if (!isOrgAdmin || !db || !id) return;
  try {
    const [departmentSnapshot,publicSnapshot] = await Promise.all([
      getDoc(doc(db,"departments",id)),getDoc(doc(db,"publicContent",id))
    ]);
    const data = departmentSnapshot.exists() ? departmentSnapshot.data() : publicSnapshot.data();
    if (!data || (publicSnapshot.exists() && publicSnapshot.data().type !== "department")) {
      showMessage("This department could not be found.");
      return;
    }
    editingDepartmentId = id;
    $("departmentName").value = data.title || data.name || "";
    $("departmentCode").value = data.departmentCode || "";
    $("departmentSummary").value = data.summary || "";
    $("departmentMandate").value = data.mandate || "";
    $("departmentResponsibilities").value = data.responsibilities || "";
    $("departmentObjectives").value = data.objectives || "";
    $("departmentForm").querySelector("h2").textContent = "Edit department";
    $("departmentForm").querySelector('button[type="submit"]').textContent = "Save changes";
    $("cancelDepartmentEdit").hidden = false;
    $("departmentForm").scrollIntoView({behavior:"smooth",block:"center"});
    $("departmentName").focus();
  } catch(error) {
    console.error("MIG department load for editing failed:",error);
    showMessage(error.message || "Department could not be opened for editing.");
  }
}
function resetResourceEditor() {
  editingResourceId = null;
  $("resourceForm").reset();
  $("resourceForm").querySelector("h2").textContent = "Publish a resource";
  $("resourceForm").querySelector('button[type="submit"]').textContent = "Publish resource";
  $("cancelResourceEdit").hidden = true;
}

async function editResource(id) {
  if (!isOrgAdmin || !db || !id) return;
  try {
    const snapshot = await getDoc(doc(db,"publicContent",id));
    if (!snapshot.exists() || snapshot.data().type !== "resource") {
      showMessage("This resource could not be found.");
      return;
    }
    const data = snapshot.data();
    editingResourceId = id;
    $("resourceTitle").value = String(data.title || "");
    $("resourceSummary").value = String(data.summary || "");
    $("resourceUrl").value = String(data.url || "");
    $("resourceForm").querySelector("h2").textContent = "Edit resource";
    $("resourceForm").querySelector('button[type="submit"]').textContent = "Save changes";
    $("cancelResourceEdit").hidden = false;
    $("resourceForm").scrollIntoView({behavior:"smooth",block:"center"});
    $("resourceTitle").focus();
  } catch(error) {
    console.error("MIG resource load for editing failed:",error);
    showMessage(error.message || "Resource could not be opened for editing.");
  }
}

async function republishResource(id) {
  if (!isOrgAdmin || !db || !id || !auth?.currentUser) return;
  try {
    await updateDoc(doc(db,"publicContent",id),{published:true,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid});
    showMessage("Resource republished.");
    await loadResources();
  } catch(error) {
    console.error("MIG resource republish failed:",error);
    showMessage(error.message || "Resource could not be republished.");
  }
}

async function unpublishResource(id) {
  if (!isOrgAdmin || !db || !id) return;
  if (!window.confirm("Unpublish this resource? It will be hidden from members but retained for future restoration.")) return;
  try {
    await updateDoc(doc(db,"publicContent",id),{published:false,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid});
    if (editingResourceId === id) resetResourceEditor();
    showMessage("Resource unpublished. Its record has been preserved.");
    await loadResources();
  } catch(error) {
    console.error("MIG resource unpublish failed:",error);
    showMessage(error.message || "Resource could not be unpublished.");
  }
}

async function publishResource(event) {
  event.preventDefault();
  if (!isOrgAdmin || !auth?.currentUser || !db) return;
  const title = $("resourceTitle").value.trim();
  const summary = $("resourceSummary").value.trim();
  const url = $("resourceUrl").value.trim();
  if (!title || !summary || !/^https:\/\//i.test(url)) { showMessage("Use a valid HTTPS resource link."); return; }
  try {
    const payload = {type:"resource",title,summary,url,published:true,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid};
    if (editingResourceId) {
      await updateDoc(doc(db,"publicContent",editingResourceId),payload);
      showMessage("Resource updated and published.");
    } else {
      await addDoc(collection(db,"publicContent"),{...payload,createdAt:serverTimestamp(),createdBy:auth.currentUser.uid});
      showMessage("Resource published.");
    }
    resetResourceEditor();
    await loadResources();
  } catch(error) {
    console.error("MIG resource save failed:",error);
    showMessage(error.message || "Resource could not be saved.");
  }
}
let announcementQueue = [];
let announcementReceipts = new Set();
let announcementItemsCache = [];

function announcementDate(value) {
  if (!value) return "Recently published";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "Recently published" : date.toLocaleString();
}
function announcementReceiptId(announcementId, uid) {
  return String(announcementId).replace(/[^a-zA-Z0-9_-]/g,"_") + "_" + uid;
}
function renderAnnouncementItems(items) {
  const target = $("announcementList");
  if (target) {
    target.innerHTML = items.length ? items.map(item => `
      <article class="surface announcement-card">
        <div class="announcement-card-top"><span class="announcement-label">MIG · OFFICIAL</span>${item.important ? '<span class="announcement-important">IMPORTANT</span>' : ''}</div>
        <h2>${escapeHtml(item.title || "MIG announcement")}</h2>
        <p>${escapeHtml(item.message || "")}</p>
        <small>${escapeHtml(announcementDate(item.createdAt))}</small>
        ${isFounder ? `<div class="operation-actions"><button type="button" data-edit-announcement="${escapeHtml(item.id)}">Edit</button><button type="button" data-delete-announcement="${escapeHtml(item.id)}">Delete</button></div>` : ""}
      </article>`).join("") : '<div class="surface empty-state"><h2>No announcements yet</h2><p>Official MIG updates will appear here.</p></div>';
  }
  announcementQueue = items.filter(item => !announcementReceipts.has(item.id));
  const activePopupId = $("announcementPopup").dataset.announcementId;
  if (activePopupId && !announcementQueue.some(item => item.id === activePopupId)) $("announcementPopup").hidden = true;
  if (announcementQueue.length && $("announcementPopup").hidden) showNextAnnouncement();
}
function loadAnnouncements() {
  const target = $("announcementList");
  if (!db || !auth?.currentUser || (!isFounder && currentProfile?.status !== "active")) {
    if (target) target.innerHTML = '<div class="surface empty-state"><h2>Announcements are for approved members</h2><p>Your announcement access will be available when your MIG membership is active.</p></div>';
    return;
  }
  if (announcementsUnsubscribe) announcementsUnsubscribe();
  if (announcementReceiptsUnsubscribe) announcementReceiptsUnsubscribe();
  if (target) target.innerHTML = '<div class="surface empty-state">Connecting to live official announcements…</div>';
  const publishedQuery = query(collection(db,"announcements"),where("published","==",true),limit(50));
  const receiptsQuery = query(collection(db,"announcementReads"),where("uid","==",auth.currentUser.uid),limit(100));
  announcementsUnsubscribe = onSnapshot(publishedQuery, snapshot => {
    const items = snapshot.docs.map(item => ({id:item.id,...item.data()}));
    items.sort((a,b) => {
      const time = value => value && typeof value.toMillis === "function" ? value.toMillis() : new Date(value || 0).getTime();
      return time(b.createdAt) - time(a.createdAt);
    });
    announcementItemsCache = items;
    renderAnnouncementItems(announcementItemsCache);
  }, error => {
    console.error("MIG live announcement listener failed:",error);
    if (target) target.innerHTML = '<div class="surface empty-state"><h2>Announcements unavailable</h2><p>Check your connection and announcement access permissions.</p></div>';
  });
  announcementReceiptsUnsubscribe = onSnapshot(receiptsQuery, snapshot => {
    announcementReceipts = new Set(snapshot.docs.map(item => item.data().announcementId));
    renderAnnouncementItems(announcementItemsCache);
  }, error => console.error("MIG announcement receipt listener failed:",error));
}

function showNextAnnouncement() {
  const item = announcementQueue[0];
  if (!item) { $("announcementPopup").hidden = true; return; }
  $("announcementPopupTitle").textContent = item.title || "MIG announcement";
  $("announcementPopupMessage").textContent = item.message || "";
  $("announcementPopupDate").textContent = announcementDate(item.createdAt);
  $("announcementPopupBadge").hidden = !item.important;
  $("announcementPopup").dataset.announcementId = item.id;
  $("announcementPopup").hidden = false;
}
async function dismissAnnouncement() {
  const id = $("announcementPopup").dataset.announcementId;
  if (!id || !auth?.currentUser) { $("announcementPopup").hidden = true; return; }
  try {
    await setDoc(doc(db,"announcementReads",announcementReceiptId(id,auth.currentUser.uid)),{
      announcementId:id,uid:auth.currentUser.uid,dismissedAt:serverTimestamp()
    });
    announcementReceipts.add(id);
    announcementQueue = announcementQueue.filter(item => item.id !== id);
    showNextAnnouncement();
  } catch(error) {
    console.error("MIG announcement acknowledgement failed:",error);
    showMessage("Could not save your acknowledgement. Please try again.");
  }
}
async function handleAnnouncementAction(event) {
  const edit=event.target.closest("[data-edit-announcement]");
  const remove=event.target.closest("[data-delete-announcement]");
  if(!isFounder||(!edit&&!remove))return;
  const id=(edit||remove).dataset.editAnnouncement||(edit||remove).dataset.deleteAnnouncement;
  const ref=doc(db,"announcements",id);
  if(edit){
    const snap=await getDoc(ref);if(!snap.exists())return;
    const current=snap.data();
    const title=window.prompt("Edit announcement title:",current.title||"");
    if(title===null)return;
    const message=window.prompt("Edit announcement message:",current.message||"");
    if(message===null)return;
    if(!title.trim()||!message.trim()||title.trim().length>120||message.trim().length>4000){showMessage("Title and message are required and must fit the allowed lengths.");return;}
    try{await updateDoc(ref,{title:title.trim(),message:message.trim(),updatedAt:serverTimestamp()});showMessage("Announcement updated.");await loadAnnouncements();}
    catch(error){console.error(error);showMessage("Announcement could not be updated.");}
  }else if(window.confirm("Delete this official announcement?")){
    try{await deleteDoc(ref);showMessage("Announcement deleted.");await loadAnnouncements();}
    catch(error){console.error(error);showMessage("Announcement could not be deleted.");}
  }
}
async function publishAnnouncement(event) {
  event.preventDefault();
  if (!isFounder || !auth?.currentUser || !db) return;
  const title = $("announcementTitle").value.trim();
  const message = $("announcementMessage").value.trim();
  if (!title || !message) { showMessage("Enter an announcement title and message."); return; }
  const button = $("announcementForm").querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await addDoc(collection(db,"announcements"),{
      title,message,important:$("announcementImportant").checked,
      published:true,createdBy:auth.currentUser.uid,
      createdAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    $("announcementForm").reset();
    showMessage("Announcement published to approved MIG members.");
    await loadAnnouncements();
  } catch(error) {
    console.error("MIG announcement publishing failed:",error);
    showMessage(error.message || "Announcement could not be published.");
  } finally { button.disabled = false; }
}

let activeChatRoom = null;
let chatReadReceiptsUnsubscribe = null;
let chatTypingUnsubscribe = null;
let chatMessagesSnapshot = null;
let chatReadReceiptCache = [];
let chatTypingActive = false;
let chatMessagesUnsubscribe = null;
let documentsUnsubscribe = null;
let chatRoomsCache = [];
let chatRoomRestoreAttempted = false;
let chatMemberCache = [];
let chatMemberDirectoryLoaded = false;
let selectedGroupChatMemberUids = new Set();

function stopChatListener() {
  if (chatMessagesUnsubscribe) chatMessagesUnsubscribe();
  if (chatReadReceiptsUnsubscribe) chatReadReceiptsUnsubscribe();
  if (chatTypingUnsubscribe) chatTypingUnsubscribe();
  chatMessagesUnsubscribe = null;
  chatReadReceiptsUnsubscribe = null;
  chatTypingUnsubscribe = null;
  chatMessagesSnapshot = null;
  chatReadReceiptCache = [];
  const presence = $("chatPresenceStatus");
  if (presence) presence.textContent = "";
  clearChatTyping();
}
function chatTime(value) {
  const date = value && typeof value.toDate === "function" ? value.toDate() : new Date(value || Date.now());
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
}
function chatRoomDisplayTitle(room) {
  if (room?.type !== "direct") return room?.title || "Conversation";
  const otherUid = (Array.isArray(room.members) ? room.members : []).find(uid => uid !== auth?.currentUser?.uid);
  const person = chatMemberCache.find(member => member.uid === otherUid);
  return person?.displayName || person?.name || person?.email || "MIG member";
}
function chatRoomIdFor(uidA,uidB) {
  return "dm_" + [uidA,uidB].sort().map(value => encodeURIComponent(value)).join("_");
}
function renderActiveChatMessages() {
  const snapshot=chatMessagesSnapshot;
  if(!snapshot || !activeChatRoom)return;
  if(snapshot.empty){$("chatMessages").innerHTML='<div class="empty-state"><h2>Start the conversation</h2><p>Be clear, respectful and keep discussions relevant.</p></div>';return;}
  const latestRead=chatReadReceiptCache.filter(item=>item.uid!==auth.currentUser.uid)
    .reduce((max,item)=>Math.max(max,item.lastReadAt?.toMillis?.()||0),0);
  $("chatMessages").innerHTML=snapshot.docs.map(item=>{
    const m=item.data(),mine=m.senderUid===auth.currentUser.uid;
    const seen=mine && latestRead>0 && (m.createdAt?.toMillis?.()||Infinity)<=latestRead;
    return `<article class="chat-message ${mine?"mine":""}" data-message-id="${escapeHtml(item.id)}">
      <div class="chat-message-meta"><strong>${escapeHtml(m.senderName||"MIG member")}</strong><time>${escapeHtml(chatTime(m.createdAt))}</time>${m.editedAt?'<span class="chat-edited">edited</span>':""}</div>
      <p class="chat-message-text">${escapeHtml(m.text||"")}</p>
      ${mine || isOrgAdmin?'<div class="chat-message-actions">'+(mine?'<button type="button" data-edit-message="'+escapeHtml(item.id)+'">Edit</button>':"")+'<button type="button" data-delete-message="'+escapeHtml(item.id)+'">'+(isOrgAdmin&&!mine?'Moderate · Delete':'Delete')+'</button></div>':""}
      ${seen?'<small class="chat-read-status">Seen</small>':""}
    </article>`;
  }).join("");
  $("chatMessages").scrollTop=$("chatMessages").scrollHeight;
}
async function setChatTyping(isTyping) {
  if(!activeChatRoom || !auth?.currentUser || !db)return;
  const uid=auth.currentUser.uid;
  const ref=doc(db,"chatRooms",activeChatRoom.id,"typing",uid);
  try {
    if(isTyping) await setDoc(ref,{uid,displayName:auth.currentUser.displayName||"MIG member",typing:true,updatedAt:serverTimestamp()},{merge:true});
    else await deleteDoc(ref);
  } catch(error) { console.warn("MIG typing state could not be updated:",error); }
}
function clearChatTyping() {
  if(!chatTypingActive || !activeChatRoom || !auth?.currentUser || !db)return;
  chatTypingActive=false;
  deleteDoc(doc(db,"chatRooms",activeChatRoom.id,"typing",auth.currentUser.uid)).catch(()=>{});
}
async function loadChat() {
  if (!db || !auth?.currentUser || (!isFounder && currentProfile?.status !== "active")) {
    $("chatMessages").innerHTML = '<div class="empty-state"><h2>Communication access is pending</h2><p>Chat is available to approved MIG members.</p></div>';
    return;
  }
  setOptionalHidden("chatNav", false);
  $("chatMessages").innerHTML = '<div class="empty-state">Connecting to MIG chat…</div>';
  try {
    const generalRef = doc(db,"chatRooms","general");
    let generalSnap = await getDoc(generalRef);
    if (!generalSnap.exists() && isFounder) {
      await setDoc(generalRef,{title:"General",description:"A shared space for approved MIG members.",type:"public",createdBy:auth.currentUser.uid,createdAt:serverTimestamp()});
      generalSnap = await getDoc(generalRef);
    }
    if (!generalSnap.exists()) {
      $("chatMessages").innerHTML = '<div class="empty-state"><h2>General chat is being prepared</h2><p>The Founder needs to initialise the General room.</p></div>';
      return;
    }
    await loadChatMemberDirectory();
    $("generalRoomButton").onclick = () => openChatRoom("general",generalSnap.data());
    const roomsQuery = isOrgAdmin
      ? query(collection(db,"chatRooms"),limit(100))
      : query(collection(db,"chatRooms"),where("members","array-contains",auth.currentUser.uid),limit(50));
    if (chatRoomsUnsubscribe) chatRoomsUnsubscribe();
    chatRoomsUnsubscribe = onSnapshot(roomsQuery, roomSnap => {
      chatRoomsCache = roomSnap.docs.map(item=>({id:item.id,...item.data()})).filter(room=>room.type!=="public");
      renderChatRooms();
      if (!chatRoomRestoreAttempted) {
        chatRoomRestoreAttempted = true;
        const savedRoomId = (() => {
          try { return localStorage.getItem("mig:lastChatRoom:" + auth.currentUser.uid); }
          catch { return null; }
        })();
        const savedRoom = savedRoomId && chatRoomsCache.find(room => room.id === savedRoomId);
        if (savedRoom && (!activeChatRoom || activeChatRoom.id === "general")) {
          openChatRoom(savedRoom.id, savedRoom);
        }
      }
      if (activeChatRoom && activeChatRoom.id !== "general") {
        const updatedRoom = chatRoomsCache.find(room => room.id === activeChatRoom.id);
        if (updatedRoom) activeChatRoom = updatedRoom;
      }
    }, error => {
      console.error("MIG chat room listener failed:",error);
      $("chatRoomList").innerHTML = '<p class="muted chat-hint">Conversation list is temporarily unavailable.</p>';
    });
    if (!activeChatRoom) await openChatRoom("general",generalSnap.data());
  } catch(error) {
    console.error("MIG chat initialisation failed:",error);
    $("chatMessages").innerHTML = `<div class="empty-state"><h2>Chat could not connect</h2><p>Firebase error: ${escapeHtml(error.code || "unknown")}. Check the deployed chat rules and Founder access marker.</p></div>`;
  }
}
function renderChatRooms() {
  const target=$("chatRoomList");
  const search=String($("chatRoomSearch")?.value||"").trim().toLowerCase();
  if (!chatRoomsCache.length) {
    target.innerHTML='<p class="muted chat-hint">No private or group conversations yet. Start a chat below.</p>';
    return;
  }
  const rooms=chatRoomsCache.filter(room=>{
    const title=String(room.title||"Conversation").toLowerCase();
    const type=room.type==="direct"?"private conversation":"group room";
    return !search || title.includes(search) || type.includes(search);
  });
  if (!rooms.length) {
    target.innerHTML='<p class="muted chat-hint">No conversations match your search.</p>';
    return;
  }
  target.innerHTML=rooms.map(room=>{
    const title=escapeHtml(chatRoomDisplayTitle(room));
    const kind=room.type==="direct"?"Private conversation":"Group room";
    const preview=room.lastMessageText?escapeHtml(room.lastMessageText):kind;
    const previewTime=room.lastMessageAt?escapeHtml(chatTime(room.lastMessageAt)):"";
    const active=activeChatRoom?.id===room.id;
    return '<button class="chat-room '+(active?"active":"") + '" type="button" data-chat-room="'+escapeHtml(room.id)+'" aria-current="'+(active?"page":"false")+'"><span class="chat-room-icon">'+(room.type==="direct"?"↗":"#")+'</span><span class="chat-room-copy"><strong>'+title+'</strong><small>'+preview+(previewTime?' · '+previewTime:'')+'</small></span></button>';
  }).join("");
}
async function openChatRoom(roomId,roomData) {
  stopChatListener();
  activeChatRoom={id:roomId,...roomData};
  try {
    if (auth?.currentUser) localStorage.setItem("mig:lastChatRoom:" + auth.currentUser.uid, roomId);
  } catch (error) {
    console.warn("MIG could not remember the selected chat room:", error);
  }
  $("chatRoomTitle").textContent=(roomData.type==="public"?"# ":"")+ chatRoomDisplayTitle(roomData);
  $("chatRoomType").textContent=roomData.type==="public"?"GENERAL ROOM":roomData.type==="direct"?"PRIVATE CHAT":"GROUP CHAT";
  $("chatRoomDescription").textContent=roomData.description||(roomData.type==="direct"?"Private chat with "+chatRoomDisplayTitle(roomData)+".":"A shared MIG conversation.");
  $("generalRoomButton").classList.toggle("active",roomId==="general");
  renderChatRooms();
  $("chatMessages").innerHTML='<div class="empty-state">Loading messages…</div>';
  const receiptRef=doc(db,"chatRooms",roomId,"readReceipts",auth.currentUser.uid);
  setDoc(receiptRef,{uid:auth.currentUser.uid,lastReadAt:serverTimestamp()},{merge:true}).catch(error=>console.warn("MIG read receipt could not be saved:",error));
  chatReadReceiptsUnsubscribe=onSnapshot(collection(db,"chatRooms",roomId,"readReceipts"),snapshot=>{
    chatReadReceiptCache=snapshot.docs.map(item=>({uid:item.id,...item.data()}));
    renderActiveChatMessages();
  },error=>console.warn("MIG read receipts unavailable:",error));
  chatTypingUnsubscribe=onSnapshot(collection(db,"chatRooms",roomId,"typing"),snapshot=>{
    const now=Date.now();
    const active=snapshot.docs.map(item=>item.data()).filter(item=>item.uid!==auth.currentUser.uid && item.typing===true && item.updatedAt?.toMillis?.() && now-item.updatedAt.toMillis()<12000);
    const names=active.map(item=>item.displayName||"A MIG member");
    const status=$("chatPresenceStatus");
    if(status)status.textContent=names.length?(names.length===1?names[0]+" is typing…":names.length+" members are typing…"):"";
  },error=>console.warn("MIG typing presence unavailable:",error));
  const messagesQuery=query(collection(db,"chatRooms",roomId,"messages"),orderBy("createdAt","asc"),limit(100));
  chatMessagesUnsubscribe=onSnapshot(messagesQuery,snapshot=>{
    chatMessagesSnapshot=snapshot;
    setDoc(receiptRef,{uid:auth.currentUser.uid,lastReadAt:serverTimestamp()},{merge:true}).catch(error=>console.warn("MIG read receipt update failed:",error));
    renderActiveChatMessages();
  },error=>{
    console.error("MIG chat message listener failed:",error);
    $("chatMessages").innerHTML=`<div class="empty-state"><h2>Messages unavailable</h2><p>Firebase error: ${escapeHtml(error.code || "unknown")}. Check chat room and message permissions.</p></div>`;
  });
}
function renderChatMemberOptions() {
  const select = $("directChatMember");
  const search = String($("directChatSearch")?.value || "").trim().toLowerCase();
  const options = chatMemberCache
    .filter(member => member.uid && member.uid !== auth.currentUser.uid)
    .filter(member => !search || (String(member.displayName || "") + " " + String(member.role || "")).toLowerCase().includes(search))
    .sort((left,right) => String(left.displayName || "").localeCompare(String(right.displayName || "")));
  const selected = select.value;
  select.innerHTML = '<option value="">Select a member…</option>' + options.map(member => {
    const role = String(member.role || "member").replaceAll("_"," ");
    const label = String(member.displayName || "MIG member") + " · " + role;
    return '<option value="' + escapeHtml(member.uid) + '">' + escapeHtml(label) + '</option>';
  }).join("");
  if (!options.length) select.innerHTML = '<option value="">No matching active members</option>';
  if (options.some(member => member.uid === selected)) select.value = selected;
  select.disabled = options.length === 0;
  $("startDirectChatButton").disabled = options.length === 0;
}
async function loadChatMemberDirectory() {
  const select = $("directChatMember");
  const button = $("startDirectChatButton");
  if (!select || !button) return;
  select.disabled = true;
  button.disabled = true;
  select.innerHTML = '<option value="">Loading active members…</option>';
  try {
    const result = await callMigAdminFunction("listChatMembers", {});
    chatMemberCache = Array.isArray(result.members) ? result.members : [];
    chatMemberDirectoryLoaded = true;
    renderChatMemberOptions();
    renderGroupChatMemberPicker();
    if (!chatMemberCache.some(member => member.uid && member.uid !== auth.currentUser.uid)) {
      select.innerHTML = '<option value="">No other active members available</option>';
      select.disabled = true;
      button.disabled = true;
    }
  } catch (error) {
    chatMemberDirectoryLoaded = false;
    select.innerHTML = '<option value="">Member directory unavailable</option>';
    select.disabled = true;
    button.disabled = true;
    console.error("MIG chat member directory failed:", error);
    showMessage(error.message || "The member directory could not be loaded.");
  }
}
async function startDirectChat(event) {
  event.preventDefault();
  const otherUid = $("directChatMember").value.trim();
  const myUid = auth.currentUser.uid;
  const recipient = chatMemberCache.find(member => member.uid === otherUid);
  if (!chatMemberDirectoryLoaded || !recipient || !otherUid || otherUid === myUid) {
    showMessage("Choose an active MIG member from the directory.");
    return;
  }
  const id = chatRoomIdFor(myUid, otherUid);
  const ref = doc(db,"chatRooms",id);
  const button = $("startDirectChatButton");
  button.disabled = true;
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref,{type:"direct",title:"Private conversation",members:[myUid,otherUid].sort(),createdBy:myUid,createdAt:serverTimestamp()});
    }
    const room = await getDoc(ref);
    if (!room.exists()) throw new Error("The private conversation could not be opened.");
    await openChatRoom(id,room.data());
    $("directChatForm").reset();
    await loadChatRoomList();
  } catch(error) {
    console.error("MIG private chat could not open:",error);
    showMessage("Private chat could not be opened. The selected member may no longer be active.");
  } finally {
    button.disabled = false;
  }
}
async function loadChatRoomList(){
  const roomsQuery=isOrgAdmin
    ? query(collection(db,"chatRooms"),limit(100))
    : query(collection(db,"chatRooms"),where("members","array-contains",auth.currentUser.uid),limit(50));
  const snap=await getDocs(roomsQuery);
  chatRoomsCache=snap.docs.map(item=>({id:item.id,...item.data()})).filter(room=>room.type!=="public");
  renderChatRooms();
  await Promise.all(chatRoomsCache.map(async room=>{
    try{
      const latest=await getDocs(query(collection(db,"chatRooms",room.id,"messages"),orderBy("createdAt","desc"),limit(1)));
      const message=latest.docs[0]?.data();
      room.lastMessageText=message?.text||"";
      room.lastMessageAt=message?.createdAt||null;
    }catch(error){
      console.warn("MIG could not load conversation preview:",room.id,error);
      room.lastMessageText="";
      room.lastMessageAt=null;
    }
  }));
  renderChatRooms();
}
function renderGroupChatMemberPicker() {
  const search = String($("groupChatMemberSearch")?.value || "").trim().toLowerCase();
  const list = $("groupChatMemberPicker");
  const selected = $("groupChatMemberSelected");
  const createButton = $("createGroupChatButton");
  if (!list || !selected || !createButton) return;
  const options = chatMemberCache
    .filter(member => member.uid && member.uid !== auth.currentUser.uid)
    .filter(member => !search || (String(member.displayName || "") + " " + String(member.role || "")).toLowerCase().includes(search))
    .sort((a,b) => String(a.displayName || "").localeCompare(String(b.displayName || "")));
  list.innerHTML = options.length ? options.map(member => {
    const role = String(member.role || "member").replaceAll("_"," ");
    const name = String(member.displayName || "MIG member");
    const checked = selectedGroupChatMemberUids.has(member.uid);
    return '<label class="chat-member-option"><input type="checkbox" data-group-chat-member="' + escapeHtml(member.uid) + '"' + (checked ? ' checked' : '') + '><span><strong>' + escapeHtml(name) + '</strong><small>' + escapeHtml(role) + '</small></span></label>';
  }).join("") : '<p class="muted chat-hint">No matching active members.</p>';
  selected.innerHTML = [...selectedGroupChatMemberUids].map(uid => {
    const member = chatMemberCache.find(item => item.uid === uid);
    if (!member) return "";
    return '<span class="chat-member-chip">' + escapeHtml(member.displayName || "MIG member") + '<button type="button" data-remove-group-chat-member="' + escapeHtml(uid) + '" aria-label="Remove ' + escapeHtml(member.displayName || "member") + '">×</button></span>';
  }).join("") || '<span class="muted chat-hint">No members selected yet.</span>';
  createButton.disabled = !chatMemberDirectoryLoaded || selectedGroupChatMemberUids.size < 1 || selectedGroupChatMemberUids.size > 19;
}
function createGroupChat(event) {
  event.preventDefault();
  const title = $("groupChatTitle").value.trim();
  const others = [...selectedGroupChatMemberUids].filter(uid => chatMemberCache.some(member => member.uid === uid));
  const members = [...new Set([auth.currentUser.uid, ...others])];
  if (!chatMemberDirectoryLoaded || !title || members.length < 2 || members.length > 20) {
    showMessage("Choose 1–19 active members and enter a group name.");
    return;
  }
  const button = $("createGroupChatButton");
  button.disabled = true;
  addDoc(collection(db,"chatRooms"),{type:"group",title,members,createdBy:auth.currentUser.uid,createdAt:serverTimestamp()})
    .then(async ref => {
      const room = await getDoc(ref);
      await openChatRoom(ref.id,room.data());
      $("groupChatForm").reset();
      selectedGroupChatMemberUids.clear();
      renderGroupChatMemberPicker();
      await loadChatRoomList();
    })
    .catch(error => {
      console.error("MIG group room creation failed:",error);
      showMessage("Group room could not be created. Check that every participant is still an approved member.");
    })
    .finally(() => { button.disabled = false; renderGroupChatMemberPicker(); });
}
async function sendChatMessage(event) {
  event.preventDefault();
  clearChatTyping();
  const textValue=$("chatMessageInput").value.trim();
  if(!textValue||!activeChatRoom)return;
  const button=$("sendChatMessage");button.disabled=true;
  try{
    await addDoc(collection(db,"chatRooms",activeChatRoom.id,"messages"),{
      text:textValue,senderUid:auth.currentUser.uid,
      senderName:auth.currentUser.displayName||auth.currentUser.phoneNumber||"MIG member",
      createdAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    $("chatMessageInput").value="";
  }catch(error){console.error("MIG message send failed:",error);showMessage("Message could not be sent. Check chat permissions.");}
  finally{button.disabled=false;}
}
async function handleChatMessageAction(event) {
  const edit=event.target.closest("[data-edit-message]");
  const remove=event.target.closest("[data-delete-message]");
  if(!edit&&!remove)return;
  const id=(edit||remove).dataset.editMessage||(edit||remove).dataset.deleteMessage;
  const ref=doc(db,"chatRooms",activeChatRoom.id,"messages",id);
  if(edit){
    const snap=await getDoc(ref);if(!snap.exists())return;
    const next=window.prompt("Edit your message:",snap.data().text||"");
    if(next===null)return;
    if(!next.trim()||next.trim().length>3000){showMessage("Messages must contain 1–3000 characters.");return;}
    try{await updateDoc(ref,{text:next.trim(),updatedAt:serverTimestamp(),editedAt:serverTimestamp()});}
    catch(error){console.error("MIG message edit failed:",error);showMessage("Message could not be edited.");}
  }else if(window.confirm("Permanently delete this message? This cannot be undone.")){
    try{
      if(isOrgAdmin){
        await callMigAdminFunction("deleteChatMessage",{roomId:activeChatRoom.id,messageId:id,confirmDelete:true});
        showMessage("Message permanently deleted by MIG moderation.");
      }else{
        await deleteDoc(ref);
        showMessage("Message permanently deleted.");
      }
    }catch(error){console.error("MIG message deletion failed:",error);showMessage(error.message||"Message could not be deleted.");}
  }
}


let founderInboxUnsubscribe=null,founderInboxMessagesUnsubscribe=null,founderInboxCache=[],activeFounderConversation=null;
function stopFounderInboxMessages(){if(founderInboxMessagesUnsubscribe)founderInboxMessagesUnsubscribe();founderInboxMessagesUnsubscribe=null;}
function loadFounderInbox(){
 if(!isFounder||!db)return;
 const target=$('founderInboxConversations');if(!target)return;
 if(founderInboxUnsubscribe)founderInboxUnsubscribe();
 target.innerHTML='<div class="empty-state">Loading applicant conversations…</div>';
 founderInboxUnsubscribe=onSnapshot(query(collection(db,'founderConversations'),orderBy('updatedAt','desc'),limit(100)),snapshot=>{
  founderInboxCache=snapshot.docs.map(item=>({id:item.id,...item.data()}));renderFounderInboxConversations();
 },error=>{console.error('Founder inbox list failed:',error);target.innerHTML='<div class="empty-state">Inbox unavailable. Check Firestore permissions.</div>';});
}
function renderFounderInboxConversations(){
 const target=$('founderInboxConversations');if(!target)return;
 const unread=founderInboxCache.filter(item=>item.lastSenderUid!==auth?.currentUser?.uid&&item.status!=='closed'&&item.lastMessage).length;
 const unreadTarget=$('founderInboxUnreadCount');
 if(unreadTarget)unreadTarget.textContent=unread?unread+' applicant conversation'+(unread===1?'':'s')+' need your attention':'All caught up · live updates enabled';
 if(!founderInboxCache.length){target.innerHTML='<div class="empty-state">No applicant messages yet. New members can contact you from their Member Space.</div>';return;}
 target.innerHTML=founderInboxCache.map(item=>{
  const active=activeFounderConversation?.id===item.id;
  const unreadMessage=item.lastSenderUid!==auth?.currentUser?.uid&&Boolean(item.lastMessage)&&item.status!=='closed';
  return '<button type="button" class="chat-room founder-inbox-conversation '+(active?'active':'')+'" data-founder-conversation="'+escapeHtml(item.id)+'"><span class="chat-room-icon">✉</span><span class="chat-room-copy"><strong>'+escapeHtml(item.applicantName||'MIG applicant')+'</strong><small>'+escapeHtml(item.lastMessage||'No message yet')+'</small></span>'+(unreadMessage?'<span class="founder-unread-badge">NEW</span>':'')+'</button>';
 }).join('');
}
function openFounderConversation(uid){
 const conversation=founderInboxCache.find(item=>item.id===uid);if(!conversation)return;
 stopFounderInboxMessages();activeFounderConversation=conversation;renderFounderInboxConversations();
 $('founderInboxApplicantStatus').textContent=String(conversation.status||'open').toUpperCase();
 $('founderInboxApplicantName').textContent=conversation.applicantName||'MIG applicant';
 $('founderInboxApplicantEmail').textContent=conversation.applicantEmail||'No email address';
 $('founderInboxReplyForm').hidden=conversation.status==='closed';
 $('founderInboxMessages').innerHTML='<div class="empty-state">Loading messages…</div>';
 founderInboxMessagesUnsubscribe=onSnapshot(query(collection(db,'founderConversations',uid,'messages'),orderBy('createdAt','asc'),limit(100)),snapshot=>{
  $('founderInboxMessages').innerHTML=snapshot.empty?'<div class="empty-state">The applicant has not sent a message yet.</div>':snapshot.docs.map(item=>{
   const msg=item.data(),mine=msg.senderUid===auth.currentUser.uid;
   return '<article class="chat-message '+(mine?'mine':'')+'"><div class="chat-message-meta"><strong>'+escapeHtml(msg.senderName||(mine?'Founder':'Applicant'))+'</strong><time>'+escapeHtml(chatTime(msg.createdAt))+'</time></div><p class="chat-message-text">'+escapeHtml(msg.text||'')+'</p></article>';
  }).join('');
 },error=>{console.error('Founder inbox messages failed:',error);$('founderInboxMessages').innerHTML='<div class="empty-state">Messages could not be loaded.</div>';});
}
async function sendFounderInboxReply(event){
 event.preventDefault();if(!isFounder||!activeFounderConversation)return;
 const input=$('founderInboxReply'),button=$('founderInboxSend'),textValue=input.value.trim();if(!textValue||textValue.length>3000)return;
 button.disabled=true;
 try{
  await addDoc(collection(db,'founderConversations',activeFounderConversation.id,'messages'),{text:textValue,senderUid:auth.currentUser.uid,senderName:auth.currentUser.displayName||'MIG Founder',senderRole:'founder',createdAt:serverTimestamp()});
  await updateDoc(doc(db,'founderConversations',activeFounderConversation.id),{updatedAt:serverTimestamp(),lastMessage:textValue,lastMessageAt:serverTimestamp(),lastSenderUid:auth.currentUser.uid,status:'open'});
  input.value='';
 }catch(error){console.error('Founder reply failed:',error);showMessage('Reply could not be sent. Check the conversation permissions.');}
 finally{button.disabled=false;}
}

function formatOperationDate(value) {
  if (!value) return "Date not set";
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "Date not set" : date.toLocaleString();
}


function workHubRouteFor(key) {
  const routes = {
    founder:{operations:"all-tasks",projects:"projects",resources:"resources",chat:"chat",announcements:"announcements",documents:"documents"},
    admin:{projects:"projects",resources:"resources",chat:"chat",announcements:"announcements"},
    department_director:{operations:"department-tasks",projects:"department-projects",resources:"resources"},
    project_manager:{operations:"task-centre",projects:"my-projects",chat:"chat"},
    hr_manager:{},
    finance_manager:{},
    employee:{operations:"my-tasks",projects:"my-projects",resources:"resources",chat:"chat"},
    viewer:{projects:"organisation",resources:"resources",announcements:"announcements"}
  };
  return (routes[isFounder?"founder":currentRole]||{})[key]||"";
}
function configureWorkHubLinks() {
  document.querySelectorAll('#view-work-hub [data-workhub-jump], [data-role-view="work-hub"] [data-workhub-jump]').forEach(button=>{
    const route=workHubRouteFor(button.dataset.workhubJump);
    button.hidden=!route;
    if(route)button.dataset.workhubRoute=route;
  });
}

async function loadWorkHub() {
  const targets={tasks:$("workHubTasks"),projects:$("workHubProjects"),events:$("workHubEvents"),resources:$("workHubResources")};
  if (!auth?.currentUser || !db) return;
  configureWorkHubLinks();
  for (const target of Object.values(targets)) if(target) target.innerHTML='<div class="surface empty-state">Loading…</div>';
  const uid=auth.currentUser.uid;
  const today=new Date();today.setHours(0,0,0,0);
  const todayKey=today.toISOString().slice(0,10);
  try {
    let projects=[];
    if(isFounder||isOrgAdmin){
      const snap=await getDocs(query(collection(db,"projects"),limit(40)));
      projects=snap.docs.map(item=>({id:item.id,...item.data()}));
    }else if(currentRole==="department_director"&&currentProfile?.departmentId){
      const snap=await getDocs(query(collection(db,"projects"),where("departmentId","==",currentProfile.departmentId),limit(40)));
      projects=snap.docs.map(item=>({id:item.id,...item.data()}));
    }else{
      const snap=await getDocs(query(collection(db,"projects"),where("teamUids","array-contains",uid),limit(40)));
      projects=snap.docs.map(item=>({id:item.id,...item.data()}));
    }
    let tasks=[];
    if(isFounder||isOrgAdmin){
      const snap=await getDocs(query(collection(db,"tasks"),limit(60)));
      tasks=snap.docs.map(item=>({id:item.id,...item.data()}));
    }else{
      const assigned=await getDocs(query(collection(db,"tasks"),where("assigneeUids","array-contains",uid),limit(60)));
      tasks=assigned.docs.map(item=>({id:item.id,...item.data()}));
      if(currentRole==="project_manager"&&projects.length){
        const scoped=await Promise.all(projects.slice(0,10).map(project=>getDocs(query(collection(db,"tasks"),where("projectId","==",project.id),limit(20)))));
        const seen=new Set(tasks.map(task=>task.id));
        for(const snap of scoped)for(const item of snap.docs)if(!seen.has(item.id)){tasks.push({id:item.id,...item.data()});seen.add(item.id);}
      }
    }
    tasks.sort((a,b)=>String(a.dueDate||"9999-12-31").localeCompare(String(b.dueDate||"9999-12-31")));
    const open=tasks.filter(item=>item.status!=="completed");
    const progress=tasks.filter(item=>item.status==="in_progress");
    const dueSoon=tasks.filter(item=>item.status!=="completed"&&/^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate||""))&&item.dueDate>=todayKey&&item.dueDate<=new Date(today.getTime()+7*86400000).toISOString().slice(0,10));
    $("workHubOpenCount").textContent=String(open.length);
    $("workHubProgressCount").textContent=String(progress.length);
    $("workHubDueCount").textContent=String(dueSoon.length);
    $("workHubProjectCount").textContent=String(projects.length);
    targets.tasks.innerHTML=tasks.length?tasks.slice(0,12).map(item=>{
      const status=String(item.status||"open"),overdue=status!=="completed"&&/^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate||""))&&item.dueDate<todayKey;
      const assigned=Array.isArray(item.assigneeUids)&&item.assigneeUids.includes(uid);
      const canUpdate=assigned&&!isFounder&&!isOrgAdmin;
      return '<article class="workhub-item"><div class="workhub-item-meta"><span class="workhub-status '+(status==="completed"?"completed":overdue?"overdue":"")+'">'+escapeHtml(status.replaceAll("_"," "))+'</span><span>'+(overdue?"Overdue":item.dueDate?"Due "+escapeHtml(item.dueDate):"No due date")+'</span></div><h3>'+escapeHtml(item.title||"Untitled task")+'</h3><p>'+escapeHtml(item.description||"No description provided.")+'</p><div class="workhub-item-meta">'+"<span>Priority: "+escapeHtml(item.priority||"normal")+"</span>"+(item.projectTitle?"<span>Project: "+escapeHtml(item.projectTitle)+"</span>":"")+(item.assigneeUids?.length?"<span>"+item.assigneeUids.length+" assignee(s)</span>":"<span>Unassigned</span>")+'</div>'+(canUpdate?'<form class="workhub-progress-form" data-workhub-task-update="'+escapeHtml(item.id)+'"><label for="workhub-status-'+escapeHtml(item.id)+'">Update status</label><select id="workhub-status-'+escapeHtml(item.id)+'" name="status"><option value="open" '+(status==="open"?"selected":"")+'>Not started</option><option value="in_progress" '+(status==="in_progress"?"selected":"")+'>In progress</option><option value="blocked" '+(status==="blocked"?"selected":"")+'>Blocked</option><option value="completed" '+(status==="completed"?"selected":"")+'>Completed</option></select><label for="workhub-note-'+escapeHtml(item.id)+'">Progress note</label><textarea id="workhub-note-'+escapeHtml(item.id)+'" name="note" maxlength="1200" rows="2" required placeholder="Report completed work or blockers."></textarea><button class="table-action" type="submit">Submit update</button></form>':"")+'</article>';
    }).join(""):'<div class="surface empty-state"><h3>No tasks assigned</h3><p>Tasks assigned to your account will appear here. Ask your project lead or Founder to assign your first task.</p></div>';
    targets.projects.innerHTML=projects.length?projects.slice(0,8).map(item=>'<article class="workhub-item"><div class="workhub-item-meta"><span class="workhub-status">'+escapeHtml(String(item.status||"active").replaceAll("_"," "))+'</span></div><h3>'+escapeHtml(item.title||item.name||"MIG project")+'</h3><p>'+escapeHtml(item.summary||"Project description not provided.")+'</p><div class="workhub-item-meta"><span>'+(item.departmentName?"Department: "+escapeHtml(item.departmentName):"MIG project")+'</span><span>'+(Array.isArray(item.teamUids)?item.teamUids.length:0)+' team member(s)</span></div></article>').join(""):'<div class="surface empty-state"><h3>No projects available</h3><p>Projects assigned to your account or department will appear here.</p></div>';
    const eventSnap=await getDocs(query(collection(db,"calendarEvents"),limit(40)));
    const events=eventSnap.docs.map(item=>({id:item.id,...item.data()})).filter(item=>String(item.startsAt||"")>=new Date().toISOString().slice(0,16)).sort((a,b)=>String(a.startsAt||"").localeCompare(String(b.startsAt||""))).slice(0,6);
    targets.events.innerHTML=events.length?events.map(item=>'<article class="workhub-item"><h3>'+escapeHtml(item.title||"MIG event")+'</h3><p>'+escapeHtml(item.description||"")+'</p><div class="workhub-item-meta"><span>'+escapeHtml(new Date(item.startsAt).toLocaleString())+'</span></div></article>').join(""):'<div class="surface empty-state"><h3>No upcoming events</h3><p>New organisation meetings and events will appear here.</p></div>';
    const resourceQuery=isOrgAdmin?query(collection(db,"publicContent"),limit(40)):query(collection(db,"publicContent"),where("published","==",true),limit(40));
    const resourceSnap=await getDocs(resourceQuery);
    const resources=resourceSnap.docs.map(item=>({id:item.id,...item.data()})).filter(item=>item.type==="resource"&&(isOrgAdmin||item.published===true)).slice(0,5);
    targets.resources.innerHTML=resources.length?resources.map(item=>'<article class="workhub-item"><h3>'+escapeHtml(item.title||"MIG resource")+'</h3><p>'+escapeHtml(item.summary||item.description||"Published MIG reference material.")+'</p>'+(/^https:\/\//i.test(String(item.url||""))?'<div class="workhub-item-meta"><a href="'+escapeHtml(item.url)+'" target="_blank" rel="noopener noreferrer">Open resource ↗</a></div>':"")+'</article>').join(""):'<div class="surface empty-state"><h3>No published resources</h3><p>Approved guidance and working materials will appear here.</p></div>';
    $("workHubUpdated").textContent="Last refreshed "+new Date().toLocaleTimeString();
  }catch(error){
    console.error("MIG Work Hub failed to load:",error);
    for(const target of Object.values(targets))if(target)target.innerHTML='<div class="surface empty-state"><h3>Workspace data unavailable</h3><p>'+escapeHtml(error.message||"Check your MIG access and connection, then refresh.")+'</p></div>';
    $("workHubUpdated").textContent="Some workspace data could not be loaded.";
  }
}
async function saveWorkHubTaskStatus(event){
  event.preventDefault();
  const form=event.target.closest("[data-workhub-task-update]");
  const taskId=form?.dataset.workhubTaskUpdate;
  const data=form?new FormData(form):null;
  const status=String(data?.get("status")||"");
  const note=String(data?.get("note")||"").trim();
  if(!taskId||!["open","in_progress","blocked","completed"].includes(status)||!note||note.length>1200||!auth?.currentUser)return;
  const button=form.querySelector('button[type="submit"]');
  if(button)button.disabled=true;
  try{
    const taskRef=doc(db,"tasks",taskId),snap=await getDoc(taskRef);
    if(!snap.exists()||!Array.isArray(snap.data().assigneeUids)||!snap.data().assigneeUids.includes(auth.currentUser.uid))throw new Error("You can update only tasks assigned to your account.");
    const task=snap.data(),updateRef=doc(collection(db,"taskUpdates"));
    const updateData={taskId,status,note,createdBy:auth.currentUser.uid,createdByName:String(auth.currentUser.displayName||"MIG member").slice(0,120),createdAt:serverTimestamp()};
    if(typeof task.projectId==="string"&&task.projectId)updateData.projectId=task.projectId;
    const batch=writeBatch(db);
    batch.set(updateRef,updateData);
    batch.update(taskRef,{status,updatedAt:serverTimestamp()});
    await batch.commit();
    showMessage("Progress update submitted.");
    await loadWorkHub();
  }catch(error){console.error("Work Hub task update failed:",error);showMessage(error.message||"Task progress could not be saved.");}
  finally{if(button)button.disabled=false;}
}

async function loadTasks() {
  const target=$("taskList"); if(!target||!db)return;
  target.innerHTML='<div class="surface empty-state">Loading tasks…</div>';
  try {
    const snap=await getDocs(query(collection(db,"tasks"),limit(100)));
    const items=snap.docs.map(d=>({id:d.id,...d.data()}));
    items.sort((a,b)=>String(a.dueDate||"9999").localeCompare(String(b.dueDate||"9999")));
    target.innerHTML=items.length?items.map(item=>`<article class="surface operation-card"><h3>${escapeHtml(item.title||"Untitled task")}</h3><p class="muted">${escapeHtml(item.description||"")}</p><div class="operation-meta"><span>Status: ${escapeHtml(item.status||"open")}</span><span>Due: ${escapeHtml(item.dueDate||"Not set")}</span><span>Assigned: ${escapeHtml(item.assigneeUid||"Unassigned")}</span></div>${isOrgAdmin?'<div class="operation-actions"><button type="button" data-delete-task="${escapeHtml(item.id)}">Delete task</button></div>':""}</article>`).join(""):'<div class="surface empty-state">No tasks have been published.</div>';
  } catch(error){console.error("Task list unavailable:",error);target.innerHTML='<div class="surface empty-state">Tasks could not be loaded. Check Firestore permissions.</div>';}
}
async function loadCalendarEvents() {
  const target=$("eventList"); if(!target||!db)return;
  target.innerHTML='<div class="surface empty-state">Loading calendar…</div>';
  try {
    const snap=await getDocs(query(collection(db,"calendarEvents"),limit(100)));
    const items=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.startsAt||"").localeCompare(String(b.startsAt||"")));
    target.innerHTML=items.length?items.map(item=>`<article class="surface operation-card"><h3>${escapeHtml(item.title||"MIG event")}</h3><p class="muted">${escapeHtml(item.description||"")}</p><div class="operation-meta"><span>${escapeHtml(formatOperationDate(item.startsAt))}</span></div>${isOrgAdmin?'<div class="operation-actions"><button type="button" data-delete-event="${escapeHtml(item.id)}">Delete event</button></div>':""}</article>`).join(""):'<div class="surface empty-state">No calendar events have been added.</div>';
  }catch(error){console.error("Calendar unavailable:",error);target.innerHTML='<div class="surface empty-state">Calendar could not be loaded. Check Firestore permissions.</div>';}
}
async function loadDocuments() {
  const target = $("documentList");
  if (!target || !db) return;
  if (documentsUnsubscribe) {
    documentsUnsubscribe();
    documentsUnsubscribe = null;
  }
  target.innerHTML = '<div class="surface empty-state">Connecting to the MIG document library…</div>';
  try {
    const documentsQuery = query(collection(db, "documents"), limit(100));
    documentsUnsubscribe = onSnapshot(documentsQuery, (snap) => {
      const items = snap.docs.map((item) => ({ id: item.id, ...item.data() }))
        .sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
      target.innerHTML = items.length ? items.map((item) => {
        const safeUrl = String(item.url || "");
        const validUrl = /^https:\/\//i.test(safeUrl);
        return `<article class="surface operation-card">
          <h3>${escapeHtml(item.title || "Document")}</h3>
          <p class="muted">${escapeHtml(item.description || "")}</p>
          <div class="operation-actions">
            ${validUrl ? `<a class="primary-link" target="_blank" rel="noopener noreferrer" href="${escapeHtml(safeUrl)}">Open document</a>` : ""}
            ${isOrgAdmin ? `<button type="button" data-delete-document="${escapeHtml(item.id)}">Remove link</button>` : ""}
          </div>
        </article>`;
      }).join("") : '<div class="surface empty-state">No documents have been shared yet. Approved documents will appear here.</div>';
    }, (error) => {
      console.error("MIG document listener failed:", error);
      target.innerHTML = `<div class="surface empty-state"><h3>Document library unavailable</h3><p>Firebase could not read the documents collection (${escapeHtml(error.code || "unknown error")}). Check the deployed Firestore rules and your account access, then refresh.</p></div>`;
    });
  } catch (error) {
    console.error("MIG document library could not start:", error);
    target.innerHTML = `<div class="surface empty-state"><h3>Document library could not start</h3><p>${escapeHtml(error.code || error.message || "Unknown error")}</p></div>`;
  }
}
async function createTask(event) {
  event.preventDefault();
  if (!isOrgAdmin || !auth?.currentUser) return;
  const title = $("taskTitle").value.trim();
  if (!title) return;
  const assigneeUids = isFounder
    ? [...selectedTaskAssigneeUids].filter(uid => activeProjectMembers().some(member => member.uid === uid)).slice(0,30)
    : [];
  try {
    await addDoc(collection(db,"tasks"),{
      title,
      description:$("taskDescription").value.trim(),
      assigneeUid:assigneeUids[0] || "",
      assigneeUids,
      dueDate:$("taskDueDate").value,
      priority:$("taskPriority").value || "normal",
      status:"open",
      createdBy:auth.currentUser.uid,
      createdAt:serverTimestamp(),
      updatedAt:serverTimestamp()
    });
    $("taskForm").reset();
    selectedTaskAssigneeUids.clear();
    renderTaskAssigneePicker();
    await loadTasks();
    showMessage("Task created and assigned to the selected members.");
  } catch(error) {
    console.error("MIG task creation failed:",error);
    showMessage(error.message || "Task could not be created. Check administrator access.");
  }
}
function renderTaskAssigneePicker() {
  const host = $("taskAssigneePicker");
  if (!host) return;
  if (!isFounder) {
    host.innerHTML = '<p class="muted">Task assignment is managed by the Founder.</p>';
    return;
  }
  const term = $("taskAssigneeSearch").value.trim().toLowerCase();
  const eligible = activeProjectMembers();
  const selected = eligible.filter(member => selectedTaskAssigneeUids.has(member.uid));
  $("taskAssigneeCount").textContent = `${selected.length} selected`;
  $("taskAssigneeSelected").innerHTML = selected.length
    ? selected.map(member => `<span class="member-selection-chip">${escapeHtml(member.displayName || member.email)}<button type="button" data-remove-task-assignee="${escapeHtml(member.uid)}" aria-label="Remove ${escapeHtml(member.displayName || member.email)}">×</button></span>`).join("")
    : '<span class="muted">No members selected.</span>';
  const visible = eligible.filter(member => `${member.displayName} ${member.email}`.toLowerCase().includes(term));
  host.innerHTML = visible.length ? visible.map(member => `<label class="member-picker-option"><input type="checkbox" data-task-assignee="${escapeHtml(member.uid)}" ${selectedTaskAssigneeUids.has(member.uid) ? "checked" : ""}><span><strong>${escapeHtml(member.displayName || "Unnamed member")}</strong><small>${escapeHtml(member.email)} · ${escapeHtml(member.role.replaceAll("_"," "))}</small></span></label>`).join("") : '<p class="muted">No approved members match that search.</p>';
}
async function createCalendarEvent(event) {
  event.preventDefault();if(!isOrgAdmin)return;
  const title=$("eventTitle").value.trim(),startsAt=$("eventStart").value;if(!title||!startsAt)return;
  try{await addDoc(collection(db,"calendarEvents"),{title,description:$("eventDescription").value.trim(),startsAt,createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});$("eventForm").reset();await loadCalendarEvents();showMessage("Calendar event added.");}
  catch(error){console.error(error);showMessage("Calendar event could not be added.");}
}
async function createDocumentLink(event) {
  event.preventDefault();if(!isOrgAdmin)return;
  const title=$("documentTitle").value.trim(),url=$("documentUrl").value.trim();
  if(!title||!/^https:\/\//i.test(url)){showMessage("Enter a valid HTTPS document link.");return;}
  try{await addDoc(collection(db,"documents"),{title,description:$("documentDescription").value.trim(),url,createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});$("documentForm").reset();await loadDocuments();showMessage("Document link added.");}
  catch(error){console.error(error);showMessage("Document link could not be added.");}
}
async function deleteOperationRecord(collectionName,id) {
  if(!isOrgAdmin||!id)return;
  if(!window.confirm("Remove this record? This cannot be undone."))return;
  try{await deleteDoc(doc(db,collectionName,id));if(collectionName==="tasks")await loadTasks();else if(collectionName==="calendarEvents")await loadCalendarEvents();else await loadDocuments();showMessage("Record removed.");}
  catch(error){console.error(error);showMessage("Record could not be removed.");}
}
async function saveProfileSettings(event) {
  event.preventDefault();
  if (!auth?.currentUser) return;
  const displayName = $("displayNameInput").value.trim();
  if (!displayName) { showMessage("Enter a display name."); return; }
  try {
    await updateProfile(auth.currentUser,{displayName});
    const profileRef = doc(db,"userProfiles",auth.currentUser.uid);
    const profileSnap = await getDoc(profileRef);
    if (profileSnap.exists()) {
      await updateDoc(profileRef,{displayName,updatedAt:serverTimestamp()});
      currentProfile = {...currentProfile,displayName};
    }
    $("accountName").textContent = displayName;
    $("profileName").textContent = displayName;
    $("avatar").textContent = displayName.slice(0,1).toUpperCase();
    $("profileAvatar").textContent = displayName.slice(0,1).toUpperCase();
    showMessage("Profile display name updated.");
  } catch(error) { console.error(error); showMessage(error.message || "Profile could not be updated."); }
}

async function start() {
  if (!firebaseReady) {
    showStartupError("Firebase configuration is incomplete. Please contact the platform administrator.");
    return;
  }
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    const useEmulators =
      ["localhost", "127.0.0.1"].includes(location.hostname) &&
      new URLSearchParams(location.search).get("emulator") === "1";
    if (useEmulators) {
      connectAuthEmulator(auth, "http://127.0.0.1:9099");
      connectFirestoreEmulator(db, "127.0.0.1", 8080);
      console.info("MIG: Connected to local Firebase emulators.");
    } else {
      console.info("MIG: Using configured Firebase services.");
    }
    onAuthStateChanged(auth, async (user) => {
      if (!user) { showSignIn(); return; }
      try {
        const access = await resolveAccess(user, db);
        let profile = null;
        try {
          const profileRef = doc(db,"userProfiles",user.uid);
          let profileSnap = await getDoc(profileRef);
          if (!profileSnap.exists() && !access.isFounder) {
            await setDoc(profileRef, {
              uid: user.uid,
              displayName: user.displayName || "",
              email: user.email || "",
              status: "pending",
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
            profileSnap = await getDoc(profileRef);
          }
          profile = profileSnap.exists() ? profileSnap.data() : null;
        } catch (profileError) {
          console.warn("Pending profile setup is not available yet:", profileError);
        }
        isFounder = access.isFounder;
        isOrgAdmin = access.isAdmin;
        setAccount(user, access.isAdmin, access.isFounder, profile);
        $("departmentForm").hidden = !access.isAdmin;
        $("resourceForm").hidden = !access.isAdmin;
        $("taskForm").hidden = !access.isAdmin;
        $("eventForm").hidden = !access.isAdmin;
        $("documentForm").hidden = !access.isAdmin;
        $("announcementForm").hidden = !access.isFounder;
        setOptionalHidden("announcementsNav", !(access.isFounder || profile?.status === "active"));
        setOptionalHidden("chatNav", !(access.isFounder || profile?.status === "active"));
        if (!access.isFounder && profile?.status === "suspended") showSuspendedAccount(profile);
        else showWorkspace();
        if (access.isFounder || profile?.status === "active") await loadAnnouncements();
        if ((access.isAdmin && !access.isFounder) || (!access.isFounder && profile?.status === "active" && ROLE_WORKSPACES[profile.role])) setView("overview");

        // Keep each signed-in account's own membership and appointment live.
        // Founder/admin permissions remain verified separately from member roles.
        if (ownProfileUnsubscribe) ownProfileUnsubscribe();
        if (ownAdminMarkerUnsubscribe) ownAdminMarkerUnsubscribe();
        ownProfileUnsubscribe = onSnapshot(doc(db, "userProfiles", user.uid), snapshot => {
          const nextProfile = snapshot.exists() ? snapshot.data() : null;
          const previousRole = currentRole;
          currentProfile = nextProfile;
          if (!isFounder && nextProfile?.status === "suspended") {
            showSuspendedAccount(nextProfile);
            setOptionalHidden("announcementsNav", true);
            setOptionalHidden("chatNav", true);
            setOptionalHidden("roleWorkspaceNav", true);
            return;
          }
          if (!isFounder) {
            hideSuspendedAccount();
            showWorkspace();
            if (isOrgAdmin) {
              currentProfile = nextProfile;
              return;
            }
            setAccount(user, false, false, nextProfile);
            const active = nextProfile?.status === "active";
            setOptionalHidden("announcementsNav", !active);
            setOptionalHidden("chatNav", !active);
            setOptionalHidden("roleWorkspaceNav", !(active && ROLE_WORKSPACES[nextProfile?.role]));
            if (active && ROLE_WORKSPACES[nextProfile.role]) {
              renderRoleWorkspace(nextProfile.role);
              if (previousRole !== nextProfile.role) {
                setView("overview");
                showMessage("Your MIG role appointment has been updated: " + nextProfile.role.replaceAll("_", " ") + ".");
              }
            } else if (!active) {
              setOptionalHidden("roleWorkspaceNav", true);
              if (currentView === "my-workspace" || currentView === "chat" || currentView === "announcements") setView("overview");
            }
          } else if (nextProfile) {
            currentProfile = nextProfile;
          }
        }, error => console.error("MIG live membership profile listener failed:", error));

        ownAdminMarkerUnsubscribe = onSnapshot(doc(db, "admins", user.uid), snapshot => {
          const marker = snapshot.exists() ? snapshot.data() : {};
          const email = String(user.email || "").toLowerCase();
          const matches = marker.active === true && String(marker.email || "").toLowerCase() === email;
          const nextFounder = matches && email === ADMIN_EMAIL;
          const nextAdmin = nextFounder || (matches && marker.accessLevel === "administrator" && email !== ADMIN_EMAIL);
          if (nextFounder !== isFounder || nextAdmin !== isOrgAdmin) {
            isFounder = nextFounder;
            isOrgAdmin = nextAdmin;
            setAccount(user, nextAdmin, nextFounder, currentProfile);
            $("departmentForm").hidden = !nextAdmin;
            $("resourceForm").hidden = !nextAdmin;
            $("taskForm").hidden = !nextAdmin;
            $("eventForm").hidden = !nextAdmin;
            $("documentForm").hidden = !nextAdmin;
            $("announcementForm").hidden = !nextFounder;
            if (nextFounder) loadFounderPanel();
            showMessage(nextAdmin ? "Your MIG access appointment has been updated." : "Your administrator access has changed.");
          }
        }, error => console.error("MIG live administrator access listener failed:", error));
      } catch (error) {
        console.error("MIG access verification failed:", error);
        showStartupError("We could not verify your access. Check your connection and Firebase permissions, then try again. If the problem continues, contact the platform administrator.");
      }
    }, (error) => {
      console.error("MIG authentication state listener failed:", error);
      showStartupError("Firebase Authentication could not confirm your session. Check your connection and reload the workspace.");
    });
  } catch (error) {
    console.error("MIG workspace initialisation failed:", error);
    showStartupError("The workspace could not initialise. Check the Firebase configuration and reload.");
  }
}
document.addEventListener("click", (event) => { const button = event.target.closest("[data-view]"); if (button) setView(button.dataset.view); });
document.addEventListener("click", event => { if (event.target.closest("[data-refresh-department-members]")) loadDepartmentMembers(); });
document.addEventListener("click", event => { const button = event.target.closest("[data-admin-delete-member]"); if (button) { const member = adminDeletionMemberCache.find(item => item.uid === button.dataset.adminDeleteMember); deleteMemberAccountFromFounderPanel(button.dataset.adminDeleteMember, button, member); } });
document.addEventListener("click", event => { if (event.target.closest("#refreshAdminMemberAccounts")) loadAdminMemberDeletionDirectory(); });
document.addEventListener("input", event => { if (event.target.id === "adminMemberSearch") renderAdminMemberDeletionRows(); });
document.addEventListener("click", event => { if (event.target.closest("[data-refresh-department-tasks]")) loadDepartmentTasks(); });
document.addEventListener("submit", event => { if (event.target.matches("[data-pm-task-form]")) createProjectManagerTask(event); if (event.target.matches("#leaveRequestForm")) submitLeaveRequest(event); if (event.target.matches("[data-finance-transaction-form]")) saveFinanceTransaction(event); if (event.target.matches("[data-finance-budget-form]")) saveFinanceBudget(event); });
document.addEventListener("click", event => { const button = event.target.closest("[data-leave-decision]"); if (button) decideLeaveRequest(button); });
document.addEventListener("click", event => { const button = event.target.closest("[data-pm-delete-task]"); if (button) deleteProjectManagerTask(button); });
document.querySelectorAll("[data-open]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.open)));
function getActiveSidebar() {
  return isFounder ? $("founderSidebar") : $("sidebar");
}
function closeMobileNavigation() {
  getActiveSidebar()?.classList.remove("open");
  $("sidebarBackdrop").classList.remove("active");
  $("menuToggle").setAttribute("aria-expanded","false");
}
$("menuToggle").addEventListener("click", () => {
  const open = getActiveSidebar().classList.toggle("open");
  $("sidebarBackdrop").classList.toggle("active",open);
  $("menuToggle").setAttribute("aria-expanded",String(open));
});
$("sidebarBackdrop").addEventListener("click",closeMobileNavigation);
$("signOutFounderSidebar")?.addEventListener("click", () => $("signOutSidebar").click());
document.addEventListener("keydown",event => {
  if(event.key === "Escape") closeMobileNavigation();
});
function setupMigDisciplineSelect() {
  const native = $("projectDiscipline");
  const control = $("projectDisciplineControl");
  const trigger = $("projectDisciplineTrigger");
  const valueLabel = $("projectDisciplineValue");
  const menu = $("projectDisciplineMenu");
  if (!native || !control || !trigger || !menu) return;

  const options = Array.from(native.options);
  let activeIndex = Math.max(0, options.findIndex(option => option.value === native.value));

  menu.innerHTML = options.map((option, index) =>
    `<button class="mig-select-option" type="button" role="option" data-index="${index}" data-value="${escapeHtml(option.value)}" aria-selected="${option.selected}">${escapeHtml(option.textContent)}</button>`
  ).join("");

  const optionButtons = () => Array.from(menu.querySelectorAll(".mig-select-option"));
  function syncSelection() {
    const selectedIndex = Math.max(0, options.findIndex(option => option.value === native.value));
    activeIndex = selectedIndex;
    valueLabel.textContent = options[selectedIndex].textContent;
    optionButtons().forEach((button, index) => {
      button.setAttribute("aria-selected", String(index === selectedIndex));
      button.classList.toggle("selected", index === selectedIndex);
    });
  }
  function closeMenu(returnFocus = false) {
    menu.hidden = true;
    control.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
    if (returnFocus) trigger.focus();
  }
  function openMenu() {
    menu.hidden = false;
    control.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
    const selected = optionButtons()[activeIndex];
    selected?.scrollIntoView({block:"nearest"});
  }
  function choose(index) {
    const option = options[index];
    if (!option) return;
    native.value = option.value;
    native.dispatchEvent(new Event("change", {bubbles:true}));
    syncSelection();
    closeMenu(true);
  }

  optionButtons().forEach(button => {
    button.addEventListener("click", () => choose(Number(button.dataset.index)));
    button.addEventListener("pointerenter", () => { activeIndex = Number(button.dataset.index); });
  });
  trigger.addEventListener("click", () => menu.hidden ? openMenu() : closeMenu());
  trigger.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (menu.hidden) openMenu();
      activeIndex = (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      optionButtons()[activeIndex]?.scrollIntoView({block:"nearest"});
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      activeIndex = event.key === "Home" ? 0 : options.length - 1;
      if (menu.hidden) openMenu();
      optionButtons()[activeIndex]?.scrollIntoView({block:"nearest"});
    } else if (event.key === "Enter" || event.key === " ") {
      if (!menu.hidden) { event.preventDefault(); choose(activeIndex); }
    } else if (event.key === "Escape" && !menu.hidden) {
      event.preventDefault(); closeMenu(true);
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!control.contains(event.target)) closeMenu();
  });
  $("projectForm")?.addEventListener("reset", () => requestAnimationFrame(syncSelection));
  native.addEventListener("change", syncSelection);
  syncSelection();
}

const backToTop = $("backToTop");
const updateBackToTop = () => { backToTop.hidden = window.scrollY < 420; };
window.addEventListener("scroll",updateBackToTop,{passive:true});
backToTop.addEventListener("click",() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({top:0,behavior:reducedMotion ? "auto" : "smooth"});
});
updateBackToTop();
$("refreshMembers").addEventListener("click", loadFounderPanel);
$("administratorForm").addEventListener("submit", submitAdministratorAppointment);
$("administratorRows").addEventListener("click", event => {
  const retry = event.target.closest("[data-retry-administrator-directory]");
  if (retry) { loadAdministratorDirectory(); return; }
  const button = event.target.closest("[data-revoke-administrator]");
  if (button) revokeAdministratorAppointment(button.dataset.revokeAdministrator, button);
});
$("departmentForm").addEventListener("submit", publishDepartment);
$("cancelDepartmentEdit").addEventListener("click", resetDepartmentEditor);
$("refreshDepartments").addEventListener("click", loadDepartments);
$("departmentList").addEventListener("click", event => {
  const deleteButton = event.target.closest("[data-delete-record]");
  if (deleteButton) { deleteOrganisationRecord(deleteButton.dataset.deleteRecord,deleteButton.dataset.recordId); return; }
  const editButton = event.target.closest("[data-edit-department]");
  const archiveButton = event.target.closest("[data-archive-department]");
  const restoreButton = event.target.closest("[data-restore-department]");
  if (editButton) editDepartment(editButton.dataset.editDepartment);
  if (archiveButton) archiveDepartment(archiveButton.dataset.archiveDepartment);
  if (restoreButton) restoreDepartment(restoreButton.dataset.restoreDepartment);
});
$("projectForm").addEventListener("submit", createProject);
$("cancelProjectEdit").addEventListener("click", resetProjectEditor);
$("refreshProjects").addEventListener("click", loadProjects);
$("refreshMyProjects").addEventListener("click", loadMyProjects);
$("projectList").addEventListener("click", event => {
  const deleteButton = event.target.closest("[data-delete-record]");
  if (deleteButton) { deleteOrganisationRecord(deleteButton.dataset.deleteRecord,deleteButton.dataset.recordId); return; }
  const statusButton = event.target.closest("[data-save-project-status]");
  const editButton = event.target.closest("[data-edit-project]");
  const archiveButton = event.target.closest("[data-archive-project]");
  if (statusButton) saveProjectStatus(statusButton);
  if (editButton) editProject(editButton.dataset.editProject);
  if (archiveButton) archiveProject(archiveButton.dataset.archiveProject);
});
$("resourceForm").addEventListener("submit", publishResource);
$("cancelResourceEdit").addEventListener("click", resetResourceEditor);
$("refreshResources").addEventListener("click", loadResources);
$("resourceList").addEventListener("click", event => {
  const deleteButton = event.target.closest("[data-delete-record]");
  if (deleteButton) { deleteOrganisationRecord(deleteButton.dataset.deleteRecord,deleteButton.dataset.recordId); return; }
  const editButton = event.target.closest("[data-edit-resource]");
  const unpublishButton = event.target.closest("[data-unpublish-resource]");
  const republishButton = event.target.closest("[data-republish-resource]");
  if (editButton) editResource(editButton.dataset.editResource);
  if (unpublishButton) unpublishResource(unpublishButton.dataset.unpublishResource);
  if (republishButton) republishResource(republishButton.dataset.republishResource);
});
$("memberSearch").addEventListener("input", renderMemberRows);
$("memberStatusFilter").addEventListener("change", renderMemberRows);
$("projectTeamSearch").addEventListener("input", renderProjectMemberPicker);
$("myProjectList")?.addEventListener("click",event=>{if(event.target.closest("#retryMyProjects"))loadMyProjects();});
$("projectTeamPicker").addEventListener("change", event => {
  const checkbox = event.target.closest("[data-project-member]");
  if (!checkbox) return;
  if (checkbox.checked) {
    if (selectedProjectTeamUids.size >= 30) { checkbox.checked = false; showMessage("A project can have up to 30 selected team members."); return; }
    selectedProjectTeamUids.add(checkbox.dataset.projectMember);
  } else selectedProjectTeamUids.delete(checkbox.dataset.projectMember);
  renderProjectMemberPicker();
});
$("projectTeamSelected").addEventListener("click", event => {
  const remove = event.target.closest("[data-remove-project-member]");
  if (!remove) return;
  selectedProjectTeamUids.delete(remove.dataset.removeProjectMember);
  renderProjectMemberPicker();
});
$("memberRows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button?.dataset.action === "delete-account") { deleteMemberAccountFromFounderPanel(button.dataset.uid, button); return; }
  if (button) runMemberAction(button);
});
$("myAssignedTaskList")?.addEventListener("submit", saveMyTaskProgress);
$("taskForm")?.addEventListener("submit",createTask);
$("taskAssigneeSearch")?.addEventListener("input",renderTaskAssigneePicker);
$("taskAssigneePicker")?.addEventListener("change",event=>{const input=event.target.closest("[data-task-assignee]");if(!input)return;if(input.checked)selectedTaskAssigneeUids.add(input.dataset.taskAssignee);else selectedTaskAssigneeUids.delete(input.dataset.taskAssignee);renderTaskAssigneePicker();});
$("taskAssigneeSelected")?.addEventListener("click",event=>{const button=event.target.closest("[data-remove-task-assignee]");if(!button)return;selectedTaskAssigneeUids.delete(button.dataset.removeTaskAssignee);renderTaskAssigneePicker();});
$("eventForm")?.addEventListener("submit",createCalendarEvent);
$("documentForm")?.addEventListener("submit",createDocumentLink);
$("refreshTasks")?.addEventListener("click",loadTasks);
$("refreshWorkHub")?.addEventListener("click",loadWorkHub);
$("workHubTasks")?.addEventListener("submit",event=>{if(event.target.closest("[data-workhub-task-update]"))saveWorkHubTaskStatus(event);});
document.addEventListener("click",event=>{const button=event.target.closest("[data-workhub-jump]");if(button?.dataset.workhubRoute)setView(button.dataset.workhubRoute);});
$("refreshEvents")?.addEventListener("click",loadCalendarEvents);
$("refreshDocuments")?.addEventListener("click",loadDocuments);
$("taskList")?.addEventListener("click",event=>{const b=event.target.closest("[data-delete-task]");if(b)deleteOperationRecord("tasks",b.dataset.deleteTask);});
$("eventList")?.addEventListener("click",event=>{const b=event.target.closest("[data-delete-event]");if(b)deleteOperationRecord("calendarEvents",b.dataset.deleteEvent);});
$("documentList")?.addEventListener("click",event=>{const b=event.target.closest("[data-delete-document]");if(b)deleteOperationRecord("documents",b.dataset.deleteDocument);});
$("profileSettingsForm").addEventListener("submit",saveProfileSettings);
$("announcementForm").addEventListener("submit",publishAnnouncement);
$("refreshAnnouncements").addEventListener("click",loadAnnouncements);
$("announcementList").addEventListener("click",handleAnnouncementAction);
$("closeAnnouncement").addEventListener("click",dismissAnnouncement);
$("acknowledgeAnnouncement").addEventListener("click",dismissAnnouncement);
document.addEventListener('click',event=>{const conversation=event.target.closest('[data-founder-conversation]');if(conversation)openFounderConversation(conversation.dataset.founderConversation);if(event.target.closest('#refreshFounderInbox'))loadFounderInbox();});
document.addEventListener('submit',event=>{if(event.target?.id==='founderInboxReplyForm')sendFounderInboxReply(event);});
$("chatRoomSearch")?.addEventListener("input",renderChatRooms);
$("chatComposer").addEventListener("submit",sendChatMessage);
$("chatMessages").addEventListener("click",handleChatMessageAction);
$("chatMessageInput")?.addEventListener("input",()=>{
  if(!chatTypingActive && $("chatMessageInput").value.trim()){
    chatTypingActive=true;
    setChatTyping(true);
  }
});
$("chatMessageInput")?.addEventListener("blur",clearChatTyping);
$("directChatForm").addEventListener("submit",startDirectChat);
$("directChatSearch").addEventListener("input",renderChatMemberOptions);
$("groupChatForm").addEventListener("submit",createGroupChat);
$("groupChatMemberSearch")?.addEventListener("input",renderGroupChatMemberPicker);
$("groupChatMemberPicker")?.addEventListener("change",event=>{
  const input=event.target.closest("[data-group-chat-member]");
  if(!input)return;
  if(input.checked){
    if(selectedGroupChatMemberUids.size>=19){input.checked=false;showMessage("A group can include up to 19 other members.");return;}
    selectedGroupChatMemberUids.add(input.dataset.groupChatMember);
  }else selectedGroupChatMemberUids.delete(input.dataset.groupChatMember);
  renderGroupChatMemberPicker();
});
$("groupChatMemberSelected")?.addEventListener("click",event=>{
  const button=event.target.closest("[data-remove-group-chat-member]");
  if(!button)return;
  selectedGroupChatMemberUids.delete(button.dataset.removeGroupChatMember);
  renderGroupChatMemberPicker();
});
$("chatRoomList").addEventListener("click", async event => {
  const button = event.target.closest("[data-chat-room]");
  if (!button) return;
  const roomId = button.dataset.chatRoom;
  if (!roomId || !auth?.currentUser) return;
  button.disabled = true;
  try {
    const room = chatRoomsCache.find(item => item.id === roomId);
    const roomData = room || (await getDoc(doc(db,"chatRooms",roomId)));
    const resolvedRoom = roomData && typeof roomData.data === "function"
      ? (roomData.exists() ? {id:roomId,...roomData.data()} : null)
      : roomData;
    if (!resolvedRoom) throw new Error("This conversation no longer exists or is unavailable to your account.");
    if (resolvedRoom.type !== "public" && (!Array.isArray(resolvedRoom.members) || !resolvedRoom.members.includes(auth.currentUser.uid))) {
      throw new Error("You are not a participant in this conversation.");
    }
    await openChatRoom(roomId, resolvedRoom);
  } catch (error) {
    console.error("MIG chat room could not be reopened:", error);
    showMessage(error.message || "This conversation could not be opened. Refresh the conversation list and try again.");
  } finally {
    button.disabled = false;
  }
});
$("refreshChat").addEventListener("click",loadChatRoomList);

async function handleSignOut() {
  if (!auth) return;
  const buttons = [$("signOutSidebar"), $("signOutHeader"), $("signOutSuspended")].filter(Boolean);
  buttons.forEach(button => { button.disabled = true; button.setAttribute("aria-busy","true"); });
  try {
    await signOut(auth);
    location.replace("../platform/?emulator=1");
  } catch (error) {
    console.error("MIG sign out failed:", error);
    buttons.forEach(button => { button.disabled = false; button.removeAttribute("aria-busy"); });
    showMessage(error.message || "Sign out failed. Please try again.");
  }
}
$("signOutSidebar")?.addEventListener("click", handleSignOut);
$("signOutHeader")?.addEventListener("click", handleSignOut);
$("signOutSuspended")?.addEventListener("click", handleSignOut);
document.addEventListener("submit", event => {
  const assignment = event.target.closest("[data-department-assignment-uid]");
  if (assignment) { event.preventDefault(); saveDepartmentAssignment(assignment); return; }
  if (event.target?.id === "directorDepartmentReportForm") submitDepartmentReport(event);
});
document.addEventListener("click", event => {
  if (event.target.closest("[data-refresh-department-assignments]")) loadDepartmentAssignments();
  if (event.target.closest("[data-refresh-department-reports]")) loadDepartmentReports();
});
document.addEventListener("submit",event=>{
  const form=event.target.closest("[data-founder-record-form]");
  if(!form)return;
  event.preventDefault();
  const submit=form.querySelector('button[type="submit"]');
  if(submit)submit.disabled=true;
  saveFounderModuleRecord(form).catch(error=>{console.error("Founder record save failed:",error);showMessage(error.message || "Record could not be saved.");}).finally(()=>{if(submit)submit.disabled=false;});
});
document.addEventListener("click",event=>{
  const refresh=event.target.closest("[data-refresh-founder-records]");
  if(refresh)loadFounderModuleRecords(refresh.dataset.refreshFounderRecords);
});

document.addEventListener("submit",async event=>{
  const amend=event.target.closest("[data-leadership-amend-form]");
  const revoke=event.target.closest("[data-leadership-revoke-form]");
  const form=amend||revoke;
  if(!form)return;
  event.preventDefault();
  const button=form.querySelector('button[type="submit"]');
  if(button)button.disabled=true;
  const values=new FormData(form);
  try{
    if(amend){
      await callMigAdminFunction("manageLeadershipAppointment",{
        action:"amend",id:amend.dataset.leadershipAmendForm,
        title:String(values.get("title")||"").trim(),
        summary:String(values.get("summary")||"").trim(),
        reportsToUid:String(values.get("reportsToUid")||"").trim(),
        departmentId:String(values.get("departmentId")||"").trim(),
        businessUnitId:String(values.get("businessUnitId")||"").trim()
      });
      showMessage("Leadership appointment amended. The previous and updated details were recorded in audit history.");
    }else{
      await callMigAdminFunction("manageLeadershipAppointment",{
        action:"revoke",id:revoke.dataset.leadershipRevokeForm,
        reason:String(values.get("reason")||"").trim()
      });
      showMessage("Leadership appointment revoked. The record and audit history were preserved.");
    }
    await loadFounderModuleRecords("leadership-directory");
  }catch(error){
    console.error("Leadership governance action failed:",error);
    showMessage(error.message||"The leadership change could not be completed.");
  }finally{if(button)button.disabled=false;}
});

document.addEventListener("submit",event=>{
  const milestone=event.target.closest("[data-pm-milestone-form]");
  const risk=event.target.closest("[data-pm-risk-form]");
  const reviewRequest=event.target.closest("[data-pm-review-request]");
  const reviewDecision=event.target.closest("[data-project-review-decision]");
  if(milestone){createProjectMilestone(event);return;}
  if(risk){createProjectRisk(event);return;}
  if(reviewRequest){createProjectReview(event);return;}
  if(reviewDecision){submitProjectReviewDecision(event);return;}
});
document.addEventListener("change",event=>{
  const milestone=event.target.closest("[data-pm-milestone-status]");
  const risk=event.target.closest("[data-pm-risk-status]");
  if(milestone)updateProjectDeliveryStatus(milestone,"milestone");
  if(risk)updateProjectDeliveryStatus(risk,"risk");
});

setupMigDisciplineSelect();
start();
