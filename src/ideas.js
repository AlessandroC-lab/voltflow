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

/* Links that open something private: personal documents and mail, or addresses that carry a login code. They are never sent to a reading service by themselves. */
const PERSONAL = /^(docs|drive|mail|calendar|photos|meet|keep|accounts)\.google\.com$|(^|\.)(photos\.app\.goo\.gl|dropbox\.com|onedrive\.live\.com|1drv\.ms|sharepoint\.com|icloud\.com|wetransfer\.com|we\.tl|box\.com|outlook\.\w+(\.\w+)?|teams\.microsoft\.com|zoom\.us|slack\.com|web\.whatsapp\.com|wa\.me|paypal\.com)$|(^|\.)(local|internal|lan|home|localhost)$|^localhost$|^[\d.]+$|^\[/i;
const SECRET = /^(.*[-_])?(token|key|apikey|api_key|auth|authorization|sig|signature|session|sessionid|sid|password|passwd|pwd|secret|code|otp|invite|ticket|credential|jwt|rlkey|resourcekey|email)$/i;
export function isPrivate(url) {
  let u; try { u = new URL(url); } catch { return true; }
  return PERSONAL.test(u.hostname) || [...u.searchParams.keys()].some((k) => SECRET.test(k)) || /\/(reset|invite|verify|confirm|unsubscribe|magic|activate|oauth|signin|login|account|private)(\/|$)/i.test(u.pathname)
    || u.pathname.split("/").some((p) => /^[a-f0-9]{24,}$/i.test(p) || (p.length >= 32 && /^[A-Za-z0-9_]+$/.test(p) && /\d/.test(p) && /[a-z]/.test(p) && /[A-Z]/.test(p)));
}
/* These apps share a bare address that says nothing about what is behind it. */
const KINDS = [[/(^|\.)instagram\.com$/, /^\/(reels?|share\/reel|[\w.]+\/reel)\//, "Instagram reel", "Instagram post"], [/(^|\.)tiktok\.com$/, /./, "TikTok video"], [/(^|\.)(youtube\.com|youtu\.be)$/, /^\/shorts\//, "YouTube Short", "YouTube video"], [/(^|\.)(facebook\.com|fb\.watch)$/, /reel|watch|video/, "Facebook video", "Facebook post"], [/(^|\.)(pinterest\.\w+(\.\w+)?|pin\.it)$/, /./, "Pinterest pin"], [/(^|\.)(reddit\.com|redd\.it)$/, /^$/, "", "Reddit post"], [/(^|\.)(x|twitter)\.com$/, /^$/, "", "Post on X"]];
/* The maker is often in the address: tiktok.com/@name/video/1 */
const whoIn = (url) => (new URL(url).pathname.match(/^\/(@[\w.]{2,40})\/(video|photo|post)/) || new URL(url).pathname.match(/^\/([\w.]{2,40})\/(reel|p)\//) || [])[1] || "";
function kindOf(url) { const u = new URL(url); if (/(^|\.)youtube\.com$/.test(u.hostname) && /^\/(playlist|@|channel|c\/)/.test(u.pathname)) return /^\/playlist/.test(u.pathname) ? "YouTube playlist" : line(decodeURIComponent(u.pathname.split("/")[1]), 60).replace(/^channel$/, "YouTube channel"); const k = KINDS.find(([h]) => h.test(u.hostname)); return k ? (k[1].test(u.pathname) ? k[2] : k[3] || k[2]) : ""; }
/* Words apps add by themselves. They say nothing about the idea, so they are never kept as its title. */
const FILLER = /^(you ?tube|tik ?tok|instagram|facebook|reddit|pinterest|x|twitter|chrome|google)?[\s:–-]*(video|short|shorts|reel|post|link|clip|photo|pin|story|playlist|channel|live)?( (on|from|by|su|da|di) (you ?tube|tik ?tok|instagram|facebook|reddit|pinterest|x))?$/i, ASKS = /^(watch|check( out)?|look at|see|guarda|vedi|dai un'occhiata a)\b.{0,24}\b(video|short|reel|post|link|clip|this|it|questo)\b.{0,24}$/i;
export const isFiller = (t) => { const s = line(t, 200).replace(/[.!…]+$/, ""); return !s || FILLER.test(s) || ASKS.test(s); };
/* A caption shared with its hashtags reads better without them. */
const tidyShared = (l) => line(/#\w/.test(l) ? tidyCaption(l).title : l, 160);
/* Anything shared or pasted becomes an idea: a link, a link with words around it, or just words. */
export function makeIdea(text, now = Date.now()) {
  let raw = String(text || "").slice(0, 5000); if (!firstUrl(raw)) raw = raw.replace(/(^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,15}\/\S+)/i, "$1https://$2");   // "hackster.io/x", without https
  const u = firstUrl(raw), url = cleanUrl(u);
  const words = raw.split("\n").map((l) => tidyShared(l.replace(/\b(https?:\/\/|www\.|youtu\.be\/|(m\.)?youtube\.com\/)\S+/gi, " "), 160).replace(/^watch ["“](.+)["”] on youtube$/i, "$1").replace(/^(check (this )?out( this \w+)?|guarda( questo| questa)?( \w+)?|look at this|dai un'occhiata( a questo \w+)?)( on (instagram|tiktok))?[:!. ]*$/i, "").replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, "")).filter((l) => l.length > 2 && !(url && isFiller(l)));
  if (!url && !words.length) return null;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  const kind = url ? kindOf(url) : "", guess = url && (!kind || /^(Reddit|Pinterest)/.test(kind)) ? line(urlWords(new URL(url)).split("\n").filter((w) => /\s/.test(w)).sort((a, b) => b.length - a.length)[0] || "", 160) : "";
  return { id, url, title: words[0] || guess || (kind && whoIn(url) ? `${kind} by ${whoIn(url)}` : kind) || (siteOf({ url }) && `Link from ${siteOf({ url })}`), by: "", note: line(words.slice(1).filter((w) => w !== words[0]).join(" "), 2000), status: "todo", at: now, seen: 0, raw: !words.length, mine: !url, about: "", parts: [], orig: "", look: 0, tries: 0 };
}
/* A page's own title, unless it is the title of a login or error page. The site's name at the end goes. */
export function pageTitle(t) { const s = line(t, 200); return s.length < 6 || isFiller(s) || /log ?in|sign (in|up)|accedi|just a moment|access denied|attention required|not found|\b(403|404|429)\b|robot check|captcha|are you (a )?human|make your day|enable javascript|cookies?$/i.test(s) ? "" : line(s.replace(/\s[|•·–—-]\s[^|•·–—-]{2,30}$/, (m) => (s.length - m.length > 12 ? "" : m)), 160); }
/* Social posts: takes the caption and the author out of titles like `Name on Instagram: "caption"`, and hashtags and emoji out of the caption. */
export function tidyCaption(title, more = "") {
  let t = String(title || ""), by = "", text = String(more || "");
  const post = /^(.{1,80}?) (?:on|su|sur|auf) (?:Instagram|Facebook|Threads|TikTok|X|LinkedIn|Reddit)\s*[:|]\s*["“]?([\s\S]+?)["”]?\s*$/i, a = t.match(post); if (a) { by = line(a[1], 60); t = a[2]; }
  const who = t.match(/^(.{1,80}?)\s*(?:\(@[\w.]+\)\s*)?(?:on TikTok|\| TikTok|[•·] Instagram.*|[•·] Threads.*)$/i); if (!a && who && text.trim()) { by = line(who[1], 60); t = text; text = ""; }   // the name is in the title and the caption in the description
  const d = (text || t).match(/^[\d.,]+[KMB]? (?:likes?|mi piace)[^:]{0,120}?[-–] ([\w.]+)[^:]{0,60}:\s*["“]?([\s\S]+?)["”]?\.?\s*$/i); if (d) { by = by || d[1]; text = d[2]; if (!a || t.length < 12) t = d[2]; }
  t = t.replace(/^GitHub\s*[-–]\s*/i, "").replace(/\s*:\s*r\/\w+\s*$/i, "").replace(/^(Amazon\.\S+|AliExpress)\s*[:|]\s*/i, "");
  const plain = (x) => line(x.replace(/[\p{Extended_Pictographic}\ufe0f\u200d]+/gu, " ").replace(/https?:\/\/\S+/g, " "), 3000), bare = plain(t.replace(/#[\p{L}\p{N}_]+/gu, " ")).replace(/[\s.,;:|–-]+$/, ""), tags = plain((t.match(/#[\p{L}\p{N}_]+/gu) || []).filter((x) => !/^#(fyp|foryou\w*|viral|reels?|trending|parati|pertutti|perte|explore\w*|instagood|tiktok\w*|xyzbca)$/i.test(x)).slice(0, 6).join(" ").replace(/#/g, ""));
  const full = bare.length >= 6 ? bare : tags.length >= 4 ? tags : "", first = full.split(/(?<=[.!?])\s/)[0], short = first.length >= 15 ? first : full;
  return { title: short.length > 110 ? short.slice(0, 110).replace(/\s\S*$/, "") + "…" : short, by, text: [full.length > short.length || full.length > 110 ? full : "", plain(text) === full ? "" : text].filter(Boolean).join("\n") };
}
/* The first sentences of a page or description that say something, without links, hashtags and requests to subscribe. */
export function firstWords(text) {
  const rows = String(text || "").slice(0, 20000).replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, "$1").split("\n").map((l) => line(l.replace(/https?:\/\/\S+/g, " ").replace(/(^|\s)#\w+/g, " ").replace(/[*_`>#]+/g, " "), 400)).filter((l) => l.length >= 40 && !/subscribe|follow (me|us)|iscriviti|seguimi|patreon|affiliate|discount|sconto|cookie|log ?in|sign up|©|all rights|newsletter|sponsor/i.test(l) && (l.match(/[a-zà-ù]{3,}/gi) || []).length >= 6);
  const s = rows.slice(0, 2).join(" "); return s.length > 260 ? s.slice(0, 260).replace(/\s\S*$/, "") + "…" : s;
}
/* The gate for everything read from storage, a backup or another tab. */
export function validIdea(r) {
  if (!r || typeof r !== "object") return null;
  const url = r.url ? cleanUrl(firstUrl(String(r.url).slice(0, 2000))) : "", title = line(r.title, 160) || siteOf({ url }), id = typeof r.id === "string" && /^[a-z0-9]{6,40}$/i.test(r.id) ? r.id : ""; if (!id || !title) return null;
  const time = (v) => (Number(v) > 0 && Number(v) < Date.now() + DAY ? Number(v) : 0);
  return { id, url, title, by: line(r.by, 100), note: typeof r.note === "string" ? r.note.slice(0, 2000) : "", status: STATUS.some(([s]) => s === r.status) ? r.status : "todo", at: time(r.at) || Date.now(), seen: time(r.seen), raw: r.raw === true || (!!url && isFiller(title)),
    /* mine: the person chose this title, so nothing replaces it. Ideas saved before this existed count as chosen unless the title is filler. */
    mine: typeof r.mine === "boolean" ? r.mine : r.raw !== true && !(url && isFiller(title)), about: line(r.about, 600), parts: (Array.isArray(r.parts) ? r.parts : []).map((p) => line(p, 60)).filter(Boolean).slice(0, 10), orig: line(r.orig, 160), look: [1, 2, 3].includes(r.look) ? r.look : 0, tries: Number.isInteger(r.tries) && r.tries > 0 ? Math.min(r.tries, 9) : 0 };
}
export function validIdeas(v) { const out = []; for (const r of (Array.isArray(v) ? v : []).slice(0, MAX_IDEAS * 2)) { const i = validIdea(r); if (i && !out.some((x) => x.id === i.id) && !sameIdea(out, i)) out.push(i); } return out.slice(0, MAX_IDEAS); }
/* The idea to bring back: not done, at least three days old and not shown for two weeks. The one forgotten longest comes first. */
export function forgotten(list, now = Date.now()) { return list.filter((i) => i.status !== "done" && now - i.at >= 3 * DAY && now - i.seen >= 14 * DAY).sort((a, b) => (a.seen || a.at) - (b.seen || b.at))[0] || null; }
