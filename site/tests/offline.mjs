// The service worker installs, and the app then starts with no network.
//
//   node offline.mjs <url>
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [url] = process.argv.slice(2);
if (!url) throw new Error('usage: node offline.mjs <url>');
const expect = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};
// A normal profile on disk, as a visitor has. newContext() is a private window, and Chromium can't
// store a file over 256 MiB there: since 0.69 the app's wasm is 272 MB, so the worker never installed.
const profile = await mkdtemp(join(tmpdir(), 'solidcat-offline-'));
const context = await chromium.launchPersistentContext(profile, { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  let active = false;
  for (let i = 0; i < 90 && !active; i++) {
    await page.waitForTimeout(2000);
    active = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
  }
  expect(active, 'the service worker installs');
  if (active) {
    await context.setOffline(true);
    await page.reload({ waitUntil: 'load', timeout: 180_000 });
    const up = await page.waitForFunction(() => !!window.solidcraft?.request, null, { timeout: 180_000 }).then(() => true, () => false);
    expect(up, 'the app starts offline');
  }
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}
