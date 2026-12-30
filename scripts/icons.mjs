// Draws the app icons. Only needed if the design changes; requires Playwright.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const art = (pad, r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${r}" fill="#0b0e12"/><g transform="translate(256 256) scale(${pad}) translate(-256 -256)"><path d="M56 256h92l34-104 52 226 54-300 46 178h122" fill="none" stroke="#34d399" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><circle cx="456" cy="256" r="24" fill="#f59e0b"/></g></svg>`;
const b = await chromium.launch(), p = await b.newPage();
for (const [f, s, pad, r] of [["icon-192", 192, 0.86, 96], ["icon-512", 512, 0.86, 96], ["icon-maskable-512", 512, 0.68, 0], ["apple-touch-icon", 180, 0.8, 0]]) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${art(pad, r)}`);
  await p.screenshot({ path: `public/${f}.png`, omitBackground: true });
}
await b.close();
