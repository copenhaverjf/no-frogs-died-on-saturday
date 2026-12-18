// Diagnostic: list every death in a build with the circumstances.
//   BUILD=win DAY=6 RUNS=3 npx tsx scripts/deaths.ts
import { initialStreet } from '../src/sim/street';
import { World } from '../src/sim/world';
import { variants } from './simulate';

const name = process.env.BUILD ?? 'win';
const day = Number(process.env.DAY ?? 6);
const runs = Number(process.env.RUNS ?? 3);
const build = variants.find(([n]) => n === name)![1];
const tally: Record<string, number> = {};
for (let seed = 1; seed <= runs; seed++) {
  const s = initialStreet(); build(s);
  const w = new World(day, s, seed) as any;
  const orig = w.kill.bind(w);
  w.kill = (f: any, vid: number, turner: boolean, ranRed: boolean) => {
    const car = w.cars.find((c: any) => c.id === vid);
    const t = w.turners.find((c: any) => c.id === vid);
    const v = car ?? t;
    const sig = f.crossing?.signal ? w.signals.find((q: any) => q.id === f.crossing.signal) : null;
    orig(f, vid, turner, ranRed);
    const veh = car ? `car ${car.type.id} lane${car.lane.index}${car.inTurnLane ? 'T' : ''} ${(car.speed / 1.833).toFixed(0)}mph turn:${car.turnStreet ?? '-'}${car.turnStreet ? car.turnDir : ''}` : `turner ${t.type.id} ${t.from}${t.turn} ${(t.speed / 1.833).toFixed(0)}mph`;
    const line = `${f.cause.padEnd(7)} ${f.type.id.padEnd(10)} ${f.state.padEnd(5)} x=${f.x.toFixed(0)} y=${f.y.toFixed(0)} @${f.crossing?.id} sig=${sig ? sig.phase + (f.startedOnWalk ? ' onWalk' : ' AGAINST') : '-'} wait=${f.waitTime.toFixed(1)} | ${veh}`;
    console.log(line);
    const k = `${f.cause} ${car ? 'car' : 'turner ' + t.from + t.turn} ${sig ? (f.startedOnWalk ? 'onWalk' : 'against') : 'nosig'}`;
    tally[k] = (tally[k] ?? 0) + 1;
  };
  w.runToEnd();
}
console.log(Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v}  ${k}`).join('\n'));
