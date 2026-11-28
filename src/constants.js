// The single tuning sheet. Every number that more than one module needs
// lives here so it can only ever drift in one place.

export const SAVE_VERSION = 8; // v8 (Sprint 15) adds broken lifts, floods, outages, the economy, buzz and reputation // v7 adds fire, burnt, vip, loan, wonAt, over and the landmark; v1-v6 still load
export const STORAGE_KEY = 'skyrise.save';  // the pre-slot autosave; slots are `${STORAGE_KEY}.1` to `.3`
export const SLOT_COUNT = 3;
export const SLOT_KEY = 'skyrise.slot';     // the active slot, per device
export const GUIDE_KEY = 'skyrise.guide';   // set once the first-run guide is dismissed or done
export const TOOLBAR_KEY = 'skyrise.toolbar'; // 'collapsed' or 'expanded', per device (G-42)
export const GOALS_KEY = 'skyrise.goals';   // Tower goals earned on this device (Sprint 7, S7-5)
export const GREETED_KEY = 'skyrise.greeted'; // the device date a festival greeting last showed (G-41)

// Clock: one tick is one game hour. At 1x it lasts 2.5 s, so a day takes a minute and a quarter
// seven (Sprint 11, after playtesting: 1 s an hour was "super fast"; Sprint 7's S7-7 pace decision).
export const TICK_MS = 2500;
export const HOURS_PER_DAY = 24;
export const AUTOSAVE_TICKS = 12;           // every 30 s at 1x
export const DAYS_PER_WEEK = 7;
export const WEEKEND_DAYS = [5, 6];         // day-of-week indices (0 = Mon)
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAYS_PER_QUARTER = 7;          // one report every 7 game days
export const SPEEDS = [0, 1, 2, 4];         // ticks per TICK_MS; 0 is paused

// Lift demand: share of a unit's people riding in each hour (index = hour),
// one curve for weekdays and one for weekends. `peak` is the hour the inspect
// card names when a shaft is overloaded. Shops have no people, so no curve.
export const DEMAND = {
  office: {
    peak: 8,
    weekday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.2, 0.6, 1.0, 0.5, 0.3, 0.4, 0.9, 0.6, 0.3, 0.3, 0.5, 1.0, 0.6, 0.3, 0.15, 0.05, 0.05, 0.05],
    weekend: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.1, 0.1, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05],
  },
  flat: {
    peak: 7,
    weekday: [0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.4, 1.0, 0.6, 0.2, 0.1, 0.1, 0.2, 0.1, 0.1, 0.1, 0.2, 0.5, 0.8, 1.0, 0.5, 0.3, 0.15, 0.05],
    weekend: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.2, 0.3, 0.5, 0.6, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.5, 0.6, 0.4, 0.3, 0.15, 0.05],
  },
};

// Grid.
export const GRID_WIDTH = 40;
export const MAX_FLOORS = 100;              // world frame; the buildable height follows FLOORS_AT_STARS
export const FLOORS_AT_STARS = [30, 30, 45, 60, 100]; // highest floor you may build at 1..5 stars
export const BASEMENT_LEVELS = 5;           // floor 0 is B1, floor -4 is B5
export const DIG_COST = 3000;               // excavating one basement level across the plot
export const START_LOBBY_WIDTH = 8;
export const START_CASH = 12000;

// Cell size in world pixels at zoom 1 (renderer and input hit-testing).
export const CELL_W = 24;
export const CELL_H = 32;
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 3;

// Input.
export const LONG_PRESS_MS = 550;
export const TAP_SLOP_PX = 8;
export const CONFIRM_ARM_MS = 400;          // a confirm button ignores taps this long after its card opens

// Toolbar (Sprint 5b, G-42): tools wrap into rows; a chevron collapses them to one row.
export const TOOLBAR_PER_ROW = 5;           // fewest tools per row (a 360 px phone)
export const TOOLBAR_CELL_PX = 72;          // wider screens fit one more tool per this many px
export const TOOLBAR_MAX_ROWS = 3;          // expanded rows shown before the toolbar scrolls down
export const TOOLBAR_COLLAPSE_BELOW = 400;  // viewport px under which a returning player starts collapsed

// Facades and names (Sprint 5a).
export const NAME_MAX = 24;                 // characters in a unit name
export const NAME_ZOOM = 1.6;               // signs show names at this zoom and above
export const NAME_CACHE_MAX = 256;          // fitted sign texts kept by the renderer
export const FACADE_TINT_MAX = 0.15;        // most a business accent tints its unit
export const MINIMAP_CELL = 3;              // tower-sheet mini map: px per cell
export const GUIDE_OFFICES = 3;             // first-run goal 2: offices let

// Economy.
export const FILL_CHANCE = 0.35;      // per tick, per vacant reachable unit
export const REFUND_RATIO = 0.5;
export const SHOP_WALKINS = 2;        // street visitors even in an empty tower
export const SHOP_VISITOR_RATIO = 0.25;
export const SHOP_VISITOR_CAP = 40;

// Rating.
export const STAR_POP = [20, 60, 150, 320]; // population needed for 2..5 stars
export const ELEVATOR_CAPACITY = 60;        // people one shaft serves comfortably
export const STAIR_ONLY_CAPACITY = 24;      // people a stairs-only tower tolerates
export const VACANCY_PENALTY_RATIO = 0.25;  // share of unreachable units that costs a star
export const STAR_REQUIRES = { 3: ['security'], 4: ['clinic', 'plant'], 5: ['transit'] }; // star level -> service types it needs (reachable)
// Sprint 15: from 3 stars the rating also needs few unhappy tenants: the share of let units that are
// poor, averaged over about a day (STAR_MOOD_HOURS), must stay at or below this for each level.
export const STAR_POOR_MAX = { 3: 0.2, 4: 0.12, 5: 0.06 };
export const STAR_MOOD_HOURS = 24;
export const STAR_VIP = 4;                  // this star and above also need a good VIP review (a cap, not a STAR_REQUIRES entry)
export const UNLOCK_AT = { // type -> stars needed to build it
  security: 2, express: 3, hotel: 2, housekeeping: 2, servicelift: 2, hall: 3, clinic: 3, plant: 3, transit: 4, landmark: 5,
  arcade: 2, cinema: 3, aquarium: 4, themepark: 4,              // Sprint 14: attractions
};

// Fires (Sprint 5c, G-26). One roll per tick, drawn last, once security is unlocked.
export const FIRE_CHANCE = 0.0015;          // per tick, with FIRE_MIN_UNITS let units: about one fire per 4 quarters
export const FIRE_MIN_UNITS = 8;
export const FIRE_OUT_TICKS = 2;            // hours a reachable security office in range needs to put it out
export const FIRE_BURN_TICKS = 10;          // hours until a unit with no security in range is burnt out (Sprint 15: 12 -> 10)
export const FIRE_SCARE = 15;               // happiness the tenants lose when they come back
export const REPAIR_RATIO = 0.5;            // repairing a burnt unit costs this share of its cost

// VIP (G-27): one visit a quarter; the review gates STAR_VIP.
export const VIP_DAY = 4;                   // day of the quarter (1-based) the VIP calls
export const VIP_HOUR = 20;

// Landmark (G-28) and loan (G-29).
export const LANDMARK_COST = 120000;
export const LANDMARK_MIN_FLOOR = 60;       // its bottom row goes here or higher
export const LANDMARK_VISITORS = 40;        // extra visitors a reachable landmark brings
export const LOAN_AMOUNT = 20000;           // taken out when a quarter ends below $0 with no loan open
export const LOAN_INTEREST = 1.4;           // owed = LOAN_AMOUNT x this (Sprint 15: 1.2 -> 1.4)
export const LOAN_REPAY_SHARE = 0.35;       // share of each positive hourly net that repays the loan (Sprint 15: 0.25 -> 0.35)

// Lifts. A shaft climbs at most MAX_SPAN floors (hi - lo); cars multiply its capacity.
export const LIFT_MAX_SPAN = 15;
export const LIFT_MAX_CARS = 4;
export const LIFT_CAR_COST = 900;
export const EXPRESS_MAX_SPAN = 30;
export const EXPRESS_RUSH_CAPACITY = 48;    // riders per hour per car; stops only at lobby floors
export const SKY_LOBBY_EVERY = 15;          // lobbies may go on floor 1 and every 15th floor above it
export const SECURITY_RANGE = 15;           // floors above and below that one office covers

// Flats sell once; rent levels trade income against happiness and fill rate.
export const FLAT_PRICE = 2600;
export const RENT_LEVELS = {
  low:    { label: 'Low',    take: 0.8, happy: 10,  fill: 1.3 },
  normal: { label: 'Normal', take: 1,   happy: 0,   fill: 1 },
  high:   { label: 'High',   take: 1.3, happy: -15, fill: 0.7 },
};
export const RENT_ORDER = ['low', 'normal', 'high'];

// Happiness. `wait` is a shaft's load ratio (riders this hour / capacity).
export const SHAFT_RUSH_CAPACITY = 24;      // riders one shaft moves in an hour before waits bite
export const WAIT_PENALTY = 40;             // happiness points lost per 1.0 of load (tuned 60 -> 40 in Sprint 6)
export const WALK_PENALTY_PER_FLOOR = 6;    // happiness points lost per floor climbed by stairs
export const WAIT_BUSY = 1;                 // load at which the card calls a lift busy
export const HAPPY_NEUTRAL = 55;            // where a new or loaded unit starts
export const HAPPY_GOOD = 70;               // band edges: good >= 70, poor < 40
export const HAPPY_POOR = 40;
export const HAPPY_FALL = 0.5;              // ease per tick toward a lower target (sours fast)
export const HAPPY_RISE = 0.10;             // ease per tick toward a higher target (tuned 0.04 -> 0.10: a fixed lift recovers in about a day)
export const LEAVE_AT = 30;                 // below this for LEAVE_TICKS ticks, tenants move out
export const LEAVE_TICKS = 18;              // hours of misery before tenants go (tuned 6 -> 24; Sprint 15: 24 -> 18)
// Mood and money: a unit's rent is scaled by its happiness band (Sprint 6).
export const MOOD_TAKE = { good: 1.1, fair: 1, poor: 0.75 };
// Mood and trade (Sprint 7, S7-4): a shop's visitors and a food court's diners drop when more than
// half the let units within TRADE_RANGE floors of them are poor.
export const TRADE_RANGE = 5;
export const TRADE_POOR_SHARE = 0.5;
export const TRADE_PENALTY = 0.8;

// People (agent model). Each tick runs WALK_STEPS sub-steps; riders queue at lift
// doors and board in FIFO order at the shaft's capacity. Walkers are derived, never saved.
export const WALK_STEPS = 12;               // agent sub-steps per game hour
export const WAIT_PER_HOUR = 2;             // load-ratio points per hour queued (mean rider waits half the clearing time)
export const GIVE_UP_HOURS = 1;             // a walker still queued this long takes the stairs instead
export const STRESS_TENSE = 0.4;            // stress (wait / GIVE_UP_HOURS) bands: calm < tense < stressed
export const STRESS_HIGH = 0.75;

// Food court, noise and escalators.
export const FOOD_RANGE = 5;                // floors above and below a food court that come to eat
export const FOOD_PER_DINER = 3;            // takings per diner
export const MEALS = { 12: 0.35, 13: 0.2, 18: 0.2, 19: 0.25 }; // hour -> share of nearby people who eat
export const NOISE_PENALTY = 12;            // happiness points per level of noise heard (Sprint 14: see IMPACTS)
export const ESCALATOR_WALK = 0.25;         // walking cost of a floor climbed by escalator (stairs = 1)

// Hotel rooms (one tick = one hour; hour windows are inclusive) and housekeeping.
export const HOTEL_CHECKIN = [18, 22];      // hours guests arrive
export const HOTEL_CHECKOUT = [7, 10];      // hours guests leave; everyone is out by the last
export const HOTEL_CHECKIN_CHANCE = 0.5;    // per hour in the window, per clean vacant room
export const HOTEL_CHECKOUT_CHANCE = 0.5;
export const HOTEL_WEEKEND_FILL = 1.4;      // check-in chance multiplier on weekend nights
export const HOTEL_NIGHT = 160;             // paid at checkout
export const HOUSEKEEPING_RANGE = 10;       // floors above and below one office cleans
export const CLEAN_PER_HOUR = 2;            // dirty rooms one office cleans per hour
export const STAFF_LIFT_PENALTY = 10;       // happiness a room loses when its cleaners ride the guest lifts

// Event hall, parking, transit, clinic and plant room.
export const HALL_EVENTS = { weekday: [19], weekend: [14, 19] }; // hours an event runs
export const HALL_SEATS = 60;
export const HALL_POP_SHARE = 0.15;         // share of the tower's people at each event, on top of visitors
export const HALL_PER_GUEST = 6;
export const PARKING_SPACES = 6;            // per car park
export const PARKING_USERS = ['office', 'flat']; // one space per let unit of these types
export const PERK_BONUS = { parking: 8, clinic: 5, plant: 5 }; // happiness points each perk adds
export const CLINIC_RANGE = 10;
export const PLANT_RANGE = 15;
export const TRANSIT_VISITORS = 30;         // extra visitors a reachable transit station brings

// Structure catalogue. `kind` drives the rules: core (lobby), transport, unit, service,
// slab (a bare floor that other types may be built over). `under`: 'yes' may go
// below ground, 'only' must; anything else stays above. `staff` lifts carry no guests.
// Lift types carry `span` (max floors climbed) and `capacity` (riders/hour/car).
export const TYPES = {
  lobby:    { label: 'Lobby',    w: 1, h: 1, cost: 150,  kind: 'core' },
  stairs:   { label: 'Stairs',   w: 1, h: 2, cost: 400,  kind: 'transport', under: 'yes' },
  elevator: { label: 'Lift',     w: 1, h: 1, cost: 700,  kind: 'transport', upkeep: 4, span: LIFT_MAX_SPAN, capacity: SHAFT_RUSH_CAPACITY, under: 'yes' },
  express:  { label: 'Express',  w: 1, h: 1, cost: 1400, kind: 'transport', upkeep: 7, span: EXPRESS_MAX_SPAN, capacity: EXPRESS_RUSH_CAPACITY, under: 'yes' },
  office:   { label: 'Office',   w: 3, h: 1, cost: 2400, kind: 'unit', rent: 36, people: 4 },
  shop:     { label: 'Shop',     w: 2, h: 1, cost: 1800, kind: 'unit', rent: 0,  people: 0, perVisitor: 5, under: 'yes' },
  flat:     { label: 'Flat',     w: 2, h: 1, cost: 2000, kind: 'unit', rent: 0,  people: 2, price: FLAT_PRICE },
  security: { label: 'Security', w: 2, h: 1, cost: 2200, kind: 'service', upkeep: 6, range: SECURITY_RANGE },
  food:     { label: 'Food court', w: 3, h: 1, cost: 2600, kind: 'unit', rent: 0, people: 0, perDiner: FOOD_PER_DINER, under: 'yes' },
  escalator: { label: 'Escalator', w: 2, h: 2, cost: 1200, kind: 'transport', upkeep: 2, under: 'yes' },
  floor:    { label: 'Floor',    w: 1, h: 1, cost: 60,   kind: 'slab' },
  hotel:    { label: 'Hotel room', w: 2, h: 1, cost: 3000, kind: 'unit', rent: 0, people: 0, guests: 2, nightly: HOTEL_NIGHT },
  housekeeping: { label: 'Housekeeping', w: 2, h: 1, cost: 1800, kind: 'service', upkeep: 5, range: HOUSEKEEPING_RANGE },
  servicelift: { label: 'Service lift', w: 1, h: 1, cost: 800, kind: 'transport', upkeep: 4, span: LIFT_MAX_SPAN, capacity: SHAFT_RUSH_CAPACITY, staff: true, under: 'yes' },
  hall:     { label: 'Event hall', w: 4, h: 1, cost: 5000, kind: 'unit', rent: 0, people: 0, perGuest: HALL_PER_GUEST },
  parking:  { label: 'Car park', w: 4, h: 1, cost: 2400, kind: 'service', upkeep: 3, spaces: PARKING_SPACES, under: 'only' },
  transit:  { label: 'Transit', w: 6, h: 1, cost: 12000, kind: 'service', upkeep: 20, under: 'only' },
  clinic:   { label: 'Clinic',   w: 2, h: 1, cost: 3200, kind: 'service', upkeep: 8, range: CLINIC_RANGE },
  plant:    { label: 'Plant room', w: 3, h: 1, cost: 2800, kind: 'service', upkeep: 6, range: PLANT_RANGE, under: 'yes' },
  landmark: { label: 'Sky Garden', w: 12, h: 6, cost: LANDMARK_COST, kind: 'service', upkeep: 30 }, // one per tower, floor LANDMARK_MIN_FLOOR up
  // Sprint 14: attractions. Let units like shops (an operator leases them); each brings `draw`
  // visitors to the tower while let and reachable, and earns per visitor, or per guest at its shows.
  arcade:    { label: 'Arcade',     w: 2, h: 1, cost: 3500,  kind: 'unit', rent: 0, people: 0, perVisitor: 3, draw: 4, under: 'yes' },
  cinema:    { label: 'Cinema',     w: 4, h: 1, cost: 9000,  kind: 'unit', rent: 0, people: 0, perGuest: 8, seats: 80, draw: 8, under: 'yes' },
  aquarium:  { label: 'Aquarium',   w: 6, h: 1, cost: 18000, kind: 'unit', rent: 0, people: 0, perVisitor: 6, draw: 20, under: 'yes' },
  themepark: { label: 'Theme park', w: 8, h: 2, cost: 45000, kind: 'unit', rent: 0, people: 0, perVisitor: 10, draw: 40 },
};
export const ATTRACTIONS = ['arcade', 'cinema', 'aquarium', 'themepark'];

// ---- Sprint 15: the unexpected, and mistakes that cost more ----------------------------------------
// Random events start after the first quarter (EVENT_GRACE_TICKS), so a new player can learn first.
// Every per-hour chance is below 0.01, so the tests' fixed draws never trigger one by accident.
export const EVENT_GRACE_TICKS = 7 * 24;
export const LIFT_BREAK_CHANCE = 0.0008;    // per guest shaft per hour
export const LIFT_BREAK_STRAIN = 4;         // x while the lifts are over capacity (strain > 1)
export const LIFT_BREAK_HOURS = 8;          // out of service; riders take the stairs
export const LIFT_REPAIR_COST = 1500;       // fix it now
export const OUTAGE_CHANCE = 0.002;         // per hour: the city cuts the street's power
export const OUTAGE_HOURS = 6;              // plant rooms keep their supply
export const FLOOD_CHANCE = 0.0025;         // per hour: a pipe bursts in a let unit (half as likely within reach of a plant room)
export const FLOOD_HOURS = 18;              // no takings, and the tenants sour
export const FLOOD_MOOD = 30;               // happiness a flooded unit's tenants lose
export const FLOOD_REPAIR_SHARE = 0.2;      // fix it now: this share of the unit's price
export const ECONOMY = {                    // drawn at the start of each quarter from the second
  normal:    { label: 'Normal',    take: 1,    fill: 1 },
  recession: { label: 'Recession', take: 0.8,  fill: 0.6, chance: 0.22 },
  boom:      { label: 'Boom',      take: 1.15, fill: 1.3, chance: 0.18 },
};
export const INSPECTION_DAY = 3;            // day of the quarter (1-based) the inspector calls, from the second quarter
export const INSPECTION_HOUR = 10;
export const INSPECTION_FINE = 400;         // per poor unit, dirty hotel room, burnt shell or cut-off unit
export const BUZZ_HOUR = 9;                 // a protest or a viral day is decided at this hour, for the day
export const PROTEST_CHANCE = 0.35;         // a day's chance while approval is below APPROVAL_OBJECT
export const PROTEST_VISITORS = 0.5;
export const VIRAL_CHANCE = 0.12;           // a day's chance with prestige >= VIRAL_PRESTIGE and approval >= VIRAL_APPROVAL
export const VIRAL_PRESTIGE = 6;
export const VIRAL_APPROVAL = 50;
export const VIRAL_VISITORS = 1.5;
export const FIRE_SPREAD_TICKS = 4;         // a fire nobody puts out spreads to a neighbouring let unit every this many hours
export const REPUTATION_PER_LEAVE = 1;      // each tenant who moves out costs the tower this much reputation
export const REPUTATION_FILL = 0.08;        // fill chance lost per point
export const REPUTATION_FILL_MIN = 0.4;     // at worst, this share of the normal fill chance
export const REPUTATION_DECAY = 1;          // points forgiven at midnight each day
// The city's property tax: at each quarter's end, this share of what the tower cost to build (taken
// before the loan check, so a big tower that earns too little can be pushed into a loan).
export const PROPERTY_TAX = 0.05;
// Fines and lift repairs grow with the tower: x stars.
export const CINEMA_SHOWS = { weekday: [14, 17, 20, 22], weekend: [11, 14, 17, 20, 22] }; // hours a film starts
export const CINEMA_VISITOR_SHARE = 0.5;    // share of visitors at a show, split over the cinemas
export const CINEMA_POP_SHARE = 0.06;       // and of the tower's own people

// Sprint 14: every structure's impact, beyond its price and upkeep.
//   noise     0-3: heard by flats and hotel rooms (fully) and offices (half). Level L is heard at L
//             right beside it, one less per cell of gap along the floor, and one less per floor up
//             or down (so level 1 is only heard right beside it, level 3 two floors away).
//   power     units it draws while built (a vacant unit draws VACANT_POWER of it). The tower pays
//             POWER_PRICE per unit per hour; past the supply it browns out.
//   fire      weight when a fire picks a let unit, and the tower's fire chance scales with the mean.
//   approval  points it adds to (or takes from) the neighbours' approval of the tower.
//   prestige  points it shows the VIP (let units only while let).
export const IMPACTS = {
  lobby:        { noise: 0, power: 1,  fire: 0,   approval: 0,  prestige: 0 },
  floor:        { noise: 0, power: 0,  fire: 0,   approval: 0,  prestige: 0 },
  stairs:       { noise: 0, power: 0,  fire: 0,   approval: 0,  prestige: 0 },
  elevator:     { noise: 1, power: 2,  fire: 0,   approval: 0,  prestige: 0 },
  express:      { noise: 1, power: 3,  fire: 0,   approval: 0,  prestige: 1 },
  servicelift:  { noise: 1, power: 2,  fire: 0,   approval: 0,  prestige: 0 },
  escalator:    { noise: 1, power: 2,  fire: 0,   approval: 0,  prestige: 0 },
  office:       { noise: 0, power: 2,  fire: 1,   approval: 0,  prestige: 0 },
  shop:         { noise: 1, power: 2,  fire: 1,   approval: 0,  prestige: 0 },
  flat:         { noise: 0, power: 1,  fire: 1,   approval: 0,  prestige: 0 },
  food:         { noise: 1, power: 4,  fire: 3,   approval: 0,  prestige: 0 },
  hotel:        { noise: 0, power: 2,  fire: 1.5, approval: 0,  prestige: 1 },
  hall:         { noise: 1, power: 6,  fire: 2,   approval: -1, prestige: 2 },
  security:     { noise: 0, power: 1,  fire: 0,   approval: 1,  prestige: 0 },
  housekeeping: { noise: 0, power: 3,  fire: 0.5, approval: 0,  prestige: 0 },
  parking:      { noise: 1, power: 1,  fire: 1,   approval: -1, prestige: 0 },
  transit:      { noise: 2, power: 5,  fire: 0,   approval: 6,  prestige: 1 },
  clinic:       { noise: 0, power: 3,  fire: 0,   approval: 3,  prestige: 0 },
  plant:        { noise: 1, power: 0,  fire: 0.5, approval: -1, prestige: 0 },
  landmark:     { noise: 0, power: 6,  fire: 0,   approval: 15, prestige: 10 },
  arcade:       { noise: 2, power: 6,  fire: 2,   approval: -2, prestige: -2 },
  cinema:       { noise: 2, power: 10, fire: 2,   approval: -1, prestige: 4 },
  aquarium:     { noise: 0, power: 14, fire: 1,   approval: 4,  prestige: 6 },
  themepark:    { noise: 3, power: 30, fire: 4,   approval: -8, prestige: 4 },
};
export const NOISE_SENSITIVE = { flat: 1, hotel: 1, office: 0.5 };
export const POWER_PRICE = 0.5;             // $ per power unit per hour, paid with the upkeep
export const VACANT_POWER = 0.25;           // share of its power a vacant unit still draws
export const GRID_SUPPLY = 200;             // power the street connection supplies: enough for a tower until plant rooms unlock (3 stars)
export const PLANT_SUPPLY = 150;            // extra supply from each reachable plant room
export const BROWNOUT_TAKE = 0.8;           // takings while demand is over supply
export const BROWNOUT_MOOD = 10;            // happiness every unit loses while browned out
export const APPROVAL_BASE = 60;            // the neighbours' approval before the tower's impacts
export const APPROVAL_FIRE = -10;           // per unit burning
export const APPROVAL_BURNT = -5;           // per burnt shell left unrepaired
export const APPROVAL_POOR = -1;            // per poor unit (unhappy tenants complain), at most APPROVAL_POOR_MAX
export const APPROVAL_POOR_MAX = -20;
export const APPROVAL_OBJECT = 40;          // below: objections, every new build costs OBJECTION_COST x
export const OBJECTION_COST = 1.25;
export const APPROVAL_BLOCK = 25;           // below: no new attractions
export const APPROVAL_PRESS = 30;           // below: the VIP reads the bad press and reviews poorly
export const APPROVAL_POPULAR = 75;         // at or above: POPULAR_VISITORS x visitors
export const POPULAR_VISITORS = 1.1;
export const SPRINKLER_RISK = 0.5;          // fire risk of a unit within PLANT_RANGE of a reachable plant room
export const PRESTIGE_CAP = 15;             // prestige counts at most this much either way

// `car` and `dig` are tools, not types: one adds a car to the lift shaft it is tapped
// on, the other excavates the basement level it is tapped on.
export const TOOL_ORDER = ['lobby', 'floor', 'dig', 'stairs', 'escalator', 'elevator', 'car', 'express', 'servicelift',
  'office', 'shop', 'food', 'flat', 'hotel', 'hall', 'arcade', 'cinema', 'aquarium', 'themepark',
  'security', 'housekeeping', 'parking', 'clinic', 'plant', 'transit', 'landmark'];

// Weather (Sprint 5b, G-40): visual only, never read by the sim. Blocks run from
// WEATHER_BLOCK_START, so the 04:00-10:00 block is the only one that can be foggy.
export const WEATHER_BLOCK_HOURS = 6;
export const WEATHER_BLOCK_START = 4;       // first block of a day starts at 04:00
export const WEATHER_WEIGHTS = { clear: 50, rain: 25, wind: 13, fog: 12 }; // each day's front, out of 100
export const WEATHER_FRONT_SHARE = 0.65;    // chance a block takes the day's front (otherwise clear)
export const FOG_HOURS = [4, 10];           // fog only in this window
export const RAIN_STREAKS = 90;             // screen-space pools
export const SNOW_FLAKES = 60;
export const WEATHER_DIM = { clear: 0, wind: 0.06, rain: 0.3, snow: 0.14, fog: 0.22 }; // how far the sky greys
export const FOG_ALPHA = 0.32;              // the fog layer over the structures; lit windows show through
export const WIND_SLANT = 0.45;             // rain dx per dy in wind (0.12 without)
export const WIND_SWAY_PX = 1.6;            // aerial and lamp-glow sway, world px

// Festivals (Sprint 5b, G-41): drawn from the device date; see src/seasons.js.
export const FESTIVAL_REFRESH_MS = 60000;   // re-read the device date this often
export const FIREWORK_PARTICLES = 96;       // fixed pool
export const FIREWORK_MAX_BURSTS = 3;       // at most this many bursts at once
export const FIREWORK_HOURS = [20, 1];      // game hours fireworks fly (wraps past midnight)
export const FIREWORK_LIFE_MS = 1300;
export const SLED_HOURS = [21, 23];         // the sled crosses once each Christmas game night
export const LANTERN_EVERY = 4;             // CNY lanterns on every 4th parapet cell
export const FLAG_DETAIL_ZOOM = 1.5;        // 14 stripes, canton, crescent and star at this zoom and above
