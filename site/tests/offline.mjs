// The service worker installs, and the app then starts with no network.
//
//   node offline.mjs <url>
import { chromium } from '@playwright/test';

const [url] = process.argv.slice(2);
if (!url) throw new Error('usage: node offline.mjs <url>');
const expect = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const context = await browser.newContext();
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
  await browser.close();
}
