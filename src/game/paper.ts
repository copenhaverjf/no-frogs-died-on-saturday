// The Lily Pad Ledger: the morning paper, written from yesterday's results and today's plans.
import { DAYS, IMPROVEMENTS } from '../sim/content';
import { CAUSE_TEXT, CAUSES, type DeathCause, type DeathRecord } from '../sim/world';
import type { Campaign } from './campaign';

export interface Obituary {
  name: string;
  age: number;
  line: string;
  detail: string;
  cause: string;
  fix: string;
}

export interface Paper {
  edition: string;
  headline: string;
  subhead: string;
  traffic: string;
  cityHall: string;
  events: string;
  goal: string;
  obits: Obituary[];
  obitNote: string;
}

const pick = <T>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

const WHO: Record<string, string> = {
  commuter: 'a commuter',
  kid: 'a kid',
  class: 'a kid on a field trip',
  elderly: 'a retiree',
  phone: 'a frog glued to their phone',
  nightout: 'a night owl',
  wheelchair: 'a wheelchair user',
  stroller: 'a parent pushing a stroller'
};

function obituary(d: DeathRecord): Obituary {
  const hour = Math.floor(d.hour);
  const h12 = ((hour + 11) % 12) + 1;
  const when = `${h12} ${hour < 12 ? 'am' : 'pm'}`;
  const first = d.name.split(' ')[0];
  return {
    name: d.name,
    age: d.age,
    line: `${first}, ${WHO[d.typeId] ?? 'a frog'}, was ${d.errand} when hit ${d.where} around ${when}.`,
    detail: `${first} ${d.detail}.`,
    cause: CAUSE_TEXT[d.cause].short,
    fix: CAUSE_TEXT[d.cause].fix
  };
}

export function writePaper(c: Campaign): Paper {
  const day = c.day;
  const last = c.lastResult;
  const seed = c.seed + c.dayIndex * 13;
  const ev = day.events[0];
  const goal = `Today's goal: no more than ${plural(day.maxDeaths, 'splat')} among ${day.frogs} frogs.`;
  const eventsTxt =
    `${day.event}\n\n` +
    (ev ? `Expect about ${ev.count} extra frogs for the ${ev.name.toLowerCase()}, ${ev.start} to ${ev.end}. ${ev.hint}\n\n` : '') +
    `Forecast: ${day.frogs} frogs out today${last ? `, up from ${last.stats.frogs} yesterday` : ''}. Sunset around 7:30 pm.`;

  if (!last) {
    // Sunday: the first edition
    return {
      edition: 'SUNDAY EDITION',
      headline: 'CITY HIRES NEW CITY MANAGER',
      subhead: 'Mayor gives newcomer one week to fix Main St: "I want to read that no frogs died on Saturday."',
      traffic:
        'Main St is four lanes wide with a 40 mph limit. Only 2 of 8 street lights work. Frogs can only cross at the intersections, and every one has crosswalks.\n\n' +
        'Parked cars line the curb right up to every corner, and there are no curb cuts anywhere.',
      cityHall:
        'West Ave has a traffic light. Center St has stop signs and East Ave has none.\n\n' +
        'Council budget: $15,000 to start, with more each day the city manager hits the target.',
      events: eventsTxt,
      goal,
      obits: [],
      obitNote: 'No obituaries today. Let\'s keep it that way.'
    };
  }

  const st = last.stats;
  const yName = DAYS[last.dayIndex].name;
  const causes = CAUSES.filter((k) => st.causes[k] > 0).sort((a, b) => st.causes[b] - st.causes[a]);
  const top: DeathCause | undefined = causes[0];

  // Front page
  let headline: string;
  if (st.deaths === 0) headline = `NO FROGS DIED ON ${yName.toUpperCase()}!`;
  else if (last.goalMet) headline = pick([`${st.deaths} SPLATS, BUT CITY MANAGER HITS TARGET`, `MAIN ST IMPROVES: ${st.deaths} LOST ${yName.toUpperCase()}`], seed);
  else headline = pick([`MAIN ST CLAIMS ${st.deaths}; COUNCIL WARNS CITY MANAGER`, `${st.deaths} FROGS LOST ON ${yName.toUpperCase()}`], seed);
  const subhead =
    c.misses === 1
      ? 'Council cut yesterday\'s pay in half. "One more bad day and we find a new city manager."'
      : `${st.saved} of ${st.frogs} frogs made it through ${yName}. ${plural(st.closeCalls, 'close call')} reported.`;

  // Traffic
  const where = new Map<string, number>();
  for (const d of st.deathSpots) where.set(d.where, (where.get(d.where) ?? 0) + 1);
  const spots = [...where.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  const tr: string[] = [];
  if (top) tr.push(`Leading cause of splats: ${CAUSE_TEXT[top].short.toLowerCase()} (${st.causes[top]}).`);
  if (spots.length) tr.push(`Worst spot: ${spots[0][0]} (${spots[0][1]}).`);
  if (st.doubleParked > 0) tr.push(`Delivery trucks double-parked ${plural(st.doubleParked, 'time')}, blocking a lane.`);
  if (st.redRunners > 0) tr.push(`${plural(st.redRunners, 'driver')} ran a red light.`);
  if (st.rolledInRoad > 0) tr.push(`No curb cuts: wheelchairs and strollers bumped off the curb into traffic ${plural(st.rolledInRoad, 'time')}.`);
  if (c.street.speedLimit >= 35) tr.push(`Radar clocked speeders at ${c.street.speedLimit + 12} mph.`);
  const traffic = tr.slice(0, 4).join('\n\n');

  // City Hall: reactions to what was built, plus politics
  const ch: string[] = [];
  const b = new Set(last.bought);
  if (b.has('diet')) ch.push('Commuters fume over the road diet. Shop owners say business is up.');
  if (b.has('hump')) ch.push('A sports-car owner calls the new speed humps "an outrage."');
  if (b.has('camera')) ch.push('Speeding tickets pour in. A councilmember calls the cameras "a cash grab"; parents call them overdue.');
  if (b.has('speed')) ch.push(`Some drivers grumble about the new ${c.street.speedLimit} mph limit.`);
  if (b.has('signal')) ch.push('Council member: "Finally, a light where frogs actually cross."');
  if (b.has('daylight')) ch.push('Drivers miss corner parking. A crossing guard says she can finally see.');
  if (b.has('light')) ch.push('Night-shift frogs thank the city for the new street lights.');
  if (b.has('curbcut')) ch.push('Disability advocates praise the new curb cuts: "About time."');
  if (b.has('paint') || b.has('beacon') || b.has('yield')) ch.push('Fresh crosswalk paint and signs draw praise from parents.');
  if (b.has('loading')) ch.push('Delivery drivers say the new loading zone saves them time.');
  if (b.has('bulb')) ch.push('Curb extensions get mixed reviews from drivers, raves from walkers.');
  if (b.has('ntor') || b.has('lpi')) ch.push('Signal changes slow some turns. Fewer close calls at the corner.');
  if (last.bought.length === 0) ch.push('Council asks why the city manager built nothing yesterday.');
  if (!last.goalMet) ch.push(`Mayor "deeply concerned" after ${st.deaths} splats.`);
  else if (st.deaths === 0) ch.push('Mayor: "This is what a safe street looks like."');
  const spent = last.bought.reduce((n, id) => n + (IMPROVEMENTS.find((i) => i.id === id)?.cost ?? 0), 0);
  ch.push(`Budget office: $${spent.toLocaleString('en-US')} spent yesterday, $${c.money.toLocaleString('en-US')} available today.`);
  const cityHall = ch.slice(0, 4).join('\n\n');

  const obits = st.deathSpots.map(obituary);
  return {
    edition: `${day.name.toUpperCase()} EDITION`,
    headline,
    subhead,
    traffic: traffic || 'A quiet day on Main St.',
    cityHall,
    events: eventsTxt,
    goal,
    obits,
    obitNote: obits.length ? '' : 'No obituaries today!'
  };
}
