// The chonk slider in Preferences > General: drag it from thin to max chonk and back, and record a GIF of the
// slider and the cat preview beside it. An app build without the slider is skipped, not failed.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { WEBGPU_ARGS } from './solidcat-scenes.mjs';

const [url = 'http://127.0.0.1:8765/', directory = 'slider-evidence'] = process.argv.slice(2);
mkdirSync(directory, { recursive: true });
const frames = resolve(directory, 'solidcat-chonk-slider-frames');
mkdirSync(frames, { recursive: true });

const encode = args => new Promise((done, reject) => {
  const child = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
  let error = '';
  const timer = setTimeout(() => { error += 'killed after 3 minutes'; child.kill('SIGKILL'); }, 180_000);
  child.stderr.on('data', chunk => { error += chunk; });
  child.on('close', code => { clearTimeout(timer); code === 0 ? done() : reject(new Error(`ffmpeg (${code}): ${error}`)); });
});
const limit = (promise, seconds, what) => Promise.race([promise, new Promise((_, reject) =>
  setTimeout(() => reject(new Error(`${what} did not finish in ${seconds} s`)), seconds * 1000).unref())]);

const browser = await chromium.launch({ args: WEBGPU_ARGS });
const watchdog = setTimeout(() => { console.error('slider check did not finish in 15 minutes'); process.exit(1); }, 15 * 60_000);
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: 'en-US' });
  const page = await context.newPage();
  const call = async (method, params = {}) => {
    const reply = await limit(page.evaluate(([m, p]) => window.solidcraft.request(m, p).then(r => ({ ok: r }), e => ({ error: String(e) })), [method, params]), 120, method);
    assert(!reply.error, `${method}: ${reply.error}`);
    return typeof reply.ok === 'string' ? (() => { try { return JSON.parse(reply.ok); } catch { return reply.ok; } })() : reply.ok;
  };
  await page.goto(url);
  await page.waitForFunction(() => typeof window.solidcraft?.request === 'function', null, { timeout: 180_000 });
  // The app answers once its first frame is drawn; close the start page so Preferences opens over the design.
  await page.waitForFunction(async () => {
    try { await window.solidcraft.request('ui.home', { open: false }); return true; } catch { return false; }
  }, null, { polling: 500, timeout: 180_000 });
  await call('ui.prefs', { show_donate_button: false, show_discord_button: false });
  if (!('cat_chonk' in (await call('ui.prefs', {})))) {
    console.log('chonk slider: skipped, this app build has no cat_chonk preference');
    process.exit(0);
  }
  await call('ui.prefs', { open: 'General' });
  // The cat settings sit low on the General page: wait for the slider's handle, scrolling down if needed.
  // ui.handles also lists widgets laid out below the visible part of the page, so keep scrolling until the
  // handle is on screen; flip the scroll direction if a scroll moves it the wrong way.
  let at = null;
  let delta = -120;
  for (let i = 0; i < 60; i++) {
    const handles = await call('ui.handles', { prefix: 'cat_chonk' });
    const slider = handles.find(h => (h.name ?? h.handle) === 'cat_chonk:slider');
    if (slider && slider.y > 80 && slider.y < 820) { at = { x: slider.x, y: slider.y }; break; }
    if (slider && at && (slider.y > 820 ? slider.y >= at.y : slider.y <= at.y)) delta = -delta;
    if (slider) at = { x: slider.x, y: slider.y, offscreen: true };
    await call('ui.scroll', { x: 800, y: 450, delta: slider && slider.y < 80 ? -delta : delta });
    await page.waitForTimeout(250);
  }
  if (at?.offscreen) throw new Error(`the chonk slider stayed off screen at ${JSON.stringify(at)}`);
  if (!at) {
    console.log('chonk slider: skipped, this app build has no chonk slider in Preferences > General');
    process.exit(0);
  }
  console.log(`chonk slider at ${JSON.stringify(at)}`);
  const chonk = async () => (await call('ui.prefs', {})).cat_chonk;
  const drag = async x => {
    // hold: the press needs a frame of its own before the pointer moves, or egui sees no drag start.
    await call('ui.drag', { x0: at.x, y0: at.y, x1: x, y1: at.y, steps: 8, hold: 3 });
    await page.waitForTimeout(400);
  };
  // Pressing the rail sets the value under the pointer: find the rail's width from one short drag.
  await drag(at.x);
  const middle = await chonk();
  await drag(at.x + 30);
  const width = 30 / Math.max(1e-3, (await chonk()) - middle);
  console.log(`chonk slider: middle ${middle.toFixed(3)}, rail about ${Math.round(width)} pt`);
  const xFor = value => at.x + (value - middle) * width;
  await page.screenshot({ path: resolve(directory, 'solidcat-chonk-slider-start.png') });
  await drag(at.x - 2000);
  // If dragging does not move it, step it with the keyboard instead (the slider steps by 0.05): click it for
  // focus, then arrow keys. Either way the GIF shows the slider going from thin to max chonk.
  let keyboard = false;
  if (await chonk() !== 0) {
    console.log(`chonk slider: dragging left it at ${await chonk()}; stepping it with the arrow keys`);
    keyboard = true;
    await call('ui.click', { x: at.x, y: at.y });
    await page.waitForTimeout(300);
    for (let i = 0; i < 25 && (await chonk()) > 0; i++) { await call('ui.key', { key: 'ArrowLeft' }); await page.waitForTimeout(120); }
  }
  assert.equal(await chonk(), 0, `${keyboard ? 'with the arrow keys' : 'dragged fully left'}, the slider gives thin (0)`);
  let count = 0;
  const shot = async () => { await page.screenshot({ path: resolve(frames, `${String(count++).padStart(5, '0')}.png`), timeout: 90_000 }); };
  const values = [];
  const goTo = async target => {
    if (!keyboard) return drag(target === 1 ? at.x + 2000 : xFor(target));
    for (let i = 0; i < 25; i++) {
      const now = await chonk();
      if (Math.abs(now - target) < 0.025) break;
      await call('ui.key', { key: now < target ? 'ArrowRight' : 'ArrowLeft' });
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(300);
  };
  for (const target of [...Array(21).keys()].map(i => i / 20).concat([0.9, 0.75, 0.6, 0.45, 0.3])) {
    await goTo(target);
    values.push(await chonk());
    await shot();
    if (target === 0 || target === 1 || target === 0.3) { await shot(); await shot(); }
  }
  assert.equal(values[20], 1, 'dragged fully right, the slider gives max chonk (1)');
  for (let i = 1; i <= 20; i++) assert(values[i] >= values[i - 1], `chonk rises while dragging right: ${values.join(', ')}`);
  console.log(`chonk slider: values ${values.map(v => v.toFixed(2)).join(' ')}`);
  const gif = resolve(directory, 'solidcat-chonk-slider.gif');
  await encode(['-framerate', '4', '-i', resolve(frames, '%05d.png'), '-filter_complex',
    '[0:v]scale=960:-2,split[a][b];[a]palettegen[p];[b][p]paletteuse', '-loop', '0', gif]);
  writeFileSync(resolve(directory, 'solidcat-chonk-slider.json'), JSON.stringify({ at, middle, width, keyboard, values, frames: count }, null, 2));
  console.log(`chonk slider: ${count} frames, ${gif}`);
} finally {
  clearTimeout(watchdog);
  await browser.close();
}
process.exit(0);
