// Street layout for the two-block scene. All units are game pixels (480 x 270 world).
// 1 px is about 0.8 ft, so a 14 px lane is about 11 ft wide.

export const W = 480;
export const H = 270;
export const FT_PER_PX = 0.8;

/** Convert miles per hour to pixels per second. */
export const mphToPx = (mph: number) => (mph * 1.4667) / FT_PER_PX;

export const Y = {
  hudBottom: 14,
  nBldTop: 14,
  nSidewalk: 70, // top of north sidewalk
  nCurb: 82, // north curb line (sidewalk / parking)
  nPark: 82,
  roadTop: 94, // first travel lane starts here
  center: 122, // double yellow
  roadBottom: 150,
  sPark: 150,
  sCurb: 162,
  sSidewalk: 162,
  sBldBottom: 230,
  barTop: 230
};

export const SIDEWALK_WALK_Y = { N: 76, S: 168 };
export const CURB_WAIT_Y = { N: 81, S: 163 };
export const DOOR_Y = { N: 68, S: 176 };

export interface Lane {
  index: number;
  dir: 1 | -1; // +1 eastbound (moves right), -1 westbound
  y0: number;
  y1: number;
  cy: number;
  curb: boolean;
}

export const LANES: Lane[] = [
  { index: 0, dir: -1, y0: 94, y1: 108, cy: 101, curb: true },
  { index: 1, dir: -1, y0: 108, y1: 122, cy: 115, curb: false },
  { index: 2, dir: 1, y0: 122, y1: 136, cy: 129, curb: false },
  { index: 3, dir: 1, y0: 136, y1: 150, cy: 143, curb: true }
];

export interface SideStreet {
  id: string;
  name: string;
  x0: number;
  x1: number;
}

export const SIDE_STREETS: SideStreet[] = [
  { id: 'west', name: 'WEST AVE', x0: 44, x1: 76 },
  { id: 'center', name: 'CENTER ST', x0: 224, x1: 256 },
  { id: 'east', name: 'EAST AVE', x0: 404, x1: 436 }
];

export const inIntersection = (x: number, pad = 0) =>
  SIDE_STREETS.some((s) => x > s.x0 - pad && x < s.x1 + pad);

export type CrossingKind = 'leg' | 'mid' | 'jay';

export interface CrossingSlot {
  id: string;
  x: number;
  kind: CrossingKind;
  label: string;
  street?: string; // side street id for intersection legs
}

/** Places where a crosswalk can be painted. Intersection legs are legal crossings even unpainted. */
export const CROSSINGS: CrossingSlot[] = [
  { id: 'west-w', street: 'west', x: 38, kind: 'leg', label: 'West Ave, west side' },
  { id: 'west-e', street: 'west', x: 82, kind: 'leg', label: 'West Ave, east side' },
  { id: 'mid-1', x: 150, kind: 'mid', label: 'Mid-block by the bus stop' },
  { id: 'center-w', street: 'center', x: 218, kind: 'leg', label: 'Center St, west side' },
  { id: 'center-e', street: 'center', x: 262, kind: 'leg', label: 'Center St, east side' },
  { id: 'mid-2', x: 330, kind: 'mid', label: 'Mid-block by the diner' },
  { id: 'east-w', street: 'east', x: 398, kind: 'leg', label: 'East Ave, west side' },
  { id: 'east-e', street: 'east', x: 442, kind: 'leg', label: 'East Ave, east side' }
];

export interface Pole {
  id: string;
  x: number;
  y: number;
  side: 'N' | 'S';
}

export const LIGHT_RADIUS = 46;

export const POLES: Pole[] = [
  { id: 'n1', x: 100, y: 80, side: 'N' },
  { id: 'n2', x: 180, y: 80, side: 'N' },
  { id: 'n3', x: 300, y: 80, side: 'N' },
  { id: 'n4', x: 380, y: 80, side: 'N' },
  { id: 's1', x: 100, y: 164, side: 'S' },
  { id: 's2', x: 180, y: 164, side: 'S' },
  { id: 's3', x: 300, y: 164, side: 'S' },
  { id: 's4', x: 380, y: 164, side: 'S' }
];

export interface Corner {
  id: string;
  side: 'N' | 'S';
  /** Range of parking lane that daylighting clears. */
  x0: number;
  x1: number;
  /** Marker position for the UI. */
  mx: number;
  my: number;
}

const DAYLIGHT_LEN = 40;

export const CORNERS: Corner[] = SIDE_STREETS.flatMap((s) => [
  { id: `${s.id}-nw`, side: 'N' as const, x0: s.x0 - DAYLIGHT_LEN, x1: s.x0, mx: s.x0 - 14, my: 88 },
  { id: `${s.id}-ne`, side: 'N' as const, x0: s.x1, x1: s.x1 + DAYLIGHT_LEN, mx: s.x1 + 14, my: 88 },
  { id: `${s.id}-sw`, side: 'S' as const, x0: s.x0 - DAYLIGHT_LEN, x1: s.x0, mx: s.x0 - 14, my: 156 },
  { id: `${s.id}-se`, side: 'S' as const, x0: s.x1, x1: s.x1 + DAYLIGHT_LEN, mx: s.x1 + 14, my: 156 }
]);

export interface ParkingSpot {
  id: string;
  side: 'N' | 'S';
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Curbside parking runs right up to each corner (2 px from the side street). */
export const PARKING_SPOTS: ParkingSpot[] = (() => {
  const spots: ParkingSpot[] = [];
  const segments: [number, number][] = [
    [0, 44],
    [76, 224],
    [256, 404],
    [436, 480]
  ];
  for (const side of ['N', 'S'] as const) {
    const y0 = side === 'N' ? Y.nPark + 1 : Y.sPark + 1;
    for (const [a, b] of segments) {
      let x = a + 2;
      while (x + 18 <= b - 2) {
        spots.push({ id: `${side}${x}`, side, x0: x, x1: x + 18, y0, y1: y0 + 10 });
        x += 22;
      }
    }
  }
  return spots;
})();

export interface Place {
  id: string;
  name: string;
  side: 'N' | 'S';
  x: number;
  home: boolean;
  dayWeight: number;
  nightWeight: number;
  errand: string;
  color: string;
  w: number; // building width for drawing
}

export const PLACES: Place[] = [
  { id: 'apt-nw', name: 'Lily Apts', side: 'N', x: 20, home: true, dayWeight: 1, nightWeight: 1, errand: 'heading home', color: '#6b5b95', w: 40 },
  { id: 'grocery', name: 'Grocery', side: 'N', x: 120, home: false, dayWeight: 4, nightWeight: 1, errand: 'picking up groceries', color: '#3e8e7e', w: 56 },
  { id: 'pharmacy', name: 'Pharmacy', side: 'N', x: 188, home: false, dayWeight: 2, nightWeight: 0.3, errand: 'picking up a prescription', color: '#c94c4c', w: 40 },
  { id: 'yoga', name: 'Yoga', side: 'N', x: 292, home: false, dayWeight: 2, nightWeight: 1, errand: 'going to yoga', color: '#d6a2e8', w: 44 },
  { id: 'restaurant', name: 'Bistro', side: 'N', x: 362, home: false, dayWeight: 1.5, nightWeight: 3, errand: 'going to dinner', color: '#e3a33b', w: 56 },
  { id: 'apt-ne', name: 'Reed Apts', side: 'N', x: 460, home: true, dayWeight: 1, nightWeight: 1, errand: 'heading home', color: '#5b7db1', w: 40 },
  { id: 'apt-sw', name: 'Pond Apts', side: 'S', x: 20, home: true, dayWeight: 1, nightWeight: 1, errand: 'heading home', color: '#7a6a53', w: 40 },
  { id: 'bus', name: 'Bus stop', side: 'S', x: 140, home: true, dayWeight: 2, nightWeight: 1, errand: 'catching the bus', color: '#2f6690', w: 20 },
  { id: 'school', name: 'School', side: 'S', x: 192, home: false, dayWeight: 1.5, nightWeight: 0.2, errand: 'going to school pickup', color: '#b5651d', w: 48 },
  { id: 'diner', name: 'Diner', side: 'S', x: 300, home: false, dayWeight: 2, nightWeight: 1.5, errand: 'grabbing a bite at the diner', color: '#d1495b', w: 44 },
  { id: 'club', name: 'Club Croak', side: 'S', x: 362, home: false, dayWeight: 0.2, nightWeight: 4, errand: 'hitting the club', color: '#7b2cbf', w: 52 },
  { id: 'park', name: 'Park', side: 'S', x: 458, home: false, dayWeight: 2, nightWeight: 0.3, errand: 'walking in the park', color: '#2d6a4f', w: 44 }
];

/** How each side street meets Main St at the start of the week. */
export const STREET_CONTROL: Record<string, 'signal' | 'stop' | 'yield'> = {
  west: 'signal',
  center: 'stop',
  east: 'yield'
};

/** Waiting spots at the curb, and with a curb extension (bulb-out) built. */
export const BULB_WAIT_Y = { N: 93, S: 151 };
/** Where frogs end up when forced into the travel lane (no ramp, no sidewalk). */
export const ROAD_EDGE_Y = { N: 98, S: 146 };

export const HUMPS = [
  { id: 'h1', x: 112 },
  { id: 'h2', x: 192 },
  { id: 'h3', x: 292 },
  { id: 'h4', x: 372 }
];

export const BLOCK_SIDES = [
  { id: 'N1', side: 'N' as const, x0: 96, x1: 134, label: 'north side, by the grocery' },
  { id: 'N2', side: 'N' as const, x0: 344, x1: 382, label: 'north side, by the bistro' },
  { id: 'S1', side: 'S' as const, x0: 172, x1: 210, label: 'south side, by the school' },
  { id: 'S2', side: 'S' as const, x0: 268, x1: 306, label: 'south side, by the diner' }
];

/** Missing sidewalk at the start of the week: frogs walk at the edge of the travel lane here. */
export const SIDEWALK_GAPS: { id: string; side: 'N' | 'S'; x0: number; x1: number; label: string }[] = [];

/** Driveways are flush with the road: where wheelchairs get on and off without curb cuts. */
export const DRIVEWAYS = [20, 106, 198, 286, 380, 460];

/** Where a crossing signal can be built. Intersections become fully signalized. */
export const SIGNAL_SLOTS = [
  { id: 'mid-1', kind: 'ped' as const, x: 150, label: 'Mid-block by the bus stop' },
  { id: 'center', kind: 'int' as const, x: 240, label: 'Center St' },
  { id: 'mid-2', kind: 'ped' as const, x: 330, label: 'Mid-block by the diner' },
  { id: 'east', kind: 'int' as const, x: 420, label: 'East Ave' }
];

export const sideStreet = (id: string) => SIDE_STREETS.find((s) => s.id === id)!;
export const streetCenter = (id: string) => {
  const s = sideStreet(id);
  return (s.x0 + s.x1) / 2;
};
