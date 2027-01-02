// Static colliders in a spatial hash. Every collider has a top height, so
// characters can jump over low ones and stand on roofs and bridges.
import { terrainHeight } from './terrain.js';
import { HALF } from './layout.js';
import { clamp } from '../core/utils.js';

const CELL = 12;
export const GRAVITY = 26;
const STEP = 0.55;

export class Physics {
  constructor() { this.cells = new Map(); }

  insert(c, ex, ez) {
    for (let i = Math.floor((c.x - ex) / CELL); i <= Math.floor((c.x + ex) / CELL); i++)
      for (let j = Math.floor((c.z - ez) / CELL); j <= Math.floor((c.z + ez) / CELL); j++) {
        const k = i + ',' + j;
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(c);
      }
    return c;
  }
  addCircle(x, z, r, top) { return this.insert({ x, z, r, top }, r, r); }
  addBox(x, z, hw, hd, top, deck = false) { return this.insert({ x, z, hw, hd, top, deck }, hw, hd); }

  near(x, z) { return this.cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || []; }

  /** Height of whatever is underfoot for someone whose feet are at y. */
  ground(x, z, y) {
    let g = terrainHeight(x, z);
    for (const c of this.near(x, z)) {
      if (c.top > y + STEP || c.top <= g) continue;
      const on = c.r !== undefined
        ? (x - c.x) ** 2 + (z - c.z) ** 2 <= c.r * c.r
        : Math.abs(x - c.x) <= c.hw && Math.abs(z - c.z) <= c.hd;
      if (on) g = c.top;
    }
    return g;
  }

  /** Is the point inside something solid? Used by the camera and projectiles. */
  blocked(x, y, z, pad = 0) {
    for (const c of this.near(x, z)) {
      if (c.deck || y > c.top) continue;
      if (c.r !== undefined) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true; }
      else if (Math.abs(x - c.x) < c.hw + pad && Math.abs(z - c.z) < c.hd + pad) return true;
    }
    return false;
  }

  /**
   * Looks for a low obstacle just ahead that can be vaulted. Returns where the
   * body would land and how high it must clear, or null.
   */
  vault(p, dx, dz, radius) {
    const solid = (x, z) => this.near(x, z).find((c) => !c.deck && c.top > p.y + STEP &&
      (c.r !== undefined ? (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + radius) ** 2 : Math.abs(x - c.x) < c.hw + radius && Math.abs(z - c.z) < c.hd + radius));
    let top = 0, d = 0.15;
    for (; d <= 0.9 && !top; d += 0.15) top = solid(p.x + dx * d, p.z + dz * d)?.top || 0;
    if (!top) return null;
    for (; d <= 3.4; d += 0.2) {
      const x = p.x + dx * d, z = p.z + dz * d, c = solid(x, z);
      if (c) { top = Math.max(top, c.top); continue; }
      if (top - p.y > 1.45) return null;
      const y = this.ground(x, z, p.y);
      if (y - p.y > STEP || p.y - y > 1.2) return null;
      return { x, y, z, top: top - p.y };
    }
    return null;
  }

  pushOut(p, radius) {
    for (const c of this.near(p.x, p.z)) {
      if (p.y >= c.top - STEP) continue;
      if (c.r !== undefined) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + radius;
        if (d < min) { const s = d > 1e-4 ? min / d : 0; p.x = c.x + (s ? dx * s : min); p.z = c.z + dz * s; }
      } else {
        const dx = p.x - c.x, dz = p.z - c.z;
        const ox = c.hw + radius - Math.abs(dx), oz = c.hd + radius - Math.abs(dz);
        if (ox > 0 && oz > 0) {
          if (ox < oz) p.x = c.x + Math.sign(dx || 1) * (c.hw + radius);
          else p.z = c.z + Math.sign(dz || 1) * (c.hd + radius);
        }
      }
    }
  }

  /** Move a body {pos, vy, grounded, radius} by (dx, dz) and apply gravity. */
  move(body, dx, dz, dt) {
    const p = body.pos;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35));
    for (let i = 0; i < steps; i++) {
      const ox = p.x, oz = p.z;
      p.x = clamp(p.x + dx / steps, -HALF + 4, HALF - 4);
      p.z = clamp(p.z + dz / steps, -HALF + 4, HALF - 4);
      this.pushOut(p, body.radius);
      // Cliffs: refuse to walk up ground steeper than about 52 degrees. Built
      // steps are not cliffs, so only the terrain is measured here.
      const rise = terrainHeight(p.x, p.z) - Math.max(p.y, terrainHeight(ox, oz));
      const run = Math.hypot(p.x - ox, p.z - oz);
      if (rise > 0.02 && rise > run * 1.3) { p.x = ox; p.z = oz; }
    }
    body.vy -= GRAVITY * dt;
    p.y += body.vy * dt;
    const g = this.ground(p.x, p.z, p.y);
    // Stick to the ground when walking downhill instead of hopping.
    if (p.y <= g || (body.grounded && body.vy <= 0 && p.y - g < 0.5)) { p.y = g; body.vy = 0; body.grounded = true; }
    else body.grounded = false;
  }
}
