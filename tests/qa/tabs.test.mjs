import { test, after } from "node:test"; import assert from "node:assert/strict"; import { open, stop, wait } from "./helpers.mjs";
after(stop);
test("gadgets saved in two open tabs are both kept", async () => {
  const a = await open(); try { const two = await a.ctx.newPage(); await two.goto(a.base); await two.getByRole("button", { name: "Save to wishlist" }).first().waitFor();
    await a.page.getByRole("button", { name: "Save to wishlist" }).nth(0).click(); await wait(900); await two.getByRole("button", { name: "Save to wishlist" }).nth(1).click(); await wait(900);
    assert.equal((await a.stored("wishlist")).length, 2); } finally { await a.close(); }
});
