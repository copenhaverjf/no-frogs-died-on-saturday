// Per-day report: who is driving, how much traffic, and how deadly the street is untouched.
import { DAYS, DRIVER_TYPES } from '../src/sim/content';
import { CORNERS, POLES } from '../src/sim/geometry';
import { initialStreet, type StreetState } from '../src/sim/street';
import { World, CAUSES } from '../src/sim/world';
const RUNS = Number(process.env.RUNS ?? 6);
const cheap = (s: StreetState) => { s.speedLimit = 25; s.paint['mid-1'] = 1; s.paint['mid-2'] = 1; s.daylight = CORNERS.map((c) => c.id); s.lights = POLES.map((p) => p.id); };
for (let d = 0; d < DAYS.length; d++) {
  const day = DAYS[d];
  const counts: Record<string, number> = {}; let turners = 0, exits = 0, total = 0;
  let deaths = 0, deathsCheap = 0; const causes: Record<string, number> = {}; const causesC: Record<string, number> = {};
  for (let s = 1; s <= RUNS; s++) {
    const w = new World(d, initialStreet(), s) as any;
    const seenCars = new Set<number>(); const seenT = new Set<number>();
    while (!w.done) {
      w.step();
      for (const c of w.cars) if (!seenCars.has(c.id)) { seenCars.add(c.id); counts[c.type.id] = (counts[c.type.id] ?? 0) + 1; total++; }
      for (const t of w.turners) if (!seenT.has(t.id)) { seenT.add(t.id); if (t.exit) exits++; else { turners++; counts[t.type.id] = (counts[t.type.id] ?? 0) + 1; total++; } }
    }
    deaths += w.stats.deaths; for (const k of CAUSES) causes[k] = (causes[k] ?? 0) + w.stats.causes[k];
    const sc = initialStreet(); cheap(sc); const stc = new World(d, sc, s).runToEnd(); deathsCheap += stc.deaths; for (const k of CAUSES) causesC[k] = (causesC[k] ?? 0) + stc.causes[k];
  }
  const mixTotal = Object.values(day.mix).reduce((a, b) => a + b, 0);
  const mix = DRIVER_TYPES.map((t) => `${t.id} ${Math.round(((day.mix[t.id] ?? 0) / mixTotal) * 100)}%`).join(', ');
  const c = Object.entries(causes).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / RUNS).toFixed(1)}`).join(', ');
  console.log(`${day.name}: frogs ${day.frogs}, max deaths ${day.maxDeaths}, traffic x${day.traffic}`);
  console.log(`  mix: ${mix}`);
  console.log(`  vehicles/day ${(total / RUNS).toFixed(0)} (side-street turners ${(turners / RUNS).toFixed(0)}, right turns off Main ${(exits / RUNS).toFixed(0)}) ` + DRIVER_TYPES.map((t) => `${t.id}:${((counts[t.id] ?? 0) / RUNS).toFixed(0)}`).join(' '));
  const cc = Object.entries(causesC).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / RUNS).toFixed(1)}`).join(', ');
  console.log(`  untouched: ${(deaths / RUNS).toFixed(1)} deaths [${c}]`);
  console.log(`  cheap fixes: ${(deathsCheap / RUNS).toFixed(1)} deaths [${cc}]`);
}
