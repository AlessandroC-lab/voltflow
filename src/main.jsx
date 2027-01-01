import React from "react";
import { createRoot } from "react-dom/client";
import App from "./voltflow.jsx";

// The app talks to window.storage; here that is this phone's own localStorage.
window.storage = {
  async get(key) { const value = localStorage.getItem(key); return value === null ? null : { key, value }; },
  async set(key, value) { localStorage.setItem(key, value); return { key, value }; },
  async list(prefix = "") { return { keys: Object.keys(localStorage).filter((k) => k.startsWith(prefix)) }; },
  async delete(key) { localStorage.removeItem(key); return { key, deleted: true }; },
};

/* If the app itself breaks: a way back, and a way to take the data along. Uses nothing from the app. */
const read = (k) => { try { return JSON.parse(localStorage.getItem("gadgettok:" + k)) || undefined; } catch { return undefined; } };
class Guard extends React.Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  save() {
    const text = JSON.stringify({ app: "voltflow", version: 2, backup: true, exportedAt: new Date().toISOString(), items: read("wishlist") || [], prefs: read("prefs"), extra: read("extra"), seen: read("seen"), ideas: read("ideas") });
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.href = url; a.download = "voltflow-backup.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  reset() { for (const k of ["prefs", "extra", "seen"]) localStorage.removeItem("gadgettok:" + k); window.location.reload(); }
  render() {
    if (!this.state.broken) return this.props.children;
    const b = { display: "block", width: "100%", minHeight: 48, margin: "10px 0 0", borderRadius: 10, border: "1px solid #3a454f", background: "#1a2128", color: "#e8eef3", font: "600 16px system-ui,sans-serif" };
    return <div role="alert" style={{ maxWidth: 420, margin: "0 auto", padding: "80px 24px", font: "16px/1.5 system-ui,sans-serif" }}>
      <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1><p style={{ margin: "0 0 12px" }}>Your wishlist is still on this phone. Reloading usually fixes this.</p>
      <button type="button" style={{ ...b, background: "#34d399", color: "#04251a" }} onClick={() => window.location.reload()}>Reload</button>
      <button type="button" style={b} onClick={this.save}>Save a backup</button>
      <button type="button" style={b} onClick={this.reset}>Reset settings, keep my wishlist</button></div>;
  }
}
/* Another website must not show the app inside itself and trick you into tapping its buttons. */
if (window.top !== window.self) document.getElementById("root").textContent = "Open Voltflow in its own tab.";
else createRoot(document.getElementById("root")).render(<Guard><App /></Guard>);

/* New versions are fetched in the background; the app then offers to reload. */
if ("serviceWorker" in navigator) {
  const sw = navigator.serviceWorker, had = !!sw.controller;
  let asked = Date.now();
  sw.addEventListener("controllerchange", () => { if (had) { window.voltflowUpdate = true; window.dispatchEvent(new Event("voltflow-update")); } });
  sw.register("./sw.js").then((r) => document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Date.now() - asked > 36e5) { asked = Date.now(); r.update().catch(() => {}); } })).catch(() => {});
}
