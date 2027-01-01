// Checks that From link recognises the exact model. Run: npm test
import { buildIndex } from "../src/find.js";
import { readCited, twinOf } from "../src/cite.js";
const items = `Flipper Zero|Flipper Zero
Flipper Zero|Flipper Zero Wifi Devboard
Lab401|Light Messenger - POV Light Painter for Flipper Zero
M5Stack|M5Stack Cardputer Kit w/ M5StampS3
M5Stack|M5Stack Cardputer Adv Version (ESP32-S3)
LILYGO|T-Deck
LILYGO|T-Deck Plus
LILYGO|T-Deck Pro
Keychron|Keychron K2 Wireless Mechanical Keyboard (UK ISO Layout) - Version 2
Keychron|Keychron K2 Pro QMK/VIA Wireless Mechanical Keyboard ISO Layout Collection
Keychron|Keychron K2 Max QMK Wireless Mechanical Keyboard
Moondrop|MOONDROP CHU III Wired Earphones
Moondrop|Moondrop Chu II DSP Wired Earphones
KZ|KZ ZSN PRO Wired Earphones
KZ|KZ ZSN PRO X Wired Earphones
7HZ|7HZ x Crinacle Zero: 2 Wired Earphones
Raspberry Pi|Raspberry Pi 5
Raspberry Pi|Raspberry Pi 5 Official Active Cooler
Raspberry Pi|Raspberry Pi 5 Official 27W PSU
Raspberry Pi|Raspberry Pi Pico 2 W
UGREEN|UGREEN Nexode 65W USB C GaN Charger-3 Ports Wall Charger
UGREEN|UGREEN Nexode 100W 5-Port GaN Fast Charger
HELTEC|HELTEC Mesh Node T114 V2 nRF52840 SX1262 GPS Meshtastic LoRaWAN 868Mhz
ZiiGaat|ZiiGaat Odyssey Wired Earphones
SwitchBot|SwitchBot Smart Video Doorbell
SwitchBot|SwitchBot Hub 2
Adafruit|Adafruit MPU-6050 6-DoF Accel and Gyro Sensor
Pimoroni|VL53L1X Time of Flight (ToF) Sensor Breakout`.split("\n").map((l, n) => { const [brand, name] = l.split("|"); return { id: "i" + n, brand, name, merchant: brand, priceEur: 10 + n, category: /MPU|VL53/.test(name) ? "tools_robotics" : "cool_tech", url: "https://shop.test/products/p" + n }; });
const index = buildIndex(items);
const cases = `Flipper Zero > Flipper Zero
Flipper Zero WiFi Dev Board > Flipper Zero Wifi Devboard
Custodia per Flipper Zero >
M5Stack Cardputer > M5Stack Cardputer Kit
M5Stack Cardputer Adv > M5Stack Cardputer Adv
Lilygo T Deck > T-Deck
Lilygo T-Deck Plus > T-Deck Plus
Keychron K2 Pro > Keychron K2 Pro
Keychron K2 Max > Keychron K2 Max
Keychron K2 HE >
Moondrop Chu 3 > MOONDROP CHU III
Moondrop Chu 2 >
KZ ZSN Pro X > KZ ZSN PRO X
7Hz Zero 2 > 7HZ x Crinacle Zero: 2
Raspberry Pi 5 > Raspberry Pi 5
Raspberry Pi 5 active cooler > Raspberry Pi 5 Official Active Cooler
Raspberry Pi 4 >
UGREEN Nexode 65W > UGREEN Nexode 65W
UGREEN Nexode 45W >
Heltec T114 > HELTEC Mesh Node T114
Samsung Odyssey G9 >
Ring Video Doorbell >
Sony WH-1000XM5 >
iPhone 17 Pro Max >`.split("\n").map((l) => l.split(/ > ?/));
let bad = 0; const fail = (...x) => { bad++; console.error("FAIL", ...x); };
const exact = new Set(["Flipper Zero", "T-Deck", "T-Deck Plus", "Raspberry Pi 5"]);
for (const [text, want] of cases) for (const [how, got] of [["link", readCited(index, { text: `${text}: https://amzn.to/abc` }).cited.map((c) => c.item).filter(Boolean)], ["title", readCited(index, { title: `${text} review` }).items.map((f) => f.item)]]) {
  const names = got.map((i) => i.name);
  if (want ? names.length !== 1 || !(exact.has(want) ? names[0] === want : names[0].startsWith(want)) : names.length) fail(how, text, "→", names.join(" + ") || "nothing");
}
for (const [q, want] of [["MPU6050", "Adafruit MPU"], ["InvenSense MPU-6050", "Adafruit MPU"], ["ST VL53L1X ToF sensor", "VL53L1X"], ["VL53L0X", ""], ["PMW3901 optical flow sensor", ""], ["ESP32-S3", ""]]) { const i = twinOf(index, q); if (want ? !i || !i.name.startsWith(want) : i) fail("part", q, "→", i && i.name); }
const list = readCited(index, { title: "Le migliori cuffie", text: "Iscriviti al canale: https://bit.ly/a\nAcquista qui le Moondrop Chu II DSP: https://amzn.to/1\nCodice sconto: https://shop.test/discount/X\nhttps://www.amazon.it/Elgato-Stream-Deck-MK-2/dp/B09738CV2G\nLa mia attrezzatura:\nShure SM7B: https://amzn.to/5" }).cited.map((c) => `${c.how}:${c.name}`).join("|");
if (list !== "link:Moondrop Chu II DSP|link:Elgato Stream Deck MK 2|gear:Shure SM7B") fail("description", list);
console.log(bad ? `${bad} failed` : `All ${cases.length * 2 + 7} link checks passed`); process.exit(bad ? 1 : 0);
