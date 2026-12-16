// Headless tuning: run days many times with different streets and print average results.
//   npm run sim            RUNS=10 DAYS=0,3,6 npm run sim
import { DAYS } from '../src/sim/content';
import { CROSSINGS, CORNERS, POLES, HUMPS, BLOCK_SIDES } from '../src/sim/geometry';
import { initialStreet, cloneStreet, type StreetState } from '../src/sim/street';
import { World, CAUSES } from '../src/sim/world';

const RUNS = Number(process.env.RUNS ?? 20);
const ALL_X = CROSSINGS.map((c) => c.id);

function avg(dayIndex: number, street: StreetState) {
  let deaths = 0, close = 0, jay = 0, cross = 0, worst = 0, zero = 0;
  const causes: Record<string, number> = {};
  for (let s = 1; s <= RUNS; s++) {
    const st = new World(dayIndex, cloneStreet(street), s).runToEnd();
    deaths += st.deaths; close += st.closeCalls; jay += st.jaywalks; cross += st.crossings;
    worst = Math.max(worst, st.deaths); if (st.deaths === 0) zero++;
    for (const k of CAUSES) causes[k] = (causes[k] ?? 0) + st.causes[k];
  }
  const c = Object.entries(causes).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${(v / RUNS).toFixed(1)}`).join(' ');
  return `deaths ${(deaths / RUNS).toFixed(1).padStart(5)} (max ${String(worst).padStart(2)}, zero ${zero}/${RUNS})  close ${(close / RUNS).toFixed(0).padStart(3)}  jay ${(jay / RUNS).toFixed(0).padStart(3)}/${(cross / RUNS).toFixed(0).padStart(3)}  [${c}]`;
}

const cheap = (s: StreetState) => {
  s.speedLimit = 25;
  for (const id of ALL_X) s.paint[id] = 1;
  s.daylight = CORNERS.map((c) => c.id);
  s.lights = POLES.map((p) => p.id);
};
const full = (s: StreetState) => {
  cheap(s);
  s.signals = ['west', 'mid-1', 'mid-2', 'center', 'east'];
  s.curbCuts = [...ALL_X];
  s.bulbs = [...ALL_X];
  s.humps = HUMPS.map((h) => h.id);
  s.sidewalks = ['S-club'];
  s.loading = BLOCK_SIDES.map((b) => b.id);
  s.ntor = ['west', 'center', 'east'];
  s.lpi = ['west', 'center', 'east'];
};
const variants: [string, (s: StreetState) => void][] = [
  ['baseline', () => {}],
  ['cheap (25mph, paint, daylight, lights)', cheap],
  ['diet only', (s) => { s.roadDiet = true; }],
  ['full minus diet', full],
  ['everything', (s) => { full(s); s.roadDiet = true; s.refuges = ['mid-1', 'mid-2']; s.speedLimit = 20; }],
  ['smart $150k', (s) => {
    s.roadDiet = true; s.speedLimit = 20; s.humps = HUMPS.map((h) => h.id); s.lights = POLES.map((p) => p.id);
    for (const id of ['mid-1', 'mid-2', 'west-e', 'center-w', 'center-e', 'east-w']) s.paint[id] = 1;
    s.daylight = ['center-nw', 'center-ne', 'center-sw', 'center-se', 'west-ne', 'west-se', 'east-nw', 'east-sw'];
    s.curbCuts = ['mid-1', 'mid-2', 'center-w', 'center-e']; s.sidewalks = ['S-club'];
  }],
  ['smart + refuges', (s) => {
    s.roadDiet = true; s.speedLimit = 20; s.humps = HUMPS.map((h) => h.id); s.lights = POLES.map((p) => p.id);
    for (const id of ['mid-1', 'mid-2', 'west-e', 'center-w', 'center-e', 'east-w']) s.paint[id] = 1;
    s.daylight = ['center-nw', 'center-ne', 'center-sw', 'center-se'];
    s.curbCuts = ['mid-1', 'mid-2', 'center-w', 'center-e']; s.sidewalks = ['S-club']; s.refuges = ['mid-1', 'mid-2'];
    s.yieldSigns = ['west-w', 'west-e', 'center-w', 'center-e', 'east-w', 'east-e'];
  }]
];
const days = (process.env.DAYS ?? '0,6').split(',').map(Number);
const only = process.env.ONLY;
for (const d of days) {
  console.log(`\n${DAYS[d].name} (${DAYS[d].frogs} frogs, max deaths ${DAYS[d].maxDeaths})`);
  for (const [name, f] of variants) {
    if (only && !name.startsWith(only)) continue;
    const s = initialStreet(); f(s);
    const t0 = performance.now();
    const line = avg(d, s);
    console.log(`  ${name.padEnd(40)} ${line}  ${((performance.now() - t0) / RUNS / 1000).toFixed(2)}s/run`);
  }
}
