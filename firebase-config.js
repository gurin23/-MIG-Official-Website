// MIG Firebase Web App configuration.
// Firebase web configuration is public client-side metadata.
// Protect data with Firebase Security Rules; never put service-account credentials here.
export const firebaseConfig = {
  apiKey: "AIzaSyCd8_JWoCG3cK_x6bpLz2CAc5K6SDFo0zU",
  authDomain: "modern-innovation-group.firebaseapp.com",
  projectId: "modern-innovation-group",
  storageBucket: "modern-innovation-group.firebasestorage.app",
  messagingSenderId: "127463719759",
  appId: "1:127463719759:web:c7c444af2a08aa66ca3b3a",
  measurementId: "G-752EY367CP"
};

export const firebaseReady = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" && value.length > 0
);


// Set this to the deployed MIG Cloudflare Worker origin (for example,
// https://<worker-subdomain>.workers.dev). Leave empty until the exact
// production Worker URL has been verified. Never put credentials here.
export const adminGatewayUrl = "https://76e116c1-mig-official-website.ibrahimgurinmuhammad.workers.dev";
