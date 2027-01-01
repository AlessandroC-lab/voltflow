/* "Search now": asks this app's own GitHub project to read the shops again. The phone can't read them itself, because shops
   don't let other pages do so. It needs a GitHub key that may only start jobs in this one project; the key stays on the phone. */
const [, OWNER, REPO] = (typeof location === "undefined" ? "" : location.hostname + location.pathname).match(/^([a-z0-9-]+)\.github\.io\/([\w.-]+)/i) || [];
export const PROJECT = OWNER ? `${OWNER}/${REPO}` : "";
const API = `https://api.github.com/repos/${PROJECT}/actions/workflows/daily.yml`;
export const RUN_PAGE = `https://github.com/${PROJECT}/actions/workflows/daily.yml`;
export const KEY_PAGE = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent("Voltflow search")}&description=${encodeURIComponent("Lets the Voltflow app start a shop search")}&target_name=${OWNER}&expires_in=365&actions=write`;
export const RECENT_MS = 10 * 60e3;   // shops read less than this long ago are not asked again

export const readKey = (text) => (String(text).match(/^\s*(github_pat_[A-Za-z0-9_]{20,250})\s*$/) || [])[1] || null;
export const keyProblem = (text) => (/^\s*gh[a-z]_/.test(text) ? "That is another type of key, which can do far more than this app needs. Make a fine-grained one." : "That doesn't look like the key. It starts with github_pat_.");

async function ask(key, path, body) {
  let r;
  try {
    r = await fetch(API + path, { method: body ? "POST" : "GET", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000), body: body && JSON.stringify(body),
      headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + key } });
  } catch { throw Object.assign(new Error("GitHub couldn't be reached. Check your connection."), { net: true }); }
  if (r.status === 401) throw Object.assign(new Error("GitHub no longer accepts the key. It may have expired, so make a new one."), { key: true });
  if (r.status === 403 || r.status === 404) throw Object.assign(new Error("The key isn't allowed to start searches. Check that it covers this project and that Actions is set to Read and write."), { key: true });
  if (!r.ok) throw new Error(`GitHub answered with an error (${r.status}). Try again later.`);
  return r.status === 204 ? null : r.json().catch(() => null);
}
export const start = (key, label) => ask(key, "/dispatches", { ref: "main", inputs: { category: label } });
/* Asks the same job to check the shops found for one product, or to forget one. */
export const request = (key, what) => ask(key, "/dispatches", { ref: "main", inputs: { request: JSON.stringify(what) } });
/* The newest hand-started job right now. Asked before starting one, so an older job is never taken for the new one. */
const runs = async (key) => ((await ask(key, "/runs?event=workflow_dispatch&per_page=5")) || {}).workflow_runs || [];
export async function newest(key) { const r = (await runs(key)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]; return r ? { at: Date.parse(r.created_at), id: r.id } : { at: 0, id: null }; }
/* "running", "done" or "failed" for the job started after `before`; null while GitHub hasn't listed it yet. */
export async function progress(key, before) {
  const run = (await runs(key)).find((x) => { const at = Date.parse(x.created_at); return at > before.at || (at === before.at && x.id !== before.id); });
  return !run ? null : run.status !== "completed" ? "running" : run.conclusion === "success" ? "done" : "failed";
}
/* The shops that sell this category, and when the one read longest ago was read. */
export function shopsFor(catalog, cat) {
  const names = [...new Set(catalog.items.filter((i) => !cat || i.category === cat).map((i) => i.merchant))];
  return { names, oldest: Math.min(...names.map((n) => Date.parse((catalog.shops[n] || {}).checkedAt) || 0)) };
}
