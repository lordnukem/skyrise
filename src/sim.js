// Pure simulation: no DOM, no canvas, no timers. Everything here takes a
// state object and returns plain data so it can run under Node for tests.

import {
  SAVE_VERSION, GRID_WIDTH, MAX_FLOORS, START_LOBBY_WIDTH, START_CASH,
  FILL_CHANCE, REFUND_RATIO, SHOP_WALKINS, SHOP_VISITOR_RATIO, SHOP_VISITOR_CAP,
  STAR_POP, ELEVATOR_CAPACITY, STAIR_ONLY_CAPACITY, VACANCY_PENALTY_RATIO, TYPES,
  HOURS_PER_DAY, DAYS_PER_WEEK, WEEKEND_DAYS, DAYS_PER_QUARTER, DEMAND,
  WAIT_PENALTY, WALK_PENALTY_PER_FLOOR,
  HAPPY_NEUTRAL, HAPPY_GOOD, HAPPY_POOR, HAPPY_FALL, HAPPY_RISE, LEAVE_AT, LEAVE_TICKS,
  STAR_REQUIRES, UNLOCK_AT, LIFT_MAX_CARS, LIFT_CAR_COST, SKY_LOBBY_EVERY, RENT_LEVELS, RENT_ORDER, MOOD_TAKE, TRADE_RANGE, TRADE_POOR_SHARE, TRADE_PENALTY,
  WALK_STEPS, GIVE_UP_HOURS, STRESS_TENSE, STRESS_HIGH, FOOD_RANGE, MEALS, NOISE_PENALTY, IMPACTS, NOISE_SENSITIVE, ATTRACTIONS, CINEMA_SHOWS, CINEMA_VISITOR_SHARE, CINEMA_POP_SHARE, POWER_PRICE, VACANT_POWER, GRID_SUPPLY, PLANT_SUPPLY, BROWNOUT_TAKE, BROWNOUT_MOOD, APPROVAL_BASE, APPROVAL_FIRE, APPROVAL_BURNT, APPROVAL_POOR, APPROVAL_POOR_MAX, APPROVAL_OBJECT, OBJECTION_COST, APPROVAL_BLOCK, APPROVAL_PRESS, APPROVAL_POPULAR, POPULAR_VISITORS, SPRINKLER_RISK, PRESTIGE_CAP, ESCALATOR_WALK,
  FLOORS_AT_STARS, BASEMENT_LEVELS, DIG_COST, HOTEL_CHECKIN, HOTEL_CHECKOUT, HOTEL_CHECKIN_CHANCE, HOTEL_CHECKOUT_CHANCE,
  HOTEL_WEEKEND_FILL, HOUSEKEEPING_RANGE, CLEAN_PER_HOUR, STAFF_LIFT_PENALTY, HALL_EVENTS, HALL_SEATS, HALL_POP_SHARE,
  PARKING_USERS, PERK_BONUS, CLINIC_RANGE, PLANT_RANGE, TRANSIT_VISITORS, GUIDE_OFFICES, NAME_MAX,
  STAR_VIP, FIRE_CHANCE, FIRE_MIN_UNITS, FIRE_OUT_TICKS, FIRE_BURN_TICKS, FIRE_SCARE, REPAIR_RATIO, SECURITY_RANGE,
  VIP_DAY, VIP_HOUR, LANDMARK_MIN_FLOOR, LANDMARK_VISITORS, LOAN_AMOUNT, LOAN_INTEREST, LOAN_REPAY_SHARE,
  EVENT_GRACE_TICKS, LIFT_BREAK_CHANCE, LIFT_BREAK_STRAIN, LIFT_BREAK_HOURS, LIFT_REPAIR_COST, OUTAGE_CHANCE, OUTAGE_HOURS, FLOOD_CHANCE, FLOOD_HOURS, FLOOD_MOOD, FLOOD_REPAIR_SHARE, ECONOMY, INSPECTION_DAY, INSPECTION_HOUR, INSPECTION_FINE, BUZZ_HOUR, PROTEST_CHANCE, PROTEST_VISITORS, VIRAL_CHANCE, VIRAL_PRESTIGE, VIRAL_APPROVAL, VIRAL_VISITORS, FIRE_SPREAD_TICKS, REPUTATION_PER_LEAVE, REPUTATION_FILL, REPUTATION_FILL_MIN, REPUTATION_DECAY, PROPERTY_TAX, STAR_POOR_MAX, STAR_MOOD_HOURS,
} from './constants.js';
import { cleanName } from './tenants.js';

// Sprint 15: random events can be switched off (the older unit tests check exact sums without them).
export const SIM = { events: true };

export function newGame() {
  const s = {
    width: GRID_WIDTH, maxFloors: MAX_FLOORS, cash: START_CASH, tick: 0,
    nextId: 1, structures: [],
    dug: 0,                           // basement levels excavated (floor 0 is B1), saved
    // Derived each tick; kept on the state so the UI can read them cheaply.
    population: 0, visitors: 0, rating: 1, strain: 0, lastNet: 0,
    service: {},                      // unit id -> { wait, walk, peak }, derived, never saved
    facilities: new Set(),            // reachable service types, derived, never saved
    noisy: new Set(),                 // flat ids beside a noisy neighbour, derived, never saved
    diners: {},                       // food court id -> diners this hour, derived, never saved
    crowds: {},                       // event hall id -> guests this hour, derived, never saved
    perks: new Map(),                 // unit id -> ['parking', 'clinic', 'plant'], derived, never saved
    cleaners: new Map(),              // hotel room id -> { office, guestLift }, derived, never saved
    transit: newTransit(),            // walkers, queues and cars, derived, never saved
    quarter: newQuarter(1),           // running totals for the next report
    lastReport: null,                 // the most recent quarter report, saved
    vip: null,                        // { review: 'good' | 'poor', quarter }, saved (G-27)
    loan: null,                       // { owed }, saved (G-29)
    wonAt: null,                      // the tick the tower was crowned, saved (G-28)
    over: false,                      // game over: stepTick stops, saved (G-29)
    // Sprint 15, all saved: the city's power cut (until tick), this quarter's economy, a protest or
    // viral day ({ kind, until }), the tower's reputation (move-outs, forgiven daily), the last inspection.
    outage: 0, economy: 'normal', buzz: null, reputation: 0, inspected: 0,
  };
  const start = Math.floor((s.width - START_LOBBY_WIDTH) / 2);
  for (let i = 0; i < START_LOBBY_WIDTH; i++) addStructure(s, 'lobby', start + i, 1);
  refreshDerived(s, reachable(s));
  return s;
}

function newQuarter(starsAt) {
  return { income: { office: 0, shop: 0, flat: 0, food: 0, hotel: 0, hall: 0, arcade: 0, cinema: 0, aquarium: 0, themepark: 0 }, upkeep: 0, power: 0, fines: 0, repairs: 0, tax: 0, left: 0, loan: 0, starsAt };
}

function addStructure(s, type, col, floor) {
  // `cars` counts extra lift cars on a lift cell; `sold` marks a flat's one sale;
  // `rentLevel` is the unit's rent setting; `closed` marks a lift cell the cars pass without stopping;
  // `dirty` marks a hotel room that needs housekeeping; `tenant` counts the tenants who have moved in
  // (it picks the facade and name) and `name` is a custom name, or null; `fire` counts the hours a unit has burned
  // (0 when not burning) and `burnt` marks a shell that cannot be let. Carried on every structure to keep saves uniform.
  const st = { id: s.nextId++, type, col, floor, occupied: false, happy: HAPPY_NEUTRAL, unhappy: 0, cars: 0, sold: false, rentLevel: 'normal', closed: false, dirty: false, tenant: 0, name: null, fire: 0, burnt: false, broken: 0, flooded: 0 };
  s.structures.push(st);
  return st;
}

export const isLift = (type) => !!TYPES[type].span;
export const isLobbyFloor = (f) => f === 1 || (f > 1 && (f - 1) % SKY_LOBBY_EVERY === 0);
export const isUnlocked = (s, type) => !(UNLOCK_AT[type] > s.rating);
// Highest floor the plot allows at the current rating.
export const floorCap = (s) => Math.min(s.maxFloors, FLOORS_AT_STARS[s.rating - 1]);
// Lowest floor of the plot (the deepest basement level), dug or not.
export const LOWEST_FLOOR = 1 - BASEMENT_LEVELS;
// "floor 3" above ground, "B2" below it (floor 0 is B1).
export const floorName = (f) => (f >= 1 ? `floor ${f}` : `B${1 - f}`);

// ---- Clock ---------------------------------------------------------------
export const hourOf = (tick) => tick % HOURS_PER_DAY;
export const dayOf = (tick) => Math.floor(tick / HOURS_PER_DAY);
export const weekdayOf = (tick) => dayOf(tick) % DAYS_PER_WEEK;      // 0 = Mon
export const isWeekend = (tick) => WEEKEND_DAYS.includes(weekdayOf(tick));
export const QUARTER_TICKS = DAYS_PER_QUARTER * HOURS_PER_DAY;
export const quarterOf = (tick) => Math.floor(tick / QUARTER_TICKS) + 1;

// Share of a unit's people riding the lift in this hour.
export function demandAt(type, hour, weekend) {
  const d = DEMAND[type];
  return d ? (weekend ? d.weekend : d.weekday)[hour] : 0;
}

export function happyBand(h) {
  return h >= HAPPY_GOOD ? 'good' : h < HAPPY_POOR ? 'poor' : 'fair';
}

export function cellsOf(st) {
  const t = TYPES[st.type];
  const out = [];
  for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) out.push([st.col + dx, st.floor + dy]);
  return out;
}

const key = (c, f) => c + ',' + f;

// Map "col,floor" -> structure. Rebuilt on demand; the grid is small.
export function buildGrid(s) {
  const g = new Map();
  for (const st of s.structures) for (const [c, f] of cellsOf(st)) g.set(key(c, f), st);
  return g;
}

export function structureAt(s, col, floor, grid = buildGrid(s)) {
  return grid.get(key(col, floor)) || null;
}

// Returns { ok, reason } so the UI can explain refusals in one line.
export function canPlace(s, type, col, floor, grid = buildGrid(s)) {
  const t = TYPES[type];
  if (!t) return { ok: false, reason: 'Unknown type' };
  if (!isUnlocked(s, type)) return { ok: false, reason: `Unlocks at ${UNLOCK_AT[type]} stars` };
  if (col < 0 || col + t.w > s.width) return { ok: false, reason: 'Outside the plot' };
  const top = floor + t.h - 1;
  if (floor < LOWEST_FLOOR || top > s.maxFloors) return { ok: false, reason: 'Outside the plot' };
  if (top > floorCap(s)) {
    const at = FLOORS_AT_STARS.findIndex(n => n >= top) + 1;
    return { ok: false, reason: `Floors above ${floorCap(s)} open at ${at} stars` };
  }
  // Underground: the level must be dug (the support rule inverted), and only some types go there.
  if (floor < 1 && !t.under) return { ok: false, reason: `${t.label} cannot go underground` };
  if (t.under === 'only' && top >= 1) return { ok: false, reason: `${t.label} goes in the basement` };
  if (floor < 1 - s.dug) return { ok: false, reason: 'Dig this level first' };
  if (type === 'lobby' && !isLobbyFloor(floor)) return { ok: false, reason: `Lobby goes on floor 1 or every ${SKY_LOBBY_EVERY}th floor` };
  // The landmark (G-28): one per tower, high up, and nothing is ever built above it.
  const lm = s.structures.find(x => x.type === 'landmark');
  if (type === 'landmark') {
    if (lm) return { ok: false, reason: `One ${t.label} per tower` };
    if (floor < LANDMARK_MIN_FLOOR) return { ok: false, reason: `${t.label} goes on floor ${LANDMARK_MIN_FLOOR} or higher` };
  }
  if (lm && floor > lm.floor && col < lm.col + TYPES.landmark.w && col + t.w > lm.col) return { ok: false, reason: `Nothing goes above the ${TYPES.landmark.label}` };
  // A bare floor slab is built over: any other type may take its cell.
  const slabAt = (c, f) => type !== 'floor' && grid.get(key(c, f))?.type === 'floor';
  for (let dy = 0; dy < t.h; dy++) for (let dx = 0; dx < t.w; dx++) {
    const there = grid.get(key(col + dx, floor + dy));
    if (there && !slabAt(col + dx, floor + dy)) {
      // Sprint 7: lifts and stairs tapped onto the lobby say where they go instead.
      return { ok: false, reason: there.type === 'lobby' && t.kind === 'transport' ? `Build the ${t.label.toLowerCase()} beside the lobby, not on it` : 'Space is taken' };
    }
  }
  if (t.span) {
    // The run this cell would join: same lift type directly above and below.
    let lo = floor, hi = floor, o;
    while ((o = grid.get(key(col, lo - 1))) && o.type === type) lo--;
    while ((o = grid.get(key(col, hi + 1))) && o.type === type) hi++;
    if (hi - lo > t.span) return { ok: false, reason: `${t.label} shaft spans at most ${t.span} floors` };
  }
  // Support rule: above ground, every column needs something directly below (or a
  // slab it replaces). A slab may instead hang beside a structure on its floor.
  if (floor > 1) {
    const beside = type === 'floor' && (grid.has(key(col - 1, floor)) || grid.has(key(col + 1, floor)));
    for (let dx = 0; dx < t.w; dx++) {
      if (!grid.has(key(col + dx, floor - 1)) && !slabAt(col + dx, floor) && !beside) return { ok: false, reason: 'Needs a floor beneath it' };
    }
  }
  // Sprint 14: the neighbours. Below APPROVAL_BLOCK no new attraction gets a permit.
  if (ATTRACTIONS.includes(type) && (s.approval ?? APPROVAL_BASE) < APPROVAL_BLOCK) return { ok: false, reason: `The neighbours object: approval is below ${APPROVAL_BLOCK}` };
  const cost = costOf(s, type);
  if (s.cash < cost) return { ok: false, reason: `Need $${cost}` };
  return { ok: true };
}

// What a type costs to build now: its price, or OBJECTION_COST x while approval is below APPROVAL_OBJECT.
export function costOf(s, type) {
  const c = TYPES[type].cost;
  return (s.approval ?? APPROVAL_BASE) < APPROVAL_OBJECT ? Math.round(c * OBJECTION_COST) : c;
}

export function place(s, type, col, floor) {
  const res = canPlace(s, type, col, floor);
  if (!res.ok) return res;
  s.cash -= costOf(s, type);
  if (type !== 'floor') {
    // Slabs under the new structure are built over and go.
    const covered = new Set(cellsOf({ type, col, floor }).map(([c, f]) => key(c, f)));
    s.structures = s.structures.filter(x => x.type !== 'floor' || !covered.has(key(x.col, x.floor)));
  }
  const st = addStructure(s, type, col, floor);
  refreshDerived(s, reachable(s));
  return { ok: true, structure: st };
}

// Sprint 7: would a new unit, lift or stairs here have a path to the lobby? Asked before
// building so the draft can warn. Builds a throwaway structure list; the state is untouched.
export function connectsHere(s, type, col, floor) {
  const t = TYPES[type];
  if (!t || (t.kind !== 'unit' && t.kind !== 'transport') || t.staff) return true;
  const covered = new Set(cellsOf({ type, col, floor }).map(([c, f]) => key(c, f)));
  const probe = { id: -1, type, col, floor, closed: false };
  const structures = s.structures.filter(x => x.type !== 'floor' || !covered.has(key(x.col, x.floor)));
  structures.push(probe);
  return reachable({ ...s, structures }).has(-1);
}

export function canDemolish(s, st, grid = buildGrid(s)) {
  const t = TYPES[st.type];
  const top = st.floor + t.h;
  // Floor 1 rests on the ground, so a basement room has nothing resting on it.
  if (top > 1) for (let dx = 0; dx < t.w; dx++) {
    if (grid.has(key(st.col + dx, top))) return { ok: false, reason: 'Something is built on top' };
  }
  if (st.type === 'lobby' && st.floor === 1 && s.structures.filter(x => x.type === 'lobby' && x.floor === 1).length === 1) {
    return { ok: false, reason: 'A tower needs a lobby' };
  }
  if (st.type === 'landmark') return { ok: false, reason: `The ${t.label} is the tower's crown and stays` };
  if (st.fire) return { ok: false, reason: 'It is on fire' };
  // A shaft comes down from an end, never from the middle (that would split it in two).
  if (isLift(st.type) && grid.get(key(st.col, st.floor + 1))?.type === st.type && grid.get(key(st.col, st.floor - 1))?.type === st.type) {
    return { ok: false, reason: 'Take a shaft down from its top or bottom' };
  }
  return { ok: true };
}

// Half the cost back, extra lift cars included; a sold flat was paid for by its owner, and a burnt shell is worth nothing, so $0.
export const refundOf = (st) => ((st.type === 'flat' && st.sold) || st.burnt ? 0
  : Math.round((TYPES[st.type].cost + (st.cars || 0) * LIFT_CAR_COST) * REFUND_RATIO));

// Repairing a burnt unit costs REPAIR_RATIO of its cost and makes it lettable again.
export const repairCost = (st) => Math.round(TYPES[st.type].cost * REPAIR_RATIO);
export function repair(s, id) {
  const st = s.structures.find(x => x.id === id);
  if (!st || !st.burnt) return { ok: false, reason: 'Nothing to repair' };
  const cost = repairCost(st);
  if (s.cash < cost) return { ok: false, reason: `Need $${cost}` };
  s.cash -= cost;
  st.burnt = false;
  refreshDerived(s, reachable(s));
  return { ok: true, cost };
}

// Start a fire in the let unit `id` (G-26). Exported for tests and the dev override.
export function startFire(s, id) {
  const st = s.structures.find(x => x.id === id);
  if (!st || TYPES[st.type].kind !== 'unit' || !st.occupied || st.fire) return { ok: false, reason: 'Nothing to burn' };
  st.fire = 1;
  return { ok: true, structure: st };
}

// Whether a reachable structure of `type` stands within `range` floors of `st`.
export const near = (s, reach, type, st, range) => s.structures.some(x => x.type === type && reach.has(x.id) && Math.abs(x.floor - st.floor) <= range);

// What demolishing `id` would do, without doing it: the refund, the people who
// leave with it (`evicted`) and the ids of the units and services that would lose
// their path to the lobby (`cut`).
export function previewDemolish(s, id) {
  const st = s.structures.find(x => x.id === id);
  if (!st) return { ok: false, reason: 'Nothing there' };
  const res = canDemolish(s, st);
  if (!res.ok) return res;
  const t = TYPES[st.type];
  const before = reachable(s);
  const after = reachable({ ...s, structures: s.structures.filter(x => x !== st) });
  const cut = s.structures.filter(x => x !== st && (TYPES[x.type].kind === 'unit' || TYPES[x.type].kind === 'service') &&
    before.has(x.id) && !after.has(x.id)).map(x => x.id);
  return { ok: true, refund: refundOf(st), evicted: st.occupied ? (t.people || t.guests || 0) : 0, occupied: !!st.occupied, cut };
}

// Excavate the basement level `floor` (0 is B1). A level needs the one above it dug first.
export function dig(s, floor) {
  const next = -s.dug;
  if (floor >= 1) return { ok: false, reason: 'Dig below the ground floor' };
  if (floor < LOWEST_FLOOR) return { ok: false, reason: `The basement goes ${BASEMENT_LEVELS} levels deep` };
  if (floor > next) return { ok: false, reason: 'Already dug' };
  if (floor < next) return { ok: false, reason: 'Dig the level above first' };
  if (s.cash < DIG_COST) return { ok: false, reason: `Need $${DIG_COST}` };
  s.cash -= DIG_COST;
  s.dug += 1;
  return { ok: true, level: s.dug };
}

// Add a car to the shaft under (col, floor): any lift cell of it will do.
export function addCar(s, col, floor) {
  const st = structureAt(s, col, floor);
  if (!st || !isLift(st.type)) return { ok: false, reason: 'Tap a lift shaft' };
  const sh = shaftsOf(s).find(x => x.col === st.col && x.lo <= st.floor && st.floor <= x.hi);
  if (sh.cars >= LIFT_MAX_CARS) return { ok: false, reason: `A shaft holds at most ${LIFT_MAX_CARS} cars` };
  if (s.cash < LIFT_CAR_COST) return { ok: false, reason: `Need $${LIFT_CAR_COST}` };
  s.cash -= LIFT_CAR_COST;
  st.cars += 1;
  refreshDerived(s, reachable(s));
  return { ok: true, cars: sh.cars + 1 };
}

// Open or close the stop of the lift cell at (col, floor); the shaft's bottom stop stays open.
export function toggleStop(s, col, floor) {
  const st = structureAt(s, col, floor);
  if (!st || !isLift(st.type)) return { ok: false, reason: 'Tap a lift shaft' };
  const sh = shaftsOf(s).find(x => x.col === st.col && x.lo <= st.floor && st.floor <= x.hi);
  if (st.floor === sh.lo && !st.closed) return { ok: false, reason: 'The bottom stop always stays open' };
  if (st.floor === 1 && !st.closed) return { ok: false, reason: 'The ground floor stop always stays open' };
  st.closed = !st.closed;
  refreshDerived(s, reachable(s));
  return { ok: true, closed: st.closed };
}

// Step a unit's rent level low -> normal -> high -> low.
export function cycleRent(s, id) {
  const st = s.structures.find(x => x.id === id);
  if (!st || TYPES[st.type].kind !== 'unit') return { ok: false, reason: 'Not a unit' };
  st.rentLevel = RENT_ORDER[(RENT_ORDER.indexOf(st.rentLevel) + 1) % RENT_ORDER.length];
  return { ok: true, level: st.rentLevel };
}

export function demolish(s, id) {
  const st = s.structures.find(x => x.id === id);
  if (!st) return { ok: false, reason: 'Nothing there' };
  const res = canDemolish(s, st);
  if (!res.ok) return res;
  const t = TYPES[st.type];
  // Tenants and guests leave at once (guests without paying); this is not "Moved out", which counts unhappiness.
  const evicted = st.occupied ? (t.people || t.guests || 0) : 0;
  s.structures = s.structures.filter(x => x !== st);
  const refund = refundOf(st);
  s.cash += refund;
  refreshDerived(s, reachable(s));
  return { ok: true, refund, evicted };
}

// Set or clear (empty) a unit's custom name; returns the stored name or null.
export function renameUnit(s, id, raw) {
  const st = s.structures.find(x => x.id === id);
  if (!st || TYPES[st.type].kind !== 'unit') return { ok: false, reason: 'Not a unit' };
  st.name = cleanName(raw);
  return { ok: true, name: st.name };
}

// Floors with a built lobby: where express lifts open their doors.
export const lobbyFloorsOf = (s) => new Set(s.structures.filter(x => x.type === 'lobby').map(x => x.floor));
// An express cell opens only on a lobby floor, and a closed stop never opens; both are sealed.
const sealed = (st, f, lobbies) => (st.type === 'express' && !lobbies.has(f)) || !!st.closed;

// BFS over cells from every ground-floor lobby cell. Returns the Set of
// reachable ids. Sky lobbies are transfer hubs, not entrances.
export function reachable(s, grid = buildGrid(s)) {
  const seenCells = new Set();
  const ids = new Set();
  const queue = [];
  const lobbies = lobbyFloorsOf(s);
  for (const st of s.structures) {
    if (st.type !== 'lobby' || st.floor !== 1) continue;
    for (const [c, f] of cellsOf(st)) { queue.push([c, f]); seenCells.add(key(c, f)); }
  }
  const visit = (c, f) => {
    const k = key(c, f);
    if (seenCells.has(k) || !grid.has(k)) return;
    seenCells.add(k);
    queue.push([c, f]);
  };
  const visitSide = (c, f) => {
    const other = grid.get(key(c, f));
    if (other && !sealed(other, f, lobbies)) visit(c, f);
  };
  for (let qi = 0; qi < queue.length; qi++) {   // index walk: shift() is O(n) on a big tower
    const [c, f] = queue[qi];
    const st = grid.get(key(c, f));
    ids.add(st.id);
    if (!sealed(st, f, lobbies)) { visitSide(c - 1, f); visitSide(c + 1, f); }
    // All cells of one structure are one room; this is how stairs span floors.
    for (const [cc, ff] of cellsOf(st)) visit(cc, ff);
    if (isLift(st.type) && !TYPES[st.type].staff) {   // a service lift carries no guests
      for (const ff of [f - 1, f + 1]) {
        const other = grid.get(key(c, ff));
        if (other && other.type === st.type) visit(c, ff);
      }
    }
  }
  return ids;
}

export function shopVisitors(population) {
  return Math.min(SHOP_VISITOR_CAP, SHOP_WALKINS + Math.floor(population * SHOP_VISITOR_RATIO));
}

// Contiguous runs of one lift type in one column: [{ col, lo, hi, type, cars, closed }].
// A shaft has one car plus every extra car bought on its cells, capped; `closed`
// lists the floors whose stop is closed.
export function shaftsOf(s, grid = buildGrid(s)) {
  const seen = new Set();
  const out = [];
  for (const st of s.structures) {
    if (!isLift(st.type) || seen.has(st.id)) continue;
    let lo = st.floor, hi = st.floor, o;
    while ((o = grid.get(key(st.col, lo - 1))) && o.type === st.type) lo--;
    while ((o = grid.get(key(st.col, hi + 1))) && o.type === st.type) hi++;
    let cars = 1;
    const closed = [];
    for (let f = lo; f <= hi; f++) { const c = grid.get(key(st.col, f)); seen.add(c.id); cars += c.cars || 0; if (c.closed) closed.push(f); }
    let broken = false;                                                // Sprint 15: any cell out of service stops the shaft
    for (let f = lo; f <= hi; f++) if (grid.get(key(st.col, f)).broken > s.tick) broken = true;
    out.push({ col: st.col, lo, hi, type: st.type, cars: Math.min(LIFT_MAX_CARS, cars), closed, broken });
  }
  return out;
}

// The shafts guests ride: every lift except the staff-only service lift.
export const guestShafts = (s, grid) => shaftsOf(s, grid).filter(sh => !TYPES[sh.type].staff && !sh.broken);   // Sprint 15: a broken shaft carries nobody

// A shaft serves a floor it spans and stops at; an express shaft only where a lobby is built.
const serves = (sh, f, lobbies) => sh.lo <= f && f <= sh.hi && (sh.type !== 'express' || lobbies.has(f)) && !sh.closed.includes(f);
// Where riders from the ground board: floor 1 for a shaft that spans it, else the end nearest the ground.
const entryOf = (sh) => (sh.lo > 1 ? sh.lo : sh.hi < 1 ? sh.hi : 1);

// Feeders: for each shaft starting above ground, the shafts that span the ground
// floor and carry riders up to its bottom stop.
const feedersOf = (shafts, lobbies) => shafts.map((sh, i) => (sh.lo <= 1 ? [] :
  shafts.map((f, j) => (j !== i && f.lo <= 1 && f.hi >= 1 && serves(f, sh.lo, lobbies) ? j : -1)).filter(j => j >= 0)));

// Walking cost from floor 1 to floor f, up or down: 1 per floor by stairs,
// ESCALATOR_WALK for a floor step that a reachable escalator joins. Returns f -> cost.
function climbCosts(s, reach) {
  const lo = LOWEST_FLOOR, n = s.maxFloors - lo + 2;
  const step = new Array(n).fill(1);          // step[f - lo]: cost between floors f - 1 and f
  for (const st of s.structures) if (st.type === 'escalator' && reach.has(st.id)) step[st.floor + 1 - lo] = ESCALATOR_WALK;
  const out = new Array(n).fill(0);
  for (let f = 2; f - lo < n; f++) out[f - lo] = out[f - 1 - lo] + step[f - lo];
  for (let f = 0; f >= lo; f--) out[f - lo] = out[f + 1 - lo] + step[f + 1 - lo];
  return (f) => out[f - lo];
}

// What each reachable unit faces at this hour: `wait` is the load ratio of the
// least busy shaft serving its floor (plus the feeder it transfers from when
// the shaft starts above ground), `walk` the floors climbed by stairs.
export function liftService(s, reach, hour, weekend, shafts = guestShafts(s)) {
  const loads = new Array(shafts.length).fill(0);
  const cap = shafts.map(sh => TYPES[sh.type].capacity * sh.cars);
  const lobbies = lobbyFloorsOf(s);
  const feeders = feedersOf(shafts, lobbies);
  const climb = climbCosts(s, reach);
  const serving = new Map();                  // floor -> indices of shafts serving it
  const units = s.structures.filter(u => TYPES[u.type].kind === 'unit' && reach.has(u.id));
  for (const u of units) {
    if (u.floor === 1 || serving.has(u.floor)) continue;
    serving.set(u.floor, shafts.map((sh, i) => (serves(sh, u.floor, lobbies) ? i : -1)).filter(i => i >= 0));
  }
  for (const u of units) {
    if (u.floor === 1 || !u.occupied) continue;
    const idx = serving.get(u.floor);
    if (!idx.length) continue;
    const riders = TYPES[u.type].people * demandAt(u.type, hour, weekend);
    for (const i of idx) {
      loads[i] += riders / idx.length;
      for (const j of feeders[i]) loads[j] += riders / idx.length / feeders[i].length;
    }
  }
  const leg = (i) => {                        // { wait, walk } of riding shaft i from the ground
    const fs = feeders[i];
    if (!fs.length) return { wait: loads[i] / cap[i], walk: climb(entryOf(shafts[i])) };
    let best = fs[0];
    for (const j of fs) if (loads[j] / cap[j] < loads[best] / cap[best]) best = j;
    return { wait: loads[i] / cap[i] + loads[best] / cap[best], walk: climb(entryOf(shafts[best])) };
  };
  const out = {};
  for (const u of units) {
    if (u.floor === 1) { out[u.id] = { wait: 0, walk: 0 }; continue; }
    const idx = serving.get(u.floor);
    if (!idx.length) { out[u.id] = { wait: 0, walk: climb(u.floor) }; continue; }
    let best = leg(idx[0]);
    for (const i of idx) { const l = leg(i); if (l.wait < best.wait) best = l; }
    out[u.id] = best;
  }
  return out;
}

// Fill in the derived numbers without advancing time.
function refreshDerived(s, reach, grid = buildGrid(s)) {
  const all = shaftsOf(s, grid);
  const shafts = all.filter(sh => !TYPES[sh.type].staff && !sh.broken);
  s.service = liftService(s, reach, hourOf(s.tick), isWeekend(s.tick), shafts);
  // The load at the type's weekday peak hour, so the card can warn off-peak.
  const peaks = new Map();
  const byId = new Map(s.structures.map(x => [x.id, x]));
  for (const id in s.service) {
    const u = byId.get(+id);
    const peak = DEMAND[u.type] ? DEMAND[u.type].peak : DEMAND.office.peak;
    if (!peaks.has(peak)) peaks.set(peak, liftService(s, reach, peak, false, shafts));
    s.service[id].peak = peaks.get(peak)[id].wait;
  }
  let pop = 0;
  const units = s.structures.filter(x => TYPES[x.type].kind === 'unit');
  for (const u of units) if (u.occupied) pop += TYPES[u.type].people;
  s.population = pop;
  s.facilities = new Set(s.structures.filter(x => TYPES[x.type].kind === 'service' && reach.has(x.id)).map(x => x.type));
  // Sprint 14: the tower's impacts on its people and its neighbours.
  s.approval = approvalOf(s);
  s.power = powerOf(s, reach);
  s.brownout = s.power.demand > s.power.supply;
  s.prestige = prestigeOf(s, reach);
  const draw = s.structures.reduce((n, x) => n + (TYPES[x.type].draw && x.occupied && !x.fire && reach.has(x.id) ? TYPES[x.type].draw : 0), 0);
  const base = shopVisitors(pop) + (s.facilities.has('transit') ? TRANSIT_VISITORS : 0) + (s.facilities.has('landmark') ? LANDMARK_VISITORS : 0) + draw;
  const buzz = s.buzz && s.buzz.until > s.tick ? (s.buzz.kind === 'protest' ? PROTEST_VISITORS : VIRAL_VISITORS) : 1;   // Sprint 15
  s.visitors = Math.round((s.approval >= APPROVAL_POPULAR ? base * POPULAR_VISITORS : base) * buzz);
  const cars = shafts.reduce((n, sh) => n + sh.cars, 0);
  const capacity = cars > 0 ? cars * ELEVATOR_CAPACITY : STAIR_ONLY_CAPACITY;
  s.strain = pop / capacity;
  const unreachable = units.filter(u => !reach.has(u.id)).length;
  s.rating = computeRating(pop, s.strain, units.length ? unreachable / units.length : 0, s.facilities, s.poorAvg || 0);
  if (s.vip?.review !== 'good') s.rating = Math.min(s.rating, STAR_VIP - 1);   // G-27: the VIP gates STAR_VIP
  if (s.wonAt == null && s.rating === 5 && s.facilities.has('landmark')) s.wonAt = s.tick;   // G-28: crowned
  s.noise = noiseOf(s, grid);
  s.noisy = new Set(s.noise.keys());
  s.diners = dinersOf(s, reach, hourOf(s.tick));
  s.crowds = crowdsOf(s, reach, hourOf(s.tick), isWeekend(s.tick));
  s.perks = perksOf(s, reach);
  s.cleaners = cleanersOf(s, reach, all);
  syncTransit(s, reach, shafts);
}

// Sprint 14: noise. Every source of level L marks the cells it is heard in: L right beside it on
// its floors, one less per cell of gap, one less per floor up or down. A noise-sensitive unit hears
// the loudest of its cells. Returns Map id -> level heard (only units that hear something).
function noiseOf(s, grid) {
  const heard = new Map();                      // cell key -> loudest level heard there
  for (const src of s.structures) {
    const L = IMPACTS[src.type]?.noise || 0;
    if (!L || src.burnt) continue;
    const t = TYPES[src.type], top = src.floor + t.h - 1;
    for (let f = src.floor - (L - 1); f <= top + (L - 1); f++) {
      const df = f < src.floor ? src.floor - f : f > top ? f - top : 0;
      const reachCells = L - df;
      for (let c = src.col - reachCells; c <= src.col + t.w - 1 + reachCells; c++) {
        const inside = c >= src.col && c < src.col + t.w;
        if (inside && df === 0) continue;                          // its own cells
        const gap = c < src.col ? src.col - c - 1 : c >= src.col + t.w ? c - (src.col + t.w) : 0;
        const level = L - df - gap;
        if (level <= 0) continue;
        const k = key(c, f);
        if ((heard.get(k) || 0) < level) heard.set(k, level);
      }
    }
  }
  const out = new Map();
  for (const st of s.structures) {
    if (!NOISE_SENSITIVE[st.type]) continue;
    let level = 0;
    for (const [c, f] of cellsOf(st)) level = Math.max(level, heard.get(key(c, f)) || 0);
    if (level) out.set(st.id, level);
  }
  return out;
}
// Happiness a unit loses to the noise it hears.
export const noisePenalty = (s, st) => (s.noise?.get(st.id) || 0) * NOISE_PENALTY * (NOISE_SENSITIVE[st.type] || 0);

// The neighbours' approval, 0..100: APPROVAL_BASE plus each structure's approval impact, less
// burning units, burnt shells and (up to a cap) poor units.
export function approvalOf(s) {
  let a = APPROVAL_BASE, poor = 0;
  for (const st of s.structures) {
    if (st.fire) a += APPROVAL_FIRE;
    else if (st.burnt) a += APPROVAL_BURNT;
    else a += IMPACTS[st.type]?.approval || 0;
    if (TYPES[st.type].kind === 'unit' && st.occupied && !st.fire && happyBand(st.happy) === 'poor') poor++;
  }
  a += Math.max(APPROVAL_POOR_MAX, poor * APPROVAL_POOR);
  return Math.max(0, Math.min(100, Math.round(a)));
}

// Power: what the tower draws (vacant units a share, burnt shells nothing), what it can be supplied
// (the street, plus each reachable plant room), and the hourly bill.
export function powerOf(s, reach = reachable(s)) {
  let demand = 0, plants = 0;
  for (const st of s.structures) {
    if (st.burnt) continue;
    const p = IMPACTS[st.type]?.power || 0;
    demand += TYPES[st.type].kind === 'unit' && !st.occupied ? p * VACANT_POWER : p;
    if (st.type === 'plant' && reach.has(st.id)) plants++;
  }
  demand = Math.round(demand);
  const street = s.outage > s.tick ? 0 : GRID_SUPPLY;              // Sprint 15: a city power cut leaves only the plant rooms
  return { demand, supply: street + plants * PLANT_SUPPLY, bill: Math.round(demand * POWER_PRICE) };
}

// Prestige the VIP sees: the impacts of reachable structures (let units only while let), capped.
export function prestigeOf(s, reach = reachable(s)) {
  let p = 0;
  for (const st of s.structures) {
    if (!reach.has(st.id) || st.burnt || st.fire) continue;
    if (TYPES[st.type].kind === 'unit' && !st.occupied) continue;
    p += IMPACTS[st.type]?.prestige || 0;
  }
  return Math.max(-PRESTIGE_CAP, Math.min(PRESTIGE_CAP, p));
}

// A unit's fire risk: its type's weight, halved within PLANT_RANGE of a reachable plant room (sprinklers).
export function fireRiskOf(s, st, plants) {
  const r = IMPACTS[st.type]?.fire ?? 1;
  return plants.some(p => Math.abs(p.floor - st.floor) <= PLANT_RANGE) ? r * SPRINKLER_RISK : r;
}

// Guests per let event hall in an event hour: visitors plus a share of the
// tower's people, up to the seats, split evenly over the halls.
function crowdsOf(s, reach, hour, weekend) {
  const out = {};
  // Sprint 14: a film starts in every let, reachable cinema at the show hours.
  if (CINEMA_SHOWS[weekend ? 'weekend' : 'weekday'].includes(hour)) {
    const cinemas = s.structures.filter(x => x.type === 'cinema' && x.occupied && !x.fire && reach.has(x.id));
    const audience = Math.floor((s.visitors * CINEMA_VISITOR_SHARE + s.population * CINEMA_POP_SHARE) / Math.max(1, cinemas.length));
    for (const c of cinemas) out[c.id] = Math.min(TYPES.cinema.seats, audience);
  }
  if (!HALL_EVENTS[weekend ? 'weekend' : 'weekday'].includes(hour)) return out;
  const halls = s.structures.filter(x => x.type === 'hall' && x.occupied && reach.has(x.id));
  if (!halls.length) return out;
  const crowd = Math.min(HALL_SEATS * halls.length, s.visitors + Math.floor(s.population * HALL_POP_SHARE));
  for (const h of halls) out[h.id] = Math.floor(crowd / halls.length);
  return out;
}

// Happiness perks per reachable unit: a car-park space (one per let office or
// flat, in structure order, while spaces last), a clinic or plant room in range.
function perksOf(s, reach) {
  const out = new Map();
  const live = (type) => s.structures.filter(x => x.type === type && reach.has(x.id));
  let spaces = live('parking').length * TYPES.parking.spaces;
  const clinics = live('clinic'), plants = live('plant');
  const near = (list, u, range) => list.some(x => Math.abs(x.floor - u.floor) <= range);
  for (const u of s.structures) {
    if (TYPES[u.type].kind !== 'unit' || !reach.has(u.id)) continue;
    const got = [];
    if (spaces > 0 && u.occupied && PARKING_USERS.includes(u.type)) { spaces--; got.push('parking'); }
    if (near(clinics, u, CLINIC_RANGE)) got.push('clinic');
    if (near(plants, u, PLANT_RANGE)) got.push('plant');
    if (got.length) out.set(u.id, got);
  }
  return out;
}
export const perkBonus = (s, id) => (s.perks.get(id) || []).reduce((n, p) => n + PERK_BONUS[p], 0);

// Which housekeeping office cleans each reachable hotel room: one in range that
// reaches it on its own floor or by a service lift spanning both floors, else the
// nearest in range, whose staff then ride the guest lifts (`guestLift`).
function cleanersOf(s, reach, shafts) {
  const out = new Map();
  const offices = s.structures.filter(x => x.type === 'housekeeping' && reach.has(x.id));
  if (!offices.length) return out;
  const service = shafts.filter(sh => TYPES[sh.type].staff);
  const byService = (a, b) => service.some(sh => sh.lo <= Math.min(a, b) && Math.max(a, b) <= sh.hi);
  for (const r of s.structures) {
    if (!TYPES[r.type].nightly || !reach.has(r.id)) continue;
    let best = null;
    for (const o of offices) {
      const d = Math.abs(o.floor - r.floor);
      if (d > HOUSEKEEPING_RANGE) continue;
      const guestLift = d > 0 && !byService(o.floor, r.floor);
      if (!best || (best.guestLift && !guestLift) || (best.guestLift === guestLift && d < best.d)) best = { office: o.id, guestLift, d };
    }
    if (best) out.set(r.id, { office: best.office, guestLift: best.guestLift });
  }
  return out;
}

// One hour of the hotel cycle. Housekeeping cleans first (so a room that checks
// out this hour stays dirty for at least a tick), then guests check out in the
// morning window and pay, then clean vacant rooms check in in the evening window.
function hotelHour(s, reach, rng) {
  const hour = hourOf(s.tick), weekend = isWeekend(s.tick);
  const rooms = s.structures.filter(x => TYPES[x.type].nightly && reach.has(x.id));
  let paid = 0;
  const cleaned = new Map();                  // office id -> rooms cleaned this hour
  for (const r of rooms) {
    const c = r.dirty && s.cleaners.get(r.id);
    if (!c || (cleaned.get(c.office) || 0) >= CLEAN_PER_HOUR) continue;
    cleaned.set(c.office, (cleaned.get(c.office) || 0) + 1);
    r.dirty = false;
  }
  const inWindow = ([a, b]) => hour >= a && hour <= b;
  for (const r of rooms) {
    if (r.occupied) {
      if (inWindow(HOTEL_CHECKOUT) && (hour === HOTEL_CHECKOUT[1] || rng() < HOTEL_CHECKOUT_CHANCE)) {
        r.occupied = false; r.dirty = true;
        const p = nightlyOf(r);
        paid += p; s.quarter.income.hotel = (s.quarter.income.hotel || 0) + p;
      }
    } else if (!r.dirty && inWindow(HOTEL_CHECKIN) &&
      rng() < HOTEL_CHECKIN_CHANCE * (weekend ? HOTEL_WEEKEND_FILL : 1) * RENT_LEVELS[r.rentLevel].fill * r.happy / HAPPY_NEUTRAL) {
      r.occupied = true;
    }
  }
  return paid;
}

// Diners per let food court at this hour: MEALS[hour] of the people within
// FOOD_RANGE floors, each person split evenly over the courts in range.
function dinersOf(s, reach, hour) {
  const share = MEALS[hour];
  const out = {};
  if (!share) return out;
  const courts = s.structures.filter(x => x.type === 'food' && x.occupied && reach.has(x.id));
  if (!courts.length) return out;
  for (const c of courts) out[c.id] = 0;
  for (const u of s.structures) {
    const people = TYPES[u.type].people;
    if (!people || !u.occupied || !reach.has(u.id)) continue;
    const near = courts.filter(c => Math.abs(c.floor - u.floor) <= FOOD_RANGE);
    for (const c of near) out[c.id] += people * share / near.length;
  }
  for (const id in out) out[id] = Math.round(out[id]);
  return out;
}

// `facilities` is the Set of reachable service types; a missing one caps the stars.
export function computeRating(population, strain, unreachableRatio, facilities = new Set(), poorShare = 0) {
  let stars = 1 + STAR_POP.filter(p => population >= p).length;
  for (const level in STAR_POOR_MAX) if (poorShare > STAR_POOR_MAX[level]) stars = Math.min(stars, level - 1);   // Sprint 15
  if (strain > 1) stars -= 1;
  if (unreachableRatio > VACANCY_PENALTY_RATIO) stars -= 1;
  for (const level in STAR_REQUIRES) if (STAR_REQUIRES[level].some(x => !facilities.has(x))) stars = Math.min(stars, level - 1);
  return Math.max(1, Math.min(5, stars));
}

// What the next star needs, each item met or missing: [{ id, label, met }]. Mirrors
// computeRating: the population bar, every service gate up to that star, lifts that
// keep up and few units cut off. `next` is null at 5 stars.
export function starNeeds(s) {
  const next = s.rating < 5 ? s.rating + 1 : null;
  if (!next) return { next, needs: [] };
  const reach = reachable(s);
  const units = s.structures.filter(x => TYPES[x.type].kind === 'unit');
  const cut = units.length ? units.filter(u => !reach.has(u.id)).length / units.length : 0;
  const pop = STAR_POP[next - 2];
  const needs = [{ id: 'pop', label: `${pop} people (now ${s.population})`, met: s.population >= pop }];
  for (const level in STAR_REQUIRES) {
    if (+level > next) continue;
    for (const type of STAR_REQUIRES[level]) needs.push({ id: type, label: `${TYPES[type].label} with a path to the lobby`, met: s.facilities.has(type) });
  }
  if (next >= STAR_VIP) needs.push({ id: 'vip', label: `A good VIP review (a clean ${TYPES.hotel.label.toLowerCase()} at Good happiness when the VIP calls, day ${VIP_DAY} of the quarter at ${VIP_HOUR}:00)`, met: s.vip?.review === 'good' });
  if (STAR_POOR_MAX[next] != null) needs.push({ id: 'mood', label: `At most ${Math.round(STAR_POOR_MAX[next] * 100)}% of tenants unhappy over the day (now ${Math.round((s.poorAvg || 0) * 100)}%)`, met: (s.poorAvg || 0) <= STAR_POOR_MAX[next] });
  needs.push({ id: 'strain', label: `Lifts keep up (load ${Math.round(s.strain * 100)}% of 100%)`, met: s.strain <= 1 });
  needs.push({ id: 'reach', label: `At most ${VACANCY_PENALTY_RATIO * 100}% of units cut off (now ${Math.round(cut * 100)}%)`, met: cut <= VACANCY_PENALTY_RATIO });
  return { next, needs };
}

// The first-run guide's three goals: a lift from the lobby floor up to floor 2 or
// higher, GUIDE_OFFICES offices let, and one let unit at Good happiness.
export function guideGoals(s) {
  const reach = reachable(s);
  const grid = buildGrid(s);
  const lift = guestShafts(s, grid).some(sh => sh.lo <= 1 && sh.hi >= 2 && reach.has(grid.get(key(sh.col, 1)).id));
  const offices = s.structures.filter(x => x.type === 'office' && x.occupied).length >= GUIDE_OFFICES;
  const happy = s.structures.some(x => TYPES[x.type].kind === 'unit' && x.occupied && x.happy >= HAPPY_GOOD);
  return [lift, offices, happy];
}

// Hourly take of a let unit at its rent level (a flat's take is its one-off sale).
export function takeOf(s, st) {
  const t = TYPES[st.type];
  const diners = t.perDiner ? t.perDiner * (s.diners[st.id] || 0) : 0;
  const guests = t.perGuest ? t.perGuest * (s.crowds[st.id] || 0) : 0;
  const trade = (t.perVisitor ? t.perVisitor * s.visitors : 0) + diners;
  // S7-4: shops and food courts lose trade when most of the people near them are poor.
  const hurt = (t.perVisitor || t.perDiner) && nearbyPoorShare(s, st) > TRADE_POOR_SHARE ? TRADE_PENALTY : 1;
  const econ = (ECONOMY[s.economy] || ECONOMY.normal).take;          // Sprint 15: a recession or a boom
  return Math.round((t.rent + trade * hurt + guests) * RENT_LEVELS[st.rentLevel].take * MOOD_TAKE[happyBand(st.happy)] * (s.brownout ? BROWNOUT_TAKE : 1) * econ);
}
// Share of the let people within TRADE_RANGE floors of `st` who are poor (0 when nobody is near).
export function nearbyPoorShare(s, st, range = TRADE_RANGE) {
  let n = 0, poor = 0;
  for (const x of s.structures) {
    if (!x.occupied || x.burnt || x.fire || !(TYPES[x.type].people > 0) || Math.abs(x.floor - st.floor) > range) continue;
    n++;
    if (happyBand(x.happy) === 'poor') poor++;
  }
  return n ? poor / n : 0;
}
// Units that cannot be reached from the lobby (Sprint 7, S7-6). Vacant shells count too: they are
// what the player has to fix.
export function cutOffCount(s, reach = reachable(s)) {
  return s.structures.filter(x => TYPES[x.type].kind === 'unit' && !reach.has(x.id)).length;
}

// Tower goals (Sprint 7, S7-5): four milestones. `stored` holds the ids earned on this device
// (the clean quarter is remembered there, because it spans quarters).
export function towerGoals(s, stored = []) {
  const reach = reachable(s);
  const guest = shaftsOf(s).filter(sh => !TYPES[sh.type].staff);
  const fourCars = guest.filter(sh => sh.cars >= LIFT_MAX_CARS).length;
  const lobbyShaft = s.structures.some(l => l.type === 'lobby' && l.floor > 1 && reach.has(l.id) &&
    guest.some(sh => sh.lo <= l.floor && sh.hi >= l.floor));
  const quiet = stored.includes('quiet');
  return [
    { id: 'pop500', label: 'Population 500', met: s.population >= 500, progress: `${Math.min(s.population, 500)} of 500` },
    { id: 'quiet', label: 'A quarter with no poor units', met: quiet, progress: quiet ? 'earned' : 'earned by a clean quarter' },
    { id: 'cars4', label: 'Four cars on every shaft', met: guest.length > 0 && fourCars === guest.length, progress: `${fourCars} of ${guest.length} shafts` },
    { id: 'skylobby', label: 'A sky lobby with its own shaft', met: lobbyShaft, progress: lobbyShaft ? 'done' : 'not yet' },
  ];
}

// Tenant mood at a glance: how many let units are good, fair and poor (Sprint 6).
export function moodCounts(s) {
  const n = { good: 0, fair: 0, poor: 0 };
  for (const st of s.structures) {
    if (TYPES[st.type].kind !== 'unit' || !st.occupied || st.burnt || st.fire) continue;
    n[happyBand(st.happy)]++;
  }
  return n;
}
export const priceOf = (st) => Math.round(TYPES[st.type].price * RENT_LEVELS[st.rentLevel].take);
// What a hotel room's guests pay at checkout.
export const nightlyOf = (st) => Math.round(TYPES[st.type].nightly * RENT_LEVELS[st.rentLevel].take);

// One game hour. `rng` is injectable so tests can force outcomes.
export function stepTick(s, rng = Math.random) {
  if (s.over) return { income: 0, upkeep: 0, net: 0, left: 0, report: null, fire: null, vip: null };   // G-29: game over
  const grid = buildGrid(s);   // structures do not change within a tick
  const reach = reachable(s, grid);
  let income = 0;
  let upkeep = 0;
  let left = 0;
  let sales = 0;
  const spread = [];                                                  // Sprint 15: units a fire spread to
  for (const st of s.structures) {
    const t = TYPES[st.type];
    if (t.kind === 'unit') {
      if (st.fire) {
        // G-26: burning. Security in range puts it out after FIRE_OUT_TICKS (the tenants come back
        // scared); otherwise the unit is a burnt shell after FIRE_BURN_TICKS.
        if (near(s, reach, 'security', st, SECURITY_RANGE)) {
          if (st.fire >= FIRE_OUT_TICKS) { st.fire = 0; st.happy = Math.max(0, st.happy - FIRE_SCARE); } else st.fire++;
        } else if (st.fire >= FIRE_BURN_TICKS) {
          st.fire = 0; st.burnt = true; st.occupied = false; st.unhappy = 0;
          if (!t.nightly) st.name = null;
        } else {
          st.fire++;
          // Sprint 15: a fire nobody puts out spreads to a neighbouring let unit every FIRE_SPREAD_TICKS hours.
          if (st.fire % FIRE_SPREAD_TICKS === 0) { const n = spreadTarget(s, st); if (n) { n.fire = 1; spread.push(n); } }
        }
      }
      else if (!reach.has(st.id)) {                                       // tenants walk out, and their name goes with them
        if (st.occupied && !t.nightly) st.name = null;
        st.occupied = false; st.unhappy = 0;
      }
      else if (st.burnt) { /* a shell: nobody moves in until it is repaired */ }
      else if (t.nightly) { /* hotel rooms let by the night: hotelHour below */ }
      else if (!st.occupied && rng() < FILL_CHANCE * RENT_LEVELS[st.rentLevel].fill * st.happy / HAPPY_NEUTRAL * fillFactor(s)) {
        st.occupied = true;
        st.tenant += 1;                                                    // a new tenant may bring a new business
        // A flat sells once; after the owner leaves, the next buyer pays them, not you.
        if (t.price && !st.sold) { st.sold = true; const p = priceOf(st); sales += p; s.quarter.income[st.type] = (s.quarter.income[st.type] || 0) + p; }
      }
    }
    if (t.upkeep) upkeep += t.upkeep;
  }
  sales += hotelHour(s, reach, rng);
  // Happiness eases toward what the lifts offer this hour; sours fast, forgives slowly.
  const service = liftService(s, reach, hourOf(s.tick), isWeekend(s.tick));
  for (const st of s.structures) {
    const sv = service[st.id];
    if (!sv) continue;
    const noise = noisePenalty(s, st);
    const staff = s.cleaners.get(st.id)?.guestLift ? STAFF_LIFT_PENALTY : 0;
    const dark = (s.brownout ? BROWNOUT_MOOD : 0) + (st.flooded > s.tick ? FLOOD_MOOD : 0);   // Sprint 15: a flooded unit too
    const target = Math.max(0, Math.min(100, 100 - WAIT_PENALTY * sv.wait - WALK_PENALTY_PER_FLOOR * sv.walk + RENT_LEVELS[st.rentLevel].happy
      - noise - staff - dark + perkBonus(s, st.id)));
    st.happy += (target - st.happy) * (target < st.happy ? HAPPY_FALL : HAPPY_RISE);
    if (!st.occupied || st.fire) { st.unhappy = 0; continue; }           // the tenants of a burning unit are out
    st.unhappy = st.happy < LEAVE_AT ? st.unhappy + 1 : 0;
    if (st.unhappy >= LEAVE_TICKS) {
      st.occupied = false; st.unhappy = 0; left++;
      s.reputation = (s.reputation || 0) + REPUTATION_PER_LEAVE;     // Sprint 15: word gets around
      if (TYPES[st.type].nightly) st.dirty = true; else st.name = null;
    }
  }
  // G-27: the VIP calls once a quarter and reviews the happiest reachable clean hotel room.
  // Sprint 7: only once the tower has a hotel room, or a good review to lose; an early tower
  // with no rooms (hotels unlock at 2 stars) gets no visit and no poor review.
  let vip = null;
  const vipCalls = s.vip?.review === 'good' || s.structures.some(r => TYPES[r.type].nightly);
  if (vipCalls && hourOf(s.tick) === VIP_HOUR && Math.floor((s.tick % QUARTER_TICKS) / HOURS_PER_DAY) === VIP_DAY - 1) {
    let best = -1;
    for (const r of s.structures) if (TYPES[r.type].nightly && !r.dirty && !r.burnt && reach.has(r.id)) best = Math.max(best, r.happy);
    // Sprint 14: the tower's prestige lifts (or sinks) the best room; bad press sinks the review.
    vip = best >= 0 && best + (s.prestige || 0) >= HAPPY_GOOD && (s.approval ?? APPROVAL_BASE) >= APPROVAL_PRESS ? 'good' : 'poor';
    s.vip = { review: vip, quarter: quarterOf(s.tick) };
  }
  // Sprint 15: the share of let units that are poor, averaged over about a day, for the rating.
  if (SIM.events) { const m = moodCounts(s), n = m.good + m.fair + m.poor; s.poorAvg = (s.poorAvg || 0) + ((n ? m.poor / n : 0) - (s.poorAvg || 0)) / STAR_MOOD_HOURS; }
  refreshDerived(s, reach, grid);
  income += sales;
  for (const st of s.structures) {
    const t = TYPES[st.type];
    if (t.kind !== 'unit' || !st.occupied || st.fire || st.flooded > s.tick) continue;   // no income while it burns or is flooded
    const take = takeOf(s, st);
    income += take;
    s.quarter.income[st.type] = (s.quarter.income[st.type] || 0) + take;
  }
  // Sprint 14: the power bill, paid with the upkeep.
  const bill = s.power?.bill || 0;
  upkeep += bill;
  s.quarter.power = (s.quarter.power || 0) + bill;
  s.quarter.upkeep += upkeep;
  s.quarter.left += left;
  s.lastNet = income - upkeep;
  s.cash += s.lastNet;
  // G-29: a loan takes LOAN_REPAY_SHARE of each positive hour until it is paid off.
  if (s.loan && s.lastNet > 0) {
    const pay = Math.min(s.loan.owed, Math.round(s.lastNet * LOAN_REPAY_SHARE));
    s.cash -= pay; s.loan.owed -= pay; s.quarter.loan += pay;
    if (s.loan.owed <= 0) s.loan = null;
  }
  s.tick += 1;
  let report = null;
  if (s.tick % QUARTER_TICKS === 0) {
    const q = s.quarter;
    const total = Object.values(q.income).reduce((a, b) => a + b, 0);
    // Sprint 15: the city's property tax on what the tower cost to build (not while events are off).
    q.tax = SIM.events ? taxOf(s) : 0;
    s.cash -= q.tax;
    // Below $0 at the quarter's end: the first time a loan is forced, with one open it is game over.
    let borrowed = 0;
    if (s.cash < 0) {
      if (s.loan) s.over = true;
      else { borrowed = LOAN_AMOUNT; s.loan = { owed: Math.round(LOAN_AMOUNT * LOAN_INTEREST) }; s.cash += borrowed; }
    }
    report = {
      quarter: quarterOf(s.tick - 1), income: { ...q.income }, upkeep: q.upkeep, power: q.power || 0, fines: q.fines || 0, repairs: q.repairs || 0, tax: q.tax || 0,
      net: total - q.upkeep - (q.fines || 0) - (q.repairs || 0) - (q.tax || 0),
      starsBefore: q.starsAt, starsAfter: s.rating, left: q.left,
      loan: q.loan, borrowed, owed: s.loan ? s.loan.owed : 0, over: s.over,
    };
    s.lastReport = report;
    s.quarter = newQuarter(s.rating);
  }
  // G-26: the fire roll, drawn last so the draws before it keep their order. Only once
  // security is unlocked and FIRE_MIN_UNITS units are let; one random let unit catches fire.
  let fire = null;
  if (isUnlocked(s, 'security')) {
    const lets = s.structures.filter(x => TYPES[x.type].kind === 'unit' && x.occupied && !x.fire && !x.burnt);
    // Sprint 14: risky units (food courts, the theme park) burn more often; sprinklers halve it.
    const plants = s.structures.filter(x => x.type === 'plant' && reach.has(x.id));
    const risks = lets.map(x => fireRiskOf(s, x, plants));
    const total = risks.reduce((a, b) => a + b, 0);
    if (lets.length >= FIRE_MIN_UNITS && rng() < FIRE_CHANCE * (total / lets.length)) {
      let pick = rng() * total, i = 0;
      while (i < lets.length - 1 && pick >= risks[i]) { pick -= risks[i]; i++; }
      fire = lets[i];
      fire.fire = 1;
    }
  }
  const events = SIM.events && s.tick >= EVENT_GRACE_TICKS ? stepEvents(s, rng, report) : null;
  return { income, upkeep, net: s.lastNet, left, report, fire, vip, spread, events };
}

// ---- Sprint 15: events -------------------------------------------------------------------------------
// Drawn after everything else in the tick, so the earlier draws keep their order. Returns what happened,
// for the cards: { breakdowns: [shaft], outage, flood, economy, inspection, buzz }.
function stepEvents(s, rng, report) {
  const out = { breakdowns: [], outage: false, flood: null, economy: null, inspection: null, buzz: null };
  const hour = hourOf(s.tick), day = Math.floor((s.tick % QUARTER_TICKS) / HOURS_PER_DAY) + 1;
  if (hour === 0) s.reputation = Math.max(0, (s.reputation || 0) - REPUTATION_DECAY);
  // Lifts break down, more often when they are over capacity.
  for (const sh of shaftsOf(s)) {
    if (TYPES[sh.type].staff || sh.broken) continue;
    if (rng() < LIFT_BREAK_CHANCE * (s.strain > 1 ? LIFT_BREAK_STRAIN : 1)) {
      for (const st of s.structures) if (st.col === sh.col && st.type === sh.type && st.floor >= sh.lo && st.floor <= sh.hi) st.broken = s.tick + LIFT_BREAK_HOURS;
      out.breakdowns.push(sh);
    }
  }
  // The city's power is cut.
  if (!(s.outage > s.tick) && rng() < OUTAGE_CHANCE) { s.outage = s.tick + OUTAGE_HOURS; out.outage = true; }
  // A pipe bursts in a let unit (half as likely within reach of a plant room).
  if (rng() < FLOOD_CHANCE) {
    const lets = s.structures.filter(x => TYPES[x.type].kind === 'unit' && x.occupied && !x.fire && !x.burnt && !(x.flooded > s.tick));
    if (lets.length) {
      const st = lets[Math.min(lets.length - 1, Math.floor(rng() * lets.length))];
      const plants = s.structures.filter(x => x.type === 'plant');
      if (!plants.some(p => Math.abs(p.floor - st.floor) <= PLANT_RANGE) || rng() < 0.5) { st.flooded = s.tick + FLOOD_HOURS; out.flood = st; }
    }
  }
  // A new quarter brings a new economy.
  if (report) {
    const r = rng();
    s.economy = r < ECONOMY.recession.chance ? 'recession' : r < ECONOMY.recession.chance + ECONOMY.boom.chance ? 'boom' : 'normal';
    out.economy = s.economy;
  }
  // The inspector calls once a quarter and fines every problem found.
  if (day === INSPECTION_DAY && hour === INSPECTION_HOUR && s.inspected !== quarterOf(s.tick)) {
    s.inspected = quarterOf(s.tick);
    const reach = reachable(s);
    const found = { poor: 0, dirty: 0, burnt: 0, cut: 0 };
    for (const st of s.structures) {
      if (TYPES[st.type].kind !== 'unit') continue;
      if (st.burnt) found.burnt++;
      else if (!reach.has(st.id)) found.cut++;
      else if (st.dirty) found.dirty++;
      else if (st.occupied && happyBand(st.happy) === 'poor') found.poor++;
    }
    const n = found.poor + found.dirty + found.burnt + found.cut, fine = n * finePer(s);
    s.cash -= fine; s.quarter.fines = (s.quarter.fines || 0) + fine;
    out.inspection = { fine, found };
  }
  // A day of protest while the neighbours object, or a viral day for a prestigious, well-liked tower.
  if (hour === BUZZ_HOUR && !(s.buzz && s.buzz.until > s.tick)) {
    const r = rng();
    const end = s.tick - hour + HOURS_PER_DAY;
    if (s.approval < APPROVAL_OBJECT && r < PROTEST_CHANCE) s.buzz = { kind: 'protest', until: end };
    else if (s.prestige >= VIRAL_PRESTIGE && s.approval >= VIRAL_APPROVAL && r < VIRAL_CHANCE) s.buzz = { kind: 'viral', until: end };
    if (s.buzz && s.buzz.until === end) out.buzz = s.buzz.kind;
  }
  if (out.breakdowns.length || out.outage || out.flood || out.inspection || out.buzz) refreshDerived(s, reachable(s));
  return out;
}

// The quarter's property tax: PROPERTY_TAX of the build price of everything standing.
export function taxOf(s) {
  let value = 0;
  for (const st of s.structures) value += TYPES[st.type].cost || 0;
  return Math.round(value * PROPERTY_TAX);
}
// Fines and lift repairs grow with the tower.
export const finePer = (s) => INSPECTION_FINE * Math.max(1, s.rating);
export const liftRepairCost = (s) => LIFT_REPAIR_COST * Math.max(1, s.rating);

// How readily vacant units let: the economy, and the tower's reputation after move-outs.
export function fillFactor(s) {
  const rep = Math.max(REPUTATION_FILL_MIN, 1 - (s.reputation || 0) * REPUTATION_FILL);
  return (ECONOMY[s.economy] || ECONOMY.normal).fill * rep;
}

// Where an unchecked fire goes next: a let unit right beside it on its floor, or directly above or
// below it; the lowest id first, so it is the same every time.
function spreadTarget(s, st) {
  const t = TYPES[st.type];
  let best = null;
  for (const x of s.structures) {
    if (x === st || TYPES[x.type].kind !== 'unit' || !x.occupied || x.fire || x.burnt) continue;
    const xt = TYPES[x.type];
    const sameFloor = x.floor <= st.floor + t.h - 1 && x.floor + xt.h - 1 >= st.floor && (x.col + xt.w === st.col || st.col + t.w === x.col);
    const stacked = (x.floor === st.floor + t.h || x.floor + xt.h === st.floor) && x.col < st.col + t.w && x.col + xt.w > st.col;
    if ((sameFloor || stacked) && (!best || x.id < best.id)) best = x;
  }
  return best;
}

// Fix a broken lift shaft now (the cell tapped, and the rest of its shaft).
export function repairLift(s, col, floor) {
  const sh = shaftsOf(s).find(x => x.col === col && x.lo <= floor && floor <= x.hi);
  if (!sh || !sh.broken) return { ok: false, reason: 'That lift is running' };
  const cost = liftRepairCost(s);
  if (s.cash < cost) return { ok: false, reason: `Need $${cost}` };
  s.cash -= cost; s.quarter.repairs = (s.quarter.repairs || 0) + cost;
  for (const st of s.structures) if (st.col === sh.col && st.type === sh.type && st.floor >= sh.lo && st.floor <= sh.hi) st.broken = 0;
  refreshDerived(s, reachable(s));
  return { ok: true, cost };
}

// Pump out and fix a flooded unit now.
export const floodRepairCost = (st) => Math.round(TYPES[st.type].cost * FLOOD_REPAIR_SHARE);
export function fixFlood(s, id) {
  const st = s.structures.find(x => x.id === id);
  if (!st || !(st.flooded > s.tick)) return { ok: false, reason: 'Nothing to fix' };
  const cost = floodRepairCost(st);
  if (s.cash < cost) return { ok: false, reason: `Need $${cost}` };
  s.cash -= cost; s.quarter.repairs = (s.quarter.repairs || 0) + cost;
  st.flooded = 0;
  refreshDerived(s, reachable(s));
  return { ok: true, cost };
}

// ---- People (agent model) ------------------------------------------------
// Lift riders as individual walkers. Each tick runs WALK_STEPS sub-steps: at
// the first, every let unit spawns its trips for the hour; each sub-step every
// shaft boards up to capacity x cars / WALK_STEPS walkers from its queue (FIFO)
// into its cars, and a ride lasts one sub-step. All of it is derived state:
// it is rebuilt when the shafts change and never saved.

function newTransit() {
  return {
    sig: '', shafts: [], feeders: [], lobbies: new Set(), serving: new Map(), reach: new Set(),
    riding: [], clock: 0, spawned: -1, done: 0, active: new Map(),
    stats: { trips: 0, wait: 0, gaveUp: 0 },   // finished trips and their summed queue hours
  };
}

// Rebuild the shaft records when the lift layout changes (dropping everyone in
// transit), and drop the walkers whose unit is gone, vacant or cut off.
function syncTransit(s, reach, shafts) {
  const t = s.transit;
  const lobbies = lobbyFloorsOf(s);
  const sig = shafts.map(sh => `${sh.col}:${sh.lo}:${sh.hi}:${sh.type}:${sh.cars}:${sh.closed.join('.')}`).join('|') +
    '/' + [...lobbies].sort((a, b) => a - b).join(',');
  t.reach = reach;
  if (sig !== t.sig) {
    t.sig = sig;
    t.lobbies = lobbies;
    t.feeders = feedersOf(shafts, lobbies);
    t.serving = new Map();
    t.shafts = shafts.map(sh => {
      const cap = TYPES[sh.type].capacity * sh.cars;
      return {
        col: sh.col, lo: sh.lo, hi: sh.hi, type: sh.type, closed: sh.closed, cap, perStep: cap / WALK_STEPS,
        credit: 0, next: 0, queue: [],
        cars: Array.from({ length: sh.cars }, () => ({ prev: sh.lo, at: sh.lo, to: sh.lo, n: 0 })),
      };
    });
    t.riding = [];
    t.active.clear();
    return;
  }
  let stale = false;
  const byId = t.active.size ? new Map(s.structures.map(x => [x.id, x])) : null;
  for (const id of t.active.keys()) {
    const u = byId.get(id);
    if (!u || !u.occupied || !reach.has(id)) { stale = true; break; }
  }
  if (!stale) return;
  const live = new Set(s.structures.filter(x => x.occupied && reach.has(x.id)).map(x => x.id));
  const keep = (w) => { if (live.has(w.unit)) return true; release(t, w); return false; };
  for (const sh of t.shafts) sh.queue = sh.queue.filter(keep);
  t.riding = t.riding.filter(keep);
}

function release(t, w) {
  const n = (t.active.get(w.unit) || 1) - 1;
  if (n > 0) t.active.set(w.unit, n); else t.active.delete(w.unit);
}

function finish(t, w) {
  t.stats.trips++;
  t.stats.wait += w.wait;
  release(t, w);
}

// Indices of the shafts that serve floor f, cached until the layout changes.
function servingOf(t, f) {
  let idx = t.serving.get(f);
  if (!idx) { idx = t.shafts.map((sh, i) => (serves(sh, f, t.lobbies) ? i : -1)).filter(i => i >= 0); t.serving.set(f, idx); }
  return idx;
}

// The legs [[shaft, from, to], ...] of one trip between the ground and floor f:
// the serving shaft (plus its feeder) with the shortest queue for its capacity.
function routeFor(t, idx, f, inbound) {
  const load = (i) => (t.shafts[i].queue.length + 1) / t.shafts[i].cap;
  let best = idx[0], feeder = -1, cost = Infinity;
  for (const i of idx) {
    const fs = t.feeders[i];
    let c = load(i), fi = -1;
    for (const j of fs) if (fi < 0 || load(j) < load(fi)) fi = j;
    if (fi >= 0) c += load(fi);
    if (c < cost) { cost = c; best = i; feeder = fi; }
  }
  const lo = entryOf(t.shafts[best]);
  if (feeder < 0) return inbound ? [[best, lo, f]] : [[best, f, lo]];
  return inbound ? [[feeder, 1, lo], [best, lo, f]] : [[best, f, lo], [feeder, lo, 1]];
}

// Trips for this hour: people x demand per let unit above the ground floor,
// rounded with `rng`, never more than the unit's people not already travelling.
// Offices travel in before noon and out after; flats the other way round.
function spawnTrips(s, t, rng) {
  const hour = hourOf(s.tick), weekend = isWeekend(s.tick);
  for (const u of s.structures) {
    const people = TYPES[u.type].people;
    if (!people || !u.occupied || u.floor === 1 || !t.reach.has(u.id)) continue;
    const x = people * demandAt(u.type, hour, weekend);
    let n = Math.floor(x);
    if (rng() < x - n) n++;
    n = Math.min(n, people - (t.active.get(u.id) || 0));
    if (n <= 0) continue;
    const idx = servingOf(t, u.floor);
    if (!idx.length) continue;
    const inbound = (u.type === 'office') === (hour < 12);
    for (let k = 0; k < n; k++) {
      const legs = routeFor(t, idx, u.floor, inbound);
      t.shafts[legs[0][0]].queue.push({ unit: u.id, legs, leg: 0, joined: t.clock, wait: 0, stress: 0, ride: false });
    }
    t.active.set(u.id, (t.active.get(u.id) || 0) + n);
  }
}

// One agent sub-step. Call WALK_STEPS times per tick, before stepTick.
export function stepWalkers(s, rng = Math.random) {
  const t = s.transit;
  if (t.spawned !== s.tick) { t.spawned = s.tick; t.done = 0; spawnTrips(s, t, rng); }
  // Last sub-step's riders step out: on to the next leg, or the trip is done.
  const arrived = t.riding;
  t.riding = [];
  for (const w of arrived) {
    w.ride = false;
    w.leg++;
    if (w.leg < w.legs.length) { w.joined = t.clock; t.shafts[w.legs[w.leg][0]].queue.push(w); }
    else finish(t, w);
  }
  const limit = GIVE_UP_HOURS * WALK_STEPS;
  for (const sh of t.shafts) {
    for (const c of sh.cars) { c.prev = c.to; c.at = c.to; c.n = 0; }
    sh.credit += sh.perStep;
    const n = Math.min(Math.floor(sh.credit), sh.queue.length);
    sh.credit -= n;
    if (n) {
      let j = 0;
      for (const w of sh.queue.splice(0, n)) {
        // Seats fill one by one through the sub-step: the j-th boarder waits (j + 0.5) / perStep of it.
        w.wait += (t.clock - w.joined + (j++ + 0.5) / sh.perStep) / WALK_STEPS;
        w.stress = Math.min(1, w.wait / GIVE_UP_HOURS);
        w.ride = true;
        const car = sh.cars[sh.next];
        sh.next = (sh.next + 1) % sh.cars.length;
        if (!car.n) { car.at = w.legs[w.leg][1]; car.to = w.legs[w.leg][2]; }
        car.n++;
        t.riding.push(w);
      }
    }
    if (!sh.queue.length) sh.credit -= Math.floor(sh.credit);   // unused seats do not bank
    // Whoever has queued GIVE_UP_HOURS without a car gives up and takes the stairs.
    let k = 0;
    while (k < sh.queue.length && t.clock - sh.queue[k].joined + 1 >= limit) k++;
    if (k) for (const w of sh.queue.splice(0, k)) { w.wait += limit / WALK_STEPS; t.stats.gaveUp++; finish(t, w); }
  }
  t.clock++;
  t.done++;
}

// Sub-steps already run for the current tick.
export const walkerStepsDone = (s) => (s.transit.spawned === s.tick ? s.transit.done : 0);

// The rest of this hour's sub-steps, then the hourly tick.
export function stepHour(s, rng = Math.random) {
  while (walkerStepsDone(s) < WALK_STEPS) stepWalkers(s, rng);
  return stepTick(s, rng);
}

// People in transit: queued at a door or riding a car.
export function inTransit(s) {
  const t = s.transit;
  let n = t.riding.length;
  for (const sh of t.shafts) n += sh.queue.length;
  return n;
}

// A walker's stress, 0..1: queue hours so far over GIVE_UP_HOURS.
export function stressOf(s, w) {
  if (w.ride) return w.stress;
  return Math.min(1, (w.wait + (s.transit.clock - w.joined) / WALK_STEPS) / GIVE_UP_HOURS);
}
export const stressBand = (x) => (x >= STRESS_HIGH ? 'stressed' : x >= STRESS_TENSE ? 'tense' : 'calm');

export function serialize(s) {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    state: {
      width: s.width, maxFloors: s.maxFloors, cash: s.cash, tick: s.tick, nextId: s.nextId, dug: s.dug,
      structures: s.structures.map(({ id, type, col, floor, occupied, happy, unhappy, cars, sold, rentLevel, closed, dirty, tenant, name, fire, burnt, broken, flooded }) =>
        ({ id, type, col, floor, occupied: !!occupied, happy, unhappy, cars, sold, rentLevel, closed: !!closed, dirty: !!dirty, tenant, name, fire: fire || 0, burnt: !!burnt, broken: broken || 0, flooded: flooded || 0 })),
      quarter: s.quarter,
      lastReport: s.lastReport,
      vip: s.vip, loan: s.loan, wonAt: s.wonAt, over: !!s.over,
      outage: s.outage || 0, economy: s.economy || 'normal', buzz: s.buzz || null, reputation: s.reputation || 0, inspected: s.inspected || 0,
    },
  };
}

// Returns a fresh state, or null when the blob is not something we wrote.
// Version 1 (no happiness, no report) loads with every unit at neutral; version 2
// (no cars, sales or rent levels) loads with one car per shaft and normal rent; version 3
// (no closed stops) loads with every stop open; version 4 (no basement) loads with nothing dug
// and every hotel room clean; version 5 (no tenants or names) loads with tenant 0 and no names; version 6
// (no fires, VIP, loan or crown) loads with nothing burning and, at 4 stars or more, a good VIP review.
// Walkers are never saved; `maxFloors` is always MAX_FLOORS. Imported files are untrusted: every field is checked.
export function deserialize(blob) {
  if (!blob || typeof blob !== 'object' || ![1, 2, 3, 4, 5, 6, 7, SAVE_VERSION].includes(blob.version)) return null;
  const d = blob.state;
  if (!d || typeof d !== 'object' || !Array.isArray(d.structures)) return null;
  if (!Number.isFinite(d.cash) || !Number.isInteger(d.tick) || !Number.isInteger(d.nextId)) return null;
  const s = newGame();
  s.structures = [];
  s.cash = d.cash;
  s.tick = d.tick;
  s.nextId = d.nextId;
  if (Number.isInteger(d.width)) s.width = d.width;
  s.dug = Number.isInteger(d.dug) ? Math.max(0, Math.min(BASEMENT_LEVELS, d.dug)) : 0;
  for (const r of d.structures) {
    if (!r || !TYPES[r.type] || !Number.isInteger(r.col) || !Number.isInteger(r.floor) || !Number.isInteger(r.id)) return null;
    if (r.floor < 1 - s.dug) return null;     // below the dug basement: not something we wrote
    const burnt = !!r.burnt;
    s.structures.push({
      id: r.id, type: r.type, col: r.col, floor: r.floor, occupied: !!r.occupied && !burnt,
      happy: Number.isFinite(r.happy) ? Math.max(0, Math.min(100, r.happy)) : HAPPY_NEUTRAL,
      unhappy: Number.isInteger(r.unhappy) ? r.unhappy : 0,
      cars: Number.isInteger(r.cars) && r.cars > 0 ? r.cars : 0,
      sold: !!r.sold,
      rentLevel: RENT_LEVELS[r.rentLevel] ? r.rentLevel : 'normal',
      closed: !!r.closed,
      dirty: !!r.dirty,
      tenant: Number.isInteger(r.tenant) && r.tenant >= 0 ? r.tenant : 0,
      name: typeof r.name === 'string' && r.name.length <= NAME_MAX ? cleanName(r.name) : null,
      fire: Number.isInteger(r.fire) && !burnt ? Math.max(0, Math.min(FIRE_BURN_TICKS, r.fire)) : 0,
      burnt,
      broken: Number.isInteger(r.broken) && r.broken > d.tick ? Math.min(r.broken, d.tick + LIFT_BREAK_HOURS) : 0,      // v8
      flooded: Number.isInteger(r.flooded) && r.flooded > d.tick ? Math.min(r.flooded, d.tick + FLOOD_HOURS) : 0,
    });
  }
  if (!s.structures.some(x => x.type === 'lobby' && x.floor === 1)) return null;
  const q = d.quarter;
  if (q && typeof q === 'object' && q.income && typeof q.income === 'object') {
    s.quarter = newQuarter(Number.isInteger(q.starsAt) ? q.starsAt : 1);
    for (const k in s.quarter.income) if (Number.isFinite(q.income[k])) s.quarter.income[k] = q.income[k];
    if (Number.isFinite(q.upkeep)) s.quarter.upkeep = q.upkeep;
    if (Number.isFinite(q.power)) s.quarter.power = q.power;
    if (Number.isFinite(q.fines)) s.quarter.fines = q.fines;
    if (Number.isFinite(q.repairs)) s.quarter.repairs = q.repairs;
    if (Number.isFinite(q.tax)) s.quarter.tax = q.tax;
    if (Number.isInteger(q.left)) s.quarter.left = q.left;
    if (Number.isFinite(q.loan)) s.quarter.loan = q.loan;
  }
  if (d.lastReport && typeof d.lastReport === 'object') s.lastReport = d.lastReport;
  // v7 fields, each clamped; an older save gets the VIP grandfathering below.
  const v = d.vip;
  s.vip = v && typeof v === 'object' && (v.review === 'good' || v.review === 'poor') && Number.isInteger(v.quarter) ? { review: v.review, quarter: v.quarter } : null;
  s.loan = d.loan && typeof d.loan === 'object' && Number.isFinite(d.loan.owed) && d.loan.owed > 0 ? { owed: d.loan.owed } : null;
  s.wonAt = Number.isInteger(d.wonAt) ? d.wonAt : null;
  s.over = !!d.over;
  // v8 fields (Sprint 15), each clamped.
  s.outage = Number.isInteger(d.outage) && d.outage > d.tick ? Math.min(d.outage, d.tick + OUTAGE_HOURS) : 0;
  s.economy = ECONOMY[d.economy] ? d.economy : 'normal';
  s.buzz = d.buzz && typeof d.buzz === 'object' && (d.buzz.kind === 'protest' || d.buzz.kind === 'viral') && Number.isInteger(d.buzz.until) && d.buzz.until > d.tick
    ? { kind: d.buzz.kind, until: Math.min(d.buzz.until, d.tick + HOURS_PER_DAY) } : null;
  s.reputation = Number.isFinite(d.reputation) ? Math.max(0, Math.min(50, d.reputation)) : 0;
  s.inspected = Number.isInteger(d.inspected) ? d.inspected : 0;
  if (blob.version < 7) s.vip = { review: 'good', quarter: quarterOf(s.tick) };
  refreshDerived(s, reachable(s));
  if (blob.version < 7 && s.rating < STAR_VIP) { s.vip = null; refreshDerived(s, reachable(s)); }
  if (!q) s.quarter.starsAt = s.rating;
  return s;
}
