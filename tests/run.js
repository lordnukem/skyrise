// Minimal test runner: `node tests/run.js`. Exit code 1 on any failure.
import assert from 'node:assert/strict';
import {
  newGame, place, demolish, reachable, stepTick, serialize, deserialize, computeRating, structureAt,
  liftService, happyBand, QUARTER_TICKS, shaftsOf, addCar, cycleRent, isLobbyFloor,
  stepWalkers, stepHour, inTransit, stressOf, stressBand, toggleStop, demandAt, hourOf, isWeekend, takeOf,
  dig, nightlyOf, guestShafts, LOWEST_FLOOR, previewDemolish, renameUnit, starNeeds, guideGoals,
  startFire, repair, repairCost, near, canDemolish, moodCounts, cutOffCount, towerGoals, connectsHere,
} from '../src/sim.js';
import { tenantOf, nameOf, cleanName } from '../src/tenants.js';
import { draftTap } from '../src/draft.js';
import { weatherAt, frontOf, festivalsOn, fireworksNight, parseOverrides, LUNAR, PROJECTED } from '../src/seasons.js';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { saveGame, loadGame, clearGame, activeSlot, setActiveSlot, slotInfo, exportTower, importTower, loadToolbar, saveToolbar } from '../src/storage.js';
import { toolbarCollapsed, toolsPerRow, toolIcon } from '../src/ui.js';
import { sunAt, trafficLevel, lookFor, SKINS, HAIRS, SHIRTS as SHIRTS10 } from '../src/life.js';
import { trackFor, FESTIVAL_TRACK, ambienceMix, panFor } from '../src/audio.js';
import { MUSIC, SFX } from '../tools/audio/score.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { TRADE_PENALTY, START_CASH as START_CASH_2, TOOL_ORDER, TICK_MS, AUTOSAVE_TICKS, DAYS_PER_QUARTER, APPROVAL_POPULAR, POPULAR_VISITORS, TRANSIT_VISITORS as TRANSIT_VISITORS_2 } from '../src/constants.js';
import { SIM, repairLift, fixFlood, floodRepairCost, fillFactor, shopVisitors, noisePenalty, powerOf, approvalOf, prestigeOf, fireRiskOf, costOf, canPlace as canPlace14 } from '../src/sim.js';
import { EVENT_GRACE_TICKS, LIFT_BREAK_HOURS, LIFT_REPAIR_COST, OUTAGE_HOURS, FLOOD_HOURS, ECONOMY, INSPECTION_DAY, INSPECTION_HOUR, INSPECTION_FINE, BUZZ_HOUR, PROTEST_VISITORS, VIRAL_VISITORS, FIRE_SPREAD_TICKS, IMPACTS, GRID_SUPPLY, PLANT_SUPPLY, POWER_PRICE, APPROVAL_OBJECT, APPROVAL_BLOCK, APPROVAL_PRESS, APPROVAL_FIRE, APPROVAL_BURNT, OBJECTION_COST, SPRINKLER_RISK, BROWNOUT_TAKE, MOOD_TAKE as MOOD_TAKE_14 } from '../src/constants.js';
import {
  TYPES, START_CASH, START_LOBBY_WIDTH, GRID_WIDTH, SHOP_WALKINS, SHOP_VISITOR_RATIO, STAR_POP,
  WAIT_BUSY, HAPPY_NEUTRAL, LEAVE_TICKS, HOURS_PER_DAY, SAVE_VERSION,
  LIFT_MAX_SPAN, LIFT_MAX_CARS, LIFT_CAR_COST, SKY_LOBBY_EVERY, UNLOCK_AT, STAR_REQUIRES, RENT_LEVELS,
  WALK_STEPS, WAIT_PER_HOUR, GIVE_UP_HOURS, MEALS, FOOD_PER_DINER, NOISE_PENALTY, ESCALATOR_WALK,
  FLOORS_AT_STARS, BASEMENT_LEVELS, DIG_COST, HOTEL_CHECKIN, HOTEL_CHECKOUT, HALL_PER_GUEST, HALL_SEATS, HALL_POP_SHARE,
  NAME_MAX, GUIDE_OFFICES, HAPPY_GOOD, REFUND_RATIO, WEATHER_WEIGHTS, WEATHER_BLOCK_HOURS, WEATHER_BLOCK_START, FOG_HOURS,
  STAR_VIP, FIRE_CHANCE, FIRE_MIN_UNITS, FIRE_OUT_TICKS, FIRE_BURN_TICKS, FIRE_SCARE, SECURITY_RANGE, VIP_DAY, VIP_HOUR,
  LANDMARK_MIN_FLOOR, LANDMARK_VISITORS, LOAN_AMOUNT, LOAN_INTEREST, LOAN_REPAY_SHARE,
} from '../src/constants.js';
import { stressColour } from '../src/render.js';
import { easeOutCubic, easeInOutCubic, easeOutBack, smoothstep, hash01, approach, newLiftCar, updateLift, LIFT_DWELL_MS } from '../src/anim.js';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
SIM.events = false;          // Sprint 15: random events off for the older tests (the S15 tests turn them on)
const always = () => 0.01;  // rng that always fills a vacant unit, but never starts a fire (0.01 > FIRE_CHANCE)
const never = () => 1;   // rng that never fills

const LOBBY_LEFT = Math.floor((GRID_WIDTH - START_LOBBY_WIDTH) / 2); // 16 with defaults
const must = (res) => { assert.equal(res.ok, true, res.reason); return res; };

test('new game has a reachable lobby and starting cash', () => {
  const s = newGame();
  assert.equal(s.cash, START_CASH);
  assert.equal(s.structures.filter(x => x.type === 'lobby').length, START_LOBBY_WIDTH);
  assert.equal(reachable(s).size, START_LOBBY_WIDTH);
});

test('support rule: nothing floats, lobby only on ground', () => {
  const s = newGame();
  assert.equal(place(s, 'office', LOBBY_LEFT, 3).ok, false);
  assert.equal(place(s, 'lobby', 0, 2).ok, false);
  must(place(s, 'office', LOBBY_LEFT, 2));              // sits on the lobby
  assert.equal(place(s, 'office', LOBBY_LEFT, 2).ok, false, 'overlap refused');
  assert.equal(place(s, 'office', GRID_WIDTH - 1, 1).ok, false, 'outside plot refused');
});

test('connectivity: stairs connect floor 2, a bare unit does not', () => {
  const s = newGame();
  const office = must(place(s, 'office', LOBBY_LEFT, 2)).structure;
  assert.equal(reachable(s).has(office.id), false, 'no path yet');
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));          // cells (15,1) and (15,2), beside the lobby
  assert.equal(reachable(s).has(office.id), true, 'stairs make a path');
});

test('connectivity: a lift shaft connects only its contiguous cells', () => {
  const s = newGame();
  const c = LOBBY_LEFT + START_LOBBY_WIDTH; // first column right of the lobby
  must(place(s, 'elevator', c, 1));
  must(place(s, 'elevator', c, 2));
  must(place(s, 'elevator', c, 3));
  const flat2 = must(place(s, 'flat', c - 2, 2)).structure; // next to the shaft on floor 2
  must(place(s, 'flat', c - 2, 3));
  const flat3 = s.structures.at(-1);
  const r = reachable(s);
  assert.equal(r.has(flat2.id), true);
  assert.equal(r.has(flat3.id), true);
  // Break the shaft in the middle: floor 3 is cut off.
  const mid = structureAt(s, c, 2);
  // Demolish needs nothing on top, so remove floor 3 shaft first, then re-add it over a gap.
  must(demolish(s, structureAt(s, c, 3).id));
  must(demolish(s, mid.id));
  assert.equal(reachable(s).has(flat3.id), false, 'gap in the shaft breaks the path');
});

test('an unreachable unit earns nothing and never fills', () => {
  const s = newGame();
  const office = must(place(s, 'office', LOBBY_LEFT, 2)).structure;
  const before = s.cash;
  const r = stepTick(s, always);
  assert.equal(office.occupied, false);
  assert.equal(r.income, 0);
  assert.equal(s.cash, before - s.power.bill, 'only the power bill (Sprint 14) is paid');
  assert.equal(s.population, 0);
});

test('a reachable unit that is cut off empties out', () => {
  const s = newGame();
  const stairs = must(place(s, 'stairs', LOBBY_LEFT - 1, 1)).structure;
  const office = must(place(s, 'office', LOBBY_LEFT, 2)).structure;
  stepTick(s, always);
  assert.equal(office.occupied, true);
  must(demolish(s, stairs.id));
  stepTick(s, always);
  assert.equal(office.occupied, false, 'tenants leave when the path is gone');
});

test('economy tick arithmetic: rent + shop takings - lift upkeep', () => {
  const s = newGame();
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  must(place(s, 'office', LOBBY_LEFT, 2));
  must(place(s, 'flat', LOBBY_LEFT + 3, 2));
  must(place(s, 'shop', LOBBY_LEFT + 5, 2));
  must(place(s, 'elevator', LOBBY_LEFT + START_LOBBY_WIDTH, 1)); // one lift cell: upkeep only
  const before = s.cash;
  const r = stepTick(s, always);
  const pop = TYPES.office.people + TYPES.flat.people;
  const visitors = SHOP_WALKINS + Math.floor(pop * SHOP_VISITOR_RATIO);
  const income = TYPES.office.rent + TYPES.flat.rent + TYPES.flat.price + TYPES.shop.perVisitor * visitors; // the flat sells on its fill tick
  assert.equal(s.population, pop);
  assert.equal(s.visitors, visitors);
  assert.equal(r.income, income);
  assert.equal(r.upkeep, TYPES.elevator.upkeep + s.power.bill, 'lift upkeep and the power bill (Sprint 14)');
  assert.equal(s.cash, before + income - TYPES.elevator.upkeep - s.power.bill);
  assert.equal(s.tick, 1);
  // With an rng that never fills, nothing changes except upkeep.
  const s2 = newGame();
  must(place(s2, 'elevator', LOBBY_LEFT - 1, 1));
  const b2 = s2.cash;
  stepTick(s2, never);
  assert.equal(s2.cash, b2 - TYPES.elevator.upkeep - s2.power.bill);
});

test('placing spends cash and demolishing refunds half', () => {
  const s = newGame();
  const st = must(place(s, 'flat', LOBBY_LEFT, 2)).structure;
  assert.equal(s.cash, START_CASH - TYPES.flat.cost);
  must(demolish(s, st.id));
  assert.equal(s.cash, START_CASH - TYPES.flat.cost + TYPES.flat.cost / 2);
  s.cash = 10;
  assert.equal(place(s, 'flat', LOBBY_LEFT, 2).ok, false, 'cannot afford');
});

test('demolish refuses while something sits on top, and the last lobby cell', () => {
  const s = newGame();
  const base = structureAt(s, LOBBY_LEFT, 1);
  must(place(s, 'flat', LOBBY_LEFT, 2));
  assert.equal(demolish(s, base.id).ok, false);
  const s2 = newGame();
  for (const st of [...s2.structures].slice(1)) must(demolish(s2, st.id));
  assert.equal(demolish(s2, s2.structures[0].id).ok, false, 'last lobby stays');
});

test('rating formula', () => {
  const all = new Set(Object.values(STAR_REQUIRES).flat()); // every gating facility present
  assert.equal(computeRating(0, 0, 0, all), 1);
  assert.equal(computeRating(STAR_POP[0], 0, 0, all), 2);
  assert.equal(computeRating(STAR_POP[3], 0, 0, all), 5);
  assert.equal(computeRating(STAR_POP[3], 1.5, 0, all), 4, 'strain costs a star');
  assert.equal(computeRating(STAR_POP[3], 1.5, 0.5, all), 3, 'vacancy costs another');
  assert.equal(computeRating(0, 2, 1, all), 1, 'never below one');
});

test('save round trip through JSON keeps the tower', () => {
  const s = newGame();
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  must(place(s, 'office', LOBBY_LEFT, 2));
  stepTick(s, always);
  const blob = JSON.parse(JSON.stringify(serialize(s)));
  const back = deserialize(blob);
  assert.ok(back);
  assert.equal(back.cash, s.cash);
  assert.equal(back.tick, s.tick);
  assert.deepEqual(back.structures, s.structures);
  assert.equal(back.population, s.population, 'derived values recomputed');
  // Round-tripped state keeps simulating identically.
  stepTick(s, always); stepTick(back, always);
  assert.equal(back.cash, s.cash);
});

test('corrupted or foreign saves fall back to null', () => {
  assert.equal(deserialize(null), null);
  assert.equal(deserialize('garbage'), null);
  assert.equal(deserialize({ version: 99, state: {} }), null);
  assert.equal(deserialize({ version: 1, state: { cash: 1, tick: 0, nextId: 1, structures: 'nope' } }), null);
  assert.equal(deserialize({ version: 1, state: { cash: 'rich', tick: 0, nextId: 1, structures: [] } }), null);
  assert.equal(deserialize({ version: 1, state: { cash: 1, tick: 0, nextId: 2, structures: [{ id: 1, type: 'casino', col: 0, floor: 1 }] } }), null);
  assert.equal(deserialize({ version: 1, state: { cash: 1, tick: 0, nextId: 1, structures: [] } }), null, 'no lobby');
});

test('storage module survives missing, corrupt and throwing localStorage', () => {
  const g = globalThis;
  const orig = Object.getOwnPropertyDescriptor(g, 'localStorage');
  const setLS = (v) => Object.defineProperty(g, 'localStorage', { value: v, configurable: true, writable: true });
  try {
    setLS(undefined);
    assert.equal(saveGame(newGame()), false);
    assert.equal(loadGame(), null);
    const mem = new Map();
    setLS({ getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) });
    const s = newGame(); must(place(s, 'flat', LOBBY_LEFT, 2));
    assert.equal(saveGame(s), true);
    assert.deepEqual(loadGame().structures, s.structures);
    mem.set('skyrise.save.1', '{not json');
    assert.equal(loadGame(), null);
    setLS({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
    assert.equal(saveGame(s), false);
    assert.equal(loadGame(), null);
  } finally {
    if (orig) Object.defineProperty(g, 'localStorage', orig); else delete g.localStorage;
  }
});

test('easing curves start at 0, end at 1 and stay monotonic', () => {
  for (const f of [easeOutCubic, easeInOutCubic]) {
    assert.equal(f(0), 0); assert.equal(f(1), 1); assert.equal(f(-1), 0); assert.equal(f(2), 1);
    let prev = 0;
    for (let t = 0; t <= 1.0001; t += 0.05) { assert.ok(f(t) >= prev - 1e-12); prev = f(t); }
  }
  assert.ok(Math.abs(easeOutBack(0)) < 1e-12); assert.ok(Math.abs(easeOutBack(1) - 1) < 1e-12);
  assert.ok(easeOutBack(0.7) > 1, 'back easing overshoots');
  assert.equal(smoothstep(0, 1, -1), 0); assert.equal(smoothstep(0, 1, 2), 1); assert.equal(smoothstep(0, 1, 0.5), 0.5);
  const h = hash01(5, 7);
  assert.ok(h >= 0 && h < 1); assert.equal(h, hash01(5, 7), 'hash is stable');
});

test('approach converges and snaps to the target', () => {
  let v = 0;
  for (let i = 0; i < 200; i++) v = approach(v, 1000, 16, 110, 0.5);
  assert.equal(v, 1000);
  const half = approach(0, 100, 110, 110, 0.0001);
  assert.ok(Math.abs(half - 50) < 1e-9, 'one half-life covers half the gap');
  assert.equal(approach(7, 7, 16), 7);
});

test('lift planner eases between floors and jumps under reduced motion', () => {
  const rand = () => 0.99; // always aims at the top floor
  const car = newLiftCar(1);
  let now = LIFT_DWELL_MS + 1;
  updateLift(car, 1, 5, now, false, rand);
  assert.equal(car.to, 5); assert.equal(car.pos, 1);
  const mid = updateLift(car, 1, 5, now + car.dur / 2, false, rand);
  assert.ok(mid > 1 && mid < 5, 'mid-travel position is between the floors');
  updateLift(car, 1, 5, now + car.dur + 1, false, rand);
  assert.equal(car.pos, 5); assert.ok(car.dwellUntil > now, 'dwells after arriving');
  // Reduced motion: the position is always an integer floor.
  const car2 = newLiftCar(1);
  now = LIFT_DWELL_MS + 1;
  updateLift(car2, 1, 5, now, true, rand);
  for (let t = 0; t < 5000; t += 37) {
    const p = updateLift(car2, 1, 5, now + t, true, rand);
    assert.ok(Number.isInteger(p) && p >= 1 && p <= 5, 'reduced motion jumps floor to floor');
  }
  // The shaft shrinking under the car settles it onto a valid floor.
  updateLift(car, 1, 2, now + 10000, false, rand);
  assert.ok(car.pos >= 1 && car.pos <= 2);
});

// Sprint 1: a lift column right of the lobby, offices on floors 1..11 beside
// it (ten above ground), and optionally a second column on their far side.
function officeTower(shafts = 1) {
  const s = newGame();
  s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  for (let f = 1; f <= 11; f++) {
    must(place(s, 'elevator', c, f));
    if (shafts > 1) must(place(s, 'elevator', c + 1 + TYPES.office.w, f));
    must(place(s, 'office', c + 1, f));
  }
  return s;
}
const upperOffices = (s) => s.structures.filter(x => x.type === 'office' && x.floor > 1);

test('lift wait follows the time of day: busy at 08:00, idle at 03:00', () => {
  const s = officeTower(1);
  stepTick(s, always); // everyone moves in
  const top = upperOffices(s).at(-1);
  const rush = liftService(s, reachable(s), 8, false)[top.id];
  const night = liftService(s, reachable(s), 3, false)[top.id];
  assert.ok(rush.wait >= WAIT_BUSY, `rush wait ${rush.wait}`);
  assert.ok(night.wait < WAIT_BUSY, `night wait ${night.wait}`);
  assert.equal(rush.walk, 0, 'the shaft reaches the ground');
  assert.ok(s.service[top.id].peak >= WAIT_BUSY, 'peak load is kept for the card');
  // Weekend: the same tower at 08:00 is quiet.
  assert.ok(liftService(s, reachable(s), 8, true)[top.id].wait < WAIT_BUSY);
  // Stairs only: walking cost, no wait.
  const s2 = newGame();
  must(place(s2, 'stairs', LOBBY_LEFT - 1, 1));
  const o = must(place(s2, 'office', LOBBY_LEFT, 2)).structure;
  assert.deepEqual(liftService(s2, reachable(s2), 8, false)[o.id], { wait: 0, walk: 1 });
});

test('one shaft keeps its offices fair; two shafts keep them good', () => {
  // Sprint 6 tuning (balance.mjs): ten offices on one shaft settle at fair (about 65), and two
  // shafts lift them to good (about 82). Nobody leaves: a tenant needs a whole day below 30.
  const s = officeTower(1);
  let left = 0;
  for (let i = 0; i < HOURS_PER_DAY * 3; i++) left += stepTick(s, always).left;
  assert.equal(left, 0, 'one shaft does not evict within three days');
  assert.ok(upperOffices(s).every(o => happyBand(o.happy) === 'fair'), 'one shaft: fair');
  const s2 = officeTower(2);
  for (let i = 0; i < HOURS_PER_DAY; i++) assert.equal(stepTick(s2, always).left, 0, `nobody leaves at tick ${i}`);
  assert.ok(upperOffices(s2).every(o => o.occupied));
  assert.ok(upperOffices(s2).every(o => happyBand(o.happy) === 'good'), 'two shafts: good');
});

test('happiness and the quarter report survive the save round trip', () => {
  const s = officeTower(1);
  for (let i = 0; i < 12; i++) stepTick(s, always);
  s.tick = QUARTER_TICKS - 1;
  const r = stepTick(s, always);
  assert.ok(r.report && s.lastReport === r.report, 'the quarter closed');
  assert.equal(r.report.quarter, 1);
  assert.ok(r.report.income.office > 0 && r.report.upkeep > 0);
  assert.equal(r.report.net, r.report.income.office + r.report.income.shop + r.report.income.flat - r.report.upkeep);
  assert.equal(s.quarter.upkeep, 0, 'accumulator reset');
  stepTick(s, always); // a little into the next quarter
  const blob = JSON.parse(JSON.stringify(serialize(s)));
  assert.equal(blob.version, SAVE_VERSION);
  const back = deserialize(blob);
  assert.ok(back);
  assert.deepEqual(back.structures.map(x => x.happy), s.structures.map(x => x.happy));
  assert.ok(back.structures.some(x => x.happy !== HAPPY_NEUTRAL), 'happiness actually moved');
  assert.deepEqual(back.lastReport, s.lastReport);
  assert.deepEqual(back.quarter, s.quarter);
  assert.deepEqual(back.service, s.service, 'derived service recomputed');
});

test('a v1 save still loads, with every unit at neutral happiness', () => {
  const v1 = {
    version: 1, savedAt: 0,
    state: {
      width: GRID_WIDTH, maxFloors: 30, cash: 500, tick: 40, nextId: 11,
      structures: [
        ...Array.from({ length: START_LOBBY_WIDTH }, (_, i) => ({ id: i + 1, type: 'lobby', col: LOBBY_LEFT + i, floor: 1, occupied: false })),
        { id: 9, type: 'stairs', col: LOBBY_LEFT - 1, floor: 1, occupied: false },
        { id: 10, type: 'office', col: LOBBY_LEFT, floor: 2, occupied: true },
      ],
    },
  };
  const s = deserialize(JSON.parse(JSON.stringify(v1)));
  assert.ok(s, 'v1 loads');
  assert.equal(s.cash, 500); assert.equal(s.tick, 40);
  assert.ok(s.structures.every(x => x.happy === HAPPY_NEUTRAL && x.unhappy === 0));
  assert.equal(s.lastReport, null);
  assert.equal(s.quarter.upkeep, 0);
  assert.equal(s.quarter.starsAt, s.rating);
  assert.equal(s.population, TYPES.office.people);
  stepTick(s, always); // and keeps running
});

// Sprint 2: shafts, express lifts, sky lobbies, star gates, sales and rent.
const SKY = 1 + SKY_LOBBY_EVERY; // first sky-lobby floor (16 with defaults)
// Rating is derived and recomputed on every place, so `put` opens locked tools per call.
const put = (s, type, col, floor) => { s.rating = 5; return must(place(s, type, col, floor)); };
const column = (s, type, col, lo, hi) => { for (let f = lo; f <= hi; f++) put(s, type, col, f); };

test('a standard shaft taller than LIFT_MAX_SPAN is refused', () => {
  const s = newGame(); s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  column(s, 'elevator', c, 1, 1 + LIFT_MAX_SPAN);
  const r = place(s, 'elevator', c, 2 + LIFT_MAX_SPAN);
  assert.equal(r.ok, false); assert.match(r.reason, /spans at most/);
  assert.equal(shaftsOf(s).length, 1);
  assert.equal(shaftsOf(s)[0].hi - shaftsOf(s)[0].lo, LIFT_MAX_SPAN);
  // Cars: each purchase raises the shaft's count up to the cap and costs cash.
  const before = s.cash;
  must(addCar(s, c, 3));
  assert.equal(s.cash, before - LIFT_CAR_COST);
  assert.equal(shaftsOf(s)[0].cars, 2);
  for (let i = 2; i < LIFT_MAX_CARS; i++) must(addCar(s, c, 1));
  assert.equal(addCar(s, c, 1).ok, false, 'car cap');
  assert.equal(addCar(s, LOBBY_LEFT, 1).ok, false, 'not a lift');
});

test('an express shaft serves only lobby floors', () => {
  const s = newGame(); s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  column(s, 'express', c, 1, SKY);
  for (let f = 1; f < SKY; f++) must(place(s, 'office', c + 1, f)); // offices up the express shaft
  must(place(s, 'lobby', c + 1, SKY));                               // sky lobby on the top stop
  const flat = must(place(s, 'flat', c + 2, SKY)).structure;         // a unit beside it
  assert.ok(isLobbyFloor(SKY) && !isLobbyFloor(SKY - 1));
  const r = reachable(s);
  const upper = s.structures.filter(x => x.type === 'office' && x.floor > 1);
  assert.ok(r.has(flat.id), 'the unit on the sky-lobby floor is reached');
  assert.ok(upper.every(o => !r.has(o.id)), 'the express never opens on other floors');
  stepTick(s, always);
  const sv = liftService(s, r, 7, false);
  assert.ok(sv[flat.id].wait > 0 && sv[flat.id].walk === 0, 'the lobby-floor unit rides the express');
  assert.equal(sv[upper[0].id], undefined, 'unreached floors get no service entry');
  // Without the sky lobby the express is sealed at the top too.
  must(demolish(s, s.structures.find(x => x.type === 'lobby' && x.floor === SKY).id));
  assert.equal(reachable(s).has(flat.id), false);
});

test('a sky lobby with an express lift lowers the peak wait on floor 25', () => {
  // Column c: standard shaft 1..16. Offices 1..15 beside it. Column c+1: a
  // second standard shaft 16..30 standing on the offices, flats above the
  // transfer floor. Tower B adds a sky lobby on 16 and an express shaft 1..16.
  const build = (express) => {
    const s = newGame(); s.cash = 1e6;
    const c = LOBBY_LEFT + START_LOBBY_WIDTH;
    column(s, 'elevator', c, 1, SKY);
    for (let f = 1; f < SKY; f++) must(place(s, 'office', c + 1, f));
    column(s, 'elevator', c + 1, SKY, FLOORS_AT_STARS[0]);
    if (express) { must(place(s, 'lobby', c + 2, SKY)); must(place(s, 'lobby', c + 3, SKY)); }
    else must(place(s, 'flat', c + 2, SKY));
    for (let f = SKY + 1; f <= FLOORS_AT_STARS[0]; f++) must(place(s, 'flat', c + 2, f));
    if (express) column(s, 'express', c + 4, 1, SKY);
    stepTick(s, always); stepTick(s, always);
    return s;
  };
  const a = build(false), b = build(true);
  const at25 = (s) => s.structures.find(x => x.type === 'flat' && x.floor === 25);
  assert.ok(reachable(a).has(at25(a).id) && reachable(b).has(at25(b).id), 'floor 25 is reached in both');
  const peak = (s) => s.service[at25(s).id].peak;
  assert.ok(peak(a) > 0 && peak(b) > 0);
  assert.ok(peak(b) < peak(a), `express ${peak(b)} vs standard ${peak(a)}`);
  assert.equal(a.service[at25(a).id].walk, 0, 'the transfer is by lift, not stairs');
  assert.equal(b.service[at25(b).id].walk, 0);
});

test('3 stars are refused without a security office', () => {
  const s = newGame();
  s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  column(s, 'elevator', c, 1, 8); column(s, 'elevator', c + 1, 1, 8); column(s, 'elevator', c + 2, 1, 8);
  for (let f = 1; f <= 8; f++) { must(place(s, 'office', c + 3, f)); must(place(s, 'office', c + 6, f)); }
  stepTick(s, always);
  assert.ok(s.population >= STAR_POP[1], `population ${s.population}`);
  assert.equal(s.rating, 2, 'capped at 2 stars without security');
  must(place(s, 'security', c + 9, 1));
  stepTick(s, always);
  assert.ok(s.rating >= 3, `rating ${s.rating} with security`);
});

test('a locked tool cannot be placed', () => {
  const s = newGame(); s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  assert.ok(UNLOCK_AT.express > s.rating);
  const r = place(s, 'express', c, 1);
  assert.equal(r.ok, false); assert.equal(r.reason, `Unlocks at ${UNLOCK_AT.express} stars`);
  assert.equal(place(s, 'security', c, 1).ok, false);
  s.rating = UNLOCK_AT.express;
  must(place(s, 'express', c, 1));
  assert.equal(place(s, 'lobby', LOBBY_LEFT, 2).ok, false, 'floor 2 is no lobby floor');
});

test('a flat sale credits its price once', () => {
  const s = newGame();
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  const flat = must(place(s, 'flat', LOBBY_LEFT, 2)).structure;
  const before = s.cash;
  let r = stepTick(s, always);
  assert.equal(r.income, TYPES.flat.price);
  assert.equal(s.cash, before + TYPES.flat.price - s.power.bill);
  assert.equal(flat.sold, true);
  r = stepTick(s, always);
  assert.equal(r.income, 0, 'no hourly rent after the sale');
  flat.occupied = false;             // the owner leaves
  r = stepTick(s, always);
  assert.equal(flat.occupied, true); assert.equal(r.income, 0, 'the resale goes to the old owner');
  // Rent level scales the take and shifts the happiness target.
  const s2 = newGame();
  must(place(s2, 'stairs', LOBBY_LEFT - 1, 1));
  const office = must(place(s2, 'office', LOBBY_LEFT, 2)).structure;
  must(cycleRent(s2, office.id));
  assert.equal(office.rentLevel, 'high');
  assert.equal(stepTick(s2, always).income, Math.round(TYPES.office.rent * RENT_LEVELS.high.take));
  const blob = JSON.parse(JSON.stringify(serialize(s2)));
  assert.equal(deserialize(blob).structures.find(x => x.id === office.id).rentLevel, 'high');
  // A v2 save (no cars, sold or rentLevel) still loads with defaults.
  for (const st of blob.state.structures) { delete st.cars; delete st.sold; delete st.rentLevel; }
  blob.version = 2;
  const v2 = deserialize(blob);
  assert.ok(v2 && v2.structures.every(x => x.cars === 0 && x.sold === false && x.rentLevel === 'normal'));
});

// Sprint 3: people you can see. A seeded rng (mulberry32) keeps agent runs repeatable.
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Offices on floors 1..14 beside a two-car shaft, with flats on their far side.
function mixedTower() {
  const s = newGame(); s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  for (let f = 1; f <= 14; f++) { must(place(s, 'elevator', c, f)); must(place(s, 'office', c + 1, f)); must(place(s, 'flat', c + 4, f)); }
  must(addCar(s, c, 3));
  return s;
}
// Rider-weighted G-02 wait vs the agent model's (WAIT_PER_HOUR x mean queue hours)
// over one weekday, after a warm-up day so the tower is let.
function weekdayWaits(s, seed) {
  const rng = seeded(seed);
  for (let i = 0; i < HOURS_PER_DAY; i++) stepHour(s, rng);
  s.transit.stats = { trips: 0, wait: 0, gaveUp: 0 };
  let num = 0, den = 0;
  for (let i = 0; i < HOURS_PER_DAY; i++) {
    const h = hourOf(s.tick), we = isWeekend(s.tick);
    const sv = liftService(s, reachable(s), h, we);
    for (const u of s.structures) {
      if (!sv[u.id] || !u.occupied || u.floor === 1 || !TYPES[u.type].people) continue;
      const riders = TYPES[u.type].people * demandAt(u.type, h, we);
      num += riders * sv[u.id].wait; den += riders;
    }
    stepHour(s, rng);
  }
  const st = s.transit.stats;
  return { oracle: num / den, agent: WAIT_PER_HOUR * st.wait / st.trips, trips: st.trips };
}

test('agent-model weekday wait is within 25% of the G-02 estimate on three towers', () => {
  for (const [name, build] of [['one shaft', () => officeTower(1)], ['two shafts', () => officeTower(2)], ['mixed, two cars', mixedTower]]) {
    const r = weekdayWaits(build(), 1);
    assert.ok(r.trips > 100, `${name}: ${r.trips} trips`);
    const ratio = r.agent / r.oracle;
    assert.ok(ratio > 0.75 && ratio < 1.25, `${name}: agent ${r.agent.toFixed(3)} vs G-02 ${r.oracle.toFixed(3)}`);
  }
});

test('people in transit never exceed the population', () => {
  const s = mixedTower();
  const rng = seeded(5);
  let peak = 0;
  for (let h = 0; h < 2 * HOURS_PER_DAY; h++) {
    for (let k = 0; k < WALK_STEPS; k++) {
      stepWalkers(s, rng);
      const n = inTransit(s);
      peak = Math.max(peak, n);
      assert.ok(n <= s.population, `tick ${s.tick} step ${k}: ${n} in transit, ${s.population} people`);
    }
    stepTick(s, rng);
    assert.ok(inTransit(s) <= s.population);
  }
  assert.ok(peak > 0, 'somebody travelled');
  // Changing the shafts drops everyone in transit at once.
  s.tick = 8; stepWalkers(s, rng);
  assert.ok(inTransit(s) > 0);
  must(addCar(s, LOBBY_LEFT + START_LOBBY_WIDTH, 1));
  assert.equal(inTransit(s), 0, 'a new car rebuilds the shaft and clears its queue');
});

// A 30-floor tower: shafts 1..16 in two columns, 16..30 in two more, every
// other cell filled with offices, flats or slabs.
function tallTower() {
  const s = newGame(); s.cash = 1e8;
  const lay = (type, col, f) => { s.rating = 5; return place(s, type, col, f).ok; };
  for (let f = 1; f <= 30; f++) {
    for (const col of [15, 24]) if (f <= 16) lay('elevator', col, f);
    for (const col of [9, 30]) if (f >= 16) lay('elevator', col, f);
    for (let col = 0; col < GRID_WIDTH; col++) if (!lay('office', col, f) && !lay('flat', col, f)) lay('floor', col, f);
  }
  return s;
}

test('10,000 ticks of a 30-floor tower average under 5 ms per tick', () => {
  const s = tallTower();
  assert.equal(Math.max(...s.structures.map(x => x.floor)), 30);
  assert.ok(s.structures.filter(x => TYPES[x.type].kind === 'unit').length > 300);
  const rng = seeded(3);
  const t0 = performance.now();
  for (let i = 0; i < 10000; i++) {
    stepHour(s, rng);
    if (inTransit(s) > s.population) assert.fail(`tick ${i}: transit above population`);
  }
  const ms = (performance.now() - t0) / 10000;
  console.log(`       (${ms.toFixed(2)} ms per tick, ${s.population} people)`);
  assert.ok(ms < 5, `${ms.toFixed(2)} ms per tick`);
});

test('queues form at the lift door at 08:00 and clear at night', () => {
  const s = officeTower(1);
  stepTick(s, always);                         // everyone moves in
  s.tick = 8;                                  // Mon 08:00
  stepWalkers(s, always);
  const sh = s.transit.shafts[0];
  assert.ok(sh.queue.length >= 30, `queue ${sh.queue.length}`);
  assert.ok(sh.queue.every(w => w.legs[w.leg][1] === 1), 'offices ride in from the lobby');
  assert.ok(sh.cars[0].n > 0 && sh.cars[0].at === 1 && sh.cars[0].to > 1, 'the car leaves the lobby loaded');
  for (let k = 1; k < WALK_STEPS; k++) stepWalkers(s, always);
  assert.ok(s.transit.stats.gaveUp > 0, 'an overloaded shaft makes people give up');
  stepTick(s, always);
  s.tick = 3; s.transit.spawned = -1;          // 03:00
  for (let k = 0; k < WALK_STEPS; k++) stepWalkers(s, always);
  assert.equal(sh.queue.length, 0, 'night queue clears within the hour');
});

test('stress rises with the wait and changes the walker colour', () => {
  const s = officeTower(1);
  stepTick(s, always);
  s.tick = 8;
  stepWalkers(s, always);
  const back = s.transit.shafts[0].queue.at(-1);       // last in line
  assert.equal(stressBand(stressOf(s, back)), 'calm');
  const pal = { warn: '#a04f04', danger: '#b4350a' };
  assert.equal(stressColour('calm', pal, '#e76f51'), '#e76f51');
  let k = 1;
  while (stressBand(stressOf(s, back)) === 'calm') { stepWalkers(s, always); k++; }
  assert.equal(stressBand(stressOf(s, back)), 'tense');
  assert.equal(stressColour('tense', pal, '#e76f51'), pal.warn);
  while (stressBand(stressOf(s, back)) === 'tense') { stepWalkers(s, always); k++; }
  assert.equal(stressBand(stressOf(s, back)), 'stressed');
  assert.equal(stressColour('stressed', pal, '#e76f51'), pal.danger);
  assert.ok(k < GIVE_UP_HOURS * WALK_STEPS, 'stressed before giving up');
});

test('a food court earns from nearby diners at lunch, not at night', () => {
  const s = officeTower(1);
  must(place(s, 'elevator', LOBBY_LEFT + START_LOBBY_WIDTH, 12));
  const food = must(place(s, 'food', LOBBY_LEFT + START_LOBBY_WIDTH + 1, 12)).structure;
  stepTick(s, always);
  s.tick = 12; stepTick(s, always);
  const diners = s.diners[food.id];
  assert.ok(diners > 0, 'lunch crowd');
  assert.equal(takeOf(s, food), diners * FOOD_PER_DINER);
  const near = s.structures.filter(x => x.type === 'office' && x.occupied && Math.abs(x.floor - 12) <= 5).length;
  assert.equal(diners, Math.round(near * TYPES.office.people * MEALS[12]));
  assert.ok(s.quarter.income.food > 0);
  s.tick = 3; stepTick(s, always);
  assert.equal(s.diners[food.id] || 0, 0);
});

test('a flat beside a lift is noisy and an escalator eases the climb', () => {
  const s = newGame(); s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  must(place(s, 'elevator', c, 1));
  const loud = must(place(s, 'flat', c + 1, 1)).structure;      // beside the shaft
  const quiet = must(place(s, 'flat', c + 3, 1)).structure;     // beside the loud flat only
  assert.ok(s.noisy.has(loud.id) && !s.noisy.has(quiet.id));
  // Stairs-only floor 2 vs the same floor reached by escalator.
  const a = newGame(); must(place(a, 'stairs', LOBBY_LEFT - 1, 1));
  const ua = must(place(a, 'office', LOBBY_LEFT, 2)).structure;
  const b = newGame(); b.cash = 1e6; must(place(b, 'escalator', LOBBY_LEFT - 2, 1));
  const ub = must(place(b, 'office', LOBBY_LEFT, 2)).structure;
  assert.equal(liftService(a, reachable(a), 8, false)[ua.id].walk, 1);
  assert.equal(liftService(b, reachable(b), 8, false)[ub.id].walk, ESCALATOR_WALK);
  // Noise costs happiness: the loud flat settles NOISE_PENALTY lower.
  for (let i = 0; i < 60; i++) stepTick(s, always);
  assert.ok(loud.happy < quiet.happy - NOISE_PENALTY / 2, `${loud.happy} vs ${quiet.happy}`);
});

test('a closed stop is skipped, and slabs are built over', () => {
  const s = newGame(); s.cash = 1e6;
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  for (let f = 1; f <= 3; f++) { must(place(s, 'elevator', c, f)); must(place(s, 'office', c + 1, f)); }
  const o2 = s.structures.find(x => x.type === 'office' && x.floor === 2);
  assert.equal(toggleStop(s, c, 1).ok, false, 'the bottom stop stays open');
  must(toggleStop(s, c, 2));
  assert.deepEqual(shaftsOf(s)[0].closed, [2]);
  assert.equal(reachable(s).has(o2.id), false, 'floor 2 is passed by');
  assert.ok(reachable(s).has(s.structures.find(x => x.type === 'office' && x.floor === 3).id));
  // The closed stop survives a save, and a v3 save loads with every stop open.
  const blob = JSON.parse(JSON.stringify(serialize(s)));
  assert.equal(blob.version, SAVE_VERSION);
  assert.equal(deserialize(blob).structures.find(x => x.type === 'elevator' && x.floor === 2).closed, true);
  for (const st of blob.state.structures) delete st.closed;
  blob.version = 3;
  assert.ok(deserialize(blob).structures.every(x => x.closed === false));
  must(toggleStop(s, c, 2));
  assert.ok(reachable(s).has(o2.id));
  // Slabs: one hangs beside the top office, a flat is then built over it.
  const slab = must(place(s, 'floor', c + 4, 3)).structure;
  must(place(s, 'floor', c + 5, 3));
  assert.equal(place(s, 'floor', c + 8, 3).ok, false, 'nothing beside or below');
  assert.equal(place(s, 'flat', c + 6, 3).ok, false, 'a unit still needs support');
  const cash = s.cash;
  const flat = must(place(s, 'flat', c + 4, 3)).structure;
  assert.equal(s.cash, cash - TYPES.flat.cost);
  assert.ok(!s.structures.includes(slab) && s.structures.includes(flat), 'the slab was built over');
  assert.equal(s.structures.filter(x => x.type === 'floor').length, 0);
  assert.ok(reachable(s).has(flat.id), 'the flat is on the office corridor');
});

// Sprint 4: hotels, housekeeping, the basement, halls and the top star gates.
const RIGHT = LOBBY_LEFT + START_LOBBY_WIDTH;   // first column right of the lobby

test('a hotel room checks in at 18-22, checks out at 07-10 and is dirty after checkout', () => {
  const s = newGame(); s.cash = 1e6;
  const room = put(s, 'hotel', RIGHT, 1).structure;            // beside the lobby
  const ins = [], outs = [];
  for (let i = 0; i < 2 * HOURS_PER_DAY; i++) {
    const h = hourOf(s.tick), was = room.occupied;
    stepTick(s, always);
    if (!was && room.occupied) ins.push(h);
    if (was && !room.occupied) outs.push(h);
  }
  assert.deepEqual(ins, [HOTEL_CHECKIN[0]], 'one check-in, at the start of the evening window');
  assert.deepEqual(outs, [HOTEL_CHECKOUT[0]], 'one checkout, at the start of the morning window');
  assert.equal(room.dirty, true, 'left dirty');
  assert.equal(s.quarter.income.hotel, nightlyOf(room), 'paid one night at checkout');
  // An rng that never fires: nobody checks in, and a guest is out by the end of the window.
  const s2 = newGame(); s2.cash = 1e6;
  const r2 = put(s2, 'hotel', RIGHT, 1).structure;
  r2.occupied = true;
  let out = -1;
  for (let i = 0; i < HOURS_PER_DAY; i++) { const h = hourOf(s2.tick); stepTick(s2, never); if (out < 0 && !r2.occupied) out = h; }
  assert.equal(out, HOTEL_CHECKOUT[1], 'forced out at the last checkout hour');
  for (let i = 0; i < HOURS_PER_DAY; i++) stepTick(s2, never);
  assert.equal(r2.occupied, false);
});

test('with no housekeeping a dirty room stays unlettable for 24 ticks', () => {
  const s = newGame(); s.cash = 1e6;
  const room = put(s, 'hotel', RIGHT, 1).structure;
  room.dirty = true;
  s.tick = HOTEL_CHECKIN[0] - 2;                               // the window opens during the run
  for (let i = 0; i < HOURS_PER_DAY; i++) {
    stepTick(s, always);
    assert.equal(room.occupied, false, `let at tick ${i}`);
    assert.equal(room.dirty, true, `cleaned at tick ${i}`);
  }
  // A housekeeping office on the same floor cleans it on the next tick; guests follow in the window.
  put(s, 'housekeeping', RIGHT + 2, 1);
  assert.equal(s.cleaners.get(room.id).guestLift, false);
  stepTick(s, always);
  assert.equal(room.dirty, false, 'cleaned');
  while (hourOf(s.tick) !== HOTEL_CHECKIN[0]) stepTick(s, always);
  stepTick(s, always);
  assert.equal(room.occupied, true, 'let again');
});

test('a service lift keeps housekeeping out of the guest lifts', () => {
  const s = newGame(); s.cash = 1e6;
  for (let f = 1; f <= 3; f++) put(s, 'elevator', RIGHT, f);
  put(s, 'housekeeping', RIGHT + 1, 1);
  put(s, 'hotel', RIGHT + 1, 2);
  const room = put(s, 'hotel', RIGHT + 1, 3).structure;
  assert.equal(s.cleaners.get(room.id).guestLift, true, 'staff ride the guest lift');
  for (let f = 1; f <= 3; f++) put(s, 'servicelift', RIGHT + 3, f);
  assert.equal(s.cleaners.get(room.id).guestLift, false, 'staff take the service lift');
  assert.equal(guestShafts(s).length, 1, 'guests never ride the service lift');
  // A room reached only by the service lift has no guest path.
  const far = newGame(); far.cash = 1e6;
  for (let f = 1; f <= 2; f++) put(far, 'servicelift', RIGHT, f);
  put(far, 'floor', RIGHT + 1, 1); put(far, 'floor', RIGHT + 2, 1);   // slabs to stand on
  const cut = put(far, 'hotel', RIGHT + 1, 2).structure;
  assert.equal(reachable(far).has(cut.id), false);
});

test('a basement level needs the level above it dug first', () => {
  const s = newGame(); s.cash = 1e6;
  assert.equal(place(s, 'parking', RIGHT + 1, 0).reason, 'Dig this level first');
  assert.equal(dig(s, -1).ok, false, 'B2 before B1 is refused');
  assert.equal(dig(s, 1).ok, false, 'the ground floor is not dug');
  const cash = s.cash;
  must(dig(s, 0));
  assert.equal(s.cash, cash - DIG_COST);
  assert.equal(dig(s, 0).ok, false, 'already dug');
  assert.equal(place(s, 'parking', RIGHT + 1, -1).ok, false, 'B2 is not dug yet');
  must(dig(s, -1));
  for (let f = 1; f >= -1; f--) must(place(s, 'elevator', RIGHT, f));    // a lift down from the lobby
  const park = must(place(s, 'parking', RIGHT + 1, -1)).structure;
  const shop = must(place(s, 'shop', RIGHT + 1, 0)).structure;
  assert.ok(reachable(s).has(park.id) && reachable(s).has(shop.id), 'the lift reaches the basement');
  assert.equal(s.service[shop.id].walk, 0, 'riders board the basement lift at the ground floor');
  assert.match(place(s, 'office', RIGHT + 5, 0).reason, /underground/);
  assert.match(place(s, 'parking', LOBBY_LEFT - 4, 1).reason, /basement/);
  must(demolish(s, shop.id));                                  // nothing on floor 1 rests on B1
  for (let f = -2; f > LOWEST_FLOOR; f--) must(dig(s, f));
  must(dig(s, LOWEST_FLOOR));
  assert.equal(dig(s, LOWEST_FLOOR - 1).ok, false, 'no deeper than the plot');
  // Stairs down: one floor walked.
  const b = newGame(); b.cash = 1e6; must(dig(b, 0));
  must(place(b, 'stairs', LOBBY_LEFT - 1, 0));                 // cells B1 and floor 1, beside the lobby
  const low = must(place(b, 'shop', LOBBY_LEFT - 3, 0)).structure;
  assert.equal(liftService(b, reachable(b), 8, false)[low.id].walk, 1);
});

test('5 stars are refused without the transit station, 4 without a clinic and plant room', () => {
  const all = new Set(Object.values(STAR_REQUIRES).flat());
  assert.equal(computeRating(STAR_POP[3], 0, 0, all), 5);
  const noTransit = new Set([...all].filter(x => x !== 'transit'));
  assert.equal(computeRating(STAR_POP[3], 0, 0, noTransit), 4);
  const noPlant = new Set([...noTransit].filter(x => x !== 'plant'));
  assert.equal(computeRating(STAR_POP[3], 0, 0, noPlant), 3);
  assert.ok(UNLOCK_AT.transit > UNLOCK_AT.clinic);
  const s = newGame(); s.cash = 1e6; must(dig(s, 0));
  assert.match(place(s, 'transit', RIGHT, 0).reason, /Unlocks at/);
  must(place(s, 'stairs', LOBBY_LEFT - 1, 0));
  const st = put(s, 'transit', LOBBY_LEFT - 7, 0).structure;
  assert.ok(s.facilities.has('transit') && reachable(s).has(st.id));
  assert.equal(s.visitors, SHOP_WALKINS + 30, 'the station brings visitors');
});

test('car parks, clinics and plant rooms add happiness; a hall pays per event', () => {
  const s = officeTower(1); must(dig(s, 0));
  must(place(s, 'elevator', RIGHT, 0));
  stepTick(s, always);
  const office = upperOffices(s)[0];
  put(s, 'parking', RIGHT + 1, 0);
  put(s, 'clinic', LOBBY_LEFT - 2, 1);
  assert.deepEqual(s.perks.get(office.id), ['parking', 'clinic']);
  const lets = s.structures.filter(x => x.type === 'office' && x.occupied).length;
  const parked = s.structures.filter(x => (s.perks.get(x.id) || []).includes('parking')).length;
  assert.equal(parked, Math.min(lets, TYPES.parking.spaces), 'one space per let office while they last');
  const hall = put(s, 'hall', LOBBY_LEFT - 6, 1).structure;
  stepTick(s, always);                                         // the hall is let
  s.tick = 19; stepTick(s, always);                            // a weekday evening event
  const crowd = Math.min(HALL_SEATS, s.visitors + Math.floor(s.population * HALL_POP_SHARE));
  assert.equal(s.crowds[hall.id], crowd);
  assert.equal(takeOf(s, hall), crowd * HALL_PER_GUEST);
  s.tick = 3; stepTick(s, always);
  assert.equal(takeOf(s, hall), 0, 'no event at night');
});

test('a save with negative floors round-trips, and a v4 save loads with nothing dug', () => {
  const s = newGame(); s.cash = 1e6;
  for (let f = 0; f >= -2; f--) must(dig(s, f));
  for (let f = 1; f >= -2; f--) must(place(s, 'elevator', RIGHT, f));
  must(place(s, 'parking', RIGHT + 1, -2));
  must(place(s, 'shop', RIGHT + 1, -1));
  const room = put(s, 'hotel', LOBBY_LEFT - 2, 1).structure;
  room.dirty = true;
  stepTick(s, always);
  const blob = JSON.parse(JSON.stringify(serialize(s)));
  assert.equal(blob.version, SAVE_VERSION);
  const back = deserialize(blob);
  assert.ok(back, 'loads');
  assert.equal(back.dug, 3);
  assert.deepEqual(back.structures, s.structures);
  assert.ok(back.structures.some(x => x.floor === -2 && x.type === 'parking'));
  assert.deepEqual(back.service, s.service, 'derived service recomputed');
  stepTick(s, always); stepTick(back, always);
  assert.equal(back.cash, s.cash, 'keeps simulating identically');
  // A save that claims less digging than its structures need is not ours.
  assert.equal(deserialize({ ...blob, state: { ...blob.state, dug: 1 } }), null);
  // v4: no dug field, no dirty rooms.
  const v4 = JSON.parse(JSON.stringify(serialize(newGame())));
  v4.version = 4; delete v4.state.dug;
  for (const st of v4.state.structures) delete st.dirty;
  const old = deserialize(v4);
  assert.ok(old && old.dug === 0 && old.structures.every(x => x.dirty === false));
});

// Sprint 5a: your tower.
test('5a: the business follows (id, tenant), 200 shops give 6+ businesses, and a refill raises tenant', () => {
  const a = { id: 42, type: 'shop', tenant: 3 };
  assert.equal(tenantOf(a), tenantOf({ ...a }), 'stable for the same id and tenant');
  assert.equal(nameOf(a), nameOf({ ...a }));
  const seen = new Set();
  for (let id = 1; id <= 200; id++) seen.add(tenantOf({ id, type: 'shop', tenant: 1 }).id);
  assert.ok(seen.size >= 6, `${seen.size} businesses`);
  assert.equal(tenantOf({ id: 1, type: 'stairs', tenant: 0 }), null, 'service and transport keep one look');
  const s = newGame();
  const stairs = must(place(s, 'stairs', LOBBY_LEFT - 1, 1)).structure;
  const office = must(place(s, 'office', LOBBY_LEFT, 2)).structure;
  assert.equal(office.tenant, 0);
  stepTick(s, always);
  assert.equal(office.tenant, 1, 'the first tenant moves in');
  must(renameUnit(s, office.id, '  Yen\'s \n  Kitchen  '));
  assert.equal(office.name, "Yen's Kitchen", 'trimmed, whitespace collapsed, control characters gone');
  assert.equal(nameOf(office), "Yen's Kitchen");
  s.structures = s.structures.filter(x => x !== stairs);     // cut off: the tenant walks out
  stepTick(s, never);
  assert.equal(office.occupied, false);
  assert.equal(office.name, null, 'the custom name leaves with its tenant');
  s.structures.push(stairs);
  stepTick(s, always);
  assert.equal(office.tenant, 2, 'a refill raises tenant');
  assert.equal(cleanName('x'.repeat(40)).length, NAME_MAX);
  assert.equal(cleanName('   '), null, 'empty brings back the generated name');
  assert.equal(cleanName(7), null);
});

test('5a: a rename survives the JSON round trip; bad names load as null; a v5 save loads with tenant 0', () => {
  const s = newGame();
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  const shop = must(place(s, 'shop', LOBBY_LEFT, 2)).structure;
  stepTick(s, always);
  must(renameUnit(s, shop.id, "Yen's Kitchen"));
  const blob = JSON.parse(JSON.stringify(serialize(s)));
  assert.equal(blob.version, SAVE_VERSION);
  const back = deserialize(blob);
  const got = back.structures.find(x => x.id === shop.id);
  assert.equal(got.name, "Yen's Kitchen");
  assert.equal(got.tenant, 1);
  assert.equal(nameOf(got), nameOf(shop));
  const bad = (name) => {
    const b = JSON.parse(JSON.stringify(blob));
    b.state.structures.find(x => x.id === shop.id).name = name;
    return deserialize(b).structures.find(x => x.id === shop.id).name;
  };
  assert.equal(bad('x'.repeat(NAME_MAX + 1)), null, 'over 24 characters');
  assert.equal(bad({ html: '<b>' }), null, 'not a string');
  assert.equal(bad(12), null);
  const v5 = JSON.parse(JSON.stringify(blob));
  v5.version = 5;
  for (const st of v5.state.structures) { delete st.tenant; delete st.name; }
  const old = deserialize(v5);
  assert.ok(old && old.structures.every(x => x.tenant === 0 && x.name === null));
  const neg = JSON.parse(JSON.stringify(blob));
  neg.state.structures[0].tenant = -3;
  assert.equal(deserialize(neg).structures[0].tenant, 0);
});

test('5a: refunds count extra cars, a sold flat refunds 0, shafts come down from an end, previewDemolish lists the cut', () => {
  const s = newGame(); s.cash = 1e6;
  for (let f = 1; f <= 3; f++) must(place(s, 'elevator', RIGHT, f));
  for (const fl of [1, 2]) for (let c = RIGHT + 1; c <= RIGHT + 3; c++) must(place(s, 'floor', c, fl));   // slabs to stand on
  const top = structureAt(s, RIGHT, 3);
  must(addCar(s, RIGHT, 3)); must(addCar(s, RIGHT, 3));
  const office = must(place(s, 'office', RIGHT + 1, 3)).structure;   // its only path is the lift
  assert.equal(demolish(s, structureAt(s, RIGHT, 2).id).ok, false, 'the middle of a shaft above ground');
  const pre = previewDemolish(s, top.id);
  assert.equal(pre.ok, true);
  assert.deepEqual(pre.cut, [office.id], 'the office loses its path');
  const expected = Math.round((TYPES.elevator.cost + 2 * LIFT_CAR_COST) * REFUND_RATIO);
  assert.equal(pre.refund, expected);
  const n = s.structures.length, cash = s.cash;
  assert.equal(s.structures.length, n, 'a preview changes nothing');
  assert.equal(must(demolish(s, top.id)).refund, expected);
  assert.equal(s.cash, cash + expected);
  // A sold flat refunds $0; an unsold one half.
  const f = newGame();
  must(place(f, 'stairs', LOBBY_LEFT - 1, 1));
  const flat = must(place(f, 'flat', LOBBY_LEFT, 2)).structure;
  assert.equal(previewDemolish(f, flat.id).refund, TYPES.flat.cost * REFUND_RATIO);
  stepTick(f, always);
  assert.equal(flat.sold, true);
  const p = previewDemolish(f, flat.id);
  assert.equal(p.refund, 0);
  assert.equal(p.evicted, TYPES.flat.people);
  const c0 = f.cash;
  assert.equal(must(demolish(f, flat.id)).evicted, TYPES.flat.people);
  assert.equal(f.cash, c0, 'no refund for a sold flat');
  assert.equal(f.quarter.left, 0, 'demolish evictions are not "Moved out"');
  // Basement: the middle cell of a B3-B1 shaft is refused, its ends are not.
  const b = newGame(); b.cash = 1e6;
  must(dig(b, 0)); must(dig(b, -1)); must(dig(b, -2));
  for (let fl = 0; fl >= -2; fl--) must(place(b, 'elevator', RIGHT, fl));
  const mid = structureAt(b, RIGHT, -1);
  assert.equal(previewDemolish(b, mid.id).reason, 'Take a shaft down from its top or bottom');
  assert.equal(demolish(b, mid.id).ok, false);
  must(demolish(b, structureAt(b, RIGHT, -2).id));
  must(demolish(b, mid.id));
  assert.equal(b.dug, 3, 'dug levels stay dug');
});

test('5a: three save slots stay isolated, the old key moves to slot 1 once, Delete clears only its slot', () => {
  const g = globalThis;
  const orig = Object.getOwnPropertyDescriptor(g, 'localStorage');
  const mem = new Map();
  Object.defineProperty(g, 'localStorage', { configurable: true, writable: true,
    value: { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) } });
  try {
    const legacy = newGame(); legacy.cash = 4321;
    mem.set('skyrise.save', JSON.stringify(serialize(legacy)));
    assert.equal(activeSlot(), 1);
    assert.equal(loadGame().cash, 4321, 'the old autosave appears in slot 1');
    assert.equal(mem.has('skyrise.save'), false, 'and the old key is gone');
    mem.set('skyrise.save', JSON.stringify(serialize(newGame())));   // an old tab writes it again
    assert.equal(loadGame(1).cash, 4321, 'slot 1 is never overwritten by a second move');
    const two = newGame(); two.cash = 2222;
    const three = newGame(); three.cash = 3333;
    assert.equal(saveGame(two, 2), true);
    assert.equal(saveGame(three, 3), true);
    assert.deepEqual([1, 2, 3].map(n => loadGame(n).cash), [4321, 2222, 3333]);
    setActiveSlot(2);
    assert.equal(activeSlot(), 2);
    two.cash = 2500; saveGame(two);
    assert.deepEqual([1, 2, 3].map(n => loadGame(n).cash), [4321, 2500, 3333], 'autosave writes only the active slot');
    assert.equal(slotInfo(3).cash, 3333);
    assert.equal(slotInfo(3).rating, 1);
    clearGame(3);
    assert.equal(loadGame(3), null);
    assert.equal(slotInfo(3), null);
    assert.deepEqual([1, 2].map(n => loadGame(n).cash), [4321, 2500], 'Delete clears only its slot');
    setActiveSlot(9);
    assert.equal(activeSlot(), 2, 'an out-of-range slot is ignored');
  } finally {
    if (orig) Object.defineProperty(g, 'localStorage', orig); else delete g.localStorage;
  }
});

test('5a: an exported tower imports back; garbage imports return null', () => {
  const s = newGame();
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  must(place(s, 'office', LOBBY_LEFT, 2));
  stepTick(s, always); stepTick(s, always);
  const back = importTower(exportTower(s));
  assert.equal(back.tick, s.tick);
  assert.equal(back.cash, s.cash);
  assert.deepEqual(back.structures, s.structures);
  for (const junk of ['', 'not json', '{}', '[]', 'null', '{"version":6,"state":{"cash":1}}', JSON.stringify({ version: 6, state: { cash: 1, tick: 0, nextId: 2, structures: [{ id: 1, type: 'lobby', col: 0, floor: -9 }] } })]) {
    assert.equal(importTower(junk), null, junk);
  }
});

test('5a: guideGoals(newGame()) is all false and each goal turns true once met; starNeeds lists what is missing', () => {
  const s = newGame(); s.cash = 1e6;
  assert.deepEqual(guideGoals(s), [false, false, false]);
  must(place(s, 'elevator', RIGHT, 1));
  assert.deepEqual(guideGoals(s), [false, false, false], 'one cell serves no upper floor');
  must(place(s, 'elevator', RIGHT, 2));
  assert.deepEqual(guideGoals(s), [true, false, false]);
  const offices = [];
  for (let c = RIGHT + 1; c <= RIGHT + GUIDE_OFFICES * 3; c++) must(place(s, 'floor', c, 1));
  for (let i = 0; i < GUIDE_OFFICES; i++) offices.push(must(place(s, 'office', RIGHT + 1 + i * 3, 2)).structure);
  for (const o of offices) o.occupied = true;
  assert.deepEqual(guideGoals(s), [true, true, false]);
  offices[0].happy = HAPPY_GOOD;
  assert.deepEqual(guideGoals(s), [true, true, true]);
  const fresh = starNeeds(newGame());
  assert.equal(fresh.next, 2);
  assert.deepEqual(fresh.needs.filter(n => !n.met).map(n => n.id), ['pop']);
  const three = newGame(); three.rating = 2; three.population = 999;
  const need3 = starNeeds(three);
  assert.equal(need3.next, 3);
  assert.deepEqual(need3.needs.filter(n => !n.met).map(n => n.id), ['security'], 'security is missing for 3 stars');
});

test('5b: a draft is not in state until the second tap; invalid and tool changes clear it; a shaft extends on one tap', () => {
  const s = newGame();
  // .state only: serialize() stamps savedAt with Date.now(), which made this flaky (Sprint 7).
  const before = JSON.stringify(serialize(s).state);
  const n0 = s.structures.length;
  // First tap: a draft, and the state is untouched.
  let d = draftTap(s, null, 'office', LOBBY_LEFT, 2);
  assert.equal(d.place, false);
  assert.deepEqual(d.draft, { tool: 'office', col: LOBBY_LEFT, floor: 2, cost: TYPES.office.cost });
  assert.equal(JSON.stringify(serialize(s).state), before, 'a draft writes nothing');
  assert.equal(s.cash, START_CASH);
  // Another cell moves the draft; still nothing written.
  d = draftTap(s, d.draft, 'office', LOBBY_LEFT + 1, 2);
  assert.equal(d.place, false);
  assert.equal(d.draft.col, LOBBY_LEFT + 1);
  assert.equal(s.structures.length, n0);
  // Second tap on the same cell: place.
  const again = draftTap(s, d.draft, 'office', LOBBY_LEFT + 1, 2);
  assert.equal(again.place, true);
  assert.equal(again.draft, null);
  must(place(s, 'office', LOBBY_LEFT + 1, 2));
  assert.equal(s.structures.length, n0 + 1);
  // Invalid tap clears the draft and gives the canPlace reason.
  const held = draftTap(s, null, 'shop', LOBBY_LEFT + 4, 2).draft;
  assert.ok(held);
  const bad = draftTap(s, held, 'shop', LOBBY_LEFT, 9);
  assert.equal(bad.place, false);
  assert.equal(bad.draft, null);
  assert.equal(bad.reason, 'Needs a floor beneath it');
  // A different tool on the drafted cell is a fresh draft, never a placement.
  const swap = draftTap(s, held, 'flat', LOBBY_LEFT + 4, 2);
  assert.equal(swap.place, false);
  assert.equal(swap.draft.tool, 'flat');
  // Lift: the first cell of a new shaft drafts; a cell that extends it builds at once.
  const c = LOBBY_LEFT + START_LOBBY_WIDTH;
  assert.equal(draftTap(s, null, 'elevator', c, 1).place, false);
  must(place(s, 'elevator', c, 1));
  const ext = draftTap(s, null, 'elevator', c, 2);
  assert.equal(ext.place, true);
  assert.equal(draftTap(s, null, 'express', c, 2).place, false, 'another lift type does not extend it');
});

test('5b: the toolbar collapse preference round-trips per device and never enters a tower file', () => {
  const g = globalThis;
  const orig = Object.getOwnPropertyDescriptor(g, 'localStorage');
  const mem = new Map();
  Object.defineProperty(g, 'localStorage', { configurable: true, writable: true,
    value: { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) } });
  try {
    assert.equal(loadToolbar(), null, 'never set');
    saveToolbar(true);
    assert.equal(mem.get('skyrise.toolbar'), 'collapsed');
    assert.equal(loadToolbar(), true);
    saveToolbar(false);
    assert.equal(loadToolbar(), false);
    mem.set('skyrise.toolbar', 'junk');
    assert.equal(loadToolbar(), null, 'an unknown value is ignored');
    saveGame(newGame(), 1);
    assert.equal(mem.get('skyrise.save.1').includes('toolbar'), false, 'not in the tower save');
  } finally {
    if (orig) Object.defineProperty(g, 'localStorage', orig); else delete g.localStorage;
  }
  // Defaults: a first run starts open; a returning player under 400 px starts collapsed; a stored choice wins.
  assert.equal(toolbarCollapsed(null, true, 360), false);
  assert.equal(toolbarCollapsed(null, false, 360), true);
  assert.equal(toolbarCollapsed(null, false, 800), false);
  assert.equal(toolbarCollapsed(false, false, 360), false);
  assert.equal(toolbarCollapsed(true, true, 1200), true);
  assert.equal(toolsPerRow(344), 5, 'five per row on a 360 px phone');
  assert.ok(toolsPerRow(1200) > 5);
});

test('5b: weatherAt is stable, constant within a block, follows the weights, fogs only 04-10 and snows only at Christmas', () => {
  for (let tick = 0; tick < 2000; tick += 7) assert.equal(weatherAt(tick, []), weatherAt(tick, []), 'stable');
  for (let b = 0; b < 2000; b++) {
    const start = b * WEATHER_BLOCK_HOURS + WEATHER_BLOCK_START;
    const w = weatherAt(start, []);
    for (let h = 1; h < WEATHER_BLOCK_HOURS; h++) assert.equal(weatherAt(start + h, []), w, `block ${b} changes mid-block`);
  }
  const count = {};
  for (let d = 0; d < 10000; d++) { const f = frontOf(d); count[f] = (count[f] || 0) + 1; }
  for (const [k, wt] of Object.entries(WEATHER_WEIGHTS)) assert.ok(Math.abs(count[k] / 100 - wt) <= 3, `${k}: ${count[k] / 100} vs ${wt}`);
  let snowXmas = 0, rainXmas = 0;
  for (let tick = 0; tick < 24 * 3000; tick++) {
    const w = weatherAt(tick, []);
    assert.notEqual(w, 'snow', 'never snows without christmas');
    if (w === 'fog') { const h = tick % 24; assert.ok(h >= FOG_HOURS[0] && h < FOG_HOURS[1], `fog at ${h}:00`); }
    const x = weatherAt(tick, ['christmas']);
    if (x === 'snow') snowXmas++;
    if (x === 'rain') rainXmas++;
  }
  assert.ok(snowXmas > 0, 'it snows at Christmas');
  assert.equal(rainXmas, 0, 'snow replaces rain at Christmas');
});

test('5b: festivalsOn finds the festivals from the device date, and the lunar table covers 2026-2030', () => {
  const on = (y, m, d) => festivalsOn(new Date(y, m - 1, d, 12));
  assert.deepEqual(on(2026, 12, 25), ['christmas']);
  assert.deepEqual(on(2026, 12, 31), ['newyear']);
  assert.deepEqual(on(2027, 1, 1), ['newyear']);
  assert.deepEqual(on(2026, 8, 31), ['merdeka']);
  assert.deepEqual(on(2026, 9, 16), ['merdeka']);
  assert.deepEqual(on(2027, 2, 6), ['cny']);
  assert.deepEqual(on(2027, 2, 5), ['cny'], 'CNY eve');
  assert.deepEqual(on(2027, 2, 11), [], 'past day +4');
  assert.deepEqual(on(2026, 7, 3), []);
  assert.deepEqual(on(2026, 12, 19), []);
  assert.deepEqual(on(2029, 2, 15), ['cny', 'raya'], 'overlaps draw together');
  for (let y = 2026; y <= 2030; y++) for (const id of ['cny', 'raya', 'deepavali']) assert.ok(Array.isArray(LUNAR[y]?.[id]), `${id} ${y}`);
  assert.deepEqual(on(2031, 12, 25), ['christmas'], 'fixed dates keep working after the table ends');
  assert.deepEqual(PROJECTED, ['raya', 'deepavali']);
  assert.equal(fireworksNight(new Date(2026, 11, 31), ['newyear']), true);
  assert.equal(fireworksNight(new Date(2027, 1, 5), ['cny']), true, 'CNY fireworks on its eve');
  assert.equal(fireworksNight(new Date(2027, 1, 7), ['cny']), false);
  assert.equal(fireworksNight(new Date(2026, 7, 30), ['merdeka']), true);
  assert.equal(fireworksNight(new Date(2026, 7, 31), ['merdeka']), false);
});

test('5b: dev overrides parse once and ignore junk; weather and festivals never reach the save or the sim', () => {
  const o = parseOverrides('?date=2026-12-31&festival=cny,raya,bogus&weather=snow');
  assert.equal(o.date.getFullYear(), 2026); assert.equal(o.date.getMonth(), 11); assert.equal(o.date.getDate(), 31);
  assert.deepEqual(o.festivals, ['cny', 'raya']);
  assert.equal(o.weather, 'snow');
  assert.deepEqual(parseOverrides('?festival=none').festivals, []);
  assert.deepEqual(parseOverrides('?date=2026-02-31&weather=hail'), { date: null, festivals: null, weather: null });
  assert.deepEqual(parseOverrides(''), { date: null, festivals: null, weather: null });
  const s = newGame();
  must(place(s, 'office', LOBBY_LEFT, 2));
  for (let i = 0; i < 30; i++) stepTick(s, always);
  const text = JSON.stringify(serialize(s));
  assert.equal(/weather|festival/i.test(text), false, 'no weather or festival keys in the save');
  assert.equal(/seasons/.test(readFileSync(new URL('../src/sim.js', import.meta.url), 'utf8')), false, 'the sim never reads weather');
});

// ---- Sprint 5c: fires, the VIP, the landmark and the loan ----------------
assert.ok(always() > FIRE_CHANCE && never() > FIRE_CHANCE, 'the test rngs never start a fire by accident');

test('5c: a fire goes out with security in range, burns to a shell without, cannot be demolished while burning, and Repair restores it', () => {
  // Two office towers: one with a security office beside the lobby, one without.
  const build = (security) => {
    const s = officeTower(1);
    if (security) put(s, 'security', LOBBY_LEFT - 2, 1);
    stepTick(s, always);
    return s;
  };
  const a = build(true), office = upperOffices(a).at(-1);        // the top office: nothing is built on it
  assert.ok(near(a, reachable(a), 'security', office, SECURITY_RANGE));
  assert.equal(startFire(a, office.id).ok, true);
  assert.equal(startFire(a, office.id).ok, false, 'already burning');
  assert.match(canDemolish(a, office).reason, /fire/, 'a burning unit cannot be demolished');
  assert.equal(previewDemolish(a, office.id).ok, false);
  const r = stepTick(a, always);
  assert.equal(r.income, (a.structures.filter(x => x.type === 'office').length - 1) * TYPES.office.rent, 'no income while it burns');
  for (let i = 1; i < FIRE_OUT_TICKS - 1 && office.fire; i++) stepTick(a, always);
  assert.ok(office.fire > 0, 'still burning before the last tick');
  const pre = office.happy;
  stepTick(a, always);
  assert.equal(office.fire, 0, `out within ${FIRE_OUT_TICKS} ticks`);
  assert.equal(office.occupied, true, 'the tenants come back');
  assert.ok(office.happy < pre - FIRE_SCARE + 5, `scared: ${office.happy} vs ${pre}`);
  assert.equal(office.burnt, false);
  // Without security, it burns out.
  const b = build(false), victim = upperOffices(b).at(-1);
  must(startFire(b, victim.id));
  for (let i = 0; i < FIRE_BURN_TICKS && victim.fire; i++) stepTick(b, always);
  assert.equal(victim.burnt, true); assert.equal(victim.fire, 0); assert.equal(victim.occupied, false);
  stepTick(b, always);
  assert.equal(victim.occupied, false, 'a shell is never let');
  assert.equal(previewDemolish(b, victim.id).refund, 0, 'a burnt unit refunds nothing');
  const cash = b.cash;
  must(repair(b, victim.id));
  assert.equal(cash - b.cash, repairCost(victim));
  assert.equal(repairCost(victim), Math.round(TYPES.office.cost * 0.5));
  assert.equal(victim.burnt, false);
  assert.equal(repair(b, victim.id).ok, false, 'nothing left to repair');
  stepTick(b, always);
  assert.equal(victim.occupied, true, 'let again after the repair');
  // The random roll: an rng at 0 starts a fire in a tower with FIRE_MIN_UNITS let units and security unlocked.
  const c = officeTower(1); stepTick(c, always);
  assert.ok(c.structures.filter(x => x.occupied).length >= FIRE_MIN_UNITS && c.rating >= UNLOCK_AT.security);
  const rr = stepTick(c, () => 0);
  assert.ok(rr.fire && rr.fire.fire === 1 && rr.fire.occupied, 'one let unit caught fire');
  const d = newGame(); must(place(d, 'office', LOBBY_LEFT - 3, 1)); stepTick(d, () => 0);
  assert.equal(stepTick(d, () => 0).fire, null, 'no fire with security locked');
});

test('5c: the VIP reviews the best clean room; 4 stars is refused without a good review; a v6 save at 4 stars keeps them', () => {
  const s = newGame(); s.cash = 1e6;
  const room = put(s, 'hotel', RIGHT, 1).structure;
  const vipTick = (VIP_DAY - 1) * HOURS_PER_DAY + VIP_HOUR;
  s.tick = vipTick - 1; stepTick(s, never);
  assert.equal(s.vip, null, 'not yet');
  room.happy = HAPPY_GOOD - 5;                                     // happiness eases a little before the review
  assert.equal(stepTick(s, never).vip, 'poor');
  assert.deepEqual(s.vip, { review: 'poor', quarter: 1 });
  s.tick = QUARTER_TICKS + vipTick; room.happy = HAPPY_GOOD;
  assert.equal(stepTick(s, never).vip, 'good');
  assert.deepEqual(s.vip, { review: 'good', quarter: 2 });
  s.tick = 2 * QUARTER_TICKS + vipTick; room.happy = 100; room.dirty = true;
  assert.equal(stepTick(s, never).vip, 'poor', 'a dirty room does not count');
  // Sprint 7: no hotel room and no review to lose: the VIP does not call.
  const t = newGame(); t.tick = vipTick;
  assert.equal(stepTick(t, never).vip, null, 'no visit to a tower without rooms');
  assert.equal(t.vip, null);
  // A good review is lost when the rooms go: the VIP still calls, and finds nowhere to stay.
  t.vip = { review: 'good', quarter: 1 }; t.tick = QUARTER_TICKS + vipTick;
  assert.equal(stepTick(t, never).vip, 'poor', 'no room to stay in');
  // A tower that meets every 4-star need except the review is capped at 3.
  const four = () => {
    const f = newGame(); f.cash = 1e7;
    for (const c of [RIGHT, RIGHT + 1, RIGHT + 2]) column(f, 'elevator', c, 1, 13);
    for (let fl = 1; fl <= 13; fl++) for (const c of [RIGHT + 3, RIGHT + 6, RIGHT + 9]) put(f, 'office', c, fl);
    put(f, 'security', RIGHT + 12, 1); put(f, 'clinic', RIGHT + 14, 1); put(f, 'plant', LOBBY_LEFT - 3, 1);
    stepTick(f, always);
    return f;
  };
  const f = four();
  assert.ok(f.population >= STAR_POP[2] && f.strain <= 1, `${f.population} people, strain ${f.strain}`);
  assert.equal(f.rating, STAR_VIP - 1, 'capped without a review');
  assert.ok(starNeeds(f).needs.some(n => n.id === 'vip' && !n.met), 'the tower sheet names the review');
  f.vip = { review: 'good', quarter: 1 }; stepTick(f, always);
  assert.equal(f.rating, STAR_VIP);
  assert.ok(starNeeds(f).needs.find(n => n.id === 'vip').met);
  f.vip = { review: 'poor', quarter: 2 }; stepTick(f, always);
  assert.equal(f.rating, STAR_VIP - 1, 'a poor review loses the star');
  // Grandfathering: a v6 save of that tower (no vip field) loads at 4 stars with a good review.
  const blob = JSON.parse(JSON.stringify(serialize(f)));
  blob.version = 6; delete blob.state.vip; delete blob.state.loan; delete blob.state.wonAt; delete blob.state.over;
  for (const st of blob.state.structures) { delete st.fire; delete st.burnt; }
  const old = deserialize(blob);
  assert.equal(old.rating, STAR_VIP); assert.equal(old.vip.review, 'good');
  // The same save with a v7 header and no review loads at 3.
  const v7 = JSON.parse(JSON.stringify(serialize(f))); v7.state.vip = null;
  assert.equal(deserialize(v7).rating, STAR_VIP - 1);
  // A small v6 tower loads with no review at all.
  const small = JSON.parse(JSON.stringify(serialize(newGame()))); small.version = 6;
  assert.equal(deserialize(small).vip, null);
});

test('5c: the first quarter below $0 brings a loan, the loan takes a share of positive hours, and the second sets over', () => {
  const s = newGame();
  s.cash = -500; s.tick = QUARTER_TICKS - 1;
  const r = stepTick(s, never);
  assert.ok(r.report, 'quarter ends');
  assert.equal(r.report.borrowed, LOAN_AMOUNT);
  assert.deepEqual(s.loan, { owed: Math.round(LOAN_AMOUNT * LOAN_INTEREST) });
  assert.equal(s.cash, -500 + LOAN_AMOUNT - s.power.bill, 'the loan, less that hour\'s power bill (Sprint 14)');
  assert.equal(s.over, false);
  // A positive hour repays LOAN_REPAY_SHARE of the net.
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  must(place(s, 'office', LOBBY_LEFT, 2));
  const before = s.cash;
  const h = stepTick(s, always);
  assert.equal(h.net, TYPES.office.rent - s.power.bill, 'rent less the power bill (Sprint 14)');
  const pay = Math.round(h.net * LOAN_REPAY_SHARE);
  assert.equal(s.cash, before + h.net - pay);
  assert.equal(s.loan.owed, Math.round(LOAN_AMOUNT * LOAN_INTEREST) - pay);
  assert.equal(s.quarter.loan, pay);
  // The repaid total survives a round trip, and a paid-off loan closes.
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assert.equal(back.quarter.loan, pay); assert.deepEqual(back.loan, s.loan);
  s.loan.owed = 5; stepTick(s, always);
  assert.equal(s.loan, null, 'paid off');
  // Below $0 again with a loan open: game over, and the clock stops.
  s.loan = { owed: 1000 }; s.cash = -1e4; s.tick = 2 * QUARTER_TICKS - 1;
  const o = stepTick(s, never);
  assert.equal(s.over, true); assert.equal(o.report.over, true); assert.equal(o.report.owed, 1000 - pay);
  const tick = s.tick, cash = s.cash;
  assert.equal(stepHour(s, always).net, 0);
  assert.equal(s.tick, tick); assert.equal(s.cash, cash);
  assert.equal(deserialize(JSON.parse(JSON.stringify(serialize(s)))).over, true);
});

// A 5-star tower: 112 let offices on 16 floors around three 4-car shafts, a stair column up to
// floor 60 carrying slabs for the garden, security, clinic, plant room and a basement transit station.
test('5c: the landmark is refused below 5 stars and below floor 60; nothing builds above it; a reachable one at 5 stars crowns the tower; it stays', () => {
  const s = newGame(); s.cash = 1e8;
  assert.match(place(s, 'landmark', 3, 1).reason, /Unlocks at 5 stars/);
  must(dig(s, 0));
  put(s, 'stairs', RIGHT, 0); put(s, 'transit', RIGHT + 1, 0);    // the basement station, reached from beside the lobby
  // Two interleaved stair columns climb to floor 60 (each flight joins the next by its side).
  put(s, 'floor', 1, 1);
  for (let f = 1; f <= 59; f += 2) put(s, 'stairs', 2, f);
  for (let f = 2; f <= 58; f += 2) put(s, 'stairs', 1, f);
  column(s, 'elevator', 15, 1, 16); column(s, 'elevator', RIGHT + 1, 1, 16); column(s, 'elevator', RIGHT + 2, 1, 16);
  for (const c of [15, RIGHT + 1, RIGHT + 2]) for (let k = 0; k < 3; k++) must(addCar(s, c, 1));
  for (let f = 1; f <= 16; f++) {
    for (const c of [3, 6, 9, 12, RIGHT + 3, RIGHT + 6, RIGHT + 9]) put(s, 'office', c, f);
  }
  put(s, 'security', RIGHT + 12, 1); put(s, 'clinic', RIGHT + 14, 1); put(s, 'plant', RIGHT + 12, 2);
  for (let f = 17; f <= 59; f++) for (let c = 3; c < 15; c++) put(s, 'floor', c, f);   // slabs carry the garden
  s.rating = 5;
  assert.match(place(s, 'landmark', 3, 30).reason, /floor 60 or higher/);
  s.rating = 4;
  assert.match(place(s, 'landmark', 3, 60).reason, /Unlocks at 5 stars/);
  s.vip = { review: 'good', quarter: 1 };
  stepTick(s, always);
  assert.equal(s.rating, 5, `rating ${s.rating}: ${s.population} people, strain ${s.strain.toFixed(2)}, ${[...s.facilities]}`);
  assert.equal(s.wonAt, null);
  const before = s.cash, visitors = s.visitors, approvalBefore = s.approval;
  const lm = must(place(s, 'landmark', 3, 60)).structure;
  assert.equal(before - s.cash, TYPES.landmark.cost);
  assert.ok(reachable(s).has(lm.id), 'reached by the stairs');
  // Sprint 14: the Sky Garden lifts approval; at APPROVAL_POPULAR or more the tower draws more visitors.
  const base = shopVisitors(s.population) + TRANSIT_VISITORS_2 + LANDMARK_VISITORS;
  assert.equal(s.visitors, s.approval >= APPROVAL_POPULAR ? Math.round(base * POPULAR_VISITORS) : base);
  assert.ok(s.visitors > visitors && s.approval > approvalBefore, 'more visitors, happier neighbours');
  assert.equal(s.wonAt, s.tick, 'crowned');
  assert.match(place(s, 'landmark', 20, 60).reason, /One Sky Garden/);
  assert.match(place(s, 'floor', 5, 66).reason, /Nothing goes above/);
  assert.match(place(s, 'office', 10, 70).reason, /Nothing goes above/);
  assert.match(canDemolish(s, lm).reason, /crown/);
  assert.equal(s.structures.filter(x => x.type === 'floor' && x.floor === 60).length, 0, 'the slabs under it were built over');
  // The crown and the garden survive a round trip.
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assert.equal(back.wonAt, s.wonAt); assert.ok(back.structures.some(x => x.type === 'landmark'));
  assert.equal(place(back, 'landmark', 20, 60).ok, false);
});

test('5c: a v6 save loads with nothing burning; v7 fields round-trip and bad ones are clamped', () => {
  const v6 = { version: 6, savedAt: 0, state: { cash: 500, tick: 7, nextId: 3, dug: 0, structures: [
    { id: 1, type: 'lobby', col: LOBBY_LEFT, floor: 1, occupied: false, happy: 55, unhappy: 0, cars: 0, sold: false, rentLevel: 'normal', closed: false, dirty: false, tenant: 0, name: null },
    { id: 2, type: 'shop', col: LOBBY_LEFT - 2, floor: 1, occupied: true, happy: 70, unhappy: 0, cars: 0, sold: false, rentLevel: 'normal', closed: false, dirty: false, tenant: 1, name: 'Kedai' },
  ], quarter: { income: { office: 0, shop: 12, flat: 0, food: 0, hotel: 0, hall: 0 }, upkeep: 0, left: 0, starsAt: 1 }, lastReport: null } };
  const old = deserialize(JSON.parse(JSON.stringify(v6)));
  assert.ok(old, 'a v6 save loads');
  assert.ok(old.structures.every(x => x.fire === 0 && x.burnt === false));
  assert.equal(old.vip, null); assert.equal(old.loan, null); assert.equal(old.wonAt, null); assert.equal(old.over, false);
  assert.equal(old.quarter.loan, 0);
  assert.equal(stepTick(old, always).income, takeOf(old, old.structures[1]), 'and keeps running');
  // v7 round trip with every new field set.
  const s = newGame();
  must(place(s, 'stairs', LOBBY_LEFT - 1, 1));
  const a = must(place(s, 'office', LOBBY_LEFT, 2)).structure, b = must(place(s, 'office', LOBBY_LEFT + 3, 2)).structure;
  stepTick(s, always);
  must(startFire(s, a.id)); a.fire = 3;
  b.burnt = true; b.occupied = false;
  s.vip = { review: 'good', quarter: 2 }; s.loan = { owed: 1234 }; s.wonAt = 99;
  const blob = JSON.parse(JSON.stringify(serialize(s)));
  assert.equal(blob.version, SAVE_VERSION);
  const back = deserialize(blob);
  assert.deepEqual(back.structures, s.structures);
  assert.deepEqual(back.vip, s.vip); assert.deepEqual(back.loan, s.loan); assert.equal(back.wonAt, 99); assert.equal(back.over, false);
  // Clamps: an imported file is untrusted.
  const bad = JSON.parse(JSON.stringify(blob));
  const ba = bad.state.structures.find(x => x.id === a.id), bb = bad.state.structures.find(x => x.id === b.id);
  ba.fire = 999; bb.burnt = true; bb.occupied = true; bb.fire = 2;
  bad.state.vip = { review: 'glowing', quarter: 1 }; bad.state.loan = { owed: -5 }; bad.state.wonAt = 'yes'; bad.state.over = 'maybe';
  const c = deserialize(bad);
  assert.equal(c.structures.find(x => x.id === a.id).fire, FIRE_BURN_TICKS);
  const cb = c.structures.find(x => x.id === b.id);
  assert.equal(cb.burnt, true); assert.equal(cb.occupied, false, 'burnt forces vacant'); assert.equal(cb.fire, 0);
  assert.equal(c.vip, null); assert.equal(c.loan, null); assert.equal(c.wonAt, null); assert.equal(c.over, true);
  assert.equal(deserialize({ ...blob, version: SAVE_VERSION + 1 }), null, 'a save from a future version is refused');
});

// Sprint 6: mood indication.
test('mood: counts let units by band; burnt and vacant units are not counted', () => {
  const s = officeTower(2);
  for (let i = 0; i < HOURS_PER_DAY; i++) stepTick(s, always);
  assert.deepEqual(moodCounts(s), { good: 11, fair: 0, poor: 0 });
  const u = upperOffices(s);
  u[0].burnt = true; u[1].occupied = false;
  assert.deepEqual(moodCounts(s), { good: 9, fair: 0, poor: 0 });
});

// Sprint 6: sound and music.
test('sound: the loop follows the festival first, then the hour', () => {
  assert.equal(trackFor([], 12), 'day');
  assert.equal(trackFor([], 19), 'night');
  assert.equal(trackFor([], 5), 'night');
  assert.equal(trackFor([], 6), 'day');
  assert.equal(trackFor(['christmas'], 12), 'christmas');
  assert.equal(trackFor(['raya', 'cny'], 22), 'cny', 'the first festival in FESTIVAL_TRACK order wins');
  assert.equal(trackFor(['merdeka'], 2), 'merdeka', 'a festival beats night');
});
test('sound: every music loop has its beats in full bars', () => {
  for (const [name, t] of Object.entries(MUSIC)) {
    for (const p of t.parts) {
      const beats = p.notes.reduce((n, [, b]) => n + b, 0);
      assert.ok(Math.abs(beats - t.bars * 4) < 1e-6, `${name}/${p.voice} adds to ${beats}, want ${t.bars * 4}`);
    }
  }
});
// Sprint 8: the sound comes from free packs, built by tools/sound/build.mjs into a manifest.
const SOUND = JSON.parse(readFileSync('assets/audio/manifest.json', 'utf8'));
test('sound: every cue the game plays is in the manifest, and every file exists', () => {
  const src = readFileSync('src/main.js', 'utf8');
  const played = new Set();
  for (const m of src.matchAll(/audio\.play\(([^)]*)\)/g)) for (const q of m[1].matchAll(/(?<!=== )'([a-z-]+)'/g)) played.add(q[1]);
  assert.ok(played.size >= 15, `found ${played.size} cues in main.js`);
  for (const name of played) assert.ok(SOUND.sfx[name], `no sound for the cue '${name}'`);
  for (const files of [...Object.values(SOUND.sfx), ...Object.values(SOUND.music), ...Object.values(SOUND.amb)]) {
    for (const f of files) assert.ok(existsSync(`assets/audio/${f}`), `missing ${f}`);
  }
  for (const name of ['day', 'night', ...FESTIVAL_TRACK]) assert.ok(SOUND.music[name]?.length, `no playlist '${name}'`);
  for (const name of ['traffic', 'birds', 'crickets', 'rain']) assert.ok(SOUND.amb[name]?.length, `no ambience '${name}'`);
});
test('sound: every audio file is listed with an allowed licence (CC0 or our own)', () => {
  const files = readdirSync('assets/audio').filter(f => /\.(mp3|ogg|wav)$/.test(f));
  for (const f of files) {
    const m = SOUND.files[f];
    assert.ok(m, `${f} is not in manifest.json`);
    assert.ok(['CC0', 'original'].includes(m.licence), `${f}: licence ${m.licence}`);
    if (m.licence === 'CC0') assert.match(m.page, /^https:\/\//, `${f}: no source page`);
  }
});
test('sound: cues and ambience stay under 1 MB (music streams one track at a time)', () => {
  let eager = 0, largestTrack = 0;
  for (const [f, m] of Object.entries(SOUND.files)) {
    if (f.startsWith('music-')) largestTrack = Math.max(largestTrack, m.bytes);
    else eager += m.bytes;
  }
  assert.ok(eager < 1024 * 1024, `cues and ambience are ${(eager / 1024).toFixed(0)} KB`);
  assert.ok(largestTrack < 2.5 * 1024 * 1024, `largest track ${(largestTrack / 1024).toFixed(0)} KB`);
});
test('sound: ambience follows the hour, the weather and the tower', () => {
  const morning = ambienceMix(7, 'clear', 0), noon = ambienceMix(11, 'clear', 0), night = ambienceMix(23, 'clear', 0);
  assert.ok(morning.birds > noon.birds && noon.birds > night.birds, 'birds sing most in the morning, not at night');
  assert.ok(night.crickets > 0 && noon.crickets === 0, 'crickets at night only');
  assert.ok(morning.traffic > noon.traffic && noon.traffic > night.traffic, 'traffic peaks at rush hour, sleeps at night');
  assert.ok(ambienceMix(11, 'clear', 900).traffic > noon.traffic, 'a big tower is a busier street');
  const wet = ambienceMix(23, 'rain', 0);
  assert.ok(wet.rain > 0 && wet.crickets === 0 && ambienceMix(7, 'rain', 0).birds === 0, 'rain hushes birds and crickets');
  for (const h of [0, 6, 12, 18]) for (const v of Object.values(ambienceMix(h, 'rain', 5000))) assert.ok(v >= 0 && v <= 1, `level ${v}`);
});
test('sound: cues pan with their place on screen', () => {
  assert.equal(panFor(180, 360), 0);
  assert.ok(panFor(0, 360) < -0.7 && panFor(360, 360) > 0.7);
  assert.ok(Math.abs(panFor(-500, 360)) <= 0.8 && Math.abs(panFor(9999, 360)) <= 0.8, 'off-screen stays in range');
  assert.equal(panFor(10, 0), 0);
});

// Sprint 9: the interface art comes from free packs too, built by tools/art/build.py.
const UI = JSON.parse(readFileSync('assets/ui/manifest.json', 'utf8'));
test('art: every toolbar tool has an icon file', () => {
  for (const id of [...TOOL_ORDER, 'inspect', 'demolish']) assert.ok(existsSync(toolIcon(id)), `no icon for ${id}: ${toolIcon(id)}`);
});
test('art: every interface file is listed with an allowed licence (CC0 or our own)', () => {
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  for (const f of walk('assets/ui').map(f => f.slice('assets/ui/'.length)).filter(f => !['manifest.json', 'LICENSE.md'].includes(f))) {
    const m = UI.files[f];
    assert.ok(m, `${f} is not in assets/ui/manifest.json`);
    assert.ok(['CC0', 'original'].includes(m.licence), `${f}: licence ${m.licence}`);
  }
  let bytes = 0;
  for (const m of Object.values(UI.files)) bytes += m.bytes;
  assert.ok(bytes < 200 * 1024, `interface art is ${(bytes / 1024).toFixed(0)} KB`);
});
test('art: every glyph and image the stylesheet uses exists', () => {
  const css = readFileSync('styles.css', 'utf8');
  const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map(m => m[1]);
  assert.ok(urls.length >= 15, `found ${urls.length} urls`);
  for (const u of urls) assert.ok(existsSync(u), `styles.css points at a missing ${u}`);
});

// Sprint 11: the pace, after playtesting ("1x is super fast"): a game day takes a minute at 1x,
// a quarter seven minutes, and autosave still comes about every 30 seconds.
test('pace: a day takes a minute at 1x, a quarter seven, and autosave runs every ~30 s', () => {
  assert.equal(TICK_MS * HOURS_PER_DAY, 60000);
  assert.equal(TICK_MS * HOURS_PER_DAY * DAYS_PER_QUARTER, 420000);
  assert.ok(Math.abs(TICK_MS * AUTOSAVE_TICKS - 30000) <= 5000, `autosave every ${TICK_MS * AUTOSAVE_TICKS} ms`);
});

// Sprint 11: every picture is drawn in code or comes from a CC0 pack; nothing AI-generated remains.
test('art: no generated pictures remain, and every asset is in a manifest with an allowed licence', () => {
  assert.equal(existsSync('assets/art'), false, 'assets/art (the AI-generated pictures) is gone');
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  const lists = { 'assets/ui': UI.files, 'assets/audio': SOUND.files };
  for (const f of walk('assets')) {
    if (/\/(manifest\.json|LICENSE\.md)$/.test(f)) continue;
    const dir = Object.keys(lists).find(d => f.startsWith(d + '/'));
    assert.ok(dir, `${f} is outside assets/ui and assets/audio`);
    const m = lists[dir][f.slice(dir.length + 1)];
    assert.ok(m && ['CC0', 'original'].includes(m.licence), `${f}: ${m ? m.licence : 'not listed'}`);
  }
});
test('art: every local file index.html points at exists', () => {
  const html = readFileSync('index.html', 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  assert.ok(refs.length >= 5, `found ${refs.length}`);
  for (const r of refs) assert.ok(existsSync(r), `index.html points at a missing ${r}`);
});

// Sprint 10: life around the tower (src/life.js).
test('life: the sun rises at 06:00, peaks around midday, sets at 19:00, and is gone at night', () => {
  assert.equal(sunAt(3), null); assert.equal(sunAt(22), null);
  const rise = sunAt(6.2), noon = sunAt(12.5), set = sunAt(18.8);
  assert.ok(rise.x < 0.15 && set.x > 0.85, 'east to west across the sky');
  assert.ok(noon.y < 0.02 && rise.y > 0.85 && set.y > 0.85, 'high at noon, low at the ends');
});
test('life: street traffic follows the hour and the tower, like the traffic sound', () => {
  assert.ok(trafficLevel(8) > trafficLevel(11) && trafficLevel(11) > trafficLevel(23), 'rush > midday > night');
  assert.ok(trafficLevel(11, 900) > trafficLevel(11, 0), 'a bigger tower brings more traffic');
  for (let h = 0; h < 24; h += 0.5) {
    const v = trafficLevel(h, 5000);
    assert.ok(v >= 0 && v <= 1, `level ${v}`);
  }
  // The picture and the sound agree on when the street is busiest and quietest.
  assert.ok(ambienceMix(8, 'clear', 0).traffic > ambienceMix(11, 'clear', 0).traffic && ambienceMix(11, 'clear', 0).traffic > ambienceMix(23, 'clear', 0).traffic);
});
test('life: people get a stable look from the palettes', () => {
  for (let i = 0; i < 300; i++) {
    const l = lookFor(i);
    assert.ok(SKINS.includes(l.skin) && HAIRS.includes(l.hair) && SHIRTS10.includes(l.shirt) && typeof l.legs === 'string', `look ${i}`);
    assert.deepEqual(lookFor(i), l, 'the same seed gives the same look');
  }
  assert.ok(new Set(Array.from({ length: 50 }, (_, i) => lookFor(i).skin)).size >= 3, 'a mix of skin tones');
});

// ---- Sprint 14: attractions, and every structure's impact ------------------------------------
// A plot with everything unlocked (place() recomputes the rating, so it is pinned before each call),
// a lift from floor 1 to `top` beside the lobby, and slabs on floors 2..top to build over.
function plot14(top = 6) {
  const s = newGame(); s.cash = 1e7;
  const P = (t, c, f) => { s.rating = 5; return must(place(s, t, c, f)).structure; };
  for (let f = 1; f <= top; f++) P('elevator', LOBBY_LEFT - 1, f);
  for (let f = 2; f <= top; f++) for (let c = LOBBY_LEFT; c < LOBBY_LEFT + 18; c++) P('floor', c, f);
  return { s, P };
}
test('14: noise is heard by level and distance; offices hear half', () => {
  const { s, P } = plot14();
  P('themepark', LOBBY_LEFT + 8, 2);                              // level 3, floors 2-3, cols +8..+15
  const beside = P('flat', LOBBY_LEFT + 6, 2);                    // right beside it: 3
  const gap = P('flat', LOBBY_LEFT + 5, 3);                       // floor 3, cols +5..+6: one cell of gap: 3 - 1 = 2
  const above = P('flat', LOBBY_LEFT + 9, 4);                     // one floor above its top: 3 - 1 = 2
  const office = P('office', LOBBY_LEFT, 4);                      // five cells from the park, but right beside the lift (level 1)
  const near = P('office', LOBBY_LEFT + 4, 4);                    // one floor up, one cell of gap: 3 - 1 - 1 = 1
  assert.equal(s.noise.get(beside.id), 3);
  assert.equal(s.noise.get(gap.id), 2);
  assert.equal(s.noise.get(above.id), 2);
  assert.equal(s.noise.get(office.id), 1, 'the lift beside it, not the park');
  assert.equal(s.noise.get(near.id), 1);
  assert.equal(noisePenalty(s, beside), 3 * NOISE_PENALTY);
  assert.equal(noisePenalty(s, near), NOISE_PENALTY * 0.5, 'offices hear half');
});
test('14: power: every structure draws, the tower pays for it, and past the supply it browns out', () => {
  const { s, P } = plot14(10);
  const p0 = powerOf(s);
  assert.equal(p0.supply, GRID_SUPPLY);
  assert.equal(p0.bill, Math.round(p0.demand * POWER_PRICE));
  const units = [P('themepark', LOBBY_LEFT, 2), P('aquarium', LOBBY_LEFT, 4), P('aquarium', LOBBY_LEFT + 6, 4),
    P('cinema', LOBBY_LEFT, 5), P('cinema', LOBBY_LEFT + 4, 5), P('aquarium', LOBBY_LEFT, 6), P('aquarium', LOBBY_LEFT + 6, 6),
    P('themepark', LOBBY_LEFT, 7), P('themepark', LOBBY_LEFT + 8, 7), P('cinema', LOBBY_LEFT, 9), P('cinema', LOBBY_LEFT + 4, 9)];
  for (const u of units) u.occupied = true;
  s.rating = 5; stepTick(s, never);
  assert.ok(s.brownout && s.power.demand > s.power.supply, `demand ${s.power.demand} vs ${s.power.supply}`);
  const aq = units[1];
  const dim = takeOf(s, aq);
  // A plant room in the basement, reached by the lift, adds supply and ends the brownout.
  s.rating = 5; must(dig(s, 0));
  P('elevator', LOBBY_LEFT - 1, 0); P('plant', LOBBY_LEFT - 4, 0);
  s.rating = 5; stepTick(s, never);
  assert.equal(s.power.supply, GRID_SUPPLY + PLANT_SUPPLY);
  assert.equal(s.brownout, false);
  assert.ok(takeOf(s, aq) > dim, 'takings recover');
  assert.equal(s.quarter.power > 0, true, 'the bill is counted in the quarter');
});
test('14: approval: structures move it, objections raise prices, and attractions need a permit', () => {
  const { s, P } = plot14();
  const a0 = approvalOf(s);
  P('themepark', LOBBY_LEFT, 2);
  assert.equal(approvalOf(s), a0 + IMPACTS.themepark.approval);
  s.rating = 5; must(dig(s, 0)); P('stairs', RIGHT, 0); P('transit', RIGHT + 1, 0);
  assert.equal(approvalOf(s), a0 + IMPACTS.themepark.approval + IMPACTS.stairs.approval + IMPACTS.transit.approval);
  // Unhappy neighbours: below APPROVAL_OBJECT every build costs more; below APPROVAL_BLOCK no attraction.
  s.approval = APPROVAL_OBJECT - 1;
  assert.equal(costOf(s, 'office'), Math.round(TYPES.office.cost * OBJECTION_COST));
  s.approval = APPROVAL_BLOCK - 1; s.rating = 5;
  assert.match(canPlace14(s, 'arcade', LOBBY_LEFT + 8, 4).reason, /neighbours object/);
  assert.equal(canPlace14(s, 'office', LOBBY_LEFT + 8, 4).ok, true, 'other builds still go ahead');
  // Fires and burnt shells cost approval.
  const t = officeTower(1); const o = t.structures.find(x => x.type === 'office');
  const b0 = approvalOf(t); o.fire = 1;
  assert.equal(approvalOf(t), b0 + APPROVAL_FIRE);
  o.fire = 0; o.burnt = true;
  assert.equal(approvalOf(t), b0 + APPROVAL_BURNT);
});
test('14: fires pick risky units more often, and sprinklers halve the risk', () => {
  const { s, P } = plot14();
  const food = P('food', LOBBY_LEFT, 2), office = P('office', LOBBY_LEFT, 3);
  assert.equal(fireRiskOf(s, food, []), IMPACTS.food.fire);
  assert.equal(fireRiskOf(s, office, []), IMPACTS.office.fire);
  assert.equal(fireRiskOf(s, food, [{ floor: 2 }]), IMPACTS.food.fire * SPRINKLER_RISK);
  // Weighted pick: one of eleven let offices turned into a food court burns about three times its share.
  const t = officeTower(1);
  stepTick(t, always);                                             // everyone moves in, 2 stars: fires possible
  const lets = t.structures.filter(x => TYPES[x.type].kind === 'unit');
  lets[0].type = 'food';
  let foodFires = 0;
  const N = 300;
  for (let i = 0; i < N; i++) {
    for (const x of lets) { x.fire = 0; x.burnt = false; x.occupied = true; x.happy = 80; }
    let k = 0;
    const r = stepTick(t, () => (k++ === 0 ? 0 : (i + 0.5) / N));     // the fire roll always hits; the pick sweeps 0..1
    if (r.fire === lets[0]) foodFires++;
  }
  const share = IMPACTS.food.fire / (IMPACTS.food.fire + (lets.length - 1) * IMPACTS.office.fire);
  assert.ok(Math.abs(foodFires / N - share) < 0.02, `food court burned ${foodFires} of ${N}, expected ${(share * N).toFixed(0)}`);
});
test('14: prestige impresses the VIP, and bad press loses the review', () => {
  const { s, P } = plot14(12);
  const room = P('hotel', LOBBY_LEFT, 2);
  const aq = P('aquarium', LOBBY_LEFT, 3);
  aq.occupied = true;
  s.rating = 5; stepTick(s, never);
  assert.equal(prestigeOf(s), IMPACTS.aquarium.prestige + IMPACTS.hotel.prestige * 0);   // a vacant room shows nothing
  const vipTick = (VIP_DAY - 1) * HOURS_PER_DAY + VIP_HOUR;
  room.happy = HAPPY_GOOD - 5; room.dirty = false; s.tick = vipTick;
  assert.equal(stepTick(s, never).vip, 'good', 'a room 5 short of Good passes on the aquarium\'s prestige');
  // Nine burnt-out offices: the neighbours are furious and the press is bad.
  for (let f = 4; f <= 12; f++) P('office', LOBBY_LEFT, f).burnt = true;
  room.happy = 100; room.dirty = false; s.tick = QUARTER_TICKS + vipTick;
  assert.ok(approvalOf(s) < APPROVAL_PRESS, `approval ${approvalOf(s)}`);
  assert.equal(stepTick(s, never).vip, 'poor', 'bad press: a poor review whatever the room');
});
test('14: attractions bring visitors and earn; cinemas sell seats at show times', () => {
  const { s, P } = plot14();
  const arcade = P('arcade', LOBBY_LEFT, 2), cinema = P('cinema', LOBBY_LEFT, 3);
  s.rating = 5; stepTick(s, never);
  const before = s.visitors;
  arcade.occupied = true; cinema.occupied = true;
  s.rating = 5; stepTick(s, never);
  assert.equal(s.visitors, before + TYPES.arcade.draw + TYPES.cinema.draw);
  assert.equal(takeOf(s, arcade), Math.round(TYPES.arcade.perVisitor * s.visitors * MOOD_TAKE_14[happyBand(arcade.happy)] * (s.brownout ? BROWNOUT_TAKE : 1)));
  // A show at 20:00 on a weekday fills seats; at 02:00 nobody is watching.
  s.tick = 20; stepTick(s, never);
  assert.ok((s.crowds[cinema.id] || 0) > 0 && s.crowds[cinema.id] <= TYPES.cinema.seats, `audience ${s.crowds[cinema.id]}`);
  assert.ok(takeOf(s, cinema) > 0);
  s.tick = 2; stepTick(s, never);
  assert.equal(s.crowds[cinema.id] || 0, 0);
  // They unlock with the stars.
  const t = newGame(); t.cash = 1e6;
  assert.match(place(t, 'themepark', LOBBY_LEFT, 2).reason, /Unlocks at 4 stars/);
});

// ---- Sprint 15: the unexpected, and mistakes that cost more ---------------------------------------
// Each S15 test turns events on and puts them back off afterwards.
function withEvents(fn) { SIM.events = true; try { fn(); } finally { SIM.events = false; } }
// A small tower (under FIRE_MIN_UNITS let units, so no random fire): a lift to floor 6, five offices.
function smallTower() {
  const s = newGame(); s.cash = 1e6;
  for (let f = 1; f <= 6; f++) must(place(s, 'elevator', LOBBY_LEFT - 1, f));
  for (let f = 2; f <= 6; f++) must(place(s, 'office', LOBBY_LEFT, f));
  stepTick(s, always);                                              // everyone moves in
  return s;
}
const zero = () => 0;                                               // every chance comes up

test('15: no random events in the first quarter, however unlucky', () => withEvents(() => {
  const s = smallTower();
  for (let i = 0; i < 20; i++) { const r = stepTick(s, zero); assert.equal(r.events, null); }
  assert.ok(s.structures.every(x => !x.broken && !x.flooded) && !s.outage);
}));
test('15: bad luck: a lift breaks (riders take the stairs), the city cuts the power, a pipe bursts', () => withEvents(() => {
  const s = smallTower();
  s.tick = EVENT_GRACE_TICKS;
  const top = s.structures.find(x => x.type === 'office' && x.floor === 6);
  const r = stepTick(s, zero);
  assert.equal(r.events.breakdowns.length, 1, 'the shaft broke');
  assert.ok(guestShafts(s).length === 0, 'and carries nobody');
  assert.ok(s.service[top.id].walk > 0, 'so riders climb the stairs');
  assert.ok(r.events.outage && s.outage > s.tick, 'the street is cut off');
  assert.equal(s.power.supply, 0, 'no plant room: no power at all');
  assert.ok(r.events.flood && r.events.flood.flooded > s.tick, 'a unit flooded');
  // Repairs: the lift now, for LIFT_REPAIR_COST; the flood for its share of the unit's price.
  const cash = s.cash, cell = s.structures.find(x => x.type === 'elevator' && x.floor === 3);
  must(repairLift(s, cell.col, cell.floor));
  assert.equal(s.cash, cash - LIFT_REPAIR_COST * Math.max(1, s.rating), 'x stars');
  assert.equal(guestShafts(s).length, 1, 'running again');
  assert.equal(repairLift(s, cell.col, cell.floor).ok, false, 'a running lift needs no repair');
  const fl = r.events.flood, c2 = s.cash;
  must(fixFlood(s, fl.id));
  assert.equal(s.cash, c2 - floodRepairCost(fl), 'pumped out for its share of the price');
  assert.equal(fl.flooded, 0);
  assert.equal(s.quarter.repairs, LIFT_REPAIR_COST * Math.max(1, s.rating) + floodRepairCost(fl), 'repairs are counted in the quarter');
  // Left alone, a breakdown and a power cut end by themselves.
  const t = smallTower(); t.tick = EVENT_GRACE_TICKS; stepTick(t, zero);
  for (let i = 0; i < Math.max(LIFT_BREAK_HOURS, OUTAGE_HOURS); i++) stepTick(t, never);
  assert.equal(guestShafts(t).length, 1); assert.equal(t.power.supply, GRID_SUPPLY);
}));
test('15: a flooded unit earns nothing and its tenants sour', () => withEvents(() => {
  const s = smallTower();
  const u = s.structures.find(x => x.type === 'office' && x.floor === 2);
  u.happy = 80; u.flooded = s.tick + FLOOD_HOURS;
  const before = s.quarter.income.office;
  stepTick(s, never);
  const others = s.structures.filter(x => x.type === 'office' && x !== u && x.occupied).length;
  assert.ok(s.quarter.income.office - before <= others * TYPES.office.rent * 1.2, 'the flooded office paid nothing');
  for (let i = 0; i < 6; i++) stepTick(s, never);
  assert.ok(u.happy < 60, `happiness ${u.happy.toFixed(0)} falls`);
}));
test('15: each quarter from the second brings a recession, a boom or neither', () => withEvents(() => {
  const s = smallTower();
  s.tick = 2 * QUARTER_TICKS - 1;
  assert.ok(stepTick(s, zero).report);
  assert.equal(s.economy, 'recession');
  const o = s.structures.find(x => x.type === 'office' && x.floor === 2);
  const slump = takeOf(s, o);
  s.tick = 3 * QUARTER_TICKS - 1;
  stepTick(s, () => (ECONOMY.recession.chance + ECONOMY.boom.chance / 2));
  assert.equal(s.economy, 'boom');
  assert.ok(takeOf(s, o) > slump * 1.3, 'a boom pays more than a recession');
  assert.ok(fillFactor({ economy: 'recession', reputation: 0 }) < fillFactor({ economy: 'boom', reputation: 0 }));
}));
test('15: the inspector fines every poor unit, dirty room, burnt shell and cut-off unit', () => withEvents(() => {
  const s = smallTower();
  const offices = s.structures.filter(x => x.type === 'office');
  offices[0].happy = 10; offices[1].burnt = true; offices[1].occupied = false;
  must(place(s, 'office', LOBBY_LEFT + 20, 1));                     // a cut-off unit off to the side, on floor 1, no path
  s.tick = QUARTER_TICKS + (INSPECTION_DAY - 1) * HOURS_PER_DAY + INSPECTION_HOUR - 1;
  const cash = s.cash;
  const r = stepTick(s, never);
  assert.ok(r.events.inspection, 'the inspector called');
  const { found, fine } = r.events.inspection;
  assert.ok(found.poor >= 1 && found.burnt === 1, JSON.stringify(found));
  assert.equal(fine, (found.poor + found.dirty + found.burnt + found.cut) * INSPECTION_FINE * Math.max(1, s.rating), 'x stars');
  assert.equal(s.quarter.fines, fine);
  assert.ok(s.cash <= cash - fine + r.income, 'the fine is paid at once');
  // Once a quarter only.
  s.tick = QUARTER_TICKS + (INSPECTION_DAY - 1) * HOURS_PER_DAY + INSPECTION_HOUR - 1;
  assert.equal(stepTick(s, never).events.inspection, null);
}));
test('15: a protest halves visitors for the day; a viral day lifts them', () => withEvents(() => {
  const s = smallTower();
  const base = s.visitors;
  s.buzz = { kind: 'protest', until: s.tick + 5 }; stepTick(s, never);
  assert.equal(s.visitors, Math.round(base * PROTEST_VISITORS));
  s.buzz = { kind: 'viral', until: s.tick + 5 }; stepTick(s, never);
  assert.equal(s.visitors, Math.round(base * VIRAL_VISITORS));
  // A protest comes only while the neighbours object.
  const t = smallTower();
  t.tick = QUARTER_TICKS + BUZZ_HOUR - 1;
  assert.equal(stepTick(t, zero).events.buzz, null, 'content neighbours do not protest');
}));
test('15: an unchecked fire spreads to the unit next door; security stops it first', () => withEvents(() => {
  const s = smallTower();
  const a = s.structures.find(x => x.type === 'office' && x.floor === 3), above = s.structures.find(x => x.type === 'office' && x.floor === 4);
  must(startFire(s, a.id));
  const spread = [];
  for (let i = 0; i < FIRE_SPREAD_TICKS; i++) spread.push(...stepTick(s, never).spread);
  assert.ok(spread.length === 1 && (spread[0].fire > 0), `spread to ${spread.map(x => x.floor)}`);
  assert.ok([2, 4].includes(spread[0].floor), 'to the floor above or below');
  void above;
  // With security in range the fire is out before it can spread.
  const t = smallTower();
  t.rating = 5; must(place(t, 'security', LOBBY_LEFT + 3, 2));
  const b = t.structures.find(x => x.type === 'office' && x.floor === 3);
  must(startFire(t, b.id));
  const sp = [];
  for (let i = 0; i < FIRE_SPREAD_TICKS + 2; i++) sp.push(...stepTick(t, never).spread);
  assert.equal(sp.length, 0);
}));
test('15: move-outs cost reputation, which slows new lets until it is forgiven', () => withEvents(() => {
  const s = smallTower();
  assert.equal(fillFactor(s), 1);
  for (const o of s.structures.filter(x => x.type === 'office')) { o.happy = 0; o.unhappy = LEAVE_TICKS - 1; }
  stepTick(s, never);
  assert.ok(s.reputation >= 5, `reputation ${s.reputation}`);
  assert.ok(fillFactor(s) < 0.7, `fill ${fillFactor(s).toFixed(2)}`);
  s.tick = QUARTER_TICKS + HOURS_PER_DAY - 1;                         // midnight after the grace quarter
  const r0 = s.reputation; stepTick(s, never);
  assert.equal(s.reputation, r0 - 1, 'forgiven a little each midnight');
}));
test('15: a v8 save keeps broken lifts, floods, the economy and the rest; bad values are clamped', () => withEvents(() => {
  const s = smallTower();
  s.tick = EVENT_GRACE_TICKS; stepTick(s, zero);
  s.economy = 'boom'; s.buzz = { kind: 'viral', until: s.tick + 3 }; s.reputation = 4; s.inspected = 2;
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assert.deepEqual(back.structures.map(x => [x.broken, x.flooded]), s.structures.map(x => [x.broken, x.flooded]));
  assert.equal(back.outage, s.outage); assert.equal(back.economy, 'boom'); assert.deepEqual(back.buzz, s.buzz);
  assert.equal(back.reputation, 4); assert.equal(back.inspected, 2);
  const bad = JSON.parse(JSON.stringify(serialize(s)));
  bad.state.economy = 'bubble'; bad.state.outage = s.tick + 9999; bad.state.reputation = -3; bad.state.buzz = { kind: 'riot', until: 1e9 };
  bad.state.structures[1].broken = s.tick + 9999;
  const c = deserialize(bad);
  assert.equal(c.economy, 'normal'); assert.ok(c.outage <= c.tick + OUTAGE_HOURS); assert.equal(c.reputation, 0); assert.equal(c.buzz, null);
  assert.ok(c.structures[1].broken <= c.tick + LIFT_BREAK_HOURS);
}));

// Sprint 7: trade, cut-off units, goals, and the starter guide.
test('trade: a shop loses 20% when most nearby let people are poor, and not otherwise', () => {
  const s = newGame();
  s.cash = 1e6;
  for (let f = 1; f <= 3; f++) must(place(s, 'elevator', 24, f));
  const shop = must(place(s, 'shop', 22, 2)).structure;
  const o = must(place(s, 'office', 19, 2)).structure;
  o.occupied = true; o.happy = 80;
  s.visitors = 10;
  const good = takeOf(s, shop);
  o.happy = 10;
  const poor = takeOf(s, shop);
  assert.ok(good > 0, 'the shop earns');
  assert.ok(Math.abs(poor - good * TRADE_PENALTY) <= 1, `poor ${poor} vs ${good} x ${TRADE_PENALTY}`);
});
test('goals: the four milestones, the clean quarter remembered from storage', () => {
  const s = newGame();
  const g0 = towerGoals(s);
  assert.equal(g0.length, 4);
  assert.ok(g0.every(g => g.met === false), 'a new tower has no goals yet');
  assert.equal(towerGoals(s, ['quiet']).find(g => g.id === 'quiet').met, true, 'stored clean quarter counts');
  s.population = 500;
  assert.equal(towerGoals(s).find(g => g.id === 'pop500').met, true);
});
test('cut-off: removing the top of a lift cuts off the units it served', () => {
  const s = officeTower(1);
  assert.equal(cutOffCount(s), 0, 'a connected tower has no cut-off units');
  const top = s.structures.filter(x => x.type === 'elevator').sort((a, b) => b.floor - a.floor)[0];
  assert.ok(demolish(s, top.id).ok, 'the top lift cell comes down');
  assert.ok(cutOffCount(s) > 0, 'the office on that floor is cut off');
});
test('starter: the first-run guide goals are affordable from the starting cash', () => {
  const s = newGame();
  assert.equal(s.cash, START_CASH_2);
  for (let f = 1; f <= 4; f++) must(place(s, 'elevator', 24, f));   // goal 1: a lift from floor 1 to floor 2+
  for (let f = 2; f <= 4; f++) must(place(s, 'office', 21, f));     // goal 2: three offices beside the lift
  assert.ok(s.cash >= 0, `the first steps cost $${START_CASH_2 - s.cash} of $${START_CASH_2}`);
  for (let i = 0; i < HOURS_PER_DAY * 4; i++) stepTick(s, always);
  assert.deepEqual(guideGoals(s), [true, true, true], 'goal 3: one unit reaches Good happiness');
  assert.ok(s.cash >= 0, 'no loan is needed in the first days');
});
// ---- Sprint 7: playtest pass -------------------------------------------------
test('7: a lift tapped onto the lobby says to build it beside the lobby', () => {
  const s = newGame();
  for (const type of ['elevator', 'stairs', 'escalator']) {
    const r = place(s, type, LOBBY_LEFT, 1);
    assert.equal(r.ok, false);
    assert.match(r.reason, /beside the lobby, not on it/, type);
  }
  assert.equal(place(s, 'office', LOBBY_LEFT, 1).reason, 'Space is taken', 'other types keep the plain reason');
});
test('7: connectsHere warns before a dead-end build and leaves the state alone', () => {
  const s = newGame();
  const before = JSON.stringify(serialize(s).state);
  // The trap found in play: a shaft started on top of the lobby never reaches it.
  assert.equal(connectsHere(s, 'elevator', LOBBY_LEFT, 2), false, 'lift standing on the lobby');
  assert.equal(connectsHere(s, 'elevator', LOBBY_LEFT - 1, 1), true, 'lift beside the lobby');
  // An office one cell away from the shaft has no path; one beside it does.
  place(s, 'elevator', LOBBY_LEFT - 1, 1);
  for (let f = 2; f <= 4; f++) place(s, 'elevator', LOBBY_LEFT - 1, f);
  assert.equal(connectsHere(s, 'office', LOBBY_LEFT + 1, 2), false, 'gap of one cell');
  assert.equal(connectsHere(s, 'office', LOBBY_LEFT, 2), true, 'beside the shaft');
  // A unit on floor 1 beside the lobby connects; services and slabs are never warned about.
  assert.equal(connectsHere(s, 'shop', RIGHT, 1), true);
  assert.equal(connectsHere(s, 'floor', RIGHT + 10, 2), true);
  // Asking leaves the state alone.
  const asked = newGame();
  connectsHere(asked, 'elevator', LOBBY_LEFT, 2); connectsHere(asked, 'office', RIGHT, 2);
  assert.equal(JSON.stringify(serialize(asked).state), before, 'asking does not change the state');
  // The check agrees with what place() then builds.
  const r = must(place(s, 'office', LOBBY_LEFT + 1, 2));
  assert.equal(reachable(s).has(r.structure.id), false);
});

let failed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log(`ok   - ${name}`); }
  catch (e) { failed++; console.log(`FAIL - ${name}\n       ${process.env.VERBOSE ? e.message : e.message.split('\n')[0]}`); }
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
