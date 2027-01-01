// Shared set-up for the QA tests: the built app from public/, a fixed catalog, and stand-ins for the outside services only.
import http from "node:http"; import fs from "node:fs"; import { createRequire } from "node:module";
const { chromium } = createRequire("/")("playwright");
const PUBLIC = new URL("../../public/", import.meta.url);
const TYPES = { txt: "text/plain", html: "text/html", js: "text/javascript", json: "application/json", webmanifest: "application/json", png: "image/png", woff2: "font/woff2" };
const now = () => new Date().toISOString();
export const item = (id, name, priceEur, originZone, o = {}) => ({ id, name, brand: name.split(" ")[0], mpn: null, category: "cool_tech", priceEur, priceNote: "Shop price", originZone, merchant: "QA Shop", url: `https://qa.shop/products/${id}`, imageUrl: null, hook: "qa-test- gadget", specs: { chipOrDriver: "—", connectivity: "USB-C", ioOrFeature: "—", power: "—" }, pros: ["In stock"], caveat: "qa", svgVariant: "gadget", ...o });
export const ITEMS = [
  item("qa-a", "Alfa Lampada", 53.9, "non_eu"), item("qa-b", "Bravo Lampada", 53.91, "non_eu"), item("qa-c", "Carlo Lampada", 60, "eu_stock"), item("qa-d", "Delta Lampada", 60.01, "eu_stock"),
  item("qa-e", "Echoo Lampada", 150, "non_eu"), item("qa-f", "Foxtrot Lampada", 150.01, "non_eu"), item("qa-g", "Keychron K2 Pro Keyboard", 40, "eu_stock"), item("qa-h", "Keychron K2 Max Keyboard", 41, "eu_stock"),
];
export const catalog = (items = ITEMS) => ({ version: 1, generatedAt: now(), fullAt: now(), ratesDate: "2027-01-01", rates: { EUR: 1, USD: 1.1, GBP: 0.9 }, shops: { "QA Shop": { checkedAt: now(), count: items.length } }, items });
export const GEMINI = "AQ." + "a1".repeat(20), GITHUB = "github_pat_" + "A".repeat(40);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser; const servers = new Set();   // closed at the end even when a test failed halfway
export const stop = async () => { if (browser) await browser.close(); browser = null; for (const s of servers) { s.closeAllConnections(); s.close(); } servers.clear(); };

/* net: { catalog, found, oembed, reader, gemini, github } - each a function of the request, or plain data. */
export async function open({ store = {}, net = {}, path = "", sw = false, site = false } = {}) {
  browser = browser || await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, serviceWorkers: sw ? "allow" : "block", reducedMotion: "reduce", acceptDownloads: true });
  const page = await ctx.newPage(), log = { errors: [], calls: [], outside: [], dialogs: 0 }; page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => log.errors.push("pageerror: " + e.message)); page.on("console", (m) => m.type() === "error" && log.errors.push("console: " + m.text().slice(0, 200))); page.on("dialog", (d) => { log.dialogs++; d.dismiss(); });
  const give = (v, d) => (v === undefined ? d : typeof v === "function" ? v() : v);
  const file = (p) => { const f = p.replace(/^\/(voltflow\/)?/, "") || "index.html";
    if (f === "catalog.json") { const c = give(net.catalog, catalog()); return c === null ? { status: 500, body: "" } : { status: 200, type: TYPES.json, body: typeof c === "string" ? c : JSON.stringify(c) }; }
    if (f === "found.json") return { status: 200, type: TYPES.json, body: JSON.stringify(give(net.found, { shops: [], last: null })) };
    try { return { status: 200, type: TYPES[f.split(".").pop()], body: fs.readFileSync(new URL(f, PUBLIC)) }; } catch { return { status: 404, body: "" }; } };
  const srv = http.createServer((q, r) => { const x = file(new URL(q.url, "http://x").pathname); r.statusCode = x.status; if (x.type) r.setHeader("content-type", x.type); r.end(x.body); }).listen(0, "127.0.0.1"); await new Promise((r) => srv.once("listening", r)); servers.add(srv);
  const base = site ? "https://qa.github.io/voltflow/" : `http://localhost:${srv.address().port}/`;
  const answer = (route, v, d) => { const x = give(v, d); return x === "abort" ? route.abort() : route.fulfill({ status: x.status || 200, headers: CORS, contentType: x.type || TYPES.json, body: typeof x.body === "string" ? x.body : JSON.stringify(x.body ?? {}) }); };
  if (!sw) await ctx.route("**/*", async (route) => {
    const q = route.request(), u = new URL(q.url()); if (u.hostname === "localhost" || u.protocol === "data:" || u.protocol === "blob:") return route.continue();
    if (u.hostname === "qa.github.io") { const x = file(u.pathname); return route.fulfill({ status: x.status, contentType: x.type || "text/plain", body: x.body }); }
    if (q.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const body = q.postData(); log.calls.push({ host: u.hostname, url: u.href, method: q.method(), body, headers: q.headers() });
    if (u.hostname === "www.youtube.com") return answer(route, net.oembed, { body: { title: "qa-test- video", author_name: "QA" } });
    if (u.hostname === "r.jina.ai") return answer(route, net.reader, { type: "text/plain", body: "Title: qa\n\nMarkdown Content:\nnothing here\n" });
    if (u.hostname === "api.microlink.io") return answer(route, net.preview, { body: { status: "success", data: {} } });
    if (u.hostname === "generativelanguage.googleapis.com") { if (net.slow) await wait(net.slow); return answer(route, net.gemini && (() => net.gemini(JSON.parse(body))), { status: 500, body: {} }); }
    if (u.hostname === "api.github.com") return answer(route, net.github && (() => net.github(q.method(), body && JSON.parse(body))), { body: { workflow_runs: [] } });
    log.outside.push(u.href); return route.abort();
  });
  /* Storage is filled from a plain file of the same site, so the app itself starts only once. */
  await page.goto(base + "title-font-license.txt"); await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem("gadgettok:" + k, JSON.stringify(v)); }, store); await page.goto(base + path);
  await page.getByRole("button", { name: "Settings" }).waitFor();
  const calls = (host) => log.calls.filter((c) => c.host.includes(host));
  return { page, ctx, log, calls, base, srv, dialog: () => page.getByRole("dialog").last(), stored: (k) => page.evaluate((x) => JSON.parse(localStorage.getItem("gadgettok:" + x)), k), close: async () => { await ctx.close(); srv.closeAllConnections(); srv.close(); } };
}
export const gemini = (products) => ({ body: { candidates: [{ content: { parts: [{ text: JSON.stringify({ products }) }] } }] } });
export const seenProduct = (brand, name, o = {}) => ({ brand, name, role: "featured", evidence: "said", sure: true, time: "0:05", kind: "", usual: "", ...o });
