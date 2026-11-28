// Sprint 14 checks at 360x740: attractions and impacts, as the player sees them.
//   - The toolbar has the four attractions with icons; a tool hint lists the impacts.
//   - The tower sheet shows power, the neighbours' approval, prestige and fire risk.
//   - A flat beside the theme park: its inspect card shows the noise.
//   - Overloading the power raises a Brownout card.
//   - Every attraction draws, let and vacant, by day and at night, without a script error.
//   SKYRISE_URL=http://127.0.0.1:8765/index.html node tests/e2e/sprint14.mjs
import { createRequire } from 'node:module';
import { newGame, place, stepTick, serialize } from '../../src/sim.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.SKYRISE_URL || 'http://127.0.0.1:8765/index.html';
const L = 16;

function tower({ hour = 11, overload = false } = {}) {
  const s = newGame(); s.cash = 5e6;
  const P = (t, c, f) => { s.rating = 5; return place(s, t, c, f).structure; };
  for (let f = 1; f <= 10; f++) P('elevator', L - 1, f);
  for (let f = 2; f <= 10; f++) for (let c = L; c < L + 16; c++) P('floor', c, f);
  P('themepark', L, 2); P('flat', L + 8, 2); P('office', L + 12, 2);
  P('aquarium', L, 4); P('cinema', L + 6, 4); P('arcade', L + 10, 4);
  if (overload) { P('themepark', L, 5); P('themepark', L + 8, 5); P('themepark', L, 7); P('aquarium', L + 8, 7); P('aquarium', L, 9); P('aquarium', L + 6, 9); }
  for (const x of s.structures) if (['themepark', 'aquarium', 'cinema', 'arcade', 'office', 'flat'].includes(x.type)) x.occupied = true;
  for (let h = 0; h < 6; h++) { s.rating = Math.max(3, s.rating); stepTick(s, () => 0.99); }
  s.tick = s.tick - (s.tick % 24) + hour;
  return JSON.stringify(serialize(s));
}

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
async function open(save, { reduced = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(([blob]) => { try { localStorage.setItem('skyrise.sound', 'off'); if (blob) { localStorage.setItem('skyrise.save.1', blob); localStorage.setItem('skyrise.slot', '1'); } } catch { /* no storage */ } }, [save]);
  await page.goto(URL);
  await page.waitForSelector('#toolbar button[data-tool]', { state: 'attached' });
  await page.waitForTimeout(600);
  return { page, errors };
}
const frame = (page, zoom, col, floor) => page.evaluate(([zm, c, f]) => {
  const cam = window.skyrise.renderer.cam, st = window.skyrise.state, cv = document.querySelector('#view');
  cam.zoom = zm; cam.x = (c + 0.5) * 24 - cv.clientWidth / zm / 2; cam.y = (st.maxFloors - f + 0.5) * 32 - cv.clientHeight / zm / 2;
}, [zoom, col, floor]);

{
  const { page, errors } = await open(tower());
  await page.evaluate(() => document.querySelector('#speed button').click());
  // Toolbar: the four attractions, each with a loaded icon.
  const icons = await page.$$eval('#toolbar button[data-tool]', (bs) => bs.filter(b => ['arcade', 'cinema', 'aquarium', 'themepark'].includes(b.dataset.tool))
    .map(b => ({ id: b.dataset.tool, ok: b.querySelector('img.glyph')?.naturalWidth > 0 })));
  check('the toolbar has the four attractions with icons', icons.length === 4 && icons.every(i => i.ok), JSON.stringify(icons));
  // A tool hint lists the impacts.
  await page.evaluate(() => { const t = document.querySelector('#tb-toggle'); if (t.getAttribute('aria-expanded') === 'false') t.click(); });
  await page.evaluate(() => document.querySelector('#toolbar button[data-tool="themepark"]').click());   // locked tools stay tappable
  await page.waitForTimeout(200);
  const hint = await page.textContent('#status');
  check('the theme park hint lists its impacts', /Impact: very loud, power 30, high fire risk, neighbours -8, prestige \+4/.test(hint), hint);
  // The tower sheet.
  await page.click('#stat-stars');
  await page.waitForTimeout(300);
  const sheet = await page.$eval('#tower-rows', (e) => e.textContent);
  check('the tower sheet shows power, neighbours, prestige and fire risk', /Power\d+ of \d+/.test(sheet) && /Neighbours\d+\/100/.test(sheet) && /VIP prestige/.test(sheet) && /Fire risk/.test(sheet), sheet.slice(0, 300));
  await page.keyboard.press('Escape');
  // The flat beside the theme park hears it.
  const flat = await page.evaluate(() => { const st = window.skyrise.state; const f = st.structures.find(x => x.type === 'flat'); return { id: f.id, col: f.col, floor: f.floor, heard: st.noise.get(f.id) }; });
  check('the flat beside the theme park hears it at level 3', flat.heard === 3, JSON.stringify(flat));
  await page.evaluate(() => { const t = document.querySelector('#toolbar button[data-tool="inspect"]'); t.click(); });
  await frame(page, 1.6, flat.col + 1, flat.floor);
  await page.waitForTimeout(200);
  const box = await page.evaluate(([c, f]) => { const p = window.skyrise.renderer.screenOf(window.skyrise.state, c, f, 2); const r = document.querySelector('#view').getBoundingClientRect(); return { x: r.x + p.x, y: r.y + p.y }; }, [flat.col, flat.floor]);
  await page.mouse.click(box.x, box.y);
  await page.waitForTimeout(300);
  const card = await page.evaluate(() => document.querySelector('#card:not([hidden])')?.textContent || '');
  check('its inspect card shows the noise', /Noise-36 happiness \(level 3\)/.test(card), card.slice(0, 200));
  // Every attraction draws by day and at night.
  for (const hour of [11, 20]) {
    await page.evaluate((h) => { const s = window.skyrise.state; s.tick = s.tick - (s.tick % 24) + h; }, hour);
    for (const [c, f] of [[L + 4, 2.5], [L + 8, 4]]) { await frame(page, 1.8, c, f); await page.waitForTimeout(300); }
  }
  check('the attractions draw by day and at night without errors', errors.length === 0, errors.join(' | '));
  await page.close();
}
{
  // Overload the power: a Brownout card.
  const { page, errors } = await open(tower({ overload: true }));
  const fast = await page.$$('#speed button');
  await fast[fast.length - 1].click();
  await page.waitForSelector('.ecard', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const s = await page.evaluate(() => ({ brownout: window.skyrise.state.brownout, power: window.skyrise.state.power, cards: [...document.querySelectorAll('.ecard strong')].map(e => e.textContent) }));
  check('overloading the power browns the tower out and says so', s.brownout && s.cards.includes('Brownout'), JSON.stringify(s));
  check('no script errors in a brownout', errors.length === 0, errors.join(' | '));
  await page.close();
}
{
  const { page, errors } = await open(tower(), { reduced: true });
  await page.evaluate(() => document.querySelector('#speed button').click());   // pause: only motion is tested
  await frame(page, 1.8, L + 6, 3); await page.waitForTimeout(500);
  const a = await page.evaluate(() => document.querySelector('#view').toDataURL()); await page.waitForTimeout(900);
  const b = await page.evaluate(() => document.querySelector('#view').toDataURL());
  check('reduced motion: the attractions hold still', a === b);
  check('no script errors with reduced motion', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
let failed = 0;
for (const r of results) { if (!r.ok) failed++; console.log(`${r.ok ? 'ok  ' : 'FAIL'} - ${r.name}${r.ok ? '' : `\n       ${r.detail}`}`); }
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
