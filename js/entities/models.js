// Jointed anime-style characters built from primitives, plus their animation.
import { clamp } from '../core/utils.js';
import { createGeom } from '../world/geom.js';

export function createModels(THREE, toon) {
  const cache = new Map();
  const geo = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
  const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  const ball = (r) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12));
  const cone = (r, h) => geo(`k${r},${h}`, () => new THREE.ConeGeometry(r, h, 7));
  const limbGeo = (r, h) => geo(`l${r},${h}`, () => new THREE.CapsuleGeometry(r, h, 3, 10));
  const chest = () => geo('chest', () => new THREE.CylinderGeometry(0.33, 0.25, 0.68, 12).scale(1, 1, 0.64));
  const { Batch } = createGeom(THREE);
  const outline = new THREE.MeshBasicMaterial({ color: 0x120c1c, side: THREE.BackSide });
  // Outlines are the back faces of a slightly inflated copy.
  outline.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * 0.018;'); };
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false });
  const shadowGeo = new THREE.CircleGeometry(0.55, 14);

  function part(parent, g, color, x, y, z, ink = true) {
    const m = new THREE.Object3D();
    m.position.set(x, y, z);
    m.userData = { g, color, ink };
    parent.add(m);
    return m;
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  /** Bakes the parts hanging off each joint into one coloured mesh plus one outline. */
  function bake(group) {
    const solid = new Batch(), ink = new Batch();
    for (const child of [...group.children]) {
      if (child.isGroup) { bake(child); continue; }
      const { g, color, ink: lined } = child.userData;
      const o = { x: child.position.x, y: child.position.y, z: child.position.z, rx: child.rotation.x, ry: child.rotation.y, rz: child.rotation.z };
      solid.add(g, color, o);
      if (lined) ink.add(g, color, o);
      group.remove(child);
    }
    if (solid.empty) return;
    const mesh = new THREE.Mesh(solid.geometry(), toon(0xffffff, { vertexColors: true }));
    mesh.castShadow = true;
    group.add(mesh);
    if (!ink.empty) group.add(new THREE.Mesh(ink.geometry(), outline));
  }

  function ninja({ suit, hair, band = 0xd8382f, skin = 0xffd2ad, sword = true, scale = 1, mask = false }) {
    const root = new THREE.Group();
    const body = joint(root, 0, 0, 0);           // bobbing / rolling pivot
    const hips = joint(body, 0, 0.95, 0);
    part(hips, limbGeo(0.16, 0.18), 0x2a2233, 0, 0, 0).rotation.z = Math.PI / 2;
    const torso = joint(hips, 0, 0.1, 0);
    part(torso, chest(), suit, 0, 0.34, 0);
    part(torso, box(0.52, 0.12, 0.35), band, 0, 0.08, 0, false);
    part(torso, box(0.08, 0.5, 0.02), 0x2a2233, 0, 0.38, 0.2, false);
    const head = joint(torso, 0, 0.72, 0);
    part(head, ball(0.29), skin, 0, 0.23, 0);
    for (const s of [-1, 1]) {
      part(head, box(0.1, 0.11, 0.03), 0xffffff, s * 0.11, 0.22, 0.27, false);
      part(head, box(0.065, 0.09, 0.03), 0x2a2a6a, s * 0.11, 0.215, 0.285, false);
      part(head, box(0.12, 0.025, 0.03), 0x241a3a, s * 0.11, 0.3, 0.282, false);
    }
    part(head, box(0.54, 0.11, 0.54), band, 0, 0.37, 0, false);
    part(head, box(0.22, 0.09, 0.03), 0xc9d2dd, 0, 0.37, 0.28, false);
    if (mask) part(head, box(0.42, 0.18, 0.3), 0x221a2e, 0, 0.09, 0.14, false);
    // Spiky anime hair.
    part(head, ball(0.27), hair, 0, 0.36, -0.05, false);
    [[0, 0.63, 0, 0, 0], [-0.18, 0.55, 0, 0, 0.7], [0.18, 0.55, 0, 0, -0.7], [0, 0.5, -0.24, -0.9, 0], [-0.14, 0.34, -0.28, -1.5, 0.4], [0.14, 0.34, -0.28, -1.5, -0.4], [0.08, 0.55, 0.17, 0.8, -0.3]]
      .forEach(([x, y, z, rx, rz]) => part(head, cone(0.12, 0.3), hair, x, y, z, false).rotation.set(rx, 0, rz));
    const limb = (parent, x, y, w, len, color, endColor) => {
      const top = joint(parent, x, y, 0);
      part(top, limbGeo(w / 2, len - w / 2), color, 0, -len / 2, 0);
      const low = joint(top, 0, -len, 0);
      part(low, limbGeo(w * 0.43, len - w / 2), color, 0, -len / 2, 0);
      part(low, box(w, 0.13, w * 1.25), endColor, 0, -len, 0.03, false);
      return [top, low];
    };
    const [armL, foreL] = limb(torso, 0.39, 0.6, 0.17, 0.34, suit, skin);
    const [armR, foreR] = limb(torso, -0.39, 0.6, 0.17, 0.34, suit, skin);
    const [legL, shinL] = limb(hips, 0.16, -0.05, 0.21, 0.43, 0x2f2840, 0x17121f);
    const [legR, shinR] = limb(hips, -0.16, -0.05, 0.21, 0.43, 0x2f2840, 0x17121f);
    let blade = null;
    if (sword) {
      blade = joint(foreR, 0, -0.36, 0.02);
      part(blade, box(0.08, 0.08, 0.26), 0x5b2d6e, 0, 0, 0.05, false);
      part(blade, box(0.22, 0.2, 0.05), 0xe8b93c, 0, 0, 0.2, false);
      part(blade, box(0.04, 0.11, 0.95), 0xdfe9f5, 0, 0, 0.7);
      part(torso, box(0.12, 0.95, 0.09), 0x3b2430, 0.1, 0.35, -0.24, false).rotation.z = 0.6;
    }
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.06;
    root.add(shadow);
    bake(body);
    root.scale.set(scale, scale, scale);
    return { root, body, hips, torso, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR, blade, shadow, phase: 0, scale };
  }

  function dummy() {
    const root = new THREE.Group();
    const body = joint(root, 0, 0, 0);
    part(body, box(0.22, 1.2, 0.22), 0x6e4327, 0, 0.6, 0);
    part(body, box(0.62, 0.8, 0.45), 0xd8b56a, 0, 1.25, 0);
    part(body, box(1.3, 0.16, 0.16), 0x6e4327, 0, 1.45, 0, false);
    part(body, ball(0.3), 0xd8b56a, 0, 1.95, 0);
    part(body, box(0.34, 0.34, 0.03), 0xd8382f, 0, 1.25, 0.24, false);
    bake(body);
    return { root, body, phase: 0, scale: 1 };
  }

  const setOutlines = (on) => { outline.visible = on; };

  return { ninja, dummy, setOutlines };
}

/**
 * Poses a rig. state: { speed, grounded, attack (0..1 or -1), combo, block, roll (0..1 or -1),
 * cast, hurt, dead (seconds or -1), windup }
 */
export function animate(rig, s, dt) {
  if (!rig.hips) return;
  rig.phase += dt * (2 + s.speed * 1.35);
  const run = clamp(s.speed / 7, 0, 1.4), sw = Math.sin(rig.phase) * Math.min(run, 1) * 1.05;
  const breathe = Math.sin(rig.phase) * 0.03 * (1 - Math.min(run, 1));
  let armLx = -sw, armRx = sw, foreLx = -0.25 - run * 0.7, foreRx = -0.35 - run * 0.5;
  let legLx = sw, legRx = -sw, shinL = Math.max(0, -Math.cos(rig.phase)) * run * 1.3, shinR = Math.max(0, Math.cos(rig.phase)) * run * 1.3;
  let lean = run * 0.2, twist = 0, armLz = 0.08, armRz = -0.08, bodyY = Math.abs(Math.cos(rig.phase)) * 0.07 * run + breathe, rollX = 0, headX = -lean * 0.6;
  if (run > 1.05) { armLx = armRx = 1.15; lean = 0.55; headX = -0.4; }   // the classic ninja sprint
  if (!s.grounded) { legLx = -0.7; legRx = 0.35; shinL = 1.3; shinR = 0.6; armLx = -0.4; armLz = 0.9; armRz = -0.9; armRx = 0.2; }
  if (s.windup) { armRx = -2.7; foreRx = -0.6; twist = 0.5; lean = -0.1; }
  if (s.attack >= 0) {
    const k = Math.min(1, s.attack / 0.6), e = 1 - (1 - k) * (1 - k);
    if (s.combo === 1) { armRx = -1.45; armRz = -1.5 + e * 2.3; twist = -0.8 + e * 1.5; foreRx = -0.2; }
    else if (s.combo === 2) { armRx = -3 + e * 2.6; armLx = -3 + e * 2.6; foreRx = -0.2; foreLx = -0.2; lean = -0.25 + e * 0.75; }
    else { armRx = -2.6 + e * 2.3; armRz = -0.6 + e * 0.9; twist = 0.8 - e * 1.5; foreRx = -0.3; }
  }
  if (s.cast) { armLx = armRx = -1.55; foreLx = foreRx = -0.4; armLz = -0.3; armRz = 0.3; }
  if (s.block) { armRx = -1.3; foreRx = -1.3; armRz = 0.55; armLx = -1.2; foreLx = -1.2; armLz = -0.55; lean = 0.15; legLx = -0.3; shinL = 0.5; }
  if (s.hurt) { lean = -0.35; headX = -0.3; }
  if (s.roll >= 0) { rollX = s.roll * Math.PI * 2; legLx = legRx = -1.6; shinL = shinR = 2; armLx = armRx = -1.2; bodyY = -0.1; }

  rig.body.position.y = bodyY + (s.roll >= 0 ? 0.55 : 0);
  rig.hips.position.y = s.roll >= 0 ? 0.3 : 0.95;
  rig.body.rotation.x = rollX;
  if (s.dead >= 0) { const k = Math.min(1, s.dead * 2.5); rig.body.rotation.x = -k * 1.5; rig.body.position.y = k * 0.25; }
  rig.torso.rotation.set(lean, twist, 0);
  rig.head.rotation.x = headX;
  rig.armL.rotation.set(armLx, 0, armLz);
  rig.armR.rotation.set(armRx, 0, armRz);
  rig.foreL.rotation.x = foreLx;
  rig.foreR.rotation.x = foreRx;
  rig.legL.rotation.x = legLx;
  rig.legR.rotation.x = legRx;
  rig.shinL.rotation.x = shinL;
  rig.shinR.rotation.x = shinR;
}
