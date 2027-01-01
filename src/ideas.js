/* My ideas: projects seen online and kept for later. Plain rules, stored only on this phone. */
import { firstUrl, youtubeId, urlWords } from "./find.js";
export const MAX_IDEAS = 1000, STATUS = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]];
const DAY = 864e5, line = (s, n) => String(typeof s === "string" ? s : "").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const TRACKING = /^(utm_\w+|fbclid|gclid|igshid?|igsh|si|feature|pp|ref_src|mibextid|share_id|_t|_r|is_from_webapp|sender_device)$/i;

/* One address per page: the same video shared twice, or with tracking added, is the same idea. */
export function cleanUrl(u) {
  if (!u || u.protocol !== "https:" || u.username) return "";
  const id = youtubeId(u); if (id) return (/^\/shorts\//.test(u.pathname) ? "https://www.youtube.com/shorts/" : "https://www.youtube.com/watch?v=") + id;
  const c = new URL(u.href); c.hash = ""; [...c.searchParams.keys()].forEach((k) => TRACKING.test(k) && c.searchParams.delete(k));
  return c.href.length <= 1500 ? c.href : "";
}
const keyOf = (i) => { const u = i.url && firstUrl(i.url), id = u && youtubeId(u); return id ? "yt:" + id : i.url ? i.url.replace(/^https:\/\/(www\.|m\.)?/, "").replace(/\/$/, "").toLowerCase() : "t:" + i.title.toLowerCase(); };
export const sameIdea = (list, i) => list.find((x) => keyOf(x) === keyOf(i)) || null;
export const siteOf = (i) => { try { return new URL(i.url).hostname.replace(/^(www|m)\./, ""); } catch { return ""; } };

/* These apps share a bare address that says nothing about what is behind it. */
const KINDS = [[/(^|\.)instagram\.com$/, /^\/(reels?|share\/reel|[\w.]+\/reel)\//, "Instagram reel", "Instagram post"], [/(^|\.)tiktok\.com$/, /./, "TikTok video"], [/(^|\.)(youtube\.com|youtu\.be)$/, /^\/shorts\//, "YouTube Short", "YouTube video"], [/(^|\.)(facebook\.com|fb\.watch)$/, /reel|watch|video/, "Facebook video", "Facebook post"], [/(^|\.)(pinterest\.\w+(\.\w+)?|pin\.it)$/, /./, "Pinterest pin"], [/(^|\.)(reddit\.com|redd\.it)$/, /^$/, "", "Reddit post"], [/(^|\.)(x|twitter)\.com$/, /^$/, "", "Post on X"]];
function kindOf(url) { const u = new URL(url), k = KINDS.find(([h]) => h.test(u.hostname)); return k ? (k[1].test(u.pathname) ? k[2] : k[3] || k[2]) : ""; }
/* Anything shared or pasted becomes an idea: a link, a link with words around it, or just words. */
export function makeIdea(text, now = Date.now()) {
  const raw = String(text || "").slice(0, 5000), u = firstUrl(raw), url = cleanUrl(u);
  const words = raw.split("\n").map((l) => line(l.replace(/\b(https?:\/\/|www\.|youtu\.be\/|(m\.)?youtube\.com\/)\S+/gi, " "), 160).replace(/^watch ["“](.+)["”] on youtube$/i, "$1").replace(/^(check (this )?out( this \w+)?|guarda( questo| questa)?( \w+)?|look at this|dai un'occhiata( a questo \w+)?)( on (instagram|tiktok))?[:!. ]*$/i, "").replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, "")).filter((l) => l.length > 2);
  if (!url && !words.length) return null;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  const kind = url ? kindOf(url) : "", guess = url && (!kind || /^(Reddit|Pinterest)/.test(kind)) ? line(urlWords(new URL(url)).split("\n").filter((w) => /\s/.test(w)).sort((a, b) => b.length - a.length)[0] || "", 160) : "";
  return { id, url, title: words[0] || guess || kind || siteOf({ url }), by: "", note: line(words.slice(1).filter((w) => w !== words[0]).join(" "), 2000), status: "todo", at: now, seen: 0, raw: !words.length };
}
/* The gate for everything read from storage, a backup or another tab. */
export function validIdea(r) {
  if (!r || typeof r !== "object") return null;
  const url = r.url ? cleanUrl(firstUrl(String(r.url).slice(0, 2000))) : "", title = line(r.title, 160) || siteOf({ url }), id = typeof r.id === "string" && /^[a-z0-9]{6,40}$/i.test(r.id) ? r.id : ""; if (!id || !title) return null;
  const time = (v) => (Number(v) > 0 && Number(v) < Date.now() + DAY ? Number(v) : 0);
  return { id, url, title, by: line(r.by, 100), note: typeof r.note === "string" ? r.note.slice(0, 2000) : "", status: STATUS.some(([s]) => s === r.status) ? r.status : "todo", at: time(r.at) || Date.now(), seen: time(r.seen), raw: r.raw === true };
}
export function validIdeas(v) { const out = []; for (const r of (Array.isArray(v) ? v : []).slice(0, MAX_IDEAS * 2)) { const i = validIdea(r); if (i && !out.some((x) => x.id === i.id) && !sameIdea(out, i)) out.push(i); } return out.slice(0, MAX_IDEAS); }
/* The idea to bring back: not done, at least three days old and not shown for two weeks. The one forgotten longest comes first. */
export function forgotten(list, now = Date.now()) { return list.filter((i) => i.status !== "done" && now - i.at >= 3 * DAY && now - i.seen >= 14 * DAY).sort((a, b) => (a.seen || a.at) - (b.seen || b.at))[0] || null; }
