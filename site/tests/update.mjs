// Somebody has visited the version that is live now, and the new one goes up. Their next load must show the new one, and it must open.
//   node update.mjs <live site's folder> <new site's folder> <port> [chrome|firefox|webkit]
// Run it before every release. Files are sent with GitHub Pages' ten minutes, so the browser still holds the old helper files.
import * as pw from "@playwright/test"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import http from "node:http";
const [, , OLD, NEW, port, kind = "chrome"] = process.argv, engine = { chrome: pw.chromium, firefox: pw.firefox, webkit: pw.webkit }[kind]; let dir = OLD;
const T = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const S = http.createServer((q, r) => { let f = path.join(dir, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if (f.endsWith("/")) f += "index.html";
  fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": T[path.extname(f)] || "application/octet-stream", "cache-control": "max-age=600" }); r.end(e ? "" : b); }); }).listen(+port, "127.0.0.1");
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "sc-ret-")), U = `http://127.0.0.1:${port}/`;
const open = async () => { const c = await engine.launchPersistentContext(prof, { ...(kind === "chrome" ? { channel: "chrome", args: ["--enable-unsafe-webgpu", "--use-angle=metal"] } : {}), viewport: { width: 1280, height: 800 } }); return [c, await c.newPage()]; };
const seen = [];
const look = async (p, name) => { const t = Date.now(); await p.goto(U); await p.waitForFunction(() => window.solidcraft?.request, null, { timeout: 90000 });
  seen.push(await p.evaluate(() => document.documentElement.outerHTML.match(/solidcraft-web-[0-9a-f]+/)?.[0]));
  console.log(name, seen.at(-1), "ready", Date.now() - t, "ms, service worker", await p.evaluate(() => !!navigator.serviceWorker.controller)); };
const id = d => fs.readFileSync(path.join(d, "index.html"), "utf8").match(/solidcraft-web-[0-9a-f]+/)[0]; console.log("old", id(OLD), "new", id(NEW));
let [c, p] = await open(); await look(p, "visit 1, old version up:"); await p.waitForTimeout(25000); await look(p, "visit 2, old version up:"); await p.waitForTimeout(3000); await c.close();
dir = NEW; [c, p] = await open(); await look(p, "visit 3, new version up:"); await p.waitForTimeout(30000);
console.log("after 30 s on that page:", await p.evaluate(() => document.documentElement.outerHTML.match(/solidcraft-web-[0-9a-f]+/)?.[0])); await look(p, "visit 4:"); await c.close(); S.close();
if (seen.at(-1) !== id(NEW) || seen.at(-2) !== id(NEW)) { console.log("NOT the new version"); process.exit(1); }
fs.rmSync(prof, { recursive: true, force: true }); process.exit(0);
