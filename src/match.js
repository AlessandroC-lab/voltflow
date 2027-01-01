/* Recognises a product by its model name: brand, model, version and accessory word must all agree.
   "Keychron K2 Pro" is the K2 Pro, never the K2 or the K2 Max. Plain rules, no AI. */
import { split } from "./find.js";

const set = (s) => new Set(s.split(" "));
/* Words that describe a product without naming it. A model name ends where these start. */
const DESCR = set("qmk via wireless wired mechanical custom customizable keyboard keyboards bluetooth ble wifi retro handheld game gaming console earphones earphone earbuds iem iems tws true dynamic driver drivers composite diaphragm planar balanced armature hybrid headphones headphone headset over ear inear usb hdmi gan fast magnetic hall switch lora lorawan meshtastic meshcore gps gnss sensor development dev devboard board boards module kit kits set display screen monitor touch lcd oled eink epaper paper amplifier amp dac portable desktop audiophile hifi hi res hires dongle decoder player music speaker speakers robot robotic smart device gadget tool tools controller gamepad risc arm mcu iot rgb led and with for the a an of in to by per con di da e il la un una official originale ufficiale original new version edition layout collection iso ansi uk us eu global starter learning compatible supports support computer single tracker node microcontroller programmable digital electronic mini-pcie series type multi multifunctional multifunction open source app control qi2 qi magsafe foldable plug ports port 2.4ghz 2.4g ghz quad core silver black white grey gray blue red green gold purple pink orange yellow beige transparent color colour best great amazing my our your this cheap budget favourite favorite review unit style mesh model 1.0 3d printer printing printed project projects weather station android closed back closedback openback large slim finder");
const ACCESSORY = { charger: "charger", cooler: "cooler", fan: "cooler", fans: "cooler", case: "case", cases: "case", cassa: "case", custodia: "case", enclosure: "case", cover: "case", skin: "case", sleeve: "case", cable: "cable", cables: "cable", cavo: "cable", adapter: "adapter", dock: "dock", docking: "dock", stand: "stand", mount: "stand", holder: "stand", strap: "strap", battery: "battery", batteria: "battery", psu: "psu", hat: "hat", shield: "shield", hub: "hub", antenna: "antenna", camera: "camera", keycap: "keycap", keycaps: "keycap", microphone: "microphone", tips: "tips", eartips: "tips", remote: "remote", lens: "lens", protector: "case", bag: "case", kiosk: "stand", bumper: "bumper", mouse: "mouse", book: "book", clone: "clone", alternative: "clone", alternatives: "clone", replacement: "clone", firmware: "firmware" };
const VERSION = set("pro max plus mini ultra lite se air neo nano sp hd xl fe ex x s h v w b c t q duo evo core go prime dsp he 8k zero one classic limited hammer g1 g2 g3 g4 v1 v2 v3 v4 v5 v6");
const CHIP = /^(esp(32|8266)\w*|rp2\d{3}\w*|nrf\d+|samd\d+|sx12\d\d|cc1101|pn532|stm32\w*|atmega\w*|bme\d+|bmp\d+|wifi\d?|bt\d|mp3|mp4|rs(232|485)|cr2032|i2c|type\w?|usb\d?|ip\d\d|hdr\d*|cat\d|m2|a4|rj45|gen\d)$/;
const SPEC = /^\d+(\.\d+)?(mm|cm|m|v|w|a|ah|g|kg|gb|mb|tb|mah|inch|in|hz|khz|mhz|ghz|k|p|dd|ba|mp|ml|nm|x\d+)?$|^\d+x\d+$/;
const ROMAN = { ii: "2", iii: "3", iv: "4" };
const WEAK = set("air zero one two open uno hub pen dot solo duo core book light sound space travel nano micro mega leonardo classic smart max pro plus mini ultra lite prime home life touch sense stream deck studio link pods watch band go play bass edge wave flow flex move star magic note neo nova echo king");
const BEFORE = set("i we it is are was vs versus meet get try using used use buy buying got new building build built review reviewing testing tested hacking your our their his her no not one why how what when where who which best top first better than or but only just all every stop don t s");
const isModel = (t) => t.length >= 3 && /\d/.test(t) && /[a-z]/.test(t) && !SPEC.test(t) && !CHIP.test(t);
const isNumber = (t) => /^\d+(\.\d+)?$/.test(t);

/* Same words however they are written: II = 2, "Dev Board" = "Devboard", "RG 35XXPro" = "RG35XX Pro". */
export const words = (s) => split(String(s).replace(/(\d)[”″"]/g, "$1 inch ").replace(/\bdev(elopment)?[ -]board\b/gi, "devboard").replace(/\be-?(ink|paper)\b/gi, "e$1").replace(/([a-z0-9])\+(?=[\s,;:)]|$)/gi, "$1 plus").replace(/([a-z0-9]) \+(?=\s*($|[,;:)(|–-]))/gi, "$1 plus").replace(/\b([a-z]{2,4})-(\d{3,}[a-z0-9]*)\b/gi, "$1$2").replace(/\bwi-fi\b/gi, "wifi").replace(/\bv(\d+)\.\d+\.\d+\b/gi, "v$1").replace(/([a-z]): (?=\d\b)/gi, "$1 ").replace(/\bflipperzero\b/gi, "flipper zero").replace(/\b(mpu|bme|bmp|pmw|paa|vl|icm|lsm|bno|ina|scd|sgp|sht|dht|tmc|drv|max|hx|mlx|apds|tcs|ads|mcp|sr|hc-sr)[- ](\d{2,5}[a-z]?\w*)\b/gi, "$1$2"))
  .flatMap((t) => { if (ROMAN[t]) return [ROMAN[t]]; const v = t.match(/^(plus|pro|max|ultra|mini)(\d)$/); if (v) return [v[1], v[2]]; const m = t.match(/^([a-z]*\d+[a-z]{0,2})(pro|max|plus|mini|ultra|lite)$/); return m ? [m[1], m[2]] : [t]; })
  .reduce((out, t) => { const p = out[out.length - 1]; if (/^(w|mah|gb|mm|inch|hz)$/.test(t) && p && isNumber(p) && t !== "w" || (t === "w" && p && +p >= 15)) out[out.length - 1] = p + t; else out.push(t); return out; }, []);

const headOf = (name) => name.replace(/([a-z]): (?=\d\b)/gi, "$1 ").split(/\s[-–—|/]\s|[:(,|–—]|\s(?:with|for|per|w\/|compatible|con|powered)\s/i).map((x) => x.trim()).filter((x) => words(x).length);

export function buildModels(items) {
  const count = new Map(); items.forEach((i) => count.set(i.brand, (count.get(i.brand) || 0) + 1));
  const makers = new Set([...count.keys()].map((b) => words(b)).filter((b) => b.length === 1 && b[0].length > 2).map((b) => b[0]));
  const known = new Set(makers); ["seeed", "flipper", "raspberry"].forEach((b) => known.add(b));
  const df = new Map(); items.forEach((i) => new Set(words(i.name)).forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  const byKey = new Map(), longest = { n: 1 };
  for (const item of items) {
    const own = new Set(words(item.brand)), parts = headOf(item.name), all = words(item.name), has = new Set(all);
    let head = words(parts[0] || item.name); const full = head;
    while (head.length && (own.has(head[0]) || makers.has(head[0]))) { own.add(head[0]); head = head.slice(1); }
    while (head.length > 1 && own.has(head[head.length - 1])) head = head.slice(0, -1);
    if (!head.length && words(item.brand).length < 2) head = words(parts[1] || "");
    const row = { item, own, has, size: all.length, head: new Set(full), kind: new Set(words(parts[0] || item.name).map((t) => ACCESSORY[t]).filter(Boolean)) }, keys = new Set();
    const add = (k, how) => { if (!k.length || k.length > 8 || (k.length === 1 && (DESCR.has(k[0]) || ACCESSORY[k[0]])) || k.join(" ") === "raspberry pi" || k.every((t) => SPEC.test(t) && !isNumber(t))) return;
      /* People often leave out the revision. */
      if (k.length > 1 && /^v\d+(\.\d+)?$/.test(k[k.length - 1])) add(k.slice(0, -1), how);
      const id = k.join(" "); if (keys.has(id)) return; keys.add(id); longest.n = Math.max(longest.n, k.length); (byKey.get(id) || byKey.set(id, []).get(id)).push({ ...row, key: k, how, shared: k.length === 1 && df.get(k[0]) > 20, family: k.length === 1 && k.length < head.length && !/\d/.test(k[0]) && df.get(k[0]) > 5 && !head.slice(head.indexOf(k[0]) + 1).every((t) => (DESCR.has(t) && !SPEC.test(t)) || /^v\d+$/.test(t)) }); };
    if (!head.length) { if (all.length === full.length) add(full, "brand"); continue; }
    if (head[0] === "x" && head.length > 2) add(head.slice(2).slice(0, Math.max(1, head.slice(2).findIndex((t) => DESCR.has(t)))), "name");   // made with someone: "7Hz x Crinacle Zero"
    const start = Math.max(0, head.findIndex((t) => !DESCR.has(t))); let end = head.findIndex((t, n) => n > start && (DESCR.has(t) || (SPEC.test(t) && !isNumber(t)) || (start && CHIP.test(t)))); if (end < 0) end = head.length;
    add(head.slice(0, end), "name"); if (end !== head.length) add(head, "full");
    /* A model code anywhere in the name, together with the version words after it: "AJAZZ AK820 Pro", "Mesh Node T114". */
    head.forEach((t, n) => { if (!isModel(t) || makers.has(t) || own.has(t)) return; let e = n + 1; while (e < head.length && (VERSION.has(head[e]) || isNumber(head[e]))) e++; add(head.slice(n, e), "code"); });
  }
  return { byKey, makers: known, longest: longest.n };
}

/* Mentions in a text. strict: the whole text is one product's name, so every telling word in it must fit. */
export function mentions(models, text, strict = false, hint = "") {
  const t = words(text), out = [], raw = String(text);
  const makersHere = new Set(t.filter((w) => models.makers.has(w)));
  const shouted = (w) => new RegExp(`(^|[^A-Za-z0-9])${w.toUpperCase().replace(".", "\\.")}([^A-Za-z0-9]|$)`).test(raw);
  const named = (key) => key.some((w) => new RegExp(`(^|[^A-Za-z0-9])${w[0].toUpperCase()}`).test(raw));
  const foreignOk = (w) => BEFORE.has(w) || DESCR.has(w) || ACCESSORY[w] || /ing$/.test(w) || /^\d/.test(w), shownAs = (w) => !new RegExp(`(^|[^A-Za-z0-9])${w}([^A-Za-z0-9]|$)`).test(raw);
  for (let at = 0; at < t.length; at++) {
    for (let n = Math.min(models.longest, t.length - at); n > 0; n--) {
      const key = t.slice(at, at + n), rows = models.byKey.get(key.join(" ")); if (!rows) continue;
      const next = t[at + n], before = t[at - 1];
      const newer = next && (VERSION.has(next) && (next.length > 1 || shouted(next)) || (/^\d(\.\d)?$/.test(next) && !/^(in|for|x)$/.test(t[at + n + 1] || "")));
      const fits = rows.filter((r) => {
        const near = before && r.own.has(before), brand = near || [...r.own].some((b) => makersHere.has(b) || (b.length > 2 && t.includes(b)));
        if (r.how !== "brand" && !brand && makersHere.size) { if (strict || makersHere.has(before)) return false; }
        /* Enough to go on? A code like AK820 is; "Space" or "5" needs the maker's name beside it. */
        const code = key.some((w) => isModel(w) && w.length >= 4), plain = key.every((w) => WEAK.has(w) || DESCR.has(w) || SPEC.test(w) || CHIP.test(w) || VERSION.has(w) || w.length < 4);
        if (r.how !== "brand") {
          if (key.every((w) => isNumber(w) || w.length < 2) && !near) return false;
          if (!brand && !code && (plain || (!strict && (n === 1 ? !(key[0].length > 6 || /\b[a-z]-[a-z]/i.test(r.item.name.split(" ")[0])) || !named(key) : !named(key))))) return false;
          if (!brand && key.every((w) => DESCR.has(w) || SPEC.test(w) || CHIP.test(w) || ACCESSORY[w])) return false;
        } else if (n < 2) return false;
        /* "XIAO" or "Nexode" is a whole family: a chip or a power rating must say which one. */
        if (r.family && !t.slice(at + n, at + n + 4).some((w) => (CHIP.test(w) ? r.head : r.has).has(w) && !DESCR.has(w) && /\d/.test(w))) return false;
        if (next && CHIP.test(next) && /\d{2}/.test(next) && !r.has.has(next) && [...r.has].some((w) => CHIP.test(w) && /\d{2}/.test(w))) return false;
        /* "Samsung Odyssey", "Ring Video Doorbell": a capitalised word before a plain one is somebody else's brand. */
        if (r.how !== "brand" && !brand && !code && before && !foreignOk(before) && shownAs(before)) return false;
        /* "M5StickC" alone is never one of its add-ons. */
        if (r.how === "code" && [...r.kind].some((k) => !t.some((w) => ACCESSORY[w] === k))) return false;
        if (r.shared && next && CHIP.test(next)) return false;
        /* Only describing words, like "65W USB C charger", need the maker right before them. */
        if (!near && r.how !== "brand" && key.every((w) => DESCR.has(w) || SPEC.test(w) || ACCESSORY[w] || w.length < 2)) return false;
        /* "Case for Flipper Zero", "Custodia per Flipper Zero" */
        let b = at; while (b > 0 && (r.own.has(t[b - 1]) || /^(the|il|la|lo|your|my)$/.test(t[b - 1]))) b--;
        if (/^(for|per|with|fits|w)$/.test(t[b - 1] || "") && t.slice(Math.max(0, b - 7), b - 1).some((w) => ACCESSORY[w] && ACCESSORY[w] !== "clone" && !r.kind.has(ACCESSORY[w]))) return false;
        if (/\b(w\/|with)$/.test(raw.toLowerCase().split(key[0])[0].trim()) && out.length && b - 1 <= out[out.length - 1].end + 1) return false;   // a part inside the product just named
        const rest = strict ? [...t.slice(0, at), ...t.slice(at + n)] : t.slice(at + n, at + n + 3);
        if (newer && !r.has.has(next)) return false;
        /* "Raspberry Pi 5 case" isn't a Raspberry Pi 5. */
        const wants = rest.map((w) => ACCESSORY[w]).filter((w) => w); if (strict ? wants.some((w) => !r.kind.has(w)) : wants[0] && ACCESSORY[next] && !r.kind.has(ACCESSORY[next])) return false;
        if (rest.some((w) => /^\d+(\.\d+)?(w|mah|gb|inch)$/.test(w) && !r.has.has(w) && (strict || [...r.has].some((x) => x.replace(/^[\d.]+/, "") === w.replace(/^[\d.]+/, "") && SPEC.test(x))))) return false;
        return !strict || rest.every((w) => r.has.has(w) || r.own.has(w) || DESCR.has(w) || ACCESSORY[w] || /^20[12]\d$/.test(w));
      });
      if (!fits.length) { if (newer) at += n - 1; if (newer) break; continue; }
      /* Of several editions, the one sharing most words with the text, then the plainest name. */
      const here = new Set([...t, ...words(hint)]), score = (r) => [...r.has].filter((w) => here.has(w)).length * 3 - r.size * 0.2 - (r.how === "code" ? 1 : 0) - [...r.kind].filter((k) => !t.some((w) => ACCESSORY[w] === k)).length * 4 - (["kit", "set", "bundle"].some((w) => r.has.has(w) && !here.has(w)) ? 3 : 0);
      fits.sort((a, b) => score(b) - score(a) || a.item.priceEur - b.item.priceEur);
      const was = out[out.length - 1]; if (was && was.how === "brand" && was.end === at && was.item.brand === fits[0].item.brand) out.pop();   // "Flipper Zero WiFi Devboard" isn't also a Flipper Zero
      out.push({ how: fits[0].how, end: at + n, item: fits[0].item, why: key.join(" "), used: [...t.slice(Math.max(0, at - 2), at).filter((w) => fits[0].own.has(w)), ...key] });
      at += n - 1; break;
    }
  }
  return out;
}
/* hint: the words of the link's address, which only choose between editions of the same model. */
export const identify = (models, name, hint) => { const m = mentions(models, name, true, hint); return m.length ? m.sort((a, b) => b.why.length - a.why.length)[0].item : null; };
/* The catalog's look-alikes of a name: same maker and family, any version. Used to ask which one it really is. */
export function nearby(items, name, max = 8) {
  const q = new Set(words(name)), told = [...q].filter((w) => !DESCR.has(w));
  return items.map((item) => { const own = new Set(words(item.brand)), has = new Set(words(item.name)), made = [...own].some((w) => w.length > 1 && q.has(w)) || told.some((w) => own.has(w));
    const hit = told.filter((w) => !own.has(w) && has.has(w)), real = hit.filter((w) => !isNumber(w) && !VERSION.has(w) && !SPEC.test(w) && !CHIP.test(w));
    return { item, n: made && hit.length ? hit.length * 3 + real.length * 2 : real.length > 1 ? real.length * 3 : 0, extra: has.size }; })
    .filter((x) => x.n).sort((a, b) => b.n - a.n || a.extra - b.extra).slice(0, max).map((x) => x.item);
}
/* Sensors and modules are known by the chip on them, whoever makes the board: "InvenSense MPU-6050" is found as any MPU6050 module. */
const MAKER_SHELF = new Set(["esp32", "lora_rf", "arduino_pico", "displays_hid", "tools_robotics"]), CONTROLLER = /^(esp|rp20|rp23|stm32|atmega|samd|nrf5|cm\d)/;
export const partOf = (name) => words(name).find((w) => w.length >= 6 && /^[a-z]{2,6}\d{2,}[a-z0-9]*$/.test(w) && !CONTROLLER.test(w) && !SPEC.test(w)) || "";
export function withPart(items, name) {
  const part = partOf(name); if (!part) return null;
  /* Only bare modules: "T-Embed CC1101" is a whole device that happens to have the chip. */
  const rows = items.filter((i) => MAKER_SHELF.has(i.category) && /\b(breakout|sensor[ei]?|modul[eo]|unit|scheda|accel\w*|gyro\w*|transceiver|driver|hat)\b/i.test(i.name) && !/\b(for|per) (?!(raspberry|arduino|esp32|micro))/i.test(i.name)).map((item) => ({ item, t: words(item.name) })).filter((r) => r.t.some((w) => w === part || (w.startsWith(part) && w.length <= part.length + 2)));
  return rows.length ? rows.sort((a, b) => b.t.includes(part) - a.t.includes(part) || a.t.length - b.t.length || a.item.priceEur - b.item.priceEur)[0].item : null;
}
/* Catalog products of a described kind, like "ESP32 drone": every word must be in the name. */
const SAYS = { quadcopter: "drone", fly: "drone", stampfly: "drone", gyroscope: "gyro", accel: "accelerometer", accelerometro: "accelerometer", sensore: "sensor", lidar: "distance", ranging: "distance", rangefinder: "distance" }, EMPTY = set("a an the for with and of to in on module board breakout kit small tiny mini custom diy module's based some generic unknown");
const plain = (w) => { const x = SAYS[w] || w; return SAYS[x.replace(/s$/, "")] || (x.length > 4 ? x.replace(/s$/, "") : x); };
export function ofKind(items, kind, max = 3) {
  const q = [...new Set(words(kind).map(plain).filter((w) => !EMPTY.has(w)))]; if (!q.length || (q.length === 1 && (q[0].length < 5 || DESCR.has(q[0])))) return [];
  return items.map((item) => ({ item, t: words(item.name) })).map((r) => ({ ...r, has: new Set(r.t.flatMap((w) => { const c = w.match(/^(esp32|stm32|nrf52)\w+/); return c ? [plain(w), c[1]] : [plain(w)]; })) }))
    .filter((r) => q.every((w) => r.has.has(w)) && !r.t.some((w) => /^(accessory|accessories|spare|propellers?|for|per)$/.test(w) && !q.includes(w))).sort((a, b) => a.t.length - b.t.length || a.item.priceEur - b.item.priceEur).slice(0, max).map((r) => r.item);
}
/* Does the text give most of what the product is called, and not just its family and chip? */
export const mostly = (item, why) => { const own = new Set(words(item.brand)), t = new Set(words(why)), h = words(headOf(item.name)[0] || item.name).filter((w) => !own.has(w)); return h.filter((w) => t.has(w)).length >= h.length * 0.6; };
/* Does a listed name open with a maker the catalog's product doesn't have? */
export const otherMaker = (name, item) => { const w = words(name)[0]; return !!w && !DESCR.has(w) && !ACCESSORY[w] && !BEFORE.has(w) && !SPEC.test(w) && !words(item.brand + " " + item.name + " " + item.merchant).includes(w); };
/* In running text, the words on either side of a match can show that it is another maker's product, or another version. */
export function clashes(line, why, item) {
  const t = words(line), w = words(why), at = t.findIndex((_, n) => w.every((x, k) => t[n + k] === x)); if (at < 0) return false;
  const has = words(item.name), next = t[at + w.length], own = words(item.brand).some((b) => w.includes(b));
  return (!own && at > 0 && otherMaker(t[at - 1], item)) || (!!next && !has.includes(next) && ((CHIP.test(next) && has.some((x) => CHIP.test(x))) || (VERSION.has(next) && next.length > 1) || /^\d(\.\d)?$/.test(next)));
}
/* Words that make a listing something for the product, a book about it or a used one, not the product itself. */
const PARTS = set("case cable adapter stand strap battery tips keycap bumper clone firmware dock lens book"), SPARE = set("remote telecomando handle grip pouch skin film glass vetro pellicola cinturino supporto caricabatterie folio wallet pdf isbn ricambio spare parts accessory accessories protector docking ebook ebooks guide guida manual manuale handbook sticker decal refurbished refurb renewed reconditioned preowned used ricondizionato ricondizionata rigenerato rigenerata usato usata");
const EDITION = set("signature oled deluxe elite kids slim fold flip ti super edge fe adv advanced");
export const spareFor = (wanted, name) => {
  const asked = new Set(words(wanted)), kinds = new Set([...asked].map((x) => ACCESSORY[x]).filter(Boolean)), n = String(name);
  if (words(n).some((x) => !asked.has(x) && (SPARE.has(x) || (x !== "batteries" && ACCESSORY[x] !== "battery" && PARTS.has(ACCESSORY[x]) && !kinds.has(ACCESSORY[x]))))) return true;
  if (/\b(pre-owned|e-book|open box|second hand|seconda mano|replacement|tempered)\b/i.test(n)) return true;
  if (/\bchargers?\b/i.test(n) && !kinds.has("charger") && !/\d ?w\b/i.test(wanted)) return true;   // "Nexode 65W" is a charger by itself, "Smart Band 9" isn't
  /* "30 h battery life" and "with battery" describe the product; any battery left after that is what is being sold. */
  return !kinds.has("battery") && /batter(y|ies|ia|ie)\b/i.test(n.replace(/\b(with|con)\b[^,|(–]*?batter\w+/gi, " ").replace(/\d+ ?(h|hours?|ore)\b( di| of)?[^,|(–]{0,12}batter\w+/gi, " ").replace(/batter(y|ia) ?life/gi, " "));
};
/* "Switch 2" alone could be a wall switch: without a maker or a telling word there is nothing to go by. */
export const vague = (wanted, brand = "") => { const own = new Set(words(brand)), w = words(wanted); return !w.some((x) => own.has(x)) && w.every((x) => DESCR.has(x) || ACCESSORY[x] || isNumber(x) || SPEC.test(x) || x.length < 2); };
/* One shop listing against the product asked for: the whole model name in one piece, no other version after it, and not an accessory for it. */
export function isListing(wanted, name, brand = "") {
  const own = new Set(words(brand)), all = words(name); let w = words(wanted).filter((x) => !own.has(x) && !DESCR.has(x)); if (w.join("").length < 3) w = words(wanted).filter((x) => !own.has(x));   // "Nothing Ear (a)"
  /* An accessory that was asked for may stand anywhere: "Flipper Zero case" is a "Flipper Zero Silicone Case". */
  const extra = w.filter((x) => PARTS.has(ACCESSORY[x])); if (extra.length && extra.length < w.length) { if (!extra.every((x) => all.some((y) => ACCESSORY[y] === ACCESSORY[x]))) return false; w = w.filter((x) => !extra.includes(x)); }
  const t = all.filter((x) => !own.has(x) && (!DESCR.has(x) || w.includes(x) || /^(for|per|with|con)$/.test(x)));
  if (!w.length || (w.length === 1 && w[0].length < 3) || w.every((x) => ACCESSORY[x]) || spareFor(wanted, name) || vague(wanted, brand)) return false;
  const maker = words(wanted)[0]; if (own.size && !own.has(maker) && !all.includes(maker) && !w.includes(maker)) return false;
  /* Spaces don't count: "Hero 13" is "HERO13". The match must still start and end where words do. */
  const goal = w.join(""); let at = -1, end = -1;
  for (let n = 0; n < t.length && at < 0; n++) { let got = ""; for (let k = n; k < t.length && got.length < goal.length; k++) { got += t[k]; if (got === goal) { at = n; end = k + 1; break; } } }
  if (at < 0) return false;
  const next = t[end], asked = new Set(words(wanted));
  if (next && !asked.has(next) && ((VERSION.has(next) && next.length > 1) || EDITION.has(next) || /^\d(\.\d)?$/.test(next))) return false;
  const letter = (String(name).match(/\(([a-z])\)/i) || [])[1]; if (letter && !asked.has(letter.toLowerCase())) return false;   // "Ear (a)" isn't the "Ear"
  if (t.slice(0, at).filter((x) => !/^\d/.test(x)).length > 1) return false;   // "Modern Leather Folio iPhone 17"
  return !all.slice(0, all.indexOf(t[at])).some((x) => /^(for|per|with|con|by|on|without|compatible)$/.test(x));
}
/* The catalog's product for a name the other rules missed because it is written differently. */
const tight = new WeakMap(), squeeze = (x) => words(x).join("");
export function listed(items, wanted) {
  const core = words(wanted).filter((x) => !DESCR.has(x)).slice(-1)[0]; if (!core || words(wanted).length < 2) return null;
  const rows = items.filter((i) => { let t = tight.get(i); if (!t) tight.set(i, (t = squeeze(i.name))); return t.includes(core); }).filter((i) => !otherMaker(wanted, i) && isListing(wanted, i.name, i.brand) && (words(i.brand).some((b) => words(wanted).includes(b)) || words(wanted).some((x) => isModel(x) && x.length > 4)));
  return rows.sort((a, b) => a.name.length - b.name.length || a.priceEur - b.priceEur)[0] || null;
}
