// End-to-end test: plays the game in headless Chrome with the bundled Three.js.
// Drawing is switched off while playing (software rendering is slow) and on for screenshots.
// Run with: node tests/run.mjs [screenshot-dir]
import { mkdir } from 'node:fs/promises';
import { serve, launch, open as openPage } from './harness.mjs';

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
const { url, server } = await serve();
const browser = await launch();
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); if (!ok) failed++; };

const mute = (page) => page.evaluate(() => { const r = window.game.renderer; window.draw = r.render.bind(r); r.render = () => {}; });
async function open(options) {
  const o = await openPage(browser, url, options, errors);
  await mute(o.page);
  return o;
}
async function shot(page, name) {
  if (!shots) return;
  await page.evaluate(() => { const g = window.game; g.cam.camera.updateMatrixWorld(); window.draw(g.scene, g.cam.camera); });
  await page.screenshot({ path: `${shots}/${name}.png`, timeout: 180000 });
}

const { page, context } = await open({ viewport: { width: 1280, height: 720 } });
await shot(page, '1-title');
await page.click('#btnNew');
await page.waitForTimeout(500);
await page.click('#panelBody button');
await page.waitForTimeout(500);
await shot(page, '2-village');

// Helpers that drive the simulation directly, independent of frame rate.
await page.evaluate(() => {
  const g = window.game;
  window.sim = (seconds) => { for (let i = 0; i < seconds * 60; i++) { g.step(1 / 60); if (i % 20 === 0) g.cam.camera.updateMatrixWorld(); } };
  window.put = (x, z) => { g.player.spawn(x, z); g.player.invuln = 0; g.cam.ready = false; };
  g.frame = () => {}; // the test owns the clock
});
const ev = (fn, arg) => page.evaluate(fn, arg);

let r = await ev(() => { const g = window.game; put(0, -12); const z = g.player.pos.z; g.input.keys.add('KeyW'); sim(1); const run = g.player.pos.z - z; g.input.held.add('sprint'); const z2 = g.player.pos.z; sim(0.5); g.input.reset(); return { run, sprint: (g.player.pos.z - z2) * 2 }; });
check('running and sprinting move the player', r.run > 4 && r.sprint > r.run + 1, JSON.stringify(r));

r = await ev(() => { const g = window.game; put(0, -12); const y = g.player.pos.y; g.input.press('jump'); sim(0.3); const h1 = g.player.pos.y - y; g.input.press('jump'); let top = 0; for (let i = 0; i < 90; i++) { sim(1 / 60); top = Math.max(top, g.player.pos.y - y); } return { h1, top, landed: g.player.grounded, end: g.player.pos.y - y }; });
check('jump, double jump and gravity', r.h1 > 1 && r.top > r.h1 && r.landed && Math.abs(r.end) < 0.1, JSON.stringify(r));

r = await ev(() => { const g = window.game; put(0, 5); g.cam.yaw = 0; g.input.keys.add('KeyW'); sim(1.5); g.input.reset(); return g.player.pos.z; });
check('collision stops the player at the well', r > 9 && r < 10.5, 'z=' + r.toFixed(2));

// Momentum, walking and vaulting.
r = await ev(() => {
  const g = window.game, pl = g.player; put(0, -40); g.cam.yaw = 0; g.input.keys.add('KeyW');
  sim(0.1); const early = pl.vel; sim(0.6); const full = pl.vel; g.input.keys.clear(); sim(0.08); const slowing = pl.vel; sim(0.6); const stopped = pl.vel;
  g.input.stick.y = 0.4; sim(0.6); const walk = pl.vel; g.input.stick.y = 0;
  // A crate-sized block on open road.
  g.physics.addBox(0, -30, 1.2, 0.3, g.physics.ground(0, -30, 5) + 1.1);
  put(0, -31.3); g.input.press('jump'); sim(0.1); const vaulting = !!pl.vaulting; sim(0.8); g.input.reset();
  return { early, full, slowing, stopped, walk, vaulting, z: pl.pos.z, y: pl.pos.y, grounded: pl.grounded };
});
check('movement has momentum and a walking pace', r.early > 0.5 && r.early < 4 && r.full > 6.9 && r.slowing > 1 && r.stopped < 0.1 && r.walk > 1 && r.walk < 3, JSON.stringify(r));
check('jumping at a low obstacle vaults it', r.vaulting && r.z > -29.6 && r.grounded, JSON.stringify(r));

r = await ev(async () => { const g = window.game, { riverX } = await import('./js/world/layout.js'); g.player.spawn(riverX(-6), -6, 2.4); return { y: g.player.pos.y }; });
check('bridge deck is walkable', Math.abs(r.y - 2.4) < 0.1, JSON.stringify(r));

r = await ev(async () => {
  const g = window.game, { riverX } = await import('./js/world/layout.js');
  put(riverX(-6) - 45, -6); g.cam.yaw = Math.PI / 2; let low = 99;
  g.input.keys.add('KeyW');
  for (let i = 0; i < 780; i++) { g.step(1 / 60); low = Math.min(low, g.player.pos.y); }
  g.input.reset(); g.cam.yaw = 0;
  return { x: g.player.pos.x, low, start: riverX(-6) - 45 };
});
check('player can cross the river on the bridge', r.x - r.start > 80 && r.low > 0.8, JSON.stringify(r));

// Walk from the road up the steps and into the Kage's office.
r = await ev(() => {
  const g = window.game; put(0, 88); g.cam.yaw = 0;
  g.input.keys.add('KeyW'); sim(4); g.input.reset(); g.hud.update(); g.cam.update(1, g.player, g.input);
  const p = g.player.pos;
  return { x: p.x, y: p.y, z: p.z, camY: g.cam.camera.position.y, prompt: !document.getElementById('btnTalk').classList.contains('hidden'), near: g.npcs.nearest(p)?.def.id };
});
check('player can walk up into the Kage office', r.y > 3.7 && r.z > 101 && r.camY < 8.2, JSON.stringify(r));
r = r.prompt && r.near === 'elder';
check('talk prompt appears next to an NPC', r);
await ev(() => window.game.talk());
await shot(page, '3-dialogue');
await page.click('#panelBody button:has-text("Accept")');
check('first quest accepted', await ev(() => window.game.progress.quests.m1?.state === 'active'));

// Characters: everyone is modelled, no two villagers share a look, and the wardrobe works.
r = await ev(() => {
  const g = window.game;
  const people = g.npcs.list, looks = new Set(people.map((n) => JSON.stringify(n.look)));
  const meshes = [g.player.rig, ...people.map((n) => n.rig), ...g.enemies.list.filter((e) => e.type !== 'dummy').map((e) => e.rig)];
  const bad = meshes.filter((m) => { const a = m.mesh.geometry.attributes; return !a.position.count || a.position.array.some((v) => !Number.isFinite(v)) || m.bones.hips.position.toArray().some((v) => !Number.isFinite(v)); }).length;
  g.menus.wardrobe();
  const before = g.player.rig.mesh.geometry;
  [...document.querySelectorAll('#panelBody button')][0].click();
  const changed = g.player.rig.mesh.geometry !== before, saved = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /ninja/i.test(k)))).settings.appearance;
  g.menus.close();
  return { people: people.length, unique: looks.size, enemies: [...new Set(g.enemies.list.map((e) => e.type))].length, bad, changed, saved };
});
check('characters are distinct, well formed and customisable', r.unique === r.people && r.enemies === 8 && !r.bad && r.changed && r.saved.hairStyle === 1, JSON.stringify(r));

// Both visual styles at every quality level draw without errors.
r = await ev(() => {
  const g = window.game, out = [], keep = { ...g.settings }, muted = g.renderer.render;
  g.renderer.render = window.draw;
  for (const look of ['cinematic', 'anime']) for (const quality of ['low', 'auto', 'high']) {
    Object.assign(g.settings, { look, quality }); g.applySettings();
    const info = g.constructor.prototype.draw.call(g), gl = g.renderer.getContext();
    const px = new Uint8Array(4); g.renderer.setRenderTarget(null); gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    out.push({ look, quality, film: !!g.finish, calls: info.calls, error: gl.getError(), lit: px[0] + px[1] + px[2] });
  }
  Object.assign(g.settings, keep); g.applySettings();
  g.renderer.render = muted;
  return out;
});
check('cinematic and anime styles render at every quality', r.every((o) => !o.error && o.lit > 30 && o.calls > 20 && o.film === (o.look === 'cinematic' && o.quality !== 'low')), JSON.stringify(r));

r = await ev(() => {
  const g = window.game;
  for (const d of g.enemies.list.filter((e) => e.type === 'dummy').slice(0, 3)) {
    put(d.pos.x, d.pos.z - 1.6);
    for (let i = 0; i < 20 && d.alive; i++) { g.input.press('attack'); sim(0.45); }
  }
  return g.progress.quests.m1;
});
check('melee combat completes the training quest', r.state === 'ready', JSON.stringify(r));
r = await ev(() => { const g = window.game, c = g.progress.coins; g.progress.turnIn('m1'); g.progress.accept('m2'); return g.progress.coins - c; });
check('quest reward is paid', r === 30, '+' + r);

r = await ev(() => {
  const g = window.game, foe = g.enemies.list.find((e) => e.group === 'forest' && e.type === 'grunt');
  put(foe.pos.x, foe.pos.z - 9); foe.yaw = Math.PI; const hp = g.player.hp;
  let states = new Set();
  for (let i = 0; i < 480; i++) { g.step(1 / 60); states.add(foe.state); }
  return { lost: hp - g.player.hp, states: [...states] };
});
check('enemy AI notices, chases and attacks', r.lost > 0 && r.states.includes('attack'), JSON.stringify(r));
await ev(() => { window.game.player.hp = window.game.progress.maxHp; });
await page.waitForTimeout(600);
await shot(page, '4-combat');

r = await ev(() => {
  const g = window.game, pl = g.player; put(0, -12);
  const from = { x: 0, z: -10 }; pl.yaw = 0;
  g.input.held.add('block'); sim(0.6); const a = pl.damage(20, from); const blocked = g.progress.maxHp; 
  g.input.reset(); sim(0.5); pl.hp = blocked; g.input.press('dodge'); sim(0.1); const b = pl.damage(20, from);
  return { a, b };
});
check('block and dodge protect the player', r.a === 'blocked' && r.b === 'missed', JSON.stringify(r));

r = await ev(() => {
  const g = window.game, out = {};
  g.progress.unlocked = ['shuriken', 'fireball', 'whirlwind', 'clone', 'lightning'];
  const foe = g.enemies.list.find((e) => e.group === 'forest' && e.type === 'brute');
  const home = foe.home; foe.home = { x: -70, z: -6 };
  for (const id of g.progress.unlocked) {
    foe.reset(); foe.pos.set(-70, g.physics.ground(-70, -6, 50), -6); put(-70 - (id === 'whirlwind' ? 3 : 7), -6); g.player.chakra = 100; g.player.cooldowns = {}; g.player.invuln = 99;
    const hp = foe.hp; const used = g.player.useAbility(id); sim(id === 'clone' ? 5 : 0.7);
    out[id] = used && foe.hp < hp;
  }
  foe.home = home; foe.reset();
  return out;
});
check('all five abilities damage enemies', Object.values(r).every(Boolean), JSON.stringify(r));

r = await ev(() => {
  const g = window.game;
  for (const e of g.enemies.list.filter((e) => e.group === 'forest')) if (e.alive) e.damage(9999, null, 0, true);
  sim(1);
  return g.progress.quests.m2.state;
});
check('camp kills complete quest 2', r === 'ready', r);

r = await ev(async () => {
  const g = window.game, p = g.progress, { CAVES } = await import('./js/world/layout.js');
  p.turnIn('m2'); p.accept('m3');
  for (const e of g.enemies.list.filter((e) => e.group === 'river')) e.damage(9999, null, 0, true);
  p.turnIn('m3'); p.accept('m4');
  for (const c of CAVES) { // walk in through the mouth
    put(c.x + Math.sin(c.mouth) * (c.r + 7), c.z + Math.cos(c.mouth) * (c.r + 7));
    for (let i = 0; i < 300; i++) {
      g.cam.yaw = Math.atan2(c.x - g.player.pos.x, c.z - g.player.pos.z);
      if (Math.hypot(c.x - g.player.pos.x, c.z - g.player.pos.z) > 0.7) g.input.keys.add('KeyW'); else g.input.keys.delete('KeyW');
      g.player.invuln = 9; g.step(1 / 60);
    }
    g.input.reset();
  }
  return { visited: p.visited, m4: p.quests.m4.state, scroll: p.items.scroll };
});
check('both caves can be entered; scroll collected', r.visited.length === 2 && r.m4 === 'ready', JSON.stringify(r));
await ev(() => { const g = window.game; g.cam.pitch = 0.3; sim(0.5); });
await page.waitForTimeout(600);
await shot(page, '5-cave');

r = await ev(() => {
  const g = window.game, p = g.progress;
  p.turnIn('m4'); p.accept('m5');
  for (const e of g.enemies.list.filter((e) => e.group === 'mountain')) e.damage(9999, null, 0, true);
  p.turnIn('m5'); p.accept('m6');
  const boss = g.enemies.boss; put(boss.pos.x, boss.pos.z - 7); g.player.invuln = 999; sim(2);
  return { m6: p.quests.m6.state, bossState: boss.state, unlocked: p.unlocked.length };
});
check('main quest chain reaches the boss, which engages', r.m6 === 'active' && r.bossState !== 'idle', JSON.stringify(r));
await page.waitForTimeout(600);
await shot(page, '6-boss');

r = await ev(() => {
  const g = window.game;
  g.enemies.boss.damage(99999, null, 0, true);
  const elder = g.npcs.list.find((n) => n.def.id === 'elder');
  g.menus.talk(elder);
  [...document.querySelectorAll('#panelBody button')].find((b) => b.textContent === 'Claim reward').click();
  const open = g.menus.kind; g.menus.close();
  return { done: g.progress.quests.m6.state, open, bossDead: g.progress.bossDead };
});
check('defeating the boss wins the game', r.done === 'done' && r.open === 'message' && r.bossDead, JSON.stringify(r));

r = await ev(() => {
  const g = window.game, p = g.progress; p.coins = 500; const n = p.items.potion;
  const bought = p.buy('potion') && p.buy('blade'); g.player.hp = 10; g.player.useItem('potion');
  p.accept('herbs'); p.addItem('herb', 5);
  return { bought, potion: p.items.potion - n, hp: g.player.hp, herbs: p.quests.herbs.state, turn: p.turnIn('herbs'), left: p.items.herb };
});
check('shop, inventory and side quest', r.bought && r.potion >= 0 && r.hp === 70 && r.herbs === 'ready' && r.turn && r.left === 0, JSON.stringify(r));

r = await ev(() => {
  const g = window.game; put(0, -12); g.input.press('attack'); g.player.invuln = 0; g.player.damage(99999, null); sim(0.5);
  return { dead: !g.player.alive };
});
await page.waitForTimeout(1500);
await page.click('#panelBody button');
r = await ev(() => { window.sim(0.1); return { alive: window.game.player.alive, hp: window.game.player.hp }; });
check('defeat and respawn', r.alive && r.hp > 0, JSON.stringify(r));

const before = await ev(() => { const g = window.game; put(0, -30); sim(0.2); g.save(); const p = g.progress; return { coins: p.coins, level: p.level, x: g.player.pos.x }; });
await page.reload();
await page.waitForFunction(() => window.game, null, { timeout: 180000 });
await mute(page);
await page.click('#btnContinue');
await page.evaluate(() => { const g = window.game; g.frame = () => {}; window.sim = (t) => { for (let i = 0; i < t * 60; i++) g.step(1 / 60); }; });
r = await ev(() => { const g = window.game; return { coins: g.progress.coins, level: g.progress.level, x: g.player.pos.x, m6: g.progress.quests.m6.state, boss: g.enemies.boss.alive }; });
check('save and load restores progress', r.coins === before.coins && r.level === before.level && Math.abs(r.x - before.x) < 1.5 && r.m6 === 'done' && !r.boss, JSON.stringify(r));

r = await ev(() => { const g = window.game; const out = []; for (const w of ['rain', 'snow', 'storm', 'fog', 'clear']) { g.sky.setWeather(w); g.step(1 / 60); out.push(g.sky.weather); } g.sky.hour = 23; g.step(1 / 60); return { out, night: g.sky.night }; });
check('weather and night', r.out.length === 5 && r.night > 0.9, JSON.stringify(r));
await ev(() => window.game.sky.setWeather('rain'));
await page.waitForTimeout(800);
await shot(page, '7-night-rain');
for (const id of ['#btnBag', '#btnLog', '#btnPause', '#mapWrap']) {
  await page.click(id);
  if (id === '#mapWrap') await shot(page, '8-map');
  await page.click('#panelClose');
}
check('menus open and close', await ev(() => !window.game.menus.open));
r = await ev(() => { const g = window.game; g.sky.hour = 11; g.sky.setWeather('clear'); g.player.spawn(-125, -10); g.cam.ready = false; g.cam.yaw = 0; return true; });
await page.waitForTimeout(800);
await shot(page, '9-forest');
r = await ev(async () => {
  const g = window.game, { HOUSES } = await import('./js/world/layout.js'), h = HOUSES[5];
  g.player.spawn(h.x, h.z + h.d / 2 + 0.7, 3); g.cam.ready = false; g.cam.yaw = 0; g.cam.lift = 0; g.cam.trauma = 0;
  for (let i = 0; i < 90; i++) g.cam.update(1 / 60, g.player, g.input);
  const c = g.cam.camera.position, p = g.player.pos;
  return { inside: g.physics.blocked(c.x, c.y, c.z), feet: p.y, away: Math.hypot(c.x - p.x, c.y - p.y - 1.7, c.z - p.z) };
});
check('camera stays outside walls, player not on a roof', !r.inside && r.away > 3 && r.feet < 4, JSON.stringify(r));
r = await ev(() => {
  const g = window.game;
  const old = JSON.parse(localStorage.getItem('ninjaworld3d.save.v1'));
  delete old.world; old.player.x = 100; old.player.z = 100;
  g.newSession(old);
  return { x: g.player.pos.x, z: g.player.pos.z, coins: g.progress.coins === old.progress.coins, level: g.progress.level === old.progress.level };
});
check('a save from the old map keeps progress and starts in the village', r.x === 0 && r.z === -12 && r.coins && r.level, JSON.stringify(r));

r = await ev(async () => {
  const g = window.game, { ROADS } = await import('./js/world/layout.js');
  g.newSession(null);
  const stuck = [];
  // A bot walks every road, side-stepping street furniture. No road may be a dead end.
  ROADS.forEach((road, n) => {
    if (road.ring) return;
    g.player.spawn(road.p[0][0], road.p[0][1]);
    for (let i = 1; i < road.p.length; i++) {
      const [tx, tz] = road.p[i];
      let best = 1e9, since = 0, side = 1, dodge = 0;
      for (let f = 0; f < 4000; f++) {
        const d = Math.hypot(tx - g.player.pos.x, tz - g.player.pos.z);
        if (d < 5) break;
        if (d < best - 0.5) { best = d; since = f; }
        if (f - since > 90) { dodge = 45; side = -side; since = f; }
        g.cam.yaw = Math.atan2(tx - g.player.pos.x, tz - g.player.pos.z) + (dodge-- > 0 ? side * 1.3 : 0);
        g.input.keys.add('KeyW'); g.player.invuln = 9; g.player.hp = 999; g.step(1 / 60);
        if (g.menus.open) g.menus.close();
      }
      if (Math.hypot(tx - g.player.pos.x, tz - g.player.pos.z) >= 7) { stuck.push({ road: n, point: i, at: [g.player.pos.x | 0, g.player.pos.z | 0] }); break; }
    }
    g.input.reset();
  });
  return stuck;
});
check('every road can be walked end to end', r.length === 0, JSON.stringify(r));

r = await ev(() => {
  const g = window.game, bad = [];
  const inside = (x, z) => g.physics.blocked(x, g.physics.ground(x, z, 0) + 1, z, 0.2);
  for (const n of g.npcs.list) if (inside(n.def.x, n.def.z)) bad.push(n.def.name);
  for (const e of g.enemies.list) if (e.type !== 'dummy' && inside(e.home.x, e.home.z)) bad.push(e.type + ' ' + e.group);
  for (const p of g.effects.pickups) if (inside(p.x, p.z)) bad.push(p.id);
  return bad;
});
check('no NPC, enemy or pickup is stuck inside scenery', r.length === 0, JSON.stringify(r));

r = await ev(() => { const g = window.game; g.menus.close(); document.getElementById('btnNew').click(); return { level: g.progress.level, quests: Object.keys(g.progress.quests).length, dummies: g.enemies.list.filter((e) => e.type === 'dummy' && e.alive).length }; });
check('new game resets everything', r.level === 1 && r.quests === 0 && r.dummies === 4, JSON.stringify(r));
await context.close();

// ---- Android phones and tablets, landscape ----
const SIZES = [[568, 320], [640, 360], [740, 360], [800, 360], [932, 430], [960, 600], [1280, 800], [1366, 1024]];
for (const [width, height] of SIZES) {
  const name = `${width}x${height}`;
  const m = await open({ viewport: { width, height }, deviceScaleFactor: width < 1000 ? 2 : 1, isMobile: true, hasTouch: true });
  await m.page.evaluate(() => {
    window.locks = [];
    screen.orientation.lock = (o) => { window.locks.push(o); return Promise.resolve(); };
  });
  await m.page.tap('#btnNew');
  await m.page.tap('#panelBody button');
  await m.page.waitForTimeout(600);
  const fit = await m.page.evaluate(() => {
    const c = document.querySelector('#view canvas').getBoundingClientRect();
    return { locks: window.locks, full: Math.round(c.width) === innerWidth && Math.round(c.height) === innerHeight && c.x === 0 && c.y === 0,
      aspect: Math.abs(window.game.cam.camera.aspect - innerWidth / innerHeight) < 0.01 };
  });
  check(`${name}: asks for landscape, canvas fills the screen`, fit.locks.includes('landscape') && fit.full && fit.aspect, JSON.stringify(fit));

  const cdp = await m.context.newCDPSession(m.page);
  const centre = (sel) => m.page.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  const joy = await centre('#joy'), jump = await centre('[data-act=jump]');
  const start = await m.page.evaluate(() => window.game.player.pos.z);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...joy, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: joy.x, y: joy.y - 60, id: 1 }] });
  await m.page.waitForTimeout(500);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: joy.x, y: joy.y - 60, id: 1 }, { ...jump, id: 2 }] });
  const air = await m.page.waitForFunction(() => !window.game.player.grounded, null, { timeout: 5000 }).then(() => true, () => false);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const moved = (await m.page.evaluate(() => window.game.player.pos.z)) - start;
  check(`${name}: joystick and jump work together`, moved > 1 && air, `moved ${moved.toFixed(1)}`);

  // Worst case on screen: two quests, boss bar, talk button.
  const problems = await m.page.evaluate(() => {
    const g = window.game, p = g.progress;
    p.accept('m6'); p.accept('herbs'); g.hud.update(); g.running = false;
    document.getElementById('toasts').textContent = '';
    for (const id of ['bossBar', 'btnTalk']) document.getElementById(id).classList.remove('hidden');
    document.getElementById('btnTalk').textContent = '💬 Talk to Merchant Kiko';
    document.querySelector('#bossBar span').textContent = 'Shadow Lord Kurogane';
    const label = (e) => e.id || e.dataset.act || e.className;
    const els = [...document.querySelectorAll('#pad button, #abilities button, #menuBtns button, #mapWrap, #joy, #stats, #tracker, #bossBar, #btnTalk')];
    const out = [];
    for (let i = 0; i < els.length; i++) {
      const a = els[i].getBoundingClientRect();
      if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) out.push('offscreen ' + label(els[i]));
      for (let j = i + 1; j < els.length; j++) {
        const b = els[j].getBoundingClientRect();
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        // Round pad buttons: compare circles, not their square boxes.
        const round = els[i].closest('#pad') && els[j].closest('#pad');
        const clash = round ? Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < (a.width + b.width) / 2 : x > 1 && y > 1;
        if (clash) out.push(`${label(els[i])} / ${label(els[j])}`);
      }
    }
    const pad = document.getElementById('pad').getBoundingClientRect(), stick = document.getElementById('joy').getBoundingClientRect();
    if (!(stick.left < innerWidth / 4 && stick.bottom > innerHeight * 0.75)) out.push('joystick not bottom-left');
    if (!(pad.right > innerWidth * 0.95 && pad.bottom > innerHeight * 0.95)) out.push('buttons not bottom-right');
    return out;
  });
  check(`${name}: no overlaps, everything on screen`, problems.length === 0, problems.join('; '));
  await shot(m.page, name);
  await m.page.evaluate(() => window.game.menus.pause());
  const panel = await m.page.$eval('.card', (e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
  check(`${name}: menu fits`, panel);
  await m.context.close();
}

// ---- Held upright, with a browser that refuses to lock ----
for (const [width, height] of [[390, 844], [800, 1280]]) {
  const name = `${width}x${height}`;
  const m = await open({ viewport: { width, height }, isMobile: true, hasTouch: true });
  await m.page.evaluate(() => (screen.orientation.lock = () => Promise.reject(new Error('NotSupportedError'))));
  const visible = () => m.page.$eval('#rotate', (e) => getComputedStyle(e).display !== 'none');
  const shown = await visible();
  await shot(m.page, 'rotate-' + name);
  await m.page.evaluate(() => window.game.start());
  const t0 = await m.page.evaluate(() => window.game.sky.hour);
  await m.page.waitForTimeout(700);
  const paused = await m.page.evaluate((t) => window.game.sky.hour === t, t0);
  await m.page.tap('#btnRotate');
  await m.page.setViewportSize({ width: height, height: width });
  await m.page.waitForTimeout(700);
  const after = await m.page.evaluate((t) => ({ resumed: window.game.sky.hour > t, aspect: window.game.cam.camera.aspect }), t0);
  check(`${name}: rotate message shows, game waits, resumes when turned`, shown && paused && !(await visible()) && after.resumed && after.aspect > 1, JSON.stringify({ shown, paused, ...after }));
  await m.context.close();
}

check('no console errors or warnings', errors.length === 0, errors.slice(0, 5).join('\n'));
await browser.close();
server.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
