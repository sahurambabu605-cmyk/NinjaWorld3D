import { clamp, damp, angleDiff } from '../core/utils.js';
import { terrainHeight } from '../world/terrain.js';
import { OFFICE } from '../world/layout.js';

export class FollowCamera {
  constructor(THREE, physics) {
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.4, 2200);
    this.physics = physics;
    this.yaw = 0;
    this.pitch = 0.27;
    this.dist = 6.4;
    this.fov = 58;
    this.side = 0.6;
    this.bob = 0;
    this.target = new THREE.Vector3();
    this.idle = 0;
    this.ready = false;
    this.trauma = 0;
  }

  shake(amount) { this.trauma = Math.min(0.7, Math.max(this.trauma, amount)); }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.baseFov = w < h ? 72 : 58;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Frames a character for dialogue, from in front and slightly above, shifted
   * so that they stand in the part of the screen the panel leaves free.
   */
  portrait(dt, who, yaw, height, dist = 2.6, side = 0.62) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const y = who.y + height;
    const k = 1 - Math.exp(-7 * dt);
    const c = this.camera.position;
    c.x += (who.x + fx * dist - rx * side * 0.35 - c.x) * k;
    c.y += (y + 0.18 - c.y) * k;
    c.z += (who.z + fz * dist - rz * side * 0.35 - c.z) * k;
    this.target.set(damp(this.target.x, who.x - rx * side, 7, dt), damp(this.target.y, y, 7, dt), damp(this.target.z, who.z - rz * side, 7, dt));
    this.camera.lookAt(this.target);
  }

  clearDistance(t, dx, dy, dz) {
    for (let d = 0.5; d <= 6.5; d += 0.5) {
      const x = t.x + dx * d, y = t.y + dy * d, z = t.z + dz * d;
      if (y < terrainHeight(x, z) + 0.6 || this.physics.blocked(x, y, z, 0.2)) return Math.max(0.8, d - 0.5);
    }
    return 6.4;
  }

  update(dt, player, input) {
    const turn = (input.keys.has('KeyQ') ? 1 : 0) - (input.keys.has('KeyR') ? 1 : 0);
    if (input.lookX || input.lookY || turn) this.idle = 0; else this.idle += dt;
    this.yaw += -input.lookX * 0.006 + turn * 2.2 * dt;
    this.pitch = clamp(this.pitch + input.lookY * 0.004, -0.1, 1.15);
    input.lookX = input.lookY = 0;
    // Drift back behind the player while running, unless they are steering the view.
    const off = angleDiff(this.yaw, player.yaw);
    if (this.idle > 1.1 && player.speed > 1.5 && Math.abs(off) < 2.4) this.yaw += off * Math.min(1, dt * (0.5 + player.speed * 0.11));

    const p = player.pos, t = this.target;
    if (!this.ready) { t.set(p.x, p.y + 1.7, p.z); this.ready = true; }
    // The view trails slightly behind, which gives movement its weight.
    t.set(damp(t.x, p.x, 11, dt), damp(t.y, p.y + 1.7, 8, dt), damp(t.z, p.z, 11, dt));

    // If a wall or hill is in the way, pull in; if that gets too close, look from higher up.
    const sx = -Math.sin(this.yaw), sz = -Math.cos(this.yaw);
    let pitch, max;
    for (pitch of [this.pitch, this.pitch + 0.35, this.pitch + 0.7, 1.54]) {
      pitch = Math.min(pitch, 1.54);
      max = this.clearDistance(t, sx * Math.cos(pitch), Math.sin(pitch), sz * Math.cos(pitch));
      if (max >= 3) break;
    }
    // Indoors: stay close and level, under the ceiling.
    const indoors = p.x > OFFICE.x0 && p.x < OFFICE.x1 && p.z > OFFICE.z0 - 1 && p.z < OFFICE.z1 && p.y < OFFICE.ceiling;
    if (indoors) { pitch = Math.min(this.pitch, 0.34); max = Math.min(max, 4.4); }
    this.lift = damp(this.lift || 0, pitch - this.pitch, 8, dt);
    const tilt = this.pitch + this.lift, cp = Math.cos(tilt), sp = Math.sin(tilt);
    const dx = sx * cp, dz = sz * cp;
    this.dist = max < this.dist ? max : damp(this.dist, max, 3, dt);
    const x = t.x + dx * this.dist, z = t.z + dz * this.dist;
    this.camera.position.set(x, Math.max(t.y + sp * this.dist, terrainHeight(x, z) + 0.6), z);
    this.camera.lookAt(t);
    // Shift the view so the ninja stands just left of centre, unless something is in the way.
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
    const c = this.camera.position;
    const room = !this.physics.blocked(c.x + rx * 0.9, c.y, c.z + rz * 0.9, 0.2);
    this.side = damp(this.side, room ? (indoors ? 0.25 : 0.65) : 0, 5, dt);
    c.x += rx * this.side; c.z += rz * this.side;
    // A handheld bounce in step with the run, and a wider lens at a sprint.
    const pace = player.grounded ? clamp((player.speed - 2) / 9, 0, 1) : 0;
    this.bob += dt * (6 + player.speed * 0.8);
    c.y += Math.sin(this.bob) * 0.035 * pace;
    const fov = (this.baseFov || 58) + clamp((player.speed - 7) / 4.5, 0, 1) * 9;
    if (Math.abs(fov - this.camera.fov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, fov, 5, dt);
      this.camera.updateProjectionMatrix();
    }
    if (this.trauma > 0) {
      // Subtle and short: offset grows with the square of the remaining trauma.
      const k = this.trauma * this.trauma;
      this.camera.position.x += (Math.random() - 0.5) * k;
      this.camera.position.y += (Math.random() - 0.5) * k;
      this.camera.rotateZ((Math.random() - 0.5) * k * 0.08);
      this.trauma = Math.max(0, this.trauma - dt * 1.8);
    }
  }
}
