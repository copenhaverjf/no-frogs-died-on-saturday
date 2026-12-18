import {
  BLOCK_SIDES,
  CAMERAS,
  CORNERS,
  CROSSINGS,
  HUMPS,
  PARKING_SPOTS,
  POLES,
  SIGNAL_SLOTS,
  SIDE_STREETS,
  STREET_CONTROL,
  type ParkingSpot
} from './geometry';

/** What the player has built. Everything here is permanent once bought. */
export interface StreetState {
  speedLimit: number; // mph
  paint: Record<string, number>; // crossing id -> 0 none, 0.5 faded, 1 fresh high-visibility
  lights: string[]; // pole ids with a working light
  daylight: string[]; // corner ids with parking removed
  yieldSigns: string[]; // crossing ids
  ntor: string[]; // side street ids
  curbCuts: string[]; // crossing ids (ramps at both ends)
  loading: string[]; // block side ids
  humps: string[]; // hump ids
  cameras: string[]; // speed camera ids
  bulbs: string[]; // crossing ids with curb extensions at both ends
  beacons: string[]; // crossing ids
  lpi: string[]; // side street ids
  signals: string[]; // signal slot ids, plus 'west' which starts signalized
  roadDiet: boolean;
}

export const initialStreet = (): StreetState => ({
  speedLimit: 40,
  paint: { 'west-w': 1, 'west-e': 1, 'center-w': 1, 'center-e': 1, 'east-w': 1, 'east-e': 1 },
  lights: ['n2', 's3'],
  daylight: [],
  yieldSigns: [],
  ntor: [],
  curbCuts: [],
  loading: [],
  humps: [],
  cameras: [],
  bulbs: [],
  beacons: [],
  lpi: [],
  signals: ['west'],
  roadDiet: false
});

export const cloneStreet = (s: StreetState): StreetState => JSON.parse(JSON.stringify(s));

export const paintLevel = (s: StreetState, crossingId: string) => s.paint[crossingId] ?? 0;

/** Signal that controls a crossing, if any. */
export const signalFor = (s: StreetState, crossingId: string): string | null => {
  const c = CROSSINGS.find((k) => k.id === crossingId);
  return c && s.signals.includes(c.street) ? c.street : null;
};

export const controlOf = (s: StreetState, streetId: string): 'signal' | 'stop' | 'yield' =>
  s.signals.includes(streetId) ? 'signal' : STREET_CONTROL[streetId] === 'signal' ? 'stop' : STREET_CONTROL[streetId];

/** Parking spots that are still allowed after daylighting, paint, bulb-outs and loading zones. */
export const allowedSpots = (s: StreetState): ParkingSpot[] =>
  PARKING_SPOTS.filter((p) => {
    for (const cid of s.daylight) {
      const c = CORNERS.find((k) => k.id === cid);
      if (c && c.side === p.side && p.x1 > c.x0 && p.x0 < c.x1) return false;
    }
    for (const cr of CROSSINGS) {
      const clear = s.bulbs.includes(cr.id) ? 14 : paintLevel(s, cr.id) >= 1 ? 7 : 0;
      if (clear && p.x1 > cr.x - clear && p.x0 < cr.x + clear) return false;
    }
    for (const id of s.loading) {
      const b = BLOCK_SIDES.find((k) => k.id === id)!;
      if (b.side === p.side && p.x1 > b.x0 && p.x0 < b.x1) return false;
    }
    return true;
  });

export type ItemId =
  | 'speed' | 'yield' | 'ntor' | 'paint' | 'daylight' | 'curbcut' | 'loading' | 'light'
  | 'lpi' | 'hump' | 'camera' | 'bulb' | 'beacon' | 'signal' | 'diet';

export interface Slot {
  id: string;
  label: string;
  x: number; // marker position for the UI
  y: number;
  w: number;
  h: number;
}

const crossingSlot = (c: (typeof CROSSINGS)[number]): Slot => ({ id: c.id, label: c.label, x: c.x - 5, y: 82, w: 10, h: 80 });

/** Spots the player can still build each item, given what's already there. */
export function openSlots(s: StreetState, item: ItemId): Slot[] {
  switch (item) {
    case 'speed':
      return s.speedLimit > 20 ? [{ id: 'road', label: 'Main St', x: 0, y: 94, w: 480, h: 56 }] : [];
    case 'diet':
      return s.roadDiet ? [] : [{ id: 'road', label: 'Main St', x: 0, y: 94, w: 480, h: 56 }];
    case 'paint':
      return CROSSINGS.filter((c) => paintLevel(s, c.id) < 1).map(crossingSlot);
    case 'yield':
      return CROSSINGS.filter((c) => !s.yieldSigns.includes(c.id) && !signalFor(s, c.id)).map(crossingSlot);
    case 'curbcut':
      return CROSSINGS.filter((c) => !s.curbCuts.includes(c.id)).map(crossingSlot);
    case 'bulb':
      return CROSSINGS.filter((c) => !s.bulbs.includes(c.id)).map(crossingSlot);
    case 'beacon':
      return CROSSINGS.filter((c) => paintLevel(s, c.id) >= 1 && !s.beacons.includes(c.id) && !signalFor(s, c.id)).map(crossingSlot);
    case 'daylight':
      return CORNERS.filter((c) => !s.daylight.includes(c.id)).map((c) => ({ id: c.id, label: 'corner', x: c.x0, y: c.my - 6, w: c.x1 - c.x0, h: 12 }));
    case 'light':
      return POLES.filter((p) => !s.lights.includes(p.id)).map((p) => ({ id: p.id, label: 'light pole', x: p.x - 6, y: p.y - 6, w: 12, h: 12 }));
    case 'loading':
      return BLOCK_SIDES.filter((b) => !s.loading.includes(b.id)).map((b) => ({ id: b.id, label: b.label, x: b.x0, y: b.side === 'N' ? 82 : 150, w: b.x1 - b.x0, h: 12 }));
    case 'hump':
      return HUMPS.filter((h) => !s.humps.includes(h.id)).map((h) => ({ id: h.id, label: 'speed hump', x: h.x - 4, y: 94, w: 8, h: 56 }));
    case 'camera':
      return CAMERAS.filter((k) => !s.cameras.includes(k.id)).map((k) => ({ id: k.id, label: k.label, x: k.x - 6, y: 116, w: 12, h: 12 }));
    case 'signal':
      return SIGNAL_SLOTS.filter((k) => !s.signals.includes(k.id)).map((k) => ({ id: k.id, label: k.label, x: k.x - 16, y: 82, w: 32, h: 80 }));
    case 'ntor':
    case 'lpi': {
      const have = item === 'ntor' ? s.ntor : s.lpi;
      return SIDE_STREETS.filter((st) => controlOf(s, st.id) === 'signal' && !have.includes(st.id)).map((st) => ({
        id: st.id,
        label: st.name,
        x: st.x0,
        y: 82,
        w: st.x1 - st.x0,
        h: 80
      }));
    }
  }
}

/** Apply a purchase to the street. Returns a short description. */
export function build(s: StreetState, item: ItemId, slotId: string): string {
  switch (item) {
    case 'speed':
      s.speedLimit -= 5;
      return `Speed limit is now ${s.speedLimit} mph.`;
    case 'diet':
      s.roadDiet = true;
      return 'Road diet: 2 travel lanes and a center turn lane.';
    case 'paint':
      s.paint[slotId] = 1;
      return 'Crosswalk painted.';
    case 'yield':
      s.yieldSigns.push(slotId);
      return 'Yield-to-frogs sign installed.';
    case 'curbcut':
      s.curbCuts.push(slotId);
      return 'Curb cuts poured at both ends.';
    case 'bulb':
      s.bulbs.push(slotId);
      return 'Curb extensions built at both ends.';
    case 'beacon':
      s.beacons.push(slotId);
      return 'Flashing beacon installed.';
    case 'daylight':
      s.daylight.push(slotId);
      return 'Corner daylighted: parking removed.';
    case 'light':
      s.lights.push(slotId);
      return 'New street light installed.';
    case 'loading':
      s.loading.push(slotId);
      return 'Loading zone marked.';
    case 'hump':
      s.humps.push(slotId);
      return 'Speed hump installed.';
    case 'camera':
      s.cameras.push(slotId);
      return 'Speed camera switched on.';
    case 'signal':
      s.signals.push(slotId);
      return 'Crossing signal installed.';
    case 'ntor':
      s.ntor.push(slotId);
      return 'No turn on red signs posted.';
    case 'lpi':
      s.lpi.push(slotId);
      return 'Frogs now get a head start at this signal.';
  }
}
