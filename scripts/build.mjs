// Only needed after editing src/. Run: npm ci && npm run build
import * as esbuild from "esbuild";
import fs from "node:fs";
import { createHash } from "node:crypto";
await esbuild.build({ entryPoints: ["src/main.jsx"], bundle: true, minify: true, format: "iife", jsx: "automatic", target: "es2020", outfile: "public/app.js", define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none" });
const id = createHash("sha256").update(fs.readFileSync("public/app.js")).update(fs.readFileSync("public/index.html")).update(fs.readFileSync("src/sw.js")).digest("hex").slice(0, 10);
fs.writeFileSync("public/sw.js", fs.readFileSync("src/sw.js", "utf8").replace("__BUILD__", id));
console.log("Built", id);
