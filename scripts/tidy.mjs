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

export function tidy(i) {
  if (DROP.some((re) => re.test(i.name)) || BARE_ANTENNA(i)) return null;
  const out = { ...i };
  if (i.category === "displays_hid" && /\bmotor|gearmotor|motoriduttori|\bservo\b/i.test(i.name)) { out.category = "tools_robotics"; out.svgVariant = "tool_module"; }
  if (/^(cool_tech|audio)$/.test(i.category) && /^(See the shop page|(Bluetooth|USB-C|Wi-Fi|Wired)$)/.test(i.hook)) {
    const kinds = NOUNS.filter(([, , only]) => !only || only.test(i.brand)), plain = kinds.slice(i.brand === "8BitDo" ? 1 : 0), hit = plain.find(([re]) => re.test(i.name)) || kinds.find(([re]) => re.test(i.name));
    if (hit) out.hook = `${hit[1]} by ${i.brand}${/Bluetooth/.test(i.specs.connectivity) && !/wireless/i.test(hit[1]) ? ", with Bluetooth" : ""}.`;
  }
  return out;
}
