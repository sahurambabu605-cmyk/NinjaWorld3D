import { Input } from './core/input.js';
import { Sound } from './core/audio.js';
import { enterLandscape, upright } from './core/orientation.js';
import { readSave, writeSave, clearSave } from './core/save.js';
import { clamp, dist2d } from './core/utils.js';
import { CAVES } from './world/layout.js';
import { buildScenery } from './world/scenery.js';
import { Physics } from './world/physics.js';
import { Sky } from './world/sky.js';
import { shared } from './world/shaders.js';
import { Post } from './world/post.js';
import { createModels, animate } from './entities/models.js';
import { Player } from './entities/player.js';
import { Enemies } from './entities/enemies.js';
import { Npcs } from './entities/npcs.js';
import { Effects } from './entities/effects.js';
import { Particles } from './entities/particles.js';
import { FollowCamera } from './entities/camera.js';
import { Progress } from './game/progress.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { Menus } from './ui/menus.js';

const $ = (id) => document.getElementById(id);

export class Game {
  constructor(THREE) {
    this.THREE = THREE;
    this.running = false;
    this.settings = { music: true, sfx: true, quality: 'auto', look: 'cinematic' };
    this.sound = new Sound();

    this.renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2.5, powerPreference: 'high-performance' });
    $('view').appendChild(this.renderer.domElement);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.save(); location.reload(); });

    // Shared toon shading: hard steps for the anime look, a smooth falloff for cinematic.
    const ramp = (this.ramp = new THREE.DataTexture(new Uint8Array(32), 32, 1, THREE.RedFormat));
    const mats = new Map();
    this.toon = (color, extra) => {
      const key = color + JSON.stringify(extra || {});
      if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra }));
      return mats.get(key);
    };

    // The static world is built once and reused across new games.
    this.physics = new Physics();
    this.scenery = buildScenery(THREE, this.physics, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.world = this.scenery.root;
    shared.uCenter.value = new THREE.Vector3();
    this.models = createModels(THREE, this.toon);
    this.post = new Post(THREE, this.renderer);
    this.input = new Input(this.renderer.domElement);
    this.menus = new Menus(this);
    this.cam = new FollowCamera(THREE, this.physics);

    this.bindUi();
    this.newSession(readSave());
    this.minimap = new Minimap(this);
    this.resize();
    const refit = () => this.resize();
    addEventListener('resize', refit);
    addEventListener('orientationchange', () => setTimeout(refit, 250)); // some phones report the old size at first
    document.addEventListener('fullscreenchange', refit);
    window.visualViewport?.addEventListener('resize', refit);

    this.last = performance.now();
    this.time = 0;
    this.frameAvg = 16;
    this.mapTimer = 0;
    this.autosave = 0;
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Creates all the per-playthrough state. */
  newSession(data) {
    const THREE = this.THREE;
    this.scene = new THREE.Scene();
    this.scene.add(this.world);
    this.progress = new Progress({
      toast: (t) => this.toast(t),
      sound: (n) => this.sound.play(n),
      levelUp: () => { if (this.player) { this.player.hp = this.progress.maxHp; this.player.chakra = this.progress.maxChakra; } },
      changed: (id) => this.onQuestChanged(id),
      victory: () => this.menus.message('Victory!', ['Kurogane is defeated and Leafstone Village is free.', 'You are its greatest ninja. Keep exploring as long as you like.'], 'Keep playing'),
    });
    if (data) this.progress.restore(data.progress);
    this.sky = new Sky(THREE, this.scene, this.scenery.env);
    this.player = new Player(this);
    this.hud = new Hud(this);
    this.enemies = new Enemies(this);
    this.npcs = new Npcs(this);
    this.effects = new Effects(this);
    this.particles = new Particles(this);
    this.inCombat = false;
    this.cam.ready = false;
    this.cam.yaw = 0;
    if (data) {
      const p = data.player;
      // Saves from the smaller first map keep all progress but restart in the village.
      if (data.world === 2 && Number.isFinite(p.x) && Number.isFinite(p.z)) this.player.spawn(p.x, p.z, p.y);
      this.player.hp = clamp(p.hp || 1, 1, this.progress.maxHp);
      this.player.chakra = clamp(p.chakra || 0, 0, this.progress.maxChakra);
      this.player.selected = p.selected || 1;
      if (Number.isFinite(data.hour)) this.sky.hour = data.hour;
      Object.assign(this.settings, data.settings);
    }
    $('btnContinue').classList.toggle('hidden', !data);
    this.applySettings();
  }

  bindUi() {
    $('btnContinue').onclick = () => { enterLandscape(); this.start(); };
    $('btnRotate').onclick = () => enterLandscape();
    upright.addEventListener('change', () => this.input.reset());
    $('btnNew').onclick = () => {
      if (readSave() && !confirm('Start a new game? Your saved progress will be erased.')) return;
      enterLandscape(); // after confirm(), which would drop out of fullscreen
      clearSave();
      this.newSession(null);
      this.start();
      this.menus.message('Welcome, young ninja', [
        'The Kage is waiting in his office on the ground floor of the great hall, north of where you stand. Follow the yellow dot on the minimap.',
        'Left stick moves. Drag the right side of the screen to look. Tap Attack repeatedly for combos.',
        'Push the stick gently to walk. Sprint into a fence or crate, or Jump beside it, to vault over.',
        'Hold Block just before a strike lands for a perfect block. Tap Dash to dodge, hold it to sprint. Tap Jump twice to double jump.',
      ], "Let's go");
    };
    $('btnPause').onclick = () => this.menus.pause();
    $('btnBag').onclick = () => this.menus.bag();
    $('btnLog').onclick = () => this.menus.log();
    $('mapWrap').onclick = () => this.menus.map();
    $('btnTalk').onclick = () => this.talk();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.running) { this.save(); this.menus.pause(); } this.sound.suspend(); }
      else { this.last = performance.now(); if (this.running) this.sound.start(); }
    });
    addEventListener('pagehide', () => { if (this.running) this.save(); });
  }

  start() {
    this.sound.start();
    this.applySettings();
    this.running = true;
    this.input.reset();
    $('title').classList.add('hidden');
    $('hud').classList.remove('hidden');
  }

  /** 'low' | 'medium' | 'high'. Auto starts at medium and steps down if frames are slow. */
  get tier() { return this.settings.quality === 'auto' ? this.autoTier || 'medium' : this.settings.quality; }

  applySettings() {
    this.sound.musicOn = this.settings.music;
    this.sound.sfxOn = this.settings.sfx;
    const tier = this.tier;
    this.scale = tier === 'low' ? 0.75 : Math.min(devicePixelRatio || 1, tier === 'high' ? 2 : 1.35);
    this.scenery.setQuality(tier);
    this.applyLook(tier);
    if (this.sky) this.setShadows(tier);
    if (this.cam) this.resize();
  }

  /** 'cinematic' is smooth-shaded with film-style finishing; 'anime' has hard steps and outlines. */
  applyLook(tier) {
    const film = (this.cinematic = this.settings.look !== 'anime');
    const data = this.ramp.image.data;
    for (let i = 0; i < 32; i++) {
      const t = i / 31, smooth = Math.min(1, Math.max(0, (t - 0.38) / 0.44));
      data[i] = film ? 88 + 167 * smooth * smooth * (3 - 2 * smooth) : t < 1 / 3 ? 105 : t < 2 / 3 ? 185 : 255;
    }
    this.ramp.needsUpdate = true;
    this.models.setLook(film);
    this.models.setOutlines(!film && tier !== 'low');
    // Low quality skips the finishing pass altogether.
    this.finish = film && tier !== 'low';
    if (!this.finish) this.post.dispose();
    if (this.sky) this.sky.contrast = film;
  }

  setShadows(tier) {
    const sun = this.sky.sun, size = tier === 'high' ? 2048 : 1024;
    sun.castShadow = tier !== 'low';
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  }

  resize() {
    this.renderer.setPixelRatio(this.scale || 1);
    const view = $('view'), w = view.clientWidth || innerWidth, h = view.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); // CSS keeps the canvas at 100vw x 100dvh
    this.cam.resize(w, h);
    this.particles?.resize(h * (this.scale || 1), this.cam.camera.fov);
  }

  toast(text) { this.hud?.toast(text); }

  talk() {
    const npc = this.npcs.nearest(this.player.pos);
    if (npc && this.player.alive && !this.menus.open) this.menus.talk(npc);
  }

  onQuestChanged(id) {
    const q = this.progress.quests[id];
    if (q?.state === 'active') {
      const target = { m2: 'forest', m3: 'river', m5: 'mountain', m1: 'dummy' }[id];
      if (target) this.enemies.reviveGroup(target);
    }
    this.save();
  }

  save() {
    if (!this.player) return false;
    const pl = this.player, dead = !pl.alive;
    return writeSave({
      world: 2,
      player: { x: dead ? 0 : pl.pos.x, z: dead ? -12 : pl.pos.z, y: dead ? null : pl.pos.y, hp: dead ? this.progress.maxHp : pl.hp, chakra: pl.chakra, selected: pl.selected },
      progress: this.progress.serialize(),
      hour: this.sky.hour,
      settings: this.settings,
    });
  }

  onDeath() {
    this.effects.removeClone();
    setTimeout(() => {
      this.menus.message('You were defeated', ['The villagers carry you home. You drop a few coins on the way.'], 'Rise again');
      $('panelClose').classList.add('hidden');
      this.respawnPending = true;
    }, 1200);
  }

  respawn() {
    this.respawnPending = false;
    $('panelClose').classList.remove('hidden');
    this.progress.coins -= Math.floor(this.progress.coins * 0.1);
    this.player.spawn();
    this.player.hp = this.progress.maxHp;
    this.player.chakra = this.progress.maxChakra;
    this.cam.ready = false;
    for (const e of this.enemies.list) if (e.alive) e.reset();
    this.save();
  }

  /** One simulation step. Also used by the automated tests. */
  step(dt) {
    const input = this.input, pl = this.player;
    this.time += dt;
    if (input.take('pause')) { if (this.menus.open) this.menus.close(); else this.menus.pause(); }
    if (input.take('bag')) this.menus.bag();
    if (input.take('map')) this.menus.map();
    if (this.menus.open) { this.converse(dt); return; }
    if (this.respawnPending) this.respawn();
    if (input.take('talk')) this.talk();

    pl.update(dt, input, this.cam.yaw);
    const engaged = (this.inCombat = this.enemies.update(dt, pl));
    this.npcs.update(dt, pl);
    this.effects.update(dt, this.time);
    this.sky.update(dt, pl.pos);
    this.cam.update(dt, pl, input);
    this.particles.update(dt);
    this.animateWorld(pl.pos);
    this.sound.combat = engaged;
    if (this.sky.thunder) { this.sky.thunder = false; this.sound.play('thunder'); }

    for (const c of CAVES) {
      if (dist2d(pl.pos.x, pl.pos.z, c.x, c.z) < c.r && this.progress.visit(c.id)) {
        this.toast(`Discovered ${c.name}!`);
        this.sound.play('quest');
        this.progress.addXp(40);
        this.save();
      }
    }
    input.pressed.clear();
    this.autosave += dt;
    if (this.autosave > 15) { this.autosave = 0; if (pl.alive) this.save(); }
  }

  /** The game is paused behind a panel, but the people on screen keep moving. */
  converse(dt) {
    const pl = this.player, npc = this.menus.actor, kind = this.menus.kind;
    if (kind === 'talk' && npc) {
      this.time += dt;
      const toPlayer = Math.atan2(pl.pos.x - npc.pos.x, pl.pos.z - npc.pos.z);
      this.npcs.talk(npc, dt, toPlayer);
      this.models.lod(npc.rig, 3);
      animate(pl.rig, { speed: 0, grounded: true, attack: -1, roll: -1, dead: -1 }, dt);
      pl.rig.root.visible = false; // out of the shot while they speak
      this.cam.portrait(dt, npc.pos, npc.rig.root.rotation.y, (npc.def.sit ? 1.45 : 1.72) * npc.rig.scale, npc.def.sit ? 3 : 2.5);
      this.animateWorld(npc.pos);
    } else if (kind === 'wardrobe') {
      this.time += dt;
      this.models.lod(pl.rig, 3);
      animate(pl.rig, { speed: 0, grounded: true, attack: -1, roll: -1, dead: -1 }, dt);
      pl.rig.root.visible = true;
      this.cam.portrait(dt, pl.pos, pl.yaw, 1.2, 3.4, 0.75);
      this.animateWorld(pl.pos);
    }
  }

  animateWorld(focus) {
    shared.uTime.value = this.time;
    shared.uCenter.value.copy(focus);
    this.scenery.update(this.time, this.sky.night, focus.x, focus.z);
  }

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = now - this.last;
    this.last = now;
    const dt = clamp(raw / 1000, 0, 0.05);
    this.cam.camera.updateMatrixWorld();
    if (this.running && upright.matches) {
      // Held upright: the rotate message is showing, so the game waits.
    } else if (this.running) {
      this.step(dt);
      this.cam.camera.updateMatrixWorld();
      this.hud.update();
      this.mapTimer -= dt;
      if (this.mapTimer <= 0) { this.mapTimer = 0.12; this.minimap.draw(); }
      this.sound.update(this.sky.weather === 'rain' || this.sky.weather === 'storm', this.sky.night > 0.5);
      this.adapt(raw);
    } else {
      // Slow fly-around behind the title screen.
      this.time += dt;
      const a = this.time * 0.08;
      this.cam.camera.position.set(Math.sin(a) * 150, 62, Math.cos(a) * 150);
      this.cam.camera.lookAt(0, 8, 20);
      this.sky.update(dt, this.player.pos);
      this.animateWorld(this.player.pos);
    }
    this.draw();
  }

  draw() {
    if (this.finish) return this.post.render(this.scene, this.cam.camera, this.sky, this.tier);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.cam.camera);
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles };
  }

  /** On Auto, trades resolution first and then detail when the phone cannot keep up. */
  adapt(ms) {
    if (this.settings.quality !== 'auto' || ms > 200) return;
    this.frameAvg += (ms - this.frameAvg) * 0.02;
    if (this.frameAvg <= 30) return;
    this.frameAvg = 20;
    if (this.scale > 0.95) { this.scale = Math.max(0.95, this.scale - 0.2); this.resize(); }
    else if (this.tier !== 'low') { this.autoTier = 'low'; this.applySettings(); }
  }
}
