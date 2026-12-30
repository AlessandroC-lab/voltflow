import React from "react";
import { createRoot } from "react-dom/client";
import App from "./voltflow.jsx";

// The app talks to window.storage; here that is this phone's own localStorage.
window.storage = {
  async get(key) { const value = localStorage.getItem(key); return value === null ? null : { key, value }; },
  async set(key, value) { localStorage.setItem(key, value); return { key, value }; },
  async list(prefix = "") { return { keys: Object.keys(localStorage).filter((k) => k.startsWith(prefix)) }; },
};
createRoot(document.getElementById("root")).render(<App />);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
