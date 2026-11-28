// Sprint 15 checks at 360x740: the unexpected, as the player sees it.
//   - A tower that loads mid-trouble: the clock says Recession and Power cut; the tower is dark,
//     the broken shaft and the flooded office are drawn, and a protest stands in the street.
//   - The City power cut card appears; the broken lift's card offers Repair now, which fixes it
//     and charges the stars-scaled price; the flooded office's card offers Pump out.
//   - The inspector calls on day 3 and a fine card names what was found.
//   - The quarter report lists repairs, fines and the property tax.
//   - Reduced motion: the tape, the water and the crowd hold still; no script errors anywhere.
//   SKYRISE_URL=http://127.0.0.1:8765/index.html node tests/e2e/sprint15.mjs
import { createRequire } from 'node:module';
import { SIM, newGame, place, stepTick, serialize, liftRepairCost, floodRepairCost, QUARTER_TICKS } from '../../src/sim.js';
import { INSPECTION_DAY, INSPECTION_HOUR, HOURS_PER_DAY } from '../../src/constants.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.SKYRISE_URL || 'http://127.0.0.1:8765/index.html';
const L = 16;

function tower() {
  SIM.events = false;                                     // build it calmly; the page runs with events on
  const s = newGame(); s.cash = 5e5;
  for (let f = 1; f <= 6; f++) place(s, 'elevator', L - 1, f);
  for (let f = 2; f <= 6; f++) place(s, 'office', L, f);
  for (let h = 0; h < 4; h++) stepTick(s, () => 0.01);
  s.tick = 2 * QUARTER_TICKS + HOURS_PER_DAY + 6;          // day 2 of quarter 3, 06:00: past the grace quarter
  for (const x of s.structures) if (x.type === 'elevator') x.broken = s.tick + 8;
  const fl = s.structures.find(x => x.type === 'office' && x.floor === 3);
  fl.flooded = s.tick + 18;
  s.outage = s.tick + 6;
  s.buzz = { kind: 'protest', until: s.tick + 12 };
  s.economy = 'recession';
  SIM.events = true;
  return { save: JSON.stringify(serialize(s)), flood: { id: fl.id, col: fl.col, floor: fl.floor } };
}

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
async function open(save, { reduced = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(([blob]) => { try { localStorage.setItem('skyrise.sound', 'off'); localStorage.setItem('skyrise.guide', 'done'); if (blob) { localStorage.setItem('skyrise.save.1', blob); localStorage.setItem('skyrise.slot', '1'); } } catch { /* no storage */ } }, [save]);
  await page.goto(URL);
  await page.waitForSelector('#toolbar button[data-tool]', { state: 'attached' });
  await page.waitForTimeout(400);
  return { page, errors };
}
const frame = (page, zoom, col, floor) => page.evaluate(([zm, c, f]) => {
  const cam = window.skyrise.renderer.cam, st = window.skyrise.state, cv = document.querySelector('#view');
  cam.zoom = zm; cam.x = (c + 0.5) * 24 - cv.clientWidth / zm / 2; cam.y = (st.maxFloors - f + 0.5) * 32 - cv.clientHeight / zm / 2;
}, [zoom, col, floor]);
const tapCell = async (page, col, floor, w = 1) => {
  const box = await page.evaluate(([c, f, ww]) => { const p = window.skyrise.renderer.screenOf(window.skyrise.state, c, f, ww); const r = document.querySelector('#view').getBoundingClientRect(); return { x: r.x + p.x, y: r.y + p.y }; }, [col, floor, w]);
  await page.mouse.click(box.x, box.y);
  await page.waitForTimeout(300);
};
const cardTitles = (page) => page.$$eval('.ecard strong', (es) => es.map(e => e.textContent));
const pause = (page) => page.evaluate(() => document.querySelector('#speed button[data-speed="0"]').click());
const play = (page, i = 1) => page.evaluate((n) => document.querySelector(`#speed button[data-speed="${n}"]`).click(), i);

const t = tower();
{
  const { page, errors } = await open(t.save);
  await pause(page);
  await frame(page, 1.6, L, 3);
  await page.waitForTimeout(400);
  const clock = await page.textContent('#stat-clock');
  check('the clock says Recession and Power cut', /Recession/.test(clock) && /Power cut/.test(clock), clock);
  const dbg = await page.evaluate(() => { const d = window.skyrise.renderer.debug; return { dark: d.dark, broken: d.broken, flooded: d.flooded, protest: d.protest }; });
  check('the tower is dark, the shaft broken, the office flooded', dbg.dark && dbg.broken >= 2 && dbg.flooded === 1, JSON.stringify(dbg));
  await frame(page, 1.4, L, 1);
  await page.waitForTimeout(300);
  const crowd = await page.evaluate(() => window.skyrise.renderer.debug.protest);
  check('a protest stands in the street', crowd > 0, String(crowd));
  await page.screenshot({ path: 'docs/screenshots/s15-trouble.png' });
  // The outage card on the first hour.
  await play(page);                                                    // run at 1x
  await page.waitForFunction(() => [...document.querySelectorAll('.ecard strong')].some(e => e.textContent === 'City power cut'), null, { timeout: 8000 }).catch(() => {});
  check('a City power cut card', (await cardTitles(page)).includes('City power cut'), JSON.stringify(await cardTitles(page)));
  await pause(page);
  // The broken lift's card: Repair now.
  await page.evaluate(() => document.querySelector('#toolbar button[data-tool="inspect"]').click());
  await frame(page, 1.6, L - 1, 4);
  await page.waitForTimeout(200);
  await tapCell(page, L - 1, 4);
  const liftCard = await page.evaluate(() => document.querySelector('#card:not([hidden])')?.textContent || '');
  const cost = await page.evaluate(() => window.skyrise.state.rating);
  check('the broken lift card says Out of order and offers a repair', /Out of order/.test(liftCard) && /Repair now/.test(liftCard), liftCard.slice(0, 200));
  const before = await page.evaluate(() => window.skyrise.state.cash);
  await page.evaluate(() => [...document.querySelectorAll('#card-actions button')].find(b => /Repair now/.test(b.textContent))?.click());
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ cash: window.skyrise.state.cash, broken: window.skyrise.state.structures.filter(x => x.broken > window.skyrise.state.tick).length }));
  check('Repair now fixes the shaft for the stars-scaled price', after.broken === 0 && before - after.cash === liftRepairCost({ rating: cost }), JSON.stringify({ before, ...after, cost }));
  // The flooded office's card: Pump out.
  await frame(page, 1.6, t.flood.col + 1, t.flood.floor);
  await page.waitForTimeout(200);
  await tapCell(page, t.flood.col, t.flood.floor, 2);
  const floodCard = await page.evaluate(() => document.querySelector('#card:not([hidden])')?.textContent || '');
  check('the flooded office card says Flooded and offers Pump out', /Flooded/.test(floodCard) && /Pump out/.test(floodCard), floodCard.slice(0, 200));
  const c0 = await page.evaluate(() => window.skyrise.state.cash);
  await page.evaluate(() => [...document.querySelectorAll('#card-actions button')].find(b => /Pump out/.test(b.textContent))?.click());
  await page.waitForTimeout(300);
  const pumped = await page.evaluate((id) => { const s = window.skyrise.state; return { cash: s.cash, flooded: s.structures.find(x => x.id === id).flooded }; }, t.flood.id);
  check('Pump out drains it for its share of the price', pumped.flooded === 0 && c0 - pumped.cash === floodRepairCost({ type: 'office' }), JSON.stringify({ c0, ...pumped }));
  // The inspector: an unhappy office, the hour before the visit.
  await page.evaluate(([day, hour, q]) => {
    const s = window.skyrise.state;
    s.tick = 2 * q + (day - 1) * 24 + hour - 1; s.inspected = 0;
    for (const x of s.structures) if (x.type === 'office') x.happy = 3;
  }, [INSPECTION_DAY, INSPECTION_HOUR, QUARTER_TICKS]);
  await play(page);
  await page.waitForFunction(() => [...document.querySelectorAll('.ecard strong')].some(e => /Inspector's fine/.test(e.textContent)), null, { timeout: 8000 }).catch(() => {});
  const titles = await cardTitles(page);
  check("the inspector's fine card names the fine", titles.some(x => /Inspector's fine: \$[\d,]+/.test(x)), JSON.stringify(titles));
  await pause(page);
  // The report rows.
  await page.evaluate(() => window.skyrise.showReport({ quarter: 3, income: { office: 9000, shop: 0, flat: 0 }, upkeep: 2000, power: 300, repairs: 1500, fines: 800, tax: 2400, net: 2300, left: 1, starsBefore: 2, starsAfter: 2 }));
  await page.waitForTimeout(1600);
  const rep = await page.$eval('#report-rows', (e) => e.textContent);
  check('the report lists repairs, fines and the property tax', /Repairs/.test(rep) && /Inspector's fines/.test(rep) && /Property tax/.test(rep), rep.slice(0, 300));
  await page.click('#report-close');
  // The tower sheet.
  await page.click('#stat-stars');
  await page.waitForTimeout(300);
  const sheet = await page.$eval('#tower-rows', (e) => e.textContent);
  check('the tower sheet shows the economy, reputation, tax and the inspector', /Economy/.test(sheet) && /Reputation/.test(sheet) && /Property tax/.test(sheet) && /Inspector/.test(sheet), sheet.slice(-300));
  await page.keyboard.press('Escape');
  check('no script errors', errors.length === 0, errors.join(' | '));
  await page.close();
}
{
  const { page, errors } = await open(t.save, { reduced: true });
  await pause(page);
  await frame(page, 1.6, L, 2.5); await page.waitForTimeout(500);
  const a = await page.evaluate(() => document.querySelector('#view').toDataURL()); await page.waitForTimeout(900);
  const b = await page.evaluate(() => document.querySelector('#view').toDataURL());
  check('reduced motion: tape, water and crowd hold still', a === b);
  check('no script errors with reduced motion', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
let failed = 0;
for (const r of results) { if (!r.ok) failed++; console.log(`${r.ok ? 'ok  ' : 'FAIL'} - ${r.name}${r.ok ? '' : `\n       ${r.detail}`}`); }
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
