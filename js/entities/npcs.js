import { NPCS } from '../game/data.js';
import { angleTo, turnTo, dist2d } from '../core/utils.js';
import { animate } from './models.js';

export class Npcs {
  constructor(game) {
    this.game = game;
    this.list = NPCS.map((def) => {
      const rig = game.models.ninja({ suit: def.color, hair: def.hair, band: 0x8a5a36, sword: def.id === 'guard', scale: def.small ? 0.75 : 1 });
      game.scene.add(rig.root);
      rig.root.position.set(def.x, game.physics.ground(def.x, def.z, 50), def.z);
      return { def, rig, pos: rig.root.position, yaw: Math.PI, t: 0, goal: null, vy: 0, grounded: true, radius: 0.45 };
    });
  }

  nearest(pos, range = 3.2) {
    let best = null;
    for (const n of this.list) {
      const d = dist2d(pos.x, pos.z, n.pos.x, n.pos.z);
      if (d < range && Math.abs(pos.y - n.pos.y) < 2 && (!best || d < best.d)) best = { n, d };
    }
    return best?.n || null;
  }

  update(dt, player) {
    for (const n of this.list) {
      const d = dist2d(n.pos.x, n.pos.z, player.pos.x, player.pos.z);
      n.rig.root.visible = d < 80;
      if (d >= 80) continue;
      let speed = 0;
      if (d < 4) n.yaw = turnTo(n.yaw, angleTo(n.pos.x, n.pos.z, player.pos.x, player.pos.z), 5 * dt);
      else if (n.def.wander) {
        n.t -= dt;
        if (n.t <= 0) {
          n.t = 3 + Math.random() * 4;
          n.goal = { x: n.def.x + (Math.random() - 0.5) * n.def.wander * 2, z: n.def.z + (Math.random() - 0.5) * n.def.wander * 2 };
        }
        if (n.goal && dist2d(n.pos.x, n.pos.z, n.goal.x, n.goal.z) > 0.5) {
          n.yaw = turnTo(n.yaw, angleTo(n.pos.x, n.pos.z, n.goal.x, n.goal.z), 5 * dt);
          speed = n.def.small ? 3.5 : 1.8;
          this.game.physics.move(n, Math.sin(n.yaw) * speed * dt, Math.cos(n.yaw) * speed * dt, dt);
        }
      }
      n.rig.root.rotation.y = n.yaw;
      animate(n.rig, { speed, grounded: true, attack: -1, roll: -1, dead: -1 }, dt);
    }
  }
}
