// Plays whole weeks headless with a fixed buying plan, using the real budget, goals and payouts.
// Shows whether a sensible player can afford the winning street by Saturday and how often Saturday is perfect.
//   RUNS=10 npx tsx scripts/campaign.ts            PLAN=lean RUNS=10 npx tsx scripts/campaign.ts
import { DAYS } from '../src/sim/content';
import { CORNERS, POLES } from '../src/sim/geometry';
import { Campaign } from '../src/game/campaign';
import { openSlots, type ItemId } from '../src/sim/street';
import { World } from '../src/sim/world';

type Step = [ItemId, string?];

const repeat = (item: ItemId, n: number): Step[] => Array.from({ length: n }, () => [item] as Step);
const each = (item: ItemId, ids: string[]): Step[] => ids.map((id) => [item, id] as Step);
const legs = (street: string): string[] => [`${street}-w`, `${street}-e`];

/** Buying plans: bought strictly in order, saving up when the next item is too expensive. */
const PLANS: Record<string, Step[]> = {
  // Slow traffic, prepare for each day's event, then the road diet and curb extensions everywhere.
  core: [
    ...repeat('speed', 3),
    ...each('camera', ['cam-w', 'cam-e']),
    ...each('curbcut', ['west-w', 'west-e', 'east-e', 'east-w']), // Tuesday: farmers market
    ...each('bulb', legs('center')), // Wednesday: field trip at Center St
    ['diet'],
    ...each('bulb', [...legs('east'), ...legs('west')]),
    ...each('curbcut', legs('center')),
    ...each('signal', ['center', 'east']),
    ...each('lpi', ['west', 'center', 'east']),
    ...each('light', POLES.map((p) => p.id).filter((id) => id !== 'n2' && id !== 's3')),
    ...each('daylight', CORNERS.map((c) => c.id))
  ],
  // Cheap fixes first: speed, lights, daylighting, then the big items.
  cheapFirst: [
    ...repeat('speed', 3),
    ...each('light', POLES.map((p) => p.id).filter((id) => id !== 'n2' && id !== 's3')),
    ...each('daylight', CORNERS.map((c) => c.id)),
    ...each('curbcut', [...legs('center'), ...legs('west'), ...legs('east')]),
    ['diet'],
    ...each('camera', ['cam-w', 'cam-e']),
    ...each('bulb', [...legs('center'), ...legs('west'), ...legs('east')]),
    ...each('signal', ['center', 'east']),
    ...each('lpi', ['west', 'center', 'east'])
  ]
};

const RUNS = Number(process.env.RUNS ?? 10);
const plan = PLANS[process.env.PLAN ?? 'core'];
let perfect = 0, finished = 0;
const missesByDay = DAYS.map(() => 0);
const deathsByDay = DAYS.map(() => 0);
const moneyByDay = DAYS.map(() => 0);
const spentByDay = DAYS.map(() => 0);
for (let seed = 1; seed <= RUNS; seed++) {
  const c = new Campaign(seed * 1000 + 7);
  let next = 0;
  const log: string[] = [];
  while (!c.over) {
    const d = c.dayIndex;
    moneyByDay[d] += c.money;
    const before = c.money;
    while (next < plan.length) {
      const [item, slot] = plan[next];
      const slots = openSlots(c.street, item);
      const target = slot ?? slots[0]?.id;
      if (!target || !slots.some((s) => s.id === target)) { next++; continue; } // already built or not possible
      if (!c.canAfford(item)) break;
      c.buy(item, target);
      next++;
    }
    spentByDay[d] += before - c.money;
    const stats = new World(d, c.snapshotStreet(), c.seed).runToEnd();
    const r = c.score(stats);
    deathsByDay[d] += stats.deaths;
    if (!r.goalMet) missesByDay[d]++;
    log.push(`${DAYS[d].short} ${String(stats.deaths).padStart(2)}/${DAYS[d].maxDeaths}${r.goalMet ? ' ' : '!'} $${Math.round(before / 1000)}K`);
    c.advance(r);
  }
  const last = c.results[c.results.length - 1];
  if (last.dayIndex === DAYS.length - 1) finished++;
  if (c.won) perfect++;
  console.log(`seed ${String(seed).padStart(2)}: ${log.join('  ')}  ${c.won ? 'PERFECT SATURDAY' : c.misses >= 2 ? 'FIRED' : 'finished'}  (plan step ${next}/${plan.length})`);
}
console.log(`\nPlan ${process.env.PLAN ?? 'core'}: reached Saturday ${finished}/${RUNS}, perfect Saturday ${perfect}/${RUNS}`);
for (let d = 0; d < DAYS.length; d++) {
  console.log(`  ${DAYS[d].short}: avg deaths ${(deathsByDay[d] / RUNS).toFixed(1).padStart(4)} (max ${DAYS[d].maxDeaths})  missed ${missesByDay[d]}  money at dawn $${Math.round(moneyByDay[d] / RUNS / 1000)}K  spent $${Math.round(spentByDay[d] / RUNS / 1000)}K`);
}
