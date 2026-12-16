import frogTypesJson from '../data/frogTypes.json';
import driverTypesJson from '../data/driverTypes.json';
import daysJson from '../data/days.json';
import improvementsJson from '../data/improvements.json';
import type { ItemId } from './street';

export interface FrogType {
  id: string;
  label: string;
  speed: number; // px per second
  jayPenalty: number; // how far (px) the frog will detour to use a crossing
  margin: number; // seconds of safety the frog wants in a gap
  impatience: number; // margin lost per second of waiting
  attention: number; // chance the frog checks every lane
  visibility: number; // multiplies how far away drivers can see it
  weight: number;
  color: string;
  night: boolean;
  needsRamp: boolean;
  signalPatience: number; // seconds a frog will wait for a walk signal before going anyway
  age: [number, number];
  details: string[];
}

export interface DriverType {
  id: string;
  label: string;
  speedOffset: number; // mph over the limit
  ignoresSigns: boolean;
  reaction: number; // seconds
  yield: number; // multiplier on yielding to waiting frogs
  eyesDown: number; // share of time looking at a phone
  length: number;
  color: string;
}

export interface DayEvent {
  name: string;
  count: number;
  types: string[];
  from: string[];
  to: string[];
  start: string; // "HH:MM"
  end: string;
  dwell?: number; // minutes
}

export interface DayDef {
  name: string;
  short: string;
  frogs: number;
  mustSave: number;
  maxDeaths: number;
  traffic: number;
  event: string;
  mix: Record<string, number>;
  events: DayEvent[];
}

export interface ImprovementDef {
  id: ItemId;
  label: string;
  short: string;
  cost: number;
  where: string;
  help: string;
  needs?: 'diet' | 'paint';
}

export const FROG_TYPES = frogTypesJson as FrogType[];
export const DRIVER_TYPES = driverTypesJson as DriverType[];
export const DAYS = daysJson as DayDef[];
export const IMPROVEMENTS = improvementsJson as ImprovementDef[];

export const FIRST_NAMES = [
  'Gloria', 'Ribbit', 'Hopkins', 'Lily', 'Croaky', 'Tad', 'Fern', 'Moss', 'Basil', 'Pip', 'Olive', 'Jumpy',
  'Wendell', 'Marsha', 'Toad', 'Polly', 'Kermina', 'Greta', 'Hector', 'Juniper', 'Lou', 'Mabel', 'Ned', 'Opal',
  'Percy', 'Quincy', 'Rosa', 'Sal', 'Tilly', 'Ursula', 'Vic', 'Winnie', 'Xavi', 'Yara', 'Zed', 'Bea', 'Cecil',
  'Dot', 'Edgar', 'Flo', 'Gus', 'Hattie', 'Iggy', 'Jo', 'Kip', 'Lenny', 'Midge', 'Norm'
];
export const LAST_NAMES = [
  'Pondsworth', 'Lilypad', 'McHop', 'Greenleaf', 'Marsh', 'Bogsley', 'Reed', 'Croakley', 'Puddle', 'Tadpole',
  'Fenwick', 'Mudd', 'Waterson', 'Hopper', 'Leapman', 'Springer'
];
