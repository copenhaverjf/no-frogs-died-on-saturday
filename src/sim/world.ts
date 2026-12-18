// The simulation: one 10 am to 10 pm day on the street. Pure TypeScript, no drawing,
// so it can run headless for tuning and replays.
//
// Every crossing reduces to three questions:
//   1. Where and when does the frog cross?  (route choice, signals, gap acceptance)
//   2. Does the driver see the frog?         (range, darkness, lights, blocked sightlines, phone, turning)
//   3. Can the driver stop in time?          (reaction time + braking distance, grows with speed squared)

import {
  BLOCK_SIDES,
  BULB_WAIT_Y,
  CAMERAS,
  CROSSINGS,
  CURB_WAIT_Y,
  DOOR_Y,
  HUMPS,
  LANES,
  LIGHT_RADIUS,
  OFF_CURB_Y,
  PLACES,
  POLES,
  SIDEWALK_WALK_Y,
  SIDE_STREETS,
  W,
  Y,
  mphToPx,
  sideStreet,
  streetCenter,
  type Lane,
  type Place
} from './geometry';
import { DAYS, DRIVER_TYPES, FIRST_NAMES, FROG_TYPES, LAST_NAMES, type DayDef, type DriverType, type FrogType } from './content';
import { Rng } from './rng';
import { allowedSpots, controlOf, paintLevel, signalFor, type StreetState } from './street';

export const DAY_SECONDS = 180; // simulated street seconds in one 12-hour day
export const START_MIN = 10 * 60;
export const END_MIN = 22 * 60;
export const MIN_PER_SEC = (END_MIN - START_MIN) / DAY_SECONDS; // 4 game minutes per second
export const TICK = 1 / 30;

const BRAKE = 25; // px/s^2, hard braking (~20 ft/s^2)
const COMFORT_BRAKE = 12; // px/s^2
const ACCEL = 22;
const FROG_ASSUMED_SPEED = mphToPx(28); // frogs judge gaps as if every car goes ~28 mph
const DAY_SIGHT = 360;
const NIGHT_LIT_SIGHT = 300;
const HEADLIGHT_SIGHT = 85;
const MAX_WAIT = 20;
const COURTESY_WAIT = 3; // after a car has waited this long for frogs, frogs not yet in its way let it go
const FROG_PRIORITY_WAIT = 25; // ...unless the frog has itself waited this long
/** Why a stopped car is stopped, when a frog can trust it to stay put. */
const STAYS_STOPPED = new Set(['yielding to a waiting frog', 'frog in the road ahead', 'red light', 'keeping the crosswalk clear', 'delivering', 'stopped after a crash']);
const LONG_CAR_WAIT = 8; // a car that has waited this long for frogs goes next, however long the frogs have waited
const MAX_GREEN = 26; // Main St green when nobody is waiting to cross
const MIN_GREEN = 12; // Main St green once a frog pushes the walk button
const OFFSCREEN = 160; // cars exist this far past the screen edge so frogs can see them coming
/**
 * Main St is split into blocks at the side streets. Each lane of a block holds at most one car per CAR_SPACING px,
 * enough room for every car to keep moving at a sensible speed. Cars are only let onto a block (from the ends of
 * Main St or out of a side street) while it has room, so traffic is metered at the edges instead of jamming inside.
 */
const BLOCK_EDGES = [-Infinity, 60, 240, 420, Infinity]; // side-street centers
const CAR_SPACING = 40; // px per car (~32 ft: a car length plus about a second of headway at 15–20 mph)
const MAX_SIDE_QUEUE = 3; // cars waiting on one side-street approach before more stop arriving
const SIDE_SPEED = mphToPx(20);
const TURN_SPEED = mphToPx(12);
const HUMP_SPEED = mphToPx(15);
const NO_RAMP_SPEED = 0.55; // bumping a wheelchair or stroller off a curb and back up again is slow
const LEFT_TURN_SHARE = 0.1; // share of Main St cars that turn left at a side street
const RIGHT_TURN_SHARE = 0.14;
const CAMERA_OVER = 3; // mph over the limit that drivers allow themselves near a speed camera
/** Where a left-turning car moves to in the center turn lane after a road diet. */
const TURN_LANE_Y = { E: 127, W: 117 };

export type DeathCause =
  | 'speed' | 'dark' | 'parked' | 'hidden' | 'phone' | 'unseen' | 'turn' | 'red' | 'noramp';

export const CAUSE_TEXT: Record<DeathCause, { short: string; fix: string; item: string }> = {
  speed: { short: 'Car too fast to stop', fix: 'Lower limits, humps and speed cameras shorten stopping distance.', item: 'hump' },
  dark: { short: 'Not seen in the dark', fix: 'Street lights let drivers see frogs at night.', item: 'light' },
  parked: { short: 'Stepped out from behind parked cars', fix: 'Daylighting and curb extensions clear sightlines.', item: 'daylight' },
  hidden: { short: 'Hidden behind another vehicle', fix: 'A road diet ends the second-lane danger.', item: 'diet' },
  phone: { short: 'Driver looking at a phone', fix: 'Slower speeds give distracted drivers more time.', item: 'speed' },
  unseen: { short: 'Driver did not expect a frog', fix: 'Marked crossings, signs and beacons tell drivers to look.', item: 'paint' },
  turn: { short: 'Turning driver looked the other way', fix: 'Lead intervals, no turn on red and curb extensions help.', item: 'lpi' },
  red: { short: 'Driver ran a red light', fix: 'Lower speeds make red-light running less deadly.', item: 'speed' },
  noramp: { short: 'Stuck in traffic: no curb cuts', fix: 'Curb cuts let wheelchairs and strollers cross at full speed.', item: 'curbcut' }
};

export const CAUSES = Object.keys(CAUSE_TEXT) as DeathCause[];

export interface Crossing {
  id: string;
  x: number;
  paint: number;
  street: string;
  ramps: boolean;
  bulb: boolean;
  yieldSign: boolean;
  beacon: boolean;
  signal: string | null;
  label: string;
}

export interface Pt {
  x: number;
  y: number;
}

export interface Frog {
  id: number;
  name: string;
  age: number;
  detail: string;
  type: FrogType;
  origin: Place;
  dest: Place;
  errand: string;
  event?: string;
  state: 'pending' | 'walk' | 'wait' | 'cross' | 'inside' | 'home' | 'dead';
  leg: 'out' | 'back';
  x: number;
  y: number;
  path: Pt[];
  afterPath: 'wait' | 'inside' | 'home';
  crossing: Crossing | null;
  crossFromSide: 'N' | 'S';
  crossStartY: number;
  crossEndY: number;
  farPath: Pt[]; // what to walk after reaching the far side
  noRamp: boolean; // this trip has no usable curb cuts
  crossSpeed: number; // px/s while in the street
  departAt: number;
  dwell: number;
  dwellUntil: number;
  waitTime: number;
  mouthWait: number;
  held: boolean; // standing at a side-street mouth, letting a car go
  nextCheck: number;
  startedOnWalk: boolean;
  startedInLead: boolean;
  cause?: DeathCause;
  diedAt?: number;
  crossings: number;
  lit: boolean;
  missReason: Map<number, DeathCause>;
}

export interface Car {
  id: number;
  type: DriverType;
  lane: Lane;
  x: number; // front bumper
  displayY: number;
  speed: number;
  len: number;
  eyesDown: boolean;
  eyesTimer: number;
  seenAt: Map<number, number>;
  yieldDecided: Map<number, boolean>;
  yieldTo: number | null;
  yieldWait: number;
  closeCalls: Set<number>;
  parkX: number | null; // delivery truck stop
  parkedUntil: number;
  parked: boolean;
  offLane: boolean; // pulled into a loading zone
  stoppedFor: number;
  blockedByFrog: number;
  atRed: boolean;
  ranRedUntil: number;
  crashUntil: number; // stopped after hitting a frog
  holdReason: string; // which rule set this car's speed last step (for diagnostics and the follow card)
  frogWait: number; // seconds stopped because of frogs
  turnStreet: string | null; // will turn into this side street
  turnDir: 'L' | 'R';
  inTurnLane: boolean; // waiting in the center turn lane (road diet only)
  redDecided: Map<string, boolean>; // signal id -> will run this red
  gone: boolean;
}

export interface Turner {
  id: number;
  type: DriverType;
  street: string;
  from: 'N' | 'S' | 'main';
  turn: 'L' | 'R';
  key: string; // turners with the same key share a path and queue behind each other
  pts: Pt[];
  cum: number[];
  samples: Pt[]; // the path every 2 px, for quick look-ahead
  len: number;
  s: number;
  x: number;
  y: number;
  speed: number;
  stopS: number | null;
  turnS: number; // distance along the path where the turn begins
  stopped: number;
  go: boolean;
  targetLane: Lane | null;
  exit: boolean;
  seenAt: Map<number, number>;
  scanT: number;
  eyesDown: boolean;
  eyesTimer: number;
  notice: number;
  closeCalls: Set<number>;
  crashUntil: number;
  frogWait: number; // seconds stopped because of frogs in the way
  gone: boolean;
}

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  kind: 'parked' | 'car';
  carId?: number;
}

export type SignalPhase = 'MG' | 'MY' | 'AR1' | 'LEAD' | 'SG' | 'SY' | 'AR2';

export interface Signal {
  id: string;
  x: number;
  stopE: number; // stop line for eastbound cars
  stopW: number; // stop line for westbound cars
  phase: SignalPhase;
  t: number;
  called: boolean; // a frog pushed the walk button: Main St green ends early
  lpi: boolean;
}

export interface DeathRecord {
  x: number;
  y: number;
  cause: DeathCause;
  name: string;
  age: number;
  type: string;
  typeId: string;
  errand: string;
  detail: string;
  hour: number;
  where: string;
}

export interface DayStats {
  frogs: number;
  saved: number;
  deaths: number;
  closeCalls: number;
  crossings: number;
  redRunners: number;
  doubleParked: number;
  turns: number;
  rolledInRoad: number;
  causes: Record<DeathCause, number>;
  deathSpots: DeathRecord[];
}

export interface WorldEvent {
  t: number;
  kind: 'death' | 'home' | 'close' | 'arrive';
  text: string;
  frogId?: number;
}

const parseHM = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

export class World {
  readonly day: DayDef;
  readonly dayIndex: number;
  readonly street: StreetState;
  readonly rng: Rng;
  readonly lanes: Lane[];
  t = 0;
  frogs: Frog[] = [];
  cars: Car[] = [];
  turners: Turner[] = [];
  parked: Rect[] = [];
  crossings: Crossing[];
  signals: Signal[] = [];
  events: WorldEvent[] = [];
  stats: DayStats;
  private nextCarId = 1;
  private litPoles: Pt[];
  private humps: number[];
  private cameras: { x0: number; x1: number }[];
  private speedOffset: number;

  constructor(dayIndex: number, street: StreetState, seed: number) {
    this.dayIndex = dayIndex;
    this.day = DAYS[dayIndex];
    this.street = street;
    this.rng = new Rng(seed * 7919 + dayIndex * 104729 + 17);
    this.lanes = street.roadDiet ? [LANES[0], LANES[3]] : LANES;
    this.speedOffset = street.roadDiet ? -3 : 0;
    this.crossings = CROSSINGS.map((c) => ({
      id: c.id,
      x: c.x,
      street: c.street,
      label: c.label,
      paint: paintLevel(street, c.id),
      ramps: street.curbCuts.includes(c.id),
      bulb: street.bulbs.includes(c.id),
      yieldSign: street.yieldSigns.includes(c.id),
      beacon: street.beacons.includes(c.id),
      signal: signalFor(street, c.id)
    }));
    this.litPoles = POLES.filter((p) => street.lights.includes(p.id)).map((p) => ({ x: p.x, y: p.y }));
    this.humps = HUMPS.filter((h) => street.humps.includes(h.id)).map((h) => h.x);
    this.cameras = CAMERAS.filter((k) => street.cameras.includes(k.id));
    for (const id of street.signals) {
      const s = sideStreet(id);
      this.signals.push({ id, x: (s.x0 + s.x1) / 2, stopE: s.x0 - 12, stopW: s.x1 + 12, phase: 'MG', t: this.rngInit(20), called: false, lpi: street.lpi.includes(id) });
    }
    this.stats = {
      frogs: this.day.frogs,
      saved: 0,
      deaths: 0,
      closeCalls: 0,
      crossings: 0,
      redRunners: 0,
      doubleParked: 0,
      turns: 0,
      rolledInRoad: 0,
      causes: Object.fromEntries(CAUSES.map((c) => [c, 0])) as Record<DeathCause, number>,
      deathSpots: []
    };
    const spotRng = new Rng(seed * 31 + dayIndex);
    for (const s of allowedSpots(street)) {
      if (spotRng.chance(0.8)) this.parked.push({ x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, kind: 'parked' });
    }
    this.spawnFrogs();
  }

  private rngInit(max: number) {
    return this.rng.range(0, max);
  }

  // ---------- clock ----------
  get clockMin() {
    return START_MIN + this.t * MIN_PER_SEC;
  }
  get done() {
    return this.t >= DAY_SECONDS;
  }
  /** 0 = full daylight, 1 = full night. Sunset around 7:30 pm. */
  get darkness() {
    const a = 18 * 60 + 45;
    const b = 20 * 60;
    return Math.min(1, Math.max(0, (this.clockMin - a) / (b - a)));
  }

  // ---------- frogs ----------
  private makeFrog(type: FrogType, origin: Place, dest: Place, depMin: number, dwellMin: number, event?: string) {
    const r = this.rng;
    const departAt = (depMin - START_MIN) / MIN_PER_SEC;
    this.frogs.push({
      id: this.frogs.length + 1,
      name: `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)}`,
      age: r.int(type.age[0], type.age[1]),
      detail: r.pick(type.details),
      type,
      origin,
      dest,
      errand: dest.errand,
      event,
      state: 'pending',
      leg: 'out',
      x: origin.x,
      y: DOOR_Y[origin.side],
      path: [],
      afterPath: 'wait',
      crossing: null,
      crossFromSide: origin.side,
      crossStartY: 0,
      crossEndY: 0,
      farPath: [],
      noRamp: false,
      crossSpeed: type.speed,
      departAt,
      dwell: dwellMin / MIN_PER_SEC,
      dwellUntil: Infinity,
      waitTime: 0,
      mouthWait: 0,
      held: false,
      nextCheck: 0,
      startedOnWalk: false,
      startedInLead: false,
      crossings: 0,
      lit: false,
      missReason: new Map()
    });
  }

  private spawnFrogs() {
    const r = this.rng;
    let remaining = this.day.frogs;
    for (const ev of this.day.events) {
      const a = parseHM(ev.start);
      const b = parseHM(ev.end);
      for (let i = 0; i < ev.count && remaining > 0; i++, remaining--) {
        const typeId = r.pick(ev.types);
        const fromId = r.pick(ev.from);
        const toId = r.pick(ev.to);
        const type = FROG_TYPES.find((t) => t.id === typeId)!;
        const origin = PLACES.find((p) => p.id === fromId)!;
        const dest = PLACES.find((p) => p.id === toId)!;
        this.makeFrog(type, origin, dest, r.range(a, b), ev.dwell ?? r.range(30, 90), ev.name);
      }
    }
    for (let i = 0; i < remaining; i++) {
      const depMin = this.sampleDeparture();
      const night = depMin >= 18 * 60 + 30;
      let type = r.weighted(FROG_TYPES, (f) => (f.night ? (night ? f.weight * 2 : 0) : f.weight));
      if (type.night && !night) type = FROG_TYPES[0];
      const origin = r.weighted(PLACES, (p) => (p.home ? 3 : 0.6) * (night ? p.nightWeight : p.dayWeight));
      const dest = r.weighted(
        PLACES.filter((p) => p.side !== origin.side && !(type.id === 'kid' && p.id === 'club')),
        (p) => (p.home ? 0.4 : 1) * (night ? p.nightWeight : p.dayWeight)
      );
      this.makeFrog(type, origin, dest, depMin, r.range(30, 120));
    }
    this.frogs.sort((a, b) => a.departAt - b.departAt);
    this.frogs.forEach((f, i) => (f.id = i + 1));
  }

  private sampleDeparture(): number {
    const slots: [number, number, number][] = [
      [10 * 60, 12 * 60, 1.0],
      [12 * 60, 14 * 60, 1.4],
      [14 * 60, 17 * 60, 0.9],
      [17 * 60, 19 * 60, 1.5],
      [19 * 60, 21 * 60, 1.4],
      [21 * 60, 21 * 60 + 30, 0.6]
    ];
    const s = this.rng.weighted(slots, (x) => x[2] * (x[1] - x[0]));
    return this.rng.range(s[0], s[1]);
  }

  /** Waypoints for walking along one side of the street. */
  private sidewalkRoute(side: 'N' | 'S', x1: number): Pt[] {
    return [{ x: x1, y: SIDEWALK_WALK_Y[side] }];
  }

  /** Choose which intersection crosswalk to use. Frogs only cross Main St at intersections. */
  private chooseCrossing(f: Frog, fromX: number, toX: number): Crossing {
    let best = this.crossings[0];
    let bestCost = Infinity;
    for (const c of this.crossings) {
      const walk = Math.abs(fromX - c.x) + Math.abs(c.x - toX);
      let bonus = c.signal ? 50 : c.paint >= 1 ? 45 + (c.beacon ? 10 : 0) : c.paint > 0 ? 15 : 6;
      if (f.type.needsRamp && c.ramps) bonus += 60;
      const cost = walk - bonus + this.rng.range(-8, 8);
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
    }
    return best;
  }

  private startTrip(f: Frog, from: Place, to: Place) {
    const c = this.chooseCrossing(f, from.x, to.x);
    f.crossing = c;
    f.crossFromSide = from.side;
    const toSide = to.side;
    f.noRamp = f.type.needsRamp && !c.ramps;
    f.crossSpeed = f.type.speed * (f.noRamp ? NO_RAMP_SPEED : 1);
    f.x = from.x;
    f.y = DOOR_Y[from.side];
    const path: Pt[] = [{ x: from.x, y: SIDEWALK_WALK_Y[from.side] }, ...this.sidewalkRoute(from.side, c.x)];
    const wy = c.bulb ? BULB_WAIT_Y : CURB_WAIT_Y;
    path.push({ x: c.x, y: wy[from.side] });
    f.crossStartY = wy[from.side];
    f.crossEndY = wy[toSide];
    f.farPath = [];
    if (f.noRamp) {
      // No curb cut: bump down into the street, cross slowly, and struggle back up the far curb.
      this.stats.rolledInRoad++;
      f.crossEndY = OFF_CURB_Y[toSide];
      f.farPath.push({ x: c.x, y: wy[toSide] });
    }
    f.farPath.push({ x: c.x, y: SIDEWALK_WALK_Y[toSide] }, ...this.sidewalkRoute(toSide, to.x));
    f.farPath.push({ x: to.x, y: DOOR_Y[toSide] });
    f.path = path;
    f.afterPath = 'wait';
    f.state = 'walk';
    f.waitTime = 0;
  }

  /** A walking frog about to step across a side-street mouth checks for turning cars. */
  private mouthBlocked(f: Frog, nx: number): boolean {
    for (const s of SIDE_STREETS) {
      const entering = nx > s.x0 - 1 && nx < s.x1 + 1 && !(f.x > s.x0 && f.x < s.x1);
      if (!entering) continue;
      const side = f.y < Y.center ? 'N' : 'S';
      const patient = f.mouthWait < f.type.signalPatience;
      const hold = () => {
        f.mouthWait += TICK;
        f.held = true;
        return true;
      };
      const sig = this.signals.find((q) => q.id === s.id);
      if (sig && patient && ['AR1', 'LEAD', 'SG', 'SY'].includes(sig.phase)) return hold(); // side street has green
      if (patient) {
        for (const c of this.cars) {
          if (c.gone || c.turnStreet !== s.id || exitSide(c) !== side) continue;
          const d = (streetCenter(s.id) - c.x) * c.lane.dir;
          if (d > -20 && d < 70) return hold(); // a car signaling to turn in here
        }
      }
      for (const t of this.turners) {
        if (t.gone || t.street !== s.id) continue;
        if ((t.y < Y.center) !== (side === 'N')) continue;
        // A stopped car is waiting for frogs (or for traffic): walk on, unless it is sitting right in the way,
        // or it has waited a while for frogs, in which case let it go first.
        if (t.speed < 2 && !t.go) {
          if (Math.abs(t.x - nx) < 8 && Math.abs(t.y - f.y) < 8) return hold();
          if (t.frogWait > COURTESY_WAIT && f.mouthWait < FROG_PRIORITY_WAIT / 2 && Math.hypot(t.x - f.x, t.y - f.y) < 40) return hold();
          continue;
        }
        if (Math.hypot(t.x - f.x, t.y - f.y) < (patient ? 40 : 18)) return hold();
      }
    }
    return false;
  }

  private updateFrog(f: Frog, dt: number) {
    if (f.state === 'pending') {
      if (this.t >= f.departAt) this.startTrip(f, f.origin, f.dest);
      return;
    }
    if (f.state === 'inside') {
      if (this.t >= f.dwellUntil) {
        f.leg = 'back';
        this.startTrip(f, f.dest, f.origin);
      }
      return;
    }
    if (f.state === 'home' || f.state === 'dead') return;

    f.lit = this.isLit(f.x, f.y);

    if (f.state === 'walk') {
      f.held = false;
      const offCurb = f.y > Y.nCurb && f.y < Y.sCurb;
      let move = f.type.speed * (f.noRamp && offCurb ? 0.25 : 1) * dt; // hauling back up a curb with no ramp
      while (move > 0 && f.path.length) {
        const p = f.path[0];
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const d = Math.hypot(dx, dy);
        const step = Math.min(d, move);
        const nx = d > 0 ? f.x + (dx / d) * step : f.x;
        if (Math.abs(dy) < 0.01 && this.mouthBlocked(f, nx)) break;
        if (f.mouthWait > 0 && !SIDE_STREETS.some((q) => nx > q.x0 - 1 && nx < q.x1 + 1)) f.mouthWait = 0;
        if (d <= move) {
          f.x = p.x;
          f.y = p.y;
          f.path.shift();
          move -= d;
        } else {
          f.x += (dx / d) * move;
          f.y += (dy / d) * move;
          move = 0;
        }
      }
      if (!f.path.length) {
        if (f.afterPath === 'wait') {
          f.state = 'wait';
          f.waitTime = 0;
          f.nextCheck = this.t;
        } else if (f.afterPath === 'inside') {
          f.state = 'inside';
          f.dwellUntil = this.t + f.dwell;
          this.events.push({ t: this.t, kind: 'arrive', text: `${f.name} made it: ${f.errand}`, frogId: f.id });
        } else {
          f.state = 'home';
          this.events.push({ t: this.t, kind: 'home', text: `${f.name} got home safe`, frogId: f.id });
        }
      }
      return;
    }

    if (f.state === 'wait') {
      f.waitTime += dt;
      if (this.t >= f.nextCheck) {
        f.nextCheck = this.t + 0.25;
        if (this.decideToCross(f)) {
          f.state = 'cross';
          this.stats.crossings++;
          f.crossings++;
        }
      }
      return;
    }

    if (f.state === 'cross') {
      const targetY = f.crossEndY;
      const dir = Math.sign(targetY - f.y);
      f.y += dir * f.crossSpeed * dt;
      if ((dir > 0 && f.y >= targetY) || (dir < 0 && f.y <= targetY) || dir === 0) {
        f.y = targetY;
        f.path = f.farPath;
        f.afterPath = f.leg === 'out' ? 'inside' : 'home';
        f.state = 'walk';
      }
    }
  }

  /** Signals first; otherwise the frog looks both ways and judges the gap. */
  private decideToCross(f: Frog): boolean {
    const c = f.crossing!;
    const sig = c.signal ? this.signals.find((s) => s.id === c.signal) : null;
    if (sig) {
      const walk = this.pedWalk(sig);
      if (walk === 'walk') {
        f.startedOnWalk = true;
        f.startedInLead = sig.phase === 'LEAD';
        return this.gapAccepted(f, true);
      }
      sig.called = true;
      if (f.waitTime < f.type.signalPatience) return false;
      f.startedOnWalk = false;
      return this.gapAccepted(f, false);
    }
    f.startedOnWalk = false;
    return this.gapAccepted(f, false);
  }

  private lanesBetween(y0: number, y1: number): Lane[] {
    const lo = Math.min(y0, y1);
    const hi = Math.max(y0, y1);
    const ls = this.lanes.filter((l) => l.y1 > lo && l.y0 < hi);
    return y1 > y0 ? ls : ls.reverse();
  }

  private gapAccepted(f: Frog, onWalk: boolean): boolean {
    const desperate = !onWalk && !f.crossing!.signal && f.waitTime > MAX_WAIT;
    // Against a green light a frog wants a clearly safe gap; elsewhere impatience shrinks the margin.
    const margin = onWalk ? -0.5 : f.crossing!.signal ? f.type.margin + 0.5 : desperate ? -99 : Math.max(-1.2, f.type.margin - f.type.impatience * f.waitTime);
    const x = f.crossing!.x;
    const careful = this.rng.chance(f.type.attention);
    const night = this.darkness;
    const down = f.crossEndY > f.y;
    const lanes = this.lanesBetween(f.y, f.crossEndY);
    // Turning cars at the corner. At an unsignaled crossing a frog that has waited too long just goes.
    if (!desperate && this.rng.chance(f.type.attention)) {
      for (const t of this.turners) {
        if (!t.gone && t.street === f.crossing!.street && (t.go || t.exit) && t.speed > 2 && Math.hypot(t.x - f.x, t.y - f.y) < 40) return false;
      }
    }
    // Take turns: a car that has already waited for frogs gets to go before a new frog steps out.
    if (!onWalk && !f.crossing!.signal) {
      for (const c of this.cars) {
        if (c.gone || c.offLane || !lanes.includes(c.lane) || !this.takingTurn(c, f)) continue;
        const along = (x - c.x) * c.lane.dir;
        if (along > -c.len && along < 40) return false;
      }
      for (const t of this.turners) {
        if (t.gone || t.street !== f.crossing!.street || !this.takingTurn(t, f)) continue;
        if (Math.abs(t.x - x) < 40) return false;
      }
    }
    for (let i = 0; i < lanes.length; i++) {
      const lane = lanes[i];
      if (!careful && i >= 2) break; // a distracted frog only checks the near side
      const far = down ? lane.y1 : lane.y0;
      const tClear = Math.abs(far - f.y) / f.type.speed;
      for (const c of this.cars) {
        if (c.lane !== lane || c.gone || c.offLane) continue;
        const along = (x - c.x) * lane.dir;
        const rearAlong = (x - (c.x - lane.dir * c.len)) * lane.dir;
        if (rearAlong < -4) continue;
        if (along < 4 && rearAlong > -4) {
          // A car stopped just short of the frog's line, waiting for frogs, is waving it across.
          if (along > 0 && c.speed < 0.5 && c.frogWait > 0.5) continue;
          return false; // a car is in the crosswalk: wait for it to clear
        }
        if (along > 340) continue;
        if (onWalk) {
          if (c.speed > 8 && along / c.speed < tClear * 0.5) return false; // obvious red-light runner
          if (along < 30 && c.speed < 3 && this.queueMoving(c)) return false; // caught past the stop line, about to pull away
          continue;
        }
        if (this.blocked(f.x, f.y, c.x, lane.cy, c.id, true)) continue; // can't see past a nearer car
        if (c.speed < 3) {
          // Stopped for me (or held by a red light or a full crosswalk) — but a car creeping along in a queue is about to go.
          if (c.yieldTo === f.id) continue;
          if (along > 10 && (STAYS_STOPPED.has(c.holdReason) || !this.queueMoving(c))) continue;
          if (along < 40) return false;
          continue;
        }
        if (along < c.speed * 1.2 + 12) return false; // right on top of me: even a frog in a hurry waits for this one
        const perceived = FROG_ASSUMED_SPEED * (1 + night * 0.25) * this.rng.range(0.85, 1.15);
        if (along / perceived < tClear + margin) return false;
      }
    }
    return true;
  }

  /** Can one more car fit in this lane on the block containing x? */
  private blockHasRoom(lane: Lane, x: number): boolean {
    const i = BLOCK_EDGES.findIndex((e, k) => x >= e && x < BLOCK_EDGES[k + 1]);
    const lo = Math.max(BLOCK_EDGES[i], -OFFSCREEN);
    const hi = Math.min(BLOCK_EDGES[i + 1], W + OFFSCREEN);
    const cap = Math.max(2, Math.floor((hi - lo) / CAR_SPACING));
    let n = 0;
    for (const c of this.cars) if (!c.gone && !c.offLane && c.lane === lane && c.x >= lo && c.x < hi) n++;
    for (const t of this.turners) if (!t.gone && !t.exit && t.go && t.targetLane === lane && t.x >= lo && t.x < hi) n++; // pulling onto Main
    return n < cap;
  }

  /** Is the car just ahead of this (stopped) car pulling away? */
  private queueMoving(c: Car): boolean {
    for (const o of this.cars) {
      if (o === c || o.gone || o.lane !== c.lane || o.inTurnLane !== c.inTurnLane) continue;
      const ahead = (o.x - c.x) * c.lane.dir;
      if (ahead > 0 && ahead < o.len + 30 && o.speed > 2) return true;
    }
    return false;
  }

  isLit(x: number, y: number): boolean {
    for (const p of this.litPoles) if (Math.hypot(p.x - x, p.y - y) <= LIGHT_RADIUS) return true;
    return false;
  }

  get litPolePositions() {
    return this.litPoles;
  }

  // ---------- signals ----------
  private updateSignals(dt: number) {
    for (const s of this.signals) {
      s.t += dt;
      const seq: [SignalPhase, number][] = [
        ['MG', s.called ? MIN_GREEN : MAX_GREEN], ['MY', 3], ['AR1', 1.5], ['LEAD', s.lpi ? 3 : 0], ['SG', 10], ['SY', 3], ['AR2', 2.5]
      ];
      let i = seq.findIndex((p) => p[0] === s.phase);
      while (s.t >= seq[i][1]) {
        s.t -= seq[i][1];
        i = (i + 1) % seq.length;
        s.phase = seq[i][0];
        if (s.phase === 'LEAD') s.called = false; // the walk is being served
      }
    }
  }

  mainLight(s: Signal): 'G' | 'Y' | 'R' {
    return s.phase === 'MG' ? 'G' : s.phase === 'MY' ? 'Y' : 'R';
  }

  sideLight(s: Signal): 'G' | 'Y' | 'R' {
    return s.phase === 'SG' ? 'G' : s.phase === 'SY' ? 'Y' : 'R';
  }

  pedWalk(s: Signal): 'walk' | 'flash' | 'dont' {
    if (s.phase === 'LEAD' || (s.phase === 'SG' && s.t < 5)) return 'walk';
    if (s.phase === 'SG' || s.phase === 'SY') return 'flash';
    return 'dont';
  }

  // ---------- cars ----------
  private laneRate(): number {
    const h = this.clockMin / 60;
    let base = 0.22;
    if (h < 12) base = 0.2;
    else if (h < 14) base = 0.26;
    else if (h < 16) base = 0.22;
    else if (h < 19) base = 0.32;
    else if (h < 21) base = 0.2;
    else base = 0.14;
    return base * this.day.traffic * (this.street.roadDiet ? 1.3 : 1);
  }

  private newCar(type: DriverType, lane: Lane, x: number, speed: number): Car {
    return {
      id: this.nextCarId++,
      type,
      lane,
      x,
      displayY: lane.cy,
      speed,
      len: type.length,
      eyesDown: false,
      eyesTimer: this.rng.range(0, 3),
      seenAt: new Map(),
      yieldDecided: new Map(),
      yieldTo: null,
      yieldWait: 0,
      closeCalls: new Set(),
      parkX: null,
      parkedUntil: 0,
      parked: false,
      offLane: false,
      stoppedFor: 0,
      blockedByFrog: 0,
      atRed: false,
      ranRedUntil: 0,
      crashUntil: 0,
      holdReason: '',
      frogWait: 0,
      turnStreet: null,
      turnDir: 'R',
      inTurnLane: false,
      redDecided: new Map(),
      gone: false
    };
  }

  private spawnCars(dt: number) {
    const rate = this.laneRate();
    for (const lane of this.lanes) {
      if (!this.rng.chance(rate * dt)) continue;
      const entryX = lane.dir > 0 ? -OFFSCREEN : W + OFFSCREEN;
      // Find the last car near the entry; don't spawn on top of a queue.
      let tail: Car | null = null;
      let tailGap = Infinity;
      for (const c of this.cars) {
        if (c.lane !== lane || c.gone || c.offLane) continue;
        const g = (c.x - lane.dir * c.len - entryX) * lane.dir;
        if (g > -40 && g < tailGap) {
          tailGap = g;
          tail = c;
        }
      }
      if (tail && tailGap < 30) continue;
      if (!this.blockHasRoom(lane, entryX)) continue;
      let type = this.rng.weighted(DRIVER_TYPES, (d) => this.day.mix[d.id] ?? 0);
      if (type.id === 'truck' && !lane.curb) type = DRIVER_TYPES[0];
      const car = this.newCar(type, lane, entryX, 0);
      car.speed = this.desiredSpeed(car, entryX);
      if (tail) car.speed = Math.min(car.speed, Math.sqrt(2 * BRAKE * Math.max(0, tailGap - 8)) * 0.7 + tail.speed);
      if (type.id === 'truck') {
        const side = lane.dir < 0 ? 'N' : 'S';
        const spots = BLOCK_SIDES.filter((b) => b.side === side);
        const b = this.rng.pick(spots);
        car.parkX = (b.x0 + b.x1) / 2 + lane.dir * 8;
      } else {
        // Curb lanes turn right; the inner lane (or the only lane, after a road diet) turns left.
        const r = this.rng.next();
        if (lane.curb && r < RIGHT_TURN_SHARE) car.turnStreet = this.rng.pick(SIDE_STREETS).id;
        else if ((!lane.curb || this.street.roadDiet) && r >= 1 - LEFT_TURN_SHARE) {
          car.turnStreet = this.rng.pick(SIDE_STREETS).id;
          car.turnDir = 'L';
        }
      }
      this.cars.push(car);
    }
    // Side-street traffic heading for Main St
    for (const s of SIDE_STREETS) {
      for (const from of ['N', 'S'] as const) {
        if (!this.rng.chance(0.045 * this.day.traffic * dt)) continue;
        const approach = this.turners.filter((t) => !t.gone && t.street === s.id && t.from === from && !t.go);
        const queued = approach.length >= MAX_SIDE_QUEUE || approach.some((t) => t.s < 20);
        if (!queued) this.spawnTurner(s.id, from, this.rng.chance(0.5) ? 'L' : 'R');
      }
    }
  }

  /** Speed a driver wants at this spot. Speed cameras make everyone keep close to the limit. */
  desiredSpeed(c: { type: DriverType }, x?: number): number {
    const limit = this.street.speedLimit;
    if (c.type.id === 'frogmo') return mphToPx(limit);
    if (x !== undefined && this.cameraAt(x)) return mphToPx(Math.max(10, limit + Math.min(CAMERA_OVER, c.type.speedOffset) + this.speedOffset));
    const base = c.type.ignoresSigns ? Math.max(limit, 40) : limit;
    return mphToPx(Math.max(10, base + c.type.speedOffset + this.speedOffset));
  }

  private cameraAt(x: number) {
    const cx = Math.max(0, Math.min(W - 0.01, x));
    return this.cameras.some((k) => cx >= k.x0 && cx < k.x1);
  }

  private vrects: Rect[] = [];
  private cacheRects() {
    const out: Rect[] = [];
    for (const c of this.cars) if (!c.gone) out.push(carRect(c));
    for (const t of this.turners) if (!t.gone) out.push(turnerRect(t));
    this.vrects = out;
  }

  /** Is the straight line between two points blocked by a parked car or another vehicle? */
  blocked(ax: number, ay: number, bx: number, by: number, ignoreId: number, movingOnly = false): Rect | null {
    const minX = Math.min(ax, bx);
    const maxX = Math.max(ax, bx);
    if (!movingOnly) {
      for (const r of this.parked) {
        if (r.x1 < minX || r.x0 > maxX) continue;
        if (segHitsRect(ax, ay, bx, by, r)) return r;
      }
    }
    for (const r of this.vrects) {
      if (r.carId === ignoreId || r.x1 < minX || r.x0 > maxX) continue;
      if (segHitsRect(ax, ay, bx, by, r)) return r;
    }
    return null;
  }

  /** Can this driver see this frog right now? Returns null if yes, or the reason not. */
  private sightProblem(vx: number, vy: number, selfId: number, eyesDown: boolean, f: Frog): DeathCause | null {
    if (eyesDown) return 'phone';
    const d = Math.hypot(f.x - vx, f.y - vy);
    if (d < 14) return null; // right in front of the bumper
    const night = this.darkness;
    const nightRange = f.lit ? NIGHT_LIT_SIGHT : HEADLIGHT_SIGHT;
    const range = (DAY_SIGHT * (1 - night) + nightRange * night) * f.type.visibility;
    if (d > range) return night > 0.3 && !f.lit ? 'dark' : 'unseen';
    const hit = this.blocked(vx, vy, f.x, f.y, selfId);
    if (hit) return hit.kind === 'parked' ? 'parked' : 'hidden';
    return null;
  }

  private yieldChance(c: Crossing): number {
    if (c.beacon) return 0.92;
    let p = c.paint >= 1 ? 0.6 : c.paint > 0 ? 0.3 : 0.15;
    if (c.yieldSign) p += 0.25;
    return Math.min(0.95, p);
  }

  private humpCap(x: number, dir: number, len: number): number {
    let cap = Infinity;
    for (const h of this.humps) {
      const d = (h - x) * dir;
      if (d < -len) continue;
      cap = Math.min(cap, d <= 0 ? HUMP_SPEED : Math.sqrt(HUMP_SPEED * HUMP_SPEED + 2 * COMFORT_BRAKE * d));
    }
    return cap;
  }

  private updateCar(c: Car, dt: number) {
    const lane = c.lane;
    const dir = lane.dir;

    c.eyesTimer -= dt;
    if (c.eyesTimer <= 0) {
      c.eyesDown = this.rng.chance(c.type.eyesDown);
      c.eyesTimer = c.eyesDown ? this.rng.range(1, 2.5) : this.rng.range(1.5, 4);
    }

    let target = this.desiredSpeed(c, c.x);
    let why = 'cruising';
    /** Lower the target speed, remembering which rule is holding the car back. */
    const cap = (v: number, reason: string) => {
      if (v < target) {
        target = v;
        why = reason;
      }
    };
    cap(this.humpCap(c.x, dir, c.len), 'speed hump');
    if (this.t < c.crashUntil) cap(0, 'stopped after a crash');

    // Delivery trucks stop mid-block: in a loading zone if there is one, else double-parked in the lane.
    if (c.parked) {
      cap(0, 'delivering');
      if (this.t >= c.parkedUntil) {
        if (c.offLane) {
          const clear = this.cars.every((o) => o === c || o.gone || o.lane !== lane || o.offLane || Math.abs(o.x - c.x) > 40);
          if (clear) {
            c.parked = false;
            c.offLane = false;
            c.parkX = null;
          }
        } else {
          c.parked = false;
          c.parkX = null;
        }
      }
    } else if (c.parkX !== null) {
      const d = (c.parkX - c.x) * dir;
      if (d < 0.5) {
        c.parked = true;
        c.parkedUntil = this.t + this.rng.range(15, 30);
        cap(0, 'delivering');
        const side = dir < 0 ? 'N' : 'S';
        const zone = BLOCK_SIDES.find((b) => b.side === side && this.street.loading.includes(b.id) && c.x > b.x0 - 10 && c.x < b.x1 + 10);
        if (zone) c.offLane = true;
        else this.stats.doubleParked++;
      } else {
        cap(Math.sqrt(2 * COMFORT_BRAKE * d), 'pulling over to deliver');
      }
    }

    // Planning a turn off Main St
    if (c.turnStreet && c.turnDir === 'R') {
      const cx = streetCenter(c.turnStreet);
      const turnX = cx - dir * 14;
      const d = (turnX - c.x) * dir;
      if (d < -4) c.turnStreet = null; // missed it
      else {
        const vt = this.turnSpeedAt(c.turnStreet);
        cap(Math.sqrt(vt * vt + 2 * COMFORT_BRAKE * Math.max(0, d)), 'slowing to turn right');
        if (d <= 0.5) {
          this.convertToExit(c, cx);
          return;
        }
      }
    } else if (c.turnStreet) {
      // Left turn: pull up to the middle of the intersection and wait for a gap in oncoming traffic.
      const cx = streetCenter(c.turnStreet);
      const holdX = cx + dir;
      const d = (holdX - c.x) * dir;
      if (d < -4) {
        c.turnStreet = null;
        c.inTurnLane = false;
      } else {
        if (this.street.roadDiet && d < 110) c.inTurnLane = true;
        const vt = this.turnSpeedAt(c.turnStreet) * 0.85;
        const gap = d < 60 && this.leftTurnGap(c, cx);
        cap(gap ? Math.sqrt(vt * vt + 2 * COMFORT_BRAKE * Math.max(0, d)) : Math.sqrt(2 * COMFORT_BRAKE * Math.max(0, d - 0.5)), gap ? 'turning left' : 'waiting to turn left');
        if (d <= 0.5 && gap) {
          this.convertToExit(c, cx);
          return;
        }
      }
    }

    // Signals
    c.atRed = false;
    for (const s of this.signals) {
      const stopX = dir > 0 ? s.stopE : s.stopW;
      const d = (stopX - c.x) * dir;
      if (d < -1 || d > 220) continue;
      const light = this.mainLight(s);
      if (light === 'G') continue;
      if (!c.redDecided.has(s.id)) {
        const p = c.type.id === 'distracted' ? 0.06 : c.type.id === 'aggressive' ? 0.04 : c.type.id === 'frogmo' ? 0 : 0.01;
        c.redDecided.set(s.id, this.rng.chance(p));
      }
      if (c.redDecided.get(s.id)) continue; // didn't notice the light, or didn't care
      const v = c.speed;
      if (light === 'Y' && (c.type.id === 'aggressive' || d < (v * v) / (2 * COMFORT_BRAKE * 1.4))) continue;
      if (light === 'R' && d < (v * v) / (2 * BRAKE) - 2) continue; // too late to stop: runs it
      cap(Math.sqrt(2 * BRAKE * Math.max(0, d - 1)), 'red light');
      if (d < 30) c.atRed = true;
    }

    // Follow the car ahead
    let leader: Car | null = null;
    let gap = Infinity;
    for (const o of this.cars) {
      if (o === c || o.gone || o.lane !== lane || o.offLane || o.inTurnLane !== c.inTurnLane) continue;
      if ((o.x - c.x) * dir <= 0 && !(o.x === c.x && o.id < c.id)) continue; // not ahead of me
      const g = Math.max(0, (o.x - dir * o.len - c.x) * dir);
      if (g < gap) {
        gap = g;
        leader = o;
      }
    }
    // Turning cars pulling across or into my lane
    for (const t of this.turners) {
      if (t.gone || !t.go || Math.abs(t.y - c.displayY) > 8) continue;
      const g = (t.x - dir * 5 - c.x) * dir;
      if (g > -2 && g < 60 && g < gap) cap(Math.sqrt(2 * BRAKE * Math.max(0, g - 5)) * 0.8, 'turning car ahead');
    }
    if (leader && !c.offLane && leader.speed < c.speed + 10) {
      // Don't enter a crosswalk unless there is room for the whole car past it: a queue must not stop on top of it.
      const leaderRear = leader.x - dir * leader.len;
      for (const k of this.crossings) {
        const d = (k.x - dir * 6 - c.x) * dir; // distance to the crosswalk's near edge
        if (d < 0 || d > 80) continue;
        const room = (leaderRear - (k.x + dir * 6)) * dir; // space past the far edge
        if (room < c.len + 3) cap(Math.sqrt(2 * BRAKE * Math.max(0, d - 1)), 'keeping the crosswalk clear');
      }
    }
    if (leader && !c.offLane) {
      const safe = Math.max(0, gap - 5);
      cap(Math.min(Math.sqrt(2 * BRAKE * safe) * 0.8, safe / 0.9 + leader.speed * 0.5), 'following');
      if (leader.speed < 2 && gap < 30 && !leader.atRed) {
        c.stoppedFor += dt;
        const pushy = c.type.id === 'aggressive' || c.type.id === 'speeder';
        const leaderYielding = leader.yieldTo !== null;
        if ((leader.parked || (c.stoppedFor > 2 && !leaderYielding && leader.blockedByFrog === 0) || (pushy && leaderYielding)) && !c.parked) {
          this.tryLaneChange(c);
        }
      } else c.stoppedFor = 0;
    }

    // Frogs
    let yieldHold = false;
    let blockedNow = false;
    const v = Math.max(c.speed, 1);
    const band = c.inTurnLane ? { cy: c.displayY, y0: c.displayY - 7, y1: c.displayY + 7 } : lane;
    for (const f of this.frogs) {
      if (f.state !== 'cross' && f.state !== 'wait' && f.state !== 'walk') continue;
      const along = (f.x - c.x) * dir;
      if (along < -3 || along > 420) continue;
      const inBand = Math.abs(f.y - band.cy) < 9;
      let kind: 'cross' | 'inlane' | 'curb';
      let tEnter = 0;
      let tExit = 0;
      if (f.state === 'cross') {
        const sp = f.crossSpeed;
        const down = f.crossEndY > f.y;
        if (down) {
          if (f.y > band.y1 + 2 || f.crossEndY < band.y0 - 2) continue;
          tEnter = Math.max(0, band.y0 - 3 - f.y) / sp;
          tExit = (band.y1 + 3 - f.y) / sp;
        } else {
          if (f.y < band.y0 - 2 || f.crossEndY > band.y1 + 2) continue;
          tEnter = Math.max(0, f.y - (band.y1 + 3)) / sp;
          tExit = (f.y - (band.y0 - 3)) / sp;
        }
        kind = 'cross';
      } else if (inBand && !this.takingTurn(c, f) && !(f.state === 'wait' && (f.crossing!.signal || along <= 0))) {
        // At the very edge of the lane (waiting on a curb extension, or hauling a wheelchair back up a curb).
        // A frog waiting for the walk light at a signal is not in this car's way, and a car already over the
        // frog's line clears the crosswalk rather than stopping in it (the frog waits for it to pass).
        kind = 'inlane';
        tExit = 1e9;
      } else if (f.state === 'wait' && !f.crossing!.signal && f.y !== Y.center) {
        kind = 'curb';
      } else continue;

      if (!c.seenAt.has(f.id)) {
        const problem = this.sightProblem(c.x, band.cy, c.id, c.eyesDown, f);
        if (problem) {
          if (kind !== 'curb') f.missReason.set(c.id, problem);
          continue;
        }
        c.seenAt.set(f.id, this.t);
      }
      const crawling = c.speed < 18 && along < 30; // creeping up in traffic: a frog right in front gets an instant reaction
      if (!crawling && this.t - (c.seenAt.get(f.id) ?? 0) < c.type.reaction) continue;

      if (kind === 'curb') {
        if (!c.yieldDecided.has(f.id) && along > 12) {
          const comfortable = (c.speed * c.speed) / (2 * COMFORT_BRAKE) + c.speed * 0.3;
          const yes = along > comfortable && !this.takingTurn(c, f) && this.rng.chance(Math.min(0.97, this.yieldChance(f.crossing!) * c.type.yield));
          c.yieldDecided.set(f.id, yes);
          if (yes) c.yieldTo = f.id;
        }
        if (c.yieldTo === f.id) {
          if (c.speed < 1) c.yieldWait += dt;
          if (c.yieldWait > 4) {
            // Waved the frog across, but it didn't go: drive on.
            c.yieldTo = null;
            c.yieldWait = 0;
            continue;
          }
          cap(Math.sqrt(2 * COMFORT_BRAKE * Math.max(0, along - 10)), 'yielding to a waiting frog');
          yieldHold = true;
        }
        continue;
      }

      const tArrive = Math.max(0, along - 4) / v;
      const tClearX = (along + c.len + 4) / v;
      const conflict = c.yieldTo === f.id || kind === 'inlane' || (tArrive < tExit + 0.4 && tClearX > tEnter - 0.4);
      if (!conflict) continue;
      cap(Math.sqrt(2 * BRAKE * Math.max(0, along - 8)), 'frog in the road ahead');
      if (c.yieldTo === f.id) yieldHold = true;
      if (kind === 'inlane' && c.speed < 2 && along < 24) blockedNow = true;
      if (c.speed < 1 && along < 16 && tEnter < 0.5 && !c.closeCalls.has(f.id)) {
        c.closeCalls.add(f.id);
        this.stats.closeCalls++;
        this.events.push({ t: this.t, kind: 'close', text: `Close call for ${f.name}`, frogId: f.id });
      }
    }
    if (blockedNow) {
      c.blockedByFrog += dt;
      if (c.blockedByFrog > 1.5) this.tryLaneChange(c);
    } else c.blockedByFrog = 0;
    if (!yieldHold && c.yieldTo !== null) {
      const f = this.frogs[c.yieldTo - 1];
      if (!f || f.state !== 'wait') {
        c.yieldTo = null;
        c.yieldWait = 0;
      }
    }

    c.holdReason = why;
    const forFrogs = why === 'frog in the road ahead' || why === 'yielding to a waiting frog';
    if (forFrogs && c.speed < 1) c.frogWait += dt;
    else if (c.speed > 12) c.frogWait = 0; // clearly underway: the turn has been taken
    if (target < c.speed) c.speed = Math.max(target, c.speed - BRAKE * dt);
    else c.speed = Math.min(target, c.speed + ACCEL * dt);
    if (c.speed < 0.05) c.speed = 0;

    const prevX = c.x;
    c.x += dir * c.speed * dt;
    for (const s of this.signals) {
      const stopX = dir > 0 ? s.stopE : s.stopW;
      if ((stopX - prevX) * dir > 0 && (stopX - c.x) * dir <= 0 && this.mainLight(s) === 'R') {
        c.ranRedUntil = this.t + 3;
        this.stats.redRunners++;
      }
    }
    const targetY = c.offLane ? (dir < 0 ? 88 : 156) : c.inTurnLane ? (dir > 0 ? TURN_LANE_Y.E : TURN_LANE_Y.W) : lane.cy;
    c.displayY += (targetY - c.displayY) * Math.min(1, dt * 6);
    if ((dir > 0 && c.x - c.len > W + OFFSCREEN) || (dir < 0 && c.x + c.len < -OFFSCREEN)) c.gone = true;
  }

  private tryLaneChange(c: Car) {
    const other = this.lanes.find((l) => l.dir === c.lane.dir && l !== c.lane);
    if (!other) return;
    const dir = c.lane.dir;
    const clear = this.cars.every((o) => {
      if (o.gone || o.lane !== other || o.offLane) return true;
      const ahead = (o.x - dir * o.len - c.x) * dir;
      const behind = (c.x - dir * c.len - o.x) * dir;
      return ahead > 20 || behind > 24;
    });
    if (clear && !c.inTurnLane) {
      c.lane = other;
      c.stoppedFor = 0;
      c.blockedByFrog = 0;
      c.turnStreet = null;
      if (c.parkX !== null && !c.parked) c.parkX = null;
    }
  }

  // ---------- turning traffic ----------
  private turnSpeedAt(street: string) {
    const bulb = this.crossings.some((k) => k.street === street && k.bulb);
    return bulb ? mphToPx(9) : TURN_SPEED;
  }

  private makeTurner(type: DriverType, street: string, from: Turner['from'], turn: 'L' | 'R', pts: Pt[], stopS: number | null, turnS: number, targetLane: Lane | null, speed: number): Turner {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const samples: Pt[] = [];
    const t: Turner = {
      id: this.nextCarId++,
      type,
      street,
      from,
      turn,
      key: from === 'main' ? `${street}-main-${turn}` : `${street}-${from}`, // side-street cars share one approach
      pts,
      cum,
      samples,
      len: cum[cum.length - 1],
      s: 0,
      x: pts[0].x,
      y: pts[0].y,
      speed,
      stopS,
      turnS,
      stopped: 0,
      go: from === 'main',
      targetLane,
      exit: from === 'main',
      seenAt: new Map(),
      scanT: 0,
      eyesDown: false,
      eyesTimer: this.rng.range(0, 3),
      notice: type.id === 'frogmo' ? 1 : turn === 'L' ? 0.5 : from === 'main' ? 0.65 : 0.6,
      closeCalls: new Set(),
      crashUntil: 0,
      frogWait: 0,
      gone: false
    };
    for (let s = 0; s <= t.len + 2; s += 2) samples.push(this.pointAt(t, s));
    this.turners.push(t);
    return t;
  }

  private spawnTurner(street: string, from: 'N' | 'S', turn: 'L' | 'R') {
    let type = this.rng.weighted(DRIVER_TYPES, (d) => this.day.mix[d.id] ?? 0);
    if (type.id === 'truck') type = DRIVER_TYPES[0];
    const cx = streetCenter(street);
    const diet = this.street.roadDiet;
    let pts: Pt[];
    let target: Lane;
    if (from === 'N') {
      const x = cx - 7;
      const head = [{ x, y: 4 }, { x, y: 66 }, { x, y: 90 }];
      if (turn === 'R') {
        target = LANES[0];
        pts = [...head, { x: cx - 9, y: 97 }, { x: cx - 12, y: 101 }, { x: cx - 50, y: 101 }];
      } else if (!diet) {
        target = LANES[2];
        pts = [...head, { x: cx - 6, y: 112 }, { x: cx, y: 124 }, { x: cx + 8, y: 129 }, { x: cx + 50, y: 129 }];
      } else {
        target = LANES[3];
        pts = [...head, { x: cx - 6, y: 118 }, { x: cx + 2, y: 138 }, { x: cx + 9, y: 143 }, { x: cx + 12, y: 143 }, { x: cx + 50, y: 143 }];
      }
    } else {
      const x = cx + 7;
      const head = [{ x, y: 236 }, { x, y: 178 }, { x, y: 154 }];
      if (turn === 'R') {
        target = LANES[3];
        pts = [...head, { x: cx + 9, y: 147 }, { x: cx + 12, y: 143 }, { x: cx + 50, y: 143 }];
      } else if (!diet) {
        target = LANES[1];
        pts = [...head, { x: cx + 6, y: 132 }, { x: cx, y: 120 }, { x: cx - 8, y: 115 }, { x: cx - 50, y: 115 }];
      } else {
        target = LANES[0];
        pts = [...head, { x: cx + 6, y: 126 }, { x: cx - 2, y: 106 }, { x: cx - 9, y: 101 }, { x: cx - 12, y: 101 }, { x: cx - 50, y: 101 }];
      }
    }
    const stopS = from === 'N' ? 62 : 58;
    this.makeTurner(type, street, from, turn, pts, stopS, stopS + 10, target, SIDE_SPEED);
  }

  private convertToExit(c: Car, cx: number) {
    c.gone = true;
    const y = c.displayY;
    let pts: Pt[];
    if (c.turnDir === 'R') {
      if (c.lane.dir > 0) pts = [{ x: c.x, y }, { x: cx - 9, y: 148 }, { x: cx - 7, y: 156 }, { x: cx - 7, y: 240 }];
      else pts = [{ x: c.x, y }, { x: cx + 9, y: 96 }, { x: cx + 7, y: 88 }, { x: cx + 7, y: 0 }];
    } else if (c.lane.dir > 0) pts = [{ x: c.x, y }, { x: cx + 5, y: y - 10 }, { x: cx + 7, y: 98 }, { x: cx + 7, y: 88 }, { x: cx + 7, y: 0 }];
    else pts = [{ x: c.x, y }, { x: cx - 5, y: y + 10 }, { x: cx - 7, y: 146 }, { x: cx - 7, y: 156 }, { x: cx - 7, y: 240 }];
    const t = this.makeTurner(c.type, c.turnStreet!, 'main', c.turnDir, pts, null, 0, null, c.speed);
    t.key += c.lane.dir > 0 ? 'E' : 'W';
    t.eyesDown = c.eyesDown;
    t.seenAt = c.seenAt;
  }

  /** A left-turning Main St car needs a gap in oncoming traffic and a clear way across. */
  private leftTurnGap(c: Car, cx: number): boolean {
    for (const o of this.cars) {
      if (o.gone || o.offLane || o.lane.dir === c.lane.dir) continue;
      if (o.turnStreet === c.turnStreet && o.turnDir === 'L' && o.speed < 4) continue; // opposing left turner: both go
      const d = (cx - o.x) * o.lane.dir;
      if (d < -(o.len + 10) || d > 260) continue;
      if (Math.abs(o.x - cx) < 22) return false;
      if (d > 0 && d / Math.max(o.speed, 2) < 3.2) return false;
    }
    for (const t of this.turners) {
      if (t.gone || t.street !== c.turnStreet || !t.go) continue;
      if (Math.hypot(t.x - cx, t.y - Y.center) < 30) return false;
    }
    return true;
  }

  private pointAt(t: Turner, s: number): Pt {
    s = Math.max(0, Math.min(t.len, s));
    let i = 1;
    while (i < t.cum.length - 1 && t.cum[i] < s) i++;
    const a = t.pts[i - 1];
    const b = t.pts[i];
    const seg = t.cum[i] - t.cum[i - 1] || 1;
    const k = (s - t.cum[i - 1]) / seg;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }

  /** Lanes a turning car must cross or merge into. */
  private turnConflictLanes(t: Turner): Lane[] {
    const diet = this.street.roadDiet;
    if (t.from === 'N') return t.turn === 'R' ? [LANES[0]] : diet ? [LANES[0], LANES[3]] : [LANES[0], LANES[1], LANES[2]];
    return t.turn === 'R' ? [LANES[3]] : diet ? [LANES[3], LANES[0]] : [LANES[3], LANES[2], LANES[1]];
  }

  private turnGap(t: Turner): boolean {
    const cx = streetCenter(t.street);
    for (const lane of this.turnConflictLanes(t)) {
      for (const c of this.cars) {
        if (c.gone || c.lane !== lane || c.offLane) continue;
        const d = (cx - c.x) * lane.dir;
        if (d < -(c.len + 10) || d > 260) continue;
        if (Math.abs(c.x - cx) < 26) return false;
        if (d > 0 && d / Math.max(c.speed, 2) < 3.2) return false;
      }
    }
    // Room to merge: the target lane must not be backed up past the corner
    if (t.targetLane) {
      const L = t.targetLane;
      for (const c of this.cars) {
        if (c.gone || c.lane !== L || c.offLane) continue;
        const rear = (c.x - L.dir * c.len - cx) * L.dir;
        const front = (c.x - cx) * L.dir;
        if (front > -10 && rear < 70 && c.speed < 10) return false;
      }
    }
    // Room on the block it is turning onto
    if (t.targetLane) {
      const exitX = streetCenter(t.street) + t.targetLane.dir * 20;
      if (!this.blockHasRoom(t.targetLane, exitX)) return false;
    }
    // Don't pull out on top of another turner
    for (const o of this.turners) {
      if (o === t || o.gone || !o.go || o.exit) continue;
      if (o.street === t.street && o.s > o.turnS - 2 && o.s < o.len) return false;
    }
    return true;
  }

  /** Before pulling out, a driver glances at the crosswalk right in front of the car. */
  private frogAhead(t: Turner): boolean {
    for (const f of this.frogs) {
      if (f.state !== 'cross' && f.state !== 'wait' && f.state !== 'walk') continue;
      if (Math.abs(f.x - t.x) > 50 || Math.abs(f.y - t.y) > 60) continue;
      if (this.pathConflict(t, f, 34, 6) >= 0) {
        if (!t.eyesDown && !this.sightProblem(t.x, t.y, t.id, false, f) && this.rng.chance(0.9)) return true;
      }
    }
    return false;
  }

  /** Where a frog is heading and for how long: along a crossing, or toward its next sidewalk waypoint. */
  private frogMotion(f: Frog): { vx: number; vy: number; tMax: number } {
    if (f.state === 'cross') {
      return { vx: 0, vy: Math.sign(f.crossEndY - f.y) * f.crossSpeed, tMax: Math.abs(f.crossEndY - f.y) / f.crossSpeed };
    }
    if (f.state === 'walk' && f.path.length && !f.held) {
      const p = f.path[0];
      const d = Math.hypot(p.x - f.x, p.y - f.y);
      if (d > 0.01) return { vx: ((p.x - f.x) / d) * f.type.speed, vy: ((p.y - f.y) / d) * f.type.speed, tMax: d / f.type.speed };
    }
    return { vx: 0, vy: 0, tMax: 0 };
  }

  /**
   * Distance along a turning car's path to the first point the frog is on now, or will be on by the
   * time the car gets there. -1 if there is none within `look`.
   */
  /**
   * Taking turns: once a car has waited COURTESY_WAIT for frogs, a frog that is still waiting (and hasn't itself
   * waited FROG_PRIORITY_WAIT) holds back and lets it go. Both sides use this one rule so they always agree.
   */
  private takingTurn(v: { frogWait: number }, f: Frog): boolean {
    // Only at unsignaled crossings: at a signal the walk light decides who goes.
    return f.state === 'wait' && !f.crossing?.signal && (v.frogWait >= LONG_CAR_WAIT || (v.frogWait >= COURTESY_WAIT && f.waitTime < FROG_PRIORITY_WAIT));
  }

  private pathConflict(t: Turner, f: Frog, look: number, minSpeed: number): number {
    if (this.takingTurn(t, f)) return -1; // the frog is letting this car go first
    const m = this.frogMotion(f);
    const v = Math.max(t.speed, minSpeed);
    const i0 = Math.ceil(t.s / 2);
    const i1 = Math.min(t.samples.length - 1, Math.floor((t.s + look) / 2));
    for (let i = i0; i <= i1; i++) {
      const p = t.samples[i];
      const ahead = i * 2 - t.s;
      const k = Math.min(m.tMax, ahead / v + 0.5);
      const ex = f.x + m.vx * k;
      const ey = f.y + m.vy * k;
      if (p.x < Math.min(f.x, ex) - 9 || p.x > Math.max(f.x, ex) + 9 || p.y < Math.min(f.y, ey) - 9 || p.y > Math.max(f.y, ey) + 9) continue;
      if (distToSegment(p.x, p.y, f.x, f.y, ex, ey) < 9) return ahead;
    }
    return -1;
  }

  private updateTurner(t: Turner, dt: number) {
    let frogBlocked = false;
    t.eyesTimer -= dt;
    if (t.eyesTimer <= 0) {
      t.eyesDown = this.rng.chance(t.type.eyesDown);
      t.eyesTimer = t.eyesDown ? this.rng.range(1, 2.5) : this.rng.range(1.5, 4);
    }
    const inTurn = t.s >= t.turnS;
    const turnV = this.turnSpeedAt(t.street) * (t.turn === 'L' ? 0.85 : 1);
    let target = t.exit ? turnV : inTurn ? turnV : SIDE_SPEED;
    if (t.exit && t.s > 40) target = SIDE_SPEED;
    if (this.t < t.crashUntil) target = 0;

    // Queue behind the turner ahead on the same path
    for (const o of this.turners) {
      if (o === t || o.gone || o.key !== t.key) continue;
      const gap = o.s - t.s;
      if ((gap > 0 || (gap === 0 && o.id < t.id)) && gap < 40) target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, gap - 13)));
    }

    // Stop line and the decision to go
    if (!t.go && t.stopS !== null) {
      const d = t.stopS - t.s;
      target = Math.min(target, Math.sqrt(2 * COMFORT_BRAKE * Math.max(0, d)));
      if (d < 1.5 && t.speed < 0.6) {
        t.stopped += dt;
        const control = controlOf(this.street, t.street);
        const sig = this.signals.find((s) => s.id === t.street);
        let may = false;
        if (control === 'signal' && sig) {
          const light = this.sideLight(sig);
          if (light === 'G') may = true;
          else if (light === 'R' && t.turn === 'R' && !this.street.ntor.includes(t.street) && t.stopped > 1 && sig.phase === 'MG') may = true;
        } else if (control === 'stop') may = t.stopped > 1;
        else may = t.stopped > 0.3;
        if (may && this.turnGap(t)) {
          if (!this.frogAhead(t)) {
            t.go = true;
            this.stats.turns++;
          } else frogBlocked = true;
        }
      }
    }

    // Frogs on the path ahead: turning drivers mostly watch for cars
    t.scanT -= dt;
    const scanning = t.scanT <= 0;
    if (scanning) t.scanT = 0.25;
    const v = Math.max(t.speed, 1);
    const look = Math.max(56, (v * v) / (2 * BRAKE) + v * 0.8 + 24);
    for (const f of this.frogs) {
      if (f.state !== 'cross' && f.state !== 'wait' && f.state !== 'walk') continue;
      if (Math.abs(f.x - t.x) > look + 40 || Math.abs(f.y - t.y) > look + 80) continue; // a moving frog may be headed this way
      const hit = this.pathConflict(t, f, look, 6);
      if (hit < 0) continue;
      if (!t.seenAt.has(f.id)) {
        if (!scanning) continue;
        const close = hit < 22 ? 1.6 : 1; // right in front of the hood
        const lead = this.street.lpi.includes(t.street) ? 2 : 1; // frogs already in the crosswalk are hard to miss
        const cr = f.state === 'cross' ? f.crossing : null;
        const marked = cr && cr.street === t.street ? (cr.bulb ? 1.3 : 1) * (cr.paint >= 1 ? 1.3 : 1) * (cr.yieldSign ? 1.3 : 1) : 1;
        const daylit = this.street.daylight.some((id) => id.startsWith(t.street)) ? 1.15 : 1;
        const notice = t.notice * close * lead * marked * daylit;
        const problem = this.sightProblem(t.x, t.y, t.id, t.eyesDown, f);
        if (problem || !this.rng.chance(Math.min(0.97, notice))) {
          f.missReason.set(t.id, 'turn');
          continue;
        }
        t.seenAt.set(f.id, this.t);
      }
      if (t.speed > 12 && this.t - (t.seenAt.get(f.id) ?? 0) < t.type.reaction * 0.5) continue;
      const cap = Math.sqrt(2 * BRAKE * Math.max(0, hit - 7));
      if (cap < target) {
        target = cap;
        frogBlocked = true;
      }
      if (t.speed < 1 && hit < 12 && !t.closeCalls.has(f.id)) {
        t.closeCalls.add(f.id);
        this.stats.closeCalls++;
        this.events.push({ t: this.t, kind: 'close', text: `Close call for ${f.name}`, frogId: f.id });
      }
    }

    if (target < t.speed) t.speed = Math.max(target, t.speed - BRAKE * dt);
    else t.speed = Math.min(target, t.speed + ACCEL * dt);
    if (t.speed < 0.05) t.speed = 0;
    if (frogBlocked && t.speed < 1) t.frogWait += dt;
    else if (t.speed > 4) t.frogWait = 0;
    t.s += t.speed * dt;
    const p = this.pointAt(t, t.s);
    t.x = p.x;
    t.y = p.y;

    if (t.s >= t.len) {
      t.gone = true;
      if (!t.exit && t.targetLane) {
        const car = this.newCar(t.type, t.targetLane, t.x, t.speed);
        car.seenAt = t.seenAt;
        car.eyesDown = t.eyesDown;
        this.cars.push(car);
      }
    }
  }

  // ---------- collisions ----------
  private checkCollisions() {
    // Returns true if the vehicle hit someone. The driver then slams on the brakes.
    const check = (r: Rect, id: number, speed: number, turner: boolean, ranRed: boolean, front?: Rect) => {
      let hit = false;
      let victims = 0;
      if (speed < 8) return hit; // a nudge under ~4 mph is a scare, not a splat
      for (const f of this.frogs) {
        if (f.state !== 'cross' && f.state !== 'wait' && f.state !== 'walk') continue;
        if (f.x + 2.5 < r.x0 || f.x - 2.5 > r.x1 || f.y + 2.5 < r.y0 || f.y - 2.5 > r.y1) continue;
        // Walking into the side of a slow car is a bump, not a splat
        if (front && speed < 15 && (f.x + 2.5 < front.x0 || f.x - 2.5 > front.x1 || f.y + 2.5 < front.y0 || f.y - 2.5 > front.y1)) continue;
        if (victims >= 2) break; // the driver slams the brakes and the rest of the group scatters
        this.kill(f, id, turner, ranRed);
        victims++;
        hit = true;
      }
      return hit;
    };
    for (const c of this.cars) {
      if (c.gone || c.offLane) continue;
      const r = carRect(c);
      const front = c.lane.dir > 0 ? { ...r, x0: r.x1 - 6 } : { ...r, x1: r.x0 + 6 };
      if (check(r, c.id, c.speed, false, this.t < c.ranRedUntil, front)) {
        c.speed = Math.min(c.speed, 4);
        c.crashUntil = this.t + 4;
      }
    }
    for (const t of this.turners) {
      if (t.gone) continue;
      // The front of a turning car is the side facing where it's heading.
      const ahead = this.pointAt(t, t.s + 4);
      const hx = ahead.x - t.x;
      const hy = ahead.y - t.y;
      const r = turnerRect(t);
      const front = Math.abs(hx) >= Math.abs(hy)
        ? hx > 0 ? { ...r, x0: r.x1 - 4 } : { ...r, x1: r.x0 + 4 }
        : hy > 0 ? { ...r, y0: r.y1 - 4 } : { ...r, y1: r.y0 + 4 };
      if (check(r, t.id, t.speed, true, false, front)) {
        t.speed = Math.min(t.speed, 4);
        t.crashUntil = this.t + 4;
      }
    }
  }

  private whereIs(f: Frog): string {
    const nearestPlace = () => {
      const side = f.y < Y.center ? 'N' : 'S';
      const score = (p: Place) => Math.abs(p.x - f.x) + (p.side === side ? 0 : 30);
      let best = PLACES[0];
      for (const p of PLACES) if (score(p) < score(best)) best = p;
      return best.id === 'bus' ? 'bus stop' : best.name;
    };
    const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
    const st = SIDE_STREETS.find((s) => f.x > s.x0 - 4 && f.x < s.x1 + 4);
    if (f.state === 'walk' && st && (f.y < Y.roadTop || f.y > Y.roadBottom)) return `crossing ${title(st.name)} on the sidewalk`;
    if (f.state !== 'cross') return `in the road by the ${nearestPlace()}`;
    const c = f.crossing;
    if (c) return `in the ${title(sideStreet(c.street).name)} crosswalk`;
    return `in the road by the ${nearestPlace()}`;
  }

  private kill(f: Frog, vehicleId: number, turner: boolean, ranRed: boolean) {
    let cause: DeathCause;
    if (turner) cause = 'turn';
    else if (ranRed) cause = 'red';
    else {
      const missed = f.missReason.get(vehicleId);
      if (missed) cause = missed;
      else {
        const c = this.cars.find((k) => k.id === vehicleId);
        cause = c && c.seenAt.has(f.id) ? 'speed' : c?.eyesDown ? 'phone' : 'unseen';
      }
      if (f.noRamp && cause !== 'speed') cause = 'noramp';
    }
    const where = this.whereIs(f);
    f.state = 'dead';
    f.cause = cause;
    f.diedAt = this.t;
    this.stats.deaths++;
    this.stats.causes[cause]++;
    this.stats.deathSpots.push({
      x: f.x,
      y: f.y,
      cause,
      name: f.name,
      age: f.age,
      type: f.type.label,
      typeId: f.type.id,
      errand: f.leg === 'out' ? f.errand : `heading back from the ${f.dest.name}`,
      detail: f.detail,
      hour: this.clockMin / 60,
      where
    });
    this.events.push({ t: this.t, kind: 'death', text: `SPLAT! ${f.name}: ${CAUSE_TEXT[cause].short}`, frogId: f.id });
  }

  // ---------- main step ----------
  step(dt = TICK) {
    if (this.done) return;
    this.t += dt;
    this.updateSignals(dt);
    this.spawnCars(dt);
    this.cacheRects();
    for (const f of this.frogs) this.updateFrog(f, dt);
    for (const c of this.cars) if (!c.gone) this.updateCar(c, dt);
    for (const t of this.turners) if (!t.gone) this.updateTurner(t, dt);
    this.checkCollisions();
    if (this.cars.length > 150) this.cars = this.cars.filter((c) => !c.gone);
    if (this.turners.length > 60) this.turners = this.turners.filter((t) => !t.gone);
    if (this.done) this.stats.saved = this.frogs.filter((f) => f.state !== 'dead').length;
  }

  runToEnd() {
    while (!this.done) this.step();
    return this.stats;
  }
}

/** Which side of Main St a turning car leaves by. */
export function exitSide(c: Car): 'N' | 'S' {
  const eastbound = c.lane.dir > 0;
  return eastbound === (c.turnDir === 'R') ? 'S' : 'N';
}

export function carRect(c: Car): Rect {
  const dir = c.lane.dir;
  const x0 = dir > 0 ? c.x - c.len : c.x;
  const x1 = dir > 0 ? c.x : c.x + c.len;
  return { x0, x1, y0: c.displayY - 5, y1: c.displayY + 5, kind: 'car', carId: c.id };
}

export function turnerRect(t: Turner): Rect {
  return { x0: t.x - 5, x1: t.x + 5, y0: t.y - 5, y1: t.y + 5, kind: 'car', carId: t.id };
}

/** Distance from point P to segment AB. */
function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + dx * k), py - (ay + dy * k));
}

/** Does segment AB pass through rectangle r? (Liang-Barsky clip) */
function segHitsRect(ax: number, ay: number, bx: number, by: number, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - r.x0, r.x1 - ax, ay - r.y0, r.y1 - ay];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t1 - t0 > 0.02 && t0 < 0.98 && t1 > 0.02;
}
