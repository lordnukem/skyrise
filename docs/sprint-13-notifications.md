# Sprint 13: notifications (2026-11-28)

Goal: make the game's big moments feel like moments. Screens: `docs/screenshots/s13-notifications.png`.

## Event cards (`src/notify.js`)

Cards drop in at the top of the stage with a small bounce, each with a coloured edge, an icon
badge, a title, a line of text and a bar that shows how long it stays. Tap a card to dismiss it.
At most two show at once; the rest queue. Urgent cards jump the queue and stay.

| Moment | Card |
|---|---|
| A new star | gold, the icon spins in, confetti; lists the tools it unlocks |
| A star lost | amber, with a "Why?" button that opens the tower sheet |
| VIP review | gold or amber; five or two stars stamp in one by one, with a quote; a poor review says why |
| Fire | red, role=alert, shakes on arrival and pulses until it is out; "Show me" centres the camera on the fire (zooming in if needed) and selects the room. Fires already burning when a tower loads get one too. |
| Fire out / burnt out | green "Fire out", or amber "burnt out" with "Show me" that opens the repair card |
| Hall event | purple: "an event tonight", how many guests, "Show me" |
| New tenant | green: the business name and floor; at most one every 15 s |
| Tenants moved out, units cut off, unhappy units | amber, with what to do |
| Loan taken | amber, stays until dismissed |
| Festival greeting | purple, confetti |

The status line at the bottom keeps hints and build feedback ("Built Office on floor 4 for $2,400").

## The quarter report (`src/ui.js`)

- A verdict banner: Great / Good / Steady / Tough quarter, Stars up / down, Loan taken or Game
  over, with an icon that pops in and a line saying why.
- A PROFIT or LOSS stamp thumps onto the banner.
- Income rows with bars that grow to their share, upkeep in red; every sum counts up, row by row.
- The net in large type, green or red.
- The stars: a gained star stamps in, a lost one drops and fades.
- Confetti for a great quarter or stars up; rain for a tough one.

## Reduced motion

Cards appear and leave without movement; no confetti, shaking or pulsing; the report shows its
final numbers at once with no stamp, bars or rain animation.

## Checks

- `tests/e2e/sprint13.mjs`: 14 checks: a real fire's card (role=alert) and its Show me centring
  and selecting the room; a real quarter end opening the report with a verdict, a stamp, a signed
  net and five stars; VIP stars; tap to dismiss; the two-card limit and queue; reduced motion.
- `tests/e2e/sprint7.mjs` now finds the cut-off warning as a card. All suites pass; 80 node tests.
