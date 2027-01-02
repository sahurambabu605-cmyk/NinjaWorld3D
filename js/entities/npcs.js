import { NPCS } from '../game/data.js';
import { PEOPLE } from '../character/catalog.js';
import { angleTo, turnTo, dist2d } from '../core/utils.js';
import { OFFICE } from '../world/layout.js';
import { animate } from './models.js';

export class Npcs {
  constructor(game) {
    this.game = game;
    this.list = NPCS.map((def) => {
      const look = PEOPLE[def.look || def.id];
      const rig = game.models.character(look);
      game.scene.add(rig.root);
      const y = def.sit ? OFFICE.floor : game.physics.ground(def.x, def.z, def.z > OFFICE.z0 - 8 && def.z < OFFICE.z1 ? OFFICE.floor : 0);
      rig.root.position.set(def.x, y, def.z);
      rig.root.rotation.y = Math.PI;
      return { def, look, rig, pos: rig.root.position, yaw: Math.PI, t: Math.random() * 3, clock: Math.random() * 4, goal: null, vy: 0, grounded: true, radius: 0.4 };
    });
  }

  nearest(pos, range = 3.4) {
    let best = null;
    for (const n of this.list) {
      const d = dist2d(pos.x, pos.z, n.pos.x, n.pos.z);
      if (d < range && Math.abs(pos.y - n.pos.y) < 2 && (!best || d < best.d)) best = { n, d };
    }
    return best?.n || null;
  }

  pose(n, extra) {
    return { speed: 0, grounded: true, attack: -1, roll: -1, dead: -1, sit: n.def.sit, stoop: n.look.stoop, wind: this.game.sky.weather === 'storm' ? 2.5 : 1, ...extra };
  }

  /** Called while a dialogue panel is open: face the visitor and gesture. */
  talk(n, dt, yaw) {
    if (!n.def.sit) n.yaw = turnTo(n.yaw, yaw, 7 * dt);
    n.rig.root.rotation.y = n.yaw;
    animate(n.rig, this.pose(n, { talk: true }), dt);
  }

  /** What a stationary character is doing. */
  activity(n, dt) {
    const { act, style } = n.def;
    n.clock += dt;
    if (act === 'train') {
      // Wind up, strike, recover.
      const c = n.clock % 1.5, swing = { style, variant: Math.floor(n.clock / 1.5) % (style === 'sword' ? 3 : 2), armed: style === 'sword' || style === 'throw' };
      if (c < 0.35) return { ...swing, windup: true };
      if (c < 0.7) return { ...swing, attack: (c - 0.35) / 0.35 };
      return swing;
    }
    if (act === 'cast') return { cast: n.clock % 5 < 1.4 };
    if (act === 'chat') return { gesture: n.clock % 7 < 3.5 };
    return {};
  }

  update(dt, player) {
    for (const n of this.list) {
      const d = dist2d(n.pos.x, n.pos.z, player.pos.x, player.pos.z);
      n.rig.root.visible = d < 70;
      if (d >= 70) continue;
      this.game.models.lod(n.rig, d);
      let speed = 0, extra = {};
      const greet = d < 3.6 && !n.def.act;
      if (greet) {
        if (!n.def.sit) n.yaw = turnTo(n.yaw, angleTo(n.pos.x, n.pos.z, player.pos.x, player.pos.z), 5 * dt);
      } else if (n.def.wander) {
        n.t -= dt;
        if (n.t <= 0) {
          n.t = 3 + Math.random() * 5;
          n.goal = { x: n.def.x + (Math.random() - 0.5) * n.def.wander * 2, z: n.def.z + (Math.random() - 0.5) * n.def.wander * 2 };
        }
        if (n.goal && dist2d(n.pos.x, n.pos.z, n.goal.x, n.goal.z) > 0.5) {
          n.yaw = turnTo(n.yaw, angleTo(n.pos.x, n.pos.z, n.goal.x, n.goal.z), 5 * dt);
          speed = n.def.pace || 1.6;
          this.game.physics.move(n, Math.sin(n.yaw) * speed * dt, Math.cos(n.yaw) * speed * dt, dt);
        }
      } else if (d < 45) extra = this.activity(n, dt);
      n.rig.root.rotation.y = n.yaw;
      animate(n.rig, this.pose(n, { speed, ...extra }), dt);
      // People are solid: walking into someone pushes you aside.
      const gap = n.radius + player.radius;
      if (!n.def.sit && d < gap && d > 0.001 && Math.abs(player.pos.y - n.pos.y) < 1.5) {
        const push = { x: player.pos.x + ((player.pos.x - n.pos.x) / d) * (gap - d), y: player.pos.y, z: player.pos.z + ((player.pos.z - n.pos.z) / d) * (gap - d) };
        this.game.physics.pushOut(push, player.radius);
        player.pos.x = push.x; player.pos.z = push.z;
      }
    }
  }
}
