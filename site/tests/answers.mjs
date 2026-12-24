// The whole app is there and answers. An app that is cut in two has its request function before its second half is
// here, so the function alone says only that the start page is up (halves/halves.js).
export async function answers(page, limit = 180_000) {
  const up = await page.waitForFunction(() => !!window.solidcraft?.request, null, { timeout: limit }).then(() => true, () => false);
  if (!up) return false;
  let timer;
  return Promise.race([
    page.evaluate(() => window.solidcraft.request('ui.handles', {}).then(() => true)).catch(() => false),
    new Promise(resolve => { timer = setTimeout(resolve, limit, false); }),
  ]).finally(() => clearTimeout(timer));
}
