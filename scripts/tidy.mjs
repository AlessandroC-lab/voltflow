// The last look at every item before it is published: drops what isn't a gadget or isn't for Italy, and fixes the shelf it stands on.
const DROP = [
  /^\[?EOL\]?\b|\[?discontinued\]?/i,
  /\b(US915|CN470|AS923|AU915)\b/,                                   // LoRa bands not allowed in Europe
  /\bspina uk\b|\(uk\)|united king?dom|\buk plug\b/i,
  /raspberry pi notebook|handbuch|carbon removal|\bpouch\b|enamel badge|felt padding|anti-static/i,
  /(?<!motors? \+ )\baccessor(y|ies)( kit)?$|^watch accessory/i,
  /\biron tip\b(?!s\))|\btip (cleaner|cleaning|tinner)|tip for miniware|soldering tip:|replacement tips|soldering iron (stand|pump|base)/i,
  /\bmale headers\b|push header shim|connettori per/i,
  /remote control for|\bmale\b.*\bto\b.*\bfemale\b/i,
];
const BARE_ANTENNA = (i) => /antenn[ae]/i.test(i.name) && !/\b(with|without|incl|con antenna|dual|board|unit|module|reader|breakout|sdr|esp32|gateway)\b|ANT500|chip antenna/i.test(i.name);
const NOUNS = [[/controller|gamepad|\bpad\b|arcade stick|\bSN30|\bN30|\bM30|Ultimate|Lite|Pro 3|GC\b/i, "Game controller", /^8BitDo$/], [/keyboard/i, "Keyboard"], [/\bmouse\b/i, "Mouse"], [/power bank/i, "Power bank"], [/charger|charging/i, "Charger"], [/speaker/i, "Speaker"], [/tripod|selfie stick/i, "Tripod"], [/light|lamp/i, "Light"], [/microphone|\bmic\b/i, "Microphone"], [/receiver|adapter|dongle/i, "Wireless adapter"], [/\bamp|\bdac\b/i, "Hi-fi amplifier or DAC"], [/\bhub\b|dock/i, "Dock or hub"], [/headphones?/i, "Headphones"], [/earbuds/i, "Wireless earbuds"]];

/* Not gadgets: books, empty boxes, repair and cleaning parts. */
const DROP_MAKER = /handbook|\bprojects book|gaming with raspberry pi|certification bundle|modulbox|dreamcase|raspibox|^pibow\b|cases$|acrylic case|omnivesa|drinks bottle|repair kit|cleaning kit|display power kit|shipped from the us/i;
const VARIANT = { esp32: "board_compact", arduino_pico: "board_usb", lora_rf: "lora_node", displays_hid: "display_epaper", tools_robotics: "tool_module" };
const RADIO = /lora|meshtastic|zigbee|thread|z-wave|rfid|\bnfc\b|\buwb\b|ultra-?wideband|nb-?iot|cat-?m|gsm|\bsdr\b|sx12|rfm\d|sub-?ghz|nrf5\d|xbee|\bT-|\bT3\b|flipper|hackrf|\bmg24\b/i;
const ESP = /esp32|esp8266|huzzah|m5stick/i;
/* The shelf a maker item belongs on, when its name says so clearly; otherwise it stays where it is. */
function shelf({ category: c, name: n, specs }) {
  if (/\bmotor|gearmotor|motoriduttori|\bservo\b/i.test(n) && c === "displays_hid") return "tools_robotics";
  if (c === "arduino_pico") {
    if (/\brfm\d\d|nb-?iot/i.test(n)) return "lora_rf";
    if (/solder sucker/i.test(n)) return "tools_robotics";
    if (ESP.test(n) && !/arduino|for raspberry|per raspberry|rp2040|\bnula\b/i.test(n)) return "esp32";
  }
  if (c === "lora_rf" && !RADIO.test(n)) return /\bgps\b|gnss/i.test(n) ? "tools_robotics" : ESP.test(n + specs.chipOrDriver) && !/rp2040/i.test(specs.chipOrDriver) ? "esp32" : /rp2040|winc1500|\b2040\b/i.test(n) ? "arduino_pico" : c;
  if (c === "displays_hid" && /kit with original arduino/i.test(n)) return "arduino_pico";
  if (c === "tools_robotics") {
    if (/^(portenta h7|nicla )|kit for (the arduino|(bbc )?micro:bit)/i.test(n)) return "arduino_pico";
    if (/huzzah32/i.test(n)) return "esp32";
    if (/(rgb|led|5x5|charlieplexed) matrix|neomatrix/i.test(n)) return "displays_hid";
  }
  if (c === "esp32" && !ESP.test(n + specs.chipOrDriver)) {
    if (/xiao (nrf|mg24)|nb-?iot/i.test(n)) return "lora_rf";
    if (/nula/i.test(n)) return "arduino_pico";
    if (/chain rgb matrix/i.test(n)) return "displays_hid";
    if (/\bunit\b|relay|servo|air quality|^m5stack chain|weatherproof strip/i.test(n) && !/stick|stamp/i.test(n)) return "tools_robotics";
  }
  return c;
}
/* Headphones worn over or on the ear stand with the earphones. Amplifiers and converters for them don't. */
const HEADPHONES = (i) => i.category === "cool_tech" && /headphones?\b|headsets?\b/i.test(i.name) && !/\bamp\w*|\bdac\b|preamp|converter|decoder|stand\b|receiver|transmitter/i.test(i.name);
function toEarphones(i) {
  const { chipOrDriver: key, connectivity: con, ioOrFeature: io } = i.specs, text = `${i.name} ${i.hook}`, mm = (text.match(/\b(\d{2}) ?mm\b/) || [])[1];
  const link = /Bluetooth/.test(con) ? con : /bluetooth/i.test(i.name) || i.brand === "soundcore" ? "Bluetooth" : /wireless/i.test(text) ? "Wireless" : /\bwired\b/i.test(i.name) ? "Wired" : con;
  /* A few hours is what a quick charge gives, not the battery life of headphones. */
  const more = [/noise.?cancel|\bANC\b/i.test(text) && "Noise cancelling", io !== "—" && !/up to (\d|1[0-4]) h/.test(io) && io, /mAh/.test(key) && `${key} battery`].filter(Boolean);
  return { ...i, category: "audio", svgVariant: "iem_audio", specs: { ...i.specs, chipOrDriver: mm ? `${mm} mm driver` : "—", connectivity: link, ioOrFeature: more.join(", ") || "—" } };
}

export function tidy(i) {
  if (DROP.some((re) => re.test(i.name)) || BARE_ANTENNA(i) || (!/^(cool_tech|audio)$/.test(i.category) && DROP_MAKER.test(i.name))) return null;
  const out = HEADPHONES(i) ? toEarphones(i) : { ...i };
  const to = shelf(i); if (to !== i.category) { out.category = to; out.svgVariant = VARIANT[to]; }
  if (/^(cool_tech|audio)$/.test(i.category) && /^(See the shop page|(Bluetooth|USB-C|Wi-Fi|Wired)$)/.test(i.hook)) {
    const kinds = NOUNS.filter(([, , only]) => !only || only.test(i.brand)), plain = kinds.slice(i.brand === "8BitDo" ? 1 : 0), hit = plain.find(([re]) => re.test(i.name)) || kinds.find(([re]) => re.test(i.name));
    if (hit) out.hook = `${hit[1]} by ${i.brand}${/Bluetooth/.test(i.specs.connectivity) && !/wireless/i.test(hit[1]) ? ", with Bluetooth" : ""}.`;
  }
  return out;
}
