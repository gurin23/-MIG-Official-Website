import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail,sendEmailVerification,reload,GoogleAuthProvider,signInWithPopup,RecaptchaVerifier,signInWithPhoneNumber,connectAuthEmulator } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore,doc,getDoc,setDoc,serverTimestamp,connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig,firebaseReady } from "../firebase-config.js";
const ADMIN_EMAIL="ibrahimgurinmuhammad@gmail.com";
const $=id=>document.getElementById(id);let mode=new URLSearchParams(location.search).get("mode")==="register"?"register":"login";let confirmation=null,recaptcha=null,auth=null,db=null,registrationInProgress=false;
const TERMS_VERSION="1.0";
function msg(s){$("message").textContent=s}
function setMode(next){mode=next;$("phoneSignInSection").classList.toggle("hidden",mode!=="login");$("verificationRow").classList.add("hidden");$("forgotPasswordRow").classList.toggle("hidden",mode!=="login");$("applicationFields").classList.toggle("hidden",mode!=="register");$("fullName").required=mode==="register";$("joinReason").required=mode==="register";$("termsAgreement").required=mode==="register";$("termsAgreement").checked=false;$("loginTab").classList.toggle("active",mode==="login");$("registerTab").classList.toggle("active",mode==="register");$("title").textContent=mode==="login"?"Welcome back":"Create your MIG account";$("subtitle").textContent=mode==="login"?"Sign in to your MIG account. Your access level determines which workspace opens.":"Register as an organisation member. Only the designated administrator account can receive administrator privileges after verification."; $("emailSubmit").textContent=mode==="login"?"Login":"Create account";$("password").autocomplete=mode==="login"?"current-password":"new-password";msg("");}
async function routeUser(user) {
  if (user.email && !user.emailVerified) {
    $("verificationRow").classList.remove("hidden");
    msg("Please verify your email address using the link we sent before accessing your MIG workspace.");
    return;
  }
  $("verificationRow").classList.add("hidden");
  try {
    const adminSnapshot = await getDoc(doc(db, "admins", user.uid));
    const isAdmin =
      user.email?.toLowerCase() === ADMIN_EMAIL &&
      adminSnapshot.exists() &&
      adminSnapshot.data().active === true &&
      adminSnapshot.data().email?.toLowerCase() === ADMIN_EMAIL;
    const localEmulator =
      ["localhost", "127.0.0.1"].includes(location.hostname) &&
      new URLSearchParams(location.search).get("emulator") === "1";
    const destination = isAdmin ? "../workspace/" : "../member/";
    location.replace(localEmulator ? `${destination}?emulator=1` : destination);
  } catch (error) {
    console.error(error);
    msg("Signed in, but your access level could not be checked. Check Firestore setup.");
  }
}
function errorText(e){
 const map={
 "auth/invalid-credential":"The email or password is incorrect. If this is a new account, choose Register first.",
 "auth/wrong-password":"The password is incorrect. Try again or use password reset.",
 "auth/user-disabled":"This account has been disabled. Contact the MIG administrator.",
 "auth/invalid-continue-uri":"The password reset link configuration is invalid. Contact MIG support.",
 "auth/user-not-found":"No account exists for this email. Choose Register to create one.",
 "auth/email-already-in-use":"An account already exists with this email. Choose Login instead.",
 "auth/weak-password":"Choose a stronger password with at least 6 characters.",
 "auth/invalid-email":"Enter a valid email address.",
 "auth/missing-password":"Enter your password.",
 "auth/unauthorized-domain":"This website address is not authorised in Firebase Authentication. Add gurin23.github.io under Authentication → Settings → Authorised domains.",
 "auth/operation-not-allowed":"This sign-in provider is disabled. Enable Email/Password or Google in Firebase Console → Authentication → Sign-in method.",
 "auth/popup-blocked":"Your browser blocked the Google sign-in window. Allow pop-ups for this website and try again.",
 "auth/popup-closed-by-user":"The Google sign-in window was closed before completion.",
 "auth/cancelled-popup-request":"A Google sign-in window is already open. Close it and try again.",
 "auth/account-exists-with-different-credential":"This email already uses another sign-in method. Sign in with that method first.",
 "auth/invalid-api-key":"The Firebase API key in firebase-config.js is invalid. Recheck the Web App configuration.",
 "auth/api-key-not-valid":"The Firebase API key is not valid for this project. Copy the Web App config from Firebase Console.",
 "auth/project-not-found":"Firebase cannot find this project. Check the projectId in firebase-config.js.",
 "auth/configuration-not-found":"Firebase Authentication is not configured for this project. Open Firebase Console → Authentication and complete setup.",
 "auth/network-request-failed":"Network request failed. Check your internet connection, browser extensions and whether Firebase requests are blocked.",
 "auth/too-many-requests":"Firebase temporarily blocked repeated attempts. Wait before trying again.",
 "auth/internal-error":"Firebase returned an internal error. Check the Firebase Console and try again.",
 "auth/invalid-phone-number":"Enter a valid phone number with country code.",
 "auth/quota-exceeded":"SMS quota reached. Try again later.",
 "auth/captcha-check-failed":"The reCAPTCHA check failed. Reload the page and try again."
 };
 return (map[e.code]||e.message||"Unknown Firebase error.")+" [Code: "+(e.code||"no-code")+"]";
}
$("loginTab").onclick=()=>setMode("login");$("registerTab").onclick=()=>setMode("register");
$("resendVerification").onclick=async()=>{
 const user=auth?.currentUser;
 if(!user){msg("Please sign in again to request a verification email.");return;}
 const button=$("resendVerification");button.disabled=true;button.textContent="Sending...";
 try{await sendEmailVerification(user);msg("A new secure email-verification link has been sent. Open it, then return here and select “I've verified my email”. Check Spam/Junk if it does not arrive.");}
 catch(err){console.error("MIG email verification error:",err);msg(errorText(err));}
 finally{button.disabled=false;button.textContent="Resend verification email";}
};
$("checkVerification").onclick=async()=>{
 const user=auth?.currentUser;
 if(!user){msg("Please sign in again after verifying your email.");return;}
 try{await reload(user);if(user.emailVerified){$("verificationRow").classList.add("hidden");await routeUser(user);}else{msg("Your email is still unverified. Open the secure verification link in your inbox first, then return and try again.");}}
 catch(err){console.error(err);msg(errorText(err));}
};
$("forgotPassword").addEventListener("click",async()=>{
 const emailField=$("email");
 const email=emailField.value.trim().toLowerCase();
 if(!email){
  msg("Enter the email address linked to your MIG account first.");
  emailField.focus();
  return;
 }
 if(!emailField.checkValidity()){
  msg("Enter a valid email address, then try again.");
  emailField.focus();
  return;
 }
 if(!auth){
  msg("Firebase did not initialise. Reload the page and try again.");
  return;
 }
 const button=$("forgotPassword");
 button.disabled=true;
 button.setAttribute("aria-busy","true");
 button.textContent="Sending reset email...";
 msg("Connecting securely to Firebase Authentication...");
 try{
  await sendPasswordResetEmail(auth,email);
  msg("If this email is registered for email-and-password sign-in, a reset link has been sent. Check Inbox and Spam/Junk. Phone-only accounts cannot reset a password by email; use Phone sign-in instead.");
 }catch(err){
  console.error("MIG password reset error:",{code:err?.code,message:err?.message});
  msg(errorText(err));
 }finally{
  button.disabled=false;
  button.removeAttribute("aria-busy");
  button.textContent="Forgot password?";
 }
});
if(!firebaseReady){msg("Firebase configuration is incomplete. Configure firebase-config.js before registering or signing in.");$("emailSubmit").disabled=$("googleBtn").disabled=$("sendCode").disabled=true;}
else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  const useEmulators =
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    new URLSearchParams(location.search).get("emulator") === "1";
  if (useEmulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    console.info("MIG Platform: Connected to local Firebase emulators.");
  } else {
    console.info("MIG Platform: Using configured Firebase services.");
  }
  onAuthStateChanged(auth, user => {
    if (user && !registrationInProgress) routeUser(user);
  });
}
$("emailForm").addEventListener("submit",async e=>{
 e.preventDefault();msg("");
 if(!auth){msg("Firebase did not initialise. Check firebase-config.js and reload.");return;}
 const submit=$("emailSubmit");submit.disabled=true;
 const old=submit.textContent;submit.textContent=mode==="register"?"Creating account...":"Signing in...";
 try{
  if(mode==="register"){
  registrationInProgress=true;
  const fullName=$("fullName").value.trim(),joinReason=$("joinReason").value.trim();
  if(!fullName||!joinReason)throw new Error("Enter your full name and explain why you want to join MIG.");
  if(!$("termsAgreement").checked)throw new Error("You must read and agree to the MIG Terms & Conditions before creating an account.");
  const credential=await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);
  await setDoc(doc(db,"userProfiles",credential.user.uid),{
    uid:credential.user.uid,displayName:fullName,email:credential.user.email?.toLowerCase()||"",
    status:"pending",termsAcceptance:{accepted:true,version:TERMS_VERSION,acceptedAt:serverTimestamp()},application:{joinReason,preferredDepartment:$("preferredDepartment").value,
    skills:$("skills").value.trim(),availability:$("availability").value},
    createdAt:serverTimestamp(),updatedAt:serverTimestamp()
  });
  await sendEmailVerification(credential.user);
  await signOut(auth);
  registrationInProgress=false;
  setMode("login");
  msg("Your account has been created and your membership application is pending approval. We sent a secure verification link to your email. Open that link to verify your address, then sign in. This link is not a numeric OTP code.");
 }
  else await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);
 }catch(err){registrationInProgress=false;console.error("MIG authentication error:",err);if(auth.currentUser?.email&&!auth.currentUser.emailVerified){$("verificationRow").classList.remove("hidden");msg("Your account may already have been created, but verification did not complete. Use Resend verification email below.");}else{msg(errorText(err));}}
 finally{submit.disabled=false;submit.textContent=old;}
});
$("googleBtn").onclick=async()=>{
 if(mode==="register"){msg("To create a new MIG account, complete the registration form and agree to the Terms & Conditions first.");return;}
 if(!auth){msg("Firebase did not initialise. Check firebase-config.js and reload.");return;}
 const btn=$("googleBtn");btn.disabled=true;btn.textContent="Opening Google sign-in...";
 try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});await signInWithPopup(auth,provider);}
 catch(err){console.error("MIG Google sign-in error:",err);msg(errorText(err));}
 finally{btn.disabled=false;btn.textContent="Continue with Google";}
};
$("sendCode").onclick=async()=>{try{if(mode==="register")throw new Error("Phone sign-in is available for existing accounts only. Use the registration form and accept the Terms & Conditions to create a new account.");if(recaptcha){recaptcha.clear();recaptcha=null;}recaptcha=new RecaptchaVerifier(auth,"recaptcha-container",{size:"normal"});await recaptcha.render();confirmation=await signInWithPhoneNumber(auth,$("phone").value.trim(),recaptcha);$("otpArea").classList.remove("hidden");msg("Code sent. Enter the SMS code to continue.");}catch(e){msg(errorText(e));}};
$("verifyCode").onclick=async()=>{try{if(!confirmation)throw new Error("Request a code first.");await confirmation.confirm($("otp").value.trim());}catch(e){msg(e.code?errorText(e):e.message);}};
setMode(mode);