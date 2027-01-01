// Offline support. The app shell is cached per build; the catalog is always fetched fresh when online.
const SHELL = "voltflow-shell-8c3b7ed90a", DATA = "voltflow-data", PHOTOS = "voltflow-photos", MAX_PHOTOS = 150;
const FILES = ["./", "./app.js", "./title.woff2", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", (e) => e.waitUntil((async () => {
  await (await caches.open(SHELL)).addAll(FILES.map((f) => new Request(f, { cache: "reload" })));
  try { const c = await caches.open(DATA); if (!(await c.match("./catalog.json"))) await c.add("./catalog.json"); } catch { /* the page fetches it too */ }
  await self.skipWaiting();
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("voltflow-") && ![SHELL, DATA, PHOTOS].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET") return;
  if (url.origin === location.origin && url.pathname.endsWith("/catalog.json")) e.respondWith((async () => {
    const c = await caches.open(DATA);
    try { const r = await fetch(request, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw 0; await c.put("./catalog.json", r.clone()); return r; }
    catch {
      const hit = await c.match("./catalog.json"); if (!hit) return Response.error();
      return new Response(hit.body, { headers: { "content-type": "application/json", "x-voltflow-saved": "1" } });
    }
  })());
  else if (url.origin === location.origin && url.pathname.endsWith("/found.json")) return;
  else if (url.origin === location.origin) e.respondWith((async () => (await (await caches.open(SHELL)).match(request.mode === "navigate" ? "./" : request)) || fetch(request))());
  else if (url.hostname === "cdn.shopify.com" && request.mode === "cors") e.respondWith((async () => {
    const c = await caches.open(PHOTOS), hit = await c.match(request); if (hit) return hit;
    const r = await fetch(request);
    if (r.ok) { const copy = r.clone(); e.waitUntil((async () => { try { await c.put(request, copy); const k = await c.keys(); for (const old of k.slice(0, Math.max(0, k.length - MAX_PHOTOS))) await c.delete(old); } catch { /* storage full */ } })()); }
    return r;
  })());
});
