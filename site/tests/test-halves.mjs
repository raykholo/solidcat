// halves.js gives its lock back, whenever the download ends. The service worker waits for that lock before it keeps the program.
//   node --test site/tests/test-halves.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("../halves/halves.js", import.meta.url), "utf8");
const { holding } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

/** Locks that come when the test says so. */
function locks() {
  const asked = [];
  const request = (name, held) => new Promise((resolve, reject) => {
    asked.push({ name, come() { Promise.resolve().then(held).then(resolve, reject); return this.back; }, back: null });
    asked.at(-1).back = new Promise((done) => { asked.at(-1).done = done; });
  }).then(() => asked.find((one) => one.name === name).done("back"));
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { request } } });
  return asked;
}
const soon = () => new Promise((resolve) => setTimeout(resolve, 20, "held"));

test("the lock is held until the download has ended", async () => {
  const [asked, free] = [locks(), holding("fetching a")];
  const back = asked[0].come();
  assert.equal(await Promise.race([back, soon()]), "held");
  free();
  assert.equal(await Promise.race([back, soon()]), "back");
});

test("a lock that comes after the download has ended goes back at once", async () => {
  const [asked, free] = [locks(), holding("fetching b")];
  free();
  assert.equal(await Promise.race([asked[0].come(), soon()]), "back");
});

test("a browser without locks", () => {
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
  holding("fetching c")();
});
