// The way a visitor gets the app: the cat is there at once. The app comes packed with Brotli and only once, and a
// second visit downloads nothing. A missing or broken packed file doesn't keep anyone out.
//   node loading.mjs <built site's folder> [folder for pictures]
// The app is one file, or cut in two (halves/halves.js): then the start page waits for the first half only, and the second
// half comes packed too, and only once. Chromium never asks for the whole program that a cut site has for Firefox.
// It serves the folder itself: that way it counts the downloads, and can damage one. CHROME=<path> uses another browser.
// BROWSER=firefox checks Firefox, which gets a cut site's program whole, and its halves only when the whole can't be had.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium, firefox } from "@playwright/test";
import { answers } from "./answers.mjs";

const [site, shots] = process.argv.slice(2);
const inFirefox = process.env.BROWSER === "firefox";
if (process.env.BROWSER && !inFirefox && process.env.BROWSER !== "chromium") throw new Error("BROWSER is chromium or firefox");
const bg = fs.readdirSync(site).find((name) => name.endsWith("_bg.wasm")), rest = fs.readdirSync(site).find((name) => name.endsWith("_rest.wasm"));
// What this browser waits for before the start page, all it downloads, and what it takes when the packed files can't be had.
const app = rest && inFirefox ? bg.replace("_bg.", "_whole.") : bg, packed = fs.statSync(path.join(site, `${app}.br`)).size;
const plainly = rest ? [bg, rest] : [bg], parts = rest && inFirefox ? [app] : plainly;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
// Bytes a second: slow enough to see the numbers. A first half is small, so it gets ten seconds.
const RATE = 25e6, rateOf = (name) => (rest && name === `${bg}.br` ? packed / 10 : RATE);
let asked = [], damage = null;
const server = http.createServer(async (request, response) => {
  const name = decodeURIComponent(request.url.split("?")[0]).slice(1) || "index.html", file = path.join(site, name);
  asked.push(name);
  if (!file.startsWith(path.resolve(site)) && !file.startsWith(site)) return response.writeHead(403).end();
  const isPacked = name.endsWith(".br");
  if (!fs.existsSync(file) || !fs.statSync(file).isFile() || (isPacked && damage === "missing")) return response.writeHead(404).end();
  const size = fs.statSync(file).size;
  // The host takes a moment to answer; what the page says in that time counts too.
  if (isPacked) await new Promise((resolve) => setTimeout(resolve, 600));
  response.writeHead(200, { "Content-Type": TYPES[path.extname(name)] || "application/octet-stream", "Content-Length": size, "Cache-Control": "max-age=1" });
  const started = Date.now(), rate = rateOf(name);
  let sent = 0;
  for await (const part of fs.createReadStream(file, { highWaterMark: Math.min(1 << 18, Math.ceil(rate / 10)) })) {
    if (isPacked && damage === "broken" && sent > size / 3) part.fill(0xff);
    if (response.destroyed) return;
    if (!response.write(part)) await new Promise((resolve) => { const go = () => { response.off("drain", go).off("close", go); resolve(); }; response.on("drain", go).on("close", go); });
    sent += part.length;
    const early = (isPacked ? sent / rate : 0) * 1000 - (Date.now() - started);
    if (early > 0) await new Promise((resolve) => setTimeout(resolve, early));
  }
  response.end();
}).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const address = `http://127.0.0.1:${server.address().port}/`;
// A normal profile on disk, as a visitor has: a private window can't store a file over 256 MiB.
const profiles = [];
async function fresh() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "solidcat-loading-"));
  profiles.push(profile);
  const viewport = { width: 1366, height: 768 };
  const context = inFirefox ? await firefox.launchPersistentContext(profile, { viewport }) : await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME || undefined, viewport,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  return context.newPage();
}
let bad = 0;
const expect = (what, good, seen) => { console.log(`${good ? "ok  " : "FAIL"} ${what}${good ? "" : `: ${JSON.stringify(seen)}`}`); if (!good) bad++; };
const times = (name) => asked.filter((one) => one === name).length;
const each = (good, names = parts) => names.every((name) => good(times(`${name}.br`), times(name)));
// Files of the program that aren't for this browser.
const others = () => asked.some((name) => /_(bg|rest|whole)\.wasm(\.br)?$/.test(name) && !parts.includes(name.replace(/\.br$/, "")));

/** Open (or reload) the page and follow its loading screen until it goes away or says that it failed. */
async function visit(page, picture) {
  asked = [];
  const from = Date.now(), seen = { cat: null, texts: [], shown: null, failed: null };
  const opened = page.goto(address, { waitUntil: "commit" });
  while (Date.now() - from < 180000) {
    const now = await page.evaluate(() => {
      const screen = document.getElementById("solidcraft_loading");
      return {
        cat: (document.getElementById("solidcat_nap")?.getBoundingClientRect().width || 0) > 50,
        text: document.getElementById("solidcraft_progress_text")?.textContent,
        title: screen?.querySelector("h1")?.textContent,
        gone: Boolean(document.getElementById("solidcraft_canvas")) && (!screen || screen.classList.contains("done")),
      };
    }).catch(() => null);
    if (now?.cat) seen.cat ??= Date.now() - from;
    if (now?.text && seen.texts.at(-1) !== now.text) seen.texts.push(now.text);
    if (picture && shots && Number(/^Loading (\d+) of /.exec(now?.text || "")?.[1]) >= (packed / 1e6) * 0.3) { await page.screenshot({ path: path.join(shots, picture) }); picture = null; }
    if (now?.title && /didn't wake up/.test(now.title)) { seen.failed = now.text; break; }
    if (now?.gone) { seen.shown = Date.now() - from; break; }
    await page.waitForTimeout(50);
  }
  await opened.catch(() => {});
  return seen;
}
const kept = (page) => page.evaluate(async () => {
  for (let i = 0; i < 120; i++) {
    const worker = await navigator.serviceWorker.getRegistration();
    if (worker?.active?.state === "activated" && !worker.installing) return true;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
});

if (shots) fs.mkdirSync(shots, { recursive: true });
let page = await fresh(), seen = await visit(page, "loading.png");
expect("first visit: the cat is there within 3 s", seen.cat !== null && seen.cat < 3000, seen);
expect("first visit: the numbers are the packed size", seen.texts.some((text) => text.endsWith(` of ${Math.round(packed / 1e6)} MB`)), seen);
const counted = seen.texts.map((text) => Number(/^Loading (\d+) of /.exec(text)?.[1] ?? NaN)), numbers = counted.filter((n) => !Number.isNaN(n));
expect("first visit: the numbers count up to the end", numbers.length > 5 && numbers.at(-1) > (packed / 1e6) * 0.9 && !seen.texts.slice(1, -2).includes("Loading\u2026"), seen.texts);
expect("first visit: no other size is shown", seen.texts.every((text) => !/ of \d+ MB$/.test(text) || text.endsWith(` of ${Math.round(packed / 1e6)} MB`)), seen);
expect("first visit: the app starts", seen.shown !== null, seen);
expect("first visit: the whole app answers", await answers(page), asked);
if (rest && inFirefox) expect("first visit: Firefox runs the program whole", await page.evaluate(() => window.solidcatWhole === true).catch(() => false), asked);
else if (rest) {
  // It would start anew, and mark that in the tab, had the start page called something of the second half (record.mjs).
  const early = await page.evaluate(() => ({ missing: window.solidcatHalves?.missing, anew: sessionStorage.getItem("solidcat-whole-start") })).catch(String);
  expect("first visit: the first half has all that the start page calls", early.missing?.length === 0 && early.anew === null, early);
}
const keeps = await kept(page);
// Playwright's Firefox may not let the worker store a file this large, which says nothing about a visitor's.
if (!keeps && inFirefox) console.log("::warning::Firefox's service worker didn't keep the app, so its second visit may download it again");
else expect("first visit: the service worker keeps the app", keeps);
expect("first visit: one packed download, no plain one", (keeps || !inFirefox ? each((br, plain) => br === 1 && plain === 0) : each((br) => br >= 1)) && !others(), asked);
seen = await visit(page);
expect("second visit: the app starts", seen.shown !== null && (await answers(page)), seen);
if (keeps || !inFirefox) expect("second visit: nothing of the app is downloaded", each((br, plain) => br === 0 && plain === 0) && !others() && times("unpack.js") <= 1, asked);
await page.context().close();

damage = "missing";
page = await fresh();
seen = await visit(page);
expect("no packed file: the plain one starts the app", seen.shown !== null && (await answers(page)) && each((br, plain) => plain >= 1, plainly), { seen, asked });
await page.context().close();

damage = "broken";
page = await fresh();
seen = await visit(page);
expect("a broken packed file: the page says it failed", seen.failed !== null, seen);
seen = await visit(page);
expect("a broken packed file: a reload takes the plain one and starts", seen.shown !== null && (await answers(page)) && each((br, plain) => plain >= 1, plainly), { seen, asked });
await page.context().close();
server.close();
for (const profile of profiles) fs.rmSync(profile, { recursive: true, force: true });
if (bad) { console.log(`::error::${bad} of the loading checks failed`); process.exitCode = 1; }
