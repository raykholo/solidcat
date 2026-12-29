// refused.mjs <cut site> <port> <chrome|firefox|webkit> <ms,ms,...>: visits whose browser refuses file storage after so many ms; which functions were missing
// Exit 1 if any was. A wait of -1 refuses nothing. WHOLE_OFF=1 gives Firefox the two halves.
import * as pw from "@playwright/test"; import fs from "node:fs"; import path from "node:path"; import http from "node:http";
const [, , dir, port, kind, waits] = process.argv;
const T = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
http.createServer((q, r) => { let f = path.join(dir, path.normalize(decodeURIComponent(q.url.split("?")[0]))); if (f.endsWith("/")) f += "index.html";
  const send = () => fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": T[path.extname(f)] || "application/octet-stream", "cache-control": "max-age=600" }); r.end(e ? "" : b); });
  /_rest\.wasm/.test(f) ? setTimeout(send, 5000) : send(); }).listen(+port, "127.0.0.1"); // the second half comes late, so nothing slips past
const b = await { chrome: pw.chromium, firefox: pw.firefox, webkit: pw.webkit }[kind].launch(kind === "chrome" ? { channel: "chrome", args: ["--enable-unsafe-webgpu", "--use-angle=metal"] } : {});
for (const wait of waits.split(",")) {
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(), seen = [];
  p.on("console", (m) => { if (m.text().startsWith("@missing")) seen.push(m.text().slice(9)); });
  if (process.env.WHOLE_OFF) await p.addInitScript(() => Object.defineProperty(window, "solidcatWhole", { get: () => false, set() {} }));
  await p.addInitScript((ms) => {
    if (ms >= 0) StorageManager.prototype.getDirectory = () => new Promise((_, no) => { const end = () => no(new DOMException("The operation failed for an unknown transient reason (e.g. out of memory).", "UnknownError")); ms ? setTimeout(end, ms) : end(); });
    let n = 0; const look = () => { const m = window.solidcatHalves?.missing || []; if (m.length > n) { n = m.length; console.log("@missing " + JSON.stringify(m)); } setTimeout(look, 5); }; look();
  }, +wait);
  await p.goto(`http://127.0.0.1:${port}/`); await p.waitForFunction(() => window.solidcatHalves?.missing?.length || window.solidcatHalves?.here, null, { timeout: 12000 }).catch(() => {});
  await p.waitForTimeout(300); console.log(kind, `refused after ${wait} ms:`, seen.join(" ") || "nothing missing"); if (seen.length) process.exitCode = 1; await c.close();
}
process.exit(process.exitCode || 0);
