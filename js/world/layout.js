// World data: everything that has a position. North is +z, east is -x (as on the minimap).
import { rng } from '../core/utils.js';

export const HALF = 600;
export const WATER_Y = 0;
export const VILLAGE = { x: 0, z: 0, r: 132, h: 3 };
export const riverX = (z) => 208 + Math.sin(z * 0.0085) * 38 + Math.sin(z * 0.024) * 14;
export const BRIDGES = [-6, 296];
export const CAMPS = {
  forest:   { x: -320, z: 45,   r: 28, h: 7,  name: 'Forest Camp' },
  river:    { x: 370,  z: 100,  r: 28, h: 5,  name: 'Riverside Camp' },
  mountain: { x: -225, z: -350, r: 30, h: 34, name: 'Mountain Camp' },
  fortress: { x: 290,  z: 420,  r: 40, h: 22, name: 'Shadow Fortress' },
};
export const CAVES = [
  { id: 'moss',  x: -440, z: 310,  r: 13, h: 14, mouth: Math.PI * 0.75, name: 'Mossfang Cave' },
  { id: 'frost', x: 150,  z: -455, r: 13, h: 30, mouth: 0,              name: 'Frostecho Cave' },
];
export const TRAINING = { x: -52, z: -44 };
export const LANDMARKS = {
  pagoda:    { x: -190, z: 230,  r: 24, h: 15 },
  greatTree: { x: 390,  z: -250, r: 20, h: 12 },
  falls:     { x: -60,  z: 515 },
};
export const LAKE = { x: -60, z: 455, r: 48 };

const lx = (z, off) => riverX(z) + off;
// Roads as point lists; w is the half width. Village streets are paved.
export const ROADS = [
  { w: 5, stone: true, p: [[0, -136], [0, 90]] },
  { w: 2.6, stone: true, p: [[0, 88], [-20, 90], [-20, 120], [0, 124], [0, 136]] }, // round the hall to the north gate
  { w: 5, stone: true, p: [[-136, -6], [136, -6]] },
  { w: 3.2, stone: true, ring: true, p: Array.from({ length: 33 }, (_, i) => [Math.sin((i / 32) * Math.PI * 2) * 78, Math.cos((i / 32) * Math.PI * 2) * 78]) },
  { w: 3.2, p: [[-136, -6], [-200, 10], [-255, 30], [-292, 45]] },
  { w: 2.6, p: [[-255, 30], [-290, 130], [-350, 210], [-420, 280], [-430, 300]] },
  { w: 3.6, p: [[136, -6], [lx(-6, -30), -6], [lx(-6, 30), -6], [290, 30], [342, 88]] },
  { w: 3, p: [[290, 30], [330, -90], [370, -200], [388, -232]] },
  { w: 3.2, p: [[0, 136], [25, 200], [90, 265], [lx(296, -30), 296], [lx(296, 30), 296], [275, 340], [290, 381]] },
  { w: 2.6, p: [[25, 200], [-70, 215], [-170, 228]] },
  { w: 2.4, p: [[-70, 215], [-80, 320], [-75, 400]] },
  { w: 3.2, p: [[0, -136], [-20, -210], [-90, -260], [-170, -300], [-215, -322]] },
  { w: 2.4, p: [[-20, -210], [40, -300], [120, -370], [150, -440]] },
];

/** Distance from a point to the nearest road, minus that road's half width. */
export function roadDist(x, z) {
  let best = 1e9;
  for (const r of ROADS) for (let i = 1; i < r.p.length; i++) {
    const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r.w);
  }
  return best;
}

export const HALL = { x: 0, z: 104 };
// The Kage's office takes up the middle of the hall's ground floor.
export const OFFICE = { x0: -7, x1: 7, z0: 98, z1: 110, floor: 3.8, ceiling: 8.1 };
export const NPC_SPOTS = [[14, 6], [-16, 20], [30, -20], [-26, -12]];

/** Village houses, placed once along a grid so they never block streets or each other. */
export const HOUSES = (() => {
  const rand = rng(4711), out = [];
  for (let gx = -108; gx <= 108; gx += 19) for (let gz = -108; gz <= 108; gz += 18) {
    const x = gx + (rand() - 0.5) * 4, z = gz + (rand() - 0.5) * 3;
    const w = 8 + Math.floor(rand() * 4), d = 7 + Math.floor(rand() * 2), storeys = rand() < 0.4 ? 2 : 1;
    const reach = Math.hypot(w, d) / 2 + 1.5;
    if (Math.hypot(x, z) > 118 || Math.hypot(x, z - 10) < 30) continue;       // wall and market square
    if (roadDist(x, z) < reach) continue;
    if (Math.hypot(x - TRAINING.x, z - TRAINING.z) < 24) continue;
    if (Math.abs(x - HALL.x) < 28 && Math.abs(z - HALL.z) < 24) continue;
    if (rand() < 0.08) continue;                                               // gardens
    out.push({ x, z, w, d, storeys, style: Math.floor(rand() * 5), front: z > -6 ? -1 : 1 });
  }
  return out;
})();
