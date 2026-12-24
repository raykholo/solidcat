// When the app stops, the page says so in plain words (issue #8).
//
//   node stopped.mjs <url> <evidence directory>
//   GPU=1 node stopped.mjs ...   makes the browser refuse the app's WebGPU buffers for real, as issue #8 saw
//
// Without GPU=1 the app runs on software WebGL and has no WebGPU buffer to refuse, so the panic report is written
// to the console by the test.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { answers } from './answers.mjs';

const [url, directory] = process.argv.slice(2);
if (!url || !directory) throw new Error('usage: node stopped.mjs <url> <evidence directory>');
mkdirSync(directory, { recursive: true });
const gpu = process.env.GPU === '1';
const REPORT = "panicked at wgpu/src/backend/webgpu.rs:2461:63: RangeError: Failed to execute 'createBuffer' on 'GPUDevice'";
const expect = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};

const browser = await chromium.launch(gpu
  ? { channel: 'chrome', args: ['--enable-unsafe-webgpu'] }
  : { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block' });
  await page.addInitScript(() => {
    const create = globalThis.GPUDevice?.prototype.createBuffer;
    if (!create) return;
    GPUDevice.prototype.createBuffer = function (wanted) {
      if (globalThis.refuseBuffers && wanted.mappedAtCreation) {
        globalThis.refused = (globalThis.refused ?? 0) + 1;
        throw new RangeError(`Failed to execute 'createBuffer' on 'GPUDevice': createBuffer failed, size (${wanted.size}) is too large for the implementation when mappedAtCreation == true`);
      }
      return create.call(this, wanted);
    };
  });
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  await page.waitForFunction(() => !!window.solidcraft?.request, null, { timeout: 180_000 });
  expect(await answers(page), 'the whole app is running');
  await page.waitForTimeout(20_000);
  const message = page.locator('#solidcat_stopped');
  expect(await message.count() === 0, 'a running app shows no message');
  if (gpu) {
    await page.evaluate(() => { globalThis.refuseBuffers = true; });
    // Drawing something new is what asks for buffers.
    for (let i = 0; i < 40 && await message.count() === 0; i++) {
      await page.mouse.move(400 + (i * 97) % 900, 300 + (i * 53) % 500);
      await page.mouse.wheel(0, i % 2 ? 240 : -240);
      await page.waitForTimeout(500);
    }
    expect(await page.evaluate(() => globalThis.refused > 0), 'the browser refused a buffer');
  } else {
    await page.evaluate(report => console.error(report), REPORT);
  }
  await message.waitFor({ timeout: 10_000 }).catch(() => {});
  expect(await message.count() === 1, 'a stopped app shows the message');
  expect(await page.locator('#panic-card').count() === 0, "the app's own panic card is gone");
  await page.screenshot({ path: resolve(directory, 'stopped.png') });
  if (await message.count()) {
    expect(/graphics stopped/.test(await message.innerText()), 'the message names the graphics');
    await Promise.all([page.waitForEvent('load', { timeout: 180_000 }), message.getByRole('button', { name: 'Reload' }).click()]);
    expect(await message.count() === 0, 'Reload starts the app again');
  }
} finally {
  await browser.close();
}
