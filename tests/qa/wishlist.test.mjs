import { test, after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { open, stop, GEMINI, GITHUB, item, catalog, ITEMS } from "./helpers.mjs";
after(stop);
const RETURNING = { prefs: { maxPrice: 60 }, seen: { keys: ["qa-test-"], dismissed: [], tags: [] } };   // not a first visit, so the welcome message plays no part
const saveFirst = (a) => a.page.getByRole("button", { name: "Save to wishlist" }).first();
const wishes = async (a) => (await a.stored("wishlist") || []).map((w) => w.id);
const upload = async (a, label, text) => { const [f] = await Promise.all([a.page.waitForEvent("filechooser"), a.dialog().getByText(label, { exact: true }).click()]); await f.setFiles({ name: "qa-test-.json", mimeType: "application/json", buffer: Buffer.from(text) }); await a.page.waitForTimeout(700); };

test("F1 a saved gadget is still saved after a reload", async () => {
  const a = await open(); await saveFirst(a).click(); await a.page.getByRole("button", { name: "Wishlist, 1 saved" }).waitFor(); await a.page.waitForTimeout(900);
  const before = await wishes(a); assert.equal(before.length, 1); await a.page.reload(); await a.page.getByRole("button", { name: "Wishlist, 1 saved" }).waitFor();
  await a.page.getByRole("button", { name: "Wishlist, 1 saved" }).click(); const name = ITEMS.find((i) => i.id === before[0]).name; assert.ok((await a.dialog().innerText()).includes(name)); assert.deepEqual(a.log.errors, []); await a.close();
});
test("F1 a gadget saved a moment before the page closes isn't lost", async () => {
  const a = await open(); await saveFirst(a).click(); await a.page.reload(); await a.page.getByRole("button", { name: "Wishlist, 1 saved" }).waitFor({ timeout: 4000 }); await a.close();
});
test("F3 a double tap on the heart leaves one clean state, never two copies", async () => {
  const a = await open(); await saveFirst(a).dblclick(); await a.page.waitForTimeout(900); const ids = await wishes(a); assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length <= 1); await a.close();
});
test("F4 a backup holds the wishlist but neither key", async () => {
  const a = await open({ store: { gemini: GEMINI, github: GITHUB } }); await saveFirst(a).click(); await a.page.waitForTimeout(700); await a.page.getByRole("button", { name: "Settings" }).click();
  const [d] = await Promise.all([a.page.waitForEvent("download"), a.dialog().getByRole("button", { name: "Save a backup" }).click()]); const text = fs.readFileSync(await d.path(), "utf8"), j = JSON.parse(text);
  assert.equal(j.items.length, 1); assert.ok(!text.includes(GEMINI)); assert.ok(!text.includes(GITHUB)); assert.ok(!/github_pat_|AQ\./.test(text)); await a.close();
});
test("F1 a backup restores the wishlist on an empty phone", async () => {
  const a = await open(); await a.page.getByRole("button", { name: "Settings" }).click(); await upload(a, "Restore a backup", JSON.stringify({ app: "voltflow", version: 2, backup: true, items: [{ ...ITEMS[2], note: "qa-test- note" }], prefs: { maxPrice: 35 }, extra: {}, seen: {} }));
  await a.page.getByText("Backup restored. 1 gadget added to your wishlist.").waitFor(); await a.page.waitForTimeout(700); assert.equal((await a.stored("wishlist"))[0].note, "qa-test- note"); assert.equal((await a.stored("prefs")).maxPrice, 35); await a.close();
});
test("F3 a broken import file changes nothing and says why", async () => {
  const a = await open({ store: RETURNING }); await a.page.getByRole("button", { name: /^Wishlist/ }).click(); await upload(a, "Import JSON", "{not json"); await a.page.getByText("That file isn't valid JSON.").waitFor(); assert.deepEqual(await wishes(a), []); await a.close();
});
test("F1 on a first visit the welcome message doesn't cover Import JSON", async () => {
  const a = await open(); await a.page.getByText("Welcome! Swipe up", { exact: false }).waitFor(); await a.page.getByRole("button", { name: /^Wishlist/ }).click();
  const box = await a.dialog().getByText("Import JSON", { exact: true }).boundingBox(), top = await a.page.evaluate(([x, y]) => (document.elementFromPoint(x, y).closest("label, .vf-toast") || document.body).textContent, [box.x + box.width / 2, box.y + box.height / 2]); assert.equal(top.trim(), "Import JSON"); await a.close();
});
test("F3 importing the same gadget twice adds it once", async () => {
  const a = await open({ store: RETURNING }); await a.page.getByRole("button", { name: /^Wishlist/ }).click(); await upload(a, "Import JSON", JSON.stringify([ITEMS[0], ITEMS[0], { name: "x" }])); await a.page.getByText("1 added, 1 already saved, 1 not valid").waitFor(); assert.deepEqual(await wishes(a), ["qa-a"]); await a.close();
});
test("F4 deleting all data removes every key and saved item", async () => {
  const a = await open({ store: { gemini: GEMINI, github: GITHUB, wishlist: [ITEMS[0]] } }); await a.page.getByRole("button", { name: "Settings" }).click(); await a.dialog().getByRole("button", { name: "Delete all my data" }).click(); await a.dialog().getByRole("button", { name: "Yes, delete everything" }).click();
  await a.page.getByRole("button", { name: "Wishlist, 0 saved" }).waitFor(); await a.page.waitForTimeout(900); const left = await a.page.evaluate(() => JSON.stringify(localStorage)); assert.ok(!left.includes("AQ.") && !left.includes("github_pat_") && !left.includes("Alfa"), left.slice(0, 300)); await a.close();
});
test("F1 a price drop on a saved gadget is reported with the exact amounts", async () => {
  const a = await open({ store: { wishlist: [{ ...ITEMS[2], savedPrice: 60, savedAt: Date.now() - 864e5 }] }, net: { catalog: () => catalog(ITEMS.map((i) => (i.id === "qa-c" ? { ...i, priceEur: 45 } : i))) } });
  await a.page.getByRole("button", { name: "Wishlist, 1 saved" }).click(); const t = await a.dialog().innerText(); assert.match(t, /€45\.00/); assert.match(t, /€15\.00|€60\.00/); await a.close();
});
