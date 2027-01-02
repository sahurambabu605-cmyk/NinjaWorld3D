// Renders the character line-ups against a plain backdrop. Usage: node tests/gallery.mjs <output-dir> [names]
import { serve, launch, open } from './harness.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || 'gallery';
const only = process.argv[3]?.split(',');
await mkdir(out, { recursive: true });
const { url, server } = await serve();
const browser = await launch();
const { page, errors } = await open(browser, url, { viewport: { width: 1600, height: 620 } });
await page.evaluate(() => { window.game.frame = () => {}; document.getElementById('title').classList.add('hidden'); });

const SHEETS = {
  player: ['player:0', 'player:1', 'player:2', 'elder', 'merchant', 'healer', 'smith'],
  town: ['scout', 'kid', 'farmer', 'aunt', 'guard', 'Hana', 'Old Ume', 'Daichi', 'Rin'],
  town2: ['Kenta', 'Nao', 'Shiro', 'Emi', 'Botan', 'Kiri', 'Teacher', 'Yuta', 'Mei'],
  ninja: ['Beginner', 'Advanced', 'Elite', 'Masked', 'Sword', 'Medic', 'Swift', 'Sage', 'Gate'],
  enemies: ['grunt', 'archer', 'stalker', 'ronin', 'brute', 'boss', 'legend'],
  faces: ['player:0', 'healer', 'kid', 'Rin', 'elder', 'Elite'],
  backs: ['player:0', 'Elite', 'elder', 'Sword', 'ronin'],
  poses: ['pose:idle', 'pose:run', 'pose:sprint', 'pose:jump', 'pose:slash', 'pose:punch', 'pose:kick', 'pose:block', 'pose:roll', 'pose:sit', 'pose:dead'],
};
for (const [sheet, names] of Object.entries(SHEETS)) {
  if (only && !only.includes(sheet)) continue;
  const stats = await page.evaluate(async ([sheet, names]) => {
    const g = window.game, THREE = g.THREE;
    const { PEOPLE, ENEMY_LOOKS, playerSpec } = await import('./js/character/catalog.js');
    const { animate } = await import('./js/entities/models.js');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8fb4dd);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a70, 1.6));
    const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
    sun.position.set(2, 4, 5);
    scene.add(sun);
    const gap = sheet === 'faces' ? 0.75 : sheet === 'poses' ? 1.5 : 1.35;
    let tris = 0;
    names.forEach((name, i) => {
      const [kind, arg] = name.split(':');
      const spec = kind === 'player' ? playerSpec({ top: [0, 1, 5][+arg], hairStyle: [0, 3, 4][+arg], hair: [0, 4, 2][+arg], accent: [0, 2, 3][+arg] })
        : kind === 'pose' ? playerSpec() : PEOPLE[name] || ENEMY_LOOKS[name][0];
      const rig = g.models.character(spec);
      g.models.lod(rig, 3);
      scene.add(rig.root);
      rig.root.position.x = (i - (names.length - 1) / 2) * gap;
      rig.root.rotation.y = sheet === 'backs' ? Math.PI - 0.5 : kind === 'pose' ? 0.9 : 0;
      const s = { speed: 0, grounded: true, attack: -1, roll: -1, dead: -1, stoop: spec.stoop };
      const P = { run: { speed: 7 }, sprint: { speed: 11.5 }, jump: { grounded: false }, slash: { attack: 0.3, style: 'sword' }, punch: { attack: 0.8, style: 'punch' }, kick: { attack: 0.8, style: 'kick' }, block: { block: true }, roll: { roll: 0.3 }, sit: { sit: true }, dead: { dead: 2 } };
      if (kind === 'pose') Object.assign(s, P[arg]);
      rig.state.blink = 9;
      for (let f = 0; f < 60; f++) animate(rig, s, 1 / 60);
      rig.state.blink = 9;
      tris += rig.mesh.geometry.attributes.position.count / 3;
    });
    const cam = new THREE.PerspectiveCamera(24, 1600 / 620, 0.1, 100);
    const width = names.length * gap + 0.4;
    const dist = Math.max(width / (2 * Math.tan((12 * Math.PI) / 180) * (1600 / 620)), sheet === 'faces' ? 0 : 7);
    if (sheet === 'faces') { cam.position.set(0, 1.9, width / (2 * Math.tan((12 * Math.PI) / 180) * (1600 / 620))); cam.lookAt(0, 1.75, 0); }
    else { cam.position.set(0, 1.9, dist); cam.lookAt(0, 1.2, 0); }
    g.renderer.setPixelRatio(1);
    g.renderer.setSize(1600, 620, false);
    g.renderer.render(scene, cam);
    return { tris: Math.round(tris / names.length), calls: g.renderer.info.render.calls };
  }, [sheet, names]);
  console.log(sheet.padEnd(8), JSON.stringify(stats));
  await page.screenshot({ path: `${out}/${sheet}.png`, timeout: 180000 });
}
if (errors.length) console.log('ERRORS:\n' + [...new Set(errors)].slice(0, 5).join('\n'));
await browser.close();
server.close();
