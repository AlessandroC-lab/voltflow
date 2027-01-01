/* Gift ideas, taste and basket sums. Plain rules worked out on the phone: no AI, nothing sent anywhere. */

const NOT_A_GIFT = /replacement|spare|refill|filter\b|bracket|\bmount\b|remote control|\bcase\b|\bcover\b|protector|sleeve|\bskins?\b|\bcables?\b|\badapters?\b|extension|connector|switch(es)? (set|pack)|keycaps?|barebones?|\bgmbk\b.*(top|frame)|wall plug|\bbag\b|\bpouch\b|strap|holder|wrist rest|palm rest|stabilizer|lube|\bswitches\b|dac decode|converter|power supply|\bpsu\b|\bplates?\b|tube\b|cold shoe|\bclamp\b|\bbase\b|\bblade\b|tip\b|tape/i;
const EVERYDAY = ["cool_tech", "audio"], BUILD = ["esp32", "arduino_pico", "tools_robotics", "displays_hid", "lora_rf"];
export const PEOPLE = [
  { id: "music", label: "Music lover", cats: EVERYDAY, re: /speaker|earbuds?|earphones?|headphones?|karaoke|turntable|\biems?\b|in-ear|open-ear/i, not: /\bamp\b|\bdac\b/i },
  { id: "gamer", label: "Gamer", cats: ["cool_tech", "displays_hid"], re: /game ?pad|game controller|game console|gaming|arcade|cloud gaming|retro (handheld|mobile|mechanical|108|87|r8)|steam deck/i, not: /motor|driver|receiver|servo|module|screen model|scale handheld|qw\/st|dock|bonnet|\bhat\b|shield|kit\b|featherwing/i },
  { id: "desk", label: "Desk worker", cats: ["cool_tech"], re: /keyboard|\bmouse\b|\bdesk|monitor light|\bhub\b|clock|\bdock\b|charging station|webcam|pixel art|pixel clock/i, not: /mouse pad|handheld|sensor|karaoke|action figure/i },
  { id: "travel", label: "Traveller", cats: ["cool_tech"], re: /power bank|travel(?! 2)|\btracker\b|\bfinder\b|foldable|magnetic wireless charger|noise cancell?ing earbuds|e-?reader|e ink|nexode air|translator/i, not: /habit|tripod|selfie/i },
  { id: "home", label: "Home lover", cats: ["cool_tech"], re: /lamp|\blights?\b|thermo|humidif|hygro|\bbot\b|curtain|\block\b|air purif|diffus|doorbell|meter\b|candle/i, not: /camera|video|photo|selfie|flash|monitor|tripod|pocket light|wrench|mouse|keyboard|\bcar\b|cob light|e ink|video|headlamp|handlamp|ulanzi/i },
  { id: "photo", label: "Photo and video", cats: ["cool_tech"], re: /tripod|selfie|video light|fill light|microphone|gimbal|\blens\b|teleprompter|camera|photograph/i, not: /karaoke|doorbell|security|outdoor|indoor/i },
  { id: "learn", label: "Curious learner", cats: BUILD, re: /starter kit|micro:bit|robot.*kit|kit.*robot|learning|advent calendar|circuit playground|crowpi|makeymakey|makey|solder.*kit|badge|robot (car|dog)|beginner|(edu|move|smart).*micro:bit/i, not: /chassis|telaio|wheel|servo|gear|shield|breakout|expansion|driver|sensor|\bcap\b|\bdock\b|scheda|modulo|module|cape|connector|\bkit gator|telecamera|hat\b|connettore|dragontail|^power|wifi|220v/i },
  { id: "maker", label: "Maker", cats: BUILD, re: /cardputer|t-deck|t-embed|badge|dial\b|soldering (iron|station)|multimeter|oscilloscope|starter kit|smart.*watch|t-watch|flipper|screwdriver set|e-?paper.*(kit|dev)|rover|robot.*kit|pager|m5paper|tab5|cores3|stickc/i, not: /antenna|\btips?\b|probe|expansion|\bhat\b|w\/o|without|module|modulo|chassis|chasis|telaio|scheda|gripper|breakout|shield|display panel|keyboard for|^cap /i },
];

/* Ten ideas close to the budget, from many brands. `cost` gives the full price in Italy. `page` moves on to the next ten. */
export function giftIdeas(items, who, budget, cost, page = 0, size = 10) {
  const p = PEOPLE.find((x) => x.id === who); if (!p) return { list: [], total: 0 };
  const fit = items.filter((i) => p.cats.includes(i.category) && p.re.test(i.name) && !NOT_A_GIFT.test(i.name) && !(p.not && p.not.test(i.name)) && !(i.rated > 0) && cost(i) <= budget && cost(i) >= budget * 0.3);
  const score = (i) => cost(i) / budget + (i.originZone === "non_eu" ? 0 : 0.35);   // parcels from inside the EU come without customs surprises
  const left = fit.map((i) => [score(i), i]).sort((a, b) => b[0] - a[0] || (a[1].id < b[1].id ? -1 : 1)).map((x) => x[1]), out = [];
  while (left.length) {   // each round takes at most one gadget per brand, so no brand fills the list
    const brands = new Set();
    for (let n = 0; n < left.length;) { if (brands.has(left[n].brand)) n++; else { brands.add(left[n].brand); out.push(left.splice(n, 1)[0]); } }
  }
  const pages = Math.max(1, Math.ceil(out.length / size)), at = (page % pages) * size;
  return { list: out.slice(at, at + size), total: out.length };
}

/* What the hearts and skips say. A skip is stored as category id + brand. */
export function tasteOf(wishlist, tags, catIds) {
  const count = (list) => { const m = new Map(); list.forEach((k) => m.set(k, (m.get(k) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
  const skips = tags.map((t) => { const c = catIds.find((x) => t.startsWith(x)); return c ? { cat: c, brand: t.slice(c.length) } : null; }).filter(Boolean);
  const prices = wishlist.map((w) => w.priceEur).sort((a, b) => a - b), mid = prices.length >> 1;
  return {
    saved: wishlist.length, skipped: skips.length,
    cats: count(wishlist.map((w) => w.category)), brands: count(wishlist.map((w) => w.brand)), skippedBrands: count(skips.map((s) => s.brand)),
    typical: !prices.length ? null : prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2,
  };
}
/* "More" gives a category two turns per round of the feed, "Less" one turn in three. */
export const turns = (group, want, nth = 0) => (want > 0 ? [group.filter((_, i) => i % 2 === 0), group.filter((_, i) => i % 2)] : want < 0 ? [[...Array(nth % 3), ...group.flatMap((x) => [x, undefined, undefined])]] : [group]);

/* One order per shop. Fees follow the same rules as a single gadget: duty per customs category, handling per item, up to €150 a parcel. */
export function basketOf(list, shipping, fees) {
  const by = new Map();
  list.forEach((i) => { if (!by.has(i.merchant)) by.set(i.merchant, []); by.get(i.merchant).push(i); });
  const shops = [...by].map(([name, items]) => {
    const goods = items.reduce((a, i) => a + i.priceEur, 0), abroad = items.some((i) => i.originZone === "non_eu"), n = items.length;
    const over = abroad && goods > fees.limit, pays = fees.on && abroad && !over;
    const low = pays ? fees.duty * (1 + fees.vat) + fees.handling * n : over && fees.on ? goods * fees.vat : 0, high = over && fees.on ? goods * fees.vat : pays ? (fees.duty + fees.handling) * (1 + fees.vat) * n : 0;
    const ship = shipping[name] >= 0 ? shipping[name] : null;
    return { name, items, goods, abroad, over: over && fees.on, low, high, ship, zone: items[0].originZone };
  }).sort((a, b) => b.items.length - a.items.length || b.goods - a.goods);
  const add = (k) => shops.reduce((a, s) => a + (s[k] || 0), 0);
  return { shops, goods: add("goods"), low: add("low"), high: add("high"), ship: add("ship"), unknown: shops.filter((s) => s.ship === null).length, over: shops.some((s) => s.over) };
}

/* The four kinds in the earphones category, told apart by name. */
export const EAR_KINDS = ["Headphones", "Wireless in-ear", "Open-ear", "Wired in-ear"];
export function earKind(i) {
  if (i.category !== "audio") return null;
  const n = i.name, air = /Bluetooth|Wireless/.test(i.specs.connectivity);
  if (air && /open.?ear|clip|ear.?hooks|aerofit|\bOWS\b|\bpill ?2?\b/i.test(n)) return "Open-ear";
  if (/headphones?\b|headsets?\b/i.test(n) && !/in-?ear|\biems?\b|earphones?|earbuds?/i.test(n)) return "Headphones";
  return air ? "Wireless in-ear" : "Wired in-ear";
}
/* Kinds take turns, so no single one fills the start. */
export function earTurns(list) {
  const by = EAR_KINDS.map((k) => list.filter((i) => earKind(i) === k)), out = [];
  for (let n = 0; out.length < list.length; n++) for (const g of by) if (g[n]) out.push(g[n]);
  return out;
}
