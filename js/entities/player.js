import { ABILITIES, ITEMS } from '../game/data.js';
import { angleTo, angleDiff, turnTo, dist2d, damp, clamp } from '../core/utils.js';
import { animate } from './models.js';
import { playerSpec } from '../character/catalog.js';

const WALK = 4, RUN = 7, SPRINT = 11.5, JUMP = 9.5;
const SWING = [0.36, 0.36, 0.52];

export class Player {
  constructor(game) {
    this.game = game;
    this.rig = game.models.character(playerSpec(game.settings.appearance));
    game.scene.add(this.rig.root);
    this.pos = this.rig.root.position;
    this.radius = 0.45;
    this.spawn();
    this.hp = game.progress.maxHp;
    this.chakra = game.progress.maxChakra;
    this.selected = 1;
    this.cooldowns = {};
  }

  spawn(x = 0, z = -12, y = null) {
    this.pos.set(x, this.game.physics.ground(x, z, y ?? 0), z);
    this.vy = 0; this.grounded = true; this.jumps = 0; this.yaw = 0; this.speed = 0;
    this.stamina = 100; this.attackT = -1; this.combo = 0; this.comboTimer = 0; this.queued = false;
    this.rollT = -1; this.rollCd = 0; this.blocking = false; this.blockAge = 0; this.hurtT = 0; this.castT = 0;
    this.dead = -1; this.invuln = 1.5; this.auraT = 0; this.auraColor = 0x4fb8ff;
  }

  get alive() { return this.dead < 0; }

  update(dt, input, camYaw) {
    const g = this.game, p = g.progress;
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.castT = Math.max(0, this.castT - dt);
    this.auraT = Math.max(0, this.auraT - dt);
    this.rollCd = Math.max(0, this.rollCd - dt);
    this.comboTimer -= dt;
    if (!this.alive) { this.dead += dt; animate(this.rig, this.pose(), dt); return; }

    this.chakra = Math.min(p.maxChakra, this.chakra + dt * 4);
    const mv = input.move(), mag = Math.hypot(mv.x, mv.y);
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    const wx = sin * mv.y - cos * mv.x, wz = cos * mv.y + sin * mv.x;
    const wantYaw = mag > 0.05 ? Math.atan2(wx, wz) : null;

    const wasBlocking = this.blocking;
    this.blocking = input.held.has('block') && this.rollT < 0 && this.attackT < 0 && this.grounded;
    this.blockAge = this.blocking ? (wasBlocking ? this.blockAge + dt : 0) : 0;

    if (input.take('jump') && this.rollT < 0 && this.jumps < 2) {
      this.vy = JUMP * (this.grounded ? 1 : 0.88);
      this.jumps = this.grounded ? 1 : 2;
      this.grounded = false;
      g.sound.play('jump');
    }
    if (input.take('dodge') && this.rollT < 0 && this.rollCd <= 0 && this.stamina >= 20) {
      this.stamina -= 20; this.rollT = 0; this.rollCd = 0.7; this.attackT = -1; this.invuln = Math.max(this.invuln, 0.4);
      if (wantYaw !== null) this.yaw = wantYaw;
      g.sound.play('dodge');
    }
    if (input.take('attack') && this.rollT < 0 && !this.blocking) {
      if (this.attackT < 0) this.startAttack(wantYaw); else this.queued = true;
    }
    if (input.take('special')) this.useAbility(ABILITIES[this.selected].id, wantYaw);
    if (input.take('cycle')) this.cycle();
    for (let i = 0; i < ABILITIES.length; i++) if (input.take('ab' + i) && p.unlocked.includes(ABILITIES[i].id)) { this.selected = i; this.useAbility(ABILITIES[i].id, wantYaw); }
    if (input.take('potion')) this.useItem('potion');

    const sprinting = input.held.has('sprint') && mag > 0.3 && this.stamina > 1 && !this.blocking && this.attackT < 0;
    const wading = this.pos.y < -0.4;
    let speed = mag < 0.05 ? 0 : sprinting ? SPRINT : mag < 0.6 ? WALK * (mag / 0.6) : RUN;
    if (this.blocking) speed *= 0.3;
    if (this.attackT >= 0) speed *= 0.2;
    if (wading) speed *= 0.55;
    this.stamina = clamp(this.stamina + (sprinting && this.rollT < 0 && g.inCombat ? -16 : 18) * dt, 0, 100);

    let dx = 0, dz = 0;
    if (this.rollT >= 0) {
      this.rollT += dt;
      dx = Math.sin(this.yaw) * 14 * dt; dz = Math.cos(this.yaw) * 14 * dt;
      if (this.rollT > 0.42) this.rollT = -1;
    } else if (speed > 0) {
      dx = (wx / mag) * speed * dt; dz = (wz / mag) * speed * dt;
      if (this.attackT < 0 && this.castT <= 0) this.yaw = turnTo(this.yaw, wantYaw, 14 * dt);
    }
    this.speed = damp(this.speed, speed, 12, dt);
    g.physics.move(this, dx, dz, dt);
    if (this.grounded) this.jumps = 0; else if (this.jumps === 0) this.jumps = 1;

    if (this.attackT >= 0) this.updateAttack(dt, wantYaw);
    this.rig.root.rotation.y = this.yaw;
    animate(this.rig, this.pose(), dt);
    this.rig.shadow.position.y = g.physics.ground(this.pos.x, this.pos.z, this.pos.y) - this.pos.y + 0.06;
    this.rig.root.visible = this.invuln <= 0 || this.rollT >= 0 || Math.floor(this.invuln * 12) % 2 === 0;
  }

  pose() {
    return {
      speed: this.speed, grounded: this.grounded, block: this.blocking, dead: this.dead,
      // The three-hit combo reads as slash, punch, kick.
      attack: this.attackT >= 0 ? this.attackT / SWING[this.combo] : -1, style: ['sword', 'punch', 'kick'][this.combo], variant: 0,
      roll: this.rollT >= 0 ? this.rollT / 0.42 : -1, cast: this.castT > 0, hurt: this.hurtT > 0, windup: false,
    };
  }

  /** Turns toward the closest enemy so touch players can actually hit things. */
  aim(range, wantYaw) {
    let best = null;
    const facing = wantYaw ?? this.yaw;
    for (const e of this.game.enemies.list) {
      if (!e.alive) continue;
      const d = dist2d(this.pos.x, this.pos.z, e.pos.x, e.pos.z);
      const off = Math.abs(angleDiff(facing, angleTo(this.pos.x, this.pos.z, e.pos.x, e.pos.z)));
      const score = d + off * 2.5; // near and in front wins
      if (d < range && off < 2.2 && (!best || score < best.score)) best = { e, score };
    }
    if (best) this.yaw = angleTo(this.pos.x, this.pos.z, best.e.pos.x, best.e.pos.z);
    else if (wantYaw !== null) this.yaw = wantYaw;
    return best?.e || null;
  }

  startAttack(wantYaw) {
    this.combo = this.comboTimer > 0 ? (this.combo + 1) % 3 : 0;
    this.attackT = 0; this.struck = false; this.queued = false;
    this.aim(5, wantYaw);
    this.game.sound.play('swing');
  }

  updateAttack(dt, wantYaw) {
    this.attackT += dt;
    const len = SWING[this.combo];
    if (!this.struck && this.attackT > len * 0.35) {
      this.struck = true;
      const mult = [1, 1.15, 1.8][this.combo];
      const hits = this.game.enemies.damageArc(this.pos, this.yaw, 2.9, 1.25, this.game.progress.damage * mult, this.combo === 2 ? 7 : 3);
      this.game.effects.slash(this.pos, this.yaw, this.combo);
      if (hits && this.combo === 2) this.game.cam.shake(0.3);
      if (hits) this.chakra = Math.min(this.game.progress.maxChakra, this.chakra + 3);
    }
    if (this.attackT >= len) {
      this.attackT = -1;
      this.comboTimer = 0.55;
      if (this.queued) this.startAttack(wantYaw);
    }
  }

  cycle() {
    const p = this.game.progress;
    do this.selected = (this.selected + 1) % ABILITIES.length; while (!p.unlocked.includes(ABILITIES[this.selected].id));
    this.game.toast(`Special: ${ABILITIES[this.selected].name}`);
  }

  useAbility(id, wantYaw = null) {
    const g = this.game, p = g.progress, a = ABILITIES.find((x) => x.id === id);
    if (!this.alive || !p.unlocked.includes(id) || this.cooldowns[id] > 0 || this.rollT >= 0) return false;
    if (this.chakra < a.cost) { g.toast('Not enough chakra'); g.sound.play('no'); return false; }
    if (id === 'shuriken' && p.items.shuriken <= 0) { g.toast('Out of shuriken — visit Merchant Kiko'); g.sound.play('no'); return false; }
    this.chakra -= a.cost;
    this.cooldowns[id] = a.cd;
    const target = this.aim(id === 'whirlwind' ? 4 : 24, wantYaw);
    this.castT = 0.28;
    this.auraT = id === 'shuriken' ? 0.15 : 0.8;
    this.auraColor = { shuriken: 0x9fdcff, fireball: 0xff7a1f, whirlwind: 0x6fffe8, clone: 0xffffff, lightning: 0x8fa8ff }[id];
    const dmg = p.damage;
    if (id === 'shuriken') { p.items.shuriken--; g.effects.shoot('player', this.pos, this.yaw, dmg * 0.7, 'star', target); g.sound.play('throw'); }
    else if (id === 'fireball') { g.effects.shoot('player', this.pos, this.yaw, dmg * 2.4, 'fire', target); g.sound.play('fire'); }
    else if (id === 'whirlwind') {
      g.enemies.damageArc(this.pos, this.yaw, 6, Math.PI, dmg * 2, 12);
      g.effects.ring(this.pos, 6, 0x9ff6ff); g.effects.vortex(this.pos); g.cam.shake(0.28); g.sound.play('dodge'); this.invuln = Math.max(this.invuln, 0.6);
    } else if (id === 'clone') { g.effects.spawnClone(this.pos, this.yaw, dmg); g.sound.play('clone'); }
    else if (id === 'lightning') {
      const hit = g.enemies.nearest(this.pos, 20, 4);
      for (const e of hit) { g.effects.bolt(e.pos); e.damage(dmg * 3, this.pos, 2, true); }
      if (!hit.length) g.effects.bolt({ x: this.pos.x + Math.sin(this.yaw) * 6, y: this.pos.y, z: this.pos.z + Math.cos(this.yaw) * 6 });
      g.cam.shake(0.45);
      g.sound.play('zap');
    }
    return true;
  }

  useItem(id) {
    const g = this.game, p = g.progress, it = ITEMS[id];
    if (!this.alive || !it?.use || p.items[id] <= 0) { g.toast(`No ${it?.name || 'item'} left`); return false; }
    const full = it.use === 'hp' ? this.hp >= p.maxHp : this.chakra >= p.maxChakra;
    if (full) { g.toast('Already full'); return false; }
    p.items[id]--;
    if (it.use === 'hp') this.hp = Math.min(p.maxHp, this.hp + 60);
    else this.chakra = Math.min(p.maxChakra, this.chakra + 60);
    g.sound.play('heal');
    g.effects.ring(this.pos, 1.6, it.use === 'hp' ? 0x7dff8a : 0x6fc8ff);
    return true;
  }

  /** Returns 'hit', 'blocked', 'parried' or 'missed'. */
  damage(amount, from) {
    const g = this.game;
    if (!this.alive || this.invuln > 0) return 'missed';
    const facing = from && Math.abs(angleDiff(this.yaw, angleTo(this.pos.x, this.pos.z, from.x, from.z))) < 1.7;
    let result = 'hit';
    if (this.blocking && facing) {
      result = this.blockAge < 0.25 ? 'parried' : 'blocked';
      amount *= result === 'parried' ? 0 : 0.15;
      this.stamina = Math.max(0, this.stamina - (result === 'parried' ? 0 : 14));
      g.sound.play('block');
      if (result === 'parried') g.toast('Perfect block!');
      if (this.stamina <= 0) this.blocking = false;
    } else {
      this.hurtT = 0.25;
      this.invuln = 0.45;
      if (amount > 14) g.cam.shake(0.25);
      g.sound.play('hurt');
      g.hud.flash();
    }
    this.hp -= amount * (1 - g.progress.defence);
    if (this.hp <= 0) { this.hp = 0; this.dead = 0; g.onDeath(); }
    return result;
  }
}
