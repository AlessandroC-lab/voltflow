/* Reads what is behind any link: its title, who made it and its text. Several readers are tried, because each site lets in different ones. */
import { readPage, firstUrl, youtubeId } from "./find.js";
import { pageTitle, firstWords, tidyCaption } from "./ideas.js";
const get = async (url, ms = 15000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const is = (u, re) => re.test(u.hostname);

async function jina(u) { const p = await readPage(u.href, false), c = tidyCaption(pageTitle(p.title)); return { ...c, text: pageTitle(p.title) ? [c.text, p.text].filter(Boolean).join("\n") : "" }; }
/* The preview other apps show for a link. A free service with a small number of uses a day, so it goes first only where the others are usually shut out. */
async function preview(u) { const { data: d = {} } = await get("https://api.microlink.io/?url=" + encodeURIComponent(u.href), 25000), t = tidyCaption(pageTitle(str(d.title, 3000)), str(d.description, 3000)); return { ...t, by: t.by || str(d.author, 100) }; }

/* Returns { title, by, text }; every part may be empty. `need` is false when the idea already has a good title. */
export async function readLink(url, need = true) {
  const u = firstUrl(url); if (!u) return { title: "", by: "", text: "" };
  if (youtubeId(u)) { const p = await readPage("https://www.youtube.com/watch?v=" + youtubeId(u), true); return { title: "", by: "", text: p.text }; }
  const out = { title: "", by: "", text: "" }, walled = is(u, /(^|\.)(tiktok|instagram|facebook|threads|linkedin)\.(com|net)$|(^|\.)fb\.watch$/);
  const readers = walled ? [preview, jina] : [jina, preview];
  for (const read of readers) {
    if (read === preview && !need) continue;   // few a day: kept for links without a title
    try { const r = await read(u); out.title = out.title || r.title; out.by = out.by || r.by || ""; if (firstWords(r.text).length > firstWords(out.text).length || !out.text) out.text = r.text || out.text; } catch { /* the next one */ }
    if ((out.title || !need) && (out.title.length > 20 || firstWords(out.text))) break;
  }
  return out;
}
