// Diagnostic: how well traffic flows, and how long frogs get stuck.
//   BUILD=core DAYS=1,6 RUNS=3 npx tsx scripts/traffic.ts
// For cars: time spent stopped, the longest single stop, and what the car at the head of each stopped queue is waiting for.
// For frogs: how long they wait at the curb or at a side-street mouth, and what is in their way.
import { DAYS } from '../src/sim/content';
import { initialStreet } from '../src/sim/street';
import { TICK, World, type Car } from '../src/sim/world';
import { variants } from './simulate';

const name = process.env.BUILD ?? 'baseline';
const days = (process.env.DAYS ?? '1,6').split(',').map(Number);
const runs = Number(process.env.RUNS ?? 3);
const build = variants.find(([n]) => n === name)![1];

const pct = (xs: number[], p: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] : 0);
const fmt = (o: Record<string, number>, scale = 1) =>
  Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v * scale).toFixed(0)}`).join(', ');

for (const day of days) {
  const headReason: Record<string, number> = {}; // car-seconds stopped at the head of a queue, by reason
  const queuedSecs = { head: 0, queued: 0 };
  const longestStops: number[] = [];
  const stuck30: Record<string, number> = {}; // cars stopped 30 s or more in one go, by head reason at the time
  const frogWaits: number[] = [];
  const frogBlock: Record<string, number> = {}; // frog-seconds waiting, by what is in the way
  const mouthWaits: number[] = [];
  let cars = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const s = initialStreet(); build(s);
    const w = new World(day, s, seed) as any;
    const stopStart = new Map<number, number>();
    const stopReason = new Map<number, string>();
    const seen = new Set<number>();
    const waitStart = new Map<number, number>();
    const mouthMax = new Map<number, number>();

    const leaderOf = (c: Car): Car | null => {
      let best: Car | null = null, gap = Infinity;
      for (const o of w.cars as Car[]) {
        if (o === c || o.gone || o.lane !== c.lane || o.offLane || o.inTurnLane !== c.inTurnLane) continue;
        const g = (o.x - o.lane.dir * o.len - c.x) * c.lane.dir;
        if (g >= -1 && g < gap) { gap = g; best = o; }
      }
      return best && gap < 30 ? best : null;
    };
    const reasonOf = (c: Car): string => c.holdReason || 'just spawned';

    while (!w.done) {
      w.step();
      // A car that turned off Main St ends its stop by leaving.
      for (const [id, t0] of stopStart) {
        const c = (w.cars as Car[]).find((k) => k.id === id);
        if (!c || c.gone) { longestStops.push(w.t - t0); stopStart.delete(id); }
      }
      for (const c of w.cars as Car[]) {
        if (c.gone) continue;
        if (!seen.has(c.id)) { seen.add(c.id); cars++; }
        if (c.x < -20 || c.x > 500) continue; // only count the visible street
        if (c.speed < 0.5 && !(c.parked && c.offLane)) {
          if (!stopStart.has(c.id)) stopStart.set(c.id, w.t);
          // Walk to the head of this queue
          let head = c, n = 0;
          for (let l = leaderOf(head); l && l.speed < 0.5 && n < 30; l = leaderOf(head), n++) head = l;
          const r = reasonOf(head);
          stopReason.set(c.id, r);
          if (head === c) { headReason[r] = (headReason[r] ?? 0) + TICK; queuedSecs.head += TICK; }
          else queuedSecs.queued += TICK;
        } else if (stopStart.has(c.id)) {
          const len = w.t - stopStart.get(c.id)!;
          longestStops.push(len);
          if (len >= 30) { const r = stopReason.get(c.id)!; stuck30[r] = (stuck30[r] ?? 0) + 1; }
          stopStart.delete(c.id);
        }
      }
      for (const f of w.frogs) {
        if (f.state === 'wait') {
          if (!waitStart.has(f.id)) waitStart.set(f.id, w.t);
          // What is in the way of this frog?
          const x = f.crossing.x;
          let why = f.crossing.signal ? 'waiting for walk signal' : 'no safe gap';
          for (const c of w.cars as Car[]) {
            if (c.gone || c.offLane) continue;
            const along = (x - c.x) * c.lane.dir;
            const rear = (x - (c.x - c.lane.dir * c.len)) * c.lane.dir;
            if (along < 4 && rear > -4 && c.speed < 0.5) {
              why = 'stopped car blocking crosswalk';
              break;
            }
          }
          frogBlock[why] = (frogBlock[why] ?? 0) + TICK;
        } else if (waitStart.has(f.id)) {
          frogWaits.push(w.t - waitStart.get(f.id)!);
          waitStart.delete(f.id);
        }
        if (f.mouthWait > 0) mouthMax.set(f.id, Math.max(mouthMax.get(f.id) ?? 0, f.mouthWait));
      }
    }
    for (const [, t0] of stopStart) longestStops.push(w.t - t0);
    for (const [, t0] of waitStart) frogWaits.push(w.t - t0);
    mouthWaits.push(...mouthMax.values());
  }
  console.log(`\n${DAYS[day].name}, build "${name}", ${runs} runs, ${(cars / runs).toFixed(0)} cars/day`);
  console.log(`  car stops (s): median ${pct(longestStops, 0.5).toFixed(1)}  90% ${pct(longestStops, 0.9).toFixed(1)}  99% ${pct(longestStops, 0.99).toFixed(1)}  max ${pct(longestStops, 1).toFixed(1)}  stops of 30 s+: ${longestStops.filter((x) => x >= 30).length / runs} per day`);
  console.log(`  car-seconds stopped per day: at head of queue ${(queuedSecs.head / runs).toFixed(0)}, queued behind ${(queuedSecs.queued / runs).toFixed(0)}`);
  console.log(`  head of queue waiting for: ${fmt(headReason, 1 / runs)}`);
  console.log(`  stops of 30 s+ caused by: ${fmt(stuck30, 1 / runs)}`);
  console.log(`  frog curb waits (s): median ${pct(frogWaits, 0.5).toFixed(1)}  90% ${pct(frogWaits, 0.9).toFixed(1)}  99% ${pct(frogWaits, 0.99).toFixed(1)}  max ${pct(frogWaits, 1).toFixed(1)}  waits of 30 s+: ${frogWaits.filter((x) => x >= 30).length / runs} per day`);
  console.log(`  frog-seconds waiting, by what is in the way: ${fmt(frogBlock, 1 / runs)}`);
  console.log(`  frogs held at a side-street mouth (s): 90% ${pct(mouthWaits, 0.9).toFixed(1)}  max ${pct(mouthWaits, 1).toFixed(1)}`);
}
