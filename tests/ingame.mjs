// Screenshots of characters in the running game. Usage: node tests/ingame.mjs <output-dir>
import { serve, launch, open } from './harness.mjs';
import { mkdir } from 'node:fs/promises';
const out = process.argv[2] || 'ingame';
await mkdir(out, { recursive: true });
const { url, server } = await serve();
const browser = await launch();
const { page, errors } = await open(browser, url, { viewport: { width: 960, height: 480 } });
await page.evaluate(() => {
  localStorage.clear();
  const g = window.game;
  g.newSession(null);
  g.running = true;
  document.getElementById('title').classList.add('hidden');
  g.frame = () => {};
  g.menus.close();
  window.step = (s) => { for (let i = 0; i < s * 30; i++) g.step(1 / 30); };
  window.put = (x, z) => { g.player.spawn(x, z); g.player.invuln = 99; g.cam.ready = false; };
  window.draw = () => { g.cam.camera.updateMatrixWorld(); g.hud.update(); g.animateWorld(g.player.pos); g.renderer.render(g.scene, g.cam.camera); return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }; };
});
const VIEWS = {
  office: () => { put(0, 88); const g = window.game; g.cam.yaw = 0; g.input.keys.add('KeyW'); step(2.5); g.input.reset(); step(1); },
  talk: () => { const g = window.game; g.talk(); step(1.5); },
  wardrobe: () => { const g = window.game; g.menus.close(); put(0, -14); step(0.3); g.menus.wardrobe(); step(1.5); },
  village: () => { const g = window.game; g.menus.close(); put(2, -2); g.cam.yaw = 0; g.cam.pitch = 0.22; step(2); },
  academy: () => { put(-44, -50); const g = window.game; g.cam.yaw = 0; step(2.15); },
  fight: () => { const g = window.game; const e = g.enemies.list.find((n) => n.group === 'forest'); put(e.pos.x, e.pos.z - 5); g.cam.yaw = 0; step(1.6); },
  boss: () => { const g = window.game; const e = g.enemies.boss; put(e.pos.x, e.pos.z - 7); g.cam.yaw = 0; step(1.6); },
};
for (const [name, fn] of Object.entries(VIEWS)) {
  await page.evaluate(fn);
  const info = await page.evaluate(() => window.draw());
  console.log(name.padEnd(9), JSON.stringify(info));
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 180000 });
}
if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 5).join('\n'));
await browser.close();
server.close();
