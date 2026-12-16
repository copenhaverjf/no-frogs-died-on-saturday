# No Frogs Died on Saturday — v0.2 test build

A street-safety sim with an 80s arcade look. Each morning you read The Lily Pad Ledger,
buy improvements for one two-block street, then watch a 10 am–10 pm timelapse as AI frogs
try to cross. Goal: zero frog deaths by Saturday.

What's in this build:
- 15 improvements: speed limit, yield sign, no turn on red, crosswalk paint, daylighting,
  curb cuts, loading zone, street light, leading pedestrian interval, speed hump,
  refuge island, curb extension, flashing beacon, crossing signal, road diet.
- Every intersection starts with painted crosswalks; the two mid-block crossings are optional.
- Turning traffic: side-street cars turn left and right onto Main St; some Main St cars turn
  right off it. West Ave has a signal, Center St stop signs, East Ave none.
- Wheelchair users and parents with strollers, who roll in traffic where there are no curb cuts.
- Daily events (farmers market, field trip, convention, bar crawl, gala).
- The Lily Pad Ledger: front page (traffic, city hall, today) and obituaries with cause and fix.
- Animated title screen.

## Run it

    npm install
    npm run dev        # play at http://localhost:5173
    npm run build      # static site in dist/
    npm run sim        # headless tuning, e.g. RUNS=10 DAYS=0,3,6 npm run sim
    npx tsx scripts/drivers.ts   # driver mix, traffic and deaths for each day

## Where things live

- `src/sim/` — the simulation (pure TypeScript, seeded and repeatable).
  - `world.ts` — frogs, cars, turning cars, signals, sightlines, stopping distance, causes of death.
  - `street.ts` — what the player has built, where each item can go, and what it does to the street.
  - `geometry.ts` — layout: lanes, crossings, corners, poles, humps, loading zones, driveways.
- `src/data/*.json` — tuning: frog types, driver types, days and events, improvement costs.
- `src/game/campaign.ts` — money, goals, payouts ($10k + $2k/day + $250 per frog saved), miss rules.
- `src/game/paper.ts` — writes the morning paper and obituaries from yesterday's results.
- `src/scenes/StreetScene.ts` — all drawing, screens and input (Phaser 4).

Keyboard: Space pause, 1/2/3 speed, D sightlines, Esc closes the shop.
# no-frogs-died-on-saturday
# no-frogs-died-on-saturday
