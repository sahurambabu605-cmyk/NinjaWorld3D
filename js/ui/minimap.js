import { HALF, VILLAGE, CAMPS, CAVES, BRIDGES, HOUSES, HALL, ROADS, LANDMARKS, riverX } from '../world/layout.js';
import { terrainHeight, surfaceAt } from '../world/terrain.js';
import { QUESTS } from '../game/data.js';

const RES = 512; // pre-rendered map resolution
const COLORS = { water: [62, 160, 225], sand: [214, 192, 140], stone: [190, 176, 150], dirt: [176, 140, 98], rock: [138, 130, 138], snow: [236, 242, 255], grass: [96, 158, 70] };

export class Minimap {
  constructor(game) {
    this.game = game;
    this.canvas = document.getElementById('minimap');
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = RES;
    const ctx = this.base.getContext('2d'), img = ctx.createImageData(RES, RES);
    for (let py = 0; py < RES; py++) for (let px = 0; px < RES; px++) {
      const x = HALF - ((px + 0.5) / RES) * HALF * 2, z = HALF - ((py + 0.5) / RES) * HALF * 2;
      const h = terrainHeight(x, z), c = COLORS[surfaceAt(x, z)];
      // Simple hill shading so ridges and valleys read on the map.
      const shade = Math.max(0.65, Math.min(1.3, 1 + (terrainHeight(x + 4, z + 4) - h) * -0.045));
      const i = (py * RES + px) * 4;
      img.data[i] = c[0] * shade; img.data[i + 1] = c[1] * shade; img.data[i + 2] = c[2] * shade; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const k = RES / (HALF * 2);
    ctx.strokeStyle = '#b9976b';
    for (const r of ROADS) {
      ctx.lineWidth = Math.max(1.5, r.w * 2 * k);
      ctx.beginPath(); r.p.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](...this.pt(x, z))); ctx.stroke();
    }
    ctx.fillStyle = '#c0392b';
    for (const bz of BRIDGES) ctx.fillRect(...this.pt(riverX(bz) + 28, bz + 4), 56 * k, 4);
    ctx.fillStyle = '#8a4a34';
    for (const h of HOUSES) ctx.fillRect(...this.pt(h.x + h.w / 2, h.z + h.d / 2), h.w * k, h.d * k);
    ctx.fillRect(...this.pt(HALL.x + 12, HALL.z + 7), 24 * k, 14 * k);
    ctx.strokeStyle = '#6e4830'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(...this.pt(0, 0), VILLAGE.r * k, 0, 7); ctx.stroke();
    ctx.fillStyle = '#e8c25a';
    for (const l of Object.values(LANDMARKS)) ctx.fillRect(...this.pt(l.x + 5, l.z + 5), 5, 5);
  }

  pt(x, z) { return [((HALF - x) / (HALF * 2)) * RES, ((HALF - z) / (HALF * 2)) * RES]; }

  dot(ctx, x, z, color, r) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(...this.pt(x, z), r, 0, 7);
    ctx.fill();
  }

  /** Draws into a canvas; span is the number of map pixels visible around the player. */
  draw(canvas = this.canvas, span = 96) {
    const g = this.game, p = g.progress, pl = g.player;
    const ctx = canvas.getContext('2d'), size = canvas.width, full = span >= RES;
    const [cx, cy] = full ? [RES / 2, RES / 2] : this.pt(pl.pos.x, pl.pos.z);
    const k = size / span, u = 1 / k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#20303a';
    ctx.fillRect(0, 0, size, size);
    ctx.setTransform(k, 0, 0, k, size / 2 - cx * k, size / 2 - cy * k);
    ctx.drawImage(this.base, 0, 0);
    for (const c of Object.values(CAMPS)) this.dot(ctx, c.x, c.z, '#ff555588', 11);
    for (const c of CAVES) if (p.visited.includes(c.id)) this.dot(ctx, c.x, c.z, '#b57bff', 4);
    for (const n of g.npcs.list) {
      const id = p.questFor(n.def.id), state = id && p.quests[id]?.state;
      const mark = id && state !== 'active';
      this.dot(ctx, n.pos.x, n.pos.z, mark ? '#ffe13c' : '#ffffff', (mark ? 4 : 2) * u);
    }
    for (const e of g.enemies.list)
      if (e.alive && e.type !== 'dummy') this.dot(ctx, e.pos.x, e.pos.z, '#ff2d2d', (e.type === 'boss' ? 5 : 2.5) * u);
    // Objective marker, clamped to the edge of the minimap.
    const active = Object.keys(p.quests).find((id) => p.quests[id].state === 'active' && QUESTS[id].marker);
    if (active) {
      let [mx, my] = this.pt(QUESTS[active].marker.x, QUESTS[active].marker.z);
      const d = Math.hypot(mx - cx, my - cy), max = span * 0.42;
      if (!full && d > max) { mx = cx + ((mx - cx) / d) * max; my = cy + ((my - cy) / d) * max; }
      ctx.strokeStyle = '#ffe13c';
      ctx.lineWidth = 2.5 * u;
      ctx.beginPath(); ctx.arc(mx, my, 6 * u, 0, 7); ctx.stroke();
    }
    const [px, py] = this.pt(pl.pos.x, pl.pos.z);
    ctx.translate(px, py);
    ctx.rotate(-pl.yaw);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = u;
    ctx.beginPath(); ctx.moveTo(0, -8 * u); ctx.lineTo(5 * u, 6 * u); ctx.lineTo(-5 * u, 6 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
