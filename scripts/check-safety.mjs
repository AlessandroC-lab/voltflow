// Attacks the shop checker with made-up shops and answers. Nothing here touches the internet. Run: npm test
import fs from "node:fs";
process.env.HTTPS_PROXY = "test"; delete process.env.REQUEST;
const { add, goodHost, privateIp, productOn, isSame, ownStore, bornAt, whoisDate } = await import("./add-shops.mjs");
const { readShops } = await import("../src/shops.js"), { tidy } = await import("../src/watch.js");
let bad = 0, n = 0; const ok = (what, pass) => { n++; if (!pass) { bad++; console.error("FAIL", what); } };
const FILE = new URL("../public/found.json", import.meta.url), before = fs.readFileSync(FILE, "utf8");
const ld = (o) => `<html><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Sony WH-1000XM5 Headphones", brand: "Sony", offers: { price: 279, priceCurrency: "EUR", availability: "https://schema.org/InStock" }, ...o })}</script></html>`;
const old = "2012-01-01T00:00:00Z", young = new Date(Date.now() - 90 * 864e5).toISOString(), page = (b, h = {}, s = 200) => new Response(b, { status: s, headers: h });
let pages = {}, ages = {}, called = [];
globalThis.fetch = async (u) => {
  const x = new URL(u); called.push(x.href);
  if (x.hostname === "data.iana.org") return page(JSON.stringify({ services: [[["shop"], ["https://registry.test/"]]] }));
  if (/^(registry\.test|rdap\.verisign\.com)$/.test(x.hostname)) { const d = ages[x.pathname.split("/").pop()]; return d ? page(JSON.stringify({ events: [{ eventAction: "registration", eventDate: d }] })) : page("", {}, 404); }
  if (x.hostname === "archive.org") return page("{}");
  const p = pages[x.hostname + x.pathname]; return p ? p() : page("", {}, 404);
};
const shop = (o) => ({ name: "Shop", host: "www.good.com", url: "https://www.good.com/p", rating: 4.5, reviews: 500, official: false, eu: true, ...o });
const go = async (s, body = () => page(ld({})), age = old) => { const h = s.host.replace(/^www\./, ""); pages = { [s.host + "/p"]: body }; ages = { [h]: age }; called = []; fs.writeFileSync(FILE, '{"shops":[],"last":null}'); const f = await add(JSON.stringify({ id: "testid0001", product: "Sony WH-1000XM5", shops: [s] })); return { ...f.last.results[0], saved: f.shops.length }; };
try {
  let r = await go(shop({})); ok("a good shop is added", r.ok && r.saved === 1);
  ok("the searched product isn't written down as such", !("product" in JSON.parse(fs.readFileSync(FILE, "utf8")).last));
  const no = async (what, s, body, age) => { const x = await go(shop(s), body, age); ok(what + " (" + x.why + ")", !x.ok && x.saved === 0); return x; };
  await no("new shop", {}, undefined, young); await no("unknown age", {}, undefined, null);
  await no("false claim to be the maker's store", { rating: 0, reviews: 0, official: true });
  await no("maker's name hidden inside another", { host: "www.sonysale-outlet.com", url: "https://www.sonysale-outlet.com/p", rating: 0, reviews: 0, official: true });
  await no("low rating", { rating: 3.1 }); await no("few reviews", { reviews: 4 }); await no("impossible rating", { rating: 99 }); await no("text as rating", { rating: "x" });
  await no("sold out", {}, () => page(ld({ offers: { price: 9, priceCurrency: "EUR", availability: "OutOfStock" } })));
  await no("other model", {}, () => page(ld({ name: "Sony WH-1000XM4" }))); await no("accessory", {}, () => page(ld({ name: "Custodia per Sony WH-1000XM5", brand: "X" })));
  await no("no price", {}, () => page("<html>nothing</html>")); await no("negative price", {}, () => page(ld({ offers: { price: -5, priceCurrency: "EUR" } })));
  await no("redirect to another site", {}, () => page("", { location: "https://evil.com/p" }, 302));
  await no("redirect to the cloud's inner address", {}, () => page("", { location: "https://169.254.169.254/latest/meta-data" }, 302)); ok("the inner address was never asked", !called.some((c) => c.includes("169.254")));
  await no("redirect to plain http", {}, () => page("", { location: "http://www.good.com/p" }, 302)); await no("endless redirects", {}, () => page("", { location: "/p" }, 302));
  let sent = 0; await no("endless page", {}, () => new Response(new ReadableStream({ pull(c) { sent += 1e6; c.enqueue(new Uint8Array(1e6)); } }))); ok("reading stopped early", sent < 15e6);
  const t = Date.now(); productOn("<script ".repeat(300000)); productOn('<script type="application/ld+json">'.repeat(20000)); productOn(ld({ name: "<".repeat(200000) })); ok("a page built to hang the reader doesn't (" + (Date.now() - t) + " ms)", Date.now() - t < 2000);
  for (const h of ["127.0.0.1", "localhost", "a.local", "10.1.1.1", "[::1]", "evil.com/x", "evil.com:22", "user@evil.com", "metadata.google.internal", "", "a", "-x.com", "x..com", null, {}]) ok("bad host " + h, !goodHost(h));
  for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.9.9", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "224.0.0.1"]) ok("private " + ip, privateIp(ip));
  for (const ip of ["8.8.8.8", "172.32.0.1", "104.16.1.1", "2606:4700::1111"]) ok("public " + ip, !privateIp(ip));
  ages = { "x.shop": old, "good.com": old }; ok("age from the registry", (await bornAt("www.x.shop")) === Date.parse(old) && (await bornAt("eu.good.com")) === Date.parse(old) && (await bornAt("nobody.shop")) === 0);
  ok("age from the Italian registry", whoisDate("Domain:             esempio.it\nStatus:             ok\nCreated:            1999-05-20 00:00:00\nLast Update:        2026-01-01 00:00:00") === Date.parse("1999-05-20") && whoisDate("Status: AVAILABLE") === 0 && whoisDate("") === 0);
  ok("own store", ownStore("eu.aqara.com", "Aqara Hub M3") && ownStore("www.bambulab.com", "Bambu Lab A1") && !ownStore("aqara-shop.scam.com", "Logitech MX") );
  const hostile = productOn(ld({ name: "<img src=x onerror=alert(1)>Sony WH-1000XM5\u202e", description: "<b onclick=x>x</b>" })); ok("tags are removed from names", !/[<>\u202e]/.test(hostile.name + hostile.about));
  for (const raw of ["", "{", "[]", '{"product":"x"}', '{"product":"Sony WH-1000XM5","shops":"x"}']) { let threw = false; try { await add(raw); } catch { threw = true; } ok("bad request " + raw, threw); }
  fs.writeFileSync(FILE, '{"shops":[],"last":null}'); pages = {}; const many = await add(JSON.stringify({ id: "testid0002", product: "Sony WH-1000XM5", shops: Array.from({ length: 50 }, (_, i) => shop({ host: `s${i}.it` })).concat(null, 5, "x") })); ok("at most six shops per request", many.last.results.length <= 6);
  const g = readShops('x [{"name":"<b>A</b>","host":"javascript:alert(1)","url":"javascript:alert(1)","rating":5,"reviews":99},{"name":"Amazon","host":"www.amazon.it","url":"https://www.amazon.it/x","rating":5,"reviews":99},{"name":"B","host":"good.it","url":"https://evil.com/x","rating":4,"reviews":50}] y');
  ok("scripts and marketplaces are left out", g.length === 1 && g[0].host === "good.it" && g[0].url === ""); ok("nonsense answer", readShops("sorry") === null && readShops("{}") === null);
  const v = tidy({ products: [null, 5, { name: "A".repeat(999), brand: "B" }, { name: "https://evil.test X1", brand: "", time: "1:2:3:4" }, { name: "\u202eevil", sure: "yes" }] }); ok("video answers are cut to shape", v.every((p) => p.name.length <= 130 && !/https?:|\u202e/.test(p.name) && p.sure === false));
  for (const [w, n, b] of [["Raspberry Pi 500+", "Raspberry Pi 500", "Raspberry Pi"], ["Unitree Go2", "Unitree Go2 R3 Remote Controller", "Unitree"], ["Unitree Go2", "Unitree Go2 Battery", "Unitree"], ["Unitree Go2", "Unitree Go2 Standard Battery Charger", "Unitree"]]) ok(`${n} is not ${w}`, !isSame(w, { name: n, brand: b }));
  ok("battery life is no battery", isSame("Sony WH-1000XM5", { name: "Sony WH-1000XM5 Headphones, 30 h battery life", brand: "Sony" }));
  ok("plus sign", isSame("Raspberry Pi 500+", { name: "Raspberry Pi 500+ (UK)", brand: "Raspberry Pi" }));
  ok("same product", isSame("Logitech MX Master 3S", { name: "Logitech MX Master 3S Mouse", brand: "Logitech" }) && !isSame("Logitech MX Master 3S", { name: "Logitech MX Master 3", brand: "Logitech" }));
} finally { fs.writeFileSync(FILE, before); }
console.log(bad ? `${bad} of ${n} failed` : `All ${n} safety checks passed`); process.exit(bad ? 1 : 0);
