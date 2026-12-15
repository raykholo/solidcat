// App screenshots only: no shader harness and no injected simulation state.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

export const WEBGPU_ARGS = [
  '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU',
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
  '--use-webgpu-adapter=swiftshader',
];
const media = resolve(dirname(fileURLToPath(import.meta.url)), '../../media');
async function encode(args) {
  await new Promise((done, reject) => {
    // stdin closed: ffmpeg must never wait on it. A stuck encode is killed after 3 minutes and named.
    const child = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', ...args],
      { stdio: ['ignore', 'ignore', 'pipe'] });
    let error = '';
    const timer = setTimeout(() => { error += 'killed after 3 minutes'; child.kill('SIGKILL'); }, 180_000);
    child.stderr.on('data', chunk => { error += chunk; });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => { clearTimeout(timer); code === 0 ? done() : reject(new Error(`ffmpeg (${code}): ${error}`)); });
  });
}

export async function appScenes({ page, call, directory, catLines, url, frameState = null }) {
  const evidence = {
    flags: WEBGPU_ARGS, fps: 12, scenes: [],
    // rnd(6) selects pounce OR walk-over independently of pointer distance.
    // No public seed/state override exists. Filenames describe requested scenes,
    // not a claim that the random behavior occurred: review the paired GIFs.
    limitation: 'Pointer reactions are random, not forced. The 90 s idle window may contain no rare stalk. Visual review required.',
    timing: 'pointer-cat.wgsl: quiet >1 s, watch >1.2 s, pounce 1.98 s; play only before visit 14 s; sit 6–10 s; stalk random <0.1 before visit 30 s; walk 42 pt/s at default size (art/GAIT.md).',
  };
  // Coat scenes need an app branch with coat preferences; on an older branch they are skipped, not failed,
  // and skipped before their reload: on the software adapter each reload costs, and frames stopped after five.
  const hasCoats = 'cat_coat' in (await call('ui.prefs', {}));
  try {
    for (const [name, seconds, distance] of [
      ['coat-default', 12, 'coat'], ['coat-tabby', 12, 'coat'],
      ['coat-tuxedo', 12, 'coat'], ['coat-calico', 12, 'coat'],
      ['pounce', 14, 230], ['walk-over', 20, 650], ['stalk-hunt', 90, null], ['roam', 48, 'path'], ['nudge', 150, 'nudge'],
    ]) {
      const lineStart = catLines.length;
      if (distance === 'coat' && !hasCoats) {
        console.log(`${name}: skipped, this app build has no cat_coat preference`);
        continue;
      }
      console.log(`scene ${name}: start`);
      // A new app instance resets the visit; do not click the cat or alter its shader.
      // Leave the page entirely first, so the old instance's WebGPU device is released before the new one starts.
      await page.goto('about:blank');
      if (url) await page.goto(url); else await page.goBack();
      console.log(`scene ${name}: reloaded`);
      await page.waitForFunction(() => typeof window.solidcraft?.request === 'function');
      // A fresh instance opens on the start page, where ui.inspect has no viewport: close it, then read
      // the viewport from the same inspect that saw it.
      const seen = await page.waitForFunction(async () => {
        try {
          await window.solidcraft.request('ui.home', { open: false }).catch(() => null);
          const value = await window.solidcraft.request('ui.inspect', {});
          const state = typeof value === 'string' ? JSON.parse(value) : value;
          return Array.isArray(state.viewport) && state.viewport.length === 4 ? state.viewport : false;
        } catch { return false; }
      }, null, { polling: 250, timeout: 60000 });
      const viewport = await seen.jsonValue();
      console.log(`scene ${name}: viewport ${JSON.stringify(viewport)}`);
      assert(Array.isArray(viewport) && viewport.length === 4, 'ui.inspect viewport [x,y,w,h]');
      const [x, y, width, height] = viewport;
      // Full-width bottom strip retains entry, approach, and hunt with margin.
      const clipHeight = Math.min(height, width * 320 / 800);
      // Roaming and the save nudge are judged over the whole view.
      const roam = distance === 'path';
      const nudge = distance === 'nudge';
      const coat = distance === 'coat' ? name.slice('coat-'.length) : null;
      const wholeView = roam || nudge || coat !== null;
      const clip = wholeView ? { x, y, width, height } : { x, y: y + height - clipHeight, width, height: clipHeight };
      // The roam scene's scripted tour: bottom left, bottom right, up the right side, under the ribbon, across, and down the left.
      const tour = [[0.15, 0.92], [0.85, 0.92], [0.85, 0.5], [0.7, 0.08], [0.3, 0.08], [0.15, 0.5]]
        .map(([fx, fy]) => ({ x: Math.round(x + fx * width), y: Math.round(y + fy * height) }));
      // A still pointer near the entry gives coats time to walk over and settle.
      // Walking and sitting remain natural behaviors; review the captured GIF.
      const pointer = (nudge || coat !== null) ? { x: x + 5, y: y + height - 5 } : roam ? tour[0] : distance === null ? { x: x + width / 2, y: y + 20 }
        : { x: x + Math.min(distance, width - 100), y: y + height - 63 };
      // Page screenshots omit the OS cursor: show a small marker at the real pointer.
      const point = async ({ x, y }) => {
        await page.mouse.move(x, y, { steps: 8 });
        await call('ui.move', { x, y });
        await page.evaluate(({ x, y }) => {
          let marker = document.getElementById('scene-pointer');
          if (!marker) {
            marker = document.createElement('div');
            marker.id = 'scene-pointer';
            document.body.append(marker);
          }
          marker.style.cssText = `position:fixed;left:${x - 3}px;top:${y - 3}px;width:6px;height:6px;border:1px solid white;border-radius:50%;background:black;pointer-events:none;z-index:2147483647`;
        }, { x, y });
      };
      if (frameState) console.log(`scene ${name}: frames before the pointer: ${await frameState()}`);
      await point(pointer);
      console.log(`scene ${name}: pointer placed`);
      if (frameState) console.log(`scene ${name}: frames after the pointer: ${await frameState()}`);
      let previousPrefs;
      if (coat !== null) {
        previousPrefs = await call('ui.prefs', {});
      }
      try {
        if (coat !== null) {
          await call('ui.prefs', { cat_coat: coat });
          const prefs = await call('ui.prefs', {});
          assert.equal(prefs.cat_coat, coat, `${name}: coat preference must round-trip`);
        }
        if (nudge) {
          previousPrefs = await call('ui.prefs', {});
          await call('ui.prefs', { cat_save_nudge: true, cat_save_nudge_minutes: 1 });
          await call('engine.execute', { command: 'solid.sphere', params: {
            body_name: 'Save nudge proof', radius: 10, center: [0, 0, 10],
          } });
          // The cat's greeting card (Pet, Feed, Not now) holds the corner until answered, and the save nudge
          // waits behind it (on a real GPU it stayed open for the whole 200 s try). Answer it as a user would.
          for (let i = 0; i < 20; i++) {
            const card = await call('ui.handles', { prefix: 'cat_helper' });
            const notNow = card.find(h => (h.handle ?? h.name ?? h.id) === 'cat_helper:not_now');
            if (notNow) {
              await call('ui.click', { x: notNow.x, y: notNow.y });
              console.log(`scene ${name}: answered the greeting card with Not now`);
              break;
            }
            await page.waitForTimeout(500);
          }
        }
        const stops = [];
        const frames = resolve(directory, `solidcat-app-${name}-frames`);
        mkdirSync(frames, { recursive: true });
        const start = Date.now();
        let count = 0;
        // Wall-clock window stays bounded even when software WebGPU captures are slow.
        while (Date.now() - start < seconds * 1000) {
          // The tour moves to its next stop every 8 s.
          const stop = roam ? Math.min(tour.length - 1, Math.floor((Date.now() - start) / 8000)) : 0;
          if (roam && stops.length <= stop) {
            stops.push({ at: Date.now() - start, pointer: tour[stop] });
            await point(tour[stop]);
          }
          await page.screenshot({ path: resolve(frames, `${String(count).padStart(5, '0')}.png`), clip });
          count++;
          // The nudge comes once the design has been unsaved a minute and the cat has walked to Save.
          if (nudge && count % 24 === 0 && Date.now() - start > 60_000
            && (await call('ui.handles', { prefix: 'cat_helper' })).some(h => (h.handle ?? h.name ?? h.id) === 'cat_helper:save')) break;
          await page.waitForTimeout(Math.max(0, start + count * 1000 / 12 - Date.now()));
        }
        let elapsedMs = Date.now() - start;
        console.log(`scene ${name}: ${count} frames in ${elapsedMs} ms`);
        if (nudge) {
          const handles = await call('ui.handles', {});
          const named = name => handles.find(h => (h.handle ?? h.name ?? h.id) === name);
          assert(named('cat_helper:save'), 'nudge: Save target must exist');
          const bubble = named('cat_helper:text');
          assert(bubble && /Unsaved/.test(bubble.text), 'nudge: bubble text must contain Unsaved');
          // Keep an asserted bubble frame in the GIF, even on a slow capture host.
          await page.screenshot({ path: resolve(frames, `${String(count).padStart(5, '0')}.png`), clip });
          count++;
          elapsedMs = Date.now() - start;
          const [laterX, laterY] = await call('ui.at', { handle: 'cat_helper:later' });
          await point({ x: laterX, y: laterY });
          await call('ui.click', { x: laterX, y: laterY });
          const deadline = Date.now() + 10000;
          await point(pointer);
          let left = false;
          do {
            const remaining = await call('ui.handles', { prefix: 'cat_helper' });
            left = !remaining.some(h => ['cat_helper', 'cat_helper:text', 'cat_helper:face',
              'cat_helper:save', 'cat_helper:later'].includes(h.handle ?? h.name ?? h.id));
            if (left) break;
            await page.waitForTimeout(Math.min(250, Math.max(0, deadline - Date.now())));
          } while (Date.now() < deadline);
          assert(left, 'nudge: bubble and cat helper must leave within 10 s of Later');
          await call('ui.prefs', {
            cat_save_nudge: previousPrefs.cat_save_nudge,
            cat_save_nudge_minutes: previousPrefs.cat_save_nudge_minutes,
          });
        }
        const logs = catLines.slice(lineStart);
        const record = { name, requestedSeconds: seconds, elapsedMs, frames: count, pointer, clip, stops,
          actualFps: count * 1000 / elapsedMs, console: logs };
        evidence.scenes.push(record);
        const reference = resolve(media, `${name}.gif`);
        // Whole-view scenes have no README reference: keep the view's shape at 960 wide.
        const header = wholeView ? null : readFileSync(reference);
        const w = wholeView ? 960 : header.readUInt16LE(6);
        const h = wholeView ? 2 * Math.round(960 * clip.height / clip.width / 2) : header.readUInt16LE(8);
        const app = resolve(directory, `solidcat-app-${name}.gif`);
        await encode(['-framerate', String(record.actualFps), '-i', resolve(frames, '%05d.png'),
          '-filter_complex', `[0:v]fps=12,scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,split[a][b];[a]palettegen[p];[b][p]paletteuse`,
          '-loop', '0', app]);
        if (!wholeView) await encode(['-stream_loop', '30', '-i', reference, '-i', app,
          '-filter_complex', '[0:v]fps=12,setpts=PTS-STARTPTS[l];[1:v]fps=12,setpts=PTS-STARTPTS[r];[l][r]hstack=shortest=1,split[a][b];[a]palettegen[p];[b][p]paletteuse',
          '-loop', '0', resolve(directory, `solidcat-app-vs-readme-${name}.gif`)]);
        assert(logs.some(l => /cat: running/.test(l)), `${name}: cat never running; see WebGPU console log`);
        assert(logs.some(l => /overlay .*: loaded/.test(l)), `${name}: overlay never loaded`);
        // The runner's software WebGPU adapter loses the overlay's device at startup (issue #15); the app then turns
        // the cat off for the session. Only that case, before any sprite was drawn, goes to the session's caller as a
        // named error; any other overlay failure fails below.
        const lost = logs.findIndex(l => /cat overlay disabled for this session: device lost/.test(l));
        const drawn = logs.findIndex(l => /overlay .*: drawing [1-9]\d* sprite/.test(l));
        if (lost >= 0 && (drawn < 0 || drawn > lost)) {
          throw new Error(`${name}: the software adapter lost the cat overlay's device at startup`);
        }
        assert(logs.some(l => /overlay .*: drawing [1-9]\d* sprite/.test(l)), `${name}: no sprites drawn`);
      } finally {
        if (coat !== null && previousPrefs) {
          await call('ui.prefs', { cat_coat: previousPrefs.cat_coat });
          const restored = await call('ui.prefs', {});
          assert.equal(restored.cat_coat, previousPrefs.cat_coat, `${name}: restore coat preference`);
        }
      }
    }
  } finally {
    writeFileSync(resolve(directory, 'solidcat-app-scenes.json'), JSON.stringify(evidence, null, 2));
  }
}
