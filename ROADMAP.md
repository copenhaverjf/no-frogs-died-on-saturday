# No Frogs Died on Saturday — Project Context

This file records how the project got to where it is: the concept, the design decisions and why they were made, what was built in each version, how the code works, what tuning showed, and what is still open. It is written so that someone new to the project (a person or an AI assistant) can pick it up without the original conversation.

Last updated: 17 December 2026, at version 0.4.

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
| Where frogs cross | Only at the six intersection crosswalks. No jaywalking and no mid-block crossings (v0.4). |
| Perfect Saturday | Reliably reachable: at least 8 of 10 Saturdays with zero deaths once the winning street is built (v0.4). |

---

## 3. Version history

### Plan document

A full game plan was written as a Claude Doc titled *"No Frogs Died on Saturday — Game Plan"*. It covers the pillars, the core loop, the street, the simulation model, frogs, drivers, the improvement catalog, the week, the paper, art and audio, tech options and a roadmap. **Note:** that doc is out of date. It still says "street designer", lists a sidewalk improvement, mid-block crossings, refuge islands, a $100 per-frog payout, the old prices and 16 items, and has no speed cameras. This file and the code are more current.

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

### v0.4 — Intersections only, left turns, a winnable Saturday (owner requests)

Owner requests:
- **Frogs cross Main St only at the six intersection crosswalks.** Jaywalking, the two mid-block crossings, driveways and the refuge island are gone. Without curb cuts, wheelchairs and strollers bump down the curb at the crosswalk, cross at about half speed, and struggle back up the far curb.
- **Sunday driver mix:** 90% commuters, 5% speeders, 5% Frogmo. No distracted or aggressive drivers and no trucks.
- **Main St cars turn left onto the side streets.** Before the road diet a left turner waits in the inner lane and blocks it. After the road diet it moves into the center turn lane. Either way it waits for a gap in oncoming traffic.
- **New prices** (see the improvements table) and a **$20,000 starting budget**.
- **A perfect Saturday should be reliably reachable** (at least 8 of 10 Saturdays) once the right improvements are built.

New item:
- **Speed camera** ($8,000, one for each half of Main St). Near a camera every driver keeps within 3 mph of the limit, including speeders and aggressive drivers. Added because playtesting showed speeders and distracted drivers as the hardest problem.

Simulation fixes found while balancing (each one caused deaths the player could not fix):
- Side-street cars finished their turn inside the crosswalk and became full-length Main St cars on top of frogs crossing on the walk signal. Turn paths now end past the crosswalk.
- Frogs waiting at a signal crossed blindly after 20 seconds. The "just go" rule now applies only at unsignaled crossings.
- Frogs walked through cars stopped in the crosswalk and were hit when the car moved. Frogs now wait for the crosswalk to clear.
- Side-street right and left turners used separate queues on the same approach, drove on top of each other and hid frogs from each other.
- Turning drivers only predicted crossing frogs 0.8 s ahead and treated walking frogs as standing still. They now predict where any moving frog will be when the car gets there.
- A frog walking into the side of a slow turning car counted as a splat. It is now a bump, as with Main St cars.
- One car could kill a whole group at once. A driver who hits a frog now stops for 4 seconds, and one crash kills at most 2 frogs.

Design changes to support the balance:
- **Signals respond to the walk button.** Once a frog is waiting, Main St green ends after 12 s instead of running the full 26 s.
- **Frogs crossing against a green light** wait for a clearly safe gap. Impatience no longer shrinks their safety margin there.
- **Kids wait longer for the walk signal** (12 s → 20 s), night-out frogs too (12 s → 15 s).
- **The field trip uses a new frog type, "Kid on a field trip":** the class walks at a group pace and waits for the walk signal, but the kids are still small and hard to see.
- **New daily goals:** 10 / 10 / 9 / 8 / 5 / 3 / 0. Without jaywalking, and with the turning fixes, the street is much safer and the old goals were far too loose.
- **The morning paper says where each event's frogs will cross** (for example, "The class will cross Main St at Center St").
- Removed the unused "no sidewalk" cause of death and the jaywalking count.

New tuning scripts: `scripts/campaign.ts` plays whole weeks with a buying plan and the real budget; `scripts/deaths.ts` lists every death with its circumstances; `scripts/simulate.ts` now shows each build's cost and zero-death rate.

### v0.5 — Traffic flow: cars and frogs stop getting stuck (owner request)

Playtesting showed frogs stuck for long periods because backed-up cars could not move and blocked the crosswalks. On the road-diet street, cars sat still for up to 2½ minutes, and frogs waited up to 2½ minutes at the curb. The cause was a set of deadlocks: cars waited for frogs that were waiting for those same cars.

- **Taking turns.** Once a car (or turning car) has waited 3 s for frogs, frogs still on the curb let it go first, unless a frog has itself waited 25 s. Once a car has waited 8 s, every waiting frog lets it through. Cars and frogs share one rule, so they always agree. Only at crossings without a signal.
- **Frogs at the curb edge.** A frog waiting on a curb extension stands at the edge of the lane, so cars stop for it. Exceptions:
  - the take-turns rule above;
  - a frog waiting for the walk light, while the car has the green;
  - a car that is already over the frog's crossing line, which clears the crosswalk instead of stopping in it.
- **Waved across.** A car stopped just short of a frog's line, waiting for frogs, lets the frog cross in front of it.
- **Keep the crosswalk clear.** A car doesn't enter a crosswalk unless there is room for the whole car past it, so queues don't stop on top of crosswalks.
- **A limit on cars per block.** Main St is split into blocks at the side streets. Each lane of a block holds at most one car per 40 px (about 32 ft): 4 cars in a middle block, 5 in an end block including the off-screen approach. Cars enter Main St, from either end or out of a side street, only while the block has room. Traffic is metered at the edges instead of jamming in the middle.
- **Side-street queues are capped** at 3 waiting cars per approach. This also fixes cars stacking on top of each other at the side-street entrance.
- **Side-street mouths.** A stopped turning car no longer holds up frogs walking along the sidewalk, unless it is right in the way or has already waited for frogs.

Safety fixes made alongside, because more flow put frogs in front of more moving cars:
- **Queues about to move.** Frogs trust a stopped car only when it is held by them, a red light or a full crosswalk, or when the car ahead of it isn't moving. They no longer step in front of a queue that is starting to roll. On the walk signal they also wait for a car caught past the stop line whose queue is pulling away.
- **Waiting turning cars.** Frogs now look for a waiting turning car anywhere on their side street before stepping out.
- **Instant reaction when creeping.** Drivers creeping along in traffic (under about 10 mph) react instantly to a frog within 30 px.
- **No stepping in front of a close car.** Even a frog that has given up waiting won't step in front of a car that will arrive within about a second.

Diagnostics:
- Every car now records why it is going the speed it is (for example "red light", "following" or "yielding to a waiting frog").
- `scripts/traffic.ts` reports car stop times and their causes, frog curb waits and what blocked them, and side-street-mouth holds.

**Results, Saturday, core build (3 simulated days):**

| | Before | After |
|---|---|---|
| Car stops, slowest 10% | 121 s | 14 s |
| Longest car stop | 168 s | about 100 s |
| Frog curb waits, slowest 10% | 66 s | 59 s |
| Longest frog curb wait | 150 s | 122 s |
| Cars per day | 42 | 55 |

On Monday the longest car stop fell from 141 s to 51 s and the longest frog wait from 137 s to 100 s.

---

## 4. How the game works now

### Screens and loop

Title → **Morning paper** (front page, then obituaries) → **Plan** (shop + map with glowing slots) → **Timelapse** 10 am–10 pm → **Day report** → next morning's paper → … → end screen.

- The timelapse runs at 1x/2x/4x with pause and skip. 180 simulated seconds = 12 game hours (4 game minutes per second).
- Sunset is around 7:30 pm; darkness ramps from 6:45 to 8:00 pm.
- Controls: everything is tap/click. Keyboard: Space pause, 1/2/3 speed, D sightlines, Esc closes the shop.

### The street (480 × 270 world, about 0.8 ft per pixel)

- Main St runs east–west: 4 travel lanes (westbound on the north half), curbside parking both sides, continuous sidewalks, buildings.
- Side streets: **West Ave** (traffic signal), **Center St** (stop signs on the side street), **East Ave** (uncontrolled, side street yields).
- Destinations on both sides: apartments, grocery, pharmacy, yoga, bistro, bus stop, school, diner, Club Croak, park.
- Crossings: six intersection crosswalks, one on each side of each side street, all painted at the start. These are the only places frogs cross Main St.
- 8 light poles (2 working at start), 12 corners for daylighting, 4 speed-hump spots, 4 loading-zone spots, 2 speed-camera spots, signal spots at Center St and East Ave.

### The simulation model

Every crossing comes down to three questions; every improvement changes the answer to at least one:

1. **Where and when does the frog cross?** Each frog picks the intersection crosswalk that best balances walking distance against signals, paint, beacons and (for wheelchairs and strollers) curb cuts. Frogs obey walk signals up to their patience, then judge gaps. Frogs assume every car goes about 28 mph, so faster cars fool them.
2. **Does the driver see the frog?** Sight range shrinks at night unless the frog is under a light. Parked cars, double-parked trucks and other vehicles block sightlines. Phone-distracted drivers miss things. Turning drivers mostly watch for cars, not frogs.
3. **Can the driver stop in time?** Reaction time plus braking distance, which grows with the square of speed.

Notable behaviors:
- **Multiple-threat crash:** on 4 lanes, a car stopped for a frog hides it from the car in the next lane. The road diet fixes this.
- **Turning traffic:** side-street cars turn left and right onto Main St; Main St cars turn right, and left (about 10% of inner-lane cars, or of all cars after a road diet), onto the side streets. Turning drivers predict where moving frogs will be, but they notice frogs less reliably than cars, and drivers on phones can miss them entirely.
- **Signals** cycle Main St green, yellow, all-red, an optional 3-second leading pedestrian interval, then side-street green with the walk signal. Main St green lasts 26 s, or 12 s once a frog has pushed the walk button.
- **Crossing against the light:** after their patience runs out, frogs at a signal may cross against it, but only in a clearly safe gap. At unsignaled crossings a frog that has waited 20 s goes regardless, though never in front of a car less than about a second away.
- **Taking turns at unsignaled crossings:** a car that has waited 3 s for frogs goes before frogs still on the curb (8 s: before every waiting frog). Frogs that have waited 25 s get priority back.
- **Traffic metering:** each lane of each block of Main St holds at most 4–5 cars. Cars enter only when there is room, and side-street queues are capped at 3. Cars don't stop inside a crosswalk: they wait for room past it, and a car already over a frog's line clears it.
- **Queues:** frogs don't step in front of a stopped car whose queue is starting to move. Drivers creeping in traffic react instantly to a frog right in front of them.
- **No curb cuts:** wheelchairs and strollers cross at about half speed and get stuck at the far curb, but they misjudge gaps as if they could cross at full speed.
- Red-light running is decided once per car per signal (distracted 6%, aggressive 4%, others 1%, Frogmo never).
- Bumps under about 4 mph, or a frog walking into the side of a slow car, count as close calls, not deaths. A driver who hits a frog stops for 4 seconds, and one crash kills at most 2 frogs.
- The simulation is deterministic: the same seed plus the same purchases replays the same day. This is meant for a future leaderboard that re-runs submitted weeks to verify scores.

**Causes of death** (shown in the report and obituaries, each with a fix): car too fast to stop; not seen in the dark; stepped out from behind parked cars; hidden behind another vehicle; driver on a phone; driver didn't expect a frog; turning driver looked the other way; driver ran a red light; stuck in traffic with no curb cuts.

### Improvements (15)

| Item | Cost | Where | Effect |
|---|---|---|---|
| Speed limit −5 mph | $2,000 | Whole road (min 20 mph) | Most drivers slow down; speeders ignore signs |
| Yield-to-frogs sign | $1,000 | Unsignaled crosswalks | More drivers yield; turning drivers notice frogs more |
| No turn on red | $1,000 | Signalized intersections | Stops side-street right turns on red |
| Crosswalk paint | $2,000 | Any crosswalk | Frogs gather there; drivers yield more. **All six start painted, so there is currently nothing to buy.** |
| Daylighting | $2,000 | Any corner | Removes corner parking; better sightlines |
| Curb cuts | $3,000 | Both ends of a crosswalk | Wheelchairs and strollers cross at full speed |
| Loading zone | $4,000 | One side of one block | Trucks pull in instead of double-parking |
| Street light | $5,000 | Empty poles | Night visibility in a circle |
| Leading pedestrian interval | $5,000 | Signalized intersections | 3-second head start; turning drivers see frogs |
| Speed hump | $5,000 | 4 spots | Slows everyone, speeders included |
| Speed camera | $8,000 | Each half of Main St | Everyone keeps within 3 mph of the limit, speeders and aggressive drivers included |
| Curb extension | $10,000 | Any crosswalk | Shorter crossing, clear sightlines, slower turns |
| Flashing beacon | $10,000 | Painted crosswalks without a signal | Most drivers stop when it flashes |
| Traffic signal | $20,000 | Center St, East Ave | Cars stop on red; frogs get a walk signal |
| Road diet | $40,000 | Whole road | 2 lanes + center turn lane; ends multiple-threat crashes, gives left turners a lane |

Notes:
- Curb cuts and curb extensions are bought **per crosswalk (both ends)**, not per corner as the original plan said, to keep the map from filling with tiny buttons.
- Filling every slot costs about $290,000 (more if beacons and yield signs go in before signals replace them). A player who meets every goal has earned about $245,000 by Saturday morning.

### The week

| Day | Frogs | Max deaths | Traffic | Event |
|---|---|---|---|---|
| Sunday | 40 | 10 | 0.8× | Quiet Sunday |
| Monday | 60 | 10 | 1.1× | Rush hour and deliveries |
| Tuesday | 80 | 9 | 1.0× | Farmers market at the park (strollers, elders, wheelchairs); they cross at West Ave and East Ave |
| Wednesday | 100 | 8 | 1.1× | Field trip: a class of 24, school to grocery, 2 pm; they cross at Center St |
| Thursday | 120 | 5 | 1.2× | Convention arrivals by bus; they cross at Center St |
| Friday | 150 | 3 | 1.2× | Bar crawl, Bistro to Club Croak, after 8 pm; they cross at East Ave |
| Saturday | 200 | 0 | 1.2× | Gala at the Bistro and club night, after dark |

**Driver mix by day:**

| Day | Commuter | Speeder | Distracted | Aggressive | Truck | Frogmo |
|---|---|---|---|---|---|---|
| Sunday | 90% | 5% | 0% | 0% | 0% | 5% |
| Mon–Wed | 43% | 14% | 14% | 7% | 14% | 7% |
| Thursday | 40% | 13% | 20% | 7% | 13% | 7% |
| Friday | 33% | 20% | 20% | 13% | 7% | 7% |
| Saturday | 25% | 19% | 19% | 13% | 6% | 19% |

About 190–230 vehicles per day, of which 40–60 turn onto Main St from the side streets.

**Money:** start with $20,000. Payout when the goal is met: $10,000 + $2,000 × day number (Sunday = 0) + $250 per frog saved. The whole shop costs more than a week's earnings, so the player must choose.

### The morning paper (*The Lily Pad Ledger*)

- **Front page:** a headline about yesterday, a subhead, and three columns. *Traffic* gives the main cause of death, the worst spot, double parking, red-light runners and wheelchairs bumping off curbs. *City Hall* gives reactions to what was built (including speed-camera tickets), politics and the budget. *Today* gives the event, where its frogs will cross, the frog forecast and sunset. Today's goal sits at the bottom.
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
    geometry.ts           Street layout: lanes, crosswalks, corners, poles, humps, cameras, loading zones, places
    content.ts            Types and loaders for the JSON data
    rng.ts                Seeded random number generator (mulberry32)
  data/                   Tuning numbers (edit these first)
    days.json             Frog counts, goals, traffic level, driver mix, events (with crossing hints) per day
    frogTypes.json        Speed, patience, attention, visibility, ages, obituary details per frog type
    driverTypes.json      Speed over limit, reaction time, yielding, phone use per driver type
    improvements.json     Names, costs, help text for the shop
scripts/
  simulate.ts             Headless tuning: deaths, zero-death rate and cost for named street builds
  campaign.ts             Plays whole weeks with a buying plan, the real budget, goals and payouts
  deaths.ts               Lists every death in a build with its circumstances (signal phase, vehicle, wait)
  drivers.ts              Per-day report: driver mix, vehicle counts, deaths and causes
  traffic.ts              Traffic flow: car stop times and causes, frog curb waits and what blocked them
```

Commands:

```
npm install
npm run dev                                   # play locally at http://localhost:5173
npm run build                                 # static site in dist/
npm run sim                                   # e.g. RUNS=10 DAYS=0,3,6 ONLY=core npm run sim
RUNS=12 npx tsx scripts/campaign.ts           # whole weeks; PLAN=core or PLAN=cheapFirst
BUILD=core DAY=6 RUNS=3 npx tsx scripts/deaths.ts
npx tsx scripts/drivers.ts                    # driver mix and difficulty per day
BUILD=core DAYS=1,6 RUNS=3 npx tsx scripts/traffic.ts   # traffic flow and frog waits
```

The scripts need a recent Node (tested with Node 24).

`vite.config.ts` uses `base: './'`, so the built site works at any URL path. In the browser console, `window.nfdos` exposes the Phaser game for debugging.

---

## 6. Tuning findings

As of v0.5. Averages over 10 simulated days unless noted. "Core" is the road diet, curb extensions and curb cuts at all six crosswalks, a 25 mph limit and both speed cameras.

**Deaths per day by street:**

| Day (goal) | Untouched | Cheap fixes ($60K: 25 mph, daylighting, lights) | Road diet only ($40K) | Core ($140K) |
|---|---|---|---|---|
| Sunday (10) | 7.9 | 2.5 | 2.8 | 0.4 |
| Monday (10) | 7.3 | 2.7 | 1.8 | 0.4 |
| Tuesday (9) | 7.5 | 1.6 | 3.2 | 0.8 |
| Wednesday (8) | 5.9 | 2.5 | 2.4 | 0.6 |
| Thursday (5) | 4.7 | 2.5 | 3.1 | 0.7 |
| Friday (3) | 6.7 | 3.3 | 2.8 | 0.4 |
| Saturday (0) | 7.6 | 3.1 | 4.6 | 0.1 |

**Win conditions for Saturday** (30 simulated Saturdays each):

| Street by Saturday morning | Cost | Perfect Saturdays |
|---|---|---|
| Core | $140K | 25 of 30 (83%) |
| Core + signals at Center St and East Ave | $180K | 20 of 30 (67%) |
| Everything except beacons and yield signs | $290K | 19 of 30 (63%) |

**Whole weeks** (10 simulated weeks per buying plan, real budget and goals, current prices):

| Plan | Reached Saturday | Perfect Saturday |
|---|---|---|
| Core items first, prepared for each day's event | 10 of 10 | 5 of 10 |
| Cheap fixes first, then core | 10 of 10 | 7 of 10 |

Observations:
- **v0.5 made the untouched and cheap streets safer** (the untouched street went from about 9–10 deaths a day to 6–8). With smoother traffic, Monday to Wednesday is no longer tight: only 1 of 20 simulated weeks missed a goal before Saturday.
- **The campaign's perfect-Saturday rate fell** (8 of 12 → 5 of 10 with the core plan), even though a finished core build still scores 25 of 30. The campaign often arrives on Saturday with a different set of items than the plain core build.
- **Signals and "everything" now do worse on Saturday than core alone** (20 and 19 of 30, against 25). Their remaining deaths are turning drivers and red-light runners at the signals.
- **A perfect Saturday depends on the core build being finished.** Campaigns that missed it were still a few items short.
- **Curb extensions are the strongest single item.** The road diet plus curb extensions alone gets close to core.
- **Speed cameras add little once core is built:** removing them costs about one perfect Saturday in 30. Their value earlier in the week, before the road diet, has not been measured yet.
- **Remaining Saturday deaths** are mostly turning drivers and drivers on phones.
- The simulation costs about 0.2–0.3 ms per step (about 1–1.5 s to simulate a Saturday headless).

---

## 7. Deployment

- **Hosting:** GitHub Pages via GitHub Actions. The workflow at `.github/workflows/deploy.yml` checks out the code, installs with `npm ci`, runs `npm run build` and deploys `dist/`. It follows Vite's official static-deploy example. In the repository, go to Settings → Pages and set the source to **GitHub Actions**.
- **`.gitignore`** contains `node_modules/`, `dist/` and `.idea/`. Keep `package-lock.json` in the repository, because `npm ci` needs it.
- Other options considered: itch.io for a public game page (upload a zip of `dist/` with `index.html` at the top level, set to 16:9 such as 960×540, with fullscreen and mobile-friendly on), Netlify, Cloudflare Pages, Vercel.
- A private copy is also published as a Claude artifact for quick sharing with testers.

---

## 8. Open questions and next steps

**Open design questions**
- **Crosswalk paint has nothing left to paint**, because all six crosswalks start painted. Options: start them faded so fresh high-visibility paint is an upgrade, or remove the item.
- Should there be more mechanics for turning drivers and drivers on phones? They cause most of the deaths that remain on a well-built street. Speed cameras were the first such mechanic.
- Weekdays got easier in v0.5 (see section 6). Should the weekday goals be tightened again?
- Why do signals now score worse than core alone on Saturday? Worth a look before tuning goals.

**Known gaps**
- v0.4 and v0.5 have been balanced headless only; they have not yet been played in a browser. Check the left turns, the center turn lane, the speed-camera drawings and the curb-less crossings visually.
- No real art or music yet: gray-box shapes, a pixel font and placeholder sound effects.
- No mid-week saving: closing the tab loses the run.
- Not yet tested on a real phone.
- The original plan doc is out of date (see the note under Version history).

**Roadmap from the plan (remaining phases)**
- **Phase 4 — Look and sound:** pixel art and a fixed palette, chiptune tracks (BeepBox or Furnace) and sound effects (jsfxr), phone layout polish, mid-week saving.
- **Phase 5 — Launch:** a balance pass with automated runs, accessibility (text size, colorblind-safe colors), an itch.io page and trailer, simple analytics.
- **After launch:** leaderboard (verified by replaying the seed and purchases), emergency fund for live fixes, council approval meter, weather, new streets.
