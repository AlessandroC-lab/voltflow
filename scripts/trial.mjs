// One slow read of each shop that may join the list. A shop that refuses twice is dropped. Nothing here reaches the app.
import fs from "node:fs"; import zlib from "node:zlib";
const SHOPS = ["openelab.io", "lab401.com", "kreafunk.com", "mygizzmo.com", "iniushop.com", "eu.esrtech.com"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), report = {};
async function get(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "voltflow-catalog/1.0 (personal catalog)" } });
    if (r.ok) return r;
    if (r.status !== 429 || i) throw new Error("HTTP " + r.status);
    await sleep(Math.min(90, +r.headers.get("retry-after") || 60) * 1000);
  }
}
fs.mkdirSync("out", { recursive: true });
await Promise.all(SHOPS.map(async (host, n) => {
  await sleep(n * 1500); const raw = [], o = (report[host] = {});
  try {
    for (let page = 1; page <= 40; page++) {
      const { products } = await (await get(`https://${host}/products.json?limit=250&country=IT&page=${page}`)).json();
      raw.push(...products); o.read = raw.length; if (products.length < 250) break; await sleep(2000);
    }
    const p = raw.find((x) => +x.variants[0].price > 0);
    const { product } = await (await get(`https://${host}/products/${encodeURIComponent(p.handle)}.json?country=IT`)).json();
    o.currency = product.variants[0].price_currency; o.same = product.variants[0].price === p.variants[0].price;
  } catch (e) { o.error = e.message; }
  try { const m = await (await get(`https://${host}/meta.json`)).json(); o.meta = { country: m.country, currency: m.currency, italy: (m.ships_to_countries || []).includes("IT") }; } catch (e) { o.metaError = e.message; }
  if (raw.length) fs.writeFileSync(`out/${host}.json.gz`, zlib.gzipSync(JSON.stringify(raw.map(({ images, options, ...x }) => ({ ...x, images: (images || []).slice(0, 1).map((i) => ({ src: i.src })), body_html: String(x.body_html || "").slice(0, 6000) })))));
}));
fs.writeFileSync("out/report.json", JSON.stringify(report, null, 1)); console.log(report);
