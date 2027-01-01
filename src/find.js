/* Finds catalog gadgets named in a link, a video title, a description or any pasted text.
   Plain word matching on the phone: no AI. Everything read from outside is treated as text only. */

export function firstUrl(text) {
  const m = String(text || "").match(/\bhttps?:\/\/[^\s<>"')\]]+/i) || String(text || "").match(/\b(?:www\.|youtu\.be\/|(?:m\.)?youtube\.com\/)[^\s<>"')\]]+/i);
  if (!m) return null;
  try { const u = new URL(/^http/i.test(m[0]) ? m[0].replace(/^http:/i, "https:") : "https://" + m[0]); return u.hostname.includes(".") ? u : null; } catch { return null; }
}
export function youtubeId(u) {
  if (!u) return null;
  const h = u.hostname.replace(/^(www|m|music)\./, ""), p = u.pathname.split("/").filter(Boolean);
  const id = h === "youtu.be" ? p[0] : h === "youtube.com" || h === "youtube-nocookie.com" ? (p[0] === "watch" ? u.searchParams.get("v") : /^(shorts|live|embed|v)$/.test(p[0] || "") ? p[1] : null) : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
/* Shop addresses usually spell the product out: /products/m5stack-cardputer-adv */
export function urlWords(u) {
  let path = u.pathname; try { path = decodeURIComponent(path); } catch { /* keep it as it is */ }
  return path.split("/").filter((p) => /[a-z]{3}/i.test(p) && !/^(products?|collections?|dp|gp|item|items|shop|store|p|en|it|de|watch|shorts|reel|reels|video|blog|posts?|html?)$/i.test(p) && !/^[\w-]{11}$/.test(p)).map((p) => p.replace(/\.html?$/i, "").replace(/[-_+]+/g, " ")).join("\n");
}

export const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f™®©]/g, "")
  .replace(/\besp ?-?32[- ]?(s\d|c\d+|h2|p4)/g, "esp32$1").replace(/\b([b-hj-z])-(?=[a-z0-9]{2})/g, "$1")
  .replace(/\bt (?=(deck|beam|echo|display|embed|watch|pager|dongle|lora|qt)\b)/g, "t").replace(/\brg (?=\d)/g, "rg");
export const split = (s) => norm(s).match(/[a-z0-9]+(?:\.\d+)?/g) || [];
/* The part of a listing's name that says what it is, without the sales talk after it. */
const coreOf = (name) => { const c = name.split(/\s[-–—|]\s|[:(,|–—]|\s(?:with|for|per|compatible)\s/i).find((x) => split(x).length) || name; return [...new Set(split(c))].slice(0, 9); };
const PLAIN = new Set("your you our we us i its are be do did can will what which why when where not no more most just only every all any over under vs or by at as if so up out off the a an and of in on to my with for from this that is it new best pro mini max plus lite kit set board module development wireless bluetooth portable smart retro game console handheld gaming usb type black white red blue green gold silver case light lamp speaker keyboard mouse display screen sensor video review unboxing build project diy how make made top cool tech gadget gadgets watch camera audio home power fast charger magnetic classic original super ultra air one two three first world design color colour open wired ear earbuds headphones earphones true small big easy free music sound digital electronic system version edition device control remote starter station weather photo frame temperature handle play player tool tools work working battery power supply button buttons motion inside outside street city night day time clock key keys heart body space star water plant garden kitchen desk table book music voice phone card cards box stick ring pocket".split(" "));

export function buildIndex(items) {
  const df = new Map(), rows = items.map((item) => { const core = coreOf(item.name); new Set(split(item.name)).forEach((t) => df.set(t, (df.get(t) || 0) + 1)); return { item, core, brand: new Set(split(item.brand)) }; });
  const idf = (t) => Math.log((items.length + 1) / ((df.get(t) || 0) + 0.5)), by = new Map(), sku = new Map(), link = new Map();
  const strong = (t, brand) => !brand.has(t) && !PLAIN.has(t) && t.length > 1 && !/^\d+(\.\d+)?(mm|cm|m|v|w|a|g|gb|mb|mah|inch|x\d+)?$/.test(t) && (df.get(t) || 0) <= (/\d/.test(t) && /[a-z]/.test(t) ? 45 : 30);
  for (const r of rows) {
    r.w = r.core.map((t) => idf(t) * (r.brand.has(t) ? 0.35 : PLAIN.has(t) ? 0.6 : 1));
    r.core.forEach((t) => { if (strong(t, r.brand)) (by.get(t) || by.set(t, []).get(t)).push(r); });
    const m = String(r.item.mpn || "").toLowerCase(); if (m.length >= 6 && /\d/.test(m) && /[a-z]/.test(m)) sku.set(m, r);
    try { const u = new URL(r.item.url); link.set(u.hostname.replace(/^www\./, "") + u.pathname.toLowerCase(), r); } catch { /* no address */ }
  }
  const n = new Map(); items.forEach((i) => n.set(i.brand, (n.get(i.brand) || 0) + 1));
  const brands = new Set([...n].filter((x) => x[1] > 1).map((x) => split(x[0])).filter((x) => x.length === 1 && x[0].length > 2 && !PLAIN.has(x[0])).map((x) => x[0]));
  return { by, sku, link, brands, items };
}

const CHIPS = [
  [/\besp32-?(s2|s3|c2|c3|c5|c6|c61|h2|p4)\b/gi, (m) => "ESP32-" + m[1].toUpperCase()], [/\besp ?-?32\b(?!-?[sch]\d|-?p4)/gi, () => "ESP32"], [/\besp ?-?8266\b/gi, () => "ESP8266"],
  [/\b(rp2040|rp2350|nrf52840|sx1262|sx1276|cc1101|pn532|bme280|bme680)\b/gi, (m) => m[1].toUpperCase().replace("NRF", "nRF")],
  [/\braspberry pi (pico 2 ?w|pico 2|pico w|pico|zero 2 ?w|zero w|zero|[345])\b/gi, (m) => "Raspberry Pi " + m[1].toLowerCase().replace(/(\d) ?w$/, "$1 W").replace(/ w$/, " W").replace(/^[pz]/, (x) => x.toUpperCase())],
  [/\barduino (uno r4|uno q|uno|nano|mega|micro|leonardo|giga)\b/gi, (m) => "Arduino " + m[1].toLowerCase().replace(/\b[a-z]/g, (x) => x.toUpperCase())],
  [/\bmeshtastic\b/gi, () => "Meshtastic"], [/\bflipper zero\b/gi, () => "Flipper Zero"],
];
export const unwrap = (raw) => { try { let u = new URL(raw.replace(/[.,;:!?*_]+$/, "").replace(/^http:/i, "https:")); if (/(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === "/redirect" && u.searchParams.get("q")) u = new URL(u.searchParams.get("q").replace(/^http:/i, "https:")); return u.protocol === "https:" && u.hostname.includes(".") ? u : null; } catch { return null; } };
const SHOPLIKE = /(^|\.)(amzn\.(to|eu)|a\.co|amazon\.[a-z.]+|aliexpress\.(com|us)|ebay\.[a-z.]+|banggood\.com|adafruit\.com|sparkfun\.com|seeedstudio\.com|dfrobot\.com|waveshare\.com|tindie\.com|pololu\.com|digikey\.[a-z.]+|mouser\.[a-z.]+|kickstarter\.com|crowdsupply\.com|temu\.com)$/;

/* parts: [{ text, weight }], the title first. Returns the gadgets found, chips and boards named, and shop links. */
export function findProducts(index, parts) {
  const best = new Map(), chips = new Map(), links = new Map();
  const put = (r, score, why, at, close) => { const b = best.get(r.item.id); if (!b || score > b.score) best.set(r.item.id, { item: r.item, score, why, at, close }); };
  parts.forEach(({ text: whole, weight }, pn) => {
    const text = String(whole || "").slice(0, 60000);
    for (const [raw] of text.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
      const u = unwrap(raw); if (!u) continue;
      const host = u.hostname.replace(/^www\./, ""), path = u.pathname.toLowerCase().replace(/\/$/, ""), handle = (path.match(/\/products\/[^/]+$/) || [path])[0], hit = index.link.get(host + handle);
      if (hit) put(hit, 100 * weight, "its shop link", `u${host}${handle}`);
      else if (/^\/.{2,}/.test(path) && (SHOPLIKE.test(host) || /\/products?\//.test(path))) links.set(host + path, { url: u.href, host, words: urlWords(u).replace(/\n/g, " ").trim().slice(0, 70) });
    }
    const plain = text.replace(/https?:\/\/[^\s<>"')\]]+/gi, (m) => { const u = unwrap(m); return u && (index.link.size && /\/products?\//.test(u.pathname) || SHOPLIKE.test(u.hostname.replace(/^www\./, ""))) ? "\n" + urlWords(u) + "\n" : "\n"; });
    for (const [re, name] of CHIPS) for (const m of plain.matchAll(re)) { const n = name(m); chips.set(n, (chips.get(n) || 0) + weight); }
    for (const [m] of plain.toLowerCase().matchAll(/[a-z0-9][a-z0-9-]{4,}[a-z0-9]/g)) { const r = index.sku.get(m); if (r) put(r, 60 * weight, m.toUpperCase(), `s${m}`); }
    plain.split(/\n|[!?;•|]|\.\s/).slice(0, 1500).forEach((line, ln) => {
      const t = split(line); if (!t.length) return;
      t.forEach((tok, at) => {
        for (const r of index.by.get(tok) || []) {
          const lo = Math.max(0, at - r.core.length - 2), near = t.slice(lo, at + r.core.length + 3); let got = 0, lost = 0, first = Infinity, last = 0;
          r.core.forEach((c, n) => { const k = near.indexOf(c); if (k >= 0) { got += r.w[n]; first = Math.min(first, k); last = Math.max(last, k); } else lost += r.w[n] * (PLAIN.has(c) || r.brand.has(c) ? 0.3 : 1); });   // people leave out words like "handheld console", or the brand
          const cover = got / (got + lost); if (cover < 0.62 || got < 5.5) continue;
          put(r, got * cover * cover * weight, near.slice(first, last + 1).join(" "), `${pn}:${ln}:${at}`, cover < 0.85);
        }
      });
    });
  });
  const each = {}, found = [...best.values()].sort((a, b) => b.score - a.score || a.item.priceEur - b.item.priceEur);
  const items = found.filter((f) => (each[f.at] = (each[f.at] || 0) + 1) <= 3 && f.score >= found[0].score * 0.12).slice(0, 12);   // no more than three guesses for one mention
  const named = [...chips].sort((a, b) => b[1] - a[1]).map((c) => c[0]);
  return { items, chips: named.filter((c) => !named.some((o) => o !== c && o.startsWith(c + (c === "ESP32" ? "-" : " ")))).slice(0, 8), links: [...links.values()].slice(0, 8) };
}

/* Asked straight from YouTube: the title and channel only. */
export async function youtubeTitle(id) {
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`, { signal: AbortSignal.timeout(12000), credentials: "omit", referrerPolicy: "no-referrer" });
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
  const j = await r.json(); return { title: String(j.title || "").slice(0, 300), by: String(j.author_name || "").slice(0, 100) };
}
/* A public service that opens the page and sends back its text. It learns the link. For YouTube only the description is asked for,
   so the titles of suggested videos and the comments don't count as something the video names. */
const ask = async (url, headers) => {
  const r = await fetch("https://r.jina.ai/" + url, { signal: AbortSignal.timeout(40000), credentials: "omit", referrerPolicy: "no-referrer", headers: { Accept: "text/plain", ...headers } });
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
  const t = (await r.text()).slice(0, 200000), body = t.split(/^Markdown Content:\s*$/m).slice(1).join("\n") || t;
  return { title: ((t.match(/^Title:\s*(.+)$/m) || [])[1] || "").replace(/ - YouTube$/, "").slice(0, 300), text: body.slice(0, 60000) };
};
/* Cuts a whole YouTube page down to the description. */
export function descriptionOf(text) {
  const start = text.search(/^.*\b[\d.,]+[KMB]?\s+views\b.*$/im), from = start < 0 ? text : text.slice(start).replace(/^.*\n?/, "");
  const end = from.search(/^\W*(show less|show more|transcript|follow along using the transcript|show transcript|[\d.,]+[KMB]?\s+comments?|comments|up next|key moments|view all)\b.*$/im);
  return end > 60 ? from.slice(0, end) : from.slice(0, 9000);
}
export async function readPage(url, youtube) {
  if (!youtube) return ask(url);
  try { const p = await ask(url, { "X-Target-Selector": "#description-inline-expander", "X-Timeout": "20" }); if (p.text.trim().length > 20) return p; } catch (e) { if (/^4(01|02|03|29|51)$/.test(e.status)) throw e; }
  const p = await ask(url); return { ...p, text: descriptionOf(p.text) };
}
