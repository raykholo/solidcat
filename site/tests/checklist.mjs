// Every SolidCat feature announced in #solidcat-updates, checked on a built or live site.
// The deploy job waits for this step, and the live site is checked again after it deploys.
// When a new feature is announced, add its check here in the same change as the post.
//
//   node checklist.mjs <url> <evidence directory>
//   GPU=1 node checklist.mjs ...   uses the machine's Chrome and its graphics card
//
// Without GPU=1 the app runs on software WebGL, as the theme sessions in solidcat.mjs do. Software WebGPU
// stops drawing frames at random on the hosted runner (issue #15), and a stopped app never answers. The cat
// itself is drawn only with WebGPU, so the GPU=1 run before each deploy is the one that shows the coats.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openBowl } from './bowl.mjs';

const [url, directory] = process.argv.slice(2);
if (!url || !directory) throw new Error('usage: node checklist.mjs <url> <evidence directory>');
mkdirSync(directory, { recursive: true });
const shot = name => resolve(directory, `checklist-${name}.png`);

// The pointer behaviours (watch, walk over, crouch and pounce, stalk) are proven by the cat session in
// solidcat.mjs; this list covers what that session does not.
const COATS = ['default', 'tabby', 'calico', 'tuxedo', 'persian', 'scottish-fold']; // posts 6-8
const DROPPED_COATS = ['lion', 'tiger']; // posts 9-10, dropped since: they must stay gone
const CHONK = [0, 0.3, 1]; // posts 11-12

const SOFTWARE_ARGS = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'];
const REPLY_LIMIT = 60_000; // an app that has stopped drawing frames never answers

const results = [];
const check = (ok, what, note = '') => {
  results.push({ ok: !!ok, what, note });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${note ? ` : ${note}` : ''}`);
};

class Stalled extends Error {}

const gpu = process.env.GPU === '1';
const browser = await chromium.launch(gpu ? { channel: 'chrome', args: ['--enable-unsafe-webgpu'] } : { args: SOFTWARE_ARGS });
try {
  for (const scheme of ['light', 'dark']) { // post 5: the themes follow the system's light or dark setting
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: scheme, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    // The app turns the cat off, and says so in its log, when the host refuses what the cat's shader asks for.
    const refused = [];
    page.on('console', m => { if (/Couldn.t draw the view overlay/.test(m.text())) refused.push(m.text()); });
    await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
    let up = false;
    for (let i = 0; i < 180 && !up; i++) {
      up = await page.evaluate(() => !!window.solidcraft?.request).catch(() => false);
      if (!up) await page.waitForTimeout(1000);
    }
    check(up, `${scheme}: the app answers its control requests`);
    if (!up) { await context.close(); continue; }
    const call = async (method, params = {}) => {
      let timer;
      const reply = await Promise.race([
        page.evaluate(([m, p]) => window.solidcraft.request(m, p).then(r => ({ ok: r }), e => ({ error: String(e) })), [method, params]),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Stalled(`${method}: no answer in ${REPLY_LIMIT / 1000} s`)), REPLY_LIMIT);
        }),
      ]).finally(() => clearTimeout(timer));
      if (reply.error) throw new Error(`${method}: ${reply.error}`);
      return typeof reply.ok === 'string' ? (() => { try { return JSON.parse(reply.ok); } catch { return reply.ok; } })() : reply.ok;
    };
    const tryCall = (method, params) => call(method, params).catch(e => {
      if (e instanceof Stalled) throw e;
      return { error: String(e) };
    });
    await page.waitForTimeout(20_000);
    await call('ui.prefs', { show_donate_button: false, show_discord_button: false });
    const name = h => h.handle ?? h.name ?? h.id ?? '';
    await page.screenshot({ path: shot(`${scheme}-start`) });
    if (scheme === 'dark') {
      check(errors.length === 0, 'dark: the page loads without errors (the night theme is in checklist-dark-start.png)', errors.slice(0, 2).join(' | '));
      await context.close();
      continue;
    }
    check(errors.length === 0, 'light: the page loads without errors', errors.slice(0, 2).join(' | '));
    await openBowl(page, call);
    const handles = await call('ui.handles', {});
    const has = re => handles.some(h => re.test(name(h)));
    // Post 4: the cat food bowl (on the start page since 0.69), the Cat Tree navigator, and the Cat tab.
    check(has(/^row:Cat food bowl$/), 'the cat food bowl opens');
    check(has(/^cat_tree:/), 'the Cat Tree turns the view');
    check(['purrcy', 'pet', 'feed'].every(k => has(new RegExp(`^ribbon:cat:${k}$`))), 'the Cat tab has Purrcy, Pet, and Feed');
    // Purrcy's message: beside a cat that rests in the corner, else the normal toast (it has the close button).
    // The box once rode along on the walking cat.
    const helper = async () => (await call('ui.handles', { prefix: 'cat_helper:' })).map(h => [name(h), Math.round(h.x), Math.round(h.y)]);
    const spot = (list, handle) => list.find(h => h[0] === handle)?.slice(1).join();
    let greeting = [];
    for (let i = 0; i < 60 && !spot(greeting, 'cat_helper:not_now'); i++) { greeting = await helper(); await page.waitForTimeout(500); }
    await page.screenshot({ path: shot('hello') });
    if (!gpu) {
      // Software WebGL draws no cat, and a cat that is not drawn says nothing. The GPU=1 run checks the messages.
      check(greeting.length === 0, 'a cat that is not drawn says nothing (the messages are checked with GPU=1)');
    } else {
      check(!!spot(greeting, 'cat_helper:not_now'), 'Purrcy says hello on the first visit');
      for (let i = 0; i < 24; i++) { await page.mouse.move(500 - 6 * i, 820 + (i % 2) * 4); await page.waitForTimeout(250); }
      const places = [];
      for (let i = 0; i < 12; i++) { places.push(await helper()); await page.mouse.move(350 - 4 * i, 820 + (i % 2) * 4); await page.waitForTimeout(250); }
      await page.screenshot({ path: shot('walking-message') });
      const at = places.map(list => spot(list, 'cat_helper:not_now'));
      check(places.every(list => spot(list, 'cat_helper:close')), 'a walking cat speaks in the normal toast');
      check(at.every(Boolean) && new Set(at).size === 1, 'the message holds still while the cat walks');
      const [noX, noY] = places.at(-1).find(h => h[0] === 'cat_helper:not_now')?.slice(1) ?? [0, 0];
      await call('ui.click', { x: noX, y: noY });
      await page.waitForTimeout(1500);
      check(at.every(Boolean) && (await helper()).length === 0, 'Not now puts the message away');
    }
    for (const action of ['pet', 'feed']) {
      const target = handles.find(h => name(h) === `ribbon:cat:${action}`);
      if (!target) continue;
      await call('ui.click', { x: target.x, y: target.y });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: shot(`cat-${action}`) });
      check(errors.length === 0, `Cat tab: ${action} works without errors`);
    }
    // The yarn ball: out with the cat, under the pointer, and dragged. It once turned the cat off on the live site.
    const pick = async row => {
      for (const target of ['titlebar:solidcat', row]) {
        // Software graphics can take a few seconds to draw the open menu, so wait for the row.
        let at;
        for (let i = 0; i < 20 && !at; i++) {
          at = (await call('ui.handles', {})).find(h => name(h) === target);
          if (!at) await page.waitForTimeout(500);
        }
        if (!at) return false;
        await call('ui.click', { x: at.x, y: at.y });
        await page.waitForTimeout(800);
      }
      return true;
    };
    check(await pick('menu:solidcat:yarn'), 'the SolidCat menu has the yarn ball');
    await page.waitForTimeout(4000);
    for (let y = 620; y < 940; y += 12) await page.mouse.move(800, y);
    await page.mouse.down();
    await page.mouse.move(700, 700, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: shot('yarn') });
    check(refused.length === 0, 'the yarn ball does not turn the cat off', refused[0]);
    await pick('menu:solidcat:yarn');
    // Posts 13-14: History ends with the green-eyed cat head. It has no handle; its clip is evidence.
    const last = handles.filter(h => /^timeline:/.test(name(h))).sort((a, b) => a.x - b.x).at(-1);
    if (last) await page.screenshot({ path: shot('bookend'), clip: { x: last.x - 30, y: last.y - 30, width: 110, height: 60 } });
    check(!!last, 'History has its timeline (the bookend clip is checklist-bookend.png)');
    // Posts 6-12: coats and chonk.
    const prefs = await call('ui.prefs', {});
    check('cat_coat' in prefs, 'the coat preference exists');
    check('cat_chonk' in prefs, 'the chonk preference exists');
    for (const coat of COATS) {
      const set = await tryCall('ui.prefs', { cat_coat: coat });
      await page.waitForTimeout(5000);
      const got = (await call('ui.prefs', {})).cat_coat;
      await page.screenshot({ path: shot(`coat-${coat}`) });
      check(got === coat, `the ${coat} coat can be chosen`, set?.error ?? `got ${got}`);
    }
    for (const coat of DROPPED_COATS) {
      await tryCall('ui.prefs', { cat_coat: coat });
      await page.waitForTimeout(1000);
      const got = (await call('ui.prefs', {})).cat_coat;
      check(got !== coat, `the ${coat} coat stays gone`, `got ${got}`);
    }
    await tryCall('ui.prefs', { cat_coat: prefs.cat_coat ?? 'default' });
    for (const chonk of CHONK) {
      const set = await tryCall('ui.prefs', { cat_chonk: chonk });
      await page.waitForTimeout(5000);
      const got = (await call('ui.prefs', {})).cat_chonk;
      await page.screenshot({ path: shot(`chonk-${chonk}`) });
      check(typeof got === 'number' && Math.abs(got - chonk) < 1e-6, `chonk ${chonk}`, set?.error ?? `got ${got}`);
    }
    await tryCall('ui.prefs', { cat_chonk: prefs.cat_chonk ?? 0.3 });
    await tryCall('ui.prefs', { open: 'General' });
    await page.waitForTimeout(2000);
    const sliders = (await call('ui.handles', {})).filter(h => /^cat_chonk:slider$/.test(name(h)));
    await page.screenshot({ path: shot('prefs-general') });
    check(sliders.length === 1, 'Preferences General has one chonk slider', `${sliders.length} found`);
    check(refused.length === 0, 'the app never turned the cat off', refused[0]);
    await context.close();
  }
} catch (error) {
  check(false, 'the checklist ran to its end', String(error));
} finally {
  await browser.close();
}
writeFileSync(resolve(directory, 'checklist.json'), JSON.stringify(results, null, 1));
const failed = results.filter(r => !r.ok);
console.log(`${results.length - failed.length} of ${results.length} checks pass`);
if (failed.length) process.exit(1);
