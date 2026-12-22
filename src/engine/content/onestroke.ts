/**
 * W8 — drawings and town maps for `wing.onestroke` (all original).
 *
 * Drawings: points in a 100 × 100 box and the lines between them. Every
 * place where lines meet is a point (the house's diagonals meet at its
 * centre point), so a drawing is exactly the graph it shows.
 *
 * Town maps: land regions drawn in a 300 × 200 box, and for each pair of
 * regions that face each other across water, the slots where a bridge can
 * be built (the two ends of each bridge).
 */
export interface Figure {
  id: string;
  /** What the drawing is called in the text ("a house"). */
  name: string;
  points: [number, number][];
  lines: [number, number][];
}

const P = (pts: string): [number, number][] => pts.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
const L = (s: string): [number, number][] => s.split(' ').map((p) => p.split('-').map(Number) as [number, number]);

/** Points of a regular star outline: outer and inner corners in turn. */
function starPoints(): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? 44 : 19;
    const a = ((-90 + k * 36) * Math.PI) / 180;
    out.push([Math.round((50 + r * Math.cos(a)) * 10) / 10, Math.round((54 + r * Math.sin(a)) * 10) / 10]);
  }
  return out;
}

export const FIGURES: readonly Figure[] = [
  // the square's diagonals meet at the centre point (5)
  { id: 'house', name: 'a house', points: P('20,88 80,88 80,45 20,45 50,12 50,66.5'), lines: L('0-1 1-2 2-3 3-0 0-5 5-2 1-5 5-3 3-4 4-2') },
  { id: 'envelope', name: 'a closed envelope', points: P('15,80 85,80 85,25 15,25 50,52.5'), lines: L('0-1 1-2 2-3 3-0 0-4 1-4 2-4 3-4') },
  { id: 'open-envelope', name: 'an open envelope', points: P('15,88 85,88 85,42 15,42 50,65 50,8'), lines: L('0-1 1-2 2-3 3-0 0-4 1-4 2-4 3-4 3-5 5-2') },
  { id: 'star', name: 'a star', points: starPoints(), lines: L('0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 9-0') },
  { id: 'triangles', name: 'a triangle cut into four', points: P('50,10 10,85 90,85 30,47.5 70,47.5 50,85'), lines: L('0-3 3-1 1-5 5-2 2-4 4-0 3-4 4-5 5-3') },
  { id: 'square-diagonal', name: 'a square with one diagonal', points: P('20,80 80,80 80,20 20,20'), lines: L('0-1 1-2 2-3 3-0 0-2') },
  { id: 'bow-tie', name: 'a bow tie', points: P('10,20 10,80 50,50 90,20 90,80'), lines: L('0-1 0-2 1-2 2-3 2-4 3-4') },
  { id: 'arrow', name: 'an arrow', points: P('8,50 62,50 92,50 62,22 62,78'), lines: L('0-1 3-1 1-4 3-2 2-4') },
  { id: 'window', name: 'a window', points: P('15,15 50,15 85,15 85,50 85,85 50,85 15,85 15,50 50,50'), lines: L('0-1 1-2 2-3 3-4 4-5 5-6 6-7 7-0 1-8 3-8 5-8 7-8') },
  { id: 'domino', name: 'two squares side by side', points: P('10,30 50,30 90,30 10,70 50,70 90,70'), lines: L('0-1 1-2 3-4 4-5 0-3 1-4 2-5') },
  { id: 'three-squares', name: 'three squares in a row', points: P('5,35 35,35 65,35 95,35 5,65 35,65 65,65 95,65'), lines: L('0-1 1-2 2-3 4-5 5-6 6-7 0-4 1-5 2-6 3-7') },
  { id: 'flag', name: 'a triangle with a tail', points: P('30,20 10,70 50,70 90,70'), lines: L('0-1 1-2 2-0 2-3') },
  { id: 'wheel', name: 'a wheel with six spokes', points: P('50,10 85,30 85,70 50,90 15,70 15,30 50,50'), lines: L('0-1 1-2 2-3 3-4 4-5 5-0 0-6 1-6 2-6 3-6 4-6 5-6') },
  { id: 'boat', name: 'a sailing boat', points: P('10,62 45,62 75,62 92,62 22,85 80,85 45,10'), lines: L('0-1 1-2 2-3 3-5 5-4 4-0 1-6 6-2') },
  { id: 'kite', name: 'a kite', points: P('50,8 20,40 50,92 80,40'), lines: L('0-1 1-2 2-3 3-0 0-2') },
  { id: 'crossed-diamond', name: 'a diamond with both diagonals', points: P('50,8 92,50 50,92 8,50 50,50'), lines: L('0-1 1-2 2-3 3-0 0-4 1-4 2-4 3-4') },
  { id: 'fish', name: 'a fish', points: P('8,50 35,25 62,50 35,75 92,22 92,78'), lines: L('0-1 1-2 2-3 3-0 2-4 4-5 5-2') },
  { id: 'tent', name: 'a tent', points: P('50,12 10,85 50,85 90,85'), lines: L('0-1 1-2 2-3 3-0 0-2') },
  { id: 'fan', name: 'a pentagon with two diagonals', points: P('50,8 92,40 76,90 24,90 8,40'), lines: L('0-1 1-2 2-3 3-4 4-0 0-2 0-3') },
  { id: 'ladder', name: 'a ladder', points: P('30,10 30,50 30,90 70,10 70,50 70,90'), lines: L('0-1 1-2 3-4 4-5 0-3 1-4 2-5') },
];

// ---------- town maps ----------

export type MapLayout = 'one-island' | 'lake' | 'two-islands' | 'chain';

export interface Region {
  name: string;
  /** Where the region's letter sits. */
  label: [number, number];
}

export interface MapSpec {
  regions: Region[];
  /** Land shapes (SVG path data) in drawing order; water is everything else. */
  land: string[];
  /** Water drawn over the land (the lake). */
  water?: string;
  /** For each pair "a-b": the bridge slots, as [x1, y1, x2, y2] (end on a, end on b). */
  slots: Record<string, [number, number, number, number][]>;
}

const ellipse = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

export const MAPS: Record<MapLayout, MapSpec> = {
  'one-island': {
    regions: [
      { name: 'the north bank', label: [150, 26] },
      { name: 'the south bank', label: [150, 176] },
      { name: 'the island', label: [150, 100] },
    ],
    land: ['M0 0H300V55Q150 62 0 55Z', 'M0 145Q150 138 300 145V200H0Z', ellipse(150, 100, 62, 26)],
    slots: {
      '0-2': [
        [118, 57, 118, 80],
        [150, 58, 150, 74],
        [182, 57, 182, 80],
      ],
      '1-2': [
        [118, 143, 118, 120],
        [150, 142, 150, 126],
        [182, 143, 182, 120],
      ],
      '0-1': [
        [40, 56, 40, 144],
        [262, 56, 262, 144],
      ],
    },
  },
  lake: {
    regions: [
      { name: 'the shore', label: [150, 12] },
      { name: 'the west island', label: [100, 100] },
      { name: 'the east island', label: [205, 100] },
    ],
    land: ['M0 0H300V200H0Z', ellipse(100, 100, 38, 30), ellipse(205, 100, 38, 30)],
    water: ellipse(150, 100, 136, 80),
    slots: {
      '0-1': [
        [8, 100, 62, 100],
        [100, 20, 100, 70],
        [100, 180, 100, 130],
      ],
      '0-2': [
        [292, 100, 243, 100],
        [205, 20, 205, 70],
        [205, 180, 205, 130],
      ],
      '1-2': [
        [137, 92, 168, 92],
        [137, 108, 168, 108],
      ],
    },
  },
  'two-islands': {
    regions: [
      { name: 'the north bank', label: [150, 24] },
      { name: 'the south bank', label: [150, 178] },
      { name: 'the west island', label: [95, 100] },
      { name: 'the east island', label: [225, 100] },
    ],
    land: ['M0 0H300V50Q150 56 0 50Z', 'M0 150Q150 144 300 150V200H0Z', ellipse(95, 100, 55, 28), ellipse(225, 100, 45, 26)],
    slots: {
      '0-2': [
        [68, 51, 68, 79],
        [95, 52, 95, 72],
        [122, 52, 122, 79],
      ],
      '1-2': [
        [68, 149, 68, 121],
        [95, 148, 95, 128],
        [122, 148, 122, 121],
      ],
      '0-3': [
        [205, 52, 205, 77],
        [235, 52, 235, 75],
      ],
      '1-3': [
        [205, 148, 205, 123],
        [235, 148, 235, 125],
      ],
      '2-3': [
        [149, 93, 181, 93],
        [149, 107, 181, 107],
      ],
    },
  },
  chain: {
    regions: [
      { name: 'the north bank', label: [150, 24] },
      { name: 'the south bank', label: [150, 178] },
      { name: 'the west island', label: [60, 100] },
      { name: 'the middle island', label: [150, 100] },
      { name: 'the east island', label: [240, 100] },
    ],
    land: ['M0 0H300V50Q150 56 0 50Z', 'M0 150Q150 144 300 150V200H0Z', ellipse(60, 100, 33, 23), ellipse(150, 100, 33, 23), ellipse(240, 100, 33, 23)],
    slots: {
      '0-2': [
        [48, 51, 48, 81],
        [72, 51, 72, 81],
      ],
      '1-2': [
        [48, 149, 48, 119],
        [72, 149, 72, 119],
      ],
      '0-3': [
        [138, 53, 138, 81],
        [162, 53, 162, 81],
      ],
      '1-3': [
        [138, 147, 138, 119],
        [162, 147, 162, 119],
      ],
      '0-4': [
        [228, 51, 228, 81],
        [252, 51, 252, 81],
      ],
      '1-4': [
        [228, 149, 228, 119],
        [252, 149, 252, 119],
      ],
      '2-3': [
        [92, 94, 118, 94],
        [92, 106, 118, 106],
      ],
      '3-4': [
        [182, 94, 208, 94],
        [182, 106, 208, 106],
      ],
    },
  },
};
