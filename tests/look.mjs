// Renders views of the world with the real bundled Three.js and reports draw cost.
// Usage: node tests/look.mjs <output-dir> [view,view]
import { serve, launch, open } from './harness.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || 'shots';
const only = process.argv[3]?.split(',');
await mkdir(out, { recursive: true });
const { url, server } = await serve();
const browser = await launch();
const { page, errors } = await open(browser, url, { viewport: { width: 960, height: 444 } });
await page.click('#btnNew');
await page.click('#panelBody button');
await page.evaluate(() => (window.game.frame = () => {})); // the script owns rendering

// name, player x, z, camera yaw, pitch, hour, weather
const VIEWS = [
  ['village', 0, -40, 0, 0.22, 10], ['woods', -240, -60, -0.6, 0.18, 10], ['market', 2, -2, 0.55, 0.3, 11], ['hall', 0, 72, 0, 0.1, 15],
  ['overlook', -40, -190, 0.15, 0.55, 9], ['forest', -215, 20, -1.35, 0.15, 11], ['river', 170, -6, 1.57, 0.2, 14],
  ['falls', -62, 390, 0, 0.12, 12], ['pagoda', -130, 222, -1.5, 0.05, 17.4], ['camp', -280, 38, -1.4, 0.3, 12],
  ['night', 0, -60, 0, 0.2, 22], ['mountain', -120, -280, -2.2, 0.15, 10], ['rain', 0, -30, 0, 0.25, 13, 'rain'],
];
for (const [name, x, z, yaw, pitch, hour, weather = 'clear'] of VIEWS) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(([x, z, yaw, pitch, hour, weather]) => {
    const g = window.game;
    g.running = false;
    g.menus.close();
    g.player.spawn(x, z); g.player.invuln = 0; g.player.rig.root.visible = true;
    g.sky.hour = hour; g.sky.setWeather(weather); g.sky.gloom = weather === 'clear' ? 0 : 0.8;
    g.cam.ready = false; g.cam.yaw = yaw; g.cam.pitch = pitch; g.cam.lift = 0;
    g.player.yaw = yaw; g.player.rig.root.rotation.y = yaw;
    for (let i = 0; i < 90; i++) g.step(1 / 60);
    document.getElementById('toasts').textContent = '';
  }, [x, z, yaw, pitch, hour, weather]);
  const info = await page.evaluate(() => {
    const g = window.game; g.cam.camera.updateMatrixWorld(); g.hud.update(); g.minimap.draw();
    g.renderer.render(g.scene, g.cam.camera);
    return { calls: g.renderer.info.render.calls, triangles: g.renderer.info.render.triangles };
  });
  console.log(name.padEnd(10), JSON.stringify(info));
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 });
}
if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 8).join('\n'));
await browser.close();
server.close();
