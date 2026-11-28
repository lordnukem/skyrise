// Wires the pure simulation to the renderer, input and UI, and runs the clock.

import {
  TICK_MS, AUTOSAVE_TICKS, TYPES, DEMAND, WAIT_BUSY, SPEEDS, UNLOCK_AT, LIFT_CAR_COST, RENT_LEVELS, WALK_STEPS, FOOD_RANGE, ESCALATOR_WALK,
  DIG_COST, BASEMENT_LEVELS, HOTEL_CHECKIN, HOTEL_CHECKOUT, TRANSIT_VISITORS, CONFIRM_ARM_MS, SLOT_COUNT, GUIDE_OFFICES,
  FESTIVAL_REFRESH_MS, LANDMARK_MIN_FLOOR, LANDMARK_VISITORS, FIRE_BURN_TICKS, LOAN_AMOUNT, CELL_W, CELL_H,
  IMPACTS, NOISE_PENALTY, NOISE_SENSITIVE, ATTRACTIONS, APPROVAL_OBJECT, APPROVAL_BLOCK, APPROVAL_POPULAR, APPROVAL_PRESS, PLANT_SUPPLY, OBJECTION_COST,
  ECONOMY, INSPECTION_DAY, PROTEST_VISITORS, VIRAL_VISITORS, FLOOD_MOOD, STAR_POOR_MAX,
} from './constants.js';
import {
  newGame, place, demolish, structureAt, reachable, happyBand, addCar, cycleRent, takeOf, priceOf, shaftsOf, isUnlocked,
  stepHour, stepWalkers, walkerStepsDone, toggleStop, dig, floorName, nightlyOf, LOWEST_FLOOR,
  previewDemolish, renameUnit, starNeeds, guideGoals, startFire, repair, repairCost, hourOf, moodCounts, cutOffCount, towerGoals, connectsHere,
  costOf, noisePenalty, fireRiskOf,
  repairLift, fixFlood, floodRepairCost, liftRepairCost, finePer, taxOf, fillFactor,
} from './sim.js';
import { createAudio, trackFor } from './audio.js';
import { nameOf, tenantOf } from './tenants.js';
import { draftTap } from './draft.js';
import { festivalsOn, fireworksNight, weatherAt, parseOverrides, GREETINGS } from './seasons.js';
import { createRenderer } from './render.js';
import { attachInput } from './input.js';
import { createUI, toolbarCollapsed } from './ui.js';
import { createNotifier, vipStars, vipQuote } from './notify.js';
import { prefersReducedMotion } from './anim.js';
import {
  saveGame, loadGame, clearGame, loadTheme, saveTheme, activeSlot, setActiveSlot, slotInfo, exportTower, importTower,
  guideDismissed, dismissGuide, loadToolbar, saveToolbar, greetedOn, markGreeted, loadGoals, addGoals,
} from './storage.js';

const canvas = document.getElementById('view');
const renderer = createRenderer(canvas);
// Sound and music (Sprint 8). The first tap unlocks audio (later taps resume it if the browser
// suspended it); the menu toggles it; a hidden page is silent.
const audio = createAudio();
document.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
document.addEventListener('keydown', () => audio.unlock(), { capture: true });
document.addEventListener('visibilitychange', () => audio.suspend(document.hidden));

const THEME_BG = { light: '#eef1f5', dark: '#0f141c' };
let theme = loadTheme() || '';           // '' = follow the OS
applyTheme(theme);

let state = loadGame();
const resumed = !!state;
if (!state) state = newGame();

const view = { tool: 'office', selected: null, hover: null, draft: null, // draft: UI only, never in state (G-43)
  festivals: [], fireworks: false, weather: 'clear' };                 // visual only (G-40, G-41), never saved

// Dev overrides (?date=, ?festival=, ?weather=), parsed once; harmless in production.
const overrides = parseOverrides(location.search);
// Sprint 5c dev overrides: `?fire=` sets a let unit alight (an id, or the first let unit; on an
// empty plot it builds one office to burn), `?over=` forces the game-over sheet.
const devParams = new URLSearchParams(location.search);
if (devParams.has('fire')) {
  const id = +devParams.get('fire');
  let st = state.structures.find(x => x.id === id && x.occupied) || state.structures.find(x => TYPES[x.type].kind === 'unit' && x.occupied);
  if (!st) {
    const left = state.structures.filter(x => x.type === 'lobby' && x.floor === 1).reduce((m, x) => Math.min(m, x.col), Infinity);
    state.cash += TYPES.stairs.cost + TYPES.office.cost;
    place(state, 'stairs', left - 1, 1);
    const r = place(state, 'office', left, 2);
    if (r.ok) { st = r.structure; st.occupied = true; st.tenant = 1; }
  }
  if (st) startFire(state, st.id);
}
if (devParams.has('over')) state.over = true;
// Festivals follow the device date, re-read every FESTIVAL_REFRESH_MS. Returns a greeting
// the first time a festival day is seen on this device, otherwise ''.
function refreshSeason() {
  const date = overrides.date || new Date();
  view.festivals = overrides.festivals || festivalsOn(date);
  view.fireworks = overrides.festivals ? view.festivals.some(f => f === 'newyear' || f === 'cny' || f === 'merdeka')
    : fireworksNight(date, view.festivals);
  if (!view.festivals.length) return '';
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  if (greetedOn(day)) return '';
  markGreeted(day);
  return view.festivals.map(f => (f === 'merdeka' && date.getMonth() === 8 && date.getDate() === 16 ? 'Selamat Hari Malaysia!' : GREETINGS[f])).join(' ');
}
const firstGreeting = refreshSeason();
setInterval(() => { const g = refreshSeason(); if (g) cards.show({ kind: 'festival', title: 'Happy holidays!', body: g, key: 'festival' }); }, FESTIVAL_REFRESH_MS);
const weatherNow = () => overrides.weather || weatherAt(state.tick, view.festivals);
view.weather = weatherNow();
let cardMode = null;                     // 'inspect' while an inspect card is open (it refreshes each hour), 'confirm' for demolish
let speed = 1, runSpeed = 1;             // index into SPEEDS; runSpeed is the last non-zero one
const paused = () => SPEEDS[speed] === 0;
const tickMs = () => TICK_MS / SPEEDS[speed];
const opts = () => ({ paused: paused(), theme, speed, weather: weatherNow() });
let lastTickAt = performance.now();
let rafId = 0;

function setSpeed(i) {
  speed = i;
  if (SPEEDS[i]) runSpeed = i;
  lastTickAt = performance.now();
  ui.update(state, opts());
}

const ui = createUI({
  onTool(id) {
    // Tapping the selected tool again cancels its draft; another tool clears it too.
    if (id === view.tool && view.draft) { setDraft(null); return ui.status('Draft cancelled.'); }
    view.tool = id; ui.setTool(id); setDraft(null); closeCard(); describeTool(id);
    audio.play('select');
  },
  onDraftCancel() { setDraft(null); ui.status('Draft cancelled.'); },
  onToolbar(collapsed) { saveToolbar(collapsed); requestAnimationFrame(onResize); },
  collapsed: toolbarCollapsed(loadToolbar(), !resumed, window.innerWidth),
  onSpeed: setSpeed,
  onStars() { openTowerSheet(); },
  onGuideClose() { dismissGuide(); },
  onOver(action) {                         // the game-over sheet (G-29): load another tower, or start again
    if (action === 'towers') openTowersSheet();
    if (action === 'new') { clearGame(); switchTo(newGame()); ui.status('New plot. Build stairs or a lift beside the lobby, then lease units above it.', true); }
  },
  onMenu(action) {
    if (action === 'save') ui.status(saveGame(state) ? `Saved to slot ${activeSlot()}.` : 'Could not save: storage unavailable.');
    if (action === 'tower') openTowerSheet();
    if (action === 'goals') openGoalsSheet();
    if (action === 'towers') openTowersSheet();
    if (action === 'pause') setSpeed(paused() ? runSpeed : 0);
    if (action === 'theme') { theme = theme === '' ? 'light' : theme === 'light' ? 'dark' : ''; applyTheme(theme); saveTheme(theme); ui.update(state, opts()); }
    if (action === 'sound') { audio.toggle(); soundLabel(); ui.status(audio.isOn() ? 'Sound on.' : 'Sound off.'); }
    if (action === 'recenter') renderer.recenter(state);
    if (action === 'new') {
      if (!confirm('Start a new tower? The current one is erased.')) return;
      clearGame();
      switchTo(newGame());
      ui.status('New plot. Build stairs or a lift beside the lobby, then lease units above it.', true);
    }
  },
});

function closeCard() { view.selected = null; cardMode = null; ui.hideCard(); }

// The placement draft (G-43): shown on the canvas and as a label in the toolbar.
function setDraft(d) {
  view.draft = d;
  ui.draft(d ? `Tap again to build $${d.cost.toLocaleString()}` : null);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && view.draft) setDraft(null); });

// Swap in another tower (a slot, an import or a new plot).
function switchTo(next) {
  state = next;
  winShown = state.wonAt != null;           // a tower loaded with its crown does not replay the win
  overShown = false;
  ui.hideOver();
  setDraft(null);
  closeCard();
  renderer.reset();
  renderer.recenter(state);
  ui.update(state, opts());
  updateGuide();
}

// G-28 and G-29: the win sheet shows once per crowning, the game-over sheet while `over` is set.
let winShown = state.wonAt != null, overShown = false;
let poorWarned = false;                  // Sprint 6: the poor-mood warning shows once per dip
let cutWarned = false;                   // Sprint 7 (S7-6): the cut-off warning shows once per episode
let quarterHadPoor = false;              // Sprint 7 (S7-5): any poor unit in the quarter so far
function checkEnds() {
  if (state.wonAt != null && !winShown) {
    winShown = true;
    audio.play('win');
    saveGame(state);
    ui.showWin(`The ${TYPES.landmark.label} crowns a five-star tower. ${state.population} people live and work here, and ${state.visitors} visitors come every hour. The tower keeps running: build on, or start another in the Towers sheet. Tower goals are in the menu.`);
  }
  if (state.over && !ui.sheetOpen()) {     // re-shown whenever the player closes the Towers sheet without loading
    if (!overShown) { saveGame(state); audio.play('gameover'); }
    overShown = true;
    ui.showOver(`The quarter ended below $0 with a loan still open${state.loan ? ` ($${Math.round(state.loan.owed).toLocaleString()} owed)` : ''}. The clock has stopped. Load another tower, or start a new one.`);
  }
}
ui.setTool(view.tool);
function soundLabel() {
  const b = document.querySelector('[data-action="sound"]');
  if (b) b.textContent = `Sound: ${audio.isOn() ? 'on' : 'off'}`;
}
soundLabel();

function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  // Keep the browser chrome colour in step with a pinned theme.
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    const own = m.media.includes('dark') ? 'dark' : 'light';
    m.content = THEME_BG[t || own];
  }
  renderer.refreshTheme();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderer.refreshTheme());

function describeTool(id) {
  const t = TYPES[id];
  if (id === 'car') return ui.status(`Add car: tap a lift shaft, $${LIFT_CAR_COST.toLocaleString()}. Each car raises the shaft's capacity.`);
  if (id === 'dig') return ui.status(state.dug >= BASEMENT_LEVELS ? `Dig: all ${BASEMENT_LEVELS} basement levels are dug.`
    : `Dig: tap ${floorName(-state.dug)} below the ground, $${DIG_COST.toLocaleString()} a level. Each level needs the one above it.`);
  if (id === 'demolish') return ui.status('Demolish: tap a structure to see its refund, then confirm. Half the cost back; a sold flat gives none.');
  if (!t) return ui.status('Inspect: tap any room to see how it is doing.');
  if (!isUnlocked(state, id)) return ui.status(`${t.label}: unlocks at ${UNLOCK_AT[id]} stars.${impactText(id)}`);
  const extra = t.kind === 'unit' ? (t.price ? `, sells for $${t.price.toLocaleString()}` : t.rent ? `, $${t.rent}/hour when let`
    : t.nightly ? `, $${t.nightly} a night` : t.perGuest ? ', earns per guest' : t.perDiner ? ', earns per diner' : ', earns per visitor')
    : t.upkeep ? `, $${t.upkeep}/hour upkeep` : '';
  const note = id === 'express' ? ' Stops only at lobbies.' : id === 'security' ? ' Needed for 3 stars.'
    : id === 'food' ? ` Feeds lunch and dinner crowds from ${FOOD_RANGE} floors around it.`
    : id === 'escalator' ? ` Joins two floors; climbing it costs ${ESCALATOR_WALK * 100}% of a flight of stairs.`
    : id === 'floor' ? ' A bare slab: build on it later. It may hang beside a building to span a gap.'
    : id === 'hotel' ? ` Guests check in ${HOTEL_CHECKIN[0]}-${HOTEL_CHECKIN[1]}h, pay at checkout ${String(HOTEL_CHECKOUT[0]).padStart(2, '0')}-${HOTEL_CHECKOUT[1]}h and leave it dirty.`
    : id === 'housekeeping' ? ` Cleans hotel rooms within ${t.range} floors; give it a service lift.`
    : id === 'servicelift' ? ' Staff only: keeps housekeeping out of the guest lifts.'
    : id === 'hall' ? ' Events on weekday evenings and weekend afternoons.'
    : id === 'parking' ? ` Basement only. ${t.spaces} spaces: offices and flats with one are happier.`
    : id === 'transit' ? ` Basement only. Brings ${TRANSIT_VISITORS} visitors; needed for 5 stars.`
    : id === 'clinic' || id === 'plant' ? ` Lifts happiness within ${t.range} floors; needed for 4 stars.`
    : id === 'landmark' ? ` One per tower, on floor ${LANDMARK_MIN_FLOOR} or higher with support under all ${t.w} columns; brings ${LANDMARK_VISITORS} visitors and crowns a five-star tower.`
    : id === 'cinema' ? ` Brings ${t.draw} visitors; films at 14, 17, 20 and 22h (and 11h at weekends), ${t.seats} seats.`
    : t.draw ? ` Brings ${t.draw} visitors to the tower while let.`
    : t.span ? ` Climbs up to ${t.span} floors. Inspect a stop to close it.` : '';
  const cost = costOf(state, id);
  const objected = cost > t.cost ? ` (+${Math.round((OBJECTION_COST - 1) * 100)}%: the neighbours object)` : '';
  ui.status(`${t.label}: ${t.w}x${t.h}, $${cost.toLocaleString()}${objected}${extra}.${note}${impactText(id)}`);
}

// Sprint 14: a type's impacts in words, for the tool hint and the inspect card.
const NOISE_WORD = ['quiet', 'a little noisy', 'noisy', 'very loud'];
function impactText(type) {
  const i = IMPACTS[type];
  if (!i || (!i.noise && !i.power && !i.approval && !i.prestige)) return '';
  const parts = [NOISE_WORD[i.noise]];
  if (i.power) parts.push(`power ${i.power}`);
  if (i.fire >= 2) parts.push(i.fire >= 3 ? 'high fire risk' : 'raised fire risk');
  if (i.approval) parts.push(`neighbours ${i.approval > 0 ? '+' : ''}${i.approval}`);
  if (i.prestige) parts.push(`prestige ${i.prestige > 0 ? '+' : ''}${i.prestige}`);
  return ` Impact: ${parts.join(', ')}.`;
}
function approvalWord(a) {
  return a >= APPROVAL_POPULAR ? 'popular: +10% visitors' : a < APPROVAL_BLOCK ? 'furious: no new attractions, builds cost more'
    : a < APPROVAL_OBJECT ? 'objecting: builds cost more' : a < APPROVAL_PRESS + 10 ? 'uneasy' : 'content';
}

function describe(st) {
  const t = TYPES[st.type];
  const reach = reachable(state).has(st.id);
  const path = reach ? '' : ' (no path to lobby)';
  if (t.span) {
    const sh = shaftsOf(state).find(x => x.col === st.col && x.lo <= st.floor && st.floor <= x.hi);
    return `${t.label} shaft, ${sh.lo < 1 ? `${floorName(sh.lo)} to ${sh.hi}` : `floors ${sh.lo}-${sh.hi}`}, ${sh.cars} car${sh.cars > 1 ? 's' : ''}${path}.`;
  }
  if (t.range) return `${t.label} on ${floorName(st.floor)}: covers ${floorName(Math.max(LOWEST_FLOOR, st.floor - t.range))} to ${floorName(Math.min(state.maxFloors, st.floor + t.range))}${path}.`;
  if (t.spaces) {
    let used = 0;
    for (const v of state.perks.values()) if (v[0] === 'parking') used++;
    const parks = state.structures.filter(x => x.type === 'parking' && reachable(state).has(x.id)).length;
    return `${t.label} on ${floorName(st.floor)}: ${t.spaces} spaces; ${used} of ${parks * t.spaces} taken across the tower${path}.`;
  }
  if (t.kind !== 'unit') return `${t.label} on ${floorName(st.floor)}${path}.`;
  if (!reach) return `${t.label}, ${floorName(st.floor)}: no path to the lobby, so nobody comes.`;
  if (!st.occupied) return `${t.label}, ${floorName(st.floor)}: vacant, waiting for a tenant.`;
  return `${t.label}, ${floorName(st.floor)}: let, ${t.people} people, $${takeOf(state, st)}/hour.`;
}

// The inspect card for a reachable unit: happiness, why, rent and people.
function showCard(st) {
  const t = TYPES[st.type];
  const sv = state.service[st.id];
  const band = happyBand(st.happy);
  const peak = DEMAND[st.type] ? DEMAND[st.type].peak : DEMAND.office.peak;
  const walk = Math.round(sv.walk * 10) / 10;   // escalator floors count a fraction
  const cleaner = state.cleaners.get(st.id);
  const why = sv.walk > 0 ? `${walk} floor${walk === 1 ? '' : 's'} by stairs`
    : sv.peak >= WAIT_BUSY ? `Lift busy at ${String(peak).padStart(2, '0')}:00`
    : state.noisy.has(st.id) ? `Noise (level ${state.noise.get(st.id)})`
    : cleaner?.guestLift ? 'Staff use the guest lift'
    : 'Lift keeps up';
  const money = t.price ? ['Sale', st.sold ? `sold $${priceOf(st).toLocaleString()}` : `asking $${priceOf(st).toLocaleString()}`]
    : t.nightly ? ['Per night', `$${nightlyOf(st)}`]
    : [t.perVisitor || t.perDiner || t.perGuest ? 'Takings' : 'Rent', st.occupied ? `$${takeOf(state, st)}/h` : 'vacant'];
  const rows = [
    ['Happiness', `${band[0].toUpperCase()}${band.slice(1)} · ${Math.round(st.happy)}`, band],
    ['Why', why, 'wide'],
    money,
  ];
  if (t.nightly) {
    // A hotel room: guests in, dirty (waiting for housekeeping) or clean and free.
    rows.push(['Room', st.occupied ? 'guests in' : st.dirty ? 'dirty' : 'clean', st.dirty ? 'poor' : '']);
    if (st.dirty && !cleaner) rows.push(['Cleaner', `none within ${TYPES.housekeeping.range} floors`, 'poor']);
    rows.push(['Guests', st.occupied ? String(t.guests) : '0']);
  } else {
    rows.push(['People', st.occupied ? String(t.people) : '0']);
  }
  // Sprint 14: what this unit hears, draws and brings.
  const heard = noisePenalty(state, st);
  if (heard) rows.push(['Noise', `-${Math.round(heard)} happiness (level ${state.noise.get(st.id)})`, 'fair']);
  if (t.draw) rows.push(['Brings', st.occupied ? `${t.draw} visitors` : 'nobody while vacant']);
  const imp = IMPACTS[st.type];
  if (imp) rows.push(['Impact', `${NOISE_WORD[imp.noise]}, power ${imp.power}${imp.fire >= 2 ? ', fire risk ' + (imp.fire >= 3 ? 'high' : 'raised') : ''}`, 'wide']);
  const perks = state.perks.get(st.id);
  if (perks) rows.push(['Extras', perks.map(p => (p === 'parking' ? 'parking space' : p === 'plant' ? 'plant room' : p)).join(', '), 'wide']);
  // G-26: a burning unit says so; a burnt shell offers Repair instead of the usual actions.
  const security = state.facilities.has('security');
  if (st.fire) rows.splice(1, 0, ['Fire', `burning ${st.fire} h${security ? '' : `, burnt out after ${FIRE_BURN_TICKS}`}`, 'poor']);
  if (st.burnt) rows.splice(1, 0, ['Burnt out', 'a shell: repair it to let it again', 'poor']);
  const flooded = st.flooded > state.tick;                            // Sprint 15: a burst pipe
  if (flooded) rows.splice(1, 0, ['Flooded', `no income, -${FLOOD_MOOD} happiness for ${st.flooded - state.tick} h`, 'poor']);
  // The title is the tenant's name; a vacant unit has none (hotel rooms keep theirs).
  const named = st.occupied || t.nightly;
  const biz = tenantOf(st);
  rows.unshift([`${t.label}, ${floorName(st.floor)}`, named && biz && !t.nightly && st.type !== 'flat' ? biz.label : '']);
  const actions = st.burnt ? [{ label: `Repair $${repairCost(st).toLocaleString()}`, onClick() {
    const res = repair(state, st.id);
    audio.play(res.ok ? 'repair' : 'error');
    ui.status(res.ok ? `Repaired ${t.label} on ${floorName(st.floor)} for $${res.cost.toLocaleString()}.` : res.reason + '.');
    ui.update(state, opts());
    showCard(st);
  } }] : [{ label: `Rent: ${RENT_LEVELS[st.rentLevel].label}`, onClick() { cycleRent(state, st.id); showCard(st); } }];
  if (flooded) actions.unshift({ label: `Pump out $${floodRepairCost(st).toLocaleString()}`, onClick() { pumpOut(st); showCard(st); } });
  if (named && !st.burnt) actions.push({ label: 'Rename', onClick() { renameCard(st); } });
  cardMode = 'inspect';
  ui.showCard(st.burnt ? `Burnt ${t.label.toLowerCase()}` : named ? nameOf(st) : `${t.label} to let`, rows, actions);
}

function renameCard(st) {
  ui.editTitle(st.name || nameOf(st), (text) => {
    const res = renameUnit(state, st.id, text);
    if (res.ok) { saveGame(state); ui.status(res.name ? `Renamed to ${res.name}.` : 'Name reset.'); }
    showCard(st);
  }, () => showCard(st));
}

// What the confirm card and the toast call a structure.
function nameFor(st) {
  const t = TYPES[st.type];
  if (t.kind === 'unit' && (st.occupied || t.nightly)) return nameOf(st);
  return `${t.label} on ${floorName(st.floor)}`;
}

// Demolish goes through one confirm card, from the tool or a long-press. Nothing
// is removed until Demolish is tapped, and it ignores taps for CONFIRM_ARM_MS.
function openConfirm(st) {
  const pre = previewDemolish(state, st.id);
  if (!pre.ok) {
    ui.status(pre.reason + '.');
    if (navigator.vibrate) navigator.vibrate([10, 40, 10]);
    return;
  }
  const t = TYPES[st.type];
  const who = pre.evicted ? `${pre.evicted} ${t.guests ? 'guest' : 'people'}${t.guests && pre.evicted > 1 ? 's' : ''}` : pre.occupied ? 'the tenant' : 'nobody';
  const rows = [
    ['Refund', `$${pre.refund.toLocaleString()}`, pre.refund ? '' : 'poor'],
    ['Moving out', who, pre.occupied ? 'fair' : ''],
  ];
  if (st.type === 'flat' && st.sold) rows.push(['Sold flat', 'the owner paid for it: no refund', 'wide']);
  if (pre.cut.length) rows.push(['Cut off', `${pre.cut.length} unit${pre.cut.length > 1 ? 's' : ''} lose${pre.cut.length > 1 ? '' : 's'} their path to the lobby`, 'poor']);
  view.selected = st.id;
  cardMode = 'confirm';
  ui.showCard(`Demolish ${nameFor(st)}?`, rows, [
    { label: 'Demolish', danger: true, armMs: CONFIRM_ARM_MS, onClick() { doDemolish(st); } },
    { label: 'Keep', onClick() { closeCard(); } },
  ]);
}

function doDemolish(st) {
  const label = nameFor(st);
  const res = demolish(state, st.id);
  if (res.ok) { renderer.onDemolished(state, st); audio.play('demolish'); }
  ui.status(res.ok ? `Demolished ${label}, refunded $${res.refund.toLocaleString()}.${res.evicted ? ` ${res.evicted} ${res.evicted > 1 ? 'people' : 'person'} moved out.` : ''}` : res.reason + '.');
  if (navigator.vibrate) navigator.vibrate(res.ok ? 20 : [10, 40, 10]);
  closeCard();
  ui.update(state, opts());
}

// Tower sheet: population by type, the next star's needs, and the mini map.
function openTowerSheet() {
  const reach = reachable(state);
  const rows = [['Population', `${state.population} people`, 'total']];
  const mood = moodCounts(state);                      // Sprint 6: how the tenants feel
  rows.push(['Mood', `${mood.good} good, ${mood.fair} fair, ${mood.poor} poor`]);
  rows.push(['Cut off', `${cutOffCount(state)} units`]);   // Sprint 7 (S7-6): units with no path to the lobby
  for (const type of Object.keys(TYPES)) {
    const t = TYPES[type];
    if (t.kind !== 'unit') continue;
    const all = state.structures.filter(x => x.type === type);
    if (!all.length) continue;
    const let_ = all.filter(x => x.occupied).length;
    const people = let_ * (t.people || 0);
    rows.push([t.label, `${let_} of ${all.length} ${t.nightly ? 'full' : 'let'}${people ? ` · ${people} ppl` : ''}${all.some(x => !reach.has(x.id)) ? ' · some cut off' : ''}`]);
  }
  rows.push(['Visitors', String(state.visitors)]);
  // Sprint 14: the tower's impacts.
  const pw = state.power;
  rows.push(['Power', `${pw.demand} of ${pw.supply}${state.brownout ? ' · brownout' : ''} · $${pw.bill}/h`, state.brownout ? 'poor' : '']);
  rows.push(['Neighbours', `${state.approval}/100 · ${approvalWord(state.approval)}`, state.approval < APPROVAL_OBJECT ? 'poor' : state.approval >= APPROVAL_POPULAR ? 'good' : '']);
  rows.push(['VIP prestige', `${state.prestige > 0 ? '+' : ''}${state.prestige}`]);
  const lets = state.structures.filter(x => TYPES[x.type].kind === 'unit' && x.occupied);
  const plants = state.structures.filter(x => x.type === 'plant' && reach.has(x.id));
  const risk = lets.length ? lets.reduce((n, x) => n + fireRiskOf(state, x, plants), 0) / lets.length : 0;
  rows.push(['Fire risk', risk >= 1.6 ? 'high' : risk >= 1.1 ? 'raised' : risk > 0 ? 'normal' : 'none', risk >= 1.6 ? 'poor' : '']);
  // Sprint 15: the economy, the tower's name as a landlord, and what the city takes.
  const eco = ECONOMY[state.economy] || ECONOMY.normal;
  rows.push(['Economy', state.economy === 'normal' ? 'steady' : `${economyWord(state.economy).toLowerCase()} · takings ${eco.take > 1 ? '+' : ''}${Math.round((eco.take - 1) * 100)}%`, state.economy === 'recession' ? 'poor' : state.economy === 'boom' ? 'good' : '']);
  const fill = fillFactor({ economy: 'normal', reputation: state.reputation });
  rows.push(['Reputation', fill >= 1 ? 'clean' : `${state.reputation} move-outs remembered · lets ${Math.round((1 - fill) * 100)}% slower`, fill < 0.8 ? 'poor' : fill < 1 ? 'fair' : '']);
  rows.push(['Unhappy (day)', `${Math.round((state.poorAvg || 0) * 100)}% of tenants`, (state.poorAvg || 0) > (STAR_POOR_MAX[Math.min(5, state.rating + 1)] ?? 1) ? 'poor' : '']);
  rows.push(['Property tax', `$${taxOf(state).toLocaleString()} a quarter`]);
  rows.push(['Inspector', `day ${INSPECTION_DAY} of each quarter · $${finePer(state).toLocaleString()} a problem`]);
  const { next, needs } = starNeeds(state);
  ui.showTower(`Your tower ${'★'.repeat(state.rating)}${'☆'.repeat(5 - state.rating)}`, rows,
    next ? `For ${next} stars` : 'Five stars: every need is met', needs);
  renderer.paintMiniMap(document.getElementById('minimap'), state);
}

// Towers sheet: three slots, plus export and import of a file.
// Tower goals (Sprint 7, S7-5): four milestones, progress shown; the clean quarter is stored per device.
function openGoalsSheet() {
  const goals = towerGoals(state, loadGoals());
  const done = goals.filter(g => g.met).length;
  ui.showTower('Tower goals', [['Progress', `${done} of ${goals.length} done`, 'total']], 'Goals',
    goals.map(g => ({ label: `${g.label}: ${g.progress}`, met: g.met })));
}

function openTowersSheet() {
  const active = activeSlot();
  saveGame(state);                         // the active row shows the tower as it is now
  const slots = [];
  for (let n = 1; n <= SLOT_COUNT; n++) {
    const info = slotInfo(n);
    const detail = info ? `${'★'.repeat(info.rating)}${'☆'.repeat(5 - info.rating)} · Day ${info.day} · $${Math.round(info.cash).toLocaleString()}` +
      (info.savedAt ? ` · ${new Date(info.savedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}` : '') : 'Empty';
    const actions = [];
    if (n !== active) {
      actions.push({ label: 'Load', disabled: !info, onClick() {
        const next = loadGame(n);
        if (!next) return ui.status('That slot could not be read.');
        saveGame(state);                     // keep the current tower in its own slot
        setActiveSlot(n);
        switchTo(next);
        ui.hideTowers();
        ui.status(`Loaded the tower in slot ${n}.`);
      } });
      actions.push({ label: 'Save here', onClick() {
        if (info && !confirm(`Replace the tower in slot ${n} with this one?`)) return;
        if (!saveGame(state, n)) return ui.status('Could not save: storage unavailable.');
        setActiveSlot(n);
        ui.status(`Saved to slot ${n}; it is now the active slot.`);
        openTowersSheet();
      } });
      if (info) actions.push({ label: 'Delete', danger: true, onClick() {
        if (!confirm(`Delete the tower in slot ${n}? This cannot be undone.`)) return;
        clearGame(n);
        openTowersSheet();
      } });
    }
    slots.push({ title: `Slot ${n}${n === active ? ' · playing' : ''}`, detail, actions });
  }
  ui.showTowers(slots);
}

document.getElementById('btn-export').addEventListener('click', () => {
  const d = new Date();
  const name = `skyrise-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const url = URL.createObjectURL(new Blob([exportTower(state)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  ui.status(`Exported ${name}.`);
});
const importInput = document.getElementById('import-file');
document.getElementById('btn-import').addEventListener('click', () => importInput.click());
importInput.addEventListener('change', async () => {
  const file = importInput.files && importInput.files[0];
  importInput.value = '';
  if (!file) return;
  let text = '';
  try { text = await file.text(); } catch { /* unreadable: treated as not ours */ }
  const next = importTower(text);
  if (!next) return ui.status('Not a Skyrise tower file.');
  if (!confirm(`Load this tower into slot ${activeSlot()}? The tower there now is replaced.`)) return;
  switchTo(next);
  saveGame(state);
  ui.hideTowers();
  ui.status(`Imported the tower into slot ${activeSlot()}.`);
});

// First-run guide: the first goal not yet met, until dismissed or all done.
const GUIDE_TEXT = [
  'Goal 1 of 3: build a Lift beside the lobby, from floor 1 up to floor 2 or higher.',
  `Goal 2 of 3: let ${GUIDE_OFFICES} offices beside the lift. Tenants need a path to the lobby.`,
  'Goal 3 of 3: get one unit to a happy face (good happiness): short lift waits, quiet neighbours.',
];
let guideOff = guideDismissed();
function updateGuide() {
  if (guideOff) return ui.guide(null);
  const i = guideGoals(state).indexOf(false);
  if (i < 0) { guideOff = true; dismissGuide(); ui.guide(null); return ui.status('Guide done: chase the stars. Tap them to see what the next one needs.'); }
  ui.guide(GUIDE_TEXT[i]);
}

// The inspect card for a lift cell: its shaft, the queue, and this floor's stop.
function showLiftCard(st) {
  const t = TYPES[st.type];
  const sh = shaftsOf(state).find(x => x.col === st.col && x.lo <= st.floor && st.floor <= x.hi);
  const live = state.transit.shafts.find(x => x.col === sh.col && x.lo === sh.lo);
  cardMode = 'inspect';
  const rows = [
    ['Cars', String(sh.cars)],
    ['Waiting', String(live ? live.queue.length : 0)],
    [`Stop ${st.floor < 1 ? floorName(st.floor) : st.floor}`, st.closed ? 'closed' : 'open', st.closed ? 'poor' : ''],
  ];
  const actions = [];
  if (sh.broken) {                                                     // Sprint 15: out of order
    rows.unshift(['Out of order', `riders take the stairs for ${brokenHours(sh)} h`, 'poor']);
    actions.push({ label: `Repair now $${liftRepairCost(state).toLocaleString()}`, onClick() { fixLift(sh); showLiftCard(st); } });
  }
  ui.showCard(`${t.label} shaft, ${sh.lo < 1 ? `${floorName(sh.lo)} to ${sh.hi}` : `floors ${sh.lo}-${sh.hi}`}`, rows, [
    ...actions,
    { label: st.closed ? 'Open this stop' : 'Close this stop', onClick() {
      const res = toggleStop(state, st.col, st.floor);
      if (!res.ok) ui.status(res.reason + '.');
      showLiftCard(st);
    } },
  ]);
}

attachInput(canvas, {
  onTap(x, y) {
    const { col, floor } = renderer.screenToCell(state, x, y);
    if (view.tool === 'inspect') {
      const st = structureAt(state, col, floor);
      view.selected = st ? st.id : null;
      if (st && TYPES[st.type].kind === 'unit' && state.service[st.id]) return showCard(st);
      if (st && TYPES[st.type].span) return showLiftCard(st);
      cardMode = null;
      ui.hideCard();
      ui.status(st ? describe(st) : `Empty cell on ${floorName(floor)}.`, !!st);
      return;
    }
    if (view.tool === 'demolish') {
      const st = structureAt(state, col, floor);
      if (st) return openConfirm(st);
      closeCard();
      ui.status(floor < 1 && floor >= 1 - state.dug ? 'Dug levels stay dug.' : 'Nothing to demolish here.');
      return;
    }
    if (view.tool === 'dig') {
      const res = dig(state, floor);
      ui.status(res.ok ? `Dug ${floorName(floor)} for $${DIG_COST.toLocaleString()}.` : res.reason + '.');
      ui.update(state, opts());
      return;
    }
    if (view.tool === 'car') {
      const res = addCar(state, col, floor);
      audio.play(res.ok ? 'lift' : 'error');
      ui.status(res.ok ? `Added a car: this shaft now runs ${res.cars}.` : res.reason + '.');
      ui.update(state, opts());
      return;
    }
    // First tap drafts, a second tap on the same cell builds; nothing is written until then.
    const d = draftTap(state, view.draft, view.tool, col, floor);
    setDraft(d.draft);
    if (!d.place) {
      audio.play(d.reason ? 'error' : 'tap');
      if (d.reason) ui.status(d.reason + '.');
      // Sprint 7: say so before the player pays for a room or lift nobody can reach.
      // Kept short: the status line shows two lines, and the draft bar already shows the price.
      else if (!connectsHere(state, view.tool, col, floor)) ui.status('No path to the lobby from here. Tap again to build anyway.');
      else ui.status(`${TYPES[view.tool].label} on ${floorName(floor)}: tap again to build for $${d.draft.cost.toLocaleString()}.`);
      return;
    }
    const paid = costOf(state, view.tool);                             // Sprint 14: objections can raise it
    const res = place(state, view.tool, col, floor);
    if (res.ok) {
      const t = TYPES[view.tool];
      renderer.onPlaced(state, res.structure);
      audio.play(t.span ? 'lift' : 'build');
      const cut = (t.kind === 'unit' || t.kind === 'transport') && !t.staff && !reachable(state).has(res.structure.id);
      ui.status(`Built ${t.label} on ${floorName(floor)} for $${paid.toLocaleString()}.${cut ? ' It has no path to the lobby yet.' : ''}`);
    } else {
      audio.play('error');
      ui.status(res.reason + '.');
    }
    ui.update(state, opts());
    checkEnds();                           // a landmark may crown the tower at once
  },
  onLongPress(x, y) {
    const { col, floor } = renderer.screenToCell(state, x, y);
    const st = structureAt(state, col, floor);
    if (!st) return ui.status('Nothing to demolish here.');
    setDraft(null);
    openConfirm(st);                       // the same confirm card as the Demolish tool
  },
  onPan(dx, dy) { renderer.pan(state, dx, dy); },
  onPinch(cx, cy, f) { renderer.zoomAt(state, cx, cy, f); },
  onHover(x, y) { view.hover = x == null ? null : renderer.screenToCell(state, x, y); },
});

// Game clock. Ticks are counted off wall time so a slow frame never skips
// income, but never more than a few at once after a long sleep.
// Sprint 8: sounds from the tower at work. Tenants moving in (a unit's tenant count goes up),
// rent coming in, a new star, and lift cars arriving, each from its place on screen.
let tenantsSeen = new Map(), starsSeen = state.rating;
function tenantCounts() { const m = new Map(); for (const st of state.structures) if (st.occupied) m.set(st.id, st.tenant); return m; }
tenantsSeen = tenantCounts();
function at(st) { return st ? renderer.screenOf(state, st.col, st.floor, TYPES[st.type].w || 1) : null; }
function visible(p) { return p && p.x >= 0 && p.x <= p.width; }
function towerSounds(n, net) {
  if (!n) return;
  const counts = tenantCounts();
  let moved = 0;
  for (const [id, t] of counts) {
    if (tenantsSeen.get(id) === t || moved >= 2) continue;
    moveInCard(state.structures.find(x => x.id === id));
    const p = at(state.structures.find(x => x.id === id));
    if (visible(p)) { audio.play('movein', { x: p.x, width: p.width, gain: 0.8 }); moved++; }
  }
  tenantsSeen = counts;
  if (net > 0) {                                                       // one coin from an earning unit on screen
    const earners = state.structures.filter(x => x.occupied && TYPES[x.type].kind === 'unit' && !x.fire);
    const st = earners[Math.floor(Math.random() * earners.length)];
    const p = at(st);
    if (visible(p)) audio.play('coin', { x: p.x, width: p.width, gain: 0.55 });
  }
  if (state.rating > starsSeen) audio.play('star');
  starsSeen = state.rating;
}
// Sprint 13: event cards for the moments that matter (src/notify.js). Hints and build feedback
// stay on the status line.
const cards = createNotifier(document.getElementById('cards'), { reduced: prefersReducedMotion });
const typeName = (st) => TYPES[st.type].label.toLowerCase();
const unitName = (st) => nameOf(st) || `The ${typeName(st)}`;
// Centre the camera on a structure (the fire card's "Show me"), and select it.
function focusOn(st) {
  const cam = renderer.cam, t = TYPES[st.type];
  cam.zoom = Math.max(cam.zoom, 1.4);
  cam.x = (st.col + t.w / 2) * CELL_W - canvas.clientWidth / cam.zoom / 2;
  cam.y = (state.maxFloors - st.floor + 0.5) * CELL_H - canvas.clientHeight / cam.zoom / 2;
  renderer.pan(state, 0, 0);                                           // clamps to the plot
  view.selected = st.id;
}
let burning = new Set(state.structures.filter(x => x.fire).map(x => x.id));
// Sprint 15: the unexpected.
const economyWord = (e) => (e === 'boom' ? 'Boom' : e === 'recession' ? 'Recession' : 'Steady');
function brokenHours(sh) {
  let until = 0;
  for (const x of state.structures) if (x.col === sh.col && x.type === sh.type && x.floor >= sh.lo && x.floor <= sh.hi) until = Math.max(until, x.broken || 0);
  return Math.max(0, until - state.tick);
}
const shaftName = (sh) => `${TYPES[sh.type].label} at ${sh.lo < 1 ? floorName(sh.lo) : 'floor ' + sh.lo}-${sh.hi}`;
function fixLift(sh) {
  const res = repairLift(state, sh.col, sh.lo);
  audio.play(res.ok ? 'repair' : 'error');
  ui.status(res.ok ? `Repaired the ${shaftName(sh).toLowerCase()} for $${res.cost.toLocaleString()}.` : res.reason + '.');
  if (res.ok) cards.dismiss(`lift:${sh.col}:${sh.lo}`);
  ui.update(state, opts());
  return res.ok;
}
function pumpOut(st) {
  const res = fixFlood(state, st.id);
  audio.play(res.ok ? 'repair' : 'error');
  ui.status(res.ok ? `Pumped out ${unitName(st).toLowerCase()} for $${res.cost.toLocaleString()}.` : res.reason + '.');
  if (res.ok) cards.dismiss(`flood:${st.id}`);
  ui.update(state, opts());
  return res.ok;
}
let outageSeen = false;
let economySeen = state.economy;
function eventCards(ev, spread) {
  for (const st of spread) {                                          // a fire nobody put out
    audio.play('alarm');
    cards.show({ kind: 'fire', key: `fire:${st.id}`, title: `The fire spread to ${floorName(st.floor)}!`,
      body: `${unitName(st)} is burning too. Security in range stops a fire before it spreads.`, action: { label: 'Show me', run: () => focusOn(st) } });
    burning.add(st.id);
  }
  if (!ev) return;
  for (const sh of ev.breakdowns) {
    audio.play('error');
    cards.show({ kind: 'warn', key: `lift:${sh.col}:${sh.lo}`, title: 'Lift broken down', sticky: true,
      body: `The ${shaftName(sh).toLowerCase()} is out of order: riders take the stairs for ${brokenHours(sh)} h. Busy lifts break more.`,
      action: { label: `Repair $${liftRepairCost(state).toLocaleString()}`, run: () => fixLift(sh) } });
  }
  if (ev.flood) {
    const st = ev.flood;
    cards.show({ kind: 'warn', key: `flood:${st.id}`, title: `Burst pipe on ${floorName(st.floor)}!`, sticky: true,
      body: `${unitName(st)} is flooded: no income and unhappy tenants for ${st.flooded - state.tick} h. A plant room nearby makes it rarer.`,
      action: { label: `Pump out $${floodRepairCost(st).toLocaleString()}`, run: () => { focusOn(st); pumpOut(st); } } });
  }
  if (ev.inspection) {
    const { fine, found } = ev.inspection;
    const list = [[found.poor, 'unhappy unit'], [found.dirty, 'dirty room'], [found.burnt, 'burnt shell'], [found.cut, 'cut-off unit']]
      .filter(([n]) => n).map(([n, w]) => `${n} ${w}${n > 1 ? 's' : ''}`);
    if (fine) { audio.play('loan'); cards.show({ kind: 'money', key: 'inspection', title: `Inspector's fine: $${fine.toLocaleString()}`, hold: 8000, body: `Found ${list.join(', ')}. $${finePer(state).toLocaleString()} each, paid at once.` }); }
    else cards.show({ kind: 'good', key: 'inspection', title: 'Inspection passed', body: 'The city inspector found nothing to fine.' });
  }
  if (ev.buzz === 'protest') cards.show({ kind: 'warn', key: 'buzz', title: 'Protest outside!', hold: 8000,
    body: `The neighbours object to the tower: ${Math.round((1 - PROTEST_VISITORS) * 100)}% fewer visitors today. Win them back with transit, clinics and gardens.` });
  if (ev.buzz === 'viral') cards.show({ kind: 'festival', key: 'buzz', title: 'Your tower went viral!',
    body: `Everyone is posting it: ${Math.round((VIRAL_VISITORS - 1) * 100)}% more visitors today.` });
}
const crowdsSeen = new Map();
let lastMoveInCard = -1e9;
let starsShown = state.rating;
// A tower that loads in a brownout, or with the neighbours objecting, hears about it on its first hour.
let brownoutSeen = false;
let approvalBand = 2;
function towerEvents(n) {
  if (!n) return;
  // Stars up or down.
  if (state.rating !== starsShown) {
    if (state.rating > starsShown) {
      const unlocked = Object.entries(UNLOCK_AT).filter(([, k]) => k === state.rating).map(([id]) => TYPES[id].label);
      cards.show({ kind: 'star', key: 'stars', title: `${state.rating} stars!`,
        body: unlocked.length ? `Unlocked: ${unlocked.join(', ')}.` : 'Your tower is rising. Tap the stars for the next goal.' });
    } else {
      cards.show({ kind: 'warn', key: 'stars', title: `Down to ${state.rating} star${state.rating > 1 ? 's' : ''}`, body: 'Tap the stars to see what is missing.',
        action: { label: 'Why?', run: () => openTowerSheet() } });
    }
    starsShown = state.rating;
  }
  // Fires: a new one is announced where it is found (advance); here, the end of one.
  const now = new Set(state.structures.filter(x => x.fire).map(x => x.id));
  for (const id of burning) {
    if (now.has(id)) continue;
    cards.dismiss(`fire:${id}`);
    const st = state.structures.find(x => x.id === id);
    if (!st) continue;
    if (st.burnt) cards.show({ kind: 'warn', key: `burnt:${id}`, title: `${unitName(st)} burnt out`, body: `On ${floorName(st.floor)}. Repair it from its card.`,
      action: { label: 'Show me', run: () => { focusOn(st); showCard(st); } } });
    else cards.show({ kind: 'good', key: `out:${id}`, title: 'Fire out', body: `Security put out the fire on ${floorName(st.floor)}.` });
  }
  burning = now;
  // Sprint 14: a brownout, and the neighbours' mood crossing a line.
  if (state.brownout !== brownoutSeen) {
    if (state.brownout) cards.show({ kind: 'warn', key: 'power', title: 'Brownout', sticky: true,
      body: `The tower draws ${state.power.demand} of ${state.power.supply} power: takings and moods drop. A plant room adds ${PLANT_SUPPLY}.` });
    else { cards.dismiss('power'); cards.show({ kind: 'good', key: 'power-ok', title: 'Power restored', body: `${state.power.demand} of ${state.power.supply} power.` }); }
    brownoutSeen = state.brownout;
  }
  // Sprint 15: a city power cut, and the economy changing.
  const outage = state.outage > state.tick;
  if (outage !== outageSeen) {
    if (outage) cards.show({ kind: 'warn', key: 'outage', title: 'City power cut', sticky: true,
      body: `The street is dark for ${state.outage - state.tick} h: only plant rooms give power (${PLANT_SUPPLY} each).` });
    else { cards.dismiss('outage'); cards.show({ kind: 'good', key: 'outage-ok', title: 'City power back', body: 'The street supply is on again.' }); }
    outageSeen = outage;
  }
  if (state.economy !== economySeen) {
    const eco = ECONOMY[state.economy] || ECONOMY.normal;
    if (state.economy === 'recession') cards.show({ kind: 'money', key: 'economy', title: 'Recession', hold: 8000,
      body: `Takings ${Math.round((eco.take - 1) * 100)}% and vacant units let slowly this quarter. Keep cash in hand.` });
    else if (state.economy === 'boom') cards.show({ kind: 'good', key: 'economy', title: 'Boom!', hold: 8000,
      body: `Takings +${Math.round((eco.take - 1) * 100)}% and units let fast this quarter.` });
    else cards.show({ kind: 'good', key: 'economy', title: 'The economy steadies', body: 'Takings back to normal.' });
    economySeen = state.economy;
  }
  const band = state.approval >= APPROVAL_POPULAR ? 3 : state.approval < APPROVAL_BLOCK ? 0 : state.approval < APPROVAL_OBJECT ? 1 : 2;
  if (band !== approvalBand) {
    if (band === 3) cards.show({ kind: 'good', key: 'approval', title: 'The neighbours love it', body: `Approval ${state.approval}: 10% more visitors.` });
    else if (band === 1 && approvalBand > 1) cards.show({ kind: 'warn', key: 'approval', title: 'The neighbours object', body: `Approval ${state.approval}: every build costs 25% more. Noise, fires and the theme park upset them; transit, clinics and gardens win them back.` });
    else if (band === 0) cards.show({ kind: 'warn', key: 'approval', title: 'The neighbours are furious', body: `Approval ${state.approval}: no new attractions until it is back above ${APPROVAL_BLOCK}.` });
    approvalBand = band;
  }
  // An event starting in a hall.
  for (const st of state.structures) {
    if (st.type !== 'hall') continue;
    const c = state.crowds[st.id] || 0, before = crowdsSeen.get(st.id) || 0;
    if (c > 0 && before === 0) cards.show({ kind: 'event', key: `event:${st.id}`, title: `${unitName(st)}: an event tonight`, body: `${c} guest${c > 1 ? 's are' : ' is'} coming.`,
      action: { label: 'Show me', run: () => focusOn(st) } });
    crowdsSeen.set(st.id, c);
  }
}
// A new tenant: at most one card every 15 s, so a busy tower is not a slideshow.
function moveInCard(st) {
  const t = performance.now();
  if (!st || t - lastMoveInCard < 15000 || TYPES[st.type].nightly) return;
  lastMoveInCard = t;
  const name = nameOf(st);
  cards.show({ kind: 'movein', key: 'movein', title: name ? `${name} moved in` : `New tenants in a ${typeName(st)}`, body: `${TYPES[st.type].label} on ${floorName(st.floor)}.` });
}

// A ding from a car that has riders this sub-step, if its shaft is on screen.
function liftSounds() {
  const loaded = state.transit.shafts.filter(sh => sh.cars.some(c => c.n));
  if (!loaded.length) return;
  const sh = loaded[Math.floor(Math.random() * loaded.length)];
  const car = sh.cars.find(c => c.n);
  const p = renderer.screenOf(state, sh.col, Math.round(car.to));
  if (visible(p)) audio.play('ding', { x: p.x, width: p.width, gain: 0.6 });
}

function advance(now) {
  audio.setMusic(trackFor(view.festivals, hourOf(state.tick)));              // the playlist follows the season and hour
  audio.setScene(hourOf(state.tick), weatherNow(), state.population);       // traffic, birds, crickets and rain
  if (paused() || state.over) { lastTickAt = now; checkEnds(); return; }   // G-29: game over stops the clock
  const ms = tickMs();
  let n = 0, left = 0, report = null, fire = null, vip = null, net = 0;
  const spread = [], evs = [];
  while (now - lastTickAt >= ms && n < 5) {
    lastTickAt += ms;
    const r = stepHour(state);              // finishes the hour's walker sub-steps, then ticks
    left += r.left;
    net += r.net || 0;
    if (r.report) report = r.report;
    // Sprint 7 (S7-5): a quarter with no poor unit at any hour earns the clean-quarter goal.
    if (moodCounts(state).poor > 0) quarterHadPoor = true;
    if (r.report) { if (!quarterHadPoor) addGoals(['quiet']); quarterHadPoor = false; }
    if (r.fire) fire = r.fire;
    if (r.vip) vip = r.vip;
    if (r.spread) spread.push(...r.spread);
    if (r.events) evs.push(r.events);
    renderer.onTick(state);
    n++;
    if (state.tick % AUTOSAVE_TICKS === 0) saveGame(state);
  }
  if (now - lastTickAt >= ms) lastTickAt = now; // drop the backlog
  // Spread the hour's walker sub-steps over its wall time; the first runs at once.
  const due = Math.min(WALK_STEPS, 1 + Math.floor(((now - lastTickAt) / ms) * WALK_STEPS));
  let stepped = false;
  while (walkerStepsDone(state) < due) { stepWalkers(state); stepped = true; }
  if (stepped) liftSounds();
  towerSounds(n, net);
  towerEvents(n);
  if (spread.length && !evs.length) eventCards(null, spread);
  evs.forEach((ev, i) => eventCards(ev, i ? [] : spread));
  if (n) {
    ui.update(state, opts()); updateGuide(); if (ui.towerOpen()) openTowerSheet();
    // Sprint 6: say so once when units first turn poor, and again only after they recover.
    const poorNow = moodCounts(state).poor;
    if (poorNow && !poorWarned) { poorWarned = true; cards.show({ kind: 'warn', key: 'poor', title: `${poorNow} unhappy ${poorNow > 1 ? 'units' : 'unit'}`, body: 'The lifts are too busy. Tap a frowning face to see why.' }); }
    if (!poorNow) poorWarned = false;
    // Sprint 7 (S7-6): say so once when units are cut off from the lobby, and again only after they are back.
    const cut = cutOffCount(state);
    if (cut && !cutWarned) { cutWarned = true; cards.show({ kind: 'warn', key: 'cut', title: `${cut} ${cut > 1 ? 'units' : 'unit'} cut off`, body: `No path to the lobby: ${cut > 1 ? 'they' : 'it'} will empty. Give ${cut > 1 ? 'them' : 'it'} a lift or stairs.` }); }
    if (!cut) cutWarned = false;
  }
  if (left) cards.show({ kind: 'warn', key: 'left', title: `${left} tenant${left > 1 ? 's' : ''} moved out`, body: 'Unhappy with the lifts. Add cars or another shaft.' });
  if (vip) audio.play(vip === 'good' ? 'vip' : 'vip-poor');
  if (vip) {
    const good = vip === 'good';
    const why = good ? '' : state.structures.some(x => TYPES[x.type].nightly) ? ' No clean room at Good happiness.' : ' There was no room to stay in.';
    cards.show({ kind: good ? 'vip' : 'vip-poor', key: 'vip', title: good ? 'The VIP loved it' : 'The VIP left unhappy', hold: 7000,
      body: vipQuote(good, state.tick) + why, extra: vipStars(good) });
  }
  if (fire) {
    audio.play('alarm');
    const st = fire;
    cards.show({ kind: 'fire', key: `fire:${st.id}`, title: `Fire on ${floorName(st.floor)}!`,
      body: `${unitName(st)} is burning.${state.structures.some(x => x.type === 'security') ? ' Security is on the way.' : ' Build security in range to put it out.'}`,
      action: { label: 'Show me', run: () => focusOn(st) } });
    burning.add(st.id);
    if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
  }
  if (report) {
    audio.play(report.borrowed ? 'loan' : 'quarter');
    if (!report.borrowed) audio.play('cash');
    saveGame(state);
    ui.showReport(report);
    if (report.borrowed) cards.show({ kind: 'money', key: 'loan', title: `Loan of $${LOAN_AMOUNT.toLocaleString()} taken`, body: 'The quarter ended below $0. Pay it back before another quarter ends below $0.', sticky: true });
  }
  checkEnds();
  // Keep an open inspect card current as the hours pass (not while renaming or confirming).
  if (n && view.selected && cardMode === 'inspect' && !ui.isEditing()) {
    const st = state.structures.find(x => x.id === view.selected);
    if (st && TYPES[st.type].kind === 'unit' && state.service[st.id]) showCard(st);
    else if (st && TYPES[st.type].span) showLiftCard(st);
    else closeCard();
  }
}

function frame(now) {
  advance(now);
  audio.duck(ui.sheetOpen());
  view.weather = weatherNow();
  const phase = paused() ? 0 : Math.min(1, (now - lastTickAt) / tickMs());
  renderer.draw(state, view, now, phase);
  for (const e of renderer.takeEvents()) audio.play(e, { gain: 0.8 });     // Sprint 10: thunder after lightning
  ui.frame(now);
  rafId = requestAnimationFrame(frame);
}

function onResize() {
  renderer.resize();
  renderer.pan(state, 0, 0); // re-clamp the camera to the new viewport
}
window.addEventListener('resize', onResize);

// The loop stops while the tab is hidden; the clock resumes from "now".
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saveGame(state);
    cancelAnimationFrame(rafId); rafId = 0;
  } else if (!rafId) {
    lastTickAt = performance.now();
    rafId = requestAnimationFrame(frame);
  }
});
window.addEventListener('pagehide', () => saveGame(state));

renderer.resize();
renderer.recenter(state);
ui.update(state, opts());
updateGuide();
ui.status(`${firstGreeting ? firstGreeting + ' ' : ''}${resumed ? 'Welcome back. Your tower was restored.' : 'Build stairs or a lift beside the lobby, then lease units above it.'}`, true);
// Fires already burning when a tower loads (or from ?fire) get their card too.
for (const f of state.structures.filter(x => x.fire)) cards.show({ kind: 'fire', key: `fire:${f.id}`, title: `Fire on ${floorName(f.floor)}!`, body: `${unitName(f)} is burning.`, action: { label: 'Show me', run: () => focusOn(f) } });
checkEnds();
rafId = requestAnimationFrame(frame);

// Exposed for debugging and browser checks; the game never reads it.
window.skyrise = { get state() { return state; }, view, renderer, audio, cards, showReport: (r) => ui.showReport(r) };
