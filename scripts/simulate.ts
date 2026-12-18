// Headless tuning: run days many times with different street builds and print average results.
//   npm run sim                      RUNS=10 DAYS=0,3,6 ONLY=win npm run sim
import { DAYS, IMPROVEMENTS } from '../src/sim/content';
import { BLOCK_SIDES, CAMERAS, CORNERS, CROSSINGS, HUMPS, POLES } from '../src/sim/geometry';
import { initialStreet, cloneStreet, type StreetState, type ItemId } from '../src/sim/street';
import { World, CAUSES } from '../src/sim/world';

const RUNS = Number(process.env.RUNS ?? 20);
const ALL_X = CROSSINGS.map((c) => c.id);
const UNSIGNALED_X = ['center-w', 'center-e', 'east-w', 'east-e'];

const price = (id: ItemId) => IMPROVEMENTS.find((i) => i.id === id)!.cost;

/** What it costs to get from the starting street to this one. */
export function buildCost(s: StreetState): number {
  const s0 = initialStreet();
  let n = 0;
  n += ((s0.speedLimit - s.speedLimit) / 5) * price('speed');
  n += s.lights.filter((id) => !s0.lights.includes(id)).length * price('light');
  n += s.daylight.length * price('daylight');
  n += s.yieldSigns.length * price('yield');
  n += s.ntor.length * price('ntor');
  n += s.curbCuts.length * price('curbcut');
  n += s.loading.length * price('loading');
  n += s.humps.length * price('hump');
  n += s.cameras.length * price('camera');
  n += s.bulbs.length * price('bulb');
  n += s.beacons.length * price('beacon');
  n += s.lpi.length * price('lpi');
  n += s.signals.filter((id) => !s0.signals.includes(id)).length * price('signal');
  if (s.roadDiet) n += price('diet');
  return n;
}

function avg(dayIndex: number, street: StreetState) {
  let deaths = 0, close = 0, cross = 0, worst = 0, zero = 0;
  const causes: Record<string, number> = {};
  for (let s = 1; s <= RUNS; s++) {
    const st = new World(dayIndex, cloneStreet(street), s).runToEnd();
    deaths += st.deaths; close += st.closeCalls; cross += st.crossings;
    worst = Math.max(worst, st.deaths); if (st.deaths === 0) zero++;
    for (const k of CAUSES) causes[k] = (causes[k] ?? 0) + st.causes[k];
  }
  const c = Object.entries(causes).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${(v / RUNS).toFixed(1)}`).join(' ');
  return `deaths ${(deaths / RUNS).toFixed(1).padStart(5)} (max ${String(worst).padStart(2)}, zero ${String(zero).padStart(2)}/${RUNS})  close ${(close / RUNS).toFixed(0).padStart(3)}  [${c}]`;
}

const cheap = (s: StreetState) => {
  s.speedLimit = 25;
  s.daylight = CORNERS.map((c) => c.id);
  s.lights = POLES.map((p) => p.id);
};
/** The winning Saturday build: what a player needs for a reliable zero. */
export const win = (s: StreetState) => {
  s.roadDiet = true;
  s.speedLimit = 25;
  s.cameras = CAMERAS.map((k) => k.id);
  s.lights = POLES.map((p) => p.id);
  s.daylight = CORNERS.map((c) => c.id);
  s.curbCuts = [...ALL_X];
  s.signals = ['west', 'center', 'east'];
  s.lpi = ['west', 'center', 'east'];
  s.ntor = ['west', 'center', 'east'];
};
const everything = (s: StreetState) => {
  win(s);
  s.speedLimit = 20;
  s.bulbs = [...ALL_X];
  s.humps = HUMPS.map((h) => h.id);
  s.loading = BLOCK_SIDES.map((b) => b.id);
};
/** Where a sensible player might be by Wednesday morning. */
const tue = (s: StreetState) => {
  s.speedLimit = 25;
  s.cameras = CAMERAS.map((k) => k.id);
  s.curbCuts = [...ALL_X];
  s.bulbs = ['center-w', 'center-e'];
};
/** The big structural fixes: road diet, curb extensions and ramps everywhere, 25 mph and speed cameras. */
const core = (s: StreetState) => {
  s.roadDiet = true;
  s.bulbs = [...ALL_X];
  s.curbCuts = [...ALL_X];
  s.speedLimit = 25;
  s.cameras = CAMERAS.map((k) => k.id);
};
export const variants: [string, (s: StreetState) => void][] = [
  ['baseline', () => {}],
  ['cheap (25mph, daylight, lights)', cheap],
  ['diet only', (s) => { s.roadDiet = true; }],
  ['win', win],
  ['win - cameras', (s) => { win(s); s.cameras = []; }],
  ['win - lpi/ntor', (s) => { win(s); s.lpi = []; s.ntor = []; }],
  ['win - signals, + beacons', (s) => { win(s); s.signals = ['west']; s.lpi = ['west']; s.ntor = ['west']; s.beacons = [...UNSIGNALED_X]; s.yieldSigns = [...UNSIGNALED_X]; }],
  ['win - diet, + humps', (s) => { win(s); s.roadDiet = false; s.humps = HUMPS.map((h) => h.id); }],
  ['win + 20mph', (s) => { win(s); s.speedLimit = 20; }],
  ['win + humps', (s) => { win(s); s.humps = HUMPS.map((h) => h.id); }],
  ['win + bulbs', (s) => { win(s); s.bulbs = [...ALL_X]; }],
  ['win + 20mph + humps', (s) => { win(s); s.speedLimit = 20; s.humps = HUMPS.map((h) => h.id); }],
  ['win + 20mph + humps + bulbs', (s) => { win(s); s.speedLimit = 20; s.humps = HUMPS.map((h) => h.id); s.bulbs = [...ALL_X]; }],
  ['everything - cameras', (s) => { everything(s); s.cameras = []; }],
  ['everything - signals', (s) => { everything(s); s.signals = ['west']; s.lpi = ['west']; s.ntor = ['west']; s.beacons = [...UNSIGNALED_X]; s.yieldSigns = [...UNSIGNALED_X]; }],
  ['diet + bulbs', (s) => { s.roadDiet = true; s.bulbs = [...ALL_X]; }],
  ['diet + bulbs + cuts + lights', (s) => { s.roadDiet = true; s.bulbs = [...ALL_X]; s.curbCuts = [...ALL_X]; s.lights = POLES.map((p) => p.id); }],
  ['lean', (s) => { s.roadDiet = true; s.bulbs = [...ALL_X]; s.curbCuts = [...ALL_X]; s.lights = POLES.map((p) => p.id); s.speedLimit = 25; s.cameras = CAMERAS.map((k) => k.id); }],
  ['lean + signals', (s) => { s.roadDiet = true; s.bulbs = [...ALL_X]; s.curbCuts = [...ALL_X]; s.lights = POLES.map((p) => p.id); s.speedLimit = 25; s.cameras = CAMERAS.map((k) => k.id); s.signals = ['west', 'center', 'east']; s.lpi = ['west', 'center', 'east']; }],
  ['lean + beacons', (s) => { s.roadDiet = true; s.bulbs = [...ALL_X]; s.curbCuts = [...ALL_X]; s.lights = POLES.map((p) => p.id); s.speedLimit = 25; s.cameras = CAMERAS.map((k) => k.id); s.beacons = [...UNSIGNALED_X]; s.lpi = ['west']; }],
  ['win + bulbs - daylight', (s) => { win(s); s.bulbs = [...ALL_X]; s.daylight = []; }],
  ['win + bulbs - cameras', (s) => { win(s); s.bulbs = [...ALL_X]; s.cameras = []; }],
  ['tue', tue],
  ['tue + beacon center-w', (s) => { tue(s); s.beacons = ['center-w']; }],
  ['tue + beacons center', (s) => { tue(s); s.beacons = ['center-w', 'center-e']; }],
  ['tue + signal center', (s) => { tue(s); s.signals = ['west', 'center']; }],
  ['tue + yield center', (s) => { tue(s); s.yieldSigns = ['center-w', 'center-e']; }],
  ['core', core],
  ['core + lights', (s) => { core(s); s.lights = POLES.map((p) => p.id); }],
  ['core + signals', (s) => { core(s); s.signals = ['west', 'center', 'east']; }],
  ['core + signals + lpi', (s) => { core(s); s.signals = ['west', 'center', 'east']; s.lpi = ['west', 'center', 'east']; }],
  ['core + signals + lpi + lights', (s) => { core(s); s.signals = ['west', 'center', 'east']; s.lpi = ['west', 'center', 'east']; s.lights = POLES.map((p) => p.id); }],
  ['core + beacons + lpi', (s) => { core(s); s.beacons = [...UNSIGNALED_X]; s.lpi = ['west']; }],
  ['core + humps', (s) => { core(s); s.humps = HUMPS.map((h) => h.id); }],
  ['core - cameras', (s) => { core(s); s.cameras = []; }],
  ['everything', everything]
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const days = (process.env.DAYS ?? '0,6').split(',').map(Number);
  const only = process.env.ONLY;
  for (const d of days) {
    console.log(`\n${DAYS[d].name} (${DAYS[d].frogs} frogs, max deaths ${DAYS[d].maxDeaths})`);
    for (const [name, f] of variants) {
      if (only && !only.split(',').some((o) => name.startsWith(o))) continue;
      const s = initialStreet(); f(s);
      const t0 = performance.now();
      const line = avg(d, s);
      console.log(`  ${name.padEnd(28)} $${String(buildCost(s) / 1000).padStart(4)}K  ${line}  ${((performance.now() - t0) / RUNS / 1000).toFixed(2)}s/run`);
    }
  }
}
