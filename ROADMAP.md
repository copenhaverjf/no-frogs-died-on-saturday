# No Frogs Died on Saturday — Project Context

This file records how the project got to where it is: the concept, the design decisions and why they were made, what was built in each version, how the code works, what tuning showed, and what is still open. It is written so that someone new to the project (a person or an AI assistant) can pick it up without the original conversation.

Last updated: 17 December 2026, at version 0.3 plus a driver-mix tweak and a terminology change.

---

## 1. The concept

A Frogger-inspired browser game about **pedestrian safety**. The frogs are AI-controlled. The player is the **city manager**, hired to make one dangerous street safe. Each morning the player spends a budget on road improvements, then watches a timelapse of the day as frogs try to cross. The game runs over seven days, like the arcade game Paperboy, from Sunday to Saturday. The goal is **zero frog deaths on Saturday**, which gives the game its title.

**The lesson the game teaches:** road design determines safety more than pedestrian behavior. Every death traces back to something on the street the player could have changed. The game never blames the frog.

### Design pillars

1. **Road design beats pedestrian behavior.** Every death has a cause the player can fix.
2. **Every change is visible.** Lower the speed limit and cars visibly slow down; add a light and the corner visibly brightens.
3. **Frogs are people.** Each frog has a name, age, type and errand. Deaths are cartoon splats, but the obituaries make them matter.
4. **Arcade-short sessions.** A day takes about 3 minutes to watch at 1x; a week takes about 30 minutes.
5. **Teach through failure.** Each death comes with its cause and the improvement that would have prevented it.

### Audience and tone

- Widest possible reach: runs in a web browser on desktop and phones, 16:9 landscape.
- Advocacy-minded: teachable moments when things go wrong.
- Effects should *feel* right rather than match research exactly, but they must behave plausibly (e.g. a lower limit really slows cars).
- Squishes are a cartoon splat that fades out, not graphic.
- Look: modern pixel art with an 80s feel. Sound: chip-flavored, not strict hardware emulation, with the ability to swap music in later.

---

## 2. Design decisions (from the producer Q&A)

These were settled with the project owner early on and still hold unless noted.

| Topic | Decision |
|---|---|
| When the player builds | Between days only. A live "emergency fund" was considered and deferred. |
| The level | One fixed, hand-designed scene: a top-down, east–west main road two blocks long, crossed by three side streets with turning traffic. |
| During the day | The player watches a 10 am to 10 pm timelapse (day and night), can follow individual frogs, and change speed. |
| Day length | 12 game hours. Frog numbers rise every day so each day feels busier. |
| Frogs | Varied abilities and circumstances (kids, elders, wheelchair users, parents with strollers, phone-distracted, night-out), each with an errand: groceries, yoga, dinner, the club. |
| Drivers | Individual personas: commuter, speeder, distracted, aggressive, delivery truck, driverless "Frogmo". |
| Events | Daily events add frogs: farmers market, field trip, convention, bar crawl, gala. Each day's event is announced in the morning paper before the player shops. |
| Money | Flat payout for meeting the day's goal plus a bonus per frog saved. The base payout grows each day to reward investing early. Unspent money carries over. |
| Missing a goal | First miss: keep playing, but **that day's payout is halved** (saved money is untouched). Second miss: game over ("City Manager Fired"). |
| Tradeoffs | Complaints and politics appear only as flavor in the newspaper, not as gameplay. A council approval meter may come later. |
| Trap items | None. Every item in the shop is honest. |
| Improvements | Permanent once built; no selling back. Each goes on a specific marked slot, which caps how many can be built. |
| Leaderboard score | Total frogs saved across the week. (Planned, not built.) |
| Morning paper | *The Lily Pad Ledger*: traffic, city hall and complaints, upcoming events, and obituaries. |
| Terminology | The player is the **city manager** (renamed from "street designer" in December 2026). |

---

## 3. Version history

### Plan document

A full game plan was written as a Claude Doc titled *"No Frogs Died on Saturday — Game Plan"*. It covers the pillars, the core loop, the street, the simulation model, frogs, drivers, the improvement catalog, the week, the paper, art and audio, tech options and a roadmap. **Note:** that doc still says "street designer", lists a sidewalk improvement, a $100 per-frog payout and 16 items. This file and the code are more current.

### v0.1 — Phase 1 gray-box prototype

- Phaser 4 + TypeScript + Vite project.
- Two-block street, 4 lanes, 40 mph, parked cars to the corners, 2 of 8 lights working, one faded crosswalk.
- AI frogs with types and round trips; AI drivers with types; sightlines, darkness, stopping distance.
- 4 improvements: speed limit, crosswalk paint, street light, daylighting.
- Full week with goals, payouts and miss rules; day report with causes of death; "replay day" test mode; follow-a-frog card; "SIGHTS" debug overlay; placeholder chip sound effects.
- Owner feedback: frog behavior and frog numbers felt right; reached Wednesday before the first miss.

### v0.2 — All improvements, turning traffic, the paper

- All 16 planned improvements (one was later removed in v0.3).
- Turning traffic: side-street cars turn left and right onto Main St; some Main St cars turn right off it. West Ave starts with a signal, Center St with stop signs, East Ave with nothing.
- Wheelchair users and parents with strollers. Without curb cuts they go down a driveway and roll along the edge of the travel lane.
- Daily events actually spawn their frogs.
- *The Lily Pad Ledger* morning paper: front page (headline, Traffic, City Hall, Today) and obituary pages with cause and fix.
- 4×4 shop grid showing prices and why an item is unavailable ("needs road diet", etc.).
- Animated title screen.
- Red X marks on the planning screen show where frogs died the day before.
- Owner feedback: difficulty jumped. They lost on Monday.

### v0.3 — Difficulty and traffic fixes (owner requests)

- **Removed the sidewalk improvement** and the missing sidewalk by Club Croak (it cost too much and pushed frogs into the street). 15 improvements remain.
- **Payout raised to $250 per frog saved** (was $100, then $150).
- **Every intersection now starts with painted crosswalks** (all six legs). The two mid-block crossings are optional purchases.
- Fixed a rush-hour **gridlock bug**: queues spilled off-screen, new cars spawned on top of them and stayed stuck. Cars now spawn safely behind queues and don't stop inside crosswalks they can't clear.
- Yielding drivers give up after about 4 seconds if the frog doesn't go.
- Frogs eventually cross side streets during long waits; the maximum wait before a frog crosses anyway dropped from 30 to 20 seconds.
- Turning cars queue correctly and don't merge into backed-up lanes.

### Tweaks after v0.3

- **Sunday driver mix made gentler:** fewer distracted and driverless cars.
- **Saturday gets more Frogmo (driverless) rides** because of the club and dining on Main St. The Saturday paper mentions it.
- **"Street designer" renamed to "city manager"** everywhere in the game.

---

## 4. How the game works now

### Screens and loop

Title → **Morning paper** (front page, then obituaries) → **Plan** (shop + map with glowing slots) → **Timelapse** 10 am–10 pm → **Day report** → next morning's paper → … → end screen.

- The timelapse runs at 1x/2x/4x with pause and skip. 180 simulated seconds = 12 game hours (4 game minutes per second).
- Sunset is around 7:30 pm; darkness ramps from 6:45 to 8:00 pm.
- Controls: everything is tap/click. Keyboard: Space pause, 1/2/3 speed, D sightlines, Esc closes the shop.

### The street (480 × 270 world, about 0.8 ft per pixel)

- Main St runs east–west: 4 travel lanes (westbound on the north half), curbside parking both sides, sidewalks, buildings.
- Side streets: **West Ave** (traffic signal), **Center St** (stop signs on the side street), **East Ave** (uncontrolled, side street yields).
- Destinations on both sides: apartments, grocery, pharmacy, yoga, bistro, bus stop, school, diner, Club Croak, park.
- Crossing slots: six intersection legs (all painted at start) and two mid-block spots (by the bus stop and by the diner).
- 8 light poles (2 working at start), 12 corners for daylighting, 4 speed-hump spots, 4 loading-zone spots, driveways.

### The simulation model

Every crossing comes down to three questions; every improvement changes the answer to at least one:

1. **Where and when does the frog cross?** Route choice weighs detour distance against the frog's patience. Frogs obey walk signals up to their patience, then judge gaps. Frogs assume every car goes about 28 mph, so faster cars fool them.
2. **Does the driver see the frog?** Sight range shrinks at night unless the frog is under a light. Parked cars, double-parked trucks and other vehicles block sightlines. Phone-distracted drivers miss things. Turning drivers mostly watch for cars, not frogs.
3. **Can the driver stop in time?** Reaction time plus braking distance, which grows with the square of speed.

Notable behaviors:
- **Multiple-threat crash:** on 4 lanes, a car stopped for a frog hides it from the car in the next lane. The road diet fixes this.
- Red-light running is decided once per car per signal (distracted 6%, aggressive 4%, others 1%, Frogmo never).
- Bumps under about 4 mph, or a frog walking into the side of a slow car, count as close calls, not deaths.
- The simulation is deterministic: the same seed plus the same purchases replays the same day. This is meant for a future leaderboard that re-runs submitted weeks to verify scores.

**Causes of death** (shown in the report and obituaries, each with a fix): car too fast to stop; not seen in the dark; stepped out from behind parked cars; hidden behind another vehicle; driver on a phone; driver didn't expect a frog; turning driver looked the other way; driver ran a red light; rolling in traffic with no curb cuts. ("Walking in the road: no sidewalk" still exists in code but can no longer happen.)

### Improvements (15)

| Item | Cost    | Where | Effect |
|---|---------|---|---|
| Speed limit −5 mph | $2,000  | Whole road (min 20 mph) | Most drivers slow down; speeders ignore signs |
| Yield-to-frogs sign | $1,000  | Unsignaled crossings | More drivers yield; turning drivers notice frogs more |
| No turn on red | $1,000  | Signalized intersections | Stops side-street right turns on red |
| Crosswalk paint | $2,000  | Any crossing | Frogs gather there; drivers yield more |
| Daylighting | $2,000  | Any corner | Removes corner parking; better sightlines |
| Curb cuts | $3,000  | Both ends of a crossing | Wheelchairs and strollers use the crosswalk |
| Loading zone | $4,000  | One side of one block | Trucks pull in instead of double-parking |
| Street light | $5,000  | Empty poles | Night visibility in a circle |
| Leading pedestrian interval | $5,000  | Signalized intersections | 3-second head start; turning drivers see frogs |
| Speed hump | $5,000  | 4 spots | Slows everyone, speeders included |
| Refuge island | $8,000  | Mid-block crossings, needs road diet | Two-stage crossing |
| Curb extension | $10,000 | Any crossing | Shorter crossing, clear sightlines, slower turns |
| Flashing beacon | $10,000 | Painted crossings without a signal | Most drivers stop when it flashes |
| Crossing signal | $20,000 | Mid-block crossings, Center St, East Ave | Cars stop on red |
| Road diet | $40,000 | Whole road | 2 lanes + center turn lane; ends multiple-threat crashes |

Note: curb cuts and curb extensions are bought **per crossing (both ends)**, not per corner as the original plan said, to keep the map from filling with tiny buttons.

### The week

| Day | Frogs | Max deaths | Traffic | Event |
|---|---|---|---|---|
| Sunday | 40 | 16 | 0.8× | Quiet Sunday |
| Monday | 60 | 18 | 1.1× | Rush hour and deliveries |
| Tuesday | 80 | 16 | 1.0× | Farmers market at the park (strollers, elders, wheelchairs) |
| Wednesday | 100 | 12 | 1.1× | Field trip: 24 kids, school to grocery, 2 pm |
| Thursday | 120 | 7 | 1.2× | Convention arrivals by bus |
| Friday | 150 | 3 | 1.2× | Bar crawl, Bistro to Club Croak, after 8 pm |
| Saturday | 200 | 0 | 1.2× | Gala at the Bistro and club night |

**Driver mix by day:**

| Day | Commuter | Speeder | Distracted | Aggressive | Truck | Frogmo |
|---|---|---|---|---|---|---|
| Sunday | 70% | 20% | 5% | 0% | 0% | 5% |
| Mon–Wed | 43% | 14% | 14% | 7% | 14% | 7% |
| Thursday | 40% | 13% | 20% | 7% | 13% | 7% |
| Friday | 33% | 20% | 20% | 13% | 7% | 7% |
| Saturday | 25% | 19% | 19% | 13% | 6% | 19% |

About 190–230 vehicles per day, of which 40–60 turn onto Main St from the side streets.

**Money:** start with $15,000. Payout when the goal is met: $10,000 + $2,000 × day number (Sunday = 0) + $250 per frog saved. The whole shop costs far more than a week's earnings, so the player must choose.

### The morning paper (*The Lily Pad Ledger*)

- **Front page:** a headline about yesterday, a subhead, and three columns. *Traffic* gives the main cause of death, the worst spot, jaywalking, double parking, red-light runners and wheelchairs in traffic. *City Hall* gives reactions to what was built, politics and the budget. *Today* gives the event, the frog forecast and sunset. Today's goal sits at the bottom.
- **Obituaries:** every frog that died, four per page, with name, age, errand, location, time, a personal detail, and boxed cause and fix.
- Sunday's edition introduces the broken street ("City Hires New City Manager").

---

## 5. Code map

```
src/
  main.ts                 Boots Phaser (1920x1080 canvas, camera zoom 4 over a 480x270 world), loads the pixel font
  audio.ts                Placeholder chip sound effects with the Web Audio API
  scenes/StreetScene.ts   All drawing, screens (title, paper, plan, run, report, end), shop, input
  game/campaign.ts        Money, goals, payouts, miss rules, purchases
  game/paper.ts           Writes the morning paper and obituaries from yesterday's results
  sim/                    The simulation: pure TypeScript, no drawing, seeded and repeatable
    world.ts              Frogs, cars, turning cars, signals, sightlines, collisions, causes of death
    street.ts             What has been built, where each item can go, and the build rules
    geometry.ts           Street layout: lanes, crossings, corners, poles, humps, loading zones, driveways, places
    content.ts            Types and loaders for the JSON data
    rng.ts                Seeded random number generator (mulberry32)
  data/                   Tuning numbers (edit these first)
    days.json             Frog counts, goals, traffic level, driver mix, events per day
    frogTypes.json        Speed, patience, attention, visibility, ages, obituary details per frog type
    driverTypes.json      Speed over limit, reaction time, yielding, phone use per driver type
    improvements.json     Names, costs, help text for the shop
scripts/
  simulate.ts             Headless tuning: average deaths for different street builds
  drivers.ts              Per-day report: driver mix, vehicle counts, deaths and causes
```

Commands:

```
npm install
npm run dev                  # play locally at http://localhost:5173
npm run build                # static site in dist/
npm run sim                  # e.g. RUNS=10 DAYS=0,3,6 npm run sim
npx tsx scripts/drivers.ts   # driver mix and difficulty per day
```

`vite.config.ts` uses `base: './'`, so the built site works at any URL path. In the browser console, `window.nfdos` exposes the Phaser game for debugging.

---

## 6. Tuning findings

Averages over several simulated days, as of v0.3:

| Situation | Deaths | Goal |
|---|---|---|
| Sunday, untouched street | ~15 | 16 |
| Sunday, cheap fixes | ~12 | 16 |
| Monday, untouched street | ~19–20 | 18 |
| Monday, a typical first purchase | ~14–18 | 18 |
| Tuesday, untouched (farmers market) | ~27, about 11 from wheelchairs/strollers with no curb cuts | 16 |
| Tuesday with 4 curb cuts | ~16 | 16 |

Observations:
- **Sunday to Monday is the biggest difficulty step:** trucks, aggressive drivers, more distracted drivers and about 37% more traffic all arrive at once. "Hidden" deaths go from about 3 to about 7. A smoother ramp was proposed but not yet decided.
- **Painting mid-block crossings on 4 lanes can raise deaths:** more frogs use them and the multiple-threat crash hits harder. This matches real-world findings but may feel unfair without explanation. The road diet or refuge islands fix it.
- **A perfect Saturday is very hard.** In v0.2 testing, a strong but affordable build averaged about 4 Saturday deaths, and even building everything everywhere reached zero only about one Saturday in three. The remaining deaths are mostly turning drivers and drivers on phones. Whether a perfect Saturday should be rare or reliably reachable is the main open design question.
- The simulation costs about 0.1–0.8 ms per step, depending on the day.

---

## 7. Deployment

- **Hosting:** GitHub Pages via GitHub Actions. The workflow at `.github/workflows/deploy.yml` checks out the code, installs with `npm ci`, runs `npm run build` and deploys `dist/`. It follows Vite's official static-deploy example. In the repository, go to Settings → Pages and set the source to **GitHub Actions**.
- **`.gitignore`** should contain `node_modules/` and `dist/`. Keep `package-lock.json` in the repository, because `npm ci` needs it.
- Other options considered: itch.io for a public game page (upload a zip of `dist/` with `index.html` at the top level, set to 16:9 such as 960×540, with fullscreen and mobile-friendly on), Netlify, Cloudflare Pages, Vercel.
- A private copy is also published as a Claude artifact for quick sharing with testers.

---

## 8. Open questions and next steps

**Open design questions**
- Should a perfect Saturday be rare or reliably reachable? This decides how much to tune down turning and distracted-driver deaths.
- Smooth the Sunday → Monday jump? A proposed ramp: trucks 0% → 5% → 8% → 10%, traffic 0.8× → 0.9× → 1.0×.
- Cut Sunday speeders from 20% to about 10%? Speeders are the biggest lever left for a gentler Sunday.
- Should the paper explain the mid-block paint paradox so it doesn't feel unfair?

**Known gaps**
- Cars don't turn left from Main St onto the side streets, so the center turn lane after a road diet goes unused.
- No real art or music yet: gray-box shapes, a pixel font and placeholder sound effects.
- No mid-week saving: closing the tab loses the run.
- Not yet tested on a real phone.
- The original plan doc is out of date on terminology, the sidewalk item, the payout and the item count.

**Roadmap from the plan (remaining phases)**
- **Phase 4 — Look and sound:** pixel art and a fixed palette, chiptune tracks (BeepBox or Furnace) and sound effects (jsfxr), phone layout polish, mid-week saving.
- **Phase 5 — Launch:** a balance pass with automated runs, accessibility (text size, colorblind-safe colors), an itch.io page and trailer, simple analytics.
- **After launch:** leaderboard (verified by replaying the seed and purchases), emergency fund for live fixes, council approval meter, weather, new streets.