import { DAYS, IMPROVEMENTS } from '../sim/content';
import { build, cloneStreet, initialStreet, openSlots, type ItemId, type StreetState } from '../sim/street';
import type { DayStats } from '../sim/world';

export const START_MONEY = 15000;

/** Base payout grows each day to reward investing early. */
export const basePayout = (dayIndex: number) => 10000 + 2000 * dayIndex;
export const PER_FROG = 250;

export interface DayResult {
  dayIndex: number;
  stats: DayStats;
  goalMet: boolean;
  payout: number;
  halved: boolean;
  bought: ItemId[]; // what was built before this day
}

export class Campaign {
  dayIndex = 0;
  money = START_MONEY;
  street: StreetState = initialStreet();
  misses = 0;
  totalSaved = 0;
  seed: number;
  results: DayResult[] = [];
  boughtToday: ItemId[] = [];
  over = false;
  won = false;

  constructor(seed = Math.floor(Math.random() * 1e6)) {
    this.seed = seed;
  }

  get day() {
    return DAYS[this.dayIndex];
  }

  get lastResult(): DayResult | null {
    return this.results[this.results.length - 1] ?? null;
  }

  cost(id: ItemId) {
    return IMPROVEMENTS.find((i) => i.id === id)!.cost;
  }

  canAfford(id: ItemId) {
    return this.money >= this.cost(id);
  }

  /** Why an item can't be bought right now, or null if it can. */
  blocker(id: ItemId): string | null {
    const def = IMPROVEMENTS.find((i) => i.id === id)!;
    if (openSlots(this.street, id).length === 0) {
      if (def.needs === 'diet' && !this.street.roadDiet) return 'NEEDS ROAD DIET';
      if (def.needs === 'paint') return 'NEEDS CROSSWALK';
      if (id === 'ntor' || id === 'lpi') return 'NEEDS SIGNAL';
      if (id === 'speed') return 'AT 20 MPH';
      return 'ALL BUILT';
    }
    if (!this.canAfford(id)) return 'NOT ENOUGH $';
    return null;
  }

  buy(id: ItemId, slotId: string): string | null {
    if (this.blocker(id)) return null;
    if (!openSlots(this.street, id).some((s) => s.id === slotId)) return null;
    this.money -= this.cost(id);
    this.boughtToday.push(id);
    return build(this.street, id, slotId);
  }

  /** Work out the result of a finished day (does not apply it). */
  score(stats: DayStats): DayResult {
    const goalMet = stats.deaths <= this.day.maxDeaths;
    const full = basePayout(this.dayIndex) + PER_FROG * stats.saved;
    const halved = !goalMet && this.misses === 0;
    const payout = goalMet ? full : halved ? Math.round(full / 2) : 0;
    return { dayIndex: this.dayIndex, stats, goalMet, payout, halved, bought: [...this.boughtToday] };
  }

  /** Bank the day and move to the next one. */
  advance(result: DayResult) {
    this.results.push(result);
    this.boughtToday = [];
    this.totalSaved += result.stats.saved;
    if (!result.goalMet) this.misses++;
    if (this.misses >= 2) {
      this.over = true;
      return;
    }
    if (this.dayIndex === DAYS.length - 1) {
      this.over = true;
      this.won = result.goalMet && result.stats.deaths === 0;
      return;
    }
    this.money += result.payout;
    this.dayIndex++;
  }

  snapshotStreet() {
    return cloneStreet(this.street);
  }
}
