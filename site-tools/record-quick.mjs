// Which functions the start page calls: split.py puts exactly those into the first half.
//   node record.mjs <site whose program notes its calls (wasm-split --instrument --profile-export=solidcat_write_profile)> <recording>
// Several visitors: small and large windows, light, dark, other languages, a phone, and browsers without WebGPU, where
// the app draws with WebGL, browsers that refuse to keep files, or with something after the address's question mark. Firefox and Safari (WebKit) call a few functions of their own. Each looks around and opens nothing. SOFTWARE=1 is for a computer without a graphics card.
import { chromium, firefox, webkit } from "@playwright/test";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";

const [site, recording] = process.argv.slice(2);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json", ".css": "text/css" };
const server = http.createServer((ask, answer) => {
  let file = path.join(site, path.normalize(decodeURIComponent(new URL(ask.url, "http://x").pathname)));
  if (file.endsWith(path.sep)) file += "index.html";
  if (!fs.existsSync(file)) return answer.writeHead(404).end();
  answer.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Content-Length": fs.statSync(file).size });
  fs.createReadStream(file).pipe(answer);
}).listen(0, "127.0.0.1");
await new Promise((ready) => server.once("listening", ready));

const VISITORS = [
  { name: "Firefox", engine: "firefox", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light" },
  { name: "Firefox, fr, dark", engine: "firefox", viewport: { width: 1440, height: 900 }, locale: "fr-FR", colorScheme: "dark" },
  { name: "Safari", engine: "webkit", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light" },
  { name: "iPad", engine: "webkit", viewport: { width: 1024, height: 768 }, locale: "en-US", colorScheme: "dark", hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  { name: "iPhone", engine: "webkit", viewport: { width: 390, height: 844 }, locale: "en-US", colorScheme: "light", hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
  { name: "en, light", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", all: true },
  { name: "from a link", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", query: "?utm_source=a%20link&ref=b" },
  { name: "Firefox, from a link", engine: "firefox", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", query: "?utm_source=a%20link" },
  { name: "de, dark", viewport: { width: 1600, height: 1000 }, locale: "de-DE", colorScheme: "dark" },
  { name: "ja", viewport: { width: 1280, height: 720 }, locale: "ja-JP", colorScheme: "light" },
  { name: "ar", viewport: { width: 1280, height: 720 }, locale: "ar", colorScheme: "light" },
  { name: "zh", viewport: { width: 1280, height: 720 }, locale: "zh-CN", colorScheme: "dark" },
  { name: "phone", viewport: { width: 390, height: 844 }, locale: "en-US", colorScheme: "light", hasTouch: true, isMobile: true, deviceScaleFactor: 3 },
  { name: "tablet", viewport: { width: 1024, height: 768 }, locale: "fr-FR", colorScheme: "light", hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  { name: "en, WebGL", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", all: true, webgl: true },
  { name: "ko, WebGL, dark", viewport: { width: 1440, height: 900 }, locale: "ko-KR", colorScheme: "dark", webgl: true },
  { name: "phone, WebGL", viewport: { width: 390, height: 844 }, locale: "es-ES", colorScheme: "light", hasTouch: true, isMobile: true, deviceScaleFactor: 3, webgl: true },
  // Browsers that refuse to keep anything, as Safari does with files in a private window. The app says so soon or late.
  { name: "no files", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", refuses: ["files"] },
  { name: "no files, late, WebGL", viewport: { width: 390, height: 844 }, locale: "en-US", colorScheme: "dark", refuses: ["files"], late: 4000, webgl: true },
  { name: "Safari, keeps nothing", engine: "webkit", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", refuses: ["files", "databases", "copies", "asking"], late: 300 },
  { name: "Firefox, keeps nothing", engine: "firefox", viewport: { width: 1280, height: 800 }, locale: "en-US", colorScheme: "light", refuses: ["files", "databases", "copies", "asking"] },
];
if (process.env.ONLY) VISITORS.splice(0, VISITORS.length, ...VISITORS.filter((v) => new RegExp(process.env.ONLY).test(v.name)));
const browsers = { firefox, webkit }, open = {};
open.chrome = await chromium.launch({ channel: "chrome", args: process.env.SOFTWARE ? ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--enable-unsafe-webgpu"] });
let merged = null;
for (const { name, all, webgl, engine = "chrome", query = "", refuses = [], late = 0, ...options } of VISITORS) {
  open[engine] ||= await browsers[engine].launch();
  const context = await open[engine].newContext({ ...options, serviceWorkers: "block" }), page = await context.newPage(), { width, height } = options.viewport;
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 200)));
  const said = [];
  page.on("console", (line) => said.push(`${line.type()}: ${line.text().slice(0, 200)}`));
  await page.addInitScript((none) => {
    if (none && navigator.gpu) Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true });
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) { const made = real.call(this, kind, ...more); if (made && this.id === "solidcraft_canvas") window.__drawn = kind; return made; };
  }, !!webgl || engine !== "chrome");
  // A visitor with a graphics card gets WebGPU, and one whose browser draws it in software gets WebGL. The build
  // machine has only software: there the page is told of a card. Chrome on Linux also loses the device of a canvas it
  // shows with WebGPU drawn in software, so the app gets a texture of the canvas's size, and nothing is drawn into it: a picture takes
  // software so long that the next visitors would wait minutes for this one's.
  if (process.env.SOFTWARE && engine === "chrome" && !webgl) await page.addInitScript(() => {
    const says = (of, values) => { for (const [name, value] of Object.entries(values)) if (name in of) Object.defineProperty(of, name, { get: () => value, configurable: true }); };
    says(GPUAdapterInfo.prototype, { vendor: "nvidia", architecture: "lovelace", device: "", description: "", isFallbackAdapter: false });
    says(GPUAdapter.prototype, { isFallbackAdapter: false });
    const shown = GPUCanvasContext.prototype, canvases = new WeakMap();
    shown.configure = function (wanted) { canvases.set(this, { wanted }); };
    shown.unconfigure = function () { canvases.delete(this); };
    shown.getConfiguration = function () { return canvases.get(this)?.wanted ?? null; };
    shown.getCurrentTexture = function () {
      const at = canvases.get(this), width = Math.max(this.canvas.width, 1), height = Math.max(this.canvas.height, 1);
      if (at.texture?.width !== width || at.texture?.height !== height) {
        const { device, format, usage = GPUTextureUsage.RENDER_ATTACHMENT, viewFormats = [] } = at.wanted;
        at.texture = device.createTexture({ size: [width, height], format, usage, viewFormats });
      }
      return at.texture;
    };
    GPUQueue.prototype.submit = () => {};
    const ask = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = function (wanted) { return ask.call(this, wanted).then((device) => { device.lost.then((lost) => { window.__lost = lost.message || lost.reason; }); return device; }); };
  });
  await page.addInitScript(([kinds, ms]) => {
    const no = () => new Promise((_, reject) => setTimeout(() => reject(new DOMException("The operation failed for an unknown transient reason (e.g. out of memory).", "UnknownError")), ms));
    if (kinds.includes("files") && globalThis.StorageManager) StorageManager.prototype.getDirectory = no;
    if (kinds.includes("asking") && globalThis.StorageManager) StorageManager.prototype.persist = StorageManager.prototype.estimate = no;
    if (kinds.includes("copies") && globalThis.CacheStorage) CacheStorage.prototype.open = CacheStorage.prototype.match = no;
    if (kinds.includes("databases")) IDBFactory.prototype.open = () => { throw new DOMException("The operation is insecure.", "SecurityError"); };
  }, [refuses, late]);
  await page.addInitScript(() => addEventListener("TrunkApplicationStarted", (e) => { window.__wasm = e.detail.wasm; }));
  const began = Date.now();
  await page.goto(`http://127.0.0.1:${server.address().port}/${query}`);
  await page.waitForFunction(() => window.solidcraft?.request && window.__wasm && !document.getElementById("solidcraft_loading"), null, { timeout: 420000 }).catch(async (error) => {
    const here = await page.evaluate(() => ({ drawn: window.__drawn, wasm: !!window.__wasm, app: !!window.solidcraft, webgl2: !!document.createElement("canvas").getContext("webgl2"), text: document.body.innerText.slice(0, 300) })).catch(String);
    console.log(`${name}: the app did not start`, JSON.stringify(here), errors.join(" | "), said.slice(-12).join(" | "));
    throw error;
  });
  console.log(`${name}: started after ${Math.round((Date.now() - began) / 1000)} s`);
  await page.waitForTimeout(3000);
  // The pointer passes over everything, and rests long enough for the hints to show.
  for (let y = 15; y < height; y += all ? 24 : 60) for (let x = 15; x < width; x += all ? 60 : 160) await page.mouse.move(x, y);
  for (let y = 60; y < height; y += all ? 75 : 170) for (let x = 40; x < width; x += all ? 160 : 330) { await page.mouse.move(x, y); await page.waitForTimeout(all ? 900 : 700); }
  await page.mouse.move(width / 2, height / 2);
  if (!(engine === "webkit" && options.isMobile)) for (const by of [500, -500]) { await page.mouse.wheel(0, by); await page.waitForTimeout(500); }
  // Resized, turned dark, turned light, left for another tab, and come back to.
  for (const [w, h] of [[height, width], [900, 600], [width, height]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); }
  for (const colorScheme of ["dark", "light"]) { await page.emulateMedia({ colorScheme }); await page.waitForTimeout(800); }
  const other = await context.newPage();
  await other.waitForTimeout(1500);
  await other.close();
  await page.bringToFront();
  await page.evaluate(() => { for (const type of ["blur", "focus", "online", "offline", "online", "pagehide", "pageshow", "visibilitychange"]) (type === "visibilitychange" ? document : window).dispatchEvent(new Event(type)); });
  await page.waitForTimeout(all ? 20000 : 4000);
  const drawn = await page.evaluate(() => window.__drawn);
  if (drawn !== (webgl || engine !== "chrome" ? "webgl2" : "webgpu")) errors.push(`drawn with ${drawn}`);
  const lost = await page.evaluate(() => window.__lost);
  if (lost) errors.push(`the graphics device was lost: ${lost}`);
  const text = await page.evaluate(() => {
    const wasm = window.__wasm, need = wasm.solidcat_write_profile(0, 0), at = (wasm.memory.grow(Math.ceil(need / 65536) + 1) * 65536) >>> 0;
    wasm.solidcat_write_profile(at, need);
    const bytes = new Uint8Array(wasm.memory.buffer, at, need);
    let out = "";
    for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(out);
  });
  // 8 bytes that name the program, then for each function when it was first called, or 0.
  const now = Buffer.from(text, "base64");
  for (let i = 8; i < now.length; i += 4) if (now.readUInt32LE(i)) now.writeUInt32LE(1, i); // the time says nothing here
  const before = merged ? count(merged) : 0;
  if (!merged) merged = now;
  else {
    if (!merged.subarray(0, 8).equals(now.subarray(0, 8)) || merged.length !== now.length) throw new Error("recordings of two programs");
    for (let i = 8; i < now.length; i += 4) if (now.readUInt32LE(i) && !merged.readUInt32LE(i)) now.copy(merged, i, i, i + 4);
  }
  console.log(`${name}: ${count(now)} functions, ${count(merged) - before} of them new; ${drawn}${errors.length ? "; ERRORS " + errors.join(" | ") : ""}`);
  if (errors.length) process.exitCode = 1;
  await context.close();
}
function count(profile) { let n = 0; for (let i = 8; i < profile.length; i += 4) if (profile.readUInt32LE(i)) n++; return n; }
for (const browser of Object.values(open)) await browser.close();
server.close();
fs.writeFileSync(recording, zlib.gzipSync(merged, { level: 9 }).toString("base64") + "\n");
console.log(`${recording}: ${count(merged)} of ${(merged.length - 8) / 4} functions, ${fs.statSync(recording).size} bytes`);
