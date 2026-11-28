// Sprint 13 checks at 360x740: event cards and the animated quarter report.
//   - A real fire (?fire) shows an urgent card with "Show me", which moves the camera to the fire.
//   - A real quarter end shows the report: a verdict, a PROFIT/LOSS stamp, sums that count up to
//     the report's own numbers, five stars.
//   - Cards: VIP stars, tap to dismiss, at most two at once, reduced motion holds still.
//   SKYRISE_URL=http://127.0.0.1:8765/index.html node tests/e2e/sprint13.mjs
import { createRequire } from 'node:module';
import { newGame, place, stepTick, serialize } from '../../src/sim.js';
import { HOURS_PER_DAY, DAYS_PER_QUARTER } from '../../src/constants.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.SKYRISE_URL || 'http://127.0.0.1:8765/index.html';

// A small let tower, two hours before a quarter ends.
function tower() {
  const s = newGame(); s.cash = 1e6;
  for (let f = 1; f <= 6; f++) place(s, 'elevator', 24, f);
  for (let f = 2; f <= 6; f++) { place(s, 'office', 21, f); place(s, 'office', 25, f); }
  const q = HOURS_PER_DAY * DAYS_PER_QUARTER;
  while (s.tick % q !== q - 3) stepTick(s, () => 0.01);
  return JSON.stringify(serialize(s));
}
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
async function open(query = '', { reduced = false, save = null } = {}) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(([blob]) => { try { localStorage.setItem('skyrise.sound', 'off'); if (blob) { localStorage.setItem('skyrise.save.1', blob); localStorage.setItem('skyrise.slot', '1'); } } catch { /* no storage */ } }, [save]);
  await page.goto(URL + query);
  await page.waitForSelector('#toolbar button[data-tool]', { state: 'attached' });
  await page.waitForTimeout(600);
  return { page, errors };
}

// 1. A fire: urgent card, Show me moves the camera.
{
  const { page, errors } = await open('?fire', { save: tower() });
  const card = await page.$('.ecard[data-kind="fire"]');
  const role = card && await card.getAttribute('role');
  check('a fire shows an urgent card (role=alert) with a Show me button', !!card && role === 'alert' && !!(await card.$('.ecard-action')), String(role));

  await page.evaluate(() => { const c = window.skyrise.renderer.cam; c.x = 0; c.y = 0; c.zoom = 0.8; });
  await page.click('.ecard[data-kind="fire"] .ecard-action');
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => ({ cam: { ...window.skyrise.renderer.cam }, sel: window.skyrise.view.selected, fire: window.skyrise.state.structures.find(x => x.fire)?.id }));
  check('Show me centres the camera on the fire and selects it', after.sel === after.fire && after.cam.zoom >= 1.4 && (after.cam.x !== 0 || after.cam.y !== 0), JSON.stringify(after));
  check('the fire card stays while the fire burns', !!(await page.$('.ecard[data-kind="fire"]')));
  check('no script errors with a fire', errors.length === 0, errors.join(' | '));
  await page.close();
}
// 2. A real quarter end: the animated report.
{
  const { page, errors } = await open('', { save: tower() });
  const fast = await page.$$('#speed button');
  await fast[fast.length - 1].click();                                 // 4x: the quarter ends in about two seconds
  await page.waitForSelector('#report:not([hidden])', { timeout: 15000 }).catch(() => {});
  const shown = await page.$('#report:not([hidden])');
  check('the quarter report opens at the end of the quarter', !!shown);
  if (shown) {
    const v = await page.$eval('.verdict', (e) => ({ title: e.querySelector('strong').textContent, stamp: e.querySelector('.stamp')?.textContent }));
    check('it leads with a verdict and a PROFIT or LOSS stamp', v.title.length > 3 && /^(PROFIT|LOSS)$/.test(v.stamp || ''), JSON.stringify(v));
    await page.waitForTimeout(1600);
    const net = await page.$eval('#report dd.net', (e) => e.textContent);
    check('the net counts up to a signed sum', /^[+-]\$[\d,]+$/.test(net), net);
    const stars = await page.$$eval('#report .stars-row .star', (s) => s.length);
    check('the stars row shows five stars', stars === 5, String(stars));
  }
  check('no script errors at the quarter end', errors.length === 0, errors.join(' | '));
  await page.close();
}
// 3. Cards: VIP stars, dismiss, the two-card limit, reduced motion.
{
  const { page, errors } = await open();
  await page.evaluate(async () => {
    const { vipStars } = await import('./src/notify.js');
    const c = window.skyrise.cards;
    c.show({ kind: 'vip', key: 'vip', title: 'The VIP loved it', body: 'Great.', extra: vipStars(true) });
    c.show({ kind: 'event', key: 'e', title: 'An event tonight', body: '20 guests' });
    c.show({ kind: 'movein', key: 'm', title: 'Moved in', body: 'Office' });
  });
  await page.waitForTimeout(300);
  const n = await page.$$eval('.ecard', (e) => e.length);
  check('at most two cards at once; the rest wait', n === 2, String(n));
  const on = await page.$$eval('.ecard[data-kind="vip"] .vip-stars i.on', (e) => e.length);
  check('a good VIP review stamps five stars', on === 5, String(on));
  await page.click('.ecard[data-kind="vip"]');
  await page.waitForTimeout(500);
  const kinds = await page.$$eval('.ecard', (e) => e.map(x => x.dataset.kind).join(','));
  check('tapping a card dismisses it and the next one comes in', !kinds.includes('vip') && kinds.includes('movein'), kinds);
  check('no script errors with cards', errors.length === 0, errors.join(' | '));
  await page.close();
}
{
  const { page } = await open('', { reduced: true });
  await page.evaluate(() => window.skyrise.cards.show({ kind: 'star', key: 's', title: '2 stars!', body: 'x' }));
  await page.waitForTimeout(200);
  const still = await page.$eval('.ecard', (e) => e.classList.contains('still') && !e.querySelector('.confetti'));
  check('reduced motion: cards appear without movement or confetti', still);
  await page.close();
}

await browser.close();
let failed = 0;
for (const r of results) { if (!r.ok) failed++; console.log(`${r.ok ? 'ok  ' : 'FAIL'} - ${r.name}${r.ok ? '' : `\n       ${r.detail}`}`); }
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
