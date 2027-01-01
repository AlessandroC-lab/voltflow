import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import {
  Heart, ExternalLink, Sliders, Cpu, Radio, Headphones, Wrench, Monitor, Zap, Trash2, Download, Upload, X,
  ChevronUp, ChevronDown, RefreshCw, AlertCircle, Check, Info, Globe, Eye, Filter, Settings, Share2, Search, Shuffle, Sparkles,
  Link2, Scale, Gift, Compass, ShoppingBasket, Folder, Plus, Package, Gamepad2, Music, Plane, Home, Camera, GraduationCap, Laptop, Pencil, EyeOff, History, Undo2, Lightbulb,
} from "lucide-react";
import { firstUrl, youtubeId, urlWords, buildIndex, youtubeTitle, readPage } from "./find.js";
import { readCited, twinOf } from "./cite.js";
import { nearby, ofKind } from "./match.js";
import { watch, recheck, describe, describeUrl, MAX_CHECKS, readAiKey, seconds, AI_KEY_PAGE } from "./watch.js";
import { readLink } from "./links.js";
import { findShops, fetchFound } from "./shops.js";
import { PROJECT, RUN_PAGE, KEY_PAGE, RECENT_MS, readKey, keyProblem, start as startHunt, request as startRequest, progress as huntProgress, newest as newestRun, shopsFor } from "./hunt.js";
import { makeIdea, validIdeas, sameIdea, siteOf, isPrivate, firstWords, forgotten, STATUS, MAX_IDEAS } from "./ideas.js";
import { PEOPLE, giftIdeas, tasteOf, turns, basketOf, earKind, earTurns, EAR_KINDS } from "./explore.js";

/* ───────────── Editable constants ───────────── */
const MAX_SEEN = 8000;
const CATALOG_URL = "./catalog.json";
const CATALOG_RECHECK_MS = 3600e3;
const AUTO_AGE_MS = 2 * 3600e3, AUTO_RETRY_MS = 30 * 60e3;   // on opening: search when the last full one is this old, and never twice within half an hour
const NEW_DAYS = 14;
const STALE_DAYS = 3;
const DUTY_EUR = 3;               // flat duty per tariff category, from 1 July 2026
const HANDLING_EUR = 2;           // EU handling fee, from 1 November 2026
const VAT_IT = 0.22;
const EU_LIMIT = 150;
const UPLIFT_LOW = +(DUTY_EUR * (1 + VAT_IT) + HANDLING_EUR).toFixed(2);     // 5.66
const UPLIFT_HIGH = +((DUTY_EUR + HANDLING_EUR) * (1 + VAT_IT)).toFixed(2);  // 6.10
const PRESETS = [10, 20, 35, 60, 100, 200];
const KEYS = { prefs: "gadgettok:prefs", wishlist: "gadgettok:wishlist", seen: "gadgettok:seen", extra: "gadgettok:extra", github: "gadgettok:github", auto: "gadgettok:auto", gemini: "gadgettok:gemini", pace: "gadgettok:pace", spent: "gadgettok:spent", ideas: "gadgettok:ideas", nudge: "gadgettok:nudge", autolook: "gadgettok:autolook" };   // github and gemini: keys, never exported
const DEFAULT_EXTRA = { lists: [], compare: [], shipping: {}, cats: {}, more: [], hidden: [] };   // lists, comparison, shipping costs and taste
const NO_FILTERS = { euOnly: false, saleOnly: false, newOnly: false, earKinds: [] }, SHOW_ALL = { selectedCategories: [], ...NO_FILTERS };
const CAN_SHARE = typeof navigator !== "undefined" && !!navigator.share;
const MAX_COMPARE = 3, MAX_LISTS = 30;
const DEFAULT_PREFS = {
  maxPrice: 60, includeEuFees: true, vatMode: "full", stretch: true, autoSearch: true, selectedCategories: [], euOnly: false, saleOnly: false, newOnly: false, earKinds: [],
  externalImgMode: true,
};

const CATS = {
  cool_tech: { label: "Cool Tech", hue: 325, icon: Sparkles, variant: "gadget" },
  esp32: { label: "ESP32", hue: 158, icon: Cpu, variant: "board_compact" },
  lora_rf: { label: "LoRa / RF", hue: 268, icon: Radio, variant: "lora_node" },
  audio: { label: "Earphones", hue: 198, icon: Headphones, variant: "iem_audio" },
  arduino_pico: { label: "Arduino / Pico", hue: 44, icon: Zap, variant: "board_usb" },
  displays_hid: { label: "Displays / HID", hue: 226, icon: Monitor, variant: "display_epaper" },
  tools_robotics: { label: "Sensors / Tools", hue: 18, icon: Wrench, variant: "tool_module" },
};
const CAT_IDS = Object.keys(CATS);
const VARIANTS = ["board_compact", "board_usb", "lora_node", "iem_audio", "display_epaper", "dial_hmi", "tool_module", "speaker", "lamp", "gadget"];
const ORIGINS = {
  eu_stock: { label: "EU Stock", note: "No extra import fee", cls: "ok" },
  eu_store: { label: "EU Store", note: "No import fee expected", cls: "ok" },
  eu_ddp: { label: "EU DDP", note: "Taxes and duties prepaid at checkout", cls: "ok" },
  non_eu: { label: "Non-EU Direct", note: "Import fees may apply", cls: "warn" },
};
/* Without built-in names such as "constructor", so only the entries above count as known. */
Object.setPrototypeOf(CATS, null); Object.setPrototypeOf(ORIGINS, null);
/* ───────────── Pure helpers ───────────── */
const eur = (n) => "€" + Number(n).toFixed(2);
const cap = (n) => "€" + (Number.isInteger(n) ? n : n.toFixed(2));
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function httpsUrl(v) {
  try {
    const u = new URL(String(v));
    return u.protocol === "https:" && u.hostname.includes(".") && !/(^|\.)example\.(com|org|net)$/.test(u.hostname) ? u : null;
  } catch { return null; }
}
const hostOf = (u) => { const x = httpsUrl(u); return x ? x.hostname.replace(/^www\./, "") : ""; };
/* Landed cost. Fees apply to non-EU parcels up to €150; above that VAT is charged on import, and the normal tariff on top. */
const withVat = (n) => Math.round(n * (1 + VAT_IT) * 100) / 100, span = (a, b) => (eur(a) === eur(b) ? eur(a) : `${eur(a)}–${eur(b)}`);
function landed(item, includeEuFees) {
  if (!includeEuFees || item.originZone !== "non_eu") return { kind: "none", low: item.priceEur, high: item.priceEur };
  if (item.priceEur > EU_LIMIT) return { kind: "tariff", low: withVat(item.priceEur), high: withVat(item.priceEur) };
  return { kind: "fees", low: item.priceEur + UPLIFT_LOW, high: item.priceEur + UPLIFT_HIGH };
}
function effectiveMaxPrice(item, includeEuFees, vatMode = "full") {
  const l = landed(item, includeEuFees);
  return Math.round((vatMode === "duty" ? l.low : l.high) * 100) / 100;
}

/* The one gate every outside object passes: live results, stored items and imports. */
function validateGadget(raw) {
  if (!raw || typeof raw !== "object") return null;
  const str = (v, n, d = "") => (typeof v === "string" || typeof v === "number" ? clip(String(v).slice(0, 2000).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(), n) || d : d);
  const name = str(raw.name, 120);
  const price = /^(number|string)$/.test(typeof raw.priceEur) ? Math.round(Number(raw.priceEur) * 100) / 100 : NaN;
  const url = httpsUrl(raw.url);
  if (!name || !(price > 0 && price <= 100000) || !url || !CATS[raw.category]) return null;
  const host = url.hostname.replace(/^www\./, "");
  const origin = ORIGINS[raw.originZone] ? raw.originZone : "non_eu";
  const s = raw.specs && typeof raw.specs === "object" ? raw.specs : {};
  return {
    id: str(raw.id, 100) || slug(name),
    name, brand: str(raw.brand, 40, "Unbranded"), mpn: str(raw.mpn, 50) || null, category: raw.category,
    priceEur: price, priceNote: str(raw.priceNote, 100, "Check VAT and shipping at the shop"),
    originZone: origin, ...(raw.rated > 0 && raw.rated <= 5 ? { rated: +raw.rated } : {}), merchant: str(raw.merchant, 40, host), url: url.href,
    imageUrl: hostOf(raw.imageUrl) === "cdn.shopify.com" ? raw.imageUrl : null,
    fetchedAt: str(raw.fetchedAt, 30), ...(daysOld(raw.launched) <= NEW_DAYS && daysOld(raw.launched) !== null ? { launched: str(raw.launched, 10) } : {}), hook: str(raw.hook, 110),
    specs: { chipOrDriver: str(s.chipOrDriver, 60, "—"), connectivity: str(s.connectivity, 60, "—"), ioOrFeature: str(s.ioOrFeature, 60, "—"), power: str(s.power, 60, "—") },
    pros: (Array.isArray(raw.pros) ? raw.pros : []).map((p) => str(p, 120)).filter(Boolean).slice(0, 3),
    caveat: str(raw.caveat, 200, "No downside was reported; read the shop page."),
    svgVariant: VARIANTS.includes(raw.svgVariant) ? raw.svgVariant : CATS[raw.category].variant,
  };
}
const listName = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 30).trim() : "");
function validateSaved(raw) {
  const g = validateGadget(raw);
  if (!g) return null;
  const photo = typeof raw.photo === "string" && raw.photo.length < 400000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.photo) ? raw.photo : null;
  const at = Number(raw.savedAt);
  return { ...g, savedPrice: Number.isFinite(raw.savedPrice) && raw.savedPrice > 0 ? raw.savedPrice : g.priceEur, savedAt: at > 0 && at <= Date.now() + 864e5 ? at : Date.now(), note: typeof raw.note === "string" ? raw.note.slice(0, 1000) : "", list: listName(raw.list), photo };
}
function validatePrefs(p) {
  if (!p || typeof p !== "object") return null;
  const out = { ...DEFAULT_PREFS };
  if (p.maxPrice === null || (Number.isFinite(p.maxPrice) && p.maxPrice > 0)) out.maxPrice = p.maxPrice;
  for (const k of ["includeEuFees", "externalImgMode", "stretch", "autoSearch", "euOnly", "saleOnly", "newOnly"]) if (typeof p[k] === "boolean") out[k] = p[k];
  if (p.vatMode === "duty" || p.vatMode === "full") out.vatMode = p.vatMode;
  if (Array.isArray(p.selectedCategories)) out.selectedCategories = p.selectedCategories.filter((c) => CATS[c]);
  out.earKinds = strings(p.earKinds).filter((k) => EAR_KINDS.includes(k));
  return out;
}
function validateExtra(e) {
  const x = e && typeof e === "object" ? e : {}, pairs = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === "object" && !Array.isArray(o) ? o : {}).filter(ok));
  return {
    lists: [...new Set(strings(x.lists).map(listName).filter(Boolean))].slice(0, MAX_LISTS), compare: strings(x.compare).slice(0, MAX_COMPARE),
    shipping: pairs(x.shipping, ([, v]) => Number.isFinite(v) && v >= 0 && v < 1000), cats: pairs(x.cats, ([k, v]) => CATS[k] && (v === 1 || v === -1)),
    more: strings(x.more).slice(0, 200), hidden: strings(x.hidden).slice(0, 200),
  };
}
const strings = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === "string") : []);

/* ───────────── Catalog and on-device ranking ───────────── */
async function fetchCatalog() {
  const res = await fetch(CATALOG_URL, { cache: "no-cache" });
  if (!res.ok) throw new Error("catalog " + res.status);
  const c = await res.json(), shops = c.shops || {};
  const items = (Array.isArray(c.items) ? c.items : []).map((i) => validateGadget({ ...i, fetchedAt: (shops[i.merchant] || {}).checkedAt || c.generatedAt })).filter(Boolean);
  if (!items.length) throw new Error("empty catalog");
  return { items, saved: res.headers.get("x-voltflow-saved") === "1", generatedAt: c.generatedAt, fullAt: c.fullAt || c.generatedAt, ratesDate: c.ratesDate, shops };
}
const daysOld = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 864e5)) : null; };
const hoursAgo = (iso) => { const h = Math.floor((Date.now() - Date.parse(iso)) / 36e5); return h < 1 ? "just now" : `${h} h ago`; };
const ago = (iso) => { const d = daysOld(iso); return d === null ? "earlier" : d === 0 ? hoursAgo(iso) : d === 1 ? "yesterday" : `${d} days ago`; };

/* Unseen first, with the shops' latest launches at the front, then a daily shuffle nudged by what was saved and skipped. Categories take turns. */
/* Spreads each shop's items out, so a shop with a huge catalog doesn't fill the start of the feed. */
function mixShops(list) {
  const total = {}, nth = {};
  list.forEach((i) => { total[i.merchant] = (total[i.merchant] || 0) + 1; });
  return list.map((i) => [((nth[i.merchant] = (nth[i.merchant] || 0) + 1) - 0.5) / Math.sqrt(total[i.merchant]) + (hash(i.id) % 97) / 400, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
function rank(items, seenIds, tags, wishlist, salt, taste = DEFAULT_EXTRA) {
  const saw = new Set(seenIds), liked = {}, disliked = {}, more = new Set(taste.more);
  wishlist.forEach((w) => { const k = w.category + w.brand; liked[k] = Math.min(3, (liked[k] || 0) + 1); });
  tags.forEach((t) => { disliked[t] = Math.min(4, (disliked[t] || 0) + 1); });
  const score = (i) => { const k = i.category + i.brand; return rng(hash(i.id + salt))() + (i.originZone === "eu_stock" ? 0.12 : 0) + 0.12 * (liked[k] || 0) - 0.3 * (disliked[k] || 0) + (more.has(i.brand) ? 0.5 : 0) + (i.launched ? 1 : 0) - (saw.has(i.id) ? 10 : 0); };
  const groups = CAT_IDS.map((c) => items.filter((i) => i.category === c).map((i) => [score(i), i]).sort((a, b) => b[0] - a[0]).map((x) => x[1])).map(mixShops).map((g, n) => (CAT_IDS[n] === "audio" ? earTurns(g) : g))
    .flatMap((g, n) => (CAT_IDS[n] === "cool_tech" && !(taste.cats.cool_tech < 0) ? turns(g, 1).flatMap((x) => turns(x, taste.cats.cool_tech)) : turns(g, taste.cats[CAT_IDS[n]] || 0, n)));   // everyday tech gets two turns per round
  const out = [], n = Math.max(0, ...groups.map((g) => g.length));
  for (let r = 0; r < n; r++) for (const g of groups) if (g[r]) out.push(g[r]);
  return [...out.filter((i) => !saw.has(i.id)), ...out.filter((i) => saw.has(i.id))];
}
const words = (s) => s.toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length > 1);
const haystack = (i) => `${i.name} ${i.brand} ${i.mpn || ""} ${i.merchant} ${CATS[i.category].label} ${earKind(i) || ""} ${Object.values(i.specs).join(" ")} ${i.hook}`.toLowerCase();
function similarTo(item, items) {
  const chip = new Set(words(item.specs.chipOrDriver)), name = new Set(words(item.name)), con = new Set(words(item.specs.connectivity));
  const hits = (set, text, w) => words(text).reduce((n, x) => n + (set.has(x) ? w : 0), 0);
  return items.filter((i) => i.id !== item.id).map((i) => [(i.category === item.category ? 2 : 0) + (i.svgVariant === item.svgVariant ? 1 : 0) + hits(chip, i.specs.chipOrDriver, 2.5) + hits(name, i.name, 1) + hits(con, i.specs.connectivity, 0.3) - Math.min(2, Math.abs(Math.log(i.priceEur / item.priceEur))), i])
    .filter((x) => x[0] > 2.5).sort((a, b) => b[0] - a[0]).slice(0, 8).map((x) => x[1]);
}

/* What changed between two versions of the wishlist, and applying that to another tab's version. An edit never brings back something removed there. */
function changesIn(was, now) {
  const old = new Map(was.map((i) => [i.id, JSON.stringify(i)])), ids = new Set(now.map((i) => i.id));
  return { add: now.filter((i) => !old.has(i.id)), edit: now.filter((i) => old.has(i.id) && old.get(i.id) !== JSON.stringify(i)), gone: was.filter((i) => !ids.has(i.id)).map((i) => i.id) };
}
const applyChanges = (list, { add, edit, gone }) => {
  const e = new Map([...add, ...edit].map((i) => [i.id, i])), out = list.filter((i) => !gone.includes(i.id)).map((i) => e.get(i.id) || i);
  return [...add.filter((a) => !out.some((i) => i.id === a.id)), ...out];
};
const savedIn = (value) => (Array.isArray(value) ? value : []).map(validateSaved).filter(Boolean);

/* ───────────── Storage: window.storage with an in-memory fallback ───────────── */
const hasStorage = () => typeof window !== "undefined" && !!window.storage && typeof window.storage.get === "function";
async function loadKey(key) {
  if (!hasStorage()) return { ok: false, value: null };
  try {
    const r = await window.storage.get(key, false);
    if (!r || r.value == null) return { ok: true, value: null };
    try { return { ok: true, value: JSON.parse(r.value) }; } catch { return { ok: true, value: null }; }
  } catch {
    /* A missing key may throw. Only a key that exists but can't be read must be protected from overwriting. */
    try {
      const l = await window.storage.list(key, false);
      return { ok: !((l && l.keys) || []).some((k) => (k.key || k) === key), value: null };
    } catch { return { ok: false, value: null }; }
  }
}
async function saveKey(key, value) {
  try { return !!(await window.storage.set(key, JSON.stringify(value), false)); } catch { return false; }
}

async function saveFile(filename, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const t = document.createElement("textarea");
    t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  } catch { return false; }
}
function toCsv(list, fees) {
  const cell = (v) => { let s = String(v ?? ""); if (/^\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = list.map((i) => { const l = landed(i, fees); return [i.name, i.brand, i.mpn, i.category, i.priceEur.toFixed(2), l.low.toFixed(2), l.high.toFixed(2), i.originZone, i.merchant, i.url, i.fetchedAt, new Date(i.savedAt).toISOString(), i.list, i.note].map(cell).join(","); });
  return ["name,brand,mpn,category,price_eur,landed_low_eur,landed_high_eur,origin,merchant,url,price_checked,saved_at,list,note", ...rows].join("\r\n");
}
/* Shrinks a local photo to a small JPEG so a full wishlist stays well below the storage limit. */
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = reject;
    fr.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const k = Math.min(1, 560 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const x = c.getContext("2d");
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.74));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

/* ───────────── Icons ───────────── */
function Icon({ as: C, size = 20, ...p }) {
  if (C) return <C size={size} aria-hidden="true" {...p} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="M12 8v8M8 12h8" /></svg>;
}

/* ───────────── Parametric blueprints (viewBox 400 x 260) ───────────── */
const GOLD = "#d8b25a", STEEL = "#aab4bf", INK = "#e8eef3", GRN = "#34d399", AMB = "#f59e0b";
const MASKS = [["#0f4a39", "#0a3228"], ["#17365c", "#0f2440"], ["#23272e", "#15181d"], ["#4a1d26", "#30131a"], ["#0d4650", "#092f37"]];
const range = (n) => Array.from({ length: n }, (_, i) => i);

function chipLabel(item) {
  const s = `${item.specs.chipOrDriver} ${item.name}`;
  const m = s.match(/ESP32-?[A-Z]?\d?|RP2\d{3}[AB]?|SX12\d\d|M?F?RC522|PN532|nRF\d+|RTL\d+\w*|HX\d+|BL\d{3}|STM32\w*|SAMD\d+|ATmega\w+|MLX\d+|CS\d{5}|ES\d{4}\w?/i);
  return clip(m ? m[0].toUpperCase() : item.specs.chipOrDriver.split(/[,(+]/)[0].trim(), 13);
}
const T = ({ x, y, s = 9, f = INK, a = "middle", o = 1, w = 600, children, ...r }) => (
  <text x={x} y={y} fontSize={s} fill={f} textAnchor={a} opacity={o} fontWeight={w} fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" {...r}>{children}</text>
);
const Pcb = ({ x, y, w, h, r = 7, c }) => (
  <g>
    <rect x={x + 5} y={y + 8} width={w} height={h} rx={r} fill="#000" opacity=".45" />
    <rect x={x} y={y} width={w} height={h} rx={r} fill={c[0]} />
    <path d={`M${x + w * 0.55} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 -${r} ${r}H${x + w * 0.25}Z`} fill={c[1]} opacity=".55" />
    <rect x={x + 0.75} y={y + 0.75} width={w - 1.5} height={h - 1.5} rx={r} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
  </g>
);
const Chip = ({ x, y, w, h, label, pins = 7 }) => (
  <g>
    {range(pins).map((i) => { const px = x + ((i + 0.5) * w) / pins, py = y + ((i + 0.5) * h) / pins; return <path key={i} d={`M${px} ${y - 4}V${y + h + 4}M${x - 4} ${py}H${x + w + 4}`} stroke={STEEL} strokeWidth="2" />; })}
    <rect x={x} y={y} width={w} height={h} rx="2.5" fill="#14171b" stroke="#3a424b" />
    <path d={`M${x + 2} ${y + 2}H${x + w - 2}`} stroke="#fff" strokeOpacity=".2" />
    <circle cx={x + 6} cy={y + 6} r="1.8" fill="#5c6670" />
    <T x={x + w / 2} y={y + h / 2 + 3} s={Math.min(10, (w - 6) / (label.length * 0.62))}>{label}</T>
  </g>
);
const RfCan = ({ x, y, w, h, label }) => (
  <g>
    <rect x={x} y={y - 18} width={w} height={h + 18} rx="2" fill="#16191d" />
    <path d={`M${x + 6} ${y - 4}V${y - 13}` + range(Math.floor((w - 16) / 12)).map(() => "h6v8h6v-8").join("")} fill="none" stroke={GOLD} strokeWidth="2" />
    <rect x={x + 2} y={y} width={w - 4} height={h - 2} rx="2" fill="#9aa5b0" />
    <path d={`M${x + 2} ${y + h - 2}L${x + w - 2} ${y}V${y + h - 2}Z`} fill="#7c8792" />
    <rect x={x + 4} y={y + 2} width={w - 8} height={h - 6} rx="1.5" fill="none" stroke="#dfe6ec" strokeOpacity=".7" />
    <T x={x + w / 2} y={y + h / 2} s={Math.min(12, (w - 14) / (label.length * 0.62))} f="#14181c" w={700}>{label}</T>
    <T x={x + w / 2} y={y + h / 2 + 12} s={7} f="#2a3138">2.4 GHz</T>
  </g>
);
const Usb = ({ x, y, v }) => (
  <g transform={`translate(${x} ${y})${v ? " rotate(90)" : ""}`}>
    <rect x="-13" y="-19" width="28" height="38" rx="5" fill="#8f9aa5" /><rect x="-13" y="0" width="28" height="19" rx="5" fill="#75808b" />
    <rect x="-13" y="-13" width="7" height="26" rx="3.5" fill="#0c0f12" /><path d="M-10 -7V7" stroke={GOLD} strokeWidth="1.6" />
    <path d="M-2 -15H12" stroke="#fff" strokeOpacity=".5" />
  </g>
);
const Parts = ({ r, spots }) => spots.map(([x, y], i) => {
  const cap2 = r() > 0.5;
  return <g key={i}><rect x={x} y={y} width="9" height="5" fill={cap2 ? "#b28b5e" : "#1b1f24"} /><path d={`M${x} ${y}v5M${x + 9} ${y}v5`} stroke="#d5dce2" strokeWidth="2.4" /></g>;
});
const Led = ({ x, y, c = GRN }) => <g><circle cx={x} cy={y} r="9" fill={c} opacity=".22" /><rect x={x - 3} y={y - 2} width="6" height="4" rx="1" fill={c} /></g>;
const Button = ({ x, y }) => <g><rect x={x} y={y} width="16" height="13" rx="1.5" fill="#c3ccd4" /><circle cx={x + 8} cy={y + 6.5} r="3.8" fill="#23282e" /></g>;
const Dim = ({ x1, y1, x2, y2, label }) => {
  const v = x1 === x2;
  return <g opacity=".75"><path d={`M${x1} ${y1}L${x2} ${y2}` + (v ? `M${x1 - 4} ${y1}h8M${x1 - 4} ${y2}h8` : `M${x1} ${y1 - 4}v8M${x2} ${y1 - 4}v8`)} stroke={GRN} strokeWidth="1" fill="none" />
    {v ? <T x={x1 - 8} y={(y1 + y2) / 2} s={9} f={GRN} transform={`rotate(-90 ${x1 - 8} ${(y1 + y2) / 2})`}>{label}</T> : <T x={(x1 + x2) / 2} y={y1 + 14} s={9} f={GRN}>{label}</T>}</g>;
};
const Arcs = ({ x, y, n = 3, a = 0 }) => <g transform={`translate(${x} ${y}) rotate(${a})`}>{range(n).map((i) => <path key={i} d={`M${12 + i * 11} ${-9 - i * 7}a${14 + i * 10} ${14 + i * 10} 0 0 1 0 ${18 + i * 14}`} fill="none" stroke={AMB} strokeWidth="2.2" opacity={0.95 - i * 0.25} />)}</g>;
const Wave = ({ x, y, w, h, fn, c = GRN, label }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="4" fill="#080b0e" stroke="#2a333c" />
    <path d={range(5).map((i) => `M${x + ((i + 1) * w) / 6} ${y}v${h}`).join("") + `M${x} ${y + h / 2 + 6}h${w}`} stroke="#1c242b" />
    <path d={"M" + range(161).map((i) => `${(x + 4 + (i / 160) * (w - 8)).toFixed(1)} ${(y + h / 2 + 6 - fn(i / 160) * (h / 2 - 10)).toFixed(1)}`).join("L")} fill="none" stroke={c} strokeWidth="1.7" strokeLinejoin="round" />
    <T x={x + 6} y={y + 11} s={8} a="start" f={c}>{label}</T>
  </g>
);

function BoardCompact({ item, r, c, chip }) {
  const pads = 6 + Math.floor(r() * 3), h = 176, y = 46;
  return <g>
    <Pcb x={128} y={y} w={144} h={h} c={c} r={10} />
    {range(pads).map((i) => { const py = y + 22 + (i * (h - 40)) / (pads - 1); return <g key={i}><circle cx="132" cy={py} r="6.5" fill={GOLD} /><circle cx="132" cy={py} r="2.6" fill="#0b0e12" /><circle cx="268" cy={py} r="6.5" fill={GOLD} /><circle cx="268" cy={py} r="2.6" fill="#0b0e12" /></g>; })}
    <Usb x={200} y={48} v />
    <RfCan x={156} y={104} w={88} h={64} label={chip} />
    <Button x={150} y={196} /><Button x={234} y={196} />
    <Led x={200} y={186} c={r() > 0.5 ? GRN : AMB} />
    <Parts r={r} spots={[[180, 196], [196, 200], [212, 196], [156, 70], [234, 70]]} />
    <Dim x1={104} y1={y} x2={104} y2={y + h} label="castellated pads" />
    <Callout x={272} y={136} tx={296} lines={[item.brand, item.mpn || "dev board"]} />
  </g>;
}
const Callout = ({ x, y, tx, lines }) => <g><path d={`M${x - 26} ${y}L${tx - 4} ${y}`} stroke={GRN} strokeWidth="1" /><circle cx={x - 26} cy={y} r="2.5" fill={GRN} />{lines.map((l, i) => <T key={i} x={tx} y={y + 3 + i * 13} a="start" s={9.5} f={i ? "#93a0ac" : INK}>{clip(l, 17)}</T>)}</g>;

function BoardUsb({ item, r, c, chip }) {
  const pins = 14 + Math.floor(r() * 4), wifi = /wi-?fi|ble|bluetooth/i.test(item.specs.connectivity);
  return <g>
    <Pcb x={44} y={76} w={312} h={112} c={c} />
    {range(pins).map((i) => { const px = 78 + (i * 262) / (pins - 1); return <g key={i}><rect x={px - 5} y="80" width="10" height="13" rx="1.5" fill="#101317" /><rect x={px - 2} y="66" width="4" height="22" fill={GOLD} /><rect x={px - 5} y="171" width="10" height="13" rx="1.5" fill="#101317" /><rect x={px - 2} y="176" width="4" height="22" fill={GOLD} /></g>; })}
    <Usb x={48} y={132} />
    <Chip x={150} y={108} w={52} h={48} label={chip} />
    {wifi ? <g transform="rotate(90 300 132)"><RfCan x={270} y={118} w={60} h={50} label="RADIO" /></g> : <Chip x={262} y={114} w={40} h={34} label="FLASH" pins={5} />}
    <Button x={86} y={112} /><Button x={86} y={138} />
    <rect x="216" y="120" width="22" height="10" rx="5" fill="#c3ccd4" /><Led x={124} y={106} /><Led x={124} y={158} c={AMB} />
    <Parts r={r} spots={[[114, 128], [114, 138], [214, 142], [230, 142], [214, 106]]} />
    <T x={232} y={164} s={7.5} o={0.85}>{clip(item.brand.toUpperCase(), 14)}</T>
    <Dim x1={44} y1={214} x2={356} y2={214} label={`${pins} x 2 header, 2.54 mm pitch`} />
  </g>;
}

function LoraNode({ item, r, c, chip }) {
  const nfc = /rfid|nfc/i.test(item.name + item.specs.chipOrDriver), k = 3 + r() * 3;
  if (nfc) return <g>
    <Pcb x={56} y={34} w={226} h={136} c={c} />
    {range(5).map((i) => <rect key={i} x={68 + i * 6} y={46 + i * 6} width={118 - i * 12} height={112 - i * 12} rx={8} fill="none" stroke={GOLD} strokeWidth="2.2" />)}
    <Chip x={214} y={82} w={40} h={38} label={chip} pins={6} />
    <Parts r={r} spots={[[200, 58], [216, 58], [232, 58], [200, 142], [216, 142]]} />
    {range(8).map((i) => <circle key={i} cx={272} cy={48 + i * 15} r="4" fill={GOLD} />)}
    <g transform="rotate(12 330 90)"><rect x="304" y="44" width="58" height="86" rx="7" fill="#e6ebef" /><path d="M304 100L362 60V123a7 7 0 0 1-7 7H311a7 7 0 0 1-7-7Z" fill="#c4ccd3" /><T x={333} y={92} f="#20262c" s={10}>TAG</T></g>
    <Wave x={56} y={192} w={300} h={50} c={AMB} label="13.56 MHz load modulation" fn={(t) => Math.sin(t * 150) * (Math.sin(t * k * 9) > 0 ? 0.75 : 0.32)} />
  </g>;
  return <g>
    <rect x="318" y="24" width="13" height="112" rx="6" fill="#20262c" /><rect x="318" y="24" width="5" height="112" rx="2.5" fill="#46515b" />
    <rect x="316" y="132" width="17" height="18" rx="2" fill={GOLD} /><path d="M316 137h17M316 142h17" stroke="#8a6d2c" />
    <Pcb x={62} y={72} w={248} h={100} c={c} /><rect x="304" y="144" width="22" height="12" fill={GOLD} />
    <Usb x={66} y={122} />
    <Chip x={112} y={98} w={48} h={46} label={chip} />
    <rect x="194" y="92" width="70" height="60" rx="3" fill="#9aa5b0" /><path d="M194 152L264 92V152Z" fill="#7c8792" /><T x={229} y={119} s={11} f="#14181c">{/SX\d+/.test(item.specs.chipOrDriver) ? item.specs.chipOrDriver.match(/SX\d+/)[0] : "RF"}</T><T x={229} y={132} s={7.5} f="#2a3138">868 MHz</T>
    <path d="M264 128H282V150H304" fill="none" stroke={GOLD} strokeWidth="3" />
    <Led x={92} y={88} /><Parts r={r} spots={[[172, 100], [172, 114], [172, 128], [276, 100], [290, 100]]} />
    <Arcs x={326} y={46} /><Arcs x={322} y={46} a={180} />
    <Wave x={62} y={194} w={276} h={50} label="LoRa chirp" c={GRN} fn={(t) => { const u = (t * k) % 1; return Math.sin(u * u * 60) * 0.8; }} />
  </g>;
}

function IemAudio({ item, r, c }) {
  const dac = /dac|dongle|amp|receiver/i.test(item.name), k = r();
  if (dac) return <g>
    <path d="M88 92C40 92 40 150 92 146" fill="none" stroke="#0b0e12" strokeWidth="17" /><path d="M88 92C40 92 40 150 92 146" fill="none" stroke="#59636d" strokeWidth="11" strokeDasharray="4 2" />
    <rect x="86" y="80" width="42" height="25" rx="7" fill="#a4afb9" /><rect x="126" y="85" width="22" height="15" rx="6" fill="#d9e0e6" /><rect x="132" y="90" width="12" height="5" rx="2.5" fill="#20262c" />
    <rect x="95" y="124" width="212" height="54" rx="14" fill="#000" opacity=".5" /><rect x="90" y="118" width="212" height="54" rx="14" fill="#3b444d" /><path d="M90 148H302V158a14 14 0 0 1-14 14H104a14 14 0 0 1-14-14Z" fill="#272e35" /><path d="M104 119.5H288" stroke="#fff" strokeOpacity=".45" />
    <T x={184} y={150} s={14}>{clip((item.mpn || item.brand).toUpperCase(), 14)}</T><Led x={270} y={145} />
    <rect x="300" y="132" width="15" height="26" rx="3" fill={GOLD} /><circle cx="312" cy="145" r="5.5" fill="#0b0e12" />
    <path d="M330 145h30" stroke={GRN} strokeDasharray="3 3" /><T x={346} y={136} s={9} f={GRN}>3.5 mm</T>
    <Wave x={90} y={194} w={224} h={50} label="D/A output" fn={(t) => Math.round(Math.sin(t * (12 + k * 8)) * 6) / 7.5} />
    <T x={150} y={64} a="start" s={10} f="#93a0ac">USB-C in</T><path d="M146 61L112 78" stroke={GRN} />
  </g>;
  const shell = (x, flip) => <g transform={`translate(${x} 92) scale(${flip ? -1 : 1} 1)`}>
    <path d="M-40 -16C-40 -48 -6 -58 22 -46C50 -34 52 8 32 32C14 54 -18 46 -30 24C-37 11 -40 -2 -40 -16Z" fill="#000" opacity=".45" transform="translate(4 7)" />
    <path d="M-34 -6L-64 -20a7 7 0 0 0-9 5l-5 15a7 7 0 0 0 5 8l36 9Z" fill="#aab4bf" /><path d="M-66 -21L-78 14" stroke="#15181c" strokeWidth="6" strokeDasharray="2 2" />
    <path d="M-40 -16C-40 -48 -6 -58 22 -46C50 -34 52 8 32 32C14 54 -18 46 -30 24C-37 11 -40 -2 -40 -16Z" fill={c[0]} stroke="#fff" strokeOpacity=".25" />
    <path d="M44 -20C52 4 44 20 32 32C14 54 -18 46 -30 24C0 34 34 16 44 -20Z" fill={c[1]} />
    {[27, 20, 13].map((q, i) => <circle key={q} cx="4" cy="-6" r={q} fill={i === 2 ? "#2b3239" : "none"} stroke={i ? STEEL : GOLD} strokeWidth={i ? 1.4 : 2.4} />)}<circle cx="4" cy="-6" r="4" fill={GOLD} />
    <rect x="12" y="-60" width="16" height="13" rx="2" fill="#15181c" /><path d="M16 -60v-4M24 -60v-4" stroke={GOLD} strokeWidth="2.4" />
  </g>;
  const cable = "M106 28C40 10 34 130 118 168S196 190 200 206M294 28C360 10 366 130 282 168S204 190 200 206";
  return <g>
    <path d={cable} fill="none" stroke="#5e6974" strokeWidth="6" /><path d={cable} fill="none" stroke="#c8d0d7" strokeWidth="4" strokeDasharray="4 3" />
    {shell(126, false)}{shell(274, true)}
    <rect x="192" y="198" width="16" height="22" rx="3" fill="#23292f" /><rect x="195" y="220" width="10" height="24" rx="2" fill={GOLD} /><path d="M195 227h10M195 234h10" stroke="#0b0e12" strokeWidth="2" /><path d="M197 244h6l-3 8Z" fill={GOLD} />
    <Wave x={222} y={200} w={150} h={48} label="20 Hz – 20 kHz" fn={(t) => 0.35 * Math.exp(-t * (4 + k * 5)) - 0.15 + 0.6 * Math.exp(-((t - 0.68) ** 2) * 60) - 0.5 * Math.max(0, t - 0.8)} />
    <T x={104} y={232} s={10} f="#93a0ac">{clip(item.specs.chipOrDriver, 24)}</T>
  </g>;
}

function Epaper({ item, r, c, chip }) {
  if (/macro|keybow|keypad|key ?pad|keyboard/i.test(item.name)) return <g>
    <Pcb x={106} y={28} w={188} h={204} c={["#2a3037", "#1b2026"]} r={12} />
    {range(16).map((i) => { const x = 119 + (i % 4) * 42, y = 41 + Math.floor(i / 4) * 46, on = r() > 0.55, k = on ? (r() > 0.5 ? GRN : AMB) : "#5c6872"; return <g key={i}><rect x={x - 2} y={y - 1} width="39" height="42" rx="7" fill={k} opacity={on ? 0.45 : 0.15} /><rect x={x} y={y + 2} width="35" height="37" rx="5" fill="#0f1215" /><rect x={x + 3} y={y + 2} width="29" height="29" rx="4" fill={on ? k : "#d5dce2"} /><path d={`M${x + 5} ${y + 4}h25`} stroke="#fff" strokeOpacity=".7" /></g>; })}
    <Usb x={200} y={26} v /><Callout x={294} y={130} tx={316} lines={[chip, "USB HID"]} />
  </g>;
  const glyph = range(64).map((i) => { const x = i % 8, y = Math.floor(i / 8); return { x: x < 4 ? x : 7 - x, y }; });
  const bits = range(32).map(() => r() > 0.45), bars = range(9).map(() => 6 + r() * 34);
  return <g>
    <Pcb x={46} y={32} w={308} h={196} c={c} r={10} />
    {[[58, 44], [342, 44], [58, 216], [342, 216]].map(([x, y]) => <g key={x + "" + y}><circle cx={x} cy={y} r="6" fill={GOLD} /><circle cx={x} cy={y} r="3" fill="#0b0e12" /></g>)}
    <rect x="76" y="44" width="248" height="158" rx="4" fill="#f1efe6" /><rect x="86" y="53" width="228" height="140" fill="#dcdacd" />
    {glyph.map((g, i) => bits[g.y * 4 + g.x] && <rect key={i} x={98 + (i % 8) * 8} y={66 + Math.floor(i / 8) * 8} width="8" height="8" fill="#1b1d1c" />)}
    <T x={176} y={80} a="start" s={13} f="#1b1d1c" w={800}>{clip(item.brand, 16)}</T><T x={176} y={97} a="start" s={9.5} f="#1b1d1c">{clip(item.specs.ioOrFeature, 23)}</T>
    <rect x="176" y="106" width="126" height="18" fill="#a92a25" /><T x={239} y={119} s={10} f="#fff">{chip}</T>
    <path d="M98 184H302" stroke="#1b1d1c" strokeWidth="2" />{bars.map((b, i) => <rect key={i} x={100 + i * 23} y={183 - b} width="15" height={b} fill={i % 4 === 2 ? "#a92a25" : "#1b1d1c"} />)}
    <path d="M160 202h80l6 10h-92Z" fill="#b57a2c" />{range(3).map((i) => <Button key={i} x={92 + i * 24} y={209} />)}<Usb x={350} y={130} /><T x={290} y={219} s={8.5}>{clip(item.name.split(" ").slice(0, 2).join(" "), 16)}</T>
  </g>;
}

function Dial({ item, r, chip }) {
  const v = 0.25 + r() * 0.6, a = (Math.PI / 180) * (135 + 270 * v), p = (q, s) => [200 + Math.cos(q) * s, 130 + Math.sin(q) * s], [ex, ey] = p(a, 64), [sx, sy] = p((Math.PI / 180) * 135, 64), [mx, my] = p((Math.PI / 180) * 405, 64);
  return <g>
    <circle cx="206" cy="140" r="110" fill="#000" opacity=".45" /><circle cx="200" cy="130" r="110" fill="#4b555f" />
    {range(72).map((i) => { const [x1, y1] = p((i * Math.PI) / 36, 99), [x2, y2] = p((i * Math.PI) / 36, 109); return <path key={i} d={`M${x1} ${y1}L${x2} ${y2}`} stroke={Math.sin((i * Math.PI) / 36) < 0 ? "#c9d2da" : "#1e242a"} strokeWidth="4" />; })}
    <circle cx="200" cy="130" r="97" fill="#2a3138" /><path d="M103 130a97 97 0 0 1 194 0" fill="#39424b" /><circle cx="200" cy="130" r="83" fill="#07090b" stroke="#0f1317" strokeWidth="4" />
    <path d={`M${sx} ${sy}A64 64 0 1 1 ${mx} ${my}`} fill="none" stroke="#1d252c" strokeWidth="11" strokeLinecap="round" />
    <path d={`M${sx} ${sy}A64 64 0 ${v * 270 > 180 ? 1 : 0} 1 ${ex} ${ey}`} fill="none" stroke={AMB} strokeWidth="11" strokeLinecap="round" /><circle cx={ex} cy={ey} r="8" fill="#fff" />
    <T x={200} y={138} s={36} w={700}>{Math.round(v * 100)}</T><T x={200} y={156} s={10} f="#93a0ac">{chip}</T><T x={200} y={190} s={9} f={GRN}>READY</T>
    <path d="M94 60A128 128 0 0 1 142 16M136 22l6 -6 2 9" fill="none" stroke={GRN} strokeWidth="2" /><path d="M306 60A128 128 0 0 0 258 16M264 22l-6 -6 -2 9" fill="none" stroke={GRN} strokeWidth="2" />
    <T x={58} y={150} s={9.5} f="#93a0ac">encoder</T><T x={344} y={150} s={9.5} f="#93a0ac">{clip(item.brand, 14)}</T>
  </g>;
}

function Tool({ item, r, c, chip }) {
  if (/solder|iron|pinecil/i.test(item.name)) { const t = 280 + Math.round(r() * 12) * 10; return <g transform="rotate(-14 200 130)">
    <circle cx="368" cy="130" r="30" fill={AMB} opacity=".16" /><circle cx="368" cy="130" r="16" fill={AMB} opacity=".3" />
    <path d="M256 123H330L372 129V131L330 137H256Z" fill="#c3ccd4" /><path d="M256 130H372V131L330 137H256Z" fill="#828e99" /><path d="M346 125.5L372 129V131L346 134.5Z" fill={AMB} />
    <rect x="236" y="115" width="26" height="30" rx="3" fill="#7c8792" /><path d="M242 115v30M249 115v30M256 115v30" stroke="#4b555f" strokeWidth="2" />
    <rect x="34" y="117" width="206" height="42" rx="12" fill="#000" opacity=".45" /><rect x="28" y="108" width="212" height="44" rx="12" fill="#2f5a9b" /><path d="M28 132H240V140a12 12 0 0 1-12 12H40a12 12 0 0 1-12-12Z" fill="#21427a" /><path d="M42 110H228" stroke="#fff" strokeOpacity=".4" />
    <rect x="104" y="114" width="72" height="27" rx="3" fill="#050708" stroke="#10151a" /><T x={140} y={133} s={15} f={GRN}>{t}°C</T>
    <circle cx="196" cy="128" r="7.5" fill="#dbe3ea" /><circle cx="86" cy="128" r="7.5" fill="#dbe3ea" /><T x={196} y={131} s={9} f="#20262c">+</T><T x={86} y={131} s={9} f="#20262c">-</T>
    {range(5).map((i) => <path key={i} d={`M${216 + i * 5} 114v32`} stroke="#17315c" strokeWidth="2" />)}<rect x="20" y="119" width="14" height="22" rx="4" fill="#9aa5b0" /><rect x="20" y="124" width="5" height="12" rx="2.5" fill="#0b0e12" />
    {range(3).map((i) => <path key={i} d={`M${352 + i * 12} 108q-6 -8 0 -16t0 -16`} fill="none" stroke={AMB} strokeWidth="2" opacity={0.9 - i * 0.2} />)}<T x={134} y={178} s={10} f="#93a0ac">{clip(item.specs.power, 28)}</T>
  </g>; }
  const thermal = /therm|MLX|infrared|\bIR\b/i.test(item.name + item.specs.chipOrDriver);
  const heat = thermal ? ["#1c1440", "#4a1a63", "#8f2a5c", "#d0483a", "#f08a24", "#fbd75b"] : ["#0d1a20", "#14303a", "#1d4a55", "#2f6d78", "#5d9ba3", "#a9d3d6"], hx = 3 + r() * 7, hy = 2 + r() * 5;
  return <g>
    <Pcb x={30} y={48} w={156} h={164} c={c} /><circle cx="42" cy="60" r="5" fill={GOLD} /><circle cx="174" cy="60" r="5" fill={GOLD} />
    <rect x="66" y="70" width="84" height="84" rx="6" fill="#171b1f" stroke="#48525c" /><circle cx="108" cy="112" r="34" fill="#2b3239" /><circle cx="108" cy="112" r="26" fill="#0a0d10" stroke={STEEL} strokeWidth="2.5" /><circle cx="108" cy="112" r="16" fill="#153b46" /><path d="M97 104a14 14 0 0 1 14 -7" stroke="#d9f5ff" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <Chip x={74} y={170} w={56} h={24} label={chip} pins={6} />{range(6).map((i) => <circle key={i} cx={48} cy={92 + i * 18} r="5" fill={GOLD} />)}<Led x={160} y={182} /><Parts r={r} spots={[[146, 166], [146, 194], [158, 80]]} />
    <path d="M142 90L214 48M142 134L214 212" stroke={AMB} strokeDasharray="4 4" />
    <rect x="212" y="46" width="162" height="124" rx="3" fill="#07090b" stroke="#2a333c" />
    {range(108).map((i) => { const x = i % 12, y = Math.floor(i / 12), d = Math.exp(-((x - hx) ** 2 + (y - hy) ** 2) / 14) + r() * 0.16; return <rect key={i} x={216 + x * 12.8} y={50 + y * 12.8} width="12.9" height="12.9" fill={heat[Math.min(5, Math.floor(d * 5.4))]} />; })}
    {!thermal && <rect x={Math.max(216, 222 + hx * 12.8 - 34)} y={Math.max(50, 56 + hy * 12.8 - 30)} width="68" height="60" fill="none" stroke={AMB} strokeWidth="2" />}
    <path d={`M${222 + hx * 12.8} ${40 + hy * 12.8 + 6}v26M${209 + hx * 12.8} ${56 + hy * 12.8 + 3}h26`} stroke="#fff" strokeWidth="1.5" />
    <T x={293} y={188} s={9.5} f="#93a0ac">{clip(item.specs.ioOrFeature, 27)}</T><T x={293} y={204} s={9.5} f={AMB}>sensor view, simulated</T>
  </g>;
}

/* Everyday tech */
const TINT = ["#2f6f8f", "#8a4b6d", "#54606b", "#3f7a5a", "#9a6a34"];
function Speaker({ item, r }) {
  const c = TINT[Math.floor(r() * TINT.length)];
  return <g>
    <ellipse cx="200" cy="232" rx="128" ry="9" fill="#000" opacity=".45" />
    <path d="M150 34q50 -34 100 0" fill="none" stroke="#8d98a3" strokeWidth="9" strokeLinecap="round" />
    <rect x="76" y="32" width="248" height="196" rx="46" fill={c} /><rect x="86" y="42" width="228" height="176" rx="38" fill="#14191e" />
    {range(9).flatMap((y) => range(12).map((x) => <circle key={x + "-" + y} cx={106 + x * 17.1} cy={58 + y * 18} r="2.4" fill="#2c353d" />))}
    <circle cx="150" cy="130" r="50" fill="#20272d" stroke="#46525c" strokeWidth="5" /><circle cx="150" cy="130" r="20" fill="#3b4650" /><circle cx="150" cy="130" r="35" fill="none" stroke="#2f3942" strokeWidth="3" />
    <circle cx="256" cy="106" r="28" fill="#20272d" stroke="#46525c" strokeWidth="4" /><circle cx="256" cy="106" r="10" fill="#3b4650" />
    <rect x="222" y="160" width="68" height="24" rx="12" fill="#0b0e12" />{range(4).map((i) => <circle key={i} cx={236 + i * 13} cy="172" r="3.5" fill={i < 3 ? GRN : "#33404a"} />)}
    <path d="M56 104q-18 26 0 52M40 90q-28 40 0 80M344 104q18 26 0 52M360 90q28 40 0 80" fill="none" stroke={GRN} strokeWidth="3" strokeLinecap="round" opacity=".7" />
  </g>;
}
function Lamp({ item, r }) {
  const hues = [["#f59e0b", "#fde68a"], ["#34d399", "#a7f3d0"], ["#f472b6", "#fbcfe8"], ["#60a5fa", "#bfdbfe"]], [a, b] = hues[Math.floor(r() * hues.length)];
  return <g>
    {[112, 86, 62].map((q, i) => <circle key={q} cx="200" cy="106" r={q} fill={a} opacity={0.07 + i * 0.05} />)}
    <path d="M200 40a60 60 0 0 0 -36 108q12 10 12 26h48q0 -16 12 -26a60 60 0 0 0 -36 -108Z" fill={b} /><path d="M200 40a60 60 0 0 0 -36 108q12 10 12 26h24Z" fill={a} opacity=".45" />
    <path d="M184 172v-44l16 14 16 -14v44" fill="none" stroke="#7c4a10" strokeWidth="3.5" strokeLinejoin="round" />
    <rect x="174" y="174" width="52" height="42" rx="5" fill="#9aa5b0" />{range(3).map((i) => <path key={i} d={`M172 ${184 + i * 11}l56 -5`} stroke="#5c6872" strokeWidth="4" />)}<path d="M186 216h28l-7 12h-14Z" fill="#33404a" />
  </g>;
}
function Gadget({ item, r }) {
  const c = TINT[Math.floor(r() * TINT.length)], n = 55 + Math.floor(r() * 40);
  return <g>
    <ellipse cx="200" cy="236" rx="96" ry="8" fill="#000" opacity=".45" />
    <rect x="128" y="22" width="144" height="212" rx="26" fill="#c9d2da" /><rect x="128" y="22" width="72" height="212" rx="26" fill="#dfe5ea" /><rect x="138" y="32" width="124" height="192" rx="18" fill="#14191e" />
    <rect x="150" y="46" width="100" height="92" rx="12" fill={c} opacity=".35" /><circle cx="200" cy="92" r="33" fill="none" stroke="#2c353d" strokeWidth="8" />
    <circle cx="200" cy="92" r="33" fill="none" stroke={GRN} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(n / 100) * 207} 207`} transform="rotate(-90 200 92)" />
    <path d="M204 74l-15 21h11l-4 15 15 -21h-11Z" fill="#fff" />
    <circle cx="200" cy="172" r="17" fill="#232b32" stroke="#46525c" strokeWidth="3" /><circle cx="200" cy="172" r="5" fill={GRN} /><rect x="176" y="204" width="48" height="6" rx="3" fill="#33404a" />
  </g>;
}

const DRAW = { board_compact: BoardCompact, board_usb: BoardUsb, lora_node: LoraNode, iem_audio: IemAudio, display_epaper: Epaper, dial_hmi: Dial, tool_module: Tool, speaker: Speaker, lamp: Lamp, gadget: Gadget };
const Blueprint = React.memo(function Blueprint({ item }) {
  const seedN = hash(item.id), r = rng(seedN), Draw = DRAW[item.svgVariant];
  return <svg className="vf-svg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Illustrative schematic of ${item.name}, not a product photo`}>
    {Draw({ item, r, c: MASKS[seedN % MASKS.length], chip: chipLabel(item) })}
  </svg>;
});

/* Shop photos come from the shops' image server. Switched off, offline or broken: the drawing takes over. */
function Visual({ item, photo, exportMode, onTone }) {
  const [step, setStep] = useState(0), [ready, setReady] = useState(false); // 0 cacheable request, 1 plain request, 2 give up
  if (photo) return <img className="vf-photo" src={photo} alt={`Your photo of ${item.name}`} />;
  if (!exportMode || !item.imageUrl || step === 2) return <Blueprint item={item} />;
  return <>{!ready && <Blueprint item={item} />}
    <img key={step} className={"vf-photo shop" + (ready ? "" : " wait")} src={item.imageUrl} alt={item.name} decoding="async" draggable="false" crossOrigin={step === 0 ? "anonymous" : undefined} referrerPolicy="no-referrer"
      onLoad={(e) => { if (onTone) onTone(step === 0 ? toneOf(e.currentTarget) : PLAIN); setReady(true); }} onError={() => setStep((n) => n + 1)} /></>;
}

/* Colours taken from the photo: its edges fill the space around it, its strongest hue tints the card. */
const PLAIN = { top: "#fff", bottom: "#fff", hue: null };
const tones = new Map();
function toneOf(img) {
  if (tones.has(img.src)) return tones.get(img.src);
  let tone = { ...PLAIN };
  try {
    const n = 24, cv = document.createElement("canvas"); cv.width = cv.height = n;
    const g = cv.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, n, n); g.drawImage(img, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, px = (x, y) => [0, 1, 2].map((c) => d[(y * n + x) * 4 + c]);
    const mean = (list) => `rgb(${[0, 1, 2].map((c) => Math.round(list.reduce((t, v) => t + v[c], 0) / list.length)).join(",")})`;
    const bins = new Array(18).fill(0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [R, G, B] = px(x, y), hi = Math.max(R, G, B), lo = Math.min(R, G, B), c = hi - lo; if (c < 40) continue;
      const q = hi === R ? ((G - B) / c + 6) % 6 : hi === G ? (B - R) / c + 2 : (R - G) / c + 4; bins[Math.floor(q * 3) % 18] += c / 255;
    }
    const best = bins.indexOf(Math.max(...bins));
    tone = { top: mean(range(n).map((x) => px(x, 0))), bottom: mean(range(n).map((x) => px(x, n - 1))), hue: bins[best] > 3 ? best * 20 + 10 : null };
  } catch { /* unreadable photo: plain white */ }
  tone.wide = img.naturalWidth / img.naturalHeight > 1.12;
  tones.set(img.src, tone);
  return tone;
}

/* ───────────── Small UI pieces ───────────── */
const Btn = ({ icon, children, className = "", ...p }) => <button type="button" className={"vf-btn " + className} {...p}>{icon && <Icon as={icon} size={17} />}{children}</button>;
const Toggle = ({ on, onChange, label, hint }) => (
  <button type="button" role="switch" aria-checked={on} className="vf-toggle" onClick={() => onChange(!on)}>
    <span><b>{label}</b>{hint && <small>{hint}</small>}</span><i className={on ? "on" : ""} />
  </button>
);
const OutLink = ({ href, children, className = "" }) => <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const back = document.activeElement;
    if (ref.current) ref.current.focus();
    return () => { if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
  }, []);
  return <div className="vf-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="vf-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <header><h2>{title}</h2><button type="button" className="vf-icon" aria-label="Close" onClick={onClose}><Icon as={X} /></button></header>
      <div className="vf-body">{children}</div>
    </div>
  </div>;
}

function Badges({ item, above }) {
  const o = ORIGINS[item.originZone], cat = CATS[item.category];
  return <div className="vf-badges">
    <span className="vf-badge cat"><Icon as={cat.icon} size={14} />{cat.label}</span>
    {earKind(item) && <span className="vf-badge kind">{earKind(item)}</span>}
    <span className={"vf-badge " + o.cls} title={o.note}>{o.label}</span>
    {above > 0 && <span className="vf-badge above">Above {cap(above)}</span>}
    {daysOld(item.launched) !== null && daysOld(item.launched) <= NEW_DAYS && <span className="vf-badge fresh" title={`Launched ${ago(item.launched + "T00:00:00Z")}`}>New in shop</span>}
    {item.rated > 0 && <span className="vf-badge warn" title="Trustpilot average of the shop's own store">Shop rated {item.rated}/5</span>}
    {daysOld(item.fetchedAt) > STALE_DAYS && <span className="vf-badge live">Checked {ago(item.fetchedAt)}</span>}
    {(item.old || item.round) && <span className="vf-badge dim">Seen before</span>}
  </div>;
}
const saleOf = (item) => { const m = item.pros.join(" ").match(/Listed at (\d+)% off/); return m ? +m[1] : 0; };
function LandedNote({ item, prefs }) {
  const l = landed(item, prefs.includeEuFees);
  if (l.kind === "fees") return <span className="vf-land">{eur(l.low)}–{eur(l.high)} landed, est.</span>;
  if (l.kind === "tariff") return <span className="vf-land">{eur(l.high)} with 22% VAT, est. Normal tariff applies (&gt;€150)</span>;
  return <span className="vf-sub">{item.originZone === "non_eu" ? "import fees not included" : (item.originZone === "eu_store" ? "no import fee expected" : "no extra import fee")}</span>;
}

const Card = React.memo(function Card({ item, prefs, saved, comparing, photo, wishCount, on, index, total, live }) {
  const chips = [item.specs.chipOrDriver, item.specs.connectivity, item.specs.ioOrFeature].filter((x) => x && x !== "—").slice(0, 3);
  const [tone, setTone] = useState(null), [beat, setBeat] = useState(0), tap = useRef(0), sale = saleOf(item);
  const shot = tone && !photo && prefs.externalImgMode, hue = shot && tone.hue !== null ? tone.hue : CATS[item.category].hue;
  const onTap = (e) => {   // double tap saves, and never removes
    if (e.timeStamp - tap.current < 320) { tap.current = 0; setBeat((n) => n + 1); if (!saved) on.wish(item); } else tap.current = e.timeStamp;
  };
  return <article className={"vf-card" + (live ? " live" : "")} style={{ "--hue": hue }} aria-posinset={index + 1} aria-setsize={total} aria-label={item.name}>
    <div className={"vf-stage" + (shot ? " shot" : "") + (shot && tone.wide ? " wide" : "")} style={shot ? { background: `linear-gradient(${tone.top},${tone.bottom})` } : undefined} onClick={onTap}>
      <div className="vf-show"><Visual key={item.id} item={item} photo={photo} exportMode={prefs.externalImgMode} onTone={setTone} /></div>
      {sale > 0 && <span className="vf-sale" aria-label={`Listed at ${sale}% off`}>−{sale}%</span>}
      {beat > 0 && <span key={beat} className="vf-beat" aria-hidden="true"><Icon as={Heart} size={120} fill="currentColor" /></span>}
    </div>
    <div className="vf-info"><div className="vf-col">
      <Badges item={item} above={!fitsBudget(item, prefs) && prefs.maxPrice} />
      <h2 className={item.name.length > 58 ? "long" : ""}>{item.name}</h2>
      <p className="vf-hook">{item.hook}</p>
      <div className="vf-chips">{chips.map((c, i) => <span key={i}>{clip(c, 34)}</span>)}</div>
      <div className="vf-price"><strong>{eur(item.priceEur)}</strong><LandedNote item={item} prefs={prefs} /></div>
      <OutLink className="vf-shop" href={item.url}>View at {item.merchant}<Icon as={ExternalLink} size={17} /></OutLink>
    </div></div>
    <div className="vf-rail">
      <button type="button" className={saved ? "saved" : ""} aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Save to wishlist"} onClick={() => on.wish(item)}><Icon as={Heart} size={24} fill={saved ? "currentColor" : "none"} /><small>{wishCount}</small></button>
      <button type="button" aria-label="Open quick preview" onClick={() => on.preview(item)}><Icon as={Eye} size={24} /><small>Preview</small></button>
      <button type="button" aria-label="Not interested, hide this" onClick={() => on.skip(item)}><Icon as={X} size={24} /><small>Skip</small></button>
      <button type="button" className={comparing ? "picked" : ""} aria-pressed={comparing} aria-label={comparing ? "Take out of the comparison" : "Add to the comparison"} onClick={() => on.compare(item)}><Icon as={Scale} size={22} /><small>Compare</small></button>
      <button type="button" aria-label={CAN_SHARE ? "Share product link" : "Copy product link"} onClick={() => on.share(item)}><Icon as={Share2} size={22} /><small>{CAN_SHARE ? "Share" : "Copy"}</small></button>
      <div className="vf-nav"><button type="button" aria-label="Previous card" disabled={index === 0} onClick={() => on.move(-1)}><Icon as={ChevronUp} /></button><button type="button" aria-label="Next card" onClick={() => on.move(1)}><Icon as={ChevronDown} /></button></div>
    </div>
  </article>;
});

function PreviewSheet({ item, saved, prefs, comparing, onClose, onWish, onPhoto, onSimilar, onCompare, onList }) {
  const l = landed(item, prefs.includeEuFees);
  const low = l.kind === "fees", specs = item.specs;
  const rows = [["Brand", item.brand], ["Model / SKU", item.mpn || "—"], [item.category === "cool_tech" ? "Key figures" : item.category === "audio" ? "Driver" : "Chip / driver", specs.chipOrDriver], ["Connectivity", specs.connectivity], [item.category === "cool_tech" || item.category === "audio" ? "Features" : "I/O and features", specs.ioOrFeature], ["Power", specs.power]];
  return <Sheet title="Preview" onClose={onClose}>
    <div className="vf-pv" style={{ "--hue": CATS[item.category].hue }}><div className="vf-glow" /><Visual item={item} photo={saved && saved.photo} exportMode={prefs.externalImgMode} /></div>
    <div style={{ "--hue": CATS[item.category].hue }}><Badges item={item} /></div>
    <h3 className="vf-title">{item.name}</h3><p>{item.hook}</p>
    <div className="vf-row"><OutLink className="vf-btn main" href={item.url}><Icon as={ExternalLink} size={17} />Open at {item.merchant}</OutLink>
      <Btn icon={Heart} onClick={() => onWish(item)}>{saved ? "Saved, remove" : "Save"}</Btn>
      {saved && <Btn icon={Folder} onClick={onList}>{saved.list || "Add to a list"}</Btn>}
      <Btn icon={Scale} aria-pressed={comparing} className={comparing ? "on" : ""} onClick={() => onCompare(item)}>{comparing ? "In comparison" : "Compare"}</Btn>
      <Btn icon={Search} onClick={() => onSimilar(item)}>Find similar</Btn></div>
    <h4>Specs</h4>
    <table><tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
    <h4>Landed cost in Italy</h4>
    <table className="num"><tbody>
      <tr><th scope="row">Base price<small>{item.priceNote}</small></th><td>{eur(item.priceEur)}</td></tr>
      {low && <>
        <tr><th scope="row">Flat customs duty<small>per tariff category, since 1 July 2026</small></th><td>+{eur(DUTY_EUR)}</td></tr>
        <tr><th scope="row">EU handling fee<small>per item, since 1 November 2026</small></th><td>+{eur(HANDLING_EUR)}</td></tr>
        <tr><th scope="row">22% VAT on those charges<small>on the duty only, or on both</small></th><td>+{eur(DUTY_EUR * VAT_IT)} to +{eur((DUTY_EUR + HANDLING_EUR) * VAT_IT)}</td></tr>
        <tr className="sum"><th scope="row">Estimated total</th><td>{eur(l.low)} to {eur(l.high)}</td></tr></>}
      {l.kind === "tariff" && <>
        <tr><th scope="row">22% VAT on import<small>on the price, for parcels over €150</small></th><td>+{eur(l.high - item.priceEur)}</td></tr>
        <tr className="sum"><th scope="row">Estimated total<small>plus the normal customs tariff</small></th><td>{eur(l.high)}</td></tr></>}
      {l.kind === "none" && <tr className="sum"><th scope="row">Import charges</th><td>{item.originZone === "non_eu" ? "Estimate is switched off" : ORIGINS[item.originZone].note}</td></tr>}
    </tbody></table>
    {item.originZone === "non_eu" && <p className="vf-fine">An estimate, not tax advice. It leaves out courier shipping and any separate national fee, and {l.kind === "tariff" ? "customs duty, which depends on the product. If the shop already charges Italian VAT at checkout, the total is lower." : "assumes the base price already includes Italian VAT on the goods. If the shop doesn't charge VAT at checkout, expect 22% more on the price itself."}</p>}
    <h4>Worth knowing</h4>
    <ul className="vf-pros">{item.pros.map((p, i) => <li key={i}><Icon as={Check} size={16} />{p}</li>)}<li className="con"><Icon as={AlertCircle} size={16} />{item.caveat}</li></ul>
    <h4>Source</h4>
    <p className="vf-src">Price and stock read from <OutLink href={item.url}>{hostOf(item.url)}</OutLink> {ago(item.fetchedAt)}. The shop page always has the final price.</p>
    {saved && <div className="vf-row"><label className="vf-btn"><Icon as={Upload} size={17} />{saved.photo ? "Replace your photo" : "Add your own photo"}<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onPhoto(item, f); }} /></label>
      {saved.photo && <Btn icon={Trash2} onClick={() => onPhoto(item, null)}>Remove photo</Btn>}</div>}
  </Sheet>;
}

function BudgetSheet({ prefs, setPref, onClose }) {
  const [draft, setDraft] = useState(prefs.maxPrice === null ? "" : String(prefs.maxPrice));
  const set = (v) => { setDraft(v === null ? "" : String(v)); setPref({ maxPrice: v }); };
  return <Sheet title="Budget" onClose={onClose}>
    <label className="vf-field" htmlFor="vf-max">Max price per gadget<span><i>€</i><input id="vf-max" type="number" inputMode="decimal" min="1" step="1" placeholder="Any" value={draft}
      onChange={(e) => { setDraft(e.target.value); const n = parseFloat(e.target.value); if (e.target.value === "") setPref({ maxPrice: null }); else if (Number.isFinite(n) && n > 0) setPref({ maxPrice: n }); }} /></span></label>
    <input className="vf-range" type="range" min="5" max="250" step="1" aria-label="Max price slider" value={Math.min(250, Math.max(5, prefs.maxPrice === null ? 250 : prefs.maxPrice))} onChange={(e) => set(Number(e.target.value))} />
    <div className="vf-ends"><span>€5</span><span>€250</span></div>
    <div className="vf-pick">{PRESETS.map((p) => <button type="button" key={p} aria-pressed={prefs.maxPrice === p} onClick={() => set(p)}>€{p}</button>)}<button type="button" aria-pressed={prefs.maxPrice === null} onClick={() => set(null)}>Any</button></div>
    <Toggle on={prefs.includeEuFees} onChange={(v) => setPref({ includeEuFees: v })} label="EU / Italy landed cost" hint={`Adds +€${UPLIFT_LOW.toFixed(2)} to +€${UPLIFT_HIGH.toFixed(2)} to non-EU parcels up to €150`} />
    <Toggle on={prefs.stretch} onChange={(v) => setPref({ stretch: v })} label="Then show pricier ones" hint="Once you've seen everything new in your budget. Always marked." />
    <p className="vf-fine">That is the €3 flat duty, the €2 handling fee and 22% VAT on them. Each card is checked against your limit using the {prefs.vatMode === "duty" ? "lower" : "upper"} figure. Above €150 the card counts with 22% VAT on its price, without customs duty. It is an estimate, not tax advice, and leaves out shipping and national fees.</p>
  </Sheet>;
}

function FilterSheet({ prefs, setPref, counts, query, setQuery, found, onClose, onLink, onHunt, onSeek }) {
  const sel = prefs.selectedCategories;
  const flip = (c) => { const n = sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]; setPref({ selectedCategories: n.length === CAT_IDS.length ? [] : n }); };
  return <Sheet title="Search and categories" onClose={onClose}>
    <label className="vf-find" htmlFor="vf-q"><Icon as={Search} /><input id="vf-q" type="search" enterKeyHint="search" autoComplete="off" aria-label="Search gadgets" placeholder="Try speaker, earbuds, esp32-c6" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { if (firstUrl(query)) onLink(query); else onClose(); } }} /></label>
    {query.trim().length > 2 && !firstUrl(query) && <Btn icon={Search} className={found ? "" : "main"} onClick={() => onSeek(query.trim().slice(0, 90))}>{found ? "Not the one? " : "Not in the catalog. "}Find a shop for it</Btn>}
    <Btn icon={Link2} onClick={() => onLink(firstUrl(query) ? query : "")}>Find a gadget from a video or link</Btn>
    <div className="vf-cats"><button type="button" aria-pressed={!sel.length} onClick={() => setPref({ selectedCategories: [] })}><Icon as={Globe} />All<small>{Object.values(counts).reduce((a, b) => a + b, 0)}</small></button>
      {CAT_IDS.map((c) => <button type="button" key={c} style={{ "--hue": CATS[c].hue }} aria-pressed={sel.includes(c)} onClick={() => flip(c)}><Icon as={CATS[c].icon} />{CATS[c].label}<small>{counts[c] || 0}</small></button>)}</div>
    <p className="vf-fine">Counts show gadgets within your budget{filtersOn(prefs) ? " and filters" : ""}.</p>
    <h4>Show only</h4>
    <div className="vf-pick words">{[["euOnly", "No import fees"], ["saleOnly", "On sale"], ["newOnly", "New in shop"]].map(([k, l]) => <button type="button" key={k} aria-pressed={prefs[k]} onClick={() => setPref({ [k]: !prefs[k] })}>{l}</button>)}</div>
    {sel.includes("audio") && <><h4>Type of earphones</h4><div className="vf-pick words">{EAR_KINDS.map((k) => <button type="button" key={k} aria-pressed={prefs.earKinds.includes(k)} onClick={() => setPref({ earKinds: prefs.earKinds.includes(k) ? prefs.earKinds.filter((x) => x !== k) : [...prefs.earKinds, k] })}>{k}</button>)}</div></>}
    {(filtersOn(prefs) > 0 || sel.length > 0) && <Btn icon={X} onClick={() => setPref(SHOW_ALL)}>Clear all filters</Btn>}
    <Btn icon={RefreshCw} onClick={onHunt}>Search the shops for new gadgets now</Btn>
    <Btn className="main" onClick={onClose}>Show {found} {found === 1 ? "gadget" : "gadgets"}</Btn>
  </Sheet>;
}

/* Finds what a video or page is about: the title comes from YouTube, more text only if asked for, and matching runs on the phone. */
function AutoToggle({ prefs, setPref, hasKey, onSetup }) {
  if (!PROJECT) return null;
  return <Toggle on={prefs.autoSearch && hasKey} onChange={(v) => { setPref({ autoSearch: v }); if (v && !hasKey) onSetup(); }} label="Search when I open the app" hint={hasKey ? "All shops, if the last full search is over two hours old. You can keep swiping." : "Needs a free GitHub key. Turn this on to set it up."} />;
}
function HuntSheet({ catalog, hunt, first, setup: asked, prefs, setPref, hasKey, onHunt, onKey, onClose, onOpen, onShow }) {
  const [setup, setSetup] = useState(asked === undefined ? null : asked), [key, setKey] = useState(""), [bad, setBad] = useState("");
  const busy = hunt && hunt.busy, name = (c) => (c ? CATS[c].label : "Everything");
  const rows = ["", ...CAT_IDS].sort((a, b) => (b === first) - (a === first)), was = useMemo(() => Object.fromEntries(rows.map((c) => [c, shopsFor(catalog, c)])), [catalog]);
  const tap = (c) => (hasKey ? onHunt(c) : setSetup(c));
  const save = async () => { const k = readKey(key); if (!k) { setBad(keyProblem(key)); return; } setBad(""); setKey(""); await onKey(k); const c = setup; setSetup(null); onHunt(c, k); };
  const found = hunt && !hunt.busy && hunt.found;
  if (!PROJECT) return <Sheet title="Search now" onClose={onClose}><p>This works only in the app opened from its GitHub address.</p></Sheet>;
  if (setup !== null) return <Sheet title={`Search ${name(setup)}`} onClose={onClose}>
    <p>GitHub reads the shops for this app, so it has to know the search comes from you.</p>
    <h4>One tap from now on, and by itself when you open the app</h4>
    <ol className="vf-steps"><li><OutLink href={KEY_PAGE}>Open GitHub's key page</OutLink> and sign in.</li>
      <li>Under Repository access, choose <b>Only select repositories</b>, then <b>{PROJECT.split("/")[1]}</b>.</li>
      <li>Under Permissions, <b>Actions</b> must be <b>Read and write</b>. Add nothing else.</li>
      <li>Tap <b>Generate token</b>, copy it and paste it here.</li></ol>
    <label className="vf-field vf-key" htmlFor="vf-key">Key<input id="vf-key" type="password" autoComplete="off" spellCheck="false" placeholder="github_pat_…" value={key} onChange={(e) => { setKey(e.target.value); setBad(""); }} /></label>
    {bad && <p className="vf-warn" role="alert">{bad}</p>}
    <Btn icon={Search} className="main" disabled={!key.trim()} onClick={save}>Save and search {name(setup)}</Btn>
    <p className="vf-fine">The key is kept on this phone and sent only to GitHub. It can start, stop and clear this project's jobs, but can't change its files or reach your other projects. Never share it. It lasts up to a year.</p>
    <h4>Without a key</h4>
    <p><OutLink href={RUN_PAGE}>Open the project on GitHub</OutLink>, tap <b>Run workflow</b>, choose <b>{name(setup)}</b> and confirm. New gadgets show up here a few minutes later.</p>
    <Btn onClick={() => setSetup(null)}>Back</Btn>
  </Sheet>;
  return <Sheet title="Search now" onClose={onClose}>
    <p>Reads the shops that sell a category again, for new gadgets and prices. It takes 2 to 4 minutes, and you can keep swiping.</p>
    <div role="status" className="vf-find-out">{hunt && <p className={hunt.error ? "vf-warn" : "vf-heard"}>{hunt.text}</p>}</div>
    {hunt && hunt.keyError && <Btn onClick={() => setSetup(hunt.cat)}>Enter a new key</Btn>}
    {found && found.length > 0 && <><ul className="vf-wish">{found.slice(0, 30).map((i) => <li key={i.id}>
      <button type="button" className="vf-thumb" aria-label={`Preview ${i.name}`} onClick={() => onOpen(i)}><Visual item={i} exportMode={prefs.externalImgMode} /></button>
      <div><b>{i.name}</b><p><span>{eur(i.priceEur)}</span> <LandedNote item={i} prefs={prefs} /></p><p className="vf-fine">{i.merchant}{fitsBudget(i, prefs) ? "" : ", above your budget"}</p></div>
      <button type="button" className="vf-icon" aria-label={`Open ${i.name}`} onClick={() => onOpen(i)}><Icon as={Eye} size={18} /></button></li>)}</ul>
      {found.length > 30 && <p className="vf-fine">And {found.length - 30} more in the feed.</p>}
      <Btn className="main" onClick={() => onShow(hunt.cat)}>Swipe through {name(hunt.cat)}</Btn></>}
    <ul className="vf-hunt">{rows.map((c) => <li key={c || "all"} style={c ? { "--hue": CATS[c].hue } : undefined}><Icon as={c ? CATS[c].icon : Globe} /><div><b>{name(c)}</b><small>{was[c].names.length} {was[c].names.length === 1 ? "shop" : "shops"}, checked {ago(new Date(was[c].oldest).toISOString())}</small></div>
      <Btn aria-label={`Search ${name(c)} now`} disabled={!!busy} onClick={() => tap(c)}>{busy && hunt.cat === c ? "Searching…" : "Search"}</Btn></li>)}</ul>
    <AutoToggle prefs={prefs} setPref={setPref} hasKey={hasKey} onSetup={() => setSetup("")} />
    {hasKey && <Btn icon={Trash2} onClick={() => onKey(null)}>Remove the GitHub key</Btn>}
    <p className="vf-fine">Shops release a few products a day, so a search often finds only new prices.</p>
  </Sheet>;
}
/* One key does both: watching videos and looking on the web for shops. */
function AiSetup({ onSave, onCancel }) {
  const [text, setText] = useState(""), [bad, setBad] = useState("");
  const save = () => { const k = readAiKey(text); if (!k) { setBad("That doesn't look like a Gemini key. It starts with AQ. or AIza."); return; } setText(""); onSave(k); };
  return <div className="vf-install"><b>Add your Google Gemini key</b>
    <p>Google's AI can find products that are only said or shown in a video, and shops that sell what the catalog doesn't have.</p>
    <ol className="vf-steps"><li><OutLink href={AI_KEY_PAGE}>Open Google AI Studio</OutLink> and sign in.</li><li>Tap <b>Create API key</b> and copy it.</li><li>Paste it here.</li></ol>
    <label className="vf-field vf-key" htmlFor="vf-ai">Gemini key<input id="vf-ai" type="password" autoComplete="off" spellCheck="false" value={text} onChange={(e) => { setText(e.target.value); setBad(""); }} /></label>
    {bad && <p className="vf-warn" role="alert">{bad}</p>}
    <div className="vf-row"><Btn className="main" disabled={!text.trim()} onClick={save}>Save key</Btn>{onCancel && <Btn onClick={onCancel}>Not now</Btn>}</div>
    <p className="vf-fine">The key stays on this phone and goes only to Google, with the video's link, title and description, or the product you look for. If your Google project has billing on, it may cost money. In Europe, Google's terms may require a paid plan. Never share the key.</p></div>;
}
/* A product the catalog doesn't have: shops are found on the web, checked on GitHub, added, and the product shown. */
function SeekSheet({ product, quest, catalog, aiKey, hasKey, pace, prefs, onAiKey, onSetup, onSeek, onOpen, onClose }) {
  const [text, setText] = useState(product || ""), q = quest && quest.product === text.trim() ? quest : null, busy = quest && quest.busy;
  const items = q && q.urls ? q.urls.map((u) => catalog.items.find((i) => i.url === u)).filter(Boolean) : q && q.item ? [q.item] : [];
  return <Sheet title="Find a shop for it" onClose={onClose}>
    <p>For a product that isn't in the catalog. Voltflow searches its trusted shops and the maker's own store, and the wider web if your Gemini plan allows it. Then it adds the product and shows it to you.</p>
    <label className="vf-find" htmlFor="vf-want"><Icon as={Search} /><input id="vf-want" type="search" autoComplete="off" maxLength={90} aria-label="Product" placeholder="Brand and model, like Sony WH-1000XM5" value={text} onChange={(e) => setText(e.target.value)} /></label>
    {!PROJECT ? <p className="vf-warn">This works only in the app opened from its GitHub address.</p> : !hasKey ? <div className="vf-install"><b>It needs your GitHub key</b><p>The shops are checked by your GitHub project, so the app needs your GitHub key.</p><Btn className="main" onClick={onSetup}>Set up the GitHub key</Btn></div>
      : <Btn icon={Search} className="main" disabled={!!busy || text.trim().length < 3} onClick={() => onSeek(text.trim())}>{busy ? "Searching…" : "Find shops"}</Btn>}
    {PROJECT && hasKey && !aiKey && !busy && <p className="vf-fine">Without a Gemini key only the trusted shops are searched. You can add one in From link.</p>}
    {busy && !q && <p className="vf-fine">Still looking for {quest.product}.</p>}
    {q && q.step && <Progress plan={SEEK_PLAN} step={q.step} since={q.since} pace={pace} />}
    <div role="status" className="vf-find-out">{q && q.text && <p className={q.error ? "vf-warn" : ""}>{q.text}</p>}</div>
    {items.length > 0 && <ul className="vf-wish">{items.map((i) => <li key={i.id}><Thumb item={i} prefs={prefs} onOpen={onOpen} />
      <div><b>{i.name}</b><p><span>{eur(i.priceEur)}</span> <LandedNote item={i} prefs={prefs} /></p><p className="vf-fine">{i.merchant}{fitsBudget(i, prefs) ? "" : ", above your budget"}</p></div>
      <button type="button" className="vf-icon" aria-label={`Open ${i.name}`} onClick={() => onOpen(i)}><Icon as={Eye} size={18} /></button></li>)}</ul>}
    {q && q.shops && q.shops.length > 0 && <><h4>Shops checked</h4><ul className="vf-links">{q.shops.map((s) => { const r = (q.results || []).find((x) => x.host.replace(/^www\./, "") === s.host.replace(/^www\./, "")), done = r && r.ok;
      return <li key={s.host}><OutLink href={s.url || "https://" + s.host}>{s.name}</OutLink><small>{s.known ? "One of Voltflow's trusted shops" : s.official ? "Maker's own store, according to Gemini" : s.rating ? `Rated ${s.rating} of 5 by ${s.reviews.toLocaleString("en")} buyers, according to Gemini` : "No rating found"}</small>
        <small>{done ? "Added to your shops" : r ? `Not added: ${r.why}` : !s.trusted ? "Not added: its ratings are too low or too few" : q.busy ? "Being checked" : "Not checked"}</small></li>; })}</ul></>}
    {q && q.queries && q.queries.length > 0 && <><h4>Searched on Google</h4><div className="vf-row">{q.queries.map((x) => <OutLink key={x} className="vf-btn" href={"https://www.google.com/search?q=" + encodeURIComponent(x)}>{x}</OutLink>)}</div></>}
    {q && !q.busy && <p className="vf-src"><OutLink href={"https://duckduckgo.com/?q=" + encodeURIComponent(q.product + " site:idealo.it")}>{items.length ? "See if it costs less elsewhere, on idealo" : "Compare prices on idealo"}</OutLink></p>}
    <p className="vf-fine">Gemini finds the shops and their ratings and can be wrong. Before adding a new one, GitHub opens the shop and checks that it is at least two years old and sells this exact model, with a price and in stock. Check any new shop yourself before you pay. Added shops are searched again with the others; remove them in Settings.</p>
  </Sheet>;
}
/* How far a search is. The steps are real; the time inside a step is an estimate from earlier searches on this phone. */
const STEPS = { title: ["Asking YouTube for the title", 2], read: ["Reading the description", 12], page: ["Reading the page", 10], short: ["Gemini is watching the Short", 25], long: ["Gemini is watching the video", 60], check: ["Checking the exact models up close", 25], web: ["Looking for shops that sell it", 20], shops: ["Opening the shops to check product and price", 75], load: ["Updating your catalog", 30] };
const SEEK_PLAN = ["web", "shops", "load"];
function Progress({ plan, step, since, pace }) {
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const need = (k) => pace[k] || STEPS[k][1], total = plan.reduce((a, k) => a + need(k), 0), at = plan.indexOf(step), spent = (Date.now() - since) / 1000, own = need(step);
  const part = spent < own ? 0.9 * (spent / own) : 1 - 0.1 * Math.exp((own - spent) / own);   // slows down instead of pretending to be finished
  const pct = Math.min(99, Math.round((plan.slice(0, at).reduce((a, k) => a + need(k), 0) + part * own) / total * 100)), left = Math.max(0, own - spent) + plan.slice(at + 1).reduce((a, k) => a + need(k), 0);
  const say = spent > own * 1.15 ? "Taking longer than usual" : left < 8 ? "A few seconds left" : left < 75 ? `About ${Math.ceil(left / 5) * 5} seconds left` : `About ${Math.round(left / 60 * 2) / 2} minutes left`;
  return <div className="vf-prog"><div><b>{STEPS[step][0]}</b><span>{pct}%</span></div><div className="vf-bar" role="progressbar" aria-label="Search progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} aria-valuetext={`${pct}%. ${say}`}><i style={{ width: pct + "%" }} /></div><small>Step {at + 1} of {plan.length}. {say}</small></div>;
}
function LinkSheet({ items, first, held, onSeek, aiKey, onAiKey, prefs, onClose, onOpen, onSearch, countFor }) {
  const index = useMemo(() => buildIndex(items), [items]);
  const [text, setText] = useState(first || ""), [state, setState] = useState(null), [busy, setBusy] = useState(""), run = useRef(0);
  const [eye, setEye] = useState(null), watching = useRef(null), [adding, setAdding] = useState(false);
  const [prog, setProg] = useState(null), pace = useRef({}), about = useRef({});
  useEffect(() => { loadKey(KEYS.pace).then((r) => { const v = r.value; if (v && typeof v === "object") for (const k of Object.keys(STEPS)) if (v[k] > 0 && v[k] < 600) pace.current[k] = v[k]; }); }, []);
  const go = (plan, step) => setProg({ plan, step, since: Date.now() });
  const took = (step, since) => { const s = (Date.now() - since) / 1000, was = pace.current[step]; if (s < 0.5) return; pace.current = { ...pace.current, [step]: Math.round((was ? (was + s) / 2 : s) * 10) / 10 }; saveKey(KEYS.pace, pace.current); };
  const stopWatch = () => { setProg(null); if (watching.current) watching.current.abort(); watching.current = null; setEye(null); };
  useEffect(() => () => { run.current = -1; if (watching.current) watching.current.abort(); }, []);
  /* Gemini watches the whole video, then looks again, up close, at the moments where the model isn't settled. */
  const see = async (id, title, short, key = aiKey, before = []) => {
    const kind = short ? "short" : "long", plan = [...before, kind, "check"], base = { id, title, short }; let t = Date.now();
    stopWatch(); const me = watching.current = new AbortController(), live = () => watching.current === me; setEye({ ...base, busy: true }); go(plan, kind);
    try {
      const first = (await watch(key, id, title, short, about.current.id === id ? about.current.text : "", me.signal)).map((p) => ({ ...p, item: twinOf(index, p.name) })); if (!live()) return;
      took(kind, t); setEye({ ...base, busy: true, list: first });
      const rows = first.map((p, n) => ({ n, name: p.name, time: p.time, near: nearby(items, p.name), rank: p.role === "gear" || seconds(p.time) === null ? 9 : !p.sure ? 0 : !p.item ? 1 : 2 })).filter((r) => r.rank < 9 && (r.rank === 0 || r.near.length > (r.rank === 2 ? 1 : 0))).sort((a, b) => a.rank - b.rank).slice(0, MAX_CHECKS);
      let list = first, unchecked = false;
      if (rows.length) {
        t = Date.now(); go(plan, "check");
        try { const got = await recheck(key, id, rows, me.signal); took("check", t); list = [...first]; rows.forEach((r, k) => { const g = got[k]; if (!g) return; const p = first[r.n]; if (g.sure) list[r.n] = { ...p, name: g.name, usual: "", sure: true, checked: true, item: g.item || twinOf(index, g.name) }; else list[r.n] = { ...p, sure: false }; }); }
        catch { unchecked = true; }   // the first look still stands
      }
      if (!live()) return;
      const had = new Set(); setEye({ ...base, unchecked, list: list.filter((p) => { const k = p.item ? p.item.id : p.name.toLowerCase(); return !had.has(k) && had.add(k); }) });
    } catch (e) { if (live()) setEye({ ...base, error: e.message, key: !!e.key }); }
    if (live()) setProg(null);
  };
  const addAi = async (k) => { setAdding(false); await onAiKey(k); const v = state && state.video && firstUrl(state.url); if (v) see(youtubeId(v), state.title, state.short, k); };
  const show = (src, rest) => setState({ ...rest, ...readCited(index, src) });
  /* A video or page is opened right away, since its title alone rarely names the products. Long pasted text is enough by itself. */
  const look = async (raw, hold) => {
    const value = raw.trim(); if (!value) return;
    const me = ++run.current, u = firstUrl(value), id = youtubeId(u), alone = u && value.replace(u.href, "").trim().length < 200;
    const src = { title: "", text: alone ? "" : value, extra: [...(alone ? [{ text: value, weight: 1.2 }] : []), ...(u && !id && alone ? [{ text: urlWords(u) + "\n" + u.href, weight: 1.5 }] : [])] };
    const info = { url: !u || !alone ? "" : id ? "https://www.youtube.com/watch?v=" + id : u.href, video: !!id, src };
    setState(null); setBusy(""); stopWatch(); info.short = !!id && /\/shorts\//.test(u.pathname);
    if (id) {
      setBusy("Asking YouTube for the title…"); go(["title", "read", ...(aiKey ? [info.short ? "short" : "long", "check"] : [])], "title");
      try { const t = await youtubeTitle(id); src.title = t.title; info.by = t.by; } catch (e) { info.note = /^40[0-4]$/.test(e.status) ? "YouTube says this video is private or doesn't exist." : "YouTube couldn't be reached. Check your connection."; }
      if (run.current !== me) return;
      if (info.note) setProg(null);
    }
    setBusy(""); const now = { ...info, title: src.title }; show(src, now);
    const known = u && !id && readCited(index, src).items.some((f) => f.score >= 100);   // a shop page that is in the catalog
    if (id && aiKey && !hold && !/private/.test(info.note || "")) {   // the description helps Gemini spell models, but isn't waited for long
      await Promise.race([more(now, true), new Promise((r) => setTimeout(r, 20000))]);
      if (run.current === me || (run.current === me + 1 && !watching.current)) see(id, src.title, info.short, aiKey, ["title", "read"]);
    } else if (info.url && !info.note && !known) more(now); else if (known) setState((x) => ({ ...x, read: true }));
  };
  const more = async (was, then) => {
    const me = ++run.current, t = Date.now(), step = was.video ? "read" : "page"; go(was.video ? ["title", "read", ...(then ? [was.short ? "short" : "long", "check"] : [])] : ["page"], step); setBusy(was.video ? "Reading the video's description. This can take half a minute…" : "Reading the page. This can take half a minute…");
    try {
      const p = await readPage(was.url, was.video); if (run.current !== me) return;
      took(step, t); if (was.video) about.current = { id: youtubeId(firstUrl(was.url)), text: p.text };
      const product = !was.video && /\/(products?|dp|gp\/product|item|p)\//i.test(new URL(was.url).pathname);   // the rest of a product page is about other products
      show({ ...was.src, title: was.src.title || p.title, text: product ? "" : p.text, page: !was.video }, { ...was, title: was.title || p.title, read: true, note: "" });
    } catch { if (run.current === me) setState((x) => ({ ...x, failed: true, note: was.video ? "The description couldn't be read. Open it in YouTube, copy its text and paste it above." : "The page couldn't be read. Copy its text and paste it above." })); }
    if (run.current === me) { setBusy(""); if (!then) setProg(null); }
  };
  useEffect(() => { if (first) look(first, held); }, []);   // a link that opened the app may come from any website, so it alone never spends the Gemini allowance
  const paste = async () => { try { const t = await navigator.clipboard.readText(); if (t) { setText(t); look(t); } } catch { const el = document.getElementById("vf-link"); if (el) el.focus(); } };
  const list = (eye && eye.list) || [], same = (a, b) => (a.item && b.item ? a.item.id === b.item.id : a.name.toLowerCase() === b.name.toLowerCase());
  const s = state && { ...state, cited: state.cited.filter((c) => !list.some((p) => same(p, c))), items: state.items.filter((f) => !list.some((p) => p.item && p.item.id === f.item.id)) };
  const main = s ? s.cited.filter((c) => c.how !== "gear") : [], gear = s ? s.cited.filter((c) => c.how === "gear") : [], none = s && !main.length && !s.items.length;
  const inCatalog = (item, why) => <li key={item.id}>
    <button type="button" className="vf-thumb" aria-label={`Preview ${item.name}`} onClick={() => onOpen(item)}><Visual item={item} exportMode={prefs.externalImgMode} /></button>
    <div><b>{item.name}</b><p><span>{eur(item.priceEur)}</span> <LandedNote item={item} prefs={prefs} /></p><p className="vf-fine">{why} · {item.merchant}</p></div>
    <button type="button" className="vf-icon" aria-label={`Open ${item.name}`} onClick={() => onOpen(item)}><Icon as={Eye} size={18} /></button></li>;
  /* Not in the catalog: shops compared by idealo, found through a search so no address has to be guessed. */
  const compare = (n) => <OutLink href={"https://duckduckgo.com/?q=" + encodeURIComponent(n + " site:idealo.it")}>Compare prices on idealo</OutLink>;
  const elsewhere = (c) => <li key={c.name}><div className="vf-cited"><b>{c.name}</b>{c.url ? <OutLink href={c.url}>Open link<small>{hostOf(c.url)}</small></OutLink> : <OutLink href={"https://duckduckgo.com/?q=" + encodeURIComponent(c.name)}>Search the web</OutLink>}{compare(c.name)}{c.how !== "gear" && <Btn icon={Search} onClick={() => onSeek(c.name)}>Find a shop for it</Btn>}</div></li>;
  const HOW = { said: "Said", shown: "Shown", both: "Said and shown" };
  const seen = (p) => { const at = seconds(p.time), where = at === null ? HOW[p.how] : `${HOW[p.how]} at ${p.time}`,  link = state && state.cited.find((c) => c.url && same(p, c));
    const often = !p.item && p.usual ? twinOf(index, p.usual) : null, alike = p.item || often ? [] : ofKind(items, p.kind || p.name), want = p.sure ? p.name : p.usual || "";
    return p.item ? inCatalog(p.item, `${where} as “${clip(p.name, 44)}”`) : <li key={p.name}><div className="vf-cited"><b>{p.name}</b><small>{where}{p.usual ? `. The part often used for this is ${p.usual}` : ""}</small>
      {often && <ul className="vf-wish">{inCatalog(often, `Often used for this, not confirmed by the video`)}</ul>}
      {alike.length > 0 && <><small>Of the same kind in your catalog</small><ul className="vf-wish">{alike.map((i) => inCatalog(i, `Another ${p.kind || "product"}, not the one in the video`))}</ul></>}
      {link ? <OutLink href={link.url}>Open link<small>{hostOf(link.url)}</small></OutLink> : <OutLink href={"https://duckduckgo.com/?q=" + encodeURIComponent(want || p.name)}>Search the web</OutLink>}
      {p.sure && compare(p.name)}
      {want && !often && p.role !== "gear" && <Btn icon={Search} onClick={() => onSeek(want)}>{p.sure ? "Find a shop for it" : `Find a shop for ${want}`}</Btn>}
      {at !== null && <OutLink href={`https://www.youtube.com/watch?v=${eye.id}&t=${at}s`}>Watch that moment</OutLink>}</div></li>; };
  const group = (title, rows) => rows.length > 0 && <><h4>{title}</h4><ul className="vf-wish">{rows.map(seen)}</ul></>;
  return <Sheet title="Find from a link" onClose={onClose}>
    <p>Paste a YouTube video or Short, any other link, or a video's description.</p>
    <textarea id="vf-link" className="vf-paste" rows="3" aria-label="Link or text" placeholder="https://youtube.com/shorts/…" maxLength={60000} value={text} onChange={(e) => setText(e.target.value)} />
    <div className="vf-row"><Btn icon={Search} className="main" disabled={!text.trim() || !!busy} onClick={() => look(text)}>Find products</Btn><Btn onClick={paste}>Paste</Btn>{text && <Btn onClick={() => { run.current++; stopWatch(); setText(""); setState(null); setBusy(""); }}>Clear</Btn>}</div>
    {!s && !busy && <p className="vf-fine">Links are opened by Jina Reader (r.jina.ai), a free public service that sends back the page's text. It sees the link, so don't use private ones. It isn't an AI chat and costs nothing.{aiKey ? " YouTube videos are also watched by Google Gemini with your key." : ""}</p>}
    {!aiKey && !busy && (adding ? <AiSetup onSave={addAi} onCancel={() => setAdding(false)} /> : <Btn icon={Eye} onClick={() => setAdding(true)}>Find products said or shown in videos</Btn>)}
    {s && s.video && aiKey && !eye && !busy && !prog && <Btn icon={Eye} className="main" onClick={() => { const v = firstUrl(s.url); if (v) see(youtubeId(v), s.title, s.short); }}>Watch it with Gemini</Btn>}
    {prog && <Progress {...prog} pace={pace.current} />}
    <div role="status" className="vf-find-out">
      {s && s.title && <p className="vf-heard"><b>{s.title}</b>{s.by && <small>{s.by}</small>}</p>}
      {(busy || (eye && eye.busy)) && !prog && <p className="vf-fine">{busy || "Gemini is watching the video."}</p>}
      {s && s.note && <p className="vf-warn">{s.note}</p>}
      {eye && eye.error && <p className="vf-warn">{eye.error}</p>}
      {eye && !eye.busy && eye.unchecked && <p className="vf-warn">The second look at the exact models failed, so check versions yourself.</p>}
      {eye && eye.list && !list.length && <p>Gemini found no product in the video itself.</p>}
      {s && none && !list.length && !(eye && eye.busy) && !s.note && !busy && <p>{s.video ? "Neither the title nor the description names a product." : s.url ? "This page doesn't list a product I can recognise." : "No product is named in that text."}</p>}</div>
    {eye && eye.error && <div className="vf-row">{!eye.key && <Btn icon={RefreshCw} onClick={() => see(eye.id, eye.title, eye.short)}>Watch it again</Btn>}{eye.key && <Btn onClick={() => { onAiKey(null); stopWatch(); setAdding(true); }}>Change the Gemini key</Btn>}</div>}
    {group("In the video", list.filter((p) => p.sure && p.role === "featured"))}
    {group("Also mentioned in the video", list.filter((p) => p.sure && p.role === "mentioned"))}
    {group("In the video, exact model not certain", list.filter((p) => !p.sure && p.role !== "gear"))}
    {list.length > 0 && <p className="vf-fine">Found by Google Gemini, which can be wrong. Check the model before you buy.</p>}
    {main.length > 0 && <><h4>{main.length === 1 ? "Cited product" : `${main.length} cited products`}</h4><ul className="vf-wish">{main.map((c) => (c.item ? inCatalog(c.item, `Cited as “${clip(c.name, 44)}”`) : elsewhere(c)))}</ul>
      {main.some((c) => !c.item) && <p className="vf-fine">Products without a price aren't in the catalog. Their links come from the video or page; Voltflow hasn't checked those shops.</p>}</>}
    {s && s.items.length > 0 && <><h4>{main.length ? "Also named, in the catalog" : "Named, in the catalog"}</h4><ul className="vf-wish">{s.items.map((f) => inCatalog(f.item, f.score >= 100 ? "Its shop link" : s.video ? "Named in the video" : s.url ? "Named on the page" : "Named in the text"))}</ul></>}
    {s && !busy && s.maybe.length > 0 && <><h4>Not sure, but similar</h4><ul className="vf-wish">{s.maybe.map((f) => inCatalog(f.item, `Similar to “${clip(f.why, 44)}”`))}</ul></>}
    {s && s.chips.length > 0 && <><h4>Boards and chips named</h4><div className="vf-row">{s.chips.map((c) => { const n = countFor(c); return n ? <Btn key={c} onClick={() => onSearch(c)}>{c}<small>{n} in catalog</small></Btn> : <span key={c} className="vf-badge dim">{c}</span>; })}</div></>}
    {gear.length > 0 && <><h4>What it was filmed with</h4><ul className="vf-wish">{gear.map((c) => (c.item ? inCatalog(c.item, `Cited as “${clip(c.name, 44)}”`) : elsewhere(c)))}</ul></>}
    {group("Filmed with, seen in the video", list.filter((p) => p.role === "gear"))}
    {s && s.failed && !busy && <Btn icon={RefreshCw} onClick={() => { const { failed, note, ...was } = s; setState({ ...was, note: "" }); more({ ...was, note: "" }); }}>Try reading it again</Btn>}
    {s && s.title && !busy && <p className="vf-src"><OutLink href={"https://duckduckgo.com/?q=" + encodeURIComponent(s.title.slice(0, 120) + " buy")}>Search the web for this title</OutLink></p>}
    {aiKey ? <><p className="vf-fine">Gemini watches public YouTube videos only. For other links, the page's text is read.</p><Btn icon={Trash2} onClick={() => { stopWatch(); onAiKey(null); }}>Remove the Gemini key</Btn></> : <p className="vf-fine">Without a Gemini key it reads the title, description and lists, so a product that is only shown or spoken is missed.</p>}
  </Sheet>;
}

/* ───────────── Explore: gifts, comparison, lists, orders per shop, taste ───────────── */
const PERSON_ICONS = { music: Music, gamer: Gamepad2, desk: Laptop, travel: Plane, home: Home, photo: Camera, learn: GraduationCap, maker: Wrench };
const GIFT_BUDGETS = [25, 50, 100, 150, 200], LIST_IDEAS = ["Desk setup", "Next project", "Gifts", "Someday"];
const fullPrice = (item, prefs) => { const l = landed(item, prefs.includeEuFees); return l.kind === "fees" ? `${eur(l.low)}–${eur(l.high)}` : eur(l.low) + (l.kind === "tariff" ? " + duty" : ""); };
const Thumb = ({ item, prefs, onOpen }) => <button type="button" className="vf-thumb" aria-label={`Preview ${item.name}`} onClick={() => onOpen(item)}><Visual item={item} photo={item.photo} exportMode={prefs.externalImgMode} /></button>;

/* Typed text is kept here and stored after a short pause, so typing stays quick in a long list. */
function NoteField({ value, onSave, ...props }) {
  const [text, setText] = useState(value), now = useRef({ text: value, saved: value }), timer = useRef(0), save = useRef(onSave); save.current = onSave;
  const store = useCallback(() => { clearTimeout(timer.current); if (now.current.text !== now.current.saved) { now.current.saved = now.current.text; save.current(now.current.text); } }, []);
  useEffect(() => { if (value !== now.current.saved && now.current.text === now.current.saved) { now.current = { text: value, saved: value }; setText(value); } }, [value]);
  useEffect(() => { const hide = () => store(); window.addEventListener("pagehide", hide); document.addEventListener("visibilitychange", hide); return () => { window.removeEventListener("pagehide", hide); document.removeEventListener("visibilitychange", hide); store(); }; }, [store]);
  return <textarea {...props} rows={text ? 2 : 1} value={text} onBlur={store} onChange={(e) => { now.current.text = e.target.value; setText(e.target.value); clearTimeout(timer.current); timer.current = setTimeout(store, 400); }} />;
}
const IDEAS_SHOWN = 40;
const AUTO_LOOKS = 10;   // a link may also come from a website that opens the app, so this limits what that can use up
/* Projects seen online, kept so they aren't forgotten. */
function IdeasSheet({ list, fresh, ready, looking, aiKey, onAiKey, onLook, onAdd, onChange, onDelete, onFind, onClose }) {
  const [text, setText] = useState(""), [view, setView] = useState("open"), [find, setFind] = useState(""), [naming, setNaming] = useState(null), [bad, setBad] = useState(""), [keying, setKeying] = useState(false), [most, setMost] = useState(IDEAS_SHOWN);
  const isVideo = (i) => !!(i.url && youtubeId(firstUrl(i.url)));
  const w = find.trim().toLowerCase(), has = (i) => !w || `${i.title} ${i.orig} ${i.about} ${i.parts.join(" ")} ${i.note} ${i.by} ${siteOf(i)}`.toLowerCase().includes(w);
  const inView = (i, v) => (v === "open" ? i.status !== "done" : i.status === v), rows = list.filter((i) => i.id === fresh || (inView(i, view) && has(i))).sort((a, b) => (b.id === fresh) - (a.id === fresh) || b.at - a.at);
  const add = (t) => { const r = onAdd(t); if (r) { setText(""); setBad(""); setFind(""); setView("open"); } else setBad("Paste a link or write what the idea is."); };
  const paste = async () => { try { const t = await navigator.clipboard.readText(); if (t) add(t); } catch { const el = document.getElementById("vf-idea"); if (el) el.focus(); } };
  return <Sheet title="My ideas" onClose={onClose}>
    <p>Projects you find online, kept for later. In any app tap Share, then Voltflow, and the link is saved here by itself.</p>
    <form className="vf-find" onSubmit={(e) => { e.preventDefault(); add(text); }}><input id="vf-idea" aria-label="Link or idea" placeholder="Paste a link or write an idea" maxLength={5000} value={text} onChange={(e) => { setText(e.target.value); setBad(""); }} /><Btn type="submit" className="main" disabled={!ready || !text.trim()}>Save</Btn></form>
    {!text && <div className="vf-row"><Btn onClick={paste} disabled={!ready}>Paste a copied link</Btn></div>}
    {bad && <p className="vf-warn" role="alert">{bad}</p>}
    {!aiKey && list.some(isVideo) && (keying ? <AiSetup onSave={async (k) => { setKeying(false); await onAiKey(k); }} onCancel={() => setKeying(false)} /> : <Btn icon={Eye} onClick={() => setKeying(true)}>Clearer titles with Gemini</Btn>)}
    {list.length > 0 && <div className="vf-pick words" role="group" aria-label="Show">{[["open", "Not done"], ...STATUS].map(([v, l]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{l} <small>{list.filter((i) => inView(i, v)).length}</small></button>)}</div>}
    {list.length > 5 && <label className="vf-find" htmlFor="vf-idea-find"><Icon as={Search} /><input id="vf-idea-find" type="search" autoComplete="off" aria-label="Search my ideas" placeholder="Search my ideas" value={find} onChange={(e) => setFind(e.target.value)} /></label>}
    {ready && !list.length && <p className="vf-empty">No ideas yet. The next cool project you see online can go here instead of being forgotten.</p>}
    {list.length > 0 && !rows.length && <p className="vf-empty">{w ? "No idea matches that." : "Nothing here."}</p>}
    <ul className="vf-ideas">{rows.slice(0, most).map((i) => <li key={i.id} className={i.id === fresh ? "fresh" : ""}>
      {naming === i.id ? <form className="vf-find" onSubmit={(e) => { e.preventDefault(); const t = e.target.elements[0].value.trim(); if (t) onChange(i.id, { title: t.slice(0, 160), raw: false, mine: true }); setNaming(null); }}><input aria-label="Name of this idea" maxLength={160} defaultValue={i.title} autoFocus /><Btn type="submit" className="main">Save</Btn></form>
        : <div className="vf-idea-top"><b>{i.url ? <OutLink href={i.url}>{i.title}</OutLink> : i.title}</b><button type="button" className="vf-icon" aria-label={`Rename ${i.title}`} onClick={() => setNaming(i.id)}><Icon as={Pencil} size={16} /></button></div>}
      <small>{[i.by, siteOf(i), `saved ${ago(new Date(i.at).toISOString())}`].filter(Boolean).join(", ")}</small>
      {looking.id === i.id && <p className="vf-look" role="status"><Icon as={looking.watchIt ? Eye : Link2} size={16} />{looking.watchIt ? "Gemini is watching it. This can take a minute or two." : "Reading the link…"}</p>}
      {i.about && <p className="vf-about">{i.about}</p>}
      {i.parts.length > 0 && <p className="vf-about"><b>Uses:</b> {i.parts.join(", ")}</p>}
      {i.orig && i.orig !== i.title && <small>Original title: {i.orig}</small>}
      <NoteField maxLength={2000} aria-label={`Note for ${i.title}`} placeholder="Add a note: parts, why you liked it…" value={i.note} onSave={(note) => onChange(i.id, { note })} />
      <div className="vf-pick words" role="group" aria-label={`Status of ${i.title}`}>{STATUS.map(([v, l]) => <button type="button" key={v} aria-pressed={i.status === v} onClick={() => onChange(i.id, { status: v })}>{l}</button>)}</div>
      {i.url && i.raw && isPrivate(i.url) && <p className="vf-fine">This looks like a private link, so it wasn't sent anywhere to find its title.</p>}
      <div className="vf-row">{i.url && !isPrivate(i.url) && <Btn icon={Search} onClick={() => onFind(i.url)}>Find its products</Btn>}{isVideo(i) && aiKey && i.look !== 3 && looking.id !== i.id && <Btn icon={Eye} disabled={!!looking.id} onClick={() => onLook(i.id, true)}>Watch for details</Btn>}{i.url && i.raw && i.look > 0 && !isPrivate(i.url) && looking.id !== i.id && <Btn icon={RefreshCw} disabled={!!looking.id} onClick={() => onLook(i.id, false)}>Read it again</Btn>}<Btn icon={Trash2} aria-label={`Delete ${i.title}`} onClick={() => onDelete(i)}>Delete</Btn></div></li>)}</ul>
    {rows.length > most && <Btn onClick={() => setMost(most + IDEAS_SHOWN)}>Show more ({rows.length - most})</Btn>}
    <p className="vf-fine">Ideas stay on this phone and are part of the backup in Settings. About once a day Voltflow shows you one you saved a while ago and haven't finished. To find their titles, links you save are sent to the site itself, Jina Reader or Microlink{aiKey ? `. Gemini turns that text into a title and summary, up to ${AUTO_LOOKS} a day, and can be wrong` : ""}.</p>
  </Sheet>;
}
function ExploreSheet({ compared, saved, lists, ideas, go, onClose }) {
  const tiles = [
    [Lightbulb, 52, "My ideas", ideas ? `${ideas} to build or try` : "Keep projects you find online", { type: "ideas" }],
    [Gift, 325, "Gift finder", "Pick a person and a budget, get ten ideas", { type: "gift" }],
    [Scale, 198, "Compare", compared ? `${compared} picked so far` : "Two or three gadgets side by side", { type: "compare" }],
    [Folder, 44, "My lists", lists ? `${lists} ${lists === 1 ? "list" : "lists"}` : "Sort what you saved", { type: "wishlist", view: "items" }],
    [ShoppingBasket, 158, "Smart basket", saved ? "Your wishlist as orders, shop by shop" : "Save a few gadgets first", { type: "wishlist", view: "shops" }],
    [Sparkles, 268, "Your taste", "See it, and steer the feed", { type: "taste" }],
    [Link2, 18, "From link", "Find what a video or page shows", { type: "link", first: "" }],
    [History, 220, "Recently seen", "Go back to a card you swiped past", { type: "seen" }],
    [Info, 90, "How it works", "The buttons, prices and filters", { type: "help" }],
  ];
  return <Sheet title="Explore" onClose={onClose}>
    <div className="vf-tiles">{tiles.map(([icon, hue, name, hint, next]) => <button type="button" key={name} style={{ "--hue": hue }} onClick={() => go(next)}><Icon as={icon} size={24} /><b>{name}</b><small>{hint}</small></button>)}</div>
  </Sheet>;
}

function GiftSheet({ items, prefs, cost, savedById, onClose, onOpen, onWish }) {
  const [who, setWho] = useState(null), [budget, setBudget] = useState(50), [page, setPage] = useState(0), out = useRef(null);
  const { list, total } = useMemo(() => (who ? giftIdeas(items, who, budget, cost, page) : { list: [], total: 0 }), [items, who, budget, page, prefs]);
  const next = GIFT_BUDGETS.find((b) => b > budget);
  const pick = (set, v) => { set(v); setPage(0); };
  useEffect(() => { if (who && out.current) out.current.scrollIntoView({ block: "start", behavior: "auto" }); }, [who, page]);
  return <Sheet title="Gift finder" onClose={onClose}>
    <h4>Who is it for?</h4>
    <div className="vf-cats">{PEOPLE.map((p, n) => <button type="button" key={p.id} style={{ "--hue": (n * 47 + 20) % 360 }} aria-pressed={who === p.id} onClick={() => pick(setWho, p.id)}><Icon as={PERSON_ICONS[p.id]} />{p.label}</button>)}</div>
    <div ref={out}><h4>How much, at most?</h4></div>
    <div className="vf-pick">{GIFT_BUDGETS.map((b) => <button type="button" key={b} aria-pressed={budget === b} onClick={() => pick(setBudget, b)}>€{b}</button>)}</div>
    {!who && <p className="vf-fine">Choose a person and ten ideas appear here. Prices include the estimated import fees{prefs.includeEuFees ? "" : " only when the landed cost switch is on"}, not shipping.</p>}
    {who && <><h4 role="status">{total ? `${total} ${total === 1 ? "idea" : "ideas"} for a ${PEOPLE.find((p) => p.id === who).label.toLowerCase()} up to €${budget}` : `Nothing fitting up to €${budget}`}</h4>
      <ul className="vf-wish">{list.map((i) => { const saved = savedById.has(i.id); return <li key={i.id}><Thumb item={i} prefs={prefs} onOpen={onOpen} />
        <div><b>{i.name}</b><p><span>{eur(i.priceEur)}</span> <LandedNote item={i} prefs={prefs} /></p><small className="vf-why">{i.merchant}</small></div>
        <button type="button" className={"vf-icon" + (saved ? " saved" : "")} aria-pressed={saved} aria-label={`${saved ? "Remove" : "Save"} ${i.name}`} onClick={() => onWish(i)}><Icon as={Heart} size={19} fill={saved ? "currentColor" : "none"} /></button></li>; })}</ul>
      <div className="vf-row">{total > 10 && <Btn icon={Shuffle} className="main" onClick={() => setPage(page + 1)}>Show others</Btn>}
        {total < 10 && next && <Btn className={total ? "" : "main"} onClick={() => pick(setBudget, next)}>Try up to €{next}</Btn>}</div>
      {list.length > 0 && <p className="vf-fine">Tap a photo to see more. Above €150 from outside the EU, normal duty is extra. Check the delivery time at the shop before a birthday.</p>}</>}
  </Sheet>;
}

function CompareSheet({ list, prefs, wishlist, pool, savedById, onClose, onOpen, onCompare, onWish }) {
  const has = new Set(list.map((i) => i.id)), room = MAX_COMPARE - list.length;
  const ideas = useMemo(() => (list.length && room > 0 ? similarTo(list[0], pool).filter((i) => !has.has(i.id)).slice(0, 4) : []), [list.map((i) => i.id).join(), pool]);
  const mine = wishlist.filter((w) => !has.has(w.id)).slice(0, 8);
  const full = (i) => effectiveMaxPrice(i, prefs.includeEuFees, prefs.vatMode), low = Math.min(...list.map(full));
  const val = (v) => (v && v !== "—" ? v : "Not stated");
  const rows = [
    ["Full cost, est.", (i) => <><strong>{fullPrice(i, prefs)}</strong>{list.length > 1 && full(i) === low && landed(i, prefs.includeEuFees).kind !== "tariff" && <em>Cheapest</em>}</>, () => true],
    ["Shop price", (i) => eur(i.priceEur), () => true],
    ["Ships from", (i) => <>{ORIGINS[i.originZone].label}<small>{ORIGINS[i.originZone].note}</small></>, () => true],
    ["Shop", (i) => <>{i.merchant}{i.rated > 0 && <small>Rated {i.rated}/5</small>}</>, () => true],
    ["On offer", (i) => (saleOf(i) ? `${saleOf(i)}% off` : "No"), (i) => saleOf(i) > 0],
    ["Type", (i) => CATS[i.category].label, () => new Set(list.map((i) => i.category)).size > 1],
    ["Chip or driver", (i) => val(i.specs.chipOrDriver), (i) => i.specs.chipOrDriver !== "—"], ["Connectivity", (i) => val(i.specs.connectivity), (i) => i.specs.connectivity !== "—"],
    ["Features", (i) => val(i.specs.ioOrFeature), (i) => i.specs.ioOrFeature !== "—"], ["Power", (i) => val(i.specs.power), (i) => i.specs.power !== "—"],
    ["In short", (i) => i.hook, () => true], ["Watch out", (i) => i.caveat, () => true],
  ].filter(([, , show]) => list.some(show));
  const add = (title, from) => from.length > 0 && <><h4>{title}</h4><ul className="vf-adds">{from.map((i) => <li key={i.id}><button type="button" onClick={() => onCompare(i)}><span className="vf-thumb"><Visual item={i} photo={i.photo} exportMode={prefs.externalImgMode} /></span><span><b>{clip(i.name, 60)}</b><small>{eur(i.priceEur)}</small></span><Icon as={Plus} /></button></li>)}</ul></>;
  return <Sheet title="Compare" onClose={onClose}>
    {!list.length && <p>Tap <b>Compare</b> on any card, or pick from your wishlist below. You can put two or three side by side.</p>}
    {list.length > 0 && <div className="vf-vs"><table style={{ "--n": list.length }}>
      <thead><tr>{list.map((i) => <th scope="col" key={i.id}><Thumb item={i} prefs={prefs} onOpen={onOpen} /><b>{i.name}</b>
        <span className="vf-vsb"><button type="button" className={"vf-icon" + (savedById.has(i.id) ? " saved" : "")} aria-pressed={savedById.has(i.id)} aria-label={`${savedById.has(i.id) ? "Remove from wishlist:" : "Save"} ${i.name}`} onClick={() => onWish(i)}><Icon as={Heart} size={18} fill={savedById.has(i.id) ? "currentColor" : "none"} /></button><button type="button" className="vf-icon" aria-label={`Take out ${i.name}`} onClick={() => onCompare(i)}><Icon as={X} size={18} /></button></span></th>)}</tr></thead>
      {rows.map(([name, show]) => <tbody key={name}><tr className="cap"><th scope="rowgroup" colSpan={list.length}>{name}</th></tr><tr>{list.map((i) => <td key={i.id}>{show(i)}</td>)}</tr></tbody>)}
      <tbody><tr>{list.map((i) => <td key={i.id}><OutLink className="vf-btn main" href={i.url}>Open shop</OutLink></td>)}</tr></tbody></table></div>}
    {list.length > 0 && <p className="vf-fine">Costs leave out shipping. "Not stated" means the shop's text didn't say.</p>}
    {room > 0 && <>{add(list.length ? "Add from your wishlist" : "From your wishlist", mine)}{add("Similar gadgets", ideas)}</>}
  </Sheet>;
}

function TasteSheet({ taste, extra, setExtra, onClose, onFeed }) {
  const top = Math.max(1, ...taste.cats.map((c) => c[1])), n = new Map(taste.cats), brands = [...new Set([...extra.more, ...taste.brands.slice(0, 10).map((b) => b[0])])].filter((b) => !extra.hidden.includes(b));
  const cold = taste.skippedBrands.filter(([b, c]) => c > 1 && !extra.hidden.includes(b)).slice(0, 6);
  const setCat = (c, v) => setExtra((x) => { const cats = { ...x.cats }; if (v) cats[c] = v; else delete cats[c]; return { cats }; });
  const flip = (b) => setExtra((x) => ({ more: x.more.includes(b) ? x.more.filter((y) => y !== b) : [...x.more, b] }));
  const hide = (b, on) => setExtra((x) => ({ hidden: on ? [...x.hidden, b] : x.hidden.filter((y) => y !== b), more: x.more.filter((y) => y !== b) }));
  const steered = Object.keys(extra.cats).length + extra.more.length + extra.hidden.length;
  const fav = taste.cats[0];
  return <Sheet title="Your taste" onClose={onClose}>
    <p>{taste.saved ? <>You saved <b>{taste.saved}</b> and skipped <b>{taste.skipped}</b>. You like <b>{CATS[fav[0]].label}</b> most, usually around <b>{eur(taste.typical)}</b>.</> : "Save gadgets you like and skip the others, and your taste shows up here. You can already steer the feed below."}</p>
    <h4>What should the feed show?</h4>
    <ul className="vf-steer">{CAT_IDS.map((c) => <li key={c} style={{ "--hue": CATS[c].hue }}><div><b><Icon as={CATS[c].icon} size={16} />{CATS[c].label}</b><small>{n.get(c) || 0} saved</small><i style={{ width: `${((n.get(c) || 0) / top) * 100}%` }} /></div>
      <div className="vf-seg" role="group" aria-label={`Show ${CATS[c].label}`}>{[[-1, "Less"], [0, "Normal"], [1, "More"]].map(([v, l]) => <button type="button" key={v} aria-pressed={(extra.cats[c] || 0) === v} onClick={() => setCat(c, v)}>{l}</button>)}</div></li>)}</ul>
    {brands.length > 0 && <><h4>Brands you save</h4><p className="vf-fine">Tap one to see it earlier in the feed.</p><div className="vf-pick words">{brands.map((b) => <button type="button" key={b} aria-pressed={extra.more.includes(b)} onClick={() => flip(b)}>{extra.more.includes(b) && <Icon as={Check} size={15} />}{b}</button>)}</div></>}
    {cold.length > 0 && <><h4>Brands you often skip</h4><p className="vf-fine">Tap one to hide it completely.</p><div className="vf-pick words">{cold.map(([b, c]) => <button type="button" key={b} aria-label={`Hide ${b}`} onClick={() => hide(b, true)}><Icon as={EyeOff} size={15} />{b}<small>{c} skipped</small></button>)}</div></>}
    {extra.hidden.length > 0 && <><h4>Hidden brands</h4><p className="vf-fine">Tap one to bring it back.</p><div className="vf-pick words">{extra.hidden.map((b) => <button type="button" key={b} aria-label={`Show ${b} again`} onClick={() => hide(b, false)}><Icon as={Plus} size={15} />{b}</button>)}</div></>}
    <div className="vf-row"><Btn className="main" onClick={onFeed}>See my feed</Btn>{steered > 0 && <Btn icon={RefreshCw} onClick={() => setExtra({ cats: {}, more: [], hidden: [] })}>Back to normal</Btn>}</div>
    <p className="vf-fine">Worked out on this phone from your hearts and skips. Nothing is sent anywhere.</p>
  </Sheet>;
}

function NewList({ lists, onAdd, label = "New list" }) {
  const [name, setName] = useState(""), done = (v) => { const n = onAdd(v); if (n) setName(""); };
  const ideas = LIST_IDEAS.filter((x) => !lists.some((l) => l.toLowerCase() === x.toLowerCase())).slice(0, 3);
  return <form className="vf-new" onSubmit={(e) => { e.preventDefault(); if (name.trim()) done(name); }}>
    <div className="vf-find"><input id="vf-list" aria-label={label} placeholder="Name a new list" maxLength={30} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /><Btn type="submit" className="main" disabled={!name.trim()}>Create</Btn></div>
    {!name && ideas.length > 0 && <div className="vf-pick words">{ideas.map((x) => <button type="button" key={x} onClick={() => done(x)}><Icon as={Plus} size={15} />{x}</button>)}</div>}
  </form>;
}
function ListSheet({ item, lists, onPick, onAddList, onClose }) {
  return <Sheet title="Add to a list" onClose={onClose}>
    <p className="vf-src">{item.name}</p>
    {lists.length > 0 && <div className="vf-cats">{lists.map((l) => <button type="button" key={l} aria-pressed={item.list === l} onClick={() => onPick(item.list === l ? "" : l)}><Icon as={item.list === l ? Check : Folder} />{l}</button>)}</div>}
    <h4>{lists.length ? "Or make a new one" : "Make your first list"}</h4>
    <NewList lists={lists} onAdd={(v) => { const n = onAddList(v); if (n) onPick(n); return n; }} />
  </Sheet>;
}

function Basket({ list, prefs, extra, setExtra, pool, onOpen, onShop }) {
  const b = basketOf(list, extra.shipping, { on: prefs.includeEuFees, duty: DUTY_EUR, handling: HANDLING_EUR, vat: VAT_IT, limit: EU_LIMIT });
  const setShip = (name, v) => setExtra((x) => { const shipping = { ...x.shipping }, n = parseFloat(String(v).replace(",", ".")); if (Number.isFinite(n) && n >= 0 && n < 1000) shipping[name] = n; else delete shipping[name]; return { shipping }; });
  const many = b.shops.filter((s) => s.items.length > 1 || b.shops.length === 1).map((s) => s.name), saved = new Set(list.map((i) => i.id));
  /* A gadget that is alone in its order may have a close match at a shop that already gets an order. */
  const swap = useMemo(() => new Map(b.shops.filter((s) => s.items.length === 1 && many.length && !many.includes(s.name)).map((s) => { const i = s.items[0], near = pool.filter((x) => x.category === i.category && many.includes(x.merchant) && !saved.has(x.id) && x.priceEur < i.priceEur * 1.4 && x.priceEur > i.priceEur * 0.5); return [s.name, near.length ? similarTo(i, near)[0] : null]; })), [list, pool]);
  return <>
    <div className="vf-sum"><div><small>{b.shops.length} {b.shops.length === 1 ? "order" : "orders"}, {list.length} {list.length === 1 ? "gadget" : "gadgets"}</small><strong>{eur(b.goods)}</strong></div>
      {b.high > 0 && <div><small>Import fees, est.</small><strong className="amb">{span(b.low, b.high)}</strong></div>}
      <div><small>Shipping{b.unknown ? `, ${b.unknown} to fill in` : ""}</small><strong>{b.unknown === b.shops.length ? "€ ?" : eur(b.ship)}</strong></div></div>
    <p className="vf-fine">Everything from one shop travels in one order, so you pay that shop's shipping once. Look up its cost to Italy at checkout, type it here and the totals follow.</p>
    {b.shops.map((s) => { const total = s.goods + (s.ship || 0), near = swap.get(s.name); return <section className="vf-order" key={s.name} aria-label={`Order from ${s.name}`}>
      <header><div><b>{s.name}</b><small>{ORIGINS[s.zone].label}, {s.items.length} {s.items.length === 1 ? "gadget" : "gadgets"}</small></div><strong>{s.high > 0 ? span(total + s.low, total + s.high) : eur(total)}</strong></header>
      <ul>{s.items.map((i) => <li key={i.id}><Thumb item={i} prefs={prefs} onOpen={onOpen} /><span>{i.name}</span><OutLink href={i.url}>{eur(i.priceEur)}</OutLink></li>)}</ul>
      <label className="vf-field">Shipping<span><i>€</i><input type="text" inputMode="decimal" aria-label={`Shipping from ${s.name}`} placeholder="?" defaultValue={s.ship === null ? "" : String(s.ship)} onChange={(e) => setShip(s.name, e.target.value)} /></span></label>
      {s.items.length > 1 && s.ship > 0 && <p className="vf-tip"><Icon as={Check} size={16} />Together you pay {eur(s.ship)} shipping once, not {s.items.length} times.</p>}
      {s.over && <p className="vf-tip warn"><Icon as={AlertCircle} size={16} />This order is over €150, so 22% VAT is added instead of the flat fee. Normal customs duty also applies and isn't in the total.</p>}
      {near && <div className="vf-tip"><Icon as={Package} size={16} /><span>You already order from {near.merchant}, and it has something similar: <button type="button" onClick={() => onOpen(near)}>{clip(near.name, 60)}, {eur(near.priceEur)}</button></span></div>}
      <div className="vf-row"><Btn icon={Plus} onClick={() => onShop(s.name)}>More from {s.name}</Btn></div>
    </section>; })}
  </>;
}

const readText = (f, done, toast) => { if (f.size > 40e6) { toast("That file is too big to come from Voltflow."); return; } const fr = new FileReader(); fr.onload = () => done(String(fr.result)); fr.onerror = () => toast("That file couldn't be read."); fr.readAsText(f); };
function WishSheet({ list: all, gone, lists, start, prefs, extra, setExtra, pool, onClose, onOpen, onDelete, onNote, onImport, toast, onCompare, onPickList, onSetList, onAddList, onRename, onRemove, onShop }) {
  const [view, setView] = useState(start.view || "items"), [picked, setPicked] = useState(null), [making, setMaking] = useState(false), [naming, setNaming] = useState(null);
  const name = lists.includes(picked) ? picked : null, list = name ? all.filter((i) => i.list === name) : all, others = name ? all.filter((i) => i.list !== name) : [];
  const sum = list.reduce((a, i) => { const l = landed(i, prefs.includeEuFees); return { b: a.b + i.priceEur, lo: a.lo + l.low, hi: a.hi + l.high, t: a.t || l.kind === "tariff" }; }, { b: 0, lo: 0, hi: 0, t: false });
  const json = () => JSON.stringify({ app: "voltflow", version: 1, exportedAt: new Date().toISOString(), items: list }, null, 2);
  const save = async (name, text, mime) => { try { await saveFile(name, text, mime); } catch { toast("The file wasn't saved. Try Copy JSON instead."); } };
  const read = (f) => readText(f, onImport, toast);
  const choose = (l) => { setPicked(l); setMaking(false); setNaming(null); };
  return <Sheet title={`Wishlist (${all.length})`} onClose={onClose}>
    {all.length > 0 && <>
      <div className="vf-seg wide" role="group" aria-label="View">{[["items", "Gadgets"], ["shops", "Orders by shop"]].map(([v, l]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>)}</div>
      <div className="vf-tabs" role="group" aria-label="Lists"><button type="button" aria-pressed={!name && !making} onClick={() => choose(null)}>All <small>{all.length}</small></button>
        {lists.map((l) => <button type="button" key={l} aria-pressed={name === l && !making} onClick={() => choose(l)}>{l} <small>{all.filter((i) => i.list === l).length}</small></button>)}
        <button type="button" aria-pressed={making} onClick={() => setMaking(!making)}><Icon as={Plus} size={15} />New list</button></div>
      {making && <NewList lists={lists} onAdd={(v) => { const n = onAddList(v); if (n) choose(n); return n; }} />}
      {name && !making && (naming === null ? <div className="vf-row"><Btn icon={Pencil} onClick={() => setNaming(name)}>Rename</Btn><Btn icon={Trash2} onClick={() => { onRemove(name); choose(null); }}>Delete list</Btn></div>
        : <form className="vf-find" onSubmit={(e) => { e.preventDefault(); setPicked(onRename(name, naming)); setNaming(null); }}><input aria-label="New name for this list" maxLength={30} value={naming} onChange={(e) => setNaming(e.target.value)} /><Btn type="submit" className="main" disabled={!naming.trim()}>Save</Btn></form>)}</>}
    {list.length > 0 && view === "items" && <div className="vf-sum"><div><small>Base total</small><strong>{eur(sum.b)}</strong></div><div><small>Landed total, est.</small><strong className={sum.hi > sum.b ? "amb" : ""}>{sum.hi > sum.b ? span(sum.lo, sum.hi) : eur(sum.b)}</strong></div></div>}
    {sum.t && view === "items" && <p className="vf-fine">For an item over €150 from outside the EU, 22% VAT is included, but not the normal customs tariff.</p>}
    {!all.length && <p className="vf-empty">Nothing saved yet. Tap the heart on a card and it will wait for you here, ready to sort into lists and orders.</p>}
    {all.length > 0 && !list.length && <p className="vf-empty">{name} is empty. Tap a gadget below to put it here.</p>}
    {view === "shops" && list.length > 0 && <Basket key={name || ""} list={list} prefs={prefs} extra={extra} setExtra={setExtra} pool={pool} onOpen={onOpen} onShop={onShop} />}
    {view === "items" && <ul className="vf-wish">{list.map((i) => { const over = prefs.maxPrice !== null && effectiveMaxPrice(i, prefs.includeEuFees, prefs.vatMode) > prefs.maxPrice, on = extra.compare.includes(i.id); return <li key={i.id}>
      <Thumb item={i} prefs={prefs} onOpen={onOpen} />
      <div><b>{i.name}</b><p><span>{eur(i.priceEur)}</span> <LandedNote item={i} prefs={prefs} />{over && <em>Over Budget</em>}</p>
        {i.priceEur !== i.savedPrice && <p className={i.priceEur < i.savedPrice ? "vf-down" : "vf-up"}>{i.priceEur < i.savedPrice ? "Down" : "Up"} {eur(Math.abs(i.savedPrice - i.priceEur))} since you saved it</p>}
        {gone(i) && <p className="vf-up">No longer in the shop's list. It may be sold out.</p>}
        <OutLink href={i.url}>{i.merchant}</OutLink>
        <div className="vf-acts"><button type="button" aria-label={i.list ? `List of ${i.name}: ${i.list}` : `Add ${i.name} to a list`} onClick={() => onPickList(i.id)}><Icon as={Folder} size={15} />{i.list || "Add to list"}</button><button type="button" aria-pressed={on} aria-label={`Compare ${i.name}`} onClick={() => onCompare(i)}><Icon as={on ? Check : Scale} size={15} />Compare</button></div>
        <textarea rows="1" aria-label={`Note for ${i.name}`} placeholder="Add a note" maxLength={1000} value={i.note} onChange={(e) => onNote(i.id, e.target.value)} /></div>
      <button type="button" className="vf-icon" aria-label={`Delete ${i.name}`} onClick={() => onDelete(i)}><Icon as={Trash2} size={18} /></button></li>; })}</ul>}
    {name && !making && view === "items" && others.length > 0 && <><h4>Add to {name}</h4><ul className="vf-adds">{others.map((i) => <li key={i.id}><button type="button" onClick={() => onSetList([i.id], name)}><span className="vf-thumb"><Visual item={i} photo={i.photo} exportMode={prefs.externalImgMode} /></span><span><b>{clip(i.name, 60)}</b><small>{i.list ? `Now in ${i.list}` : eur(i.priceEur)}</small></span><Icon as={Plus} /></button></li>)}</ul></>}
    {view === "items" && <div className="vf-row">{list.length > 0 && <><Btn icon={Download} onClick={() => save("voltflow-wishlist.json", json(), "application/json")}>Export JSON</Btn>
      <Btn icon={Download} onClick={() => save("voltflow-wishlist.csv", toCsv(list, prefs.includeEuFees), "text/csv;charset=utf-8")}>Export CSV</Btn>
      <Btn onClick={async () => toast((await copyText(json())) ? "Wishlist JSON copied" : "Copying is blocked here")}>Copy JSON</Btn></>}
      <label className="vf-btn"><Icon as={Upload} size={17} />Import JSON<input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) read(f); }} /></label></div>}
  </Sheet>;
}

/* Shops added by "Find a shop for it". */
function FoundShops({ hasKey, onForget }) {
  const [list, setList] = useState(null), [going, setGoing] = useState("");
  useEffect(() => { fetchFound().then((f) => setList(f.shops)).catch(() => {}); }, []);
  if (!list || !list.length) return null;
  return <><h4>Shops you added</h4><ul className="vf-links">{list.map((s) => <li key={s.host}><OutLink href={"https://" + String(s.host).replace(/[^a-z0-9.-]/gi, "")}>{String(s.name)}</OutLink><small>{s.feed ? "All its tech products" : `${(s.pages || []).length} ${(s.pages || []).length === 1 ? "product" : "products"}`}, added {String(s.added)}</small>
    {hasKey && <Btn icon={Trash2} disabled={!!going} onClick={async () => { setGoing(s.host); const f = await onForget(s.host); setGoing(""); if (f) setList(f.shops); }}>{going === s.host ? "Removing…" : "Remove"}</Btn>}</li>)}</ul></>;
}
function SettingsSheet({ onForget, prefs, setPref, hasKey, onSetup, storage, catalog, seenCount, install, update, onReset, onRefresh, onBackup, onRestore, onWipe, onHelp, toast, onClose }) {
  const [sure, setSure] = useState(false), [build, setBuild] = useState("");
  useEffect(() => { try { caches.keys().then((k) => setBuild((k.filter((x) => x.startsWith("voltflow-shell-")).pop() || "").slice(15, 22))).catch(() => {}); } catch { /* no caches here */ } }, []);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return <Sheet title="Settings" onClose={onClose}>
    {update && <div className="vf-install"><b>A new version is ready</b><Btn icon={RefreshCw} className="main" onClick={() => window.location.reload()}>Update Voltflow</Btn></div>}
    {!isInstalled() && <div className="vf-install"><b>Put Voltflow on your home screen</b>
      {install ? <Btn icon={Download} className="main" onClick={install}>Install app</Btn> : <p>{ios ? "In Safari, tap Share, then Add to Home Screen." : "In your browser's menu, choose Install app or Add to Home screen."}</p>}</div>}
    <Toggle on={prefs.externalImgMode} onChange={(v) => setPref({ externalImgMode: v })} label="Shop photos" hint="Loaded from the shops' image server. Off shows drawings only and uses less data." />
    <Toggle on={prefs.vatMode === "duty"} onChange={(v) => setPref({ vatMode: v ? "duty" : "full" })} label={`Use the +€${UPLIFT_LOW.toFixed(2)} fee figure`} hint={`Charges VAT on the €3 duty only. Off uses the cautious +€${UPLIFT_HIGH.toFixed(2)}.`} />
    <AutoToggle prefs={prefs} setPref={setPref} hasKey={hasKey} onSetup={onSetup} />
    <h4>Catalog</h4>
    {catalog ? <table><tbody>{Object.entries(catalog.shops).map(([n, s]) => <tr key={n}><th scope="row">{n}</th><td>{s.count} gadgets, {ago(s.checkedAt)}</td></tr>)}<tr><th scope="row">Exchange rates</th><td>European Central Bank, {catalog.ratesDate}</td></tr></tbody></table> : <p className="vf-fine">Not loaded yet.</p>}
    <div className="vf-row"><Btn icon={RefreshCw} onClick={onRefresh}>Check for updates</Btn><Btn icon={Trash2} onClick={onReset}>Reset seen and skipped ({seenCount})</Btn></div>
    <FoundShops hasKey={hasKey} onForget={onForget} />
    <h4>Backup</h4>
    <p className="vf-fine">One file with your wishlist, ideas, lists, notes, photos, settings and what you've seen. Use it to move to a new phone. It doesn't include the GitHub or Gemini key.</p>
    <div className="vf-row"><Btn icon={Download} onClick={onBackup}>Save a backup</Btn><label className="vf-btn"><Icon as={Upload} size={17} />Restore a backup<input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) readText(f, onRestore, toast); }} /></label></div>
    <h4>Your data</h4>
    <p className="vf-fine">{{ loading: "Loading your saved items.", ready: "Your wishlist, ideas, notes and settings stay on this phone.", memory: "This browser blocks storage, so changes last only until you close the app.", error: "The last save failed. Export your wishlist to keep a copy." }[storage]} There is no tracking. Google Gemini, an AI service, is used only if you add your own key in Find from a link; it gets the YouTube link, title and description, or the product you want a shop for. Search now uses a GitHub key only if you add one; it is never exported and goes only to GitHub. Find from a link asks YouTube for a video's title, and Jina Reader for the text behind the link, so both see that link. Removing the app deletes your data, so save a backup now and then.</p>
    {!sure ? <Btn icon={Trash2} onClick={() => setSure(true)}>Delete all my data</Btn> : <div className="vf-install danger" role="alert"><b>Delete your wishlist, ideas, lists, notes, settings and saved keys from this phone?</b><p>This can't be undone. Save a backup first if you may want them back.</p><div className="vf-row"><Btn icon={Trash2} onClick={onWipe}>Yes, delete everything</Btn><Btn onClick={() => setSure(false)}>Keep my data</Btn></div></div>}
    <Btn icon={Info} onClick={onHelp}>How Voltflow works</Btn>
    {build && <p className="vf-fine">Version {build}</p>}
  </Sheet>;
}
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

/* What was swiped past, newest first, and what was skipped. */
function SeenSheet({ recent, hidden, prefs, savedById, onClose, onOpen, onWish, onRestore }) {
  const [view, setView] = useState("recent"), [list] = useState(recent), rows = view === "recent" ? list : hidden;
  return <Sheet title="Recently seen" onClose={onClose}>
    <div className="vf-seg wide" role="group" aria-label="View">{[["recent", "Swiped past"], ["hidden", `Skipped (${hidden.length})`]].map(([v, l]) => <button type="button" key={v} aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>)}</div>
    {!rows.length && <p className="vf-empty">{view === "recent" ? "Cards you swipe past are kept here, so you can go back to them." : "Gadgets you skip are kept here, in case you change your mind."}</p>}
    <ul className="vf-wish">{rows.map((i) => { const saved = savedById.has(i.id); return <li key={i.id}><Thumb item={i} prefs={prefs} onOpen={onOpen} />
      <div><b>{i.name}</b><p><span>{eur(i.priceEur)}</span> <LandedNote item={i} prefs={prefs} /></p><OutLink href={i.url}>{i.merchant}</OutLink></div>
      {view === "recent" ? <button type="button" className={"vf-icon" + (saved ? " saved" : "")} aria-pressed={saved} aria-label={saved ? `Remove ${i.name} from wishlist` : `Save ${i.name}`} onClick={() => onWish(i)}><Icon as={Heart} size={18} fill={saved ? "currentColor" : "none"} /></button>
        : <button type="button" className="vf-icon" aria-label={`Show ${i.name} again`} onClick={() => onRestore(i)}><Icon as={Undo2} size={18} /></button>}</li>; })}</ul>
  </Sheet>;
}
const HELP = [
  [ChevronUp, "Swipe", "Swipe up for the next gadget and down to go back. New ones come first, and it never runs out."],
  [Heart, "Save", "Tap the heart, or double tap the picture. Your wishlist tells you when a price drops or a gadget leaves the shop's list."],
  [X, "Skip", "Hides a gadget and shows fewer like it. Undo it from Explore, Recently seen."],
  [Sliders, "Budget", "The green button at the top sets the most you want to pay, with Italian import costs counted in."],
  [Filter, "Categories and filters", "Pick what you want to see: one category, no import fees, on sale or new in shop."],
  [Globe, "Landed price", "For shops outside the EU, the yellow price is an estimate of what you pay in total. Shipping is extra, and the shop's page has the final price."],
  [Lightbulb, "My ideas", "Share a link to Voltflow from any app and it is kept here, with your notes. Old ideas come back now and then."],
  [Link2, "From link", "Paste a video or page link to find the gadgets it mentions. Shared links have the same button in My ideas."],
  [Scale, "Compare", "Pick two or three gadgets to see them side by side."],
  [RefreshCw, "New gadgets", "Set up the search in Settings once, and the shops are searched when you open the app."],
  [Download, "Keep a copy", "Everything is stored only on this phone. Save a backup from Settings now and then."],
];
const HelpSheet = ({ onClose }) => <Sheet title="How Voltflow works" onClose={onClose}><ul className="vf-help">{HELP.map(([icon, t, d]) => <li key={t}><Icon as={icon} size={22} /><div><b>{t}</b><p>{d}</p></div></li>)}</ul><Btn className="main" onClick={onClose}>Got it</Btn></Sheet>;

/* The feed can hold one gadget several times once it loops: `slot` tells those copies apart. */
const slotOf = (i) => i.slot || i.id;
const stackOf = (s) => (s ? [...stackOf(s.back), s] : []);
const depthOf = (s) => (s ? 1 + depthOf(s.back) : 0);
const LOOP_MIN = 2;   // a single item, and searches, end instead of looping
const fitsBudget = (i, p) => p.maxPrice === null || effectiveMaxPrice(i, p.includeEuFees, p.vatMode) <= p.maxPrice;
const isFresh = (i) => { const d = daysOld(i.launched); return d !== null && d <= NEW_DAYS; };
const kindsOn = (p) => p.earKinds.length > 0 && p.selectedCategories.includes("audio");   // types of earphones only count while Earphones is picked
const passes = (i, p) => (!p.euOnly || i.originZone !== "non_eu") && (!p.saleOnly || saleOf(i) > 0) && (!p.newOnly || isFresh(i)) && (!kindsOn(p) || i.category !== "audio" || p.earKinds.includes(earKind(i)));
const filtersOn = (p) => p.euOnly + p.saleOnly + p.newOnly + kindsOn(p);
const inPicked = (i, p) => (!p.selectedCategories.length || p.selectedCategories.includes(i.category)) && passes(i, p);

/* Feed order: 0 new and within budget, 1 new but above budget (marked, cheapest range first), 3 seen on an earlier visit, 4 repeats.
   Only the picked categories count: a category never hands over to another one. */
const groupOf = (i, p) => (i.slot ? 4 : i.pin !== undefined ? i.pin : !inPicked(i, p) ? -1 : fitsBudget(i, p) ? (i.old ? 3 : 0) : p.stretch && !i.old ? 1 : -1);
const tierOf = (i, p) => { if (i.tier !== undefined) return i.tier; const v = effectiveMaxPrice(i, p.includeEuFees, p.vatMode), n = PRESETS.findIndex((x) => v <= x); return n < 0 ? PRESETS.length : n; };

/* ───────────── App ───────────── */
export default function VoltFlow() {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [feed, setFeed] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [seen, setSeen] = useState({ keys: [], dismissed: [], tags: [] });
  const [extra, setExtraRaw] = useState(DEFAULT_EXTRA);
  const [active, setActive] = useState(0);
  const [cardH, setCardH] = useState(0);
  const [sheet, setSheet] = useState(null);            // {type, item?}
  const [toastMsg, setToast] = useState(null);
  const [storage, setStorage] = useState("loading");
  const [catalog, setCatalog] = useState(null);
  const [loadState, setLoadState] = useState("loading"); // loading | ready | failed
  const [query, setQueryRaw] = useState("");
  const [salt, setSalt] = useState(() => new Date().toDateString());
  const [install, setInstall] = useState(null);

  const scroller = useRef(null), mainRef = useRef(null);
  const activeId = useRef(null), lastLoad = useRef(0), gotAt = useRef(0), loops = useRef({ made: 0, told: 0 }), placed = useRef(0), goTop = useRef(null), toldMore = useRef("");
  const baseline = useRef({}), writable = useRef({}), touched = useRef(false), touchedExtra = useRef(false), timers = useRef({}), pending = useRef({});
  const latest = useRef({});

  /* Feed derivation: budget and categories are applied here to every card. Pricier ones come only after the rest, marked. */
  const dismissed = useMemo(() => new Set(seen.dismissed), [seen.dismissed]);
  const { visible, over, counts, fitCount } = useMemo(() => {
    const groups = [[], [], [], [], []], ov = [], cnt = {}, q = words(query); let own = 0;
    for (const it of feed) {
      if (dismissed.has(it.id) || (it.slot && q.length)) continue;
      if (q.length) { const h = haystack(it); if (!q.every((w) => h.includes(w))) continue; }
      const fits = fitsBudget(it, prefs);
      if (fits && !it.slot && passes(it, prefs)) cnt[it.category] = (cnt[it.category] || 0) + 1;
      if (fits && inPicked(it, prefs) && !it.slot) own++;
      const g = q.length ? 0 : groupOf(it, prefs);
      if ((fits || (!q.length && (g === 1 || g === 4))) && g >= 0 && inPicked(it, prefs)) groups[g].push(it);
      if (!fits && !it.slot && inPicked(it, prefs)) ov.push(effectiveMaxPrice(it, prefs.includeEuFees, prefs.vatMode));
    }
    const [fresh, above, , old, again] = groups, tiers = new Map(above.map((i) => [i, tierOf(i, prefs)]));
    const vis = [...fresh, ...above.sort((a, b) => tiers.get(a) - tiers.get(b)), ...old, ...again];
    return { visible: vis, over: ov, counts: cnt, fitCount: own };
  }, [feed, dismissed, prefs, query]);
  const savedById = useMemo(() => new Map(wishlist.map((w) => [w.id, w])), [wishlist]);
  const raiseTo = useMemo(() => { if (!over.length) return null; const m = Math.min(...over); return PRESETS.find((p) => p >= m) || Math.ceil(m); }, [over]);
  const byId = useMemo(() => new Map([...(catalog ? catalog.items : []), ...wishlist].map((i) => [i.id, i])), [catalog, wishlist]);
  latest.current = { prefs, feed, seen, visible, active, wishlist, savedById, sheet, dismissed, extra, compared: extra.compare.map((id) => byId.get(id)).filter(Boolean), lists: [...new Set([...extra.lists, ...wishlist.map((w) => w.list).filter(Boolean)])] };
  /* Everything the feed may show: hidden brands are left out here. */
  const hiddenKey = extra.hidden.join("|"), tasteKey = JSON.stringify([extra.cats, extra.more, extra.hidden]);
  const pool = useMemo(() => { const h = new Set(extra.hidden); return !catalog ? [] : h.size ? catalog.items.filter((i) => !h.has(i.brand)) : catalog.items; }, [catalog, hiddenKey]);
  const { lists, compared } = latest.current;
  const listed = useMemo(() => new Set(catalog ? catalog.items.map((i) => i.id) : []), [catalog]);
  const gone = (i) => !!catalog && !!catalog.shops[i.merchant] && !listed.has(i.id);
  const setExtra = useCallback((p) => { touchedExtra.current = true; setExtraRaw((c) => ({ ...c, ...(typeof p === "function" ? p(c) : p) })); }, []);

  const toast = useCallback((msg, action) => setToast({ msg, action, id: Date.now() + Math.random() }), []);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToast(null), toastMsg.ms || 5000); return () => clearTimeout(t); }, [toastMsg]);
  /* Messages nobody asked for wait until the current one is gone. */
  const waiting = useRef([]), talking = useRef(false);
  const later = useCallback((msg, action, ms = 7000) => { const m = { msg, action, ms, id: Date.now() + Math.random() }; if (talking.current || latest.current.sheet) waiting.current.push(m); else { talking.current = true; setToast(m); } }, []);
  /* Messages nobody asked for, like the welcome, wait while a sheet is open: they would cover its buttons. */
  useEffect(() => { talking.current = !!toastMsg; if (!toastMsg && waiting.current.length && !sheet) { talking.current = true; setToast(waiting.current.shift()); } }, [toastMsg, !sheet]);
  useLayoutEffect(() => { if (sheet) setToast((t) => (t && t.ms ? null : t)); }, [!sheet]);
  const setPref = useCallback((p) => {
    touched.current = true;
    setPrefs((c) => ({ ...c, ...p }));
  }, []);

  /* Storage: load once, merge with anything done meanwhile, then save on change. */
  useEffect(() => {
    let dead = false;
    (async () => {
      const [p, w, s, x] = await Promise.all([loadKey(KEYS.prefs), loadKey(KEYS.wishlist), loadKey(KEYS.seen), loadKey(KEYS.extra)]);
      if (dead) return;
      const vp = validatePrefs(p.value);
      if (vp && !touched.current) setPrefs(vp);
      const vx = validateExtra(x.value);
      if (!touchedExtra.current) setExtraRaw(vx);
      const vw = (Array.isArray(w.value) ? w.value : []).map(validateSaved).filter(Boolean);
      setWishlist((cur) => [...cur, ...vw.filter((x) => !cur.some((c) => c.id === x.id))]);
      stored.current = vw;
      const sv = { keys: strings((s.value || {}).keys), dismissed: strings((s.value || {}).dismissed), tags: strings((s.value || {}).tags) };
      baseline.current = { [KEYS.prefs]: JSON.stringify(vp || DEFAULT_PREFS), [KEYS.wishlist]: JSON.stringify(vw), [KEYS.seen]: JSON.stringify(sv), [KEYS.extra]: JSON.stringify(vx) };
      setSeen((cur) => ({ keys: [...new Set([...sv.keys, ...cur.keys])].slice(-MAX_SEEN), dismissed: [...new Set([...sv.dismissed, ...cur.dismissed])].slice(-MAX_SEEN), tags: [...sv.tags, ...cur.tags].slice(-60) }));
      writable.current = { [KEYS.prefs]: p.ok, [KEYS.wishlist]: w.ok, [KEYS.seen]: s.ok, [KEYS.extra]: x.ok };
      setStorage(p.ok && w.ok && s.ok && x.ok ? "ready" : "memory");
    })();
    return () => { dead = true; };
  }, []);
  /* Cards swiped past but not yet part of `seen`. */
  const noted = useRef(new Set()), noteTimer = useRef(0);
  const withNoted = useCallback((s) => {
    const had = new Set(s.keys), add = [...noted.current].filter((x) => !had.has(x));
    return add.length ? { ...s, keys: [...s.keys, ...add].slice(-MAX_SEEN) } : s;
  }, []);
  const stored = useRef([]), tabs = useRef(null);   // the wishlist as last stored, by this tab or another
  const flush = useCallback((key) => {
    clearTimeout(timers.current[key]);
    if (key === KEYS.seen && writable.current[key]) {   // closing mid-swipe: include what was just passed
      const v = withNoted(pending.current[key] || latest.current.seen);
      if (v !== latest.current.seen) { pending.current[key] = v; baseline.current[key] = JSON.stringify(v); }
    }
    if (!(key in pending.current)) return;
    const v = pending.current[key]; delete pending.current[key];
    if (key === KEYS.wishlist) { const c = changesIn(stored.current, v); stored.current = v; if (tabs.current && c.add.length + c.edit.length + c.gone.length) { try { tabs.current.postMessage(c); } catch { /* only this tab */ } } }
    saveKey(key, v).then((ok) => setStorage((s) => (ok ? (s === "error" ? "ready" : s) : "error")));
  }, []);
  const persist = useCallback((key, value) => {
    const text = JSON.stringify(value);
    if (!writable.current[key] || baseline.current[key] === text) return;   // nothing new to write
    baseline.current[key] = text;
    pending.current[key] = value;
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => flush(key), 500);
  }, [flush]);
  useEffect(() => persist(KEYS.prefs, prefs), [prefs, storage === "loading", persist]);
  useEffect(() => persist(KEYS.wishlist, wishlist), [wishlist, storage === "loading", persist]);
  useEffect(() => persist(KEYS.extra, extra), [extra, storage === "loading", persist]);
  useEffect(() => persist(KEYS.seen, seen), [seen, storage === "loading", persist]);
  /* Voltflow open in another tab: take over what it saved, so neither tab overwrites the other. */
  const adopt = useCallback((key, value) => {
    if (!writable.current[key]) return; const busy = key in pending.current, base = (v) => { if (!busy) baseline.current[key] = JSON.stringify(v); };
    if (key === KEYS.wishlist) return;   // its changes come one by one, below
    else if (key === KEYS.seen && busy && value) setSeen((c) => ({ keys: [...new Set([...strings(value.keys), ...c.keys])].slice(-MAX_SEEN), dismissed: [...new Set([...strings(value.dismissed), ...c.dismissed])].slice(-MAX_SEEN), tags: c.tags }));
    else if (busy || !value) return;
    else if (key === KEYS.extra) { const v = validateExtra(value); base(v); setExtraRaw(v); }
    else if (key === KEYS.prefs) { const v = validatePrefs(value); if (v) { base(v); setPrefs(v); } }
    else if (key === KEYS.seen) { const v = { keys: strings(value.keys), dismissed: strings(value.dismissed), tags: strings(value.tags) }; base(v); setSeen(v); }
  }, []);
  /* Each tab tells the others exactly what it changed in the wishlist. Whole lists can't be compared: tabs don't see each other's storage at once. */
  useEffect(() => {
    if (storage === "loading" || typeof BroadcastChannel === "undefined") return;
    const ch = tabs.current = new BroadcastChannel("voltflow-wishlist");
    ch.onmessage = ({ data }) => { if (!data || !writable.current[KEYS.wishlist]) return; const c = { add: savedIn(data.add), edit: savedIn(data.edit), gone: strings(data.gone) }; stored.current = applyChanges(stored.current, c); setWishlist((cur) => applyChanges(cur, c)); };
    return () => { ch.close(); tabs.current = null; };
  }, [storage === "loading"]);
  useEffect(() => {
    const onOther = (e) => {
      if (e.storageArea !== localStorage || !e.key) return;
      if (e.key === KEYS.wishlist && e.newValue === null) { pending.current = {}; writable.current = {}; window.location.reload(); return; }   // all data was deleted there
      let v = null; try { v = JSON.parse(localStorage.getItem(e.key)); } catch { return; }   // what is stored now, which may be newer than the message
      if (e.key === KEYS.ideas || e.key === KEYS.nudge) return; else if (e.key === KEYS.gemini) setAiKey(readAiKey(v || "")); else if (e.key === KEYS.github) setGhKey(readKey(v || "")); else adopt(e.key, v);
    };
    window.addEventListener("storage", onOther); return () => window.removeEventListener("storage", onOther);
  }, [adopt]);
  useEffect(() => { if (storage === "error") toast("Saving failed. Export your wishlist to keep a copy."); }, [storage, toast]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") Object.values(KEYS).forEach(flush); };
    const onLeave = () => Object.values(KEYS).forEach(flush);
    document.addEventListener("visibilitychange", onHide); window.addEventListener("pagehide", onLeave);
    return () => { document.removeEventListener("visibilitychange", onHide); window.removeEventListener("pagehide", onLeave); Object.values(timers.current).forEach(clearTimeout); };
  }, [flush]);

  /* Scrolling */
  useEffect(() => {
    const el = scroller.current;
    const measure = () => setCardH(el.clientHeight - 64);
    measure();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const setIndex = useCallback((i) => { const v = latest.current.visible; activeId.current = v[i] ? slotOf(v[i]) : null; setActive(i); }, []);
  const onScroll = useCallback(() => {
    const el = scroller.current, h = el.clientHeight - 64;
    if (h <= 0) return;
    const i = Math.min(latest.current.visible.length, Math.max(0, Math.round(el.scrollTop / h)));
    if (i !== latest.current.active) setIndex(i);
  }, [setIndex]);
  /* Keep the current card in place when the list changes around it. */
  const order = useMemo(() => visible.map(slotOf).join("|"), [visible]);
  useLayoutEffect(() => {
    if (!cardH) return;
    let i = activeId.current ? visible.findIndex((v) => slotOf(v) === activeId.current) : -1;
    if (goTop.current) { i = 0; if (feed === goTop.current) goTop.current = null; }   // a rebuilt feed starts at its first card
    if (i < 0) i = Math.min(latest.current.active, visible.length);
    const still = i === latest.current.active && placed.current === cardH;
    placed.current = cardH; setIndex(i);
    const el = scroller.current;
    if (still && Math.abs(el.scrollTop - i * cardH) < cardH) return;   // cards were only added further down: leave a swipe in progress alone
    if (Math.abs(el.scrollTop - i * cardH) > 1) el.scrollTo({ top: i * cardH, behavior: "auto" });
  }, [order, feed, cardH, setIndex]);
  const move = useCallback((d) => {
    const el = scroller.current, h = el.clientHeight - 64;
    const i = Math.min(latest.current.visible.length, Math.max(0, latest.current.active + d));
    const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: i * h, behavior: calm ? "auto" : "smooth" });
  }, []);

  /* Actions */
  const wish = useCallback((item) => {
    const had = latest.current.savedById.get(item.id);
    if (had) { setWishlist((w) => w.filter((x) => x.id !== item.id)); toast("Removed from wishlist", { label: "Undo", run: () => setWishlist((w) => (w.some((x) => x.id === had.id) ? w : [had, ...w])) }); }
    else {
      setWishlist((w) => [{ ...item, slot: undefined, round: undefined, old: undefined, pin: undefined, tier: undefined, savedPrice: item.priceEur, savedAt: Date.now(), note: "", list: "", photo: null }, ...w]);
      if (latest.current.lists.length) toast("Saved to your wishlist", { label: "Add to a list", run: () => push({ type: "list", id: item.id }) });
    }
  }, [toast]);
  /* A sheet opened from another sheet remembers it, so closing goes one step back. */
  const push = useCallback((next) => setSheet((s) => ({ ...next, back: s })), []);
  const compare = useCallback((item) => {
    const c = latest.current.compared, on = c.some((i) => i.id === item.id), open = { label: "Compare now", run: () => push({ type: "compare" }) };
    if (!on && c.length >= MAX_COMPARE) { toast("You can compare three at a time.", open); return; }
    setExtra({ compare: on ? c.filter((i) => i.id !== item.id).map((i) => i.id) : [...c.map((i) => i.id), item.id] });
    if (latest.current.sheet && latest.current.sheet.type === "compare") { setToast(null); return; }   // the table itself shows the change
    if (on) toast("Taken out of the comparison");
    else if (c.length) toast(`${c.length + 1} gadgets ready to compare`, open);
    else toast("Added. Pick one or two more to compare.");
  }, [toast, push, setExtra]);
  const setList = useCallback((ids, name) => { const s = new Set(ids); setWishlist((w) => w.map((x) => (s.has(x.id) ? { ...x, list: name } : x))); }, []);
  const addList = useCallback((name) => { const n = listName(name); if (!n) return ""; const same = latest.current.lists.find((l) => l.toLowerCase() === n.toLowerCase()); if (same) return same; if (latest.current.lists.length >= MAX_LISTS) { toast("That's the most lists you can have."); return ""; } setExtra((c) => ({ lists: [...c.lists, n] })); return n; }, [toast, setExtra]);
  const renameList = (from, to) => { const n = listName(to); if (!n || n === from) return from; const all = latest.current.lists; if (all.some((l) => l !== from && l.toLowerCase() === n.toLowerCase())) { toast("You already have a list with that name."); return from; } setExtra({ lists: all.map((l) => (l === from ? n : l)) }); setWishlist((w) => w.map((x) => (x.list === from ? { ...x, list: n } : x))); return n; };
  const removeList = (name) => { const ids = latest.current.wishlist.filter((x) => x.list === name).map((x) => x.id), before = latest.current.lists; setExtra({ lists: before.filter((l) => l !== name) }); setList(ids, ""); toast(`${name} deleted. Its gadgets are still saved.`, { label: "Undo", run: () => { setExtra({ lists: before }); setList(ids, name); } }); };
  const skip = useCallback((item) => {
    const tag = item.category + item.brand;
    setSeen((s) => ({ ...s, dismissed: [...s.dismissed, item.id].slice(-MAX_SEEN), tags: [...s.tags, tag].slice(-60) }));
    toast("Hidden. You'll see less like it.", { label: "Undo", run: () => { activeId.current = slotOf(item); setSeen((s) => ({ ...s, dismissed: s.dismissed.filter((x) => x !== item.id), tags: s.tags.filter((x, i, a) => i !== a.lastIndexOf(tag)) })); } });
  }, [toast]);
  const share = useCallback(async (item) => {
    if (CAN_SHARE) { try { await navigator.share({ title: item.name, text: `${item.name}, ${eur(item.priceEur)}`, url: item.url }); return; } catch (e) { if (e.name === "AbortError") return; } }
    toast((await copyText(item.url)) ? "Product link copied" : "Copying is blocked here. Open the shop link instead.");
  }, [toast]);
  const preview = useCallback((item) => setSheet({ type: "preview", item }), []);
  const cardActions = useMemo(() => ({ wish, skip, share, preview, move, compare }), [wish, skip, share, preview, move, compare]);
  const setPhoto = async (item, file) => {
    try { const photo = file ? await shrinkPhoto(file) : null; setWishlist((w) => w.map((x) => (x.id === item.id ? { ...x, photo } : x))); }
    catch { toast("That image couldn't be opened."); }
  };
  const unhide = (item) => { const tag = item.category + item.brand; setSeen((s) => ({ ...s, dismissed: s.dismissed.filter((x) => x !== item.id), tags: s.tags.filter((x, i, a) => i !== a.lastIndexOf(tag)) })); toast("It can show up in the feed again."); };
  const recentOnes = () => [...new Set([...trail.current].reverse().concat([...withNoted(seen).keys].reverse()))].filter((id) => !dismissed.has(id)).map((id) => byId.get(id)).filter(Boolean).slice(0, 100);
  const hiddenOnes = () => [...seen.dismissed].reverse().map((id) => byId.get(id)).filter(Boolean).slice(0, 200);
  /* Everything but the GitHub key. */
  const backup = async () => {
    const text = JSON.stringify({ app: "voltflow", version: 2, backup: true, exportedAt: new Date().toISOString(), items: wishlist, prefs, extra, seen: withNoted(seen), ideas: ideasNow.current });
    try { await saveFile(`voltflow-backup-${new Date().toISOString().slice(0, 10)}.json`, text, "application/json"); toast("Backup saved to your downloads."); } catch { toast("The backup couldn't be saved here."); }
  };
  const wipe = async () => {
    Object.values(timers.current).forEach(clearTimeout); pending.current = {}; writable.current = {}; huntRun.current++;
    try { for (const k of Object.values(KEYS)) await window.storage.delete(k, false); } catch { toast("Your data couldn't be deleted here."); return; }
    window.location.reload();
  };
  const importJson = (text) => {
    let raw; try { raw = JSON.parse(text); } catch { toast("That file isn't valid JSON."); return; }
    const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.items) ? raw.items : null;
    if (!arr) { toast("No wishlist found in that file."); return; }
    if (arr.length > 2000) { toast("That file has more than 2,000 gadgets, so it wasn't imported."); return; }
    if (raw.backup) {
      const vp = validatePrefs(raw.prefs), vx = validateExtra(raw.extra), sv = raw.seen && typeof raw.seen === "object" ? raw.seen : {};
      if (vp) setPref(vp);
      setExtra((c) => ({ ...vx, lists: [...new Set([...c.lists, ...vx.lists])].slice(0, MAX_LISTS) }));
      setSeen((c) => ({ keys: [...new Set([...strings(sv.keys), ...c.keys])].slice(-MAX_SEEN), dismissed: [...new Set([...strings(sv.dismissed), ...c.dismissed])].slice(-MAX_SEEN), tags: [...strings(sv.tags), ...c.tags].slice(-60) }));
    }
    const good = arr.map(validateSaved).filter(Boolean), have = new Set(latest.current.wishlist.map((w) => w.id));
    const fresh = good.filter((g) => !have.has(g.id) && have.add(g.id));
    setWishlist((w) => [...w, ...fresh]);
    const old = ideasNow.current, back = raw.backup ? validIdeas(raw.ideas).filter((i) => !old.some((x) => x.id === i.id) && !sameIdea(old, i)).slice(0, MAX_IDEAS - old.length) : []; if (back.length) putIdeas([...old, ...back]);
    if (raw.backup) { toast(`Backup restored. ${fresh.length} ${fresh.length === 1 ? "gadget" : "gadgets"} added to your wishlist${back.length ? ` and ${back.length} to your ideas` : ""}.`); return; }
    toast(`${fresh.length} added, ${good.length - fresh.length} already saved, ${arr.length - good.length} not valid`);
  };

  /* Catalog: read once at start, again when the app comes back after a few hours. */
  const loadCatalog = useCallback(async (say) => {
    lastLoad.current = Date.now();
    try {
      const c = await fetchCatalog(); gotAt.current = Date.now();
      setCatalog((old) => (old && old.generatedAt === c.generatedAt ? old : c));
      setLoadState("ready");
      if (c.saved) lastLoad.current = 0;   // came from the phone's copy: try again when back online
      if (say) toast(c.saved ? `Offline. Showing prices from ${ago(c.generatedAt)}.` : `Up to date. Prices checked ${ago(c.generatedAt)}.`);
    } catch { setLoadState((s) => (s === "ready" ? s : "failed")); lastLoad.current = 0; if (say) toast("Couldn't reach the catalog. Check your connection."); }
  }, [toast]);
  useEffect(() => {
    loadCatalog();
    const back = () => { if (document.visibilityState === "visible" && Date.now() - lastLoad.current > CATALOG_RECHECK_MS) loadCatalog(); };
    const online = () => { if (!lastLoad.current) loadCatalog(); };
    document.addEventListener("visibilitychange", back); window.addEventListener("online", online);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("online", online); };
  }, [loadCatalog]);
  /* Search now: starts the shop search on GitHub, waits for it, then compares the new catalog with the old one. */
  const [hunt, setHunt] = useState(null), [ghKey, setGhKey] = useState(null), huntRun = useRef(0), catalogNow = useRef(null), hunting = useRef(false), keyRead = useRef(false), toAsk = useRef(true);
  const [keyLoaded, setKeyLoaded] = useState(false);
  catalogNow.current = catalog;
  useEffect(() => { loadKey(KEYS.github).then((r) => { keyRead.current = true; setGhKey(readKey(r.value || "")); setKeyLoaded(true); }); return () => { huntRun.current++; }; }, []);
  const [aiKey, setAiKey] = useState(null), [aiReady, setAiReady] = useState(false);
  useEffect(() => { loadKey(KEYS.gemini).then((r) => { setAiKey(readAiKey(r.value || "")); setAiReady(true); }); }, []);
  const saveAiKey = async (k) => { setAiKey(k); if (!(await saveKey(KEYS.gemini, k))) toast("The key couldn't be saved, so it works only until you close the app."); else if (!k) toast("Gemini key removed from this phone. Delete it in Google AI Studio too if you no longer need it."); };
  const saveGhKey = async (k) => { setGhKey(k); if (!(await saveKey(KEYS.github, k))) toast("The key couldn't be saved, so it works only until you close the app."); else if (!k) toast("Key removed from this phone. Delete it on GitHub too if you no longer need it."); };
  const startSearch = async (cat, fresh, auto) => {
    const key = fresh || ghKey, before = catalogNow.current, label = cat ? CATS[cat].label : "Everything", me = ++huntRun.current, live = () => huntRun.current === me;
    const say = (o) => { if (live()) { hunting.current = !!o.busy; setHunt({ cat, ...o }); } }, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const { oldest } = shopsFor(before, cat), began = Date.now();
    if (began - oldest < RECENT_MS) { say({ text: `Those shops were read ${ago(new Date(oldest).toISOString())}. Try again in ${Math.max(1, Math.ceil((RECENT_MS - began + oldest) / 60e3))} min.` }); return; }
    say({ busy: true, text: `Asking GitHub to search ${label}…` });
    try {
      const last = await newestRun(key); await startHunt(key, label);
      let state = null, misses = 0;
      while (live() && Date.now() - began < 12 * 60e3 && state !== "done") {
        await wait(8000); if (!live()) return;
        try { state = await huntProgress(key, last); misses = 0; } catch (e) { if (e.key || ++misses > 5) throw e; }
        if (state === "failed") throw new Error("The search failed on GitHub. Your gadgets are unchanged. Try again later.");
        if (state === "running") say({ busy: true, text: `Reading the shops for ${label}…` });
      }
      let c = null;
      for (let n = 0; live() && n < (state === "done" ? 12 : 1); n++) { try { c = await fetchCatalog(); } catch { c = null; } if (c && !c.saved && c.generatedAt !== before.generatedAt) break; c = null; await wait(5000); }
      if (!live()) return;
      if (!c) { say({ text: "The search is taking longer than usual. New gadgets will show up the next time you open the app." }); return; }
      const had = new Set(before.items.flatMap((i) => [i.id, i.name.toLowerCase()])), found = c.items.filter((i) => !had.has(i.id) && !had.has(i.name.toLowerCase()) && (!cat || i.category === cat));
      lastLoad.current = gotAt.current = Date.now(); setCatalog(c);
      const text = found.length ? `${found.length} new ${cat ? label + " " : ""}${found.length === 1 ? "gadget" : "gadgets"} found.` : `Nothing new in ${cat ? label : "the shops"} right now. Prices and stock are up to date.`;
      say({ text, found });
      if ((!auto || found.length) && (!latest.current.sheet || latest.current.sheet.type !== "hunt")) toast(text, found.length ? { label: "See them", run: () => setSheet({ type: "hunt" }) } : undefined);
    } catch (e) { say({ error: true, keyError: !!e.key, text: e.message }); if ((!auto || e.key) && (!latest.current.sheet || latest.current.sheet.type !== "hunt")) toast(e.message, e.key ? { label: "Fix it", run: () => setSheet({ type: "hunt" }) } : undefined); }
  };
  /* A missing product: find shops, have them checked and added, then show it. Goes on while the sheet is closed. */
  const [quest, setQuest] = useState(null), questRun = useRef(0), seekPace = useRef({});
  useEffect(() => { loadKey(KEYS.pace).then((r) => { if (r.value && typeof r.value === "object") seekPace.current = Object.fromEntries(Object.entries(r.value).filter(([k, v]) => STEPS[k] && v > 0 && v < 600)); }); return () => { questRun.current++; }; }, []);
  /* Sends a request to GitHub and waits until its answer is published. */
  const askShops = async (what, live, onLoad) => {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 14), began = Date.now(), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let state = null, misses = 0;
    const last = await newestRun(ghKey); await startRequest(ghKey, { id, ...what });
    while (live() && Date.now() - began < 10 * 60e3) {
      await wait(6000); if (!live()) return null;
      try { state = await huntProgress(ghKey, last); misses = 0; } catch (e) { if (e.key || ++misses > 5) throw e; }
      if (state === "done") { onLoad(); for (let n = 0; n < 6 && live(); n++) { try { const f = await fetchFound(); if (f.last && f.last.id === id) return f; } catch { /* not published yet */ } await wait(4000); } }   // an older search may have been the one that ended
      if (state === "failed") throw new Error("GitHub couldn't check the shops. Your catalog is unchanged. Try again later.");
    }
    throw new Error("The check is taking longer than usual. Open the app again in a few minutes.");
  };
  const freshCatalog = async () => { const c = await fetchCatalog(); if (!c.saved) { lastLoad.current = gotAt.current = Date.now(); catalogNow.current = c; setCatalog(c); } return c; };
  const seekShop = async (product) => {
    const me = ++questRun.current, live = () => questRun.current === me; let q = { product, busy: true }, t = Date.now();
    const say = (o) => { q = { ...q, ...o }; if (live()) setQuest(q); }, step = (k) => { const s = (Date.now() - t) / 1000; if (q.step && s > 1) { const was = seekPace.current[q.step]; seekPace.current = { ...seekPace.current, [q.step]: Math.round(was ? (was + s) / 2 : s) }; loadKey(KEYS.pace).then((r) => saveKey(KEYS.pace, { ...(r.value || {}), ...seekPace.current })); } t = Date.now(); say({ step: k, since: t }); };
    const tell = (text, item) => { if (!live()) return; const top = latest.current.sheet; if (!top || top.type !== "seek") toast(text, item ? { label: "See it", run: () => openItem(item) } : { label: "Details", run: () => setSheet({ type: "seek", product }) }); };
    const have = twinOf(buildIndex(catalogNow.current.items), product); if (have) { say({ busy: false, item: have, text: "It is already in your catalog." }); return; }
    try {
      let list = [], queries = [], limited = !aiKey; if (aiKey) { step("web"); ({ list, queries, limited } = await findShops(aiKey, product)); if (!live()) return; say({ shops: list, queries }); }
      const good = list.filter((s) => s.trusted);
      step("shops"); const f = await askShops({ product, shops: good.map(({ name, host, url, rating, reviews, official, eu }) => ({ name, host, url, rating, reviews, official, eu })) }, live, () => step("load")); if (!f) return;
      const mine = f.last.results.filter((r) => r.known).map((r) => ({ name: r.name, host: r.host, url: r.url, known: true, trusted: true })); say({ shops: [...mine, ...list.filter((s) => !mine.some((m) => m.host.replace(/^www\./, "") === s.host.replace(/^www\./, "")))] });
      const urls = f.last.results.filter((r) => r.ok).map((r) => r.url); let c = urls.length ? await freshCatalog() : null;
      for (let n = 0; c && n < 5 && !c.items.some((i) => urls.includes(i.url)); n++) { await new Promise((ok) => setTimeout(ok, 4000)); c = await freshCatalog(); }
      if (!live()) return; step(null); const item = c && c.items.find((i) => urls.includes(i.url));
      const text = item ? `Found at ${urls.length === 1 ? "one shop" : `${urls.length} shops`} and added to your catalog.` : urls.length ? "The shop was added, but its price isn't in the catalog yet. It will be read again at the next search." : mine.length ? "Your trusted shops sell it, but it is out of stock right now. Try again later." : `No shop that could be checked sells this exact model${limited ? ". Google's web search isn't included in your Gemini plan, so only trusted shops and the maker's own store were searched" : ""}. Compare prices below to see who has it.`;
      say({ busy: false, results: f.last.results, urls, text }); tell(item ? `${product}: ${eur(item.priceEur)} at ${item.merchant}` : text, item);
    } catch (e) { say({ busy: false, step: null, error: true, text: e.message }); tell(e.message); }
  };
  const forgetShop = async (host) => { toast("Removing the shop. This takes about a minute."); try { const f = await askShops({ remove: host }, () => true, () => {}); await freshCatalog(); toast("Shop removed."); return f; } catch (e) { toast(e.message); return null; } };
  /* Opening the app, or coming back to it, searches every shop once if the last full search is old. It stays quiet unless it finds something. */
  const autoSearch = async () => {
    if (!toAsk.current || !PROJECT || !keyRead.current || storage === "loading" || hunting.current || document.visibilityState !== "visible" || navigator.onLine === false) return;
    let c = catalogNow.current;
    if (!c || c.saved || !latest.current.prefs.autoSearch) return;
    toAsk.current = false;
    if (Date.now() - gotAt.current > AUTO_RETRY_MS) {   // open for a while: someone else's search may be newer than what is on screen
      try { const n = await fetchCatalog(); if (n.saved) { toAsk.current = true; return; } lastLoad.current = gotAt.current = Date.now(); if (n.generatedAt !== c.generatedAt) { c = catalogNow.current = n; setCatalog(n); } } catch { toAsk.current = true; return; }
    }
    if (hunting.current || Date.now() - Date.parse(c.fullAt) < AUTO_AGE_MS) return;
    const was = (await loadKey(KEYS.auto)).value || {}, now = Date.now(), ago = now - Number(was.at || 0);
    if (hunting.current) return;
    if (!ghKey) {
      if (!was.told && !firstRun.current) { saveKey(KEYS.auto, { ...was, told: true }); later("Voltflow can look for new gadgets each time you open it.", { label: "Set it up", run: () => setSheet({ type: "hunt", setup: "" }) }); }
      return;
    }
    if (ago >= 0 && ago < AUTO_RETRY_MS) return;
    saveKey(KEYS.auto, { ...was, at: now });
    startSearch("", null, true);
  };
  const autoNow = useRef(null); autoNow.current = autoSearch;
  useEffect(() => { autoNow.current(); }, [catalog, keyLoaded, storage]);
  useEffect(() => {
    const vis = () => { if (document.visibilityState === "visible") { toAsk.current = true; autoNow.current(); } }, on = () => autoNow.current();
    document.addEventListener("visibilitychange", vis); window.addEventListener("online", on);
    return () => { document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", on); };
  }, []);
  const hydrated = storage !== "loading";   // the taste is loaded in the same step, so the first feed already follows it
  /* Fresh order without loop copies. The card being read stays on screen, at the top. */
  const rebuild = () => {
    const { wishlist: w, feed: f } = latest.current, s = withNoted(latest.current.seen), here = f.find((i) => slotOf(i) === activeId.current);
    const saw = new Set(s.keys), list = rank(pool, s.keys, s.tags, w, salt, latest.current.extra).map((i) => (saw.has(i.id) ? { ...i, old: true } : i));
    const at = here && inPicked(here, latest.current.prefs) ? list.findIndex((i) => i.id === here.id) : -1;
    if (at >= 0) list.unshift({ ...list.splice(at, 1)[0], old: undefined, pin: 0 });
    activeId.current = at >= 0 ? here.id : null; goTop.current = list; setActive(0); setFeed(list);
  };
  useEffect(() => {
    if (!catalog || !hydrated) return;
    rebuild();
    /* Saved items pick up today's price but remember the one they were saved at. */
    const now = new Map(catalog.items.map((i) => [i.id, i]));
    const cheaper = latest.current.wishlist.filter((x) => { const n = now.get(x.id), d = n ? x.priceEur - n.priceEur : 0; return d >= 0.5 && d >= x.priceEur * 0.03; });
    if (cheaper.length) later(cheaper.length === 1 ? `${clip(cheaper[0].name, 40)} is now ${eur(now.get(cheaper[0].id).priceEur)}, down from ${eur(cheaper[0].priceEur)}.` : `${cheaper.length} saved gadgets got cheaper.`, { label: "See wishlist", run: () => setSheet({ type: "wishlist" }) });
    setWishlist((list) => list.map((x) => { const n = now.get(x.id); return n ? { ...n, savedPrice: x.savedPrice, savedAt: x.savedAt, note: x.note, list: x.list, photo: x.photo } : x; }));
  }, [catalog, hydrated, salt]);
  const lastTaste = useRef(tasteKey);
  useEffect(() => { if (lastTaste.current === tasteKey) return; lastTaste.current = tasteKey; if (catalog && hydrated) rebuild(); }, [tasteKey]);
  /* Changed limits apply to everything, so a feed that has looped starts over with them. */
  const limits = JSON.stringify([prefs.maxPrice, prefs.selectedCategories, prefs.includeEuFees, prefs.vatMode, prefs.stretch, prefs.euOnly, prefs.saleOnly, prefs.newOnly, prefs.earKinds]);
  const catKey = JSON.stringify([prefs.selectedCategories, prefs.euOnly, prefs.saleOnly, prefs.newOnly, prefs.earKinds]), lastCats = useRef(catKey);
  useLayoutEffect(() => {
    const switched = lastCats.current !== catKey; lastCats.current = catKey;
    if (catalog && hydrated && (switched || latest.current.feed.some((i) => i.slot))) rebuild();   // another category starts with what hasn't been seen yet
  }, [limits]);
  /* Only once everything in the picked categories has been shown: go round again in a new order. */
  useEffect(() => {
    if (!catalog || query || goTop.current || visible.length < LOOP_MIN || visible.length - active > 6) return;
    const { seen: s, wishlist: w } = latest.current, round = ++loops.current.made;
    const own = rank(pool, [], s.tags, w, "loop" + Date.now(), latest.current.extra).filter((i) => !dismissed.has(i.id) && inPicked(i, prefs) && (prefs.stretch || fitsBudget(i, prefs)));
    const mine = own.filter((i) => fitsBudget(i, prefs)), all = mine.length >= 10 || !prefs.stretch ? mine : own;   // a handful alone would come round too soon
    if (all.length < LOOP_MIN) return;
    const last = new Set(visible.slice(-Math.min(20, Math.floor(all.length / 2))).map((i) => i.id));
    const next = [...all.filter((i) => !last.has(i.id)), ...all.filter((i) => last.has(i.id))];
    setFeed((f) => [...f, ...next.map((i) => ({ ...i, slot: `${i.id}~${round}`, round }))]);
  }, [catalog, pool, query, visible, active, dismissed, prefs]);
  const current = visible[active];
  const catText = !prefs.selectedCategories.length ? "All" : prefs.selectedCategories.length === 1 ? CATS[prefs.selectedCategories[0]].label : `${prefs.selectedCategories.length} categories`;
  useEffect(() => {
    if (!current || query) return;
    const g = groupOf(current, prefs), pricier = raiseTo && prefs.selectedCategories.length ? { label: `More ${catText} up to ${cap(raiseTo)}`, run: () => { jumpTop(); setPref({ maxPrice: raiseTo }); } } : undefined;
    const upTo = prefs.maxPrice === null ? "" : ` up to ${cap(prefs.maxPrice)}`, what = (filtersOn(prefs) ? "matching " : "") + (prefs.selectedCategories.length ? `${catText} gadget` : "gadget");
    if (g === 1 && toldMore.current !== limits) { toldMore.current = limits; toast(`${fitCount ? `You've seen every new ${what}${upTo}` : `No ${what}${upTo}`}. Next: pricier ones, marked.`, { label: "Keep to my budget", run: () => { jumpTop(); setPref({ stretch: false }); } }); }
    else if (g > 1 && !loops.current.told) { loops.current.told = 1; toast(`You've seen every ${what} there is${prefs.stretch ? "" : upTo}. These are from before.`, prefs.stretch ? { label: "Search now", run: () => setSheet({ type: "hunt", first: prefs.selectedCategories[0] }) } : pricier); }
  }, [current, toast]);
  /* A card counts as seen the moment it is on screen, however fast it is swiped past, along with any skipped over in one flick.
     Noted at once, but handed to the app only when the swiping pauses (or it closes), so scrolling stays smooth. */
  const passed = useRef({ feed: null, at: 0 }), trail = useRef([]);
  useLayoutEffect(() => {
    if (!current || goTop.current) return;
    const p = passed.current, from = p.feed === feed && active > p.at && active - p.at < 40 ? p.at + 1 : active;
    passed.current = { feed, at: active };
    for (const i of visible.slice(from, active + 1)) { noted.current.add(i.id); trail.current.push(i.id); }
    if (trail.current.length > 400) trail.current = trail.current.slice(-200);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setSeen(withNoted), 400);
  }, [current && current.id, feed]);
  const jumpTop = () => { activeId.current = null; latest.current.active = 0; if (scroller.current) scroller.current.scrollTo({ top: 0, behavior: "auto" }); };
  const setQuery = (q) => { jumpTop(); setQueryRaw(q); };
  const shuffle = () => { jumpTop(); setSalt(String(Date.now())); setSheet(null); };
  const findSimilar = (item) => {
    setSheet(null);
    const { prefs: p, feed: f } = latest.current;
    const pool = f.filter((i) => !i.slot && !dismissed.has(i.id) && fitsBudget(i, p) && (inPicked(i, p) || !inPicked(item, p)));
    const hits = similarTo(item, pool);
    if (!hits.length) { toast("Nothing similar fits your budget and categories."); return; }
    const here = f.findIndex((i) => slotOf(i) === activeId.current), cur = f[here];
    if (cur && hits.some((h) => h.id === cur.id)) hits.splice(hits.findIndex((h) => h.id === cur.id), 1);
    const ids = new Set(hits.map((h) => h.id)), looped = cur && cur.slot, tag = Date.now();
    const rest = f.filter((i, n) => !ids.has(i.id) || (looped && n < here)), at = rest.indexOf(cur) + 1;
    const put = looped ? hits.map((h) => ({ ...h, slot: `${h.id}~s${tag}` })) : hits.map((h) => ({ ...h, pin: cur ? groupOf(cur, p) : 0, ...(cur ? { tier: tierOf(cur, p) } : {}) }));
    setQueryRaw(""); setFeed([...rest.slice(0, at), ...put, ...rest.slice(at)]);
    toast(`${hits.length} similar ${hits.length === 1 ? "gadget is" : "gadgets are"} next in the feed`);
  };

  const firstRun = useRef(false), greeted = useRef(false);
  useEffect(() => {
    if (!catalog || !hydrated || greeted.current) return;
    greeted.current = true;
    if (latest.current.seen.keys.length || latest.current.wishlist.length) return;
    firstRun.current = true; later("Welcome! Swipe up for the next gadget.", { label: "How it works", run: () => setSheet({ type: "help" }) });
  }, [catalog, hydrated]);
  /* A new version of the app itself was downloaded in the background (see main.jsx). */
  const [update, setUpdate] = useState(false);
  useEffect(() => {
    const on = () => { setUpdate(true); later("A new version of Voltflow is ready.", { label: "Update", run: () => window.location.reload() }, 20000); };
    if (window.voltflowUpdate) on();
    window.addEventListener("voltflow-update", on); return () => window.removeEventListener("voltflow-update", on);
  }, []);
  /* Long-pressing the app's icon offers these (see shortcuts in the manifest). Read before the address is cleaned below. */
  const [wanted, setWanted] = useState(() => new URLSearchParams(window.location.search).get("open"));
  useEffect(() => { if (!wanted || !catalog || !hydrated) return; const t = { wishlist: "wishlist", search: "filter", link: "link", ideas: "ideas" }[wanted]; if (t) setSheet({ type: t, first: "" }); setWanted(null); }, [wanted, catalog, hydrated]);
  /* Installing, and Android's Back button closing a sheet instead of the app. */
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setInstall(() => async () => { e.prompt(); await e.userChoice; setInstall(null); }); };
    window.addEventListener("beforeinstallprompt", on);
    if (navigator.storage && navigator.storage.persist && isInstalled()) navigator.storage.persist().catch(() => {});
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  /* Android: "Share" in YouTube or a browser can send the link here (see share_target in the manifest). */
  const [shared, setShared] = useState(() => { const q = new URLSearchParams(window.location.search), t = ["title", "text", "url"].map((k) => q.get(k) || "").filter((x, i, a) => x && a.indexOf(x) === i).join("\n").slice(0, 5000); if (window.location.search) window.history.replaceState(null, "", window.location.pathname); return t; });
  /* My ideas. Saved at once, and each change is also told to other open tabs. */
  const [ideas, setIdeas] = useState([]), [ideasReady, setIdeasReady] = useState(false), ideasNow = useRef([]), ideaTabs = useRef(null);
  const putIdeas = useCallback((next, tell = true) => {
    const c = changesIn(ideasNow.current, next); ideasNow.current = next; setIdeas(next); saveKey(KEYS.ideas, next).then((ok) => { if (!ok) toast("The idea couldn't be saved on this phone."); });
    if (tell && ideaTabs.current) { try { ideaTabs.current.postMessage(c); } catch { /* only this tab */ } }
  }, [toast]);
  useEffect(() => {
    let dead = false, ch = null;
    loadKey(KEYS.ideas).then((r) => { if (dead) return; ideasNow.current = validIdeas(r.value); setIdeas(ideasNow.current); setIdeasReady(r.ok);
      if (typeof BroadcastChannel !== "undefined") { ch = ideaTabs.current = new BroadcastChannel("voltflow-ideas"); ch.onmessage = ({ data }) => { if (data) putIdeas(applyChanges(ideasNow.current, { add: validIdeas(data.add), edit: validIdeas(data.edit), gone: strings(data.gone) }), false); }; } });
    return () => { dead = true; if (ch) ch.close(); ideaTabs.current = null; };
  }, [putIdeas]);
  const changeIdea = useCallback((id, o) => putIdeas(ideasNow.current.map((i) => (i.id === id ? { ...i, ...o } : i))), [putIdeas]);
  /* The title comes from YouTube at once. Then the link is read for what it is about, and Gemini, if there is a key, puts that in a clear title and summary. Watching the video takes long, so that happens only on a tap. */
  const naming = useRef(new Map());
  const nameIdea = useCallback((i) => { const going = naming.current.get(i.id); if (going) return going; const p = askName(i).finally(() => naming.current.delete(i.id)); naming.current.set(i.id, p); return p; }, []);
  const askName = async (i) => { const id = youtubeId(firstUrl(i.url)); if (!id || !i.raw || i.mine) return; try { const t = await youtubeTitle(id), now = ideasNow.current.find((x) => x.id === i.id); if (now && now.raw && !now.mine && t.title) changeIdea(i.id, { title: t.title.slice(0, 160), by: t.by, raw: false }); } catch { /* tried again when the list is opened */ } };
  const [looking, setLooking] = useState({}), lookNow = useRef(""), triedNow = useRef(new Set()), keyNow = useRef(null); keyNow.current = aiKey;
  const autoOk = async () => { const day = new Date().toDateString(), was = (await loadKey(KEYS.autolook)).value || {}, n = was.day === day ? was.n || 0 : 0; if (n >= AUTO_LOOKS) return false; await saveKey(KEYS.autolook, { day, n: n + 1 }); return true; };
  const lookAt = useCallback(async (id, watchIt) => {
    const find = () => ideasNow.current.find((x) => x.id === id), i = find(); if (!i || !i.url || lookNow.current) return false;
    const u = firstUrl(i.url), video = youtubeId(u), key = keyNow.current; if (watchIt ? !(key && video) : isPrivate(i.url) || navigator.onLine === false) return false;
    lookNow.current = id; setLooking({ id, watchIt }); if (!watchIt) { triedNow.current.add(id); changeIdea(id, { tries: i.tries + 1 }); }
    const use = (d, look) => { const now = find(); if (now) changeIdea(id, { about: d.about || now.about, parts: d.parts || now.parts, look, ...(d.title && !now.mine ? { title: d.title, orig: now.raw ? "" : now.orig || now.title, raw: false } : {}) }); };
    try {
      await nameIdea(i); if (!find()) return true;
      if (watchIt) { use(await describe(key, { id: video, title: find().orig || (find().raw ? "" : find().title), short: /\/shorts\//.test(i.url) }), 3); return true; }
      const p = await readLink(i.url, find().raw && !video), now = find(); if (!now) return true;
      if (p.title && now.raw && !now.mine) changeIdea(id, { title: p.title.slice(0, 160), by: now.by || p.by, raw: false });
      const about = firstWords(p.text), known = find() && !find().raw; use({ about }, known || about ? 1 : 2);
      const text = p.text && p.text.length > 60 ? p.text : ""; if (!key || (known && !text && video) || !(await autoOk())) return true;
      /* What was read stays when Gemini can't help. */
      try { const d = text ? await describe(key, { title: known ? find().title : "", text }) : await describeUrl(key, i.url); if (d) use(d, 1); } catch (e) { if (e.key) toast(e.message); }
      return true;
    } catch (e) { if (watchIt) toast(e.message); else if (find() && navigator.onLine !== false) changeIdea(id, { look: 2 }); return !watchIt && navigator.onLine !== false; }
    finally { lookNow.current = ""; setLooking({}); }
  }, [changeIdea, nameIdea, toast]);
  const lookAll = useCallback(async () => { for (let n = 0; n < AUTO_LOOKS; n++) { const i = ideasNow.current.find((x) => x.url && !x.about && !isPrivate(x.url) && x.status !== "done" && !triedNow.current.has(x.id) && (x.look === 0 || (x.raw && x.tries < 3))); if (!i || !(await lookAt(i.id))) return; } }, [lookAt]);
  /* Returns the idea's id, and whether it was there already. */
  const addIdea = useCallback((text) => {
    const i = makeIdea(text); if (!i) return null;
    const was = sameIdea(ideasNow.current, i); if (was) { toast(`Already in your ideas, saved ${ago(new Date(was.at).toISOString())}.`); return was.id; }
    if (ideasNow.current.length >= MAX_IDEAS) { toast(`You have ${MAX_IDEAS} ideas, the most there can be. Delete a few first.`); return null; }
    putIdeas([i, ...ideasNow.current]); toast("Saved to My ideas", { label: "Undo", run: () => putIdeas(ideasNow.current.filter((x) => x.id !== i.id)) }); nameIdea(i); return i.id;
  }, [putIdeas, nameIdea, toast]);
  const dropIdea = (i) => { putIdeas(ideasNow.current.filter((x) => x.id !== i.id)); toast("Idea deleted", { label: "Undo", run: () => { if (!ideasNow.current.some((x) => x.id === i.id)) putIdeas([i, ...ideasNow.current]); } }); };
  const addShown = (text) => { const id = addIdea(text); if (id) setSheet((s) => (s && s.type === "ideas" ? { ...s, fresh: id } : s)); return id; };
  useEffect(() => { if (shared && ideasReady) { const id = addIdea(shared); setShared(""); setSheet({ type: "ideas", fresh: id }); } }, [shared, ideasReady, addIdea]);
  const ideasOpen = !!sheet && sheet.type === "ideas", [online, setOnline] = useState(0);
  useEffect(() => { const on = () => setOnline((n) => n + 1); window.addEventListener("online", on); return () => window.removeEventListener("online", on); }, []);
  useEffect(() => { if (!ideasOpen || !ideasReady) return; ideasNow.current.filter((i) => i.raw).slice(0, 5).forEach(nameIdea); lookAll(); }, [ideasOpen, ideasReady, ideas.length, online, nameIdea, lookAll]);
  /* Saving is easy to do and easy to forget, so an old idea comes back at most once a day. */
  const nudged = useRef(false);
  useEffect(() => {
    if (nudged.current || !ideasReady || !catalog || !hydrated || shared || sheet) return; nudged.current = true;
    (async () => { const day = new Date().toDateString(), last = (await loadKey(KEYS.nudge)).value, i = last === day ? null : forgotten(ideasNow.current); if (!i) return;
      saveKey(KEYS.nudge, day); changeIdea(i.id, { seen: Date.now() }); later(`Remember this idea? “${clip(i.title, 60)}”, saved ${ago(new Date(i.at).toISOString())}.`, { label: "See it", run: () => setSheet({ type: "ideas", fresh: i.id }) }, 12000); })();
  }, [ideasReady, catalog, hydrated, shared, sheet, changeIdea, later]);
  /* One step in the browser's history per open sheet, so Android's Back closes them one at a time. */
  const depth = depthOf(sheet), steps = useRef(0), own = useRef(false);
  useEffect(() => {
    while (steps.current < depth) { window.history.pushState({ sheet: true }, ""); steps.current++; }
    if (steps.current > depth) { own.current = true; window.history.go(depth - steps.current); steps.current = depth; }
  }, [depth]);
  useEffect(() => {
    const pop = () => { if (own.current) { own.current = false; return; } if (steps.current > 0) { steps.current--; setSheet((s) => (s && s.back) || null); } };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  /* Keyboard */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { setSheet((s) => (s && s.back) || null); return; }
      if (latest.current.sheet || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target, tag = t && t.tagName;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      const item = latest.current.visible[latest.current.active];
      if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); move(-1); }
      else if ((e.key === "w" || e.key === "l") && item && !e.repeat) wish(item);
      else if ((e.key === "Enter" || e.key === " ") && item && tag !== "BUTTON" && tag !== "A") { e.preventDefault(); setSheet({ type: "preview", item }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move, wish]);
  useEffect(() => { if (mainRef.current) mainRef.current.inert = !!sheet; }, [sheet]);

  const close = () => setSheet((s) => (s && s.back) || null), closeAll = () => setSheet(null);
  const cost = (i) => effectiveMaxPrice(i, prefs.includeEuFees, prefs.vatMode);
  const openItem = (item) => push({ type: "preview", item });
  const stale = catalog && daysOld(catalog.generatedAt) > STALE_DAYS;
  /* Only nearby slots exist on the page; empty space stands in for the rest, so a long feed scrolls as fast as a short one. */
  const from = Math.max(0, Math.floor(active / 10) * 10 - 10), to = Math.min(visible.length, from + 40);
  return <div className="vf-root">
    <style>{CSS}</style>
    <div ref={mainRef}>
      <div className="vf-top">
        <h1><Icon as={Zap} size={20} /><span>VOLTFLOW</span></h1>
        <button type="button" className="vf-pill" onClick={() => setSheet({ type: "budget" })} aria-label="Budget control"><Icon as={Sliders} size={17} /><span><b>{prefs.maxPrice === null ? "Any price" : `Max ${cap(prefs.maxPrice)}`}</b><small>{prefs.includeEuFees ? "landed in Italy" : "base price only"}</small></span></button>
        <button type="button" className="vf-icon wide" aria-label={`Categories: ${catText}`} onClick={() => setSheet({ type: "filter" })}><Icon as={Filter} /><span>{catText}</span>{prefs.selectedCategories.length + filtersOn(prefs) > 0 && <em>{prefs.selectedCategories.length + filtersOn(prefs)}</em>}</button>
        <button type="button" className="vf-icon wide vf-explore" aria-label="Explore: gifts, compare, lists and more" onClick={() => setSheet({ type: "explore" })}><Icon as={Compass} /><span>Explore</span></button>
        <button type="button" className="vf-icon" aria-label={`Wishlist, ${wishlist.length} saved`} onClick={() => setSheet({ type: "wishlist" })}><Icon as={Heart} />{wishlist.length > 0 && <em>{wishlist.length}</em>}</button>
        <button type="button" className="vf-icon" aria-label="Settings" onClick={() => setSheet({ type: "settings" })}><Icon as={Settings} /></button>
      </div>
      {compared.length > 0 && <div className="vf-tray"><Btn icon={Scale} className="main" onClick={() => setSheet({ type: "compare" })}>{compared.length === 1 ? "Compare: pick 1 more" : `Compare ${compared.length}`}</Btn><button type="button" className="vf-icon" aria-label="Clear the comparison" onClick={() => setExtra({ compare: [] })}><Icon as={X} size={17} /></button></div>}
      <div className={"vf-strip" + (compared.length ? " low" : "") + (active > 0 && !query && !stale && !install ? " quiet" : "")} ref={(el) => { if (el) el.inert = active > 0 && !query && !stale && !install; }}>
        {install && <Btn icon={Download} className="main" onClick={install}>Install app</Btn>}
        {!install && !query && <Btn icon={Link2} aria-label="Find a gadget from a video or link" onClick={() => setSheet({ type: "link", first: "" })}>From link</Btn>}
        {!install && !query && <Btn icon={Lightbulb} aria-label={`My ideas, ${ideas.filter((i) => i.status !== "done").length} not done`} onClick={() => setSheet({ type: "ideas" })}>Ideas</Btn>}
        {query && <Btn icon={X} onClick={() => setQuery("")}>{clip(query, 18)}</Btn>}
        {catalog && <span className={"vf-status" + (stale ? " live" : "")} role="status">{fitCount.toLocaleString("en")} fit, {hunt && hunt.busy ? "searching the shops…" : <>{stale ? "prices from" : "checked"} {ago(catalog.generatedAt)}</>}</span>}
        {over.length > 0 && <button type="button" className="vf-over" onClick={() => setPref({ maxPrice: raiseTo })}>{over.length.toLocaleString("en")} over budget {prefs.stretch && !query ? "come last" : "hidden"}<b>Raise to {cap(raiseTo)}</b></button>}
      </div>
      <div className="vf-feed" ref={scroller} onScroll={onScroll} role="feed" aria-busy={loadState === "loading"} aria-label="Gadget feed" tabIndex={0}>
        <div className="vf-inner" data-slots={visible.length} style={{ paddingTop: from * cardH }}>
          {visible.slice(from, to).map((item, n) => [item, from + n]).map(([item, i]) => Math.abs(i - active) <= 2
            ? <Card key={slotOf(item)} item={item} index={i} total={visible.length} prefs={prefs} saved={savedById.has(item.id)} comparing={extra.compare.includes(item.id)} photo={(savedById.get(item.id) || {}).photo} wishCount={wishlist.length} on={cardActions} live={i === active} />
            : <div key={slotOf(item)} className="vf-card" aria-hidden="true" />)}
          <section className="vf-card vf-end" style={{ marginTop: (visible.length - to) * cardH }}>
            {!catalog ? <div><Icon as={Zap} size={34} /><h2>{loadState === "failed" ? "No catalog yet" : "Loading the catalog…"}</h2>{loadState === "failed" && <><p>Connect to the internet once and it will work offline after that.</p><Btn icon={RefreshCw} className="main" onClick={() => { setLoadState("loading"); loadCatalog(); }}>Try again</Btn></>}</div>
              : <div><Icon as={visible.length ? Check : Info} size={34} />
              <h2>{visible.length ? "You've seen everything that fits" : "Nothing fits these settings"}</h2>
              <p>{over.length ? `${over.length} more ${over.length === 1 ? "costs" : "cost"} above your limit.` : visible.length ? "Search the shops again from Categories to look for new ones." : "Try another search or more categories."}</p>
              <div className="vf-row">
                {over.length > 0 && <Btn className="main" onClick={() => setPref({ maxPrice: raiseTo })}>Raise budget to {cap(raiseTo)}</Btn>}
                {visible.length > 0 && <Btn icon={Shuffle} onClick={shuffle}>Shuffle and restart</Btn>}
                {query && !visible.length && !firstUrl(query) && <Btn icon={Search} className="main" onClick={() => setSheet({ type: "seek", product: query.trim().slice(0, 90) })}>Find a shop for it</Btn>}
                {query && <Btn onClick={() => setQuery("")}>Clear search</Btn>}
                {prefs.selectedCategories.length > 0 && <Btn onClick={() => setPref({ selectedCategories: [] })}>Show all categories</Btn>}
                {filtersOn(prefs) > 0 && <Btn onClick={() => setPref(NO_FILTERS)}>Clear filters</Btn>}
              </div></div>}
          </section>
        </div>
      </div>
    </div>
    {stackOf(sheet).map((sheet, n, all) => <div key={n + sheet.type} ref={(el) => { if (el) el.inert = n < all.length - 1; }}>
    {sheet.type === "preview" && <PreviewSheet key={sheet.item.id} item={sheet.item} saved={savedById.get(sheet.item.id)} prefs={prefs} onClose={close} onWish={wish} onPhoto={setPhoto}
      onSimilar={findSimilar} comparing={extra.compare.includes(sheet.item.id)} onCompare={compare} onList={() => push({ type: "list", id: sheet.item.id })} />}
    {sheet.type === "budget" && <BudgetSheet prefs={prefs} setPref={setPref} onClose={close} />}
    {sheet.type === "filter" && <FilterSheet prefs={prefs} setPref={setPref} counts={counts} query={query} setQuery={setQuery} found={fitCount} onClose={close} onSeek={(t) => push({ type: "seek", product: t })} onHunt={() => setSheet({ type: "hunt" })} onLink={(t) => { if (t) setQuery(""); setSheet({ type: "link", first: t }); }} />}
    {sheet.type === "link" && catalog && <LinkSheet held={!!sheet.held} key={`${sheet.first}|${aiReady}`} aiKey={aiKey} onAiKey={saveAiKey} onSeek={(t) => push({ type: "seek", product: t.slice(0, 90) })} items={catalog.items} first={sheet.first} prefs={prefs} onClose={close} onOpen={openItem} countFor={(q) => { const w = words(q); return catalog.items.filter((i) => { const h = haystack(i); return w.every((x) => h.includes(x)) && fitsBudget(i, prefs); }).length; }} onSearch={(q) => { setPref(SHOW_ALL); setQuery(q); closeAll(); }} />}
    {sheet.type === "seek" && catalog && <SeekSheet product={sheet.product} quest={quest} catalog={catalog} aiKey={aiKey} hasKey={!!ghKey} pace={seekPace.current} prefs={prefs} onAiKey={saveAiKey} onSetup={() => push({ type: "hunt", setup: "" })} onSeek={seekShop} onOpen={openItem} onClose={close} />}
    {sheet.type === "hunt" && catalog && <HuntSheet catalog={catalog} hunt={hunt} first={sheet.first} setup={sheet.setup} prefs={prefs} setPref={setPref} hasKey={!!ghKey} onHunt={startSearch} onKey={saveGhKey} onClose={close} onOpen={openItem} onShow={(c) => { jumpTop(); setQuery(""); setPref({ ...NO_FILTERS, selectedCategories: c ? [c] : [] }); closeAll(); }} />}
    {sheet.type === "wishlist" && <WishSheet list={wishlist} gone={gone} lists={lists} start={sheet} prefs={prefs} extra={extra} setExtra={setExtra} pool={pool} onClose={close} onOpen={openItem} onDelete={wish} onImport={importJson} toast={toast} onNote={(id, note) => setWishlist((w) => w.map((x) => (x.id === id ? { ...x, note } : x)))} onCompare={compare} onPickList={(id) => push({ type: "list", id })} onSetList={setList} onAddList={addList} onRename={renameList} onRemove={removeList} onShop={(name) => { setPref(SHOW_ALL); setQuery(name); closeAll(); }} />}
    {sheet.type === "explore" && <ExploreSheet ideas={ideas.filter((i) => i.status !== "done").length} compared={compared.length} saved={wishlist.length} lists={lists.length} onClose={close} go={(next) => push(next)} />}
    {sheet.type === "ideas" && <IdeasSheet looking={looking} aiKey={aiKey} onAiKey={saveAiKey} onLook={lookAt} list={ideas} fresh={sheet.fresh} ready={ideasReady} onAdd={addShown} onChange={changeIdea} onDelete={dropIdea} onFind={(u) => push({ type: "link", first: u })} onClose={close} />}
    {sheet.type === "help" && <HelpSheet onClose={close} />}
    {sheet.type === "seen" && <SeenSheet recent={recentOnes()} hidden={hiddenOnes()} prefs={prefs} savedById={savedById} onClose={close} onOpen={openItem} onWish={wish} onRestore={unhide} />}
    {sheet.type === "gift" && <GiftSheet items={pool} prefs={prefs} cost={cost} savedById={savedById} onClose={close} onOpen={openItem} onWish={wish} />}
    {sheet.type === "compare" && <CompareSheet list={compared} prefs={prefs} wishlist={wishlist} pool={pool} savedById={savedById} onClose={close} onOpen={openItem} onCompare={compare} onWish={wish} />}
    {sheet.type === "taste" && <TasteSheet taste={tasteOf(wishlist, seen.tags, CAT_IDS)} extra={extra} setExtra={setExtra} onClose={close} onFeed={closeAll} />}
    {sheet.type === "list" && savedById.has(sheet.id) && <ListSheet item={savedById.get(sheet.id)} lists={lists} onAddList={addList} onPick={(name) => { setList([sheet.id], name); toast(name ? `Moved to ${name}` : "Taken out of its list"); close(); }} onClose={close} />}
    {sheet.type === "settings" && <SettingsSheet onForget={forgetShop} prefs={prefs} setPref={setPref} hasKey={!!ghKey} onSetup={() => setSheet({ type: "hunt", setup: "" })} storage={storage} catalog={catalog} seenCount={seen.keys.length + seen.dismissed.length} install={install} update={update} toast={toast} onBackup={backup} onRestore={importJson} onWipe={wipe} onHelp={() => push({ type: "help" })} onRefresh={() => loadCatalog(true)} onClose={close} onReset={() => { noted.current.clear(); clearTimeout(noteTimer.current); setSeen({ keys: [], dismissed: [], tags: [] }); toast("Seen and skipped items cleared"); }} />}
    </div>)}
    <div className="vf-toast" role="status" aria-live="polite">{toastMsg && <div key={toastMsg.id} onClick={() => setToast((t) => (t === toastMsg ? null : t))}>{toastMsg.msg}{toastMsg.action && <button type="button" onClick={(e) => { e.stopPropagation(); toastMsg.action.run(); setToast((t) => (t === toastMsg ? null : t)); }}>{toastMsg.action.label}</button>}</div>}</div>
  </div>;
}

const CSS = `
.vf-root{--bg:#0b0e12;--panel:#12171d;--line:#2a333c;--ink:#e8eef3;--mut:#9aa7b3;--grn:#34d399;--amb:#f59e0b;--title:"Volt Title","Arial Narrow","Roboto Condensed",system-ui,sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
 --h:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));position:fixed;inset:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px);overflow:hidden;background:var(--bg);color:var(--ink);color-scheme:dark;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.vf-root *{box-sizing:border-box;min-width:0}
.vf-root h1,.vf-root h2,.vf-root h3,.vf-root h4,.vf-root p,.vf-root ul{margin:0;padding:0}
.vf-root button,.vf-root input,.vf-root textarea{font:inherit;color:inherit}
.vf-root button{cursor:pointer}.vf-root button:disabled{cursor:default;opacity:.5}
.vf-root a{color:var(--grn)}
.vf-root :focus-visible{outline:2px solid var(--grn);outline-offset:2px}
.vf-feed:focus-visible,.vf-sheet:focus-visible{outline:none!important}
.vf-feed{overflow-anchor:none;position:absolute;inset:0;height:100%;overflow-y:auto;overflow-x:hidden;scroll-snap-type:y mandatory;overscroll-behavior-y:contain;scroll-padding-top:64px;overflow-anchor:none;scrollbar-width:none;padding-top:64px}
.vf-feed::-webkit-scrollbar{display:none}
.vf-inner{position:relative}
.vf-card{position:relative;height:calc(100vh - 64px);height:calc(var(--h) - 64px);scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden;display:flex;flex-direction:column;border-bottom:1px solid var(--line);background:var(--bg)}
.vf-card{--acc:hsl(var(--hue) 92% 76%);--deep:hsl(var(--hue) 48% 13%);--mid:hsl(var(--hue) 42% 22%)}
.vf-stage{position:relative;flex:0 1 56%;min-height:32%;overflow:hidden;touch-action:manipulation;-webkit-user-select:none;user-select:none;background:radial-gradient(circle at 50% 46%,hsl(var(--hue) 62% 34%),hsl(var(--hue) 55% 13%) 72%)}
.vf-show{position:absolute;inset:0 0 24px;display:flex;align-items:center;justify-content:center}.vf-stage:not(.shot) .vf-show{padding:52px 16px 10px}
.vf-card.live .vf-show{animation:vf-zoom .55s cubic-bezier(.2,.9,.25,1)}
.vf-stage.wide .shop{height:auto;max-height:100%;-webkit-mask:linear-gradient(transparent,#000 9%,#000 91%,transparent);mask:linear-gradient(transparent,#000 9%,#000 91%,transparent)}
.vf-sale{position:absolute;left:14px;bottom:40px;padding:5px 11px 6px;border-radius:9px;background:#e11d48;color:#fff;font:700 27px/1 var(--title);transform:rotate(-5deg);box-shadow:0 4px 14px #0005}.vf-card.live .vf-sale{animation:vf-stamp .5s .18s cubic-bezier(.3,1.6,.5,1) backwards}
.vf-beat{position:absolute;inset:0;display:grid;place-items:center;color:#fb3b63;pointer-events:none;opacity:0;animation:vf-beat .85s ease-out;filter:drop-shadow(0 6px 18px #0006)}
.vf-svg,.vf-photo{position:relative;width:100%;height:100%;display:block}.vf-photo{object-fit:contain}.vf-pv:has(.shop:not(.wait)),.vf-thumb:has(.shop:not(.wait)){background:#fff}.vf-photo.wait{position:absolute;opacity:0;pointer-events:none}
.vf-stage .vf-svg{max-width:760px}
.vf-info{position:relative;z-index:1;flex:1 0 auto;margin-top:-24px;border-radius:24px 24px 0 0;padding:18px 82px 16px 18px;background:linear-gradient(170deg,var(--mid),var(--deep) 62%);overflow:hidden;display:flex;justify-content:center}
.vf-card.live .vf-col>*{animation:vf-rise .42s cubic-bezier(.2,.8,.3,1) backwards}.vf-card.live .vf-col>:nth-child(2){animation-delay:.04s}.vf-card.live .vf-col>:nth-child(3){animation-delay:.08s}.vf-card.live .vf-col>:nth-child(n+4){animation-delay:.12s}
.vf-col{width:100%;max-width:760px;display:flex;flex-direction:column;gap:8px}.vf-col>*{flex:none}
.vf-badges{display:flex;flex-wrap:wrap;gap:6px}
.vf-badge{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;line-height:1;font-weight:700;padding:6px 10px;border-radius:20px;border:1px solid transparent}.vf-badge.cat{background:hsl(var(--hue,158) 92% 76%);color:hsl(var(--hue,158) 60% 10%)}
.vf-badge.ok{background:#ffffff1c;color:#fff}
.vf-badge.above{background:#fb923c;color:#2a1200}
.vf-badge.fresh{background:#fde047;color:#231c00}
.vf-badge.kind{border:1px solid rgba(255,255,255,.45)}
.vf-badge.warn{border-color:#fbbf24a0;color:#fcd34d}.vf-badge.dim{border-color:#4a5661;color:#c0cad3}.vf-badge.live{border-color:var(--amb);color:var(--amb)}
.vf-info h2{font-family:var(--title);font-size:clamp(25px,3.2vh + 7px,38px);line-height:1.02;letter-spacing:.002em;text-wrap:balance;font-weight:700;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;flex:none}
.vf-info h2.long{font-size:clamp(22px,2.6vh + 5px,31px)}
.vf-hook{color:hsl(var(--hue) 22% 84%);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;flex:none}
.vf-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:28px;overflow:hidden}
.vf-chips span{font-size:12.5px;line-height:1.2;font-weight:600;padding:6px 10px;border-radius:8px;background:#ffffff17;color:#fff}
.vf-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;margin-top:auto}
.vf-price strong{font:700 clamp(36px,5.4vh,50px)/.9 var(--title);color:var(--acc)}
.vf-land{color:#fcd34d;font-size:13px;line-height:1.3;font-weight:600}.vf-sub{color:hsl(var(--hue,200) 18% 78%);font-size:13px}
.vf-root .vf-shop{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:0 20px;border-radius:23px;align-self:flex-start;max-width:100%;font-weight:700;text-decoration:none;background:var(--acc);color:hsl(var(--hue) 60% 9%)}.vf-shop:active{transform:scale(.97)}
.vf-rail{position:absolute;right:max(10px,calc(50% - 480px));bottom:14px;display:flex;flex-direction:column;gap:6px;align-items:center;z-index:2}
.vf-rail>button{width:58px;height:58px;border-radius:29px;border:0;background:#07090ccc;color:#fff;transition:transform .12s;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.vf-rail small{font-size:11.5px;line-height:1;color:#e6ebef}.vf-rail>button:active{transform:scale(.88)}.vf-rail button:hover:not(:disabled){background:#1d242b}
.vf-rail>button.saved{background:#e11d48;color:#fff}.vf-rail .saved svg{animation:vf-pop .4s ease-out}
.vf-nav{display:none;flex-direction:column;gap:4px}.vf-nav button{width:58px;height:34px;border-radius:8px;border:1px solid var(--line);background:#12171dee;display:grid;place-items:center}
@media (hover:hover) and (min-height:640px){.vf-nav{display:flex}}
.vf-top{position:absolute;inset:0 0 auto;height:64px;z-index:5;display:flex;align-items:center;gap:8px;padding:0 12px;background:#0b0e12;border-bottom:1px solid var(--line)}
.vf-top h1{display:flex;align-items:center;gap:6px;font:700 25px/1 var(--title);color:var(--grn);margin-right:auto}.vf-top h1 span{color:var(--ink)}
.vf-pill{display:flex;align-items:center;gap:9px;height:46px;padding:0 14px;border-radius:23px;border:1px solid #34d39977;background:#0f2a22;text-align:left}
.vf-pill b{display:block;font:700 19px/1.05 var(--title);white-space:nowrap}.vf-pill small{display:block;font-size:12px;line-height:1.2;color:#a9d8c5;white-space:nowrap}
.vf-icon{position:relative;flex:none;min-width:44px;height:44px;border-radius:10px;border:1px solid var(--line);background:var(--panel);display:inline-flex;align-items:center;justify-content:center;gap:7px}
.vf-icon em{position:absolute;top:-5px;right:-5px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:var(--grn);color:#04251a;font:700 12px/19px var(--mono);text-align:center}
.vf-icon span{display:none}
.vf-strip{position:absolute;top:72px;left:12px;right:12px;z-index:4;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:none}.vf-strip>*{pointer-events:auto}.vf-strip{transition:opacity .25s}.vf-strip.quiet{opacity:0}.vf-strip.quiet>*{pointer-events:none}
.vf-status,.vf-over{display:inline-flex;align-items:center;gap:7px;min-height:36px;padding:6px 12px;border-radius:18px;border:1px solid var(--line);background:#12171df2;font-size:13px;line-height:1.25}
.vf-status.live{border-color:#f59e0b88;color:#fbc566}.vf-status.ok{color:var(--grn)}
.vf-over b{color:var(--grn)}
.vf-strip .vf-btn{min-height:36px;padding:0 13px;font-size:13px;border-radius:18px}
.vf-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:8px 15px;border-radius:9px;border:1px solid #3a454f;background:#1a2128;font-weight:600;text-decoration:none!important;color:var(--ink)!important;cursor:pointer;position:relative}
.vf-btn:hover:not(:disabled){background:#232c35}.vf-btn.main{background:var(--grn);border-color:var(--grn);color:#04251a!important}.vf-btn.main:hover:not(:disabled){background:#5be0b0}.vf-btn.amber{border-color:var(--amb);color:#fbc566!important}
.vf-btn input[type=file]{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}.vf-btn:focus-within{outline:2px solid var(--grn);outline-offset:2px}
.vf-row{display:flex;flex-wrap:wrap;gap:8px}
.vf-end{align-items:center;justify-content:center;text-align:center;padding:60px 24px 24px;background:linear-gradient(#ffffff07 1px,transparent 1px) 0 0/28px 28px,linear-gradient(90deg,#ffffff07 1px,transparent 1px) 0 0/28px 28px,#0b0e12}
.vf-end>div{display:grid;gap:12px;justify-items:center;max-width:460px;color:var(--mut)}.vf-end h2{color:var(--ink);font:700 36px/1.05 var(--title)}.vf-end svg{color:var(--grn)}.vf-end .vf-btn.main svg{color:inherit}.vf-end .vf-row{justify-content:center;margin-top:6px}
.vf-back{position:absolute;inset:0;z-index:20;background:#05070acc;display:flex;align-items:flex-end;justify-content:center;animation:vf-fade .18s}
.vf-sheet{width:100%;max-width:760px;max-height:90%;display:flex;flex-direction:column;background:var(--panel);border:1px solid #36414b;border-bottom:0;border-radius:18px 18px 0 0;animation:vf-up .26s cubic-bezier(.2,.8,.3,1)}
.vf-sheet header{display:flex;align-items:center;justify-content:space-between;padding:12px 12px 12px 20px;border-bottom:1px solid var(--line)}.vf-sheet header h2{font:700 27px/1.1 var(--title)}
.vf-body{overflow-y:auto;overscroll-behavior:contain;padding:18px 20px 28px;display:flex;flex-direction:column;gap:14px}.vf-body>*{flex:none}
.vf-body h4{font-size:15px;margin-top:8px}.vf-title{font:700 31px/1.03 var(--title)}
.vf-pv{position:relative;height:min(260px,34vh);border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#0e1318;padding:8px}
.vf-body table{width:100%;border-collapse:collapse;font-size:14px}.vf-body th,.vf-body td{padding:9px 0;border-top:1px solid var(--line);text-align:left;vertical-align:top}.vf-body th{font-weight:400;color:var(--mut);width:42%;padding-right:12px}.vf-body td{font-family:var(--mono);overflow-wrap:anywhere}
.vf-body th small{display:block;font-size:12px;opacity:.9}.vf-body .num td{text-align:right}.vf-body .num th{width:60%}.vf-body .sum th,.vf-body .sum td{color:var(--ink);font-weight:700}
.vf-fine{font-size:13px;color:var(--mut)}.vf-src{font-size:14px;color:#c5ced6;overflow-wrap:anywhere}
.vf-pros{list-style:none;display:grid;gap:8px}.vf-pros li{display:flex;gap:9px}.vf-pros svg{flex:none;margin-top:3px;color:var(--grn)}.vf-pros .con svg{color:var(--amb)}
.vf-field{display:flex;align-items:center;justify-content:space-between;gap:14px;font-weight:600}.vf-field span{display:flex;align-items:center;gap:6px;border:1px solid #3a454f;border-radius:9px;background:#0b0e12;padding:0 12px}.vf-field i{font:600 20px var(--mono);color:var(--grn)}
.vf-field input{width:92px;height:48px;border:0;background:none;outline:none!important;font:700 20px var(--mono)}.vf-field span:focus-within{outline:2px solid var(--grn)}
.vf-range{width:100%;height:32px;accent-color:var(--grn);margin:0}.vf-ends{display:flex;justify-content:space-between;font:12px var(--mono);color:var(--mut);margin-top:-12px}
.vf-pick{display:flex;flex-wrap:wrap;gap:8px}.vf-pick button{min-width:52px;min-height:44px;padding:0 13px;border-radius:9px;border:1px solid #3a454f;background:#1a2128;font:600 14px var(--mono)}
.vf-pick [aria-pressed=true],.vf-cats [aria-pressed=true]{background:#0f3a2c;border-color:var(--grn);color:#a7f3d6}
.vf-toggle{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;padding:12px 0;border:0;border-top:1px solid var(--line);background:none;text-align:left}.vf-toggle b,.vf-toggle small{display:block}.vf-toggle small{color:var(--mut);font-size:13px}
.vf-toggle i{flex:none;width:48px;height:28px;border-radius:14px;background:#3a454f;position:relative;transition:background .15s}.vf-toggle i:after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s}.vf-toggle i.on{background:#12936a}.vf-toggle i.on:after{transform:translateX(20px)}
.vf-find{display:flex;align-items:center;gap:10px;padding:0 14px;border:1px solid #3a454f;border-radius:10px;background:#0b0e12}.vf-find:focus-within{outline:2px solid var(--grn)}.vf-find input{flex:1;height:50px;border:0;background:none;outline:none!important;font-size:16px}
.vf-install{display:grid;gap:10px;padding:14px 16px;border-radius:10px;background:#0f2a22}.vf-install .vf-btn{justify-self:start}.vf-wish .vf-down{color:var(--grn);font-size:13px}.vf-wish .vf-up{color:var(--amb);font-size:13px}
.vf-cats{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.vf-cats button{display:flex;align-items:center;gap:9px;min-height:52px;padding:0 13px;border-radius:10px;border:1px solid #3a454f;background:#1a2128;font-weight:600;text-align:left}.vf-cats button svg{box-sizing:content-box;padding:7px;border-radius:9px;background:hsl(var(--hue,158) 85% 70%);color:hsl(var(--hue,158) 60% 10%);flex:none}.vf-cats small{margin-left:auto;font:12px var(--mono);opacity:.8}
.vf-sum{display:flex;flex-wrap:wrap;gap:10px 32px}.vf-sum small{display:block;color:var(--mut);font-size:13px}.vf-sum strong{font:700 23px var(--mono);color:var(--grn)}.vf-sum .amb{color:var(--amb)}
.vf-install.danger{background:#3a1420}.vf-root .vf-pick.words [aria-pressed=true]{background:#0f3a2c;border-color:var(--grn);color:#a7f3d6}.vf-help{list-style:none;display:grid;gap:16px}.vf-help li{display:grid;grid-template-columns:26px 1fr;gap:12px}.vf-help svg{color:var(--grn);margin-top:1px}.vf-help p{color:#c5ced6;font-size:14px;margin-top:2px!important}
.vf-empty{color:var(--mut);padding:20px 0}
.vf-wish{list-style:none}.vf-wish li{display:grid;grid-template-columns:96px 1fr 44px;gap:12px;padding:14px 0;border-top:1px solid var(--line);align-items:start}.vf-thumb{height:68px;padding:3px;border-radius:8px;border:1px solid var(--line);background:#0b0e12}
.vf-wish b{line-height:1.25;display:block}.vf-wish p{display:flex;flex-wrap:wrap;gap:2px 9px;align-items:center;margin:3px 0}.vf-wish p>span:first-child{font:700 15px var(--mono);color:var(--grn)}.vf-wish em{font:600 12px/1 var(--mono);padding:4px 7px;border-radius:4px;background:var(--amb);color:#291a02}
.vf-paste{display:block;width:100%;padding:12px;border-radius:10px;border:1px solid #3a454f;background:#0b0e12;font-size:16px!important;resize:vertical}.vf-find-out{display:grid;gap:8px}.vf-hunt{list-style:none;margin:0;padding:0}.vf-hunt li{display:grid;grid-template-columns:24px 1fr auto;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}.vf-hunt li>svg{color:hsl(var(--hue,158) 80% 72%)}.vf-hunt small{display:block;color:var(--mut);font-size:13px;margin-top:2px}.vf-steps{margin:0;padding-left:22px;display:grid;gap:10px;line-height:1.45}.vf-key input{width:100%;min-height:48px;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:#0b0e12;color:var(--ink);font-size:16px}.vf-key{display:grid;gap:8px;grid-template-columns:1fr}.vf-cited{display:grid;gap:4px;grid-column:1/-1;flex:1}.vf-cited a{display:inline-flex;gap:8px;align-items:center;min-height:44px;color:var(--grn)}.vf-cited small{color:#9fb0bd}.vf-find-out:empty{display:none}.vf-ideas{list-style:none;margin:0;padding:0;display:grid;gap:12px}.vf-ideas>li{display:grid;gap:8px;padding:14px;border:1px solid var(--line);border-radius:12px;background:#12171d;overflow-wrap:anywhere}.vf-ideas>li.fresh{border-color:var(--grn)}.vf-ideas small{color:var(--mut)}.vf-about{margin:0;line-height:1.45}.vf-look{display:flex;gap:8px;align-items:center;margin:0;color:var(--grn)}.vf-idea-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.vf-idea-top b{font-size:17px;line-height:1.3;padding-top:8px}.vf-idea-top a{color:var(--grn)}.vf-ideas textarea{width:100%;padding:10px 12px;border-radius:8px;border:1px solid var(--line);background:#0b0e12;color:var(--ink);font:inherit;font-size:16px;resize:vertical}.vf-prog{display:grid;gap:8px}.vf-prog>div:first-child{display:flex;justify-content:space-between;gap:12px}.vf-prog span{font-variant-numeric:tabular-nums}.vf-prog small{color:var(--mut)}.vf-bar{height:8px;border-radius:8px;background:#26303a;overflow:hidden}.vf-bar i{display:block;height:100%;border-radius:8px;background:var(--grn);transition:width .5s linear}@media (prefers-reduced-motion:reduce){.vf-bar i{transition:none}}.vf-root .vf-heard{padding:10px 14px;border-left:3px solid var(--grn);background:#0b0e12;overflow-wrap:anywhere}.vf-heard small{display:block;color:var(--mut)}.vf-root .vf-warn{color:#fbc566}.vf-btn small{color:var(--mut);font-weight:500}.vf-links{list-style:none;display:grid;gap:4px}.vf-links li{overflow-wrap:anywhere;padding:8px 0;border-bottom:1px solid var(--line)}.vf-links small{display:block;color:var(--mut)}
.vf-wish textarea{display:block;width:100%;margin-top:8px;min-height:44px;padding:10px;border-radius:8px;border:1px solid var(--line);background:#0b0e12;font-size:16px;resize:vertical}
.vf-tray{position:absolute;top:72px;left:0;right:0;z-index:6;display:flex;justify-content:center;gap:6px;pointer-events:none}.vf-tray>*{pointer-events:auto;box-shadow:0 4px 16px #0007}.vf-tray .vf-btn{min-height:44px;border-radius:22px}.vf-tray .vf-icon{border-radius:22px}.vf-strip.low{top:122px}
.vf-rail>button.picked,.vf-rail>button.picked:hover:not(:disabled){background:var(--grn);color:#04251a}.vf-rail>button.picked small{color:inherit}.vf-root .vf-icon.saved{background:#e11d48;border-color:#e11d48;color:#fff}.vf-btn.on{border-color:var(--grn);background:#0f3a2c}
.vf-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}.vf-tiles button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-height:128px;padding:14px;border:0;border-radius:16px;text-align:left;background:linear-gradient(160deg,hsl(var(--hue) 45% 26%),hsl(var(--hue) 50% 15%))}.vf-tiles svg{box-sizing:content-box;padding:8px;margin-bottom:5px;border-radius:11px;background:hsl(var(--hue) 88% 76%);color:hsl(var(--hue) 60% 10%)}.vf-tiles b{font:700 21px/1.1 var(--title)}.vf-tiles small{font-size:13px;line-height:1.3;color:#dfe6ec}.vf-tiles button:active{transform:scale(.98)}
.vf-seg{display:flex;flex:none;padding:3px;border-radius:11px;background:#0b0e12;border:1px solid var(--line)}.vf-seg button{min-height:40px;padding:0 11px;border:0;border-radius:8px;background:none;color:#c5ced6;font-weight:600;font-size:13.5px}.vf-seg [aria-pressed=true]{background:var(--grn);color:#04251a}.vf-seg.wide button{flex:1;min-height:44px;font-size:15px}
.vf-tabs{display:flex;gap:8px;overflow-x:auto;margin:0 -20px;padding:2px 20px;scrollbar-width:none}.vf-tabs button,.vf-pick.words button{display:inline-flex;align-items:center;gap:7px;flex:none;min-height:44px;padding:0 15px;border-radius:22px;border:1px solid #3a454f;background:#1a2128;font:600 14px system-ui,sans-serif;white-space:nowrap}.vf-tabs small,.vf-pick.words small{color:var(--mut);font-size:12.5px}.vf-tabs [aria-pressed=true]{background:#0f3a2c;border-color:var(--grn);color:#a7f3d6}
.vf-new{display:grid;gap:10px}.vf-find .vf-btn{min-height:40px;margin-right:-8px}
.vf-acts{display:flex;flex-wrap:wrap;gap:7px;margin:8px -56px 0 0}.vf-acts button{max-width:100%;overflow:hidden;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border-radius:20px;border:1px solid #3a454f;background:#1a2128;font-weight:600;font-size:13px}.vf-acts [aria-pressed=true]{background:#0f3a2c;border-color:var(--grn);color:#a7f3d6}.vf-why{color:var(--mut)}
.vf-adds{list-style:none;display:grid;gap:8px}.vf-adds button{display:grid;grid-template-columns:64px 1fr 24px;gap:12px;align-items:center;width:100%;padding:8px 12px 8px 8px;border-radius:12px;border:1px solid var(--line);background:#1a2128;text-align:left}.vf-adds .vf-thumb{display:block;height:50px;overflow:hidden}.vf-adds b,.vf-adds small{display:block;line-height:1.3}.vf-adds small{color:var(--mut)}.vf-adds button>svg{color:var(--grn)}
.vf-vs{overflow-x:auto;margin:0 -8px}.vf-vs table{table-layout:fixed}.vf-vs th,.vf-vs td{width:calc(100%/var(--n));padding:5px 8px 12px;border:0;font-family:inherit;font-size:14px;line-height:1.35}.vf-vs thead th{color:var(--ink);font-weight:400}.vf-vs thead b{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;line-height:1.25;margin:8px 0;overflow-wrap:anywhere}.vf-vs .vf-thumb{width:100%;height:104px}.vf-vsb{display:flex;gap:6px}
.vf-vs .cap th{padding:9px 8px 0;border-top:1px solid var(--line);font-size:12.5px}.vf-vs td small{display:block;color:var(--mut)}.vf-vs td strong{display:block;font:700 17px/1.25 var(--mono);color:var(--grn)}.vf-vs td em{display:inline-block;margin-top:4px;padding:3px 8px;border-radius:10px;background:var(--grn);color:#04251a;font:700 12px/1.3 system-ui}.vf-vs .vf-btn{width:100%;padding:8px 6px;font-size:14px}
.vf-steer{list-style:none}.vf-steer li{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px;padding:10px 0;border-top:1px solid var(--line)}.vf-steer li>div:first-child{flex:1 1 130px}.vf-steer b{display:flex;align-items:center;gap:7px}.vf-steer b svg{color:hsl(var(--hue) 85% 70%)}.vf-steer small{color:var(--mut)}.vf-steer i{display:block;height:5px;margin-top:4px;border-radius:3px;background:hsl(var(--hue) 85% 66%)}
.vf-order{display:grid;gap:12px;padding:14px;border-radius:14px;border:1px solid var(--line);background:#0e1318}.vf-order header{display:flex;justify-content:space-between;gap:12px;padding:0;border:0}.vf-order header b{display:block;font:700 22px/1.1 var(--title)}.vf-order header small{color:var(--mut)}.vf-order header strong{font:700 16px/1.4 var(--mono);color:var(--grn);text-align:right}
.vf-order ul{list-style:none;display:grid;gap:8px}.vf-order li{display:grid;grid-template-columns:56px 1fr auto;gap:10px;align-items:center;font-size:14px;line-height:1.3}.vf-order .vf-thumb{height:44px}.vf-order li a{padding:10px 0;font:600 14px var(--mono)}.vf-order .vf-field input{width:70px;height:42px;font-size:17px}.vf-tip{display:flex;gap:9px;font-size:14px;color:#b9e9d5}.vf-tip svg{flex:none;margin-top:3px}.vf-tip.warn{color:#fbc566}.vf-tip button{display:inline;padding:6px 0;border:0;background:none;color:var(--grn);font-weight:600;text-decoration:underline;text-align:left}
.vf-toast{position:absolute;left:0;right:0;bottom:18px;z-index:30;display:flex;justify-content:center;padding:0 16px;pointer-events:none}.vf-toast>div{pointer-events:auto;display:flex;align-items:center;gap:14px;padding:11px 16px;border-radius:10px;background:#e8eef3;color:#12171d;font-weight:600;font-size:14px;animation:vf-up .2s}.vf-toast button{border:0;background:none;color:#086b4b;font-weight:800;min-height:28px}
@keyframes vf-zoom{from{transform:scale(1.07)}}@keyframes vf-rise{from{transform:translateY(18px);opacity:.2}}@keyframes vf-stamp{from{transform:rotate(12deg) scale(2.2);opacity:0}}@keyframes vf-beat{0%{transform:scale(.3);opacity:0}25%{transform:scale(1.15);opacity:1}45%{transform:scale(.95);opacity:1}100%{transform:scale(1.25);opacity:0}}
@keyframes vf-pop{0%{transform:scale(.6)}60%{transform:scale(1.3)}}@keyframes vf-fade{from{opacity:0}}@keyframes vf-up{from{transform:translateY(40px);opacity:0}}
@media (min-width:640px){.vf-icon.wide{padding:0 14px}.vf-icon.wide span{display:inline;font-weight:600;font-size:14px}.vf-top{padding:0 20px;gap:10px}}
@media (max-width:520px){.vf-top h1 span{display:none}}@media (max-width:360px){.vf-top{padding:0 8px;gap:6px}.vf-pill{padding:0 11px}.vf-top h1 svg{display:none}}@media (max-width:460px){.vf-pill small{display:none}.vf-pill svg{display:none}.vf-pill{height:44px}}
@media (min-width:1040px){.vf-info{padding-right:16px}}
@media (max-height:760px){.vf-info h2{-webkit-line-clamp:2}}
@media (max-height:640px){.vf-chips{max-height:28px}.vf-hook{-webkit-line-clamp:1}.vf-rail>button{height:46px;width:52px}.vf-info{padding-top:12px}.vf-col{gap:6px}.vf-root .vf-shop{min-height:40px}}
@media (max-height:640px) and (max-width:380px){.vf-info{padding-bottom:10px}.vf-root .vf-info h2{font-size:23px}.vf-price strong{font-size:32px}}
@media (max-height:600px) and (max-width:380px){.vf-hook{display:none}}
@media (max-height:500px){.vf-chips,.vf-hook{display:none}.vf-rail small{display:none}.vf-rail>button{height:40px}.vf-rail{gap:4px}}
@media (prefers-reduced-motion:reduce){.vf-root *{animation:none!important;transition:none!important}.vf-feed{scroll-behavior:auto}}
`;
