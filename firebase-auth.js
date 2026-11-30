import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, RecaptchaVerifier,
  signInWithPhoneNumber, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseReady } from "./firebase-config.js";

let auth = null;
let db = null;
let recaptcha = null;
let phoneConfirmation = null;
const $ = (id) => document.getElementById(id);

function setMessage(message) {
  const el = $("authMessage");
  if (el) el.textContent = message || "";
}
function showLogin() {
  $("authGate").style.display = "grid";
  $("app-shell").style.display = "none";
  $("authLogin").style.display = "block";
  $("accessDenied").style.display = "none";
}
function showDenied(user) {
  $("authGate").style.display = "grid";
  $("app-shell").style.display = "none";
  $("authLogin").style.display = "none";
  $("accessDenied").style.display = "block";
  $("pendingUid").textContent = user.uid;
}
function showWorkspace(user) {
  $("authGate").style.display = "none";
  $("app-shell").style.display = "grid";
  $("adminAvatar").textContent = (user.email || user.phoneNumber || "M").slice(0,1).toUpperCase();
}
async function verifyAdmin(user) {
  const marker = await getDoc(doc(db, "admins", user.uid));
  return marker.exists() && marker.data().active === true;
}
async function clearRecaptcha() {
  if (recaptcha) {
    try { recaptcha.clear(); } catch (_) {}
    recaptcha = null;
  }
}
function explainError(error) {
  const messages = {
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/too-many-requests": "Too many attempts. Try again later.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed.",
    "auth/unauthorized-domain": "This website domain is not authorised in Firebase Authentication.",
    "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase.",
    "auth/invalid-phone-number": "Enter a valid phone number with its country code.",
    "auth/quota-exceeded": "The SMS quota has been reached. Try again later.",
    "auth/network-request-failed": "Network request failed. Check your connection."
  };
  return messages[error?.code] || "Sign-in could not be completed. Check Firebase setup and try again.";
}
async function handleError(error) {
  console.error("MIG authentication error:", error);
  setMessage(explainError(error));
}
async function logout() {
  if (!auth) return;
  await clearRecaptcha();
  phoneConfirmation = null;
  await signOut(auth);
}
async function start() {
  if (!firebaseReady) {
    $("configWarning").hidden = false;
    showLogin();
    setMessage("Firebase configuration is incomplete. Replace the placeholders before signing in.");
    return;
  }
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (error) {
    await handleError(error);
    return;
  }

  $("emailLogin").addEventListener("submit", async (event) => {
    event.preventDefault();
    setMessage("");
    try {
      await signInWithEmailAndPassword(auth, $("adminEmail").value.trim(), $("adminPassword").value);
    } catch (error) { await handleError(error); }
  });

  $("googleLogin").addEventListener("click", async () => {
    setMessage("");
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) { await handleError(error); }
  });

  $("sendPhoneCode").addEventListener("click", async () => {
    setMessage("");
    const phone = $("adminPhone").value.trim();
    if (!phone) { setMessage("Enter your phone number with country code."); return; }
    try {
      await clearRecaptcha();
      recaptcha = new RecaptchaVerifier(auth, "recaptcha-container", { size: "normal" });
      await recaptcha.render();
      phoneConfirmation = await signInWithPhoneNumber(auth, phone, recaptcha);
      $("otpArea").hidden = false;
      setMessage("Verification code sent. Check your phone.");
    } catch (error) {
      await clearRecaptcha();
      await handleError(error);
    }
  });

  $("verifyPhoneCode").addEventListener("click", async () => {
    setMessage("");
    const code = $("phoneCode").value.trim();
    if (!phoneConfirmation || !code) { setMessage("Enter the SMS verification code first."); return; }
    try {
      await phoneConfirmation.confirm(code);
      phoneConfirmation = null;
      await clearRecaptcha();
    } catch (error) { await handleError(error); }
  });

  onAuthStateChanged(auth, async (user) => {
    if (!user) { showLogin(); return; }
    try {
      if (await verifyAdmin(user)) showWorkspace(user);
      else showDenied(user);
    } catch (error) {
      showLogin();
      setMessage("Could not verify administrator permissions. Check Firestore setup and security rules.");
      console.error(error);
    }
  });
}

$("adminSignOut")?.addEventListener("click", logout);
$("deniedSignOut")?.addEventListener("click", logout);
$("copyUid")?.addEventListener("click", async () => {
  const uid = $("pendingUid").textContent;
  try { await navigator.clipboard.writeText(uid); setMessage("UID copied."); }
  catch (_) { setMessage("Select and copy the UID shown above."); }
});

start();
