# Sprint 14: attractions, and what every structure costs beyond its price (2026-11-28)

Goal: mall attractions, and a real price for every structure beyond its build cost and upkeep:
noise, power, fire risk, the neighbours' approval and the VIP's view. All numbers are in one
table, `IMPACTS` in `src/constants.js`, so tuning is a one-line change. Screens:
`docs/screenshots/s14-attractions.png`.

## Attractions

Let units, like shops: an operator leases them; while let and reachable each brings visitors to
the whole tower (so every shop earns more), and earns from them.

| | Stars | Size | Cost | Visitors | Earns |
|---|---|---|---|---|---|
| Arcade | 2 | 2x1 | $3,500 | +4 | $3 a visitor an hour |
| Cinema | 3 | 4x1 | $9,000 | +8 | $8 a seat at films 14, 17, 20, 22h (and 11h at weekends); 80 seats, filled by half the visitors and 6% of the tower |
| Aquarium | 4 | 6x1 | $18,000 | +20 | $6 a visitor an hour |
| Theme park | 4 | 8x2 | $45,000 | +40 | $10 a visitor an hour |

Each is drawn in `src/rooms.js`: a neon arcade with glowing cabinets and players; a cinema whose
screen plays a film at show times to rows of red seats that fill with the audience, with a popcorn
stand; an aquarium with fish crossing the tank, weed swaying, bubbles rising and visitors in
silhouette; a two-floor theme park with a turning Ferris wheel, a roller coaster whose car runs
the track, and strings of lights. New toolbar icons: Kenney's joystick and film camera, and a fish
tank and Ferris wheel drawn in the same style. Invented names (Panggung Bintang, Akuarium Samudera,
Taman Tema Angkasa…).

## Impacts (every structure)

| | What it does |
|---|---|
| **Noise** 0-3 | Heard right beside the source at its level, one less per cell of gap and per floor away. Flats and hotel rooms lose 12 happiness per level heard, offices half. Replaces the old "noisy neighbour" rule, which it reproduces for level-1 sources (shops, lifts, food courts). The theme park (3) is heard two floors away. |
| **Power** | Every structure draws (vacant units a quarter). The tower pays $0.50 per unit per hour with the upkeep, shown as its own row in the quarter report. The street supplies 200; each reachable plant room adds 150. Over the supply the tower browns out: takings x0.8 and every unit's happiness -10. |
| **Fire risk** | Food courts 3, the theme park 4, offices 1. Fires pick units in proportion, and the tower's fire chance scales with the mean risk. A plant room's sprinklers halve the risk within its range. |
| **Neighbours' approval** 0-100 | Starts at 60. Transit +6, clinics +3, the aquarium +4, the Sky Garden +15; the theme park -8, arcades -2, car parks, plant rooms and halls -1; each burning unit -10, burnt shell -5, poor unit -1 (to -20). Below 40 every build costs 25% more; below 25 no new attractions; at 75 or more, 10% more visitors. |
| **VIP prestige** | Aquarium +6, cinema and theme park +4, halls +2, the Sky Garden +10, arcades -2, capped at ±15. The VIP judges the best clean room's happiness plus the prestige; with approval below 30 the press is bad and the review is poor whatever the room. |

## Where the player sees it

- Tool hints end with the impacts ("Impact: very loud, power 30, high fire risk, neighbours -8,
  prestige +4"), even for locked tools, and show the real price when the neighbours object.
- The inspect card: the noise a unit hears and what it costs it, what an attraction brings, and the
  unit's own impact.
- The tower sheet: power (demand of supply, bill per hour, brownout), the neighbours (score and what
  it means), VIP prestige, fire risk.
- Event cards: Brownout (stays until fixed) and Power restored; "The neighbours object", "are
  furious", "love it". A tower that loads in a brownout or with objections hears about it in its
  first hour.

## Balance (reference bot, 30 quarters, seeds 7 and 3)

Same pace as Sprint 13: 5 stars in quarter 4, the Sky Garden in quarter 9, no loans, lowest cash
about $1,600. The new pressure shows where intended: the bot ignores noise and power, and has poor
units in 23 of 30 quarters (Sprint 13: 2), never more than a quarter of its units for more than 4
hours. A player who reads the cards and builds plant rooms avoids most of it.

## Found on the way

- The save loader did not restore the quarter's power total (the round-trip test caught it).
- With the street at 120, a 2-star tower could brown out before plant rooms unlock at 3 stars, with
  no way to fix it: the street now supplies 200.
- A tower that loaded in a brownout never got the card; it now does.
- "Aquarium" did not fit its toolbar button at 320 px: it breaks as "Aqua-rium".

## Checks

- `node tests/run.js`: 86 tests, six new: noise by level and distance (offices half, lifts level 1),
  power bill and brownout fixed by a plant room, approval moves and its effects on cost and permits,
  weighted fire picks (the food court burns in proportion to its risk, within 2%), prestige winning
  the VIP and bad press losing it, attractions' visitors and cinema shows. Seven older tests now
  include the power bill or the popular bonus.
- `tests/e2e/sprint14.mjs`: 10 checks at 360x740: the four tools and icons, the impact hint, the
  tower sheet rows, a flat's noise on its card, a real brownout card, the attractions by day and
  night, and reduced motion holding still. All suites pass; 60 fps.
- The Godot branch (`claude/skyrise-godot`) does not have these rules.
