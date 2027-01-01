// Builds public/catalog.json from shops' public product feeds. No AI, no keys, no packages: Node 20+ only.
// Shop text is treated as data: tags are stripped here and the app renders it as plain text.
import { tidy } from "./tidy.mjs";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { loadFound, readPage, isSame, requested } from "./add-shops.mjs";

const OUT = new URL("../public/catalog.json", import.meta.url);
// "rated": the store's Trustpilot average (December 2026), noted only when it is below 3.5. The app shows it on the card.
const SHOPS = [
  { host: "melopero.com", name: "Melopero", origin: "eu_stock" },
  { host: "www.elektor.com", name: "Elektor", origin: "eu_stock" },
  { host: "soldered.com", name: "Soldered", origin: "eu_stock" },
  { host: "shop.pimoroni.com", name: "Pimoroni", origin: "non_eu" },
  { host: "shop.m5stack.com", name: "M5Stack", origin: "non_eu", brand: "M5Stack" },
  { host: "lilygo.cc", name: "LILYGO", origin: "non_eu", brand: "LILYGO" },
  { host: "www.linsoul.com", name: "Linsoul", origin: "non_eu", audio: true, skip: /\bDJ\d\d|RedChain|\bBT\d\d|adapter|\bcable|sale\b/i, caps: { cool_tech: 150 } },
  { host: "hifigo.com", name: "HiFiGO", origin: "non_eu", audio: true, skip: /adapter|UTWS|\bcable|\bsale\b|2pin .*mmcx/i, caps: { cool_tech: 150 } },
  /* OpenELAB also resells brands read above from their own shops, and sells a lot of factory equipment: both are left out. "resells" checks the rest for near-duplicates. */
  { host: "openelab.io", name: "OpenELAB", origin: "eu_store", resells: true, min: 6, max: 300, caps: { tools_robotics: 450, displays_hid: 350 },
    noVendor: /^(m5stack|lilygo|arduino|raspberry pi|adafruit|sunfounder|soldered|lanbao|mean ?well|kst|cubemars|steadywin|damiao|lkmtech|lkmotor|robstride.*|goodisplay|quectel|milesight|ai-?thinker|espressif|changingtek|dobot|elephant robotics|robotis|ecome|slamtec|twowin|genisom.*|laserpecker|xtool|simcom|unitree|feetech|encos|myactuator|wheeltec|boardoza|orbbec|benewake|inspire.*|agibot|hessian|inovance|omron|dfrobot gravity)$/i,
    skip: /m5 ?stack|m5stick|lilygo|\bT-(deck|beam|echo|display|embed|watch)|arduino (uno|nano|mega|portenta|nicla|opta)|raspberry pi (3|4|5|zero|pico|400|500)\b(?!.*(hat|for))|wholesale|\bpcs\b|US ?915|AU ?915|AS ?923|410-525|\bNB\b|-NB\b|NB-IoT|\bCB\b|-CB\b|raw panel|spare|gripper|actuator|joint|frameless|gimbal motor|torque motor|transmitter|industrial|modbus|\bplc\b|din-?rail|wall switch|valve|relay module|transceiver|\bSFP\b|mini ?pcie|adapter|\bhub\b|bare|\bchip\b|wroom|wrover|mini-?1 module|antenna|refill|consumable|sheet|\bend mill|collet|nozzle|clip-a|strap|excluding|deposit|test\b|gift|shopping bag/i },
  { host: "lab401.com", name: "Lab401", origin: "eu_stock", min: 15, skip: /mifare|modifiable|desfire|icode|\bntag|\btags?\b|t5577|keyfob|biochip|protector|hardshell|headers|decoy|stealth|undetectable|magic card|blank|pack of|boosters|extenders|silicone|\bcards?\b/i },
  // Mainstream brands. "eu_store": euro prices and delivery in days, but the shop doesn't say where parcels start.
  { host: "www.hifiheadphones.co.uk", name: "HiFiHeadphones", origin: "non_eu", audio: true, skip: /refurb|open box|b-stock|ex-?demo|earplug|ear ?pads?|ear ?tips|\bcables?$|adapt[eo]r|\bcase\b|usb conditioner|power|warranty|input devices|\btools?\b|dongle for|yoke|upgrade|ground|blocker|vacuum|headband|travel companion|replacement/i },
  { host: "www.earbuds.ie", name: "Earbuds.ie", origin: "eu_stock", audio: true, skip: /power ?bank|bundle|stand\b/i },
  { host: "eu.soundcore.com", name: "soundcore", origin: "eu_stock", brand: "soundcore", everyday: true },
  { host: "kreafunk.com", name: "Kreafunk", origin: "eu_stock", brand: "Kreafunk", everyday: true, skip: /cushion|hard case|fabric|base\/stand|adapt|^(hush|cloudy|paddy|roar)$/i,
    noun: (tags, type) => (/kids/i.test(type) ? "Kids Headphones" : /kat-horetelefoner/.test(tags) && !/powerbank/i.test(tags) ? "Bluetooth Headphones" : /powerbank/i.test(tags) ? "Power Bank" : /oplad|ladekabel/i.test(tags) && !/belysning/.test(tags) ? "Charger" : /alarmer/i.test(tags) ? "Alarm Clock" : /radio/i.test(tags) ? "Radio" : /hojttalere/.test(tags) ? "Bluetooth Speaker" : /belysning/.test(tags) ? "Lamp" : "") },
  { host: "iniushop.com", name: "INIU", origin: "eu_store", brand: "INIU", everyday: true, noEar: true, skip: /gift|cable|case\b/i },
  { host: "eu.switch-bot.com", name: "SwitchBot", origin: "eu_stock", brand: "SwitchBot", everyday: true },
  { host: "eu-store.govee.com", name: "Govee", origin: "eu_store", brand: "Govee", everyday: true },
  { host: "eu.baseus.com", name: "Baseus", rated: 3.1, origin: "eu_store", brand: "Baseus", everyday: true },
  { host: "www.ulanzi.com", name: "Ulanzi", origin: "eu_store", brand: "Ulanzi", everyday: true, skip: /quick.?release|\bcage\b|\bplate\b|mount|strap|soft ?box|clamp|magic arm|ball ?head|backpack|\bbag\b|protection|^tools$|\b(f22|f38|falcam)\b|neck|expansion|fan\b|compatible with|\bfor (sony|canon|dji|gopro|insta360|action|pocket)|pocket 3|trigger|handle(?!d)|bowens|suction|tray|fluid head|\bcase\b|\brig\b/i, noEar: true, code: / (?:[A-Z]\d{3}\w{0,4}|\d{4})$/ },
  { host: "thepihut.com", name: "The Pi Hut", origin: "non_eu", min: 7, skip: /\bheaders?\b|sled\b|protection board|wroom|\bmodule \(|^programming\b|riser|adapters?\b|raw panel|getting started|guide\b|notepad|\bpen\b|pliers|zipper|protective|rack|sticker|tweezers|paint|filament|\bLEGO\b|minifig|screen protector|keyring|gift|\bsim\b|voucher/i },
  { host: "epomaker.com", name: "Epomaker", origin: "non_eu", brand: "Epomaker", everyday: true, noEar: true, skip: /key ?caps?|switch(es)? (set|benefit|sample)|\bswitch(es)?$|^accessories$|mystery|wrist rest|desk ?mat|coiled|section|puller/i },
  { host: "store.arduino.cc", name: "Arduino Store", origin: "eu_stock", skip: /elab|volume|hoodie|merch|\bcable\b|living|model kit|connector bundle|pack of|box of|solar cell|sleeve|cicerone|sticker/i },
  { host: "www.sunfounder.com", name: "SunFounder", origin: "non_eu", min: 6, skip: /worry|fan for|power supply|\d+ ?pcs|\d+ (values|pairs|kinds)|pack\)|terminal|solder wire|battery|tubing|breadboard(?!.*kit)|jumper|assortment|thermistor|transistor|potentiometer|connector|\bcase\b|switch\b|dalmaris|adapter|card reader/i },
  { host: "eu.fosiaudio.com", name: "Fosi Audio", rated: 3, origin: "eu_store", brand: "Fosi Audio", everyday: true, skip: /worry|cable|earpads|power supply|power adapter|tubes?\b|plugs?\b|\bknobs?$|knob \(|rack|member|\bfan\b|remote control|tools|accessor|replaceable|adaptor|op-?amp|burson|sparkos|\bfilter\b/i },
  { host: "www.oneodio.com", name: "OneOdio", rated: 3.3, origin: "non_eu", brand: "OneOdio", everyday: true, noEar: true, skip: /cable|earpads|^cables$/i },
  { host: "www.tribit.com", name: "Tribit", rated: 3, origin: "non_eu", brand: "Tribit", everyday: true, skip: /bonus|not sold alone|free_gift/i },
  { host: "eu.ugreen.com", name: "UGREEN", origin: "eu_store", brand: "UGREEN", everyday: true },
  { host: "www.keychron.com", name: "Keychron", origin: "non_eu", brand: "Keychron", everyday: true, noEar: true, skip: /key ?caps?|\bswitch(es)?\b(?!.*keyboard)|plate|trackball 25|foam|stabilizer|open source|\bpcb\b|gasket|knob\b(?!.*keyboard)|palm rest|wrist rest|desk ?mat|dongle|receiver|feet|\bpad set\b|barebone case|cover\b|pouch|carrying|puller|lube|screw|o-ring|artisan|coiled/i },
  { host: "divoom.com", name: "Divoom", origin: "non_eu", brand: "Divoom", everyday: true },
  { host: "shop.8bitdo.com", name: "8BitDo", rated: 2.1, origin: "non_eu", brand: "8BitDo", everyday: true, noEar: true, skip: /test buy|keychain|abxy|mod kit|conductive|clip\b|wrist rest|battery|charging dock|key ?caps?|joystick cap|d-pad|sticks?\b(?!.*(keyboard|controller))|buttons\b|worry|switch(es)? pack|cover/i },
  { host: "www.gloriousgaming.com", name: "Glorious", origin: "non_eu", brand: "Glorious", everyday: true, noEar: true, only: /\b(mouse|keyboard|headset|numpad|gmmk numpad)\b/i, skip: /mouse (pad|mat|bungee|skates|feet|grip)|mouse mat|wrist rest|receiver|cable|switch|keycaps|\b(top|bottom) (case|frames?)\b|plate|knob|badge|pcb|accessor|carrying|foam|toy|barebones?/i },
  { host: "www.nativeunion.com", name: "Native Union", origin: "non_eu", brand: "Native Union", everyday: true, noEar: true, only: /charger|power bank|dock|find it|speaker|hub\b/i, skip: /case|\bset\b|sleeve|cable|gift|bundle/i },
  { host: "mechdiy.com", name: "MechDIY", origin: "non_eu", everyday: true, noEar: true, only: /console|e-?reader|e-?ink|game ?controller|night light|clock|keyboard|charging station/i, skip: /\bcases?\b|\bbag\b|film|protect|grip|handle(?!d)|dock\b|silicone|\bcard\b|\bos\b|lanyard|keycap|button|backplate|faceplate|shell|decanter|storage|stand\b|cockpit|flight|a32x|\bb7\d7|custom|replacement|cable|light kit|joystick cap|sticker/i },
  { host: "mukama.com", name: "Mukama", origin: "eu_stock", vendorNames: true, everyday: true, noEar: true, only: /multi-?tool|flashlight|torch|lantern|head ?lamp|screwdriver|ratchet|tracking card|tracker|monocular|magnifier|power bank|charger|tool ?kit|tech kit|caliper|watch\b/i, skip: /knife|knives|pouch|\bbag\b|\bbit(s| set| holder)?\b|patch|wallet|strap|sleeve|holster|sheath|\bclip\b|\bpens?\b|notebook|memo|refill|oil\b|organi[sz]er|cap\b|tee\b|hooligan|pry|battery|driver grande|tray/i },
  /* Often named in videos. Ratings looked up in January 2027; Freenove and Petoi have too few to count and are listed as genuine makers' stores. */
  { host: "eu.aqara.com", name: "Aqara", origin: "eu_store", brand: "Aqara", everyday: true, noEar: true, skip: /\+|adjustable cylinder|relay module|wall outlet|downlight/i },
  { host: "eu.elegoo.com", name: "ELEGOO", origin: "eu_store", brand: "ELEGOO", everyday: true, noEar: true, only: /\b(neptune|mars|saturn|jupiter|centauri|phecda|mercury|marsmate)\b|screwdriver set/i, skip: /\+|\bfor\b|plate|tank|film|sensor|feet|nozzle|gear|board|screen|bucket|hotend|extruder|filament|\bpcs\b/i },
  { host: "eu.eufy.com", name: "eufy", rated: 3.1, origin: "eu_store", brand: "eufy", everyday: true, noEar: true, only: /\bcam\b|eufycam|camera|doorbell|smart (scale|display|lock|track)|siren|baby monitor|vac\b|vacuum/i, skip: /\+|mount|breast|compatible|hard drive|recorder|[ąćęłńóśźż]/i },
  { host: "www.unihertz.com", name: "Unihertz", origin: "non_eu", brand: "Unihertz", everyday: true, noEar: true, skip: /lanyard|case|battery|clip|holster|mount|protector|adapter/i },
  { host: "store.freenove.com", name: "Freenove", origin: "non_eu", brand: "Freenove", min: 6 },
  { host: "www.petoi.com", name: "Petoi", origin: "non_eu", brand: "Petoi", min: 15 },
];
/* Shops the app found for a product that was missing. Their whole list is read only where it can be, and only for tech. */
const TECH = /keyboard|\bmouse\b|headphone|earphone|earbud|headset|speaker|soundbar|microphone|camera|webcam|charger|power ?bank|\bhub\b|dock|monitor|projector|smart ?(watch|home|light|lock|plug|display|band|ring|scale)|tracker|console|controller|gamepad|handheld|e-?reader|tablet|robot|drone|3d printer|esp32|arduino|raspberry|sensor|lamp|\bled\b|\bdac\b|amplifier|multimeter|soldering|router|\bnas\b|synth|stream deck|tastiera|cuffie|auricolari|altoparlante|caricatore|fotocamera|lampada|stampante 3d/i;
for (const f of loadFound().shops) SHOPS.push({ host: f.host, name: SHOPS.some((s) => s.name.toLowerCase() === f.name.toLowerCase()) ? f.host : f.name, origin: f.eu ? "eu_store" : "non_eu", found: true, known: !!f.known, everyday: true, vendorNames: true, resells: true, feed: f.feed && !SHOPS.some((s) => s.host === f.host), pages: f.pages, only: TECH, caps: { cool_tech: 60, audio: 40 } });
const MIN_EUR = 2, MAX_EUR = 400, PER_SHOP_CATEGORY = 900;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "voltflow-catalog/1.0 (personal catalog)" } });
      if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { wait: r.status === 429 && Math.min(60, +r.headers.get("retry-after") || 30) * 1000 });
      return r;
    } catch (e) { if (i >= 3) throw e; await sleep(e.wait || 4000 * (i + 1)); }
  }
}

const clean = (h) => String(h || "").slice(0, 40000).replace(/<(script|style|video)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(p|li|h\d|div|tr|td)>|<br[^>]*>/gi, " \n ").replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;|&#34;/g, '"').replace(/&#39;|&rsquo;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&deg;/g, "°").replace(/&[a-z]+;|&#\d+;/gi, " ").replace(/[ \t\u00a0]+/g, " ");
const clip = (s, n) => { s = s.replace(/\s+/g, " ").trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1); const i = c.lastIndexOf(" "); return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[\s,;:.–-]+$/, "") + "…"; };
const uniq = (a) => [...new Set(a)];

// Parts, spares, print and services: never interesting on their own.
const SKIP = /\b(e-?books?|\(pdf\)|magazine|speciale?\b|edition 20\d\d|course|corso|libro|book|gift ?card|bundle deal|t-?shirt|hoodie|sticker|stickers|mug|poster|bobina|filament|screws?|viti|standoffs?|spacers?|distanziali|heat ?sinks?|dissipatore|ventola|cooling fan|\bfan\b|eartips?|ear ?tips|ear ?pads?|earpads|earphone case|carrying case|storage (case|bag)|\bcase\b|custodia|enclosure|contenitore|cover|cavo|cables?|\bcord\b|wires?|jumpers?|alimentatore|power supply|adapter plate|microsd|micro sd|\bssd\b|nvme|sd card|memory card|schede? di memoria|batter(y|ies|ia)|lipo|holder|bracket|mount(ing)?|stand\b|staffa|supporto|strap|lanyard|spare|replacement|ricambio|connector pack|header pack|pin headers?|resistors?|capacitors?|condensator|solder wire|pre-?owned|refurbished|b-?stock|test product|warranty|shipping|membership|mystery box|open box|subscription|headphone stand|lenovo|monitor arm|\bhdmi (cable|adapter)|splitter|extension|keycaps?|switch(es)? pack|magnets?|glue|tape|tube|smart (plug|relay|switch|bulb)|level converter|level shifter|usb stick|praxiskurs|breadboard|prototyping|proto(board|shield)?|blank pcb|bare board|terminal block|motore?r? wheel|wheels?|ruote|treppiede|tripod|lens|obiettivo|programmer|chip programmato|retroilluminazione|tuning nozzle|earhooks?)\b/i;
const SKIP_KEEP = /\b(cardputer|e-?paper|e-?ink|synth|keypad|macro ?pad|soldering iron|sdr|expansion board|development|dev kit|dongle)\b/i;

const RULES = [
  ["lora_rf", /\b(lora|lorawan|meshtastic|meshcore|sx12\d\d|\bsdr\b|rtl-sdr|hackrf|rfid|nfc|zigbee|thread border|z-wave|sub-?ghz|cc1101|nrf24|nrf52\w*|antenna|uwb|t-?beam|t-?echo|t-?deck|t-?lora|t-?embed cc|flipper)\b/i],
  ["displays_hid", /\b(e-?paper|e-?ink|inky|inkplate|badger|badgeware|tufty|blinky|presto|amoled|macro ?pad|keybow|keypad|keyboard|touch ?screen|display|lcd|oled|led matrix|unicorn|t-?display|hyperpixel|epaper|trackball|joystick|encoder|knob|dial\b)\b/i],
  ["tools_robotics", /\b(solder(ing)? (iron|station)|saldat|thermal|termocamera|camera|multimeter|oscilloscope|logic analy[sz]er|robot\w*|servo|motor|yukon|inventor|sensor\w*|sensore|breakout|imu|time.of.flight|tof|lidar|radar|gnss|gps|bme\d+|mlx\d+|vision|bench power|tweezers|screwdriver|3d scanner|plotter|laser)\b/i],
  ["arduino_pico", /\b(arduino|rp2040|rp2350|pico\b|feather|teensy|qt ?py|trinket|micro:?bit|stm32|servo 2040|circuitpython|micropython|raspberry pi)\b/i],
  ["esp32", /\b(esp32\S*|esp8266|esp-?\d\d|m5\w*|xiao|atoms?3?\w*|stamp\S*|nula|wroom)\b/i],
  ["tools_robotics", /\b(audio|earphones?|in-ear|headphones?|dac|amplifier|amp\b|speaker|synth\w*|midi|i2s|microphone|sound)\b/i],
];
// "audio" is only what goes in or on your ears. Speakers, amps and players belong to "cool_tech".
const EAR = /\b(iems?|in-?ears?|earphones?|earbuds?|earpieces?|ear-?clips?|headphones?|headsets?|tws|open-?ear|ear-? ?hooks|aeroclip|aerofit)\b/i;
// Headphones that go over the head are everyday tech; the earphones category is for what sits in or on the ear itself.
const IN_EAR = /\b(iems?|in-?ears?|earphones?|earbuds?|buds|tws|ows|open-?ear|clip-?on|ear-? ?(hooks|clips?)|flat-?head(ed)?)\b/i;
const overHead = (title, type, body) => !IN_EAR.test(title) && !/\biems?\b|in-?ear|earphones?|\btws\b/i.test(type) && (/\b(over|on|around)[- ]?(the[- ])?ears?\b|headsets?|headphones?/i.test(title) || /over-?ear|headset|^headphones$/i.test(type) || (/\b(over-?ear|headband|ear ?cups?|ear ?pads?)\b/i.test(body) && !/\b(iems?|in-?ear|ear ?tips|earbuds?|nozzle)\b/i.test(body)));
/* Wired models often mention Bluetooth cables they can be used with, so the text must describe the earphones themselves. */
const isWireless = (title, type, body, shop) => !/\bwired\b|in-ear monitors?\b|\biems?\b/i.test(title) && (/wireless|bluetooth|\btws\b|\bows\b|\bBT ?\d|moondrop pill|pearlclip|sabbat/i.test(title + " " + type) || (shop.everyday && !/open-back|monitor/i.test(title)) || (/charging (case|box|compartment|bin)|battery life/i.test(body) && /true wireless|\bTWS\b|\bOWS\b|bluetooth/i.test(body)));
const HIFI = /\b(dacs?|amps?|amplifiers?|decoder|preamp|player|dap|speakers?|bookshelf|turntable|streamer|receiver|transmitter)\b|dac&amp/i;
const JUNK = /gift ?card|worry-free|warranty|shipping|\bfee\b|refurbished|mystery|exclusive|prize|specific customers|ear ?tips|\bcables?\b|\bcable for|\bhdmi\b|\bcase$|carry case|travel case|adapter|enclosure|\bcaja\b|replacement|add-?on|accessor|bundle|combo|\bkit\b|\bpack\b|\d-?pack|dust ?bag|cleaning solution|brush|filter|mopping|dustbin|water (tank|station)|bracket|stand\b|outfits|service|guard plan|other( \d+)?$|relay switch|nfc card|solar panel|satellite|surround speaker|grommet|sticker|backpack straps|ear grips|(left|right) ear|eye mask|extension|\bfor govee\b|silicone strap|woven|gift set|care\+|protector|holder|mascot|stylus|\btag$/i;
function categorise(title, tags, type, shop, body) {
  const c = categoryOf(title, tags, type, shop, body); return c === "audio" && overHead(title, type, body) ? "cool_tech" : c;
}
function categoryOf(title, tags, type, shop, body) {
  if (shop.noEar || (shop.noun && !/headphones/i.test(title))) return "cool_tech";
  if (shop.everyday) return JUNK.test(title) || /cable|bundle|deal|gift|seel|enclosure|adapter|stands?$/i.test(type) ? null : /amplifier|\bamp\b|\bdac\b|preamp/i.test(title) ? "cool_tech" : EAR.test(title) || (!/speaker/i.test(title + type) && (EAR.test(type) || (!title.includes(":") && EAR.test(body.slice(0, 300))))) ? "audio" : "cool_tech";
  if (shop.audio) return (HIFI.test(title) && !/earphones? with .*\bdac\b/i.test(title)) || /dac|amp|player|decoder|speaker|interface|transmitter/i.test(type) ? "cool_tech" : EAR.test(`${title} ${type}`) || /\b(monitors?|dd|ba|planar|drivers?)\b/i.test(title) ? "audio" : HIFI.test(tags) && !EAR.test(tags) ? "cool_tech" : EAR.test(tags) ? "audio" : null;
  for (const [c, re] of RULES) if (re.test(title)) return shop.name === "M5Stack" && c === "tools_robotics" && /\b(core|stick|atom|dial|paper)/i.test(title) ? "esp32" : c;
  for (const [c, re] of RULES) if (re.test(`${type} ${tags}`)) return c;
  return null;
}
function variantFor(cat, t) {
  if (cat === "cool_tech") return /speaker|boom|karaoke|select 4|bookshelf/i.test(t) ? "speaker" : /light|lamp|bulb|lantern/i.test(t) ? "lamp" : "gadget";
  if (/\b(dial|knob|rotary|encoder)\b/i.test(t)) return "dial_hmi";
  return { lora_rf: "lora_node", audio: "iem_audio", displays_hid: "display_epaper", tools_robotics: "tool_module", arduino_pico: "board_usb", esp32: "board_compact" }[cat];
}

const CHIP = /\b(ESP32[- ]?(?:S3R?8?|S2|C[3-6]|C61|H2|P4)|ESP32(?:-PICO\S*)?|ESP8266|RP2350[AB]?|RP2040|nRF5\d{4}|STM32[A-Z]\w+|SAMD\d+|ATmega\w+|RA4M1|CC1101|SX12\d\d|LR11\d\d|PN532|ST25R\d+|MFRC522|RTL2832U|MLX90640|MLX90641|VL53L\d\w*|BME\d{3}|BMP\d{3}|BNO0\d\d|ICM-?\d+|LSM6\w+|SCD4\d|SGP\d\d|PCM510\d\w?|MAX98357\w?|ES9\d{3}\w*|CS43\d{3}|AK44\d\d\w*|CS46L41|IMX\d{3}|OV\d{4}|HX\d{4}|ZED-F9P|CM[0-5]\b|TMC\d{4}|DRV\d{4}\w?)/gi;
function everydaySpecs(title, body) {
  const all = title + " \n " + body.slice(0, 2500), has = (re) => re.test(all), one = (re, text = all) => (text.match(re) || [])[1];
  const con = [[/bluetooth/i, "Bluetooth"], [/wi-?fi/i, "Wi-Fi"], [/\bMatter\b/, "Matter"], [/\bzigbee\b/i, "Zigbee"], [/\bUSB-?C\b|type-?c\b/i, "USB-C"], [/\bQi2?\b|magsafe/i, "Magnetic / Qi"]].filter((x) => has(x[0])).map((x) => x[1]);
  const w = one(/(\d{1,3}) ?W\b/, title), lm = one(/(\d{2,5}) ?(?:lm|lumens?)\b/i, title), mah = one(/(\d{1,2}[,.]?\d{3}) ?mAh/i), kmah = one(/\b(\d{1,2})K\b/, title), res = one(/\b(4K|3K|2K|1080p)\b/i, title);
  const key = [res, w && w + " W", lm && lm + " lm", (mah || (kmah && /power bank/i.test(title))) && (mah ? mah.replace(/[,.]/, "") : kmah + "000") + " mAh"].filter(Boolean).slice(0, 2).join(", ");
  const ip = one(/\b(IP[X\d]\d)\b/), h = one(/(\d{1,2}) ?-?(?:h\b|hours?\b|hrs?\b)(?: of)? ?(?:-?play|battery|music)/i), io = [ip && ip + " rated", h && `up to ${h} h battery`, has(/alexa|google (home|assistant)/i) && "Voice assistants"].filter(Boolean);
  return { chipOrDriver: key || "—", connectivity: con.slice(0, 4).join(", ") || "—", ioOrFeature: io.join(", ") || "—", power: mah && !/power bank/i.test(title) ? "Rechargeable battery" : /solar/i.test(title) ? "Solar" : "—" };
}
function specs(cat, title, body, type) {
  if (cat === "cool_tech") return everydaySpecs(title, body);
  const all = title + " \n " + body;
  const norm = (s) => s.toUpperCase().replace(/^NRF/, "nRF").replace(/ESP32 ?-?(S|C|H|P)/, "ESP32-$1").replace("ATMEGA", "ATmega");
  const inTitle = uniq((title.match(CHIP) || []).map(norm)), chips = uniq([...inTitle, ...(body.slice(0, 2500).match(CHIP) || []).map(norm)]);
  let chip = (inTitle.length ? inTitle : chips).slice(0, 2).join(" + ");
  if (cat === "audio" && !chips.length) {
    const d = all.match(/\b\d+ ?DD ?\+ ?\d+ ?(?:BA|EST|PZT|Planar|BC)(?: ?\+ ?\d+ ?\w{2,6})?\b/i) || all.match(/\b\d{1,2}(?:\.\d)? ?mm\b[^.\n]{0,30}?\b(?:dynamic|planar|driver)\b(?: driver)?/i) || all.match(/\b(?:planar magnetic|balanced armature|electrostatic|dynamic) drivers?\b/i);
    chip = d ? d[0] : "";
  } else if (cat === "audio") chip = chips.slice(0, 1).join("");
  const con = [];
  const add = (re, l) => re.test(all) && con.push(l);
  add(/\bwi-?fi ?6\b/i, "Wi-Fi 6"); if (!con.length) add(/\bwi-?fi\b|802\.11/i, "Wi-Fi");
  add(cat === "audio" ? /\bbluetooth\b|true.?wireless|\bTWS\b|wireless (ear|head|semi|open)/i : /\bbluetooth\b|\bBLE\b/i, "Bluetooth"); add(/\blora(wan)?\b/i, "LoRa"); add(/\bzigbee\b/i, "Zigbee"); add(/\bMatter\b/, "Matter"); add(/\bNFC\b|\bRFID\b/i, "NFC/RFID"); add(/\bGNSS\b|\bGPS\b/i, "GNSS"); add(/ethernet|\bRJ45\b/i, "Ethernet"); add(/\bCAN ?(bus|FD)\b/i, "CAN");
  add(/\btype-?c\b|usb-?c\b/i, "USB-C"); if (cat === "audio") { add(/\b3\.5 ?mm\b/i, "3.5 mm"); add(/\b4\.4 ?mm\b/i, "4.4 mm"); add(/0\.78 ?mm/i, "0.78 mm 2-pin"); add(/\bMMCX\b/i, "MMCX"); }
  add(/\bI2C\b|I²C|Qw\/ST|STEMMA|Qwiic|Grove/i, "I2C"); if (con.length < 4) add(/\bSPI\b/, "SPI"); if (con.length < 4) add(/\bUART\b/, "UART");
  const io = [];
  const m1 = all.match(/(\d{1,2}(?:\.\d{1,2})?) ?(?:-?inch(?:es)?|["”″]|''| pollici)/i); if (m1 && +m1[1] < 14 && +m1[1] > 0.3 && /display|screen|lcd|oled|paper|ink|touch/i.test(all) && cat !== "audio") io.push(`${m1[1]}" ${/e-?paper|e-?ink/i.test(all) ? "e-paper" : /amoled/i.test(all) ? "AMOLED" : /oled/i.test(title) ? "OLED" : "display"}`);
  const fl = all.match(/(\d{1,3}) ?MB (?:of |QSPI |SPI )?flash/i), ps = all.match(/(\d{1,2}) ?MB (?:of |octal |OPI )?PSRAM/i); if (fl) io.push(fl[1] + " MB flash"); if (ps) io.push(ps[1] + " MB PSRAM");
  if (cat === "audio" && !/wired|monitor|\biems?\b/i.test(title) && /noise.cancel|\bANC\b/i.test(title + body.slice(0, 1500))) io.push("Noise cancelling");
  if (cat === "audio") { const z = all.match(/(\d{1,3}(?:\.\d)?) ?(?:Ω|ohms?)/i); if (z) io.push(z[1] + " ohm"); const s = all.match(/(\d{2,3}(?:\.\d)?) ?dB(?:\/(?:mW|V\w*))?/i); if (s && +s[1] > 80) io.push(s[0].replace(/\s+/g, " ")); const mw = cat === "audio" && /dac|amp|dongle/i.test(title) && all.match(/(\d{2,4}) ?mW\b/); if (mw) io.push("up to " + mw[1] + " mW"); }
  const keys = title.match(/(\d{1,2})[- ]?keys?\b/i); if (keys) io.push(keys[1] + " keys");
  let pw = ""; const mah = all.replace(/(\d)[,.](\d{3}) ?mAh/gi, "$1$2 mAh").match(/(\d{3,5}) ?mAh/i), v = all.match(/(\d{1,2}(?:\.\d)?) ?V? ?(?:-|–|~|to) ?(\d{1,2}(?:\.\d)?) ?V\b/);
  if (mah) pw = mah[1] + " mAh battery"; else if (v && +v[1] < +v[2]) pw = `${v[1]}–${v[2]} V`; else if (/\btype-?c\b|usb-?c\b/i.test(all) && cat !== "audio") pw = "USB-C"; else if (/\b3\.3 ?V\b/.test(all)) pw = "3.3 V"; else if (cat === "audio" && /dongle|portable dac|usb dac/i.test(title)) pw = "USB powered";
  return { chipOrDriver: clip(chip || "—", 40), connectivity: con.slice(0, 4).join(", ") || "—", ioOrFeature: io.slice(0, 3).join(", ") || "—", power: pw || "—" };
}
function hook(title, body) {
  for (const l of body.split(/\n|(?<=[.!?])\s+(?=[A-Z])/).map((x) => x.replace(/\s+/g, " ").trim())) {
    if (l.length < 38 || /\d ?V ?\/ ?\d|^\d+ .* 2 [A-Z\d]|\b(und|Sie|das|avec|los|para)\b/.test(l) || /^(please|note|you may|the compatible|frequency|plug|product name|impedance|sensitivity|the (lid|quantities)|replaceable|case\b|aluminum case|\w+(?: \w+){0,2}:|warning|attention|includes?|package|pre-?order|coupon|shipping|in stock|description|the shipment|this product|click|buy|save|\W)/i.test(l) || /https?:|@|\bwww\.|coupon|discount|discontinu/i.test(l)) continue;
    if (l.toLowerCase().startsWith(title.toLowerCase().slice(0, 40)) && l.length < title.length + 15) continue;
    return clip(l, 110);
  }
  return "";
}

// Some shops list themselves as the vendor, so a known maker named in the title wins.
const MAKERS = /\b(Adafruit|SparkFun|Waveshare|Pololu|Seeed|DFRobot|Raspberry Pi|Arduino|Pimoroni|Kitronik|M5Stack|LILYGO|Sipeed|Soldered|FiiO|Moondrop|Elektor)\b/i;
function brandOf(title, vendor, shop) {
  if (vendor && !vendor.toLowerCase().startsWith(shop.name.toLowerCase())) return clip(vendor, 30);
  const m = title.match(MAKERS);
  return m && !new RegExp("(per|for|to|compatib\\w+) (il |la |the )?" + m[0], "i").test(title) ? m[0] : shop.name;
}

function convert(p, shop, fx) {
  /* Cheapest version in stock, but not one far below the main version: those are usually an accessory sold as an option. */
  const main = +((p.variants || [])[0] || {}).price || 0;
  const v = (p.variants || []).filter((x) => x.available && +x.price > 0 && +x.price >= main * 0.6).sort((a, b) => a.price - b.price)[0];
  const raw = clean(p.title);
  let title = raw.replace(/'{2,}/g, '"').replace(/^pre[- ]?sale\s+/i, "").replace(/\s+/g, " ").replace(/®|™/g, "").trim(), tags = [].concat(p.tags || []).join(" "), type = clean(p.product_type).trim();
  if (shop.everyday) {
    if (/^UGREEN ES$/i.test(p.vendor || "")) return null; // the same products again, in Spanish
    if (JUNK.test(raw)) return null;
    title = title.replace(/^(\s*(\[[^\]]*\]|【[^】]*】))+\s*/, "").replace(/\s*[|｜]\s*/, ": ").replace(/\s*[|｜]\s*/g, ", ").replace(/[（(]\s*/g, "(").replace(/\s*[)）]/g, ")").trim();
    if (shop.code) title = title.replace(shop.code, "");
    const maker = shop.brand || (shop.vendorNames ? clean(p.vendor).trim() : "");
    if (maker && !title.toLowerCase().includes(maker.toLowerCase())) title = `${maker} ${title}`;
  }
  if (shop.noun) { const n = shop.noun(tags, type), last = n.split(" ").pop(); if (n && !new RegExp(last, "i").test(title)) title += " " + n; }
  if (shop.noVendor && shop.noVendor.test(clean(p.vendor).trim())) return null;
  if (shop.only && !shop.only.test(`${raw} ${type}`)) return null;
  if (shop.skip && (shop.skip.test(raw) || shop.skip.test(type))) return null;
  if (!v || !title || (!shop.everyday && SKIP.test(title) && !SKIP_KEEP.test(title)) || /e-?book|magazine|book|course|pdf|content block/i.test(type) || /^(cable|case|component|adapter|earphone cable|audio cable|eartips|accessor(y|ies)|bundles|home automation|cd dvd ess|boxes bundels|headphone cable|cable convertors?)$/i.test(type)) return null;
  if (/\b(915|433|470) ?mhz/i.test(title) && !/868/.test(title)) return null; // wrong radio band for a European default
  const price = Math.round((+v.price / fx) * 100) / 100;
  if (price < (shop.min || (shop.everyday ? 8 : MIN_EUR)) || price > (shop.max || MAX_EUR)) return null;
  const body = clean(p.body_html), category = categorise(title, tags, type, shop, body); if (!category) return null;
  const ear = category === "audio", wireless = ear && isWireless(title, type, body, shop);
  if (ear && !EAR.test(title) && !/\b(monitors?|dd|ba|buds)\b/i.test(title)) title += wireless ? " Wireless Earbuds" : " Wired Earphones";
  if (shop.audio && !ear && /^headphones$/i.test(type) && !EAR.test(title)) title += " Headphones";
  const was = +v.compare_at_price || 0, off = was > +v.price ? Math.round((1 - v.price / was) * 100) : 0;
  const several = new Set(p.variants.map((x) => x.price)).size > 1;
  const pros = [shop.origin === "eu_stock" ? "Ships from inside the EU" : shop.found ? "Found for a product you looked for" : shop.resells ? "Euro shop run from Germany" : shop.origin === "eu_store" ? "Sold by the brand's EU store" : "Sold directly by " + shop.name, "In stock at the last check"]; if (off >= 5 && off < 85) pros.push(`Listed at ${off}% off`);
  const cav = [];
  if (shop.rated) cav.push(`Buyers rate this store ${shop.rated} out of 5 on Trustpilot, mostly over support. A big retailer may be safer.`);
  if (category === "lora_rf" && /lora|433|868|915/i.test(title + body)) cav.push("Choose the 868 MHz version for Europe.");
  if (/battery (is )?not included|no battery|without battery/i.test(body)) cav.push("Battery not included.");
  if (/without headers|headers? not soldered|unsoldered|soldering (is )?required/i.test(body)) cav.push("Some soldering needed.");
  if (several) cav.push("Price is for the cheapest version in stock.");
  if (shop.found) cav.push("This shop was found by a web search. Check it before you pay."); else if (shop.origin === "eu_store") cav.push("The shop doesn't state where parcels are sent from.");
  if (shop.origin === "non_eu") cav.push(`Ships from outside the EU, so delivery can be slow${price <= 150 ? " and import fees apply" : " and normal tariffs apply"}.`);
  if (!cav.length) cav.push("Check shipping cost to Italy before ordering.");
  const sp = specs(category, title, body, type); if (ear) sp.connectivity = uniq([wireless ? "Bluetooth" : "Wired", ...sp.connectivity.split(", ").filter((x) => (wireless ? /USB-C/ : /mm|MMCX|USB-C/).test(x))]).slice(0, 4).join(", ");
  const about = ear && !shop.everyday && `${wireless ? "Wireless earbuds" : "Wired in-ear earphones"}${/^\d|driver/i.test(sp.chipOrDriver) && !sp.chipOrDriver.includes("…") ? ", " + sp.chipOrDriver.replace(/\bDrivers?\b|Dynamic|Planar|Magnetic|Balanced|Armature/g, (x) => x.toLowerCase()) : ""}${wireless && /noise/i.test(sp.ioOrFeature) ? ", with noise cancelling" : ""}.${wireless ? "" : /3\.5 mm/.test(sp.connectivity) ? " 3.5 mm plug." : ""}`;
  const cur = shop.currency, src = (p.images || [])[0], img = src && /^https:\/\/cdn\.shopify\.com\//.test(src.src) ? src.src + (src.src.includes("?") ? "&" : "?") + "width=720" : null;
  return {
    id: shop.host.replace(/^www\.|^shop\./, "").split(".")[0] + "-" + p.id, name: clip(title, 100), brand: shop.brand || brandOf(title, clean(p.vendor).replace(/®|™/g, "").trim(), shop), mpn: v.sku ? clip(String(v.sku), 40) : null,
    category, priceEur: price, priceNote: cur === "EUR" ? "Shop price; shipping extra" : `Converted from ${v.price} ${cur} at the ECB rate; shipping extra`,
    originZone: shop.origin, merchant: shop.name, ...(shop.rated ? { rated: shop.rated } : {}), url: `https://${shop.host}/products/${encodeURIComponent(p.handle)}`, imageUrl: img, hook: about || hook(title, body) || clip([sp.chipOrDriver, sp.connectivity, sp.ioOrFeature].filter((x) => x !== "—").join(", ") || "See the shop page for details.", 110),
    specs: sp, pros, ...launched(p), caveat: clip(cav.slice(0, 3).join(" "), 190), svgVariant: variantFor(category, title),
  };
}

/* When the shop launched it, if that is recent. Both dates must be: shops sometimes publish old products again. */
function launched(p) {
  const at = Date.parse(p.published_at), made = Date.parse(p.created_at || p.published_at), age = (t) => (Date.now() - t) / 864e5;
  return age(at) >= 0 && age(at) <= 21 && age(made) <= 120 ? { launched: new Date(at).toISOString().slice(0, 10) } : {};
}

/* One product page of a shop that was found. It must still show the product that was asked for. */
async function readPicks(shop, rates) {
  const out = [];
  for (const { url, want } of shop.pages || []) {
    const id = "found-" + createHash("sha256").update(url).digest("hex").slice(0, 14);
    try {
      const p = await readPage(url), fx = rates[p.currency]; if (!p.stock || !fx || !isSame(want, p)) continue;
      const title = p.brand && !shop.name.toLowerCase().startsWith(p.brand.toLowerCase()) && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name, like = { everyday: true, name: shop.name }, category = categorise(title, "", "", like, p.about) || "cool_tech", price = Math.round((p.price / fx) * 100) / 100, ear = category === "audio";
      const sp = specs(category, title, p.about, ""); if (ear) sp.connectivity = isWireless(title, "", p.about, like) ? "Bluetooth" : "Wired";
      out.push({ id, name: clip(title, 100), brand: p.brand || clip(title.split(" ")[0], 30), mpn: p.mpn || null, category, priceEur: price, priceNote: p.currency === "EUR" ? "Shop price; shipping extra" : `Converted from ${p.price} ${p.currency} at the ECB rate; shipping extra`, originZone: shop.origin, merchant: shop.name, url, imageUrl: p.image ? p.image + (p.image.includes("?") ? "&" : "?") + "width=720" : null,
        hook: hook(title, p.about) || "See the shop page for details.", specs: sp, pros: ["Found for a product you looked for", "In stock at the last check"], caveat: clip(`${shop.known ? "Check the shipping cost to Italy before ordering." : "This shop was found by a web search, so check its terms and shipping to Italy."} ${shop.origin === "non_eu" ? "It may ship from outside the EU." : ""}`, 190), svgVariant: variantFor(category, title), picked: true });
    } catch (e) { const was = old.items.find((i) => i.id === id); if (was) out.push(was); console.warn(`${shop.name}: ${url} (${e.message})`); }
    await sleep(500);
  }
  return out;
}
async function readShop(shop, rates) {
  if (!shop.found) return readFeedOf(shop, rates);
  const picks = await readPicks(shop, rates); let rest = [];
  if (shop.feed) { try { rest = (await readFeedOf(shop, rates)).filter((i) => !picks.some((p) => p.url === i.url)); } catch (e) { console.warn(`${shop.name}: list not read (${e.message})`); rest = old.items.filter((i) => i.merchant === shop.name && !i.picked); } }
  return [...picks, ...rest];
}
async function readFeedOf(shop, rates) {
  /* country=IT asks for the price an Italian visitor sees. A shop's stated currency can be wrong, so it is
     read from a product page and that product's price must equal the feed's, or the shop is skipped. */
  const raw = [];
  for (let page = 1; page <= (shop.found ? 8 : 90); page++) {
    const { products } = await (await get(`https://${shop.host}/products.json?limit=250&country=IT&page=${page}`)).json();
    if (!Array.isArray(products)) throw new Error("unexpected feed");
    raw.push(...products); if (products.length < 250) break;
    await sleep(1500);
  }
  const probe = raw.find((p) => p.variants && p.variants.length && +p.variants[0].price > 0);
  if (!probe) throw new Error("empty feed");
  const { product } = await (await get(`https://${shop.host}/products/${encodeURIComponent(probe.handle)}.json?country=IT`)).json();
  const same = product.variants.find((v) => v.id === probe.variants[0].id);
  if (!same || same.price !== probe.variants[0].price) throw new Error("feed and product page disagree on price");
  shop.currency = same.price_currency;
  const fx = rates[shop.currency];
  if (!fx) throw new Error("no exchange rate for " + shop.currency);
  raw.sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));
  const out = raw.map((p) => convert(p, shop, fx)).filter(Boolean), n = {};
  const best = new Map(); // the same product listed twice: keep the cheaper listing
  for (const i of out) { const k = i.name.toLowerCase(), b = best.get(k); if (!b || i.priceEur < b.priceEur) best.set(k, i); }
  const kept = [...best.values()].filter((i) => (n[i.category] = (n[i.category] || 0) + 1) <= ((shop.caps || {})[i.category] || PER_SHOP_CATEGORY));
  if (!kept.length) throw new Error("feed had nothing usable");
  console.log(`${shop.name}: ${raw.length} read, ${kept.length} kept`, n);
  return kept;
}

let old = { items: [], shops: {} };
try { old = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch { /* first run */ }
let rates = old.rates, ratesDate = old.ratesDate;
try {
  const xml = await (await get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml")).text(), r = { EUR: 1 };
  for (const m of xml.matchAll(/currency='([A-Z]{3})' rate='([\d.]+)'/g)) r[m[1]] = +m[2];
  if (!r.USD || !r.GBP) throw new Error("unexpected ECB format");
  rates = { EUR: 1, USD: r.USD, GBP: r.GBP }; ratesDate = (xml.match(/time='([\d-]+)'/) || [])[1];
} catch (e) { if (!rates) throw e; console.warn("ECB rates unavailable, keeping the previous ones:", e.message); }

/* A search started by hand can be for one category: then only the shops that sell it are read. Any read in the last ten minutes are left alone. */
const ONE = { "Cool Tech": "cool_tech", "ESP32": "esp32", "LoRa / RF": "lora_rf", "Earphones": "audio", "Arduino / Pico": "arduino_pico", "Displays / HID": "displays_hid", "Sensors / Tools": "tools_robotics" }[process.env.CATEGORY];
const asked = requested() ? loadFound().last : null, byHand = !!process.env.CATEGORY, sells = new Set(old.items.filter((i) => i.category === ONE).map((i) => i.merchant));
const due = asked ? SHOPS.filter((s) => s.found && asked.results.some((r) => r.ok && r.host === s.host)) : SHOPS.filter((s) => (!ONE || sells.has(s.name)) && !(byHand && Date.now() - Date.parse((old.shops[s.name] || {}).checkedAt) < 10 * 60e3));
if (!due.length && !asked) { console.log("Those shops were read minutes ago; nothing to do."); process.exit(0); }
console.log(`Reading ${due.length} of ${SHOPS.length} shops`);
const now = new Date().toISOString(), shops = {};
/* Most shops share one host, so only a few are read at a time. The biggest one starts first. */
const queue = [...SHOPS].sort((a, b) => (b.name === "The Pi Hut") - (a.name === "The Pi Hut")), read = async (s) => {
  if (!due.includes(s)) { const k = old.items.filter((i) => i.merchant === s.name); if (old.shops[s.name]) shops[s.name] = old.shops[s.name]; return k; }
  try { const k = await readShop(s, rates); shops[s.name] = { checkedAt: now, count: k.length }; return k; }
  catch (e) { // one shop failing never empties the feed: its last good items stay, with their old date
    const k = old.items.filter((i) => i.merchant === s.name); console.warn(`${s.name} failed (${e.message}); keeping ${k.length} earlier items`);
    shops[s.name] = { ...(old.shops || {})[s.name], count: k.length, error: true }; return k;
  }
}, parts = [];
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) parts.push(await read(queue.shift())); }));
if (due.length && due.every((s) => shops[s.name].error)) { console.error("Every shop failed, so the catalog was left unchanged."); process.exit(1); }
const VARIANT = /\b(black|white|cool white|warm white|red|blue|green|yellow|pink|purple|gr[ea]y|silver|gold|orange|clear|transparent|cherry|titanium|beige|brown|nero|nera|bianc[oa]( (caldo|freddo))?|ross[oa]|blu|verde|giall[oa]|rosa|viola|arancione|grigi[oa]|iso(-\w+)?|ansi|layout|german|french|spanish|italian|nordic|swiss|uk|limited|special|edition|versione?|led|leds|only)\b/g;
/* One product sold by several shops appears once: the EU shop's listing if there is one, otherwise the cheapest. */
const GENERIC = /^(\d+(\.\d+)?mm|\d+(dd|ba|est|bc)\S*|in-?ears?|iems?|earphones?|headphones?|earbuds?|headsets?|hi-?fi|hi-?res|dynamic|planar|driver|drivers|dual|triple|three|two|single|balanced|portable|usb|dac\S*|amp|desktop|bluetooth|wireless|flagship|universal|wired|open-?back|closed?-?back|over-?ear|hybrid|audio|with|fully|decoder|high|hybrids?|magnetic|electrostatic|monitor|music|\W+)$/i;
function sameKeys(i) {
  const words = i.name.toLowerCase().replace(/[()\[\],:|/]/g, " ").split(/\s+/).filter(Boolean), keys = ["n:" + words.join(" ").replace(/[^a-z0-9.]+/g, "")];
  const sku = (i.mpn || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/^(ADA|DFR|SKU|K|U|M|C|SEN|SEED|PIM|ZIP|KIT|WS|SC|DEV|BOB|SER|FIT|A)\d{3,}/.test(sku) && !/^(SC|A)\d{3,}/.test(sku) || /^ADA\d+/.test(sku)) keys.push("s:" + i.brand.toLowerCase() + sku);
  if (i.category === "audio" || HIFI.test(i.name)) {
    const cut = words.findIndex((w, n) => n > 0 && GENERIC.test(w)), core = cut < 0 ? words : words.slice(0, cut);
    if (core.length > 1) keys.push("a:" + core.join("").replace(/[^a-z0-9]/g, ""));
  }
  /* Colours, sizes, revisions and keyboard layouts of one product count as one product. */
  if (i.category === "audio") return keys; // there, "Red" or "Pro" is another model
  const everyday = i.category === "cool_tech";
  const core = i.name.toLowerCase().replace(/\([^)]*\)?/g, " ").replace(/[\d.,]+ ?(:|\/) ?[\d.,]+/g, " ").replace(/[-+±]?\d[\d.,]*\s?(x\s?\d[\d.,]*\s?)*(mah|ma|a|v|w|kg(\.cm)?|g|cm|mm|m|gb|mb|tb|kpa|psi|rpm|ohm|k|lm|°c)\b/g, (x) => (everyday && !/(mah|w|gb|tb|lm)$/.test(x) ? x : " "))
    .replace(/\bv\d+(\.\d+)+\b|\brev ?\d+\b|\b\d+-pack\b/g, " ").replace(VARIANT, " ").replace(/[^a-z0-9]+/g, " ").trim();
  if (core.split(" ").length > 1 && core.length > 8) keys.push("v:" + i.category + i.brand.toLowerCase() + core);
  return keys;
}
/* Several shops, one product: the cheapest once import costs are added. The listing already shown stays unless another is clearly
   better, or a product already seen would come back under another shop. */
const shown = new Set(old.items.map((i) => i.id));
const landed = (i) => (i.originZone !== "non_eu" ? i.priceEur : i.priceEur <= 150 ? i.priceEur + 6.1 : i.priceEur * 1.25);
const better = (i) => landed(i) * (shown.has(i.id) ? 0.7 : 1);
/* A reseller words names its own way, so its items are also compared word by word with the other shops' items of the same brand. */
const FILLER = new Set("the a an and with for of to in by on from official original new kit board module development dev based compatible support supports onboard version edition inch ips lcd display screen type-c usb wifi bluetooth ble iot raspberry pi pico arduino esp32 studio".split(" "));
const wordsOf = (i) => new Set(i.name.toLowerCase().replace(/(\d)[ -]?inch(es)?\b|(\d)["”″]/g, "$1$3in").replace(/[^a-z0-9.+]+/g, " ").split(" ").map((w) => w.replace(/^\.+|\.+$/g, "")).filter((w) => w && !FILLER.has(w)));
const RESELLERS = new Set(SHOPS.filter((s) => s.resells).map((s) => s.name));
function alreadySold(all) {
  const own = all.filter((i) => !RESELLERS.has(i.merchant)).map(wordsOf), at = new Map();
  own.forEach((w, n) => w.forEach((x) => at.set(x, (at.get(x) || []).concat(n))));
  return (i) => {
    const w = wordsOf(i), brand = i.brand.toLowerCase().split(" ")[0], k = [...w].filter((x) => x !== brand), hits = new Map();
    for (const x of k) for (const n of at.get(x) || []) hits.set(n, (hits.get(n) || 0) + 1);
    for (const [n, c] of hits) { const o = [...own[n]].filter((x) => x !== brand).length; if (c >= 2 && c / Math.min(k.length, o) >= 0.75 && c / Math.max(k.length, o) >= 0.45 && ![...w].some((x) => /^\d+(\.\d+)?in$/.test(x) && !own[n].has(x))) return true; }
    return false;
  };
}
const ready = parts.flat().map((i) => (i.picked ? i : tidy(i))).filter(Boolean), sold = alreadySold(ready);
const taken = new Set(), items = [], merged = [], owner = new Map(), variants = new Set();
for (const i of ready.filter((i) => i.picked || !RESELLERS.has(i.merchant) || !sold(i)).sort((a, b) => better(a) - better(b))) {
  const k = sameKeys(i), hit = !i.picked && k.find((x) => taken.has(x)); if (hit) { merged.push(`${i.merchant}: ${i.name} [${hit}]`); if (hit[0] === "v") variants.add(owner.get(hit)); } else items.push(i);
  if (!hit) k.forEach((x) => { taken.add(x); owner.set(x, i); });
}
for (const i of variants) if (!/cheapest version/.test(i.caveat)) i.caveat = clip(`Also sold in other versions. ${i.caveat}`, 190);
console.log("Merged", merged.length, "duplicates"); if (process.env.SHOW_MERGED) console.log(merged.filter((_, n) => n % 9 === 0).join("\n"));
fs.writeFileSync(OUT, `{"version":1,"generatedAt":${JSON.stringify(now)},"fullAt":${JSON.stringify(due.length === SHOPS.length ? now : old.fullAt || old.generatedAt || now)},"ratesDate":${JSON.stringify(ratesDate)},"rates":${JSON.stringify(rates)},"shops":${JSON.stringify(shops)},"items":[\n${items.map((i) => JSON.stringify(i)).join(",\n")}\n]}\n`);
console.log("Wrote", items.length, "items");
