/* Reads the products a video description or page lists: "Name - link", a link under its name, or a numbered list.
   Plain rules, no AI. Everything here comes from outside and is only ever shown as text. */
import { findProducts, unwrap, urlWords, norm, split } from "./find.js";
import { buildModels, mentions, identify, listed, withPart, mostly, otherMaker, clashes, words } from "./match.js";

const NOT_PRODUCT_HOST = /(^|\.)(youtube\.com|youtu\.be|instagram\.com|tiktok\.com|twitter\.com|x\.com|facebook\.com|fb\.me|threads\.net|threads\.com|bsky\.app|linkedin\.com|patreon\.com|ko-fi\.com|buymeacoffee\.com|paypal\.(com|me)|discord\.(gg|com)|t\.me|twitch\.tv|reddit\.com|spotify\.com|soundcloud\.com|epidemicsound\.com|artlist\.io|github\.com|gitlab\.com|wikipedia\.org|google\.com|goo\.gl|linktr\.ee|beacons\.ai|jina\.ai|creativecommons\.org|medium\.com|substack\.com)$/;
const SHOP = /(^|\.)(amzn\.(to|eu|com|asia)|a\.co|link\.amazon|amazon\.[a-z.]+|aliexpress\.[a-z.]+|ebay\.[a-z.]+|ebay\.us|banggood\.com|geni\.us|kit\.co|howl\.(me|link)|bhpho\.to|bhphotovideo\.com|bestbuy\.com|walmart\.com|walmrt\.us|newegg\.[a-z.]+|pxf\.io|sjv\.io|shop-links\.co|shopstyle\.it|rstyle\.me|avantlink\.com|adafruit\.com|sparkfun\.com|seeedstudio\.com|dfrobot\.com|waveshare\.com|tindie\.com|pololu\.com|digikey\.[a-z.]+|mouser\.[a-z.]+|kickstarter\.com|crowdsupply\.com|temu\.com|temu\.to|thepihut\.com|lilygo\.cc|m5stack\.com|mediamarkt\.[a-z.]+|unieuro\.it|idealo\.[a-z.]+)$/;
const SHORT = /(^|\.)(bit\.ly|tinyurl\.com|cutt\.ly|rebrand\.ly|shorturl\.at|ow\.ly|tidd\.ly)$/;
const NOT_PRODUCT = /\b(subscribe|follow|instagram|insta|twitter|tiktok|facebook|patreon|discord|website|blog|newsletter|(my|our|the|this|youtube|second|main) channel|^channel|podcast|merch|sponsor me|support (me|us|the)|donat|member(ship)?|e-?mail|business|(?<!non-)contact|music( by| from|:)|^music$|song|track|playlist|soundtrack|source code|the code|github|gerber|schematic|stl files?|3d files?|tutorial|wiki|docs|documentation|article|news|privacy|terms|cookie|sign (in|up)|log ?in|share|comments?|previous video|next video|my (last )?video|watch (next|more)|full video|playlist|socials?|links? (in|to my)|all (the )?links|disclosure|disclaimer|website|home ?page|learn more|read more|giveaway|coupon|discount code|free trial|about us|shipping|returns|ftc|affiliate|iscriviti|iscrivetevi|seguimi|seguici|seguitemi|telegram|canale|offerte|sconto|sconti|codice|musica|collabora(zioni)?|sito( web)?|contatti|contattami|abbonati|sostieni|donazioni|negozio|spedizione|articolo|guida|scopri di più)\b/i;
const GEAR = /\b(camera|filming|recording|studio|video|youtube|my|our|streaming|production) (gear|equipment|set-?up|kit)|(gear|equipment|tools?) (i|we|that i) (use|film|record)|(gear|equipment)( used)? (to|for) (film|record|mak|shoot)|what i (use|film)|(la )?(mia|nostra) (attrezzatura|strumentazione)|attrezzatura (video|usata|che uso)|(con cosa|come) (registro|filmo)|i miei strumenti/i;
const GENERIC = /^(here|link|links|buy( it| now| here)?|shop( now| here)?|get (it|yours)( here)?|check (the |current |latest )?(price|it out|here)|(view |see |buy |find |check price |price )?(it )?(at|on|from|in) \w+|amazon( \w{2,7})?|aliexpress|ebay|official (site|store)|product (page|link)|price|order( now| here)?|purchase|click here|us|uk|eu|it|de|fr|es|ca|website|store|dp|global|english|italia|qui|acquista( qui| ora)?|compra( qui| ora)?|prezzo|offerta|sito ufficiale|lo trovi qui|link (amazon|acquisto|prodotto))$/i;
const TALK = /^(intro(duction)?|outro|conclusion|final thoughts|summary|verdict|overview|start|end|welcome|thanks|bonus|testing|unboxing|setup|pros|cons|price|pricing|specs|sound( quality)?|design|battery|comparison|results?|which|what|why|how|who|when|do|is|are|my|our|we|the best|honourable|honorable)\b/i;

/* The product's name without bullets, times, numbers, prices and sales talk. */
export function cleanLabel(raw) {
  let s = String(raw || "").replace(/[\u200b-\u200f\ufe0f]/g, "").replace(/\*\*|__|`/g, "").replace(/^#+\s*/, "")
    .replace(/[\p{Extended_Pictographic}\u2190-\u21ff\u2300-\u27bf\u2900-\u2bff━─═▬■□●○]+/gu, " ").replace(/\[(amazon|affiliate|ad|paid|aliexpress)[^\]]*\]|\((affiliate|paid|ad|amazon|offerta|in offerta|sconto|link)[^)]*\)/gi, " ");
  s = s.trim().replace(/^\s*(?:[-*•·–—>|»›✓]\s*)+/, "").replace(/^\s*\(?\d{1,2}:\d{2}(?::\d{2})?\)?\s*[-–—:|]?\s*/, "").replace(/^\s*(?:(?:no|num|item|#)\.?\s*)?\d{1,2}\s*[.):]\s+/i, "").replace(/^\s*\d{1,2}\s*[.)]\s+/, "");
  s = s.replace(/\(\s*~?[$€£][^)]*\)|~?[$€£]\s?\d[\d.,]*|\d[\d.,]*\s?[$€£]/g, " ").replace(/^(check out|get|try|buy|grab|see|shop|order|here'?s|meet)\s+(the |my |your |our )?/i, "").replace(/^(acquista|compra|trovi|prendi|ecco|scopri)\s+(qui\s+)?((il|lo|la|le|gli|i|un|una)\s+|l['’])?/i, "").trim().replace(/\s+(today|here|now|on amazon|at amazon|from amazon)\s*$/i, "");
  return s.replace(/\s+/g, " ").replace(/^[\s\-–—:|,.>]+|[\s\-–—:|,>(\[]+$/g, "").trim();
}
/* "Nomad Stand One Max: charges my iPhone" names the product before the talk. */
const nameOf = (label) => { const c = label.split(/\s[-–—|]\s|:\s|\s—|;\s/)[0].trim(); return split(c).length ? c : label; };
const okName = (s) => s.length >= 3 && s.length <= 90 && split(s).length <= 14 && /[a-z]{2}/i.test(s) && !GENERIC.test(s) && !NOT_PRODUCT.test(s);

/* Turns "[text](address)" into "text address", one per line, and removes pictures. */
export function plainLinks(text) {
  return String(text || "").replace(/!\[[^\]\n]{0,300}\]\([^)\s]{0,2000}\)/g, " ").replace(/\[([^\]\n]{0,300})\]\((https?:\/\/[^)\s]{1,2000})[^)\n]{0,300}\)/g, (_, t, u) => (/^\s*(https?:\/\/|www\.)|^\s*[\w.-]+\.\w{2,}\//i.test(t) ? ` ${u} ` : `${t} ${u} \n`));
}

export function citedIn(input, { page = false, chapters = false } = {}) {
  const out = [], lines = plainLinks(String(input || "").slice(0, 60000)).split(/\n/).map((l) => l.trim()).filter(Boolean).slice(0, 2500).map((l) => l.slice(0, 1200)), had = new Set();
  const add = (name, url, how) => { const k = split(name).join(" "); if (!k || had.has(k)) return; had.add(k); out.push({ name: name.slice(0, 90), url, how }); };
  const shops = lines.map((l) => { const m = l.match(/https?:\/\/[^\s<>"')\]]+/i), u = m && unwrap(m[0]), h = u && u.hostname.replace(/^www\./, ""); return !!u && (SHOP.test(h) || SHORT.test(h)); });
  let before = "", gear = false;
  lines.forEach((line, n) => {
    const m = line.match(/https?:\/\/[^\s<>"')\]]+/i);
    if (!m) { before = line; if (/^[^a-z]*$/.test(line) ? /[A-Z]{3}/.test(line) : /:\W*$/.test(line) || /\b(gear|equipment)\b/i.test(line)) gear = line.length < 90 && GEAR.test(line); return; }
    const cut = /(\.\.\.|…)$/.test(m[0]), u = unwrap(m[0]); if (!u) return;
    const host = u.hostname.replace(/^www\./, ""), path = u.pathname.toLowerCase();
    if (NOT_PRODUCT_HOST.test(host)) { before = ""; return; }
    const shop = SHOP.test(host) || /\/(products?|collections|dp|gp\/product|p|item)\/./.test(path), known = shop || SHORT.test(host);
    if (/\/(article|news|blog|wiki|docs?|support|help|legal|tag|category|author|discount|coupon|pages)s?\//.test(path)) { before = ""; return; }
    if (page ? !shop : !known && (path.length < 3 || !shops.slice(Math.max(0, n - 2), n + 3).some(Boolean))) { before = ""; return; }
    let label = cleanLabel(line.slice(0, m.index)), own = nameOf(label);
    if (!okName(own)) { const after = cleanLabel(line.slice(m.index + m[0].length).replace(/https?:\/\/\S+/g, "")); own = nameOf(after); }
    if (!okName(own) && !page && before) own = nameOf(cleanLabel(before));
    if (NOT_PRODUCT.test(label) && !shop) { before = ""; return; }
    /* No words beside it, but the address spells the product out: /Elgato-Stream-Deck-MK-2/dp/B097 */
    if (!okName(own) && shop && !page) { const slug = urlWords(u).split("\n").filter((x) => /\s/.test(x)).sort((a, b) => b.length - a.length)[0]; if (slug) own = slug.split(" ").slice(0, 10).join(" ").replace(/\b[a-z]/g, (x) => x.toUpperCase()); }
    if (okName(own)) { add(own, cut ? null : u.href, gear ? "gear" : "link"); }
    before = "";
  });
  out.sort((a, b) => (a.how === "gear") - (b.how === "gear"));   // the creator's own camera and lights come last
  if (page) return out.slice(0, 40);
  /* Numbered lists without links: at least three in a row. */
  let run = [], prev = null; const close = () => { if (run.length >= 3) run.forEach((x) => add(x, null, "list")); run = []; prev = null; };
  lines.forEach((line) => {
    const m = line.replace(/^[^\w#(]+/, "").match(/^#?(\d{1,2})\s?[.)]\s+(.{2,})$/); if (!m) return;
    if (prev !== null && Math.abs(+m[1] - prev) !== 1) close();
    prev = +m[1]; const name = nameOf(cleanLabel(m[2].replace(/https?:\/\/\S+/g, ""))); if (okName(name) && split(name).length <= 9 && !TALK.test(name)) run.push(name);
  });
  close();
  /* Chapters name the products in "top ten" videos. */
  if (chapters && !out.length) lines.forEach((line) => { const m = line.match(/^\W{0,3}\d{1,2}:\d{2}(?::\d{2})?\W{1,4}(.{3,80})$/); if (!m) return; const name = nameOf(cleanLabel(m[1])); if (okName(name) && !TALK.test(name) && /[A-Z0-9]/.test(name)) add(name, null, "chapter"); });
  return out.slice(0, 40);
}

const VARIANT = /^(pro|max|plus|mini|ultra|lite|se|air|neo|nano|ii|iii|gen|\d{1,2})$/;
/* A match is only sure when model numbers and words like "Pro" agree in both names. */
export function sameModel(name, item) {
  const a = split(name.replace(/\b(\d+(\.\d+)?\s?(mm|w|k|h|mah|hz|gb|inch|in)|20[12]\d)\b/gi, " ")), b = new Set(split(item.name)), all = [...b].join("");
  const model = a.filter((t) => /\d/.test(t) || VARIANT.test(t)); if (!model.every((t) => b.has(t) || (t.length > 3 && all.includes(t)))) return false;
  const core = split(item.name.split(/\s[-–—|]\s|[:(,|–—]|\s(?:with|for|per)\s/i)[0]), text = new Set(a);
  return core.filter((t) => VARIANT.test(t) || (/\d/.test(t) && /[a-z]/.test(t) && !/^\d+(mm|dd|ba|w|k|mah)$/.test(t))).every((t) => text.has(t) || a.join("").includes(t));
}

/* The catalog's product for one exact name, or null. address: where its link goes, if it has one. */
export function twinOf(index, name, address) {
  const known = modelsOf(index), list = split(name), wrongBrand = (i) => list.some((w) => index.brands.has(w) && !norm(i.brand + " " + i.name + " " + i.merchant).includes(w));
  const linked = address ? findProducts(index, [{ text: address, weight: 1 }]).items.find((f) => f.score >= 100) : null; if (linked) return linked.item;
  const exact = identify(known, name, address ? urlWords(new URL(address)) : ""); if (exact) return exact;
  const hit = findProducts(index, [{ text: name, weight: 1 }]).items.find((f) => !f.close && !wrongBrand(f.item) && !otherMaker(name, f.item) && sameModel(name, f.item));
  return hit ? hit.item : listed(index.items, name) || withPart(index.items, name);
}
/* Everything the link names: the listed products first, each with its catalog twin when there is a sure one. */
const models = new WeakMap();
const modelsOf = (index) => models.get(index) || models.set(index, buildModels(index.items)).get(index);
export function readCited(index, { title = "", text = "", page = false, extra = [] }) {
  const listy = /\b(top|best|\d+|gadgets?|finds|must.?haves?|essentials|favou?rite)\b/i.test(title);
  const known = modelsOf(index), cited = citedIn(text, { page, chapters: listy }).map((c) => ({ ...c, item: twinOf(index, c.name, c.url) }));
  const got = new Set(cited.filter((c) => c.item).map((c) => c.item.id));
  /* Next, gadgets named in running text. */
  const free = findProducts(index, [...extra, { text: title, weight: 2 }, { text: page ? "" : plainLinks(text), weight: 1 }]);
  /* One ordinary word, like "noise" or "access", is no evidence unless it is the whole model name. */
  const solid = (f) => { if (f.score >= 100) return true; const w = split(f.why); if (w.length > 1 || /\d/.test(w[0] || "")) return true; const own = split(f.item.name.split(/\s[-–—|]\s|[:(,|–—]/)[0]).filter((t) => !split(f.item.brand).includes(t)); return own.length === 1 && own[0] === w[0] && (w[0].length > 6 || /\b[a-z]-[a-z]/i.test(f.item.name)); };
  const lines = [title, ...extra.map((x) => x.text), ...(page ? [] : plainLinks(text).replace(/https?:\/\/\S+/g, " ").split(/\n|[!?;•|]|\.\s/))].slice(0, 1500);
  const spotted = new Map(); lines.forEach((l) => mentions(known, l).forEach((m) => { const s = spotted.get(m.item.id); if (!s) spotted.set(m.item.id, { item: m.item, score: 90, why: m.why, used: m.used }); }));
  const taken = new Set([...[...spotted.values()].flatMap((m) => m.used), ...cited.filter((c) => c.item).flatMap((c) => [...words(c.name), ...words(c.item.name), ...(c.url ? words(urlWords(new URL(c.url))) : [])])]);   // words already explained by a sure match don't count for another product
  const inside = (f) => free.items.some((o) => o !== f && o.score > f.score && ` ${o.why} `.includes(` ${f.why} `) && o.why !== f.why);   // "ZSN Pro" within "ZSN Pro X"
  const rest = free.items.filter((f) => !inside(f) && !got.has(f.item.id) && !spotted.has(f.item.id) && solid(f) && (f.score >= 100 || !words(f.why).every((w) => taken.has(w))));
  const sure = [...[...spotted.values()].filter((m) => !got.has(m.item.id) && !cited.some((c) => c.item && c.item.brand === m.item.brand && identify(known, c.name) && words(m.why).every((w) => words(c.name).includes(w)))), ...rest.filter((f) => f.score >= 100 || (!f.close && sameModel(f.why, f.item) && mostly(f.item, f.why) && !lines.some((l) => clashes(l, f.why, f.item))))].slice(0, 12);
  return { cited, items: sure, maybe: cited.length + sure.length > 2 ? [] : rest.filter((f) => !sure.includes(f)).slice(0, 4), chips: free.chips };
}
