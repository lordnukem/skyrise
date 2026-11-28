# Sprint 15: the unexpected, and mistakes that cost more (2026-11-28)

Goal: a harder game that stays playable. More things go wrong without warning, each one shows
up on screen with a way to deal with it, and mistakes cost more and last longer. The first
quarter is a grace period with no random events. All numbers are in `src/constants.js`, so tuning
takes a one-line change. Screens: `docs/screenshots/s15-trouble.png` (a power cut, a protest and
a broken lift), `docs/screenshots/s15-flood-lift.png` (a flooded office and the out-of-order
tape, zoomed in).

## Things that go wrong (from the second quarter)

| Event | Chance | What it does | What the player can do |
|---|---|---|---|
| **Lift breakdown** | 0.08% per shaft per hour, x4 while the lifts are over capacity | The whole shaft is out of order for 8 h. Riders walk the stairs, so the floors above sour and queues grow. Drawn with hazard tape and a blinking OUT OF ORDER sign. | **Repair now** from the card or the shaft's inspect card: $1,500 x stars. Or wait it out. Keep the lifts under capacity so they break less. |
| **City power cut** | 0.2% per hour | The street supplies nothing for 6 h, so only plant rooms give power. Without enough of them the tower browns out (takings x0.8, moods down) and goes dark. | Build plant rooms (from 3 stars). |
| **Burst pipe** | 0.25% per hour (half as likely within a plant room's range) | A let unit floods for 18 h: no income, and its tenants lose 30 happiness. Drawn as rippling water with drips from the ceiling. | **Pump out** from the card or the unit's card: 20% of the unit's price. |
| **Economy** | drawn at each quarter's start | Recession (22%): takings x0.8, vacant units let at 0.6x the rate. Boom (18%): takings x1.15, lets x1.3. Otherwise steady. Shown on the clock line. | Keep cash in hand for a recession. |
| **The inspector** | day 3, 10:00, every quarter | Fines each poor unit, dirty hotel room, burnt shell and cut-off unit: $400 x stars each, paid at once. | Fix problems before day 3. |
| **Protest** | 35% a day while the neighbours object | Half the visitors for the day; a crowd with placards in front of the lobby. | Win the neighbours back (transit, clinics, gardens). |
| **Viral day** | 12% a day with prestige 6+ and approval 50+ | 1.5x visitors for the day; a crowd holding up phones and flashing cameras. | A reward for a well-liked, prestigious tower. |

## Mistakes cost more

- **Fires spread.** A fire with no security in range spreads to a let unit beside it, above or
  below every 4 hours, and burns out after 10 hours (was 12).
- **Tenants leave sooner.** After 18 unhappy hours (was 24). Each move-out costs **reputation**,
  and each point makes vacant units let 8% slower (to at worst 40% of the normal rate). One point
  is forgiven at midnight each day.
- **Stars need happy tenants.** From 3 stars the rating also needs few unhappy tenants over the
  day (an average over about 24 hours): at most 20% for 3 stars, 12% for 4 and 6% for 5. A tower
  that lets its lifts slip loses stars, not just rent. The tower sheet lists the need.
- **Property tax.** At each quarter's end the city takes 5% of what the tower cost to build,
  before the loan check, so a big tower that earns too little can be pushed into a loan.
- **Loans cost more.** You owe 1.4x what you borrowed (was 1.2), and 35% of each profitable hour
  goes to repaying it (was 25%).

## Where the player sees it

- Event cards for each event, with an action where one helps: **Repair $X** (lift), **Pump out
  $X** (flood). Others: "City power cut" / "City power back", "Recession" / "Boom!" / "The
  economy steadies", "Inspector's fine: $X" (naming what was found) or "Inspection passed",
  "Protest outside!", "Your tower went viral!", and "The fire spread to floor N!".
- The clock line adds "Recession" or "Boom" and "Power cut" while they last.
- Inspect cards: a broken shaft shows "Out of order" and **Repair now**. A flooded unit shows
  "Flooded" and **Pump out**.
- The tower sheet: economy, reputation (and how much slower units let), the day's unhappy share,
  the property tax per quarter, and the inspector's day and fine.
- The quarter report: rows for repairs, the inspector's fines and the property tax. A losing
  quarter says "Fines and repairs ate the profit" when that is why.

## Balance (bots, 2026-11-28)

| | Before Sprint 15 | Sprint 15 |
|---|---|---|
| Reference bot, seed 7: Sky Garden crowned | quarter 9 | quarter 11-12 |
| Weak bot, seed 7: Sky Garden crowned | not measured | quarter 25 |
| Weak bot, seeds 1-4, 20 quarters: crowned | - | none of the four |
| Loans taken | 0 | 0 (lowest cash about $1,200-1,500) |
| 5 stars reached | quarter 4 | quarter 4 (one seed fell back to 3 stars in quarter 17) |

The slower climb comes from the stars needing happy tenants. The bots never borrow: they spend
only to a fixed reserve and never take risks a human would. So the bots show the game is still
winnable; they do not show how often a human player gets into trouble. The likely pressure
points for a person are the inspector's fines (up to $2,000 a problem at 5 stars), a recession
quarter, and an unchecked fire. The tuning knobs are the chances and costs in the table above.

## Saves

Save version 8 stores broken lifts, floods, the power cut, the economy, the day's buzz,
reputation and the inspector's last visit. Version 1-7 saves still load (with a steady economy
and nothing broken). Bad values are clamped: a breakdown or power cut cannot outlast its normal
length, and an unknown economy or buzz is dropped.

## Checks

- `node tests/run.js`: 95 tests, nine new:
  - no events in the grace quarter
  - breakdown, power cut and flood, with repairs priced by stars
  - a flooded unit earns nothing and sours
  - recession and boom
  - the inspector's fines and once-a-quarter visit
  - protest and viral visitors
  - fire spreading, and security stopping it
  - reputation and its daily forgiveness
  - the v8 save round trip and clamping

  The older tests run with random events off (`SIM.events = false`), so their numbers are
  unchanged.
- `tests/e2e/sprint15.mjs`: 14 checks at 360x740:
  - a tower loaded mid-trouble: the clock line, dark windows, the broken shaft, the flood, the protest
  - the power cut card
  - Repair now and Pump out at their prices
  - a real inspector's fine card
  - the report and tower sheet rows
  - reduced motion holding still, with no script errors

  All 10 browser suites pass (107 checks).
- The Godot branch (`claude/skyrise-godot`) does not have these rules.
