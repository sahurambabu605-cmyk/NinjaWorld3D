// Projectiles, pickups, the shadow clone and short-lived visual effects.
import { CAVES, CAMPS } from '../world/layout.js';
import { terrainHeight } from '../world/terrain.js';
import { dist2d, angleTo, turnTo, rng } from '../core/utils.js';
import { animate } from './models.js';

export class Effects {
  constructor(game) {
    const THREE = (this.THREE = game.THREE);
    this.game = game;
    this.shots = [];
    this.fx = [];
    this.pickups = [];
    this.clone = null;
    const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
    this.shapes = {
      star: [new THREE.BoxGeometry(0.5, 0.07, 0.14), basic(0xdfe9ff)],
      kunai: [new THREE.ConeGeometry(0.14, 0.6, 5), basic(0x9aa3b5)],
      fire: [new THREE.SphereGeometry(0.5, 10, 8), basic(0xff7a1f)],
      coin: [new THREE.CylinderGeometry(0.3, 0.3, 0.09, 10), basic(0xffd23c)],
      potion: [new THREE.SphereGeometry(0.28, 8, 6), basic(0xff4d6d)],
      shuriken: [new THREE.BoxGeometry(0.5, 0.1, 0.5), basic(0xbfc8d8)],
      herb: [new THREE.ConeGeometry(0.32, 0.8, 5), basic(0x5dff8f)],
      ore: [new THREE.SphereGeometry(0.4, 5, 4), basic(0x8fb8ff)],
      scroll: [new THREE.CylinderGeometry(0.18, 0.18, 0.8, 8), basic(0xfff1c2)],
      chest: [new THREE.BoxGeometry(1.1, 0.75, 0.7), basic(0xb9772f)],
    };
    this.ringGeo = new THREE.TorusGeometry(1, 0.06, 6, 36);
    this.arcGeo = new THREE.TorusGeometry(1.7, 0.09, 4, 20, Math.PI * 0.9);
    this.sparkGeo = new THREE.SphereGeometry(0.11, 5, 4);
    this.boltGeo = new THREE.CylinderGeometry(0.12, 0.3, 22, 5);
    this.placePickups();
  }

  mesh(kind) { const [g, m] = this.shapes[kind]; return new this.THREE.Mesh(g, m); }

  placePickups() {
    const rand = rng(2024);
    const add = (id, kind, x, z, amount = 1, once = false) => {
      if (once && this.game.progress.collected.includes(id)) return;
      const mesh = this.mesh(kind);
      const y = this.game.physics.ground(x, z, -100);
      mesh.position.set(x, y + 0.6, z);
      this.game.scene.add(mesh);
      this.pickups.push({ id, kind, amount, once, mesh, x, z, y, wait: 0, respawn: true });
    };
    // Herbs grow in the meadows and woods; they come back after a while.
    [[-78, 22], [-90, -14], [-108, 52], [-68, 60], [-140, -20], [30, 92], [-30, 100], [-100, 90], [50, -70], [-60, -80]]
      .forEach(([x, z], i) => add('herb' + i, 'herb', x, z));
    [[-150, 95], [-40, -130], [25, -140], [160, -90], [-170, 122], [57, -182], [150, 110]]
      .forEach(([x, z], i) => add('ore' + i, 'ore', x, z));
    add('scroll', 'scroll', CAVES[0].x, CAVES[0].z, 1, true);
    add('chest-moss', 'chest', CAVES[0].x - 3, CAVES[0].z + 3, 120, true);
    add('chest-frost', 'chest', CAVES[1].x, CAVES[1].z - 4, 200, true);
    add('chest-fort', 'chest', CAMPS.fortress.x + 12, CAMPS.fortress.z + 8, 150, true);
    for (let i = 0; i < 45; i++) {
      const x = (rand() - 0.5) * 320, z = (rand() - 0.5) * 320;
      if (terrainHeight(x, z) > 1 && !this.game.physics.blocked(x, terrainHeight(x, z) + 0.5, z, 0.5)) add('c' + i, 'coin', x, z, 5);
    }
  }

  drop(pos, kind, amount) {
    const mesh = this.mesh(kind);
    const x = pos.x + Math.random() - 0.5, z = pos.z + Math.random() - 0.5, y = this.game.physics.ground(x, z, pos.y + 1);
    mesh.position.set(x, y + 0.6, z);
    this.game.scene.add(mesh);
    this.pickups.push({ kind, amount, mesh, x, z, y, wait: 0, respawn: false, ttl: 60 });
  }

  collect(p) {
    const g = this.game, prog = g.progress;
    if (p.kind === 'coin') { prog.coins += p.amount; g.toast(`+${p.amount} coins`); }
    else if (p.kind === 'chest') { prog.coins += p.amount; prog.addItem('potion', 2); prog.addItem('pill', 2); g.toast(`Treasure! +${p.amount} coins, potions and pills`); }
    else if (p.kind === 'shuriken') { prog.addItem('shuriken', 5); g.toast('+5 shuriken'); }
    else { prog.addItem(p.kind, 1); g.toast(`Picked up ${p.kind === 'herb' ? 'Moonleaf Herb' : p.kind === 'ore' ? 'Star Iron' : p.kind === 'scroll' ? 'the Ancient Scroll' : 'a potion'}`); }
    g.sound.play('coin');
    if (p.once) { prog.collected.push(p.id); g.save(); }
  }

  shoot(owner, from, yaw, damage, kind, aimed = null) {
    const mesh = this.mesh(kind);
    mesh.position.set(from.x + Math.sin(yaw) * 0.9, from.y + 1.25, from.z + Math.cos(yaw) * 0.9);
    mesh.rotation.set(kind === 'kunai' ? Math.PI / 2 : 0, 0, kind === 'kunai' ? -yaw : 0);
    this.game.scene.add(mesh);
    const speed = kind === 'star' ? 30 : kind === 'fire' ? 21 : 17;
    // Tilt toward the intended target so hills don't swallow every throw.
    let vy = 0;
    const target = owner === 'enemy' ? this.game.player : aimed;
    if (target) vy = ((target.pos.y - from.y) / Math.max(1, dist2d(from.x, from.z, target.pos.x, target.pos.z))) * speed;
    this.shots.push({ owner, kind, mesh, damage, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, vy, life: 1.6 });
  }

  addFx(mesh, life, tick) { this.game.scene.add(mesh); this.fx.push({ mesh, life, max: life, tick }); }

  fading(geo, color) { return new this.THREE.Mesh(geo, new this.THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: this.THREE.DoubleSide, depthWrite: false })); }

  ring(pos, radius, color, life = 0.45) {
    const m = this.fading(this.ringGeo, color);
    m.position.set(pos.x, pos.y + 0.5, pos.z);
    m.rotation.x = Math.PI / 2;
    this.addFx(m, life, (k) => { const s = 0.3 + (radius - 0.3) * k; m.scale.set(s, s, s); m.material.opacity = 1 - k * 0.7; });
  }
  slash(pos, yaw, combo) {
    const m = this.fading(this.arcGeo, combo === 2 ? 0xffd86b : 0xe6f6ff);
    const holder = new this.THREE.Group();
    holder.position.set(pos.x, pos.y + 1.15, pos.z);
    holder.rotation.y = yaw;
    m.rotation.set(Math.PI / 2 + (combo === 1 ? -0.3 : 0.3), 0, Math.PI * 0.05);
    holder.add(m);
    this.addFx(holder, 0.16, (k) => { m.material.opacity = 1 - k; holder.rotation.y = yaw + (k - 0.5) * (combo === 1 ? -0.8 : 0.8); });
  }
  spark(pos, color) {
    for (let i = 0; i < 5; i++) {
      const m = this.fading(this.sparkGeo, color);
      const a = Math.random() * 6.28, v = 2 + Math.random() * 3, up = 1 + Math.random() * 3, x = pos.x, y = pos.y + 1.2, z = pos.z;
      m.position.set(x, y, z);
      this.addFx(m, 0.35, (k) => { m.position.set(x + Math.sin(a) * v * k * 0.4, y + up * k * 0.4 - k * k, z + Math.cos(a) * v * k * 0.4); m.material.opacity = 1 - k; });
    }
  }
  bolt(pos) {
    const m = this.fading(this.boltGeo, 0xcfe8ff);
    m.position.set(pos.x, pos.y + 11, pos.z);
    this.addFx(m, 0.3, (k) => { m.material.opacity = 1 - k; m.rotation.y = k * 9; });
    this.ring(pos, 2.5, 0x9fd0ff);
  }

  spawnClone(pos, yaw, damage) {
    this.removeClone();
    const rig = this.game.models.ninja({ suit: 0xffb066, hair: 0x6c5aa8, band: 0x2455c9 });
    this.game.scene.add(rig.root);
    rig.root.position.set(pos.x + Math.cos(yaw) * 1.4, pos.y, pos.z - Math.sin(yaw) * 1.4);
    this.clone = { rig, pos: rig.root.position, yaw, damage: () => 'missed', hit: damage * 0.7, life: 12, cool: 0, swing: -1, vy: 0, grounded: true, radius: 0.4 };
    this.ring(rig.root.position, 1.5, 0xffffff);
  }
  removeClone() {
    if (!this.clone) return;
    this.ring(this.clone.pos, 1.5, 0xffffff);
    this.game.scene.remove(this.clone.rig.root);
    this.clone = null;
  }

  updateClone(dt) {
    const c = this.clone, g = this.game;
    c.life -= dt; c.cool -= dt;
    if (c.life <= 0) return this.removeClone();
    const foe = g.enemies.nearest(c.pos, 18, 1)[0];
    const goal = foe ? foe.pos : g.player.pos;
    const d = dist2d(c.pos.x, c.pos.z, goal.x, goal.z);
    c.yaw = turnTo(c.yaw, angleTo(c.pos.x, c.pos.z, goal.x, goal.z), 12 * dt);
    const speed = d > (foe ? 2 : 3) ? 7.5 : 0;
    g.physics.move(c, Math.sin(c.yaw) * speed * dt, Math.cos(c.yaw) * speed * dt, dt);
    if (foe && d < 2.6 && c.cool <= 0) { c.cool = 0.8; c.swing = 0; foe.damage(c.hit, c.pos, 2); }
    if (c.swing >= 0) { c.swing += dt / 0.35; if (c.swing > 1) c.swing = -1; }
    c.rig.root.rotation.y = c.yaw;
    animate(c.rig, { speed, grounded: c.grounded, attack: c.swing, combo: 0, roll: -1, dead: -1 }, dt);
  }

  update(dt, time) {
    const g = this.game, player = g.player, scene = g.scene;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], p = s.mesh.position;
      s.life -= dt;
      let done = s.life <= 0;
      for (let step = 0; step < 3 && !done; step++) {
        p.x += (s.vx * dt) / 3; p.y += (s.vy * dt) / 3; p.z += (s.vz * dt) / 3;
        if (s.owner === 'player') {
          const hit = g.enemies.list.find((e) => e.alive && dist2d(p.x, p.z, e.pos.x, e.pos.z) < e.radius + (s.kind === 'fire' ? 0.8 : 0.45) && p.y > e.pos.y - 0.3 && p.y < e.pos.y + 2.4 * (e.def.scale || 1));
          if (hit) {
            done = true;
            if (s.kind !== 'fire') hit.damage(s.damage, player.pos, 2);
          }
        } else if (player.alive && dist2d(p.x, p.z, player.pos.x, player.pos.z) < 0.75 && p.y > player.pos.y && p.y < player.pos.y + 2.1) {
          done = true;
          player.damage(s.damage, { x: p.x - s.vx, z: p.z - s.vz });
        }
        if (!done && (p.y < terrainHeight(p.x, p.z) || g.physics.blocked(p.x, p.y, p.z))) done = true;
      }
      if (s.kind === 'star') s.mesh.rotation.y += dt * 30;
      if (s.kind === 'fire') { const k = 1 + Math.sin(time * 30) * 0.15; s.mesh.scale.set(k, k, k); }
      if (done) {
        if (s.kind === 'fire') {
          g.enemies.damageArc({ x: p.x, y: p.y - 1.2, z: p.z }, 0, 3.6, Math.PI, s.damage, 8);
          this.ring({ x: p.x, y: p.y - 1, z: p.z }, 3.6, 0xff8a2a);
          this.spark({ x: p.x, y: p.y - 1.2, z: p.z }, 0xff8a2a);
        }
        scene.remove(s.mesh);
        this.shots.splice(i, 1);
      }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      f.tick(Math.min(1, 1 - f.life / f.max));
      if (f.life <= 0) {
        scene.remove(f.mesh);
        f.mesh.traverse((o) => o.material?.dispose());
        this.fx.splice(i, 1);
      }
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (p.wait > 0) { p.wait -= dt; continue; }
      const d = dist2d(p.x, p.z, player.pos.x, player.pos.z);
      p.mesh.visible = d < 100;
      if (p.mesh.visible && p.kind !== 'chest') { p.mesh.rotation.y += dt * 2.5; p.mesh.position.y = p.y + 0.65 + Math.sin(time * 3 + i) * 0.12; }
      if (p.ttl !== undefined) p.ttl -= dt;
      const taken = player.alive && d < 1.5 && Math.abs(player.pos.y - p.y) < 2.5;
      if (taken) this.collect(p);
      if (taken || p.ttl <= 0) {
        if (p.respawn && !p.once) { p.wait = 120; p.mesh.visible = false; }
        else { scene.remove(p.mesh); this.pickups.splice(i, 1); }
      }
    }
    if (this.clone) this.updateClone(dt);
  }
}
