// MIG Firebase Web App configuration.
// Replace these placeholders with the configuration for your Firebase Web App.
// This is public client configuration, not a service-account credential.
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

export const firebaseReady = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" &&
    value.length > 0 &&
    !value.startsWith("YOUR_") &&
    !value.includes("YOUR_PROJECT_ID")
);
