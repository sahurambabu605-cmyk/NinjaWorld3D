// Enemy ninjas, training dummies and their combat AI.
import { CAMPS, CAVES, TRAINING } from '../world/layout.js';
import { angleTo, angleDiff, turnTo, dist2d, rng } from '../core/utils.js';
import { animate } from './models.js';

export const TYPES = {
  dummy:  { name: 'Training Dummy', hp: 45,  dmg: 0,  speed: 0,   range: 0,   sight: 0,  xp: 5,   coins: 0 },
  grunt:  { name: 'Rogue Ninja',    hp: 60,  dmg: 9,  speed: 5.2, range: 2.1, sight: 20, xp: 22,  coins: 10, suit: 0x3b3152, hair: 0x22202a },
  archer: { name: 'Kunai Thrower',  hp: 45,  dmg: 8,  speed: 4.6, range: 15,  sight: 26, xp: 26,  coins: 12, suit: 0x2f5d4a, hair: 0x7a3022, ranged: true },
  brute:  { name: 'Iron Brute',     hp: 160, dmg: 18, speed: 3.8, range: 2.6, sight: 20, xp: 55,  coins: 28, suit: 0x6e2b2b, hair: 0x111111, scale: 1.35 },
  boss:   { name: 'Shadow Lord Kurogane', hp: 900, dmg: 24, speed: 5.6, range: 3.2, sight: 30, xp: 400, coins: 300, suit: 0x1d1330, hair: 0xe8e8ff, scale: 1.65 },
};

const GROUPS = [
  ['forest', CAMPS.forest, ['grunt', 'grunt', 'grunt', 'archer', 'grunt', 'brute']],
  ['river', CAMPS.river, ['grunt', 'archer', 'grunt', 'archer', 'grunt', 'brute']],
  ['mountain', CAMPS.mountain, ['grunt', 'brute', 'archer', 'grunt', 'archer', 'brute', 'grunt']],
  ['fortress', CAMPS.fortress, ['grunt', 'archer', 'brute', 'grunt', 'archer']],
  ['cave', CAVES[0], ['grunt', 'grunt']],
  ['cave2', CAVES[1], ['brute', 'archer']],
];

class Enemy {
  constructor(game, type, group, x, z, level) {
    this.game = game;
    this.type = type;
    this.def = TYPES[type];
    this.group = group;
    this.home = { x, z };
    this.maxHp = Math.round(this.def.hp * (1 + level * 0.14));
    this.power = 1 + level * 0.12;
    this.rig = type === 'dummy' ? game.models.dummy()
      : game.models.ninja({ suit: this.def.suit, hair: this.def.hair, band: type === 'boss' ? 0xb0102c : 0x55606e, mask: true, scale: this.def.scale || 1 });
    game.scene.add(this.rig.root);
    this.pos = this.rig.root.position;
    this.radius = 0.45 * (this.def.scale || 1);
    this.reset();
  }

  reset() {
    this.hp = this.maxHp;
    this.pos.set(this.home.x, this.game.physics.ground(this.home.x, this.home.z, 100), this.home.z);
    this.state = 'idle'; this.t = 1; this.vy = 0; this.grounded = true; this.speed = 0; this.yaw = 0;
    this.dead = -1; this.hurtT = 0; this.cool = 1; this.strafe = 1; this.kbx = 0; this.kbz = 0; this.respawn = 0;
    this.slam = 8;
    this.rig.root.visible = true;
  }

  get alive() { return this.dead < 0; }

  damage(amount, from, knock = 3, unblockable = false) {
    if (!this.alive) return false;
    const g = this.game, def = this.def;
    const front = from && Math.abs(angleDiff(this.yaw, angleTo(this.pos.x, this.pos.z, from.x, from.z))) < 1.2;
    const guards = this.type === 'boss' ? 0.3 : this.type === 'brute' ? 0.2 : this.type === 'grunt' ? 0.14 : 0;
    if (!unblockable && front && (this.state === 'chase' || this.state === 'strafe') && Math.random() < guards) {
      this.state = 'guard'; this.t = 0.5; amount *= 0.2; g.sound.play('block');
    } else {
      g.sound.play('hit');
      this.hurtT = 0.22;
      if (this.type !== 'boss' && this.type !== 'brute' && this.type !== 'dummy') { this.state = 'hurt'; this.t = 0.3; }
      else if (this.state === 'idle' || this.state === 'return') this.state = 'chase';
    }
    this.hp -= amount;
    g.hud.damageNumber(this.pos, Math.round(amount));
    g.effects.impact(this.pos, 0xffe27a, amount > g.progress.damage * 1.5 ? 1.6 : 1);
    if (from && def.speed) {
      const a = angleTo(from.x, from.z, this.pos.x, this.pos.z), k = knock / (def.scale || 1);
      this.kbx = Math.sin(a) * k; this.kbz = Math.cos(a) * k;
    }
    if (this.hp <= 0) this.die();
    else if (this.state === 'idle' && def.sight) this.state = 'chase';
    return true;
  }

  die() {
    const g = this.game;
    this.hp = 0; this.dead = 0; this.state = 'dead';
    this.respawn = this.type === 'dummy' ? 8 : 100;
    g.progress.addXp(this.def.xp);
    if (this.def.coins) g.effects.drop(this.pos, 'coin', this.def.coins);
    if (this.type !== 'dummy' && Math.random() < 0.28) g.effects.drop(this.pos, Math.random() < 0.6 ? 'potion' : 'shuriken', 1);
    g.progress.onKill(this.type === 'boss' ? 'boss' : this.type === 'dummy' ? 'dummy' : this.group);
    if (this.type === 'boss') { g.toast('The Shadow Lord has fallen! Return to Elder Hoshi.'); g.save(); }
  }

  update(dt, target, tokens) {
    const g = this.game, def = this.def;
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (!this.alive) {
      this.dead += dt;
      if (this.dead > 2.5) this.rig.root.visible = false;
      this.respawn -= dt;
      const far = this.type === 'dummy' || dist2d(target.pos.x, target.pos.z, this.home.x, this.home.z) > 55;
      if (this.respawn <= 0 && far && !(this.type === 'boss' && g.progress.bossDead)) this.reset();
      else animate(this.rig, this.pose(), dt);
      return;
    }
    if (this.type === 'dummy') {
      this.rig.body.rotation.z = Math.sin(this.hurtT * 40) * this.hurtT;
      return;
    }
    // Clones draw attention away from the player.
    const clone = g.effects.clone;
    const foe = clone && dist2d(this.pos.x, this.pos.z, clone.pos.x, clone.pos.z) < 14 ? clone : target;
    const d = dist2d(this.pos.x, this.pos.z, foe.pos.x, foe.pos.z);
    const toFoe = angleTo(this.pos.x, this.pos.z, foe.pos.x, foe.pos.z);
    const leash = dist2d(this.pos.x, this.pos.z, this.home.x, this.home.z);
    this.cool -= dt; this.t -= dt; this.slam -= dt;
    let move = 0, dir = this.yaw, face = null;

    switch (this.state) {
      case 'idle': {
        if (this.t <= 0) { this.t = 2 + Math.random() * 3; this.wander = Math.random() < 0.6 ? Math.random() * Math.PI * 2 : null; }
        if (this.wander != null) { move = def.speed * 0.25; dir = leash > 5 ? angleTo(this.pos.x, this.pos.z, this.home.x, this.home.z) : this.wander; face = dir; }
        const night = g.sky.night > 0.5 ? 0.8 : 1;
        if (target.alive && d < def.sight * night && (Math.abs(angleDiff(this.yaw, toFoe)) < 2 || d < 8)) this.state = 'chase';
        break;
      }
      case 'chase':
      case 'strafe': {
        face = toFoe;
        if (!target.alive || leash > 45 || d > def.sight * 1.8) { this.state = 'return'; break; }
        if (def.ranged) {
          if (d < 6) { move = def.speed; dir = toFoe + Math.PI; }
          else if (d > def.range) { move = def.speed; dir = toFoe; }
          else {
            move = def.speed * 0.45; dir = toFoe + (Math.PI / 2) * this.strafe;
            if (this.cool <= 0) { this.state = 'windup'; this.t = 0.55; }
          }
        } else if (d > def.range) { move = def.speed; dir = toFoe; }
        else if (this.cool <= 0 && tokens.n > 0) { tokens.n--; this.state = 'windup'; this.t = this.type === 'brute' ? 0.75 : 0.5; }
        else { move = def.speed * 0.35; dir = toFoe + (Math.PI / 2) * this.strafe; }
        if (Math.random() < dt * 0.5) this.strafe *= -1;
        if (this.type === 'boss' && this.slam <= 0 && d < 7) { this.state = 'slam'; this.t = 0.95; this.slam = 9; g.effects.ring(this.pos, 7, 0xff3050, 0.95); }
        break;
      }
      case 'windup':
        face = toFoe;
        if (this.t <= 0) { this.state = 'attack'; this.t = 0.32; this.struck = false; g.sound.play(def.ranged ? 'throw' : 'swing'); }
        break;
      case 'attack':
        if (!def.ranged && d > 1.4) { move = 4; dir = this.yaw; }
        if (!this.struck && this.t <= 0.2) {
          this.struck = true;
          if (def.ranged) g.effects.shoot('enemy', this.pos, toFoe, def.dmg * this.power, 'kunai');
          else if (d < def.range + 0.5 && Math.abs(angleDiff(this.yaw, toFoe)) < 1.2) {
            if (foe.damage(def.dmg * this.power, this.pos) === 'parried') { this.state = 'stunned'; this.t = 1.6; break; }
          }
        }
        if (this.t <= 0) { this.state = 'recover'; this.t = this.type === 'boss' ? 0.35 : 0.6; }
        break;
      case 'slam':
        if (this.t <= 0) {
          if (dist2d(this.pos.x, this.pos.z, target.pos.x, target.pos.z) < 7 && target.pos.y - this.pos.y < 1.2) target.damage(def.dmg * this.power * 1.4, null);
          g.effects.impact(this.pos, 0xff3050, 2); g.cam.shake(0.6); g.sound.play('thunder');
          this.state = 'recover'; this.t = 1.2;
        }
        break;
      case 'recover': case 'guard': case 'hurt': case 'stunned':
        if (this.state === 'guard') face = toFoe;
        if (this.t <= 0) { this.cool = (this.type === 'boss' ? 0.4 : 0.9) + Math.random(); this.state = 'chase'; }
        break;
      case 'return':
        move = def.speed; dir = face = angleTo(this.pos.x, this.pos.z, this.home.x, this.home.z);
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.2 * dt);
        if (leash < 3) this.state = 'idle';
        else if (target.alive && d < def.sight * 0.6 && leash < 25) this.state = 'chase';
        break;
    }

    if (face !== null) this.yaw = turnTo(this.yaw, face, 8 * dt);
    this.speed = move;
    const decay = Math.exp(-8 * dt);
    const ox = this.pos.x, oz = this.pos.z;
    g.physics.move(this, (Math.sin(dir) * move + this.kbx) * dt, (Math.cos(dir) * move + this.kbz) * dt, dt);
    this.kbx *= decay; this.kbz *= decay;
    // Hop over small obstacles when stuck.
    if (move > 2 && this.grounded && Math.hypot(this.pos.x - ox, this.pos.z - oz) < move * dt * 0.25) { this.vy = 8; this.grounded = false; this.strafe *= -1; }
    this.rig.root.rotation.y = this.yaw;
    animate(this.rig, this.pose(), dt);
  }

  pose() {
    return {
      speed: this.speed || 0, grounded: this.grounded !== false, block: this.state === 'guard', dead: this.dead,
      attack: this.state === 'attack' ? 1 - this.t / 0.32 : -1, combo: 0, roll: -1, cast: false,
      hurt: this.hurtT > 0 || this.state === 'stunned', windup: this.state === 'windup' || this.state === 'slam',
    };
  }
}

export class Enemies {
  constructor(game) {
    this.list = [];
    const rand = rng(99);
    for (let i = 0; i < 4; i++) this.list.push(new Enemy(game, 'dummy', 'dummy', TRAINING.x - 6 + i * 4, TRAINING.z, 0));
    const levels = { forest: 0, river: 1, mountain: 3, fortress: 4, cave: 1, cave2: 3 };
    for (const [group, c, types] of GROUPS) {
      types.forEach((type, i) => {
        const a = (i / types.length) * Math.PI * 2 + rand(), r = c.r * 0.38;
        this.list.push(new Enemy(game, type, group, c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, levels[group]));
      });
    }
    this.boss = new Enemy(game, 'boss', 'fortress', CAMPS.fortress.x, CAMPS.fortress.z - 9, 1);
    this.list.push(this.boss);
    if (game.progress.bossDead) { this.boss.dead = 10; this.boss.hp = 0; this.boss.respawn = 1e9; this.boss.rig.root.visible = false; }
  }

  update(dt, player) {
    const tokens = { n: 2 };
    for (const e of this.list) if (e.state === 'windup' || e.state === 'attack') tokens.n--;
    let engaged = false;
    for (const e of this.list) {
      const d = dist2d(e.pos.x, e.pos.z, player.pos.x, player.pos.z);
      if (d > 95 && e.alive) { e.rig.root.visible = false; continue; }
      if (e.alive) e.rig.root.visible = true;
      e.update(dt, player, tokens);
      if (e.alive && e.type !== 'dummy' && e.state !== 'idle' && e.state !== 'return') engaged = true;
    }
    // Keep bodies from stacking.
    const near = this.list.filter((e) => e.alive && e.def.speed && e.rig.root.visible);
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const a = near[i], b = near[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), min = a.radius + b.radius;
      if (d > 0.001 && d < min) { const k = (min - d) / d / 2; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
    }
    return engaged;
  }

  damageArc(from, yaw, range, arc, amount, knock) {
    let hits = 0;
    for (const e of this.list) {
      if (!e.alive) continue;
      const d = dist2d(from.x, from.z, e.pos.x, e.pos.z);
      if (d > range + e.radius || Math.abs(e.pos.y - from.y) > 2.5) continue;
      if (d > 1.2 && Math.abs(angleDiff(yaw, angleTo(from.x, from.z, e.pos.x, e.pos.z))) > arc) continue;
      if (e.damage(amount, from, knock)) hits++;
    }
    return hits;
  }

  nearest(from, range, count) {
    return this.list
      .filter((e) => e.alive && dist2d(from.x, from.z, e.pos.x, e.pos.z) < range)
      .sort((a, b) => dist2d(from.x, from.z, a.pos.x, a.pos.z) - dist2d(from.x, from.z, b.pos.x, b.pos.z))
      .slice(0, count);
  }

  reviveGroup(group) { for (const e of this.list) if (e.group === group && !e.alive && e.type !== 'boss') e.respawn = 0; }
}
