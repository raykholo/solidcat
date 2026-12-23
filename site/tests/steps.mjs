// How long the page stands still for everyday steps, to compare two builds: extrude, fillet, cut, join, opening the bowl.
//   node steps.mjs <built site's folder> [repeats, default 5]
// Prints one JSON line of medians in milliseconds. A step's time is all of the page's tasks from the command to the
// second frame after its answer. CHROME=<path> uses another browser, ARGS adds arguments for it.
// CDP=<http address> takes a browser that is already running with remote debugging on, instead of starting one.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const [site, repeats = "5"] = process.argv.slice(2);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".css": "text/css" };
const server = http.createServer((request, response) => {
  const name = decodeURIComponent(request.url.split("?")[0]).slice(1) || "index.html", file = path.join(site, name);
  if (name.includes("..") || !fs.existsSync(file) || !fs.statSync(file).isFile()) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": TYPES[path.extname(name)] || "application/octet-stream", "Content-Length": fs.statSync(file).size });
  fs.createReadStream(file).pipe(response);
}).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "solidcat-steps-"));
const running = process.env.CDP && (await chromium.connectOverCDP(process.env.CDP));
const context = running ? running.contexts()[0] : await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME || undefined, viewport: { width: 1366, height: 768 }, args: (process.env.ARGS || "").split(" ").filter(Boolean),
});
const page = await context.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.solidcraft?.request && !document.getElementById("solidcraft_loading"), null, { timeout: 180000 }).catch(() => {});
await page.waitForTimeout(8000);
await page.evaluate(() => {
  const read = (reply) => { const value = typeof reply === "string" ? JSON.parse(reply) : reply; if (value?.error) throw new Error(JSON.stringify(value.error)); return value?.ok ?? value; };
  window.call = async (method, params = {}) => read(await window.solidcraft.request(method, params));
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  // Between two frames a free page gets a turn every few milliseconds; whatever is missing was a task.
  window.timed = async (work) => {
    let busy = 0, last = performance.now(), on = true;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => { const now = performance.now(); if (now - last > 8) busy += now - last; last = now; if (on) channel.port2.postMessage(0); };
    channel.port2.postMessage(0);
    await work(); await frame(); await frame();
    await new Promise((resolve) => setTimeout(resolve, 30));
    on = false;
    return busy;
  };
});
const holes = Array.from({ length: 12 }, (_, i) => [15 + (i % 6) * 18, 20 + Math.floor(i / 6) * 40]);
const run = (command, params = {}) => ["engine.execute", { command, params }];
const STEPS = [
  [null, [run("file.new", { name: "Steps" }), run("sketch.create", { plane: "XY" }), run("sketch.rectangle.two_point", { p0: [0, 0], p1: [120, 80] }), run("sketch.finish")]],
  ["extrude", [run("solid.extrude", { distance: 12, body_name: "Plate" })]],
  ["fillet", [run("solid.fillet", { edges: [[0, 0, 6], [120, 0, 6], [120, 80, 6], [0, 80, 6]], radius: 8 })]],
  [null, [run("sketch.create", { plane: "XY" }), ...holes.map((center) => run("sketch.circle.center", { center, diameter: 9 })), run("sketch.finish")]],
  ["cut", [run("solid.extrude", { distance: 12, operation: "cut" })]],
  [null, [run("sketch.create", { plane: "XY", offset: 12 }), run("sketch.circle.center", { center: [60, 40], diameter: 14 }), run("sketch.finish")]],
  ["join", [run("solid.extrude", { distance: 20, operation: "join" })]],
];
const times = {};
for (let round = 0; round <= Number(repeats); round++) {
  for (const [name, calls] of STEPS) {
    const ms = await page.evaluate((list) => window.timed(async () => { for (const [method, params] of list) await window.call(method, params); }), calls);
    if (name && round > 0) (times[name] ??= []).push(ms); // The first round warms up.
  }
}
for (let round = 0; round < 3; round++) {
  const at = async (pattern) => {
    const list = await page.evaluate(() => window.call("ui.handles", {})), found = list.find((h) => new RegExp(pattern).test(h.handle ?? h.name ?? h.id));
    if (!found) throw new Error(`no ${pattern} on the page`);
    return found;
  };
  const home = await at("^titlebar:home$");
  await page.mouse.click(home.x, home.y);
  await page.waitForTimeout(1500);
  const card = await at("^home:sample:0$");
  await page.mouse.move(card.x, card.y);
  await page.waitForTimeout(500);
  const measured = page.evaluate(() => window.timed(() => new Promise((resolve) => setTimeout(resolve, 6000))));
  await page.waitForTimeout(200);
  await page.mouse.click(card.x, card.y);
  (times.bowl ??= []).push(await measured);
}
const median = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log(JSON.stringify({ ms: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, Math.round(median(v))])), all: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, v.map(Math.round)])), load: os.loadavg()[0].toFixed(1) }));
await page.screenshot({ path: path.join(os.tmpdir(), "solidcat-steps.png") });
if (running) await page.close();
else await context.close();
server.close();
fs.rmSync(profile, { recursive: true, force: true });
process.exit(0);
