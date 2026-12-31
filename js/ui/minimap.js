import { HALF, CAMPS, CAVES, BRIDGES, riverX } from '../world/layout.js';
import { terrainHeight, terrainColor } from '../world/terrain.js';
import { QUESTS } from '../game/data.js';

const RES = 240; // pre-rendered map resolution

export class Minimap {
  constructor(game) {
    this.game = game;
    this.canvas = document.getElementById('minimap');
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = RES;
    const ctx = this.base.getContext('2d'), img = ctx.createImageData(RES, RES), c = [0, 0, 0];
    for (let py = 0; py < RES; py++) for (let px = 0; px < RES; px++) {
      const x = HALF - (px / RES) * HALF * 2, z = HALF - (py / RES) * HALF * 2, h = terrainHeight(x, z);
      if (h < 0) { c[0] = 0.25; c[1] = 0.65; c[2] = 0.9; } else terrainColor(x, z, h, c);
      const i = (py * RES + px) * 4;
      img.data[i] = c[0] * 255; img.data[i + 1] = c[1] * 255; img.data[i + 2] = c[2] * 255; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = '#c0392b';
    for (const bz of BRIDGES) ctx.fillRect(...this.pt(riverX(bz) + 16, bz + 3), (32 / (HALF * 2)) * RES, 3);
    ctx.fillStyle = '#6b4630';
    for (const [x, z] of [[-24, 22], [-40, 8], [-22, 38], [18, 34], [36, 22], [40, -22], [22, -34], [-20, -44], [8, -46], [-44, -14], [30, 6], [0, 42]])
      ctx.fillRect(...this.pt(x + 4, z + 3), 4, 4);
  }

  pt(x, z) { return [((HALF - x) / (HALF * 2)) * RES, ((HALF - z) / (HALF * 2)) * RES]; }

  dot(ctx, x, z, color, r) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(...this.pt(x, z), r, 0, 7);
    ctx.fill();
  }

  /** Draws into a canvas; span is the number of map pixels visible around the player. */
  draw(canvas = this.canvas, span = 90) {
    const g = this.game, p = g.progress, pl = g.player;
    const ctx = canvas.getContext('2d'), size = canvas.width, full = span >= RES;
    const [cx, cy] = full ? [RES / 2, RES / 2] : this.pt(pl.pos.x, pl.pos.z);
    const k = size / span, u = 1 / k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#20303a';
    ctx.fillRect(0, 0, size, size);
    ctx.setTransform(k, 0, 0, k, size / 2 - cx * k, size / 2 - cy * k);
    ctx.drawImage(this.base, 0, 0);
    for (const c of Object.values(CAMPS)) this.dot(ctx, c.x, c.z, '#ff555588', 6);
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
