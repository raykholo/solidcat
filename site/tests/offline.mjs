// The service worker installs, and the app then starts with no network. A window that can't keep the app says so.
//
//   node offline.mjs <url> [<screenshot folder>]
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { answers } from './answers.mjs';

const [url] = process.argv.slice(2);
if (!url) throw new Error('usage: node offline.mjs <url> [<screenshot folder>]');
const expect = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};
// A normal profile on disk, as a visitor has. newContext() is a private window, and Chromium can't
// store a file over 256 MiB there: since 0.69 the app's wasm is 272 MB, so the worker never installed. Cut in two,
// the app may fit; the last check below takes either.
const note = '#solidcat_offline_note';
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
  expect(await page.locator(note).count() === 0, 'a window that keeps the app shows no offline note');
  if (active) {
    await context.setOffline(true);
    await page.reload({ waitUntil: 'load', timeout: 180_000 });
    // All of it: with only its first half kept, a cut app would still show its start page.
    expect(await answers(page), 'the app starts offline');
  }
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}

// A private window either keeps the app too, or says that offline use needs a normal window.
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  let kept = false, told = false;
  for (let i = 0; i < 90 && !kept && !told; i++) {
    await page.waitForTimeout(2000);
    kept = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
    told = await page.locator(note).isVisible();
  }
  expect(kept || told, `a private window ${kept ? 'keeps the app' : 'says offline use needs a normal window'}`);
  if (told) {
    if (process.argv[3]) await page.screenshot({ path: `${process.argv[3]}/offline-note.png` });
    await page.locator(`${note} button`).click();
    expect(await page.locator(note).count() === 0, 'OK closes the offline note');
  }
} finally {
  await browser.close();
}
