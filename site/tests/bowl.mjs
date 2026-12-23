// The web app starts on the start page, where the cat food bowl is the first sample (an earlier build opened it by
// itself). Open it, for checks that look at a design. `call(method, params)` is the app's browser API.
const name = h => h.handle ?? h.name ?? h.id ?? '';
const list = value => (typeof value === 'string' ? JSON.parse(value) : value);

/** True when the start page is showing. */
export const onStartPage = async call => list(await call('ui.handles', {})).some(h => /^home:new_mm$/.test(name(h)));

export async function openBowl(page, call) {
  if (!(await onStartPage(call))) return false;
  const card = list(await call('ui.handles', {})).find(h => /^home:sample:0$/.test(name(h)));
  if (!card) throw new Error('the start page has no cat food bowl');
  await page.mouse.click(card.x, card.y);
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(500);
    if (list(await call('ui.handles', {})).some(h => /^row:Cat food bowl$/.test(name(h)))) return true;
  }
  throw new Error("the cat food bowl didn't open from the start page");
}
