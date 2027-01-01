// "Find a shop that sells it": checks shops the app suggests for one product and keeps the good ones in public/found.json.
// REQUEST comes from the app as JSON. Nothing in it is trusted: each shop is opened here, and only what its own page says is used.
import fs from "node:fs";
import { lookup } from "node:dns/promises";
import { connect } from "node:net";
import { pathToFileURL } from "node:url";
import { buildModels, identify, isListing, otherMaker, spareFor, vague, words } from "../src/match.js";

const FILE = new URL("../public/found.json", import.meta.url), MAX_SHOPS = 40;
const UA = { "User-Agent": "voltflow-catalog/1.0 (personal catalog)", "Accept-Language": "it-IT,it;q=0.9,en;q=0.8" };
const text = (s, n) => String(typeof s === "string" || typeof s === "number" ? s : "").slice(0, 6000).replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;|&#34;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
export const goodHost = (h) => typeof h === "string" && h.length < 100 && /^(?=.*[a-z])([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/.test(h) && !/\.(local|internal|localhost|test|example|invalid|onion|home|lan)$/.test(h);
const bare = (h) => h.replace(/^www\./, "");
export function loadFound() { try { const f = JSON.parse(fs.readFileSync(FILE, "utf8")); return { shops: Array.isArray(f.shops) ? f.shops : [], last: f.last || null }; } catch { return { shops: [], last: null }; } }
/* The shops the catalog already trusts. Their own search also finds what the catalog leaves out, such as dearer products. */
export function trustedShops() { const t = fs.readFileSync(new URL("./update-catalog.mjs", import.meta.url), "utf8"); return [...t.matchAll(/^  \{ host: "([^"]+)", name: "([^"]+)",.*?origin: "(\w+)"/gm)].map((m) => ({ host: m[1], name: m[2], eu: m[3] !== "non_eu" })); }
const save = (f) => fs.writeFileSync(FILE, JSON.stringify(f, null, 1) + "\n");
/* Only public internet addresses: never the machine this runs on or its network. */
export const privateIp = (ip) => /^(0|10|127|169\.254|192\.168|192\.0\.0|198\.1[89]|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|172\.(1[6-9]|2\d|3[01])|22[4-9]|2[3-5]\d)\./.test(ip) || /^(::|::1|f[cd]|fe[89ab]|ff|::ffff:|64:ff9b:)/i.test(ip);
async function publicHost(host) {
  if (!goodHost(host)) throw new Error("the address isn't valid");
  if (process.env.HTTPS_PROXY) return;   // behind a proxy, which looks names up itself
  const all = await lookup(host, { all: true }).catch(() => []); if (!all.length || all.some((a) => privateIp(a.address))) throw new Error("the address isn't a public website");
}
const sameSite = (h, host) => bare(h) === bare(host) || h.endsWith("." + bare(host));
/* Every redirect is checked before it is followed, and reading stops at 8 MB. */
async function open(url, host, kind = "") {
  let at = new URL(url), r;
  for (let hop = 0; ; hop++) {
    if (at.protocol !== "https:" || at.port || at.username || !sameSite(at.hostname, host)) throw new Error("the link leads to another site");
    await publicHost(at.hostname);
    r = await fetch(at, { headers: UA, redirect: "manual", signal: AbortSignal.timeout(20000) });
    if (![301, 302, 303, 307, 308].includes(r.status)) break;
    if (hop >= 4 || !r.headers.get("location")) throw new Error("the link leads nowhere");
    at = new URL(r.headers.get("location"), at);
  }
  if (!r.ok) throw new Error(r.status === 403 || r.status === 429 || r.status === 503 ? "the shop doesn't let apps read it" : r.status === 404 ? "the product page is gone" : "the shop answered with an error");
  const parts = []; let size = 0;
  for await (const c of r.body) { size += c.length; if (size > 8e6) throw new Error("the page is too big"); parts.push(c); }
  const body = Buffer.concat(parts).toString("utf8"); return { text: async () => body, json: async () => JSON.parse(body) };
}
/* How long a shop has existed, from two public records. New shops are the usual sign of a scam, so an unknown age counts as too young. */
const YEAR = 365 * 864e5, MIN_AGE = 2 * YEAR;
const ask = async (u) => { const r = await fetch(u, { headers: { "User-Agent": UA["User-Agent"] }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
const WHOIS = { it: "whois.nic.it", fr: "whois.nic.fr" };   // registries that only answer the older kind of question
export const whoisDate = (t) => Date.parse((String(t).match(/^\s*created:\s*(\d{4}-\d\d-\d\d)/im) || [])[1]) || 0;
const whois = (server, name) => new Promise((done, fail) => { let t = ""; const c = connect(43, server, () => c.write(name + "\r\n")); c.setTimeout(12000, () => c.destroy(new Error("slow"))); c.on("data", (x) => { t += x; if (t.length > 50000) c.destroy(); }); c.on("error", fail); c.on("close", () => done(whoisDate(t))); });
let list = null;   // the official list of which registry answers for which ending
const DIRECT = { com: "https://rdap.verisign.com/com/v1/", net: "https://rdap.verisign.com/net/v1/" };
const registry = async (tld) => { if (DIRECT[tld]) return DIRECT[tld]; list = list || ask("https://data.iana.org/rdap/dns.json"); const s = (await list).services.find(([ends]) => ends.includes(tld)), base = s && s[1].find((u) => u.startsWith("https://")); if (!base) throw new Error("no registry"); return base; };
export async function bornAt(host) {
  const h = bare(host), two = h.split(".").slice(-2).join("."), site = /^(co|com|net|org|ac|gov)\.[a-z]{2}$/.test(two) ? h.split(".").slice(-3).join(".") : two;
  const tld = site.split(".").pop();
  const registered = (WHOIS[tld] ? whois(WHOIS[tld], site) : registry(tld).then((base) => ask(base + "domain/" + site)).then((d) => Date.parse(((d.events || []).find((e) => e.eventAction === "registration") || {}).eventDate) || 0)).catch(() => 0);
  const archived = ask(`https://archive.org/wayback/available?url=${h}&timestamp=${new Date(Date.now() - MIN_AGE - 30 * 864e5).toISOString().slice(0, 10).replace(/-/g, "")}`).then((d) => { const t = (((d.archived_snapshots || {}).closest || {}).timestamp || "").match(/^(\d{4})(\d\d)(\d\d)/); return t ? Date.parse(`${t[1]}-${t[2]}-${t[3]}`) : 0; }).catch(() => 0);
  const [a, b] = await Promise.all([registered, archived]); return a || b;   // the registration counts when it is known: an address can be sold on
}
/* "The maker's own store" is believed only when the maker's name is in the shop's address. */
export const ownStore = (host, wanted) => { const first = words(wanted)[0] || "", names = [first, words(wanted).slice(0, 2).join("")].filter((w) => w.length > 2), label = bare(host).split(".").slice(0, -1).join(".").split(/[.-]/); return names.some((n) => label.includes(n)); };
/* The product a page describes to search engines (schema.org), which is where its price and stock are stated. */
export function productOn(html) {
  const found = [], walk = (o, d = 0) => { if (!o || typeof o !== "object" || d > 8) return; if (Array.isArray(o)) { o.forEach((x) => walk(x, d + 1)); return; } const t = [].concat(o["@type"] || []); if (t.includes("Product") || t.includes("ProductGroup")) found.push(o); for (const k of ["@graph", "mainEntity", "hasVariant", "itemListElement", "item"]) walk(o[k], d + 1); };
  /* Plain searching, step by step: a page can't be written so that this takes long. */
  const h = String(html).slice(0, 8e6), low = h.toLowerCase();
  for (let at = 0, n = 0; n < 40; n++) {
    at = low.indexOf("application/ld+json", at); if (at < 0) break;
    const from = low.indexOf(">", at), to = from < 0 ? -1 : low.indexOf("</script", from); if (to < 0) break;
    if (to - from < 500000) { try { walk(JSON.parse(h.slice(from + 1, to).trim().replace(/[\u0000-\u001f]/g, " "))); } catch { /* broken data */ } }
    at = to;
  }
  for (const p of found) {
    const offers = [p.offers].flat().flatMap((o) => (o && o.offers ? [o.offers].flat().concat(o) : o)).filter(Boolean);
    const prices = offers.map((o) => { const s = [o.priceSpecification].flat()[0] || {}; return { price: Number(String(o.price ?? o.lowPrice ?? s.price ?? "").replace(/,(\d{2})$/, ".$1")), currency: text(o.priceCurrency || s.priceCurrency, 3).toUpperCase(), stock: String(o.availability || "") }; }).filter((o) => o.price > 0 && o.currency);
    const open = prices.filter((o) => !/OutOfStock|SoldOut|Discontinued|PreOrder|BackOrder/i.test(o.stock)).sort((a, b) => a.price - b.price)[0];
    if (!prices.length) continue;
    return { name: text(p.name, 140), brand: text(p.brand && typeof p.brand === "object" ? [p.brand].flat()[0].name : p.brand, 30), about: text(p.description, 1500), price: open ? open.price : 0, currency: (open || prices[0]).currency, stock: !!open, mpn: text(p.mpn || p.sku, 40) };
  }
  return null;
}
/* Is it the very product that was asked for, and not another version or an accessory? */
export function isSame(wanted, p) {
  if (spareFor(wanted, p.name) || vague(wanted, p.brand)) return false;
  if (isListing(wanted, p.name, p.brand)) return true;
  if (/\b(custodia|cover|case|per|for)\b/i.test(p.name.slice(0, 40))) return false;
  const item = { id: "x", name: p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name, brand: p.brand || p.name.split(" ")[0], merchant: "", priceEur: 1 };
  return !otherMaker(wanted, item) && !!identify(buildModels([item]), wanted);
}
async function readFeed(host) { try { const j = await (await open(`https://${host}/products.json?limit=5&country=IT`, host)).json(); return Array.isArray(j.products) && j.products.length > 0; } catch { return false; } }
async function shopifyPage(host, wanted, url) {
  const tries = url && /\/products\/[^/?#]+/.test(url) ? [url.match(/\/products\/([^/?#]+)/)[1]] : [];
  try { const j = await (await open(`https://${host}/search/suggest.json?q=${encodeURIComponent(wanted)}&resources[type]=product&resources[limit]=8`, host)).json(); tries.push(...j.resources.results.products.filter((p) => isSame(wanted, { name: text(p.title, 140), brand: text(p.vendor, 30) })).sort((a, b) => a.title.length - b.title.length).map((p) => p.handle)); /* the plainest name first, before kits */ } catch { /* no search */ }
  for (const h of [...new Set(tries)].slice(0, 6)) {
    try { const { product: p } = await (await open(`https://${host}/products/${encodeURIComponent(decodeURIComponent(h))}.json?country=IT`, host)).json(); if (isSame(wanted, { name: text(p.title, 140), brand: text(p.vendor, 30) })) return `https://${host}/products/${p.handle}`; } catch { /* next one */ }
  }
  return null;
}
/* What one page sells now. Used when a shop is added and at every later search. */
export async function readPage(url) {
  const host = new URL(url).hostname, handle = (url.match(/\/products\/([^/?#]+)/) || [])[1];
  if (handle) { try {
    const { product: p } = await (await open(`https://${host}/products/${handle}.json?country=IT`, host)).json(), img = ((p.image || (p.images || [])[0]) || {}).src;
    /* Stock is stated per country and per version: the price shown is for the cheapest version an Italian buyer can order now. */
    let open2 = null; try { const j = await (await open(`https://${host}/products/${handle}.js?country=IT`, host)).json(); open2 = new Set(j.variants.filter((x) => x.available).map((x) => x.id)); } catch { /* not stated */ }
    const all = p.variants.map((x) => ({ id: x.id, price: +x.price, currency: x.price_currency })).filter((x) => x.price > 0 && x.currency).sort((a, b) => a.price - b.price), now = open2 ? all.filter((x) => open2.has(x.id)) : all, stock = now.length > 0, v = now[0] || all[0];
    if (v) return { name: text(p.title, 140), brand: text(p.vendor, 30), about: text(p.body_html, 1500), price: v && v.price, currency: v && v.currency, stock, mpn: "", image: /^https:\/\/cdn\.shopify\.com\//.test(img || "") ? img : null };
  } catch { /* read it as an ordinary page */ } }
  const p = productOn(await (await open(url, host)).text()); if (!p) throw new Error("the page doesn't state a price the app can read"); return p;
}
async function check(s, wanted) {
  const name = text(s && s.name, 40), host = String((s && s.host) || "").toLowerCase(), out = { host, name: name || host };
  try {
    if (!goodHost(host)) throw new Error("the address isn't valid");
    const official = s.official === true && ownStore(host, wanted);
    if (!(official || (+s.rating >= 3.5 && +s.rating <= 5 && +s.reviews >= 25))) throw new Error("its ratings are too low or too few");
    const born = await bornAt(host); if (!born) throw new Error("how long it has existed couldn't be checked"); if (Date.now() - born < MIN_AGE) throw new Error("it is less than two years old, which is too new to trust by itself");
    let url = null; try { const u = new URL(s.url); if (u.protocol === "https:" && bare(u.hostname) === bare(host)) url = u.origin + u.pathname + (/[?&](id|p|product|sku|cod)=/i.test(u.search) ? u.search : ""); } catch { /* search the shop instead */ }
    const at = url ? new URL(url).hostname : host, feed = await readFeed(at);
    if (feed) url = (await shopifyPage(at, wanted, url)) || null;
    if (!url) throw new Error("the product wasn't found there");
    const p = await readPage(url);
    if (!isSame(wanted, p)) throw new Error(`its page shows another product (${p.name.slice(0, 50)})`);
    if (!p.stock) throw new Error("it's out of stock there");
    return { ...out, ok: true, shop: { host: at, name: out.name, eu: s.eu === true, feed, page: { url, want: wanted } } };
  } catch (e) { return { ...out, ok: false, why: e.name === "TimeoutError" ? "the shop didn't answer" : /fetch failed|JSON/.test(e.message) ? "the shop couldn't be read" : text(e.message, 120) }; }
}
async function searchTrusted(wanted) {
  const queue = trustedShops(), hits = [];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let s; (s = queue.shift());) {
    try { const url = await shopifyPage(s.host, wanted, null); if (!url) continue; const p = await readPage(url); if (!isSame(wanted, p)) continue;
      hits.push(p.stock ? { host: s.host, name: s.name, ok: true, known: true, eu: s.eu, shop: { host: s.host, name: `${s.name} (on request)`, eu: s.eu, feed: false, known: true, page: { url, want: wanted } } } : { host: s.host, name: s.name, ok: false, known: true, eu: s.eu, url, why: "it's out of stock there" });
    } catch { /* this shop can't be searched now */ }
  } }));
  return hits.sort((a, b) => b.ok - a.ok || b.eu - a.eu).slice(0, 6);
}
export async function add(raw, known = []) {
  const q = JSON.parse(raw), id = /^[a-z0-9]{6,30}$/.test(q.id) ? q.id : "none", f = loadFound();
  if (q.remove) { f.shops = f.shops.filter((s) => s.host !== q.remove); f.last = { id, removed: text(q.remove, 100), results: [] }; save(f); return f; }
  const wanted = text(q.product, 90); if (wanted.length < 3 || !Array.isArray(q.shops)) throw new Error("bad request");
  const seen = new Set(), list = q.shops.filter((s) => s && s.host && !seen.has(s.host) && seen.add(s.host)).slice(0, 6), [mine, others] = await Promise.all([searchTrusted(wanted), Promise.all(list.map((s) => check(s, wanted)))]), results = [...mine, ...others.filter((r) => !mine.some((m) => bare(m.host) === bare(r.host)))];
  let n = 0;
  for (const r of results) if (r.ok) {
    if (++n > 3) { r.ok = false; r.why = "three other shops were enough"; delete r.shop; continue; }
    const old = f.shops.find((s) => bare(s.host) === bare(r.shop.host)), name = [...known, ...f.shops.filter((s) => s !== old).map((s) => s.name)].some((k) => k.toLowerCase() === r.name.toLowerCase()) ? bare(r.shop.host) : r.known ? r.shop.name : r.name;
    const page = r.shop.page;
    if (old) { old.pages = [page, ...old.pages.filter((p) => p.url !== page.url)].slice(0, 30); r.name = old.name; }
    else { f.shops.push({ host: r.shop.host, name, eu: r.shop.eu, feed: r.shop.feed && !known.includes(name), pages: [page], ...(r.shop.known ? { known: true } : {}), added: new Date().toISOString().slice(0, 10) }); r.name = name; }
    r.host = r.shop.host; r.url = page.url; delete r.shop; if (r.known) r.name = r.name.replace(" (on request)", "");
  }
  f.shops = f.shops.slice(-MAX_SHOPS); f.last = { id, at: new Date().toISOString(), results }; save(f);
  return f;
}
/* The request is read from the event file, not from the job's settings, because those are printed in the public log. */
export const requested = () => { try { return process.env.REQUEST || String((JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")).inputs || {}).request || ""); } catch { return ""; } };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const raw = requested(); if (raw) { const f = await add(raw.slice(0, 20000)); console.log(`Checked ${f.last.results.length} shops, added ${f.last.results.filter((r) => r.ok).length}`); } }
