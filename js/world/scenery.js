// Village, nature, camps and caves. Static meshes are merged per colour and
// map chunk to keep draw calls low on phones.
import { rng, noise } from '../core/utils.js';
import { terrainHeight } from './terrain.js';
import { HALF, VILLAGE, CAMPS, CAVES, BRIDGES, TRAINING, riverX } from './layout.js';

export function buildScenery(THREE, toon, physics) {
  const root = new THREE.Group();
  const rand = rng(1337);
  const geoCache = new Map();
  const cached = (key, make) => geoCache.get(key) || (geoCache.set(key, make()), geoCache.get(key));
  const box = (w, h, d) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  const cyl = (rt, rb, h, s = 8) => cached(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
  const cone = (r, h, s = 8) => cached(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
  const ball = (r) => cached(`s${r}`, () => new THREE.SphereGeometry(r, 7, 5));

  // ---- batching ----
  const buckets = new Map();
  const dummy = new THREE.Object3D();
  function put(geo, color, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    const key = color + '|' + Math.floor((x + HALF) / 80) + '|' + Math.floor((z + HALF) / 80);
    if (!buckets.has(key)) buckets.set(key, { color, parts: [] });
    buckets.get(key).parts.push([geo, dummy.matrix.clone()]);
  }
  function flush() {
    for (const { color, parts } of buckets.values()) {
      const pos = [], nor = [];
      for (const [geo, matrix] of parts) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(matrix);
        const p = g.attributes.position.array, n = g.attributes.normal.array;
        for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
        g.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      root.add(new THREE.Mesh(merged, toon(color)));
    }
    buckets.clear();
  }

  // Glowing things (lanterns, windows, fires) change brightness with the sun.
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc766 });
  const flames = [];
  const glow = (geo, x, y, z) => { const m = new THREE.Mesh(geo, glowMat); m.position.set(x, y, z); root.add(m); return m; };
  const fire = (x, z) => {
    const y = terrainHeight(x, z);
    for (let i = 0; i < 5; i++) put(cyl(0.15, 0.15, 1.4), 0x5a3a22, x, y + 0.2, z, i * 1.25, 1, 1, 1, Math.PI / 2.4);
    const f = new THREE.Mesh(cone(0.55, 1.4), new THREE.MeshBasicMaterial({ color: 0xff7b24 }));
    f.position.set(x, y + 0.9, z); root.add(f); flames.push(f);
    physics.addCircle(x, z, 0.7, y + 0.8);
  };

  // ---- village ----
  function house(x, z, w, d, hgt, wall, roof) {
    const y = VILLAGE.h;
    put(box(w + 0.6, 0.5, d + 0.6), 0x8a7f72, x, y + 0.25, z);
    put(box(w, hgt, d), wall, x, y + hgt / 2 + 0.4, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(box(0.35, hgt, 0.35), 0x5b3a29, x + sx * w / 2, y + hgt / 2 + 0.4, z + sz * d / 2);
    put(box(w + 2, 0.4, d + 2), roof, x, y + hgt + 0.6, z);
    put(cone(0.72, 1, 4), roof, x, y + hgt + 2.0, z, Math.PI / 4, w + 1, 2.4, d + 1);
    const front = z > 8 ? -1 : 1;
    put(box(1.5, 2.3, 0.2), 0x4a2e20, x, y + 1.55, z + front * (d / 2 + 0.05));
    for (const sx of [-1, 1]) glow(box(1, 0.9, 0.12), x + sx * w * 0.3, y + 2.2, z + front * (d / 2 + 0.06));
    physics.addBox(x, z, w / 2 + 0.2, d / 2 + 0.2, y + hgt + 0.8);
  }
  const roofs = [0xc4453c, 0x2f6f8f, 0x4f8a4a, 0x8c4a9e, 0xd9822b];
  const walls = [0xf2e3c2, 0xe9d0b0, 0xdfe6d8, 0xf0d7d0];
  [[-24, 22], [-40, 8], [-22, 38], [18, 34], [36, 22], [40, -22], [22, -34], [-20, -44], [8, -46], [-44, -14], [30, 6], [44, 8]]
    .forEach(([x, z], i) => house(x, z, 8 + (i % 3), 7 + (i % 2), 3.6 + (i % 4) * 0.35, walls[i % 4], roofs[i % 5]));
  // Elder's hall with a two-tier roof.
  house(0, 42, 16, 10, 5, 0xf6ead0, 0xb3362f);
  put(box(9, 2.6, 6), 0xf6ead0, 0, VILLAGE.h + 8.4, 42);
  put(cone(0.72, 1, 4), 0xb3362f, 0, VILLAGE.h + 11, 42, Math.PI / 4, 12, 2.8, 9);

  // Torii gates, lanterns, stalls, well and palisade.
  for (const [x, z, ry] of [[0, -56, 0], [0, 56, 0], [-56, -6, Math.PI / 2], [56, -6, Math.PI / 2]]) {
    const y = terrainHeight(x, z), ax = ry ? 0 : 1, az = ry ? 1 : 0;
    for (const s of [-1, 1]) {
      put(cyl(0.42, 0.5, 7), 0xd2362b, x + ax * s * 4, y + 3.5, z + az * s * 4);
      physics.addCircle(x + ax * s * 4, z + az * s * 4, 0.55, y + 7);
    }
    put(box(11, 0.55, 0.8), 0x2b1b1b, x, y + 7.2, z, ry);
    put(box(9.4, 0.4, 0.5), 0xd2362b, x, y + 6.1, z, ry);
  }
  for (const [x, z] of [[-6, -20], [6, -20], [-6, 26], [6, 26], [-22, -2], [22, -12], [-6, -44], [6, -40]]) {
    const y = terrainHeight(x, z);
    put(cyl(0.12, 0.16, 2.6), 0x3b2a22, x, y + 1.3, z);
    glow(box(0.6, 0.75, 0.6), x, y + 2.9, z);
    put(cone(0.65, 0.4, 4), 0x2b1b1b, x, y + 3.45, z, Math.PI / 4);
    physics.addCircle(x, z, 0.25, y + 3);
  }
  for (const [x, z, c] of [[14, 6, 0xe8574a], [14, 16, 0x3f8fd0], [-14, 14, 0xe5b93c]]) {
    const y = VILLAGE.h;
    put(box(3.6, 1, 1.6), 0x8b5a35, x, y + 0.5, z);
    for (const s of [-1.7, 1.7]) put(cyl(0.1, 0.1, 3), 0x5b3a29, x + s, y + 1.5, z);
    put(box(4.4, 0.25, 2.8), c, x, y + 3.1, z, 0, 1, 1, 1, 0.15);
    for (let i = 0; i < 5; i++) put(ball(0.25), [0xe8574a, 0xf0a030, 0x7ac74f][i % 3], x - 1.2 + i * 0.6, y + 1.2, z);
    physics.addBox(x, z, 1.8, 0.8, y + 1);
  }
  put(cyl(1.6, 1.8, 1.1, 10), 0x9a9aa6, 0, VILLAGE.h + 0.55, 12);
  put(cyl(1.3, 1.3, 0.1, 10), 0x3fa9d6, 0, VILLAGE.h + 1.12, 12);
  physics.addCircle(0, 12, 1.7, VILLAGE.h + 1.1);
  for (let i = 0; i < 150; i++) {
    const a = (i / 150) * Math.PI * 2, x = Math.sin(a) * 60, z = Math.cos(a) * 60;
    if (Math.abs(x) < 8 || Math.abs(z + 6) < 8) continue;
    const y = terrainHeight(x, z);
    put(cyl(0.55, 0.65, 3.4, 6), 0x8a5a36, x, y + 1.5, z);
    put(cone(0.6, 0.9, 6), 0x6e4327, x, y + 3.6, z);
    physics.addCircle(x, z, 1.15, y + 3.8);
  }
  // Training yard fence posts.
  for (let i = -3; i <= 3; i++) {
    const x = TRAINING.x + i * 3, z = TRAINING.z - 8;
    put(cyl(0.25, 0.25, 1.3), 0x6e4327, x, terrainHeight(x, z) + 0.65, z);
    physics.addCircle(x, z, 0.3, terrainHeight(x, z) + 1.3);
  }

  // ---- bridges ----
  for (const bz of BRIDGES) {
    const cx = riverX(bz), deck = 2.2;
    for (let x = cx - 21; x <= cx + 21; x += 1.5) {
      const g = terrainHeight(x, bz);
      if (g > deck) continue;
      put(box(1.45, 0.3, 6), 0xa9693c, x, deck - 0.15, bz);
      physics.addBox(x, bz, 0.8, 3, deck, true);
      for (const s of [-3, 3]) {
        put(box(1.45, 0.18, 0.18), 0xc83b30, x, deck + 1, bz + s);
        put(box(0.2, 1.1, 0.2), 0x8d2a22, x, deck + 0.5, bz + s);
      }
      if (Math.round(x - cx) % 6 === 0) put(cyl(0.3, 0.3, deck - g), 0x5b3a29, x, (deck + g) / 2, bz);
    }
  }

  // ---- enemy camps ----
  for (const [key, c] of Object.entries(CAMPS)) {
    const dark = key === 'fortress';
    for (let i = 0; i < (dark ? 6 : 4); i++) {
      const a = (i / (dark ? 6 : 4)) * Math.PI * 2 + 0.7, x = c.x + Math.sin(a) * c.r * 0.72, z = c.z + Math.cos(a) * c.r * 0.72;
      const y = terrainHeight(x, z);
      put(cone(2.6, 3.4, 6), dark ? 0x3a2350 : 0x9c7b4f, x, y + 1.7, z);
      put(box(0.9, 1.5, 0.2), 0x22160f, x - Math.sin(a) * 2.1, y + 0.75, z - Math.cos(a) * 2.1, a);
      physics.addCircle(x, z, 2.1, y + 2.6);
    }
    fire(c.x, c.z);
    // Banner and a palisade with wide gaps.
    const by = terrainHeight(c.x, c.z + 6);
    put(cyl(0.15, 0.15, 7), 0x3b2a22, c.x, by + 3.5, c.z + 6);
    put(box(2.2, 2.8, 0.1), dark ? 0x7a1030 : 0xa8322d, c.x + 1.2, by + 5.4, c.z + 6);
    physics.addCircle(c.x, c.z + 6, 0.3, by + 7);
    for (let i = 0; i < 80; i++) {
      const a = (i / 80) * Math.PI * 2;
      if (i % 20 < 7) continue;
      const x = c.x + Math.sin(a) * c.r, z = c.z + Math.cos(a) * c.r, y = terrainHeight(x, z);
      put(cone(0.55, dark ? 4.4 : 2.8, 6), dark ? 0x2a1d33 : 0x70482c, x, y + (dark ? 2.2 : 1.4), z);
      physics.addCircle(x, z, 0.65, y + (dark ? 4 : 2.5));
    }
  }

  // ---- hidden caves: a ring of boulders under a rock dome ----
  for (const cave of CAVES) {
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const off = Math.abs(Math.atan2(Math.sin(a - cave.mouth), Math.cos(a - cave.mouth)));
      if (off < 0.42) continue;
      const x = cave.x + Math.sin(a) * cave.r, z = cave.z + Math.cos(a) * cave.r;
      put(ball(2), i % 2 ? 0x6d6877 : 0x5d5868, x, cave.h + 1.2, z, i, 1.1, 1.6, 1.1);
      put(ball(2), 0x565164, cave.x + Math.sin(a) * cave.r * 0.72, cave.h + 6, cave.z + Math.cos(a) * cave.r * 0.72, i, 1.5, 0.9, 1.5);
      physics.addCircle(x, z, 1.7, cave.h + 9);
    }
    put(ball(4), 0x4f4a5c, cave.x, cave.h + 8.2, cave.z, 0, 1.9, 0.6, 1.9);
    for (let i = 0; i < 7; i++) {
      const a = cave.mouth + 1 + i * 0.7;
      glow(cone(0.28, 1.1, 5), cave.x + Math.sin(a) * (cave.r - 2.6), cave.h + 0.55, cave.z + Math.cos(a) * (cave.r - 2.6));
    }
  }
  flush();

  // ---- forests, rocks and grass (instanced, chunked for culling) ----
  const spots = { pine: [], sakura: [], rock: [], grass: [] };
  const clear = (x, z, pad) =>
    Math.hypot(x, z) > VILLAGE.r + 6 + pad &&
    Math.abs(x - riverX(z)) > 14 &&
    !(Math.abs(z + 6) < 6 && Math.abs(x) < 130) && !(Math.abs(z - 118) < 6 && x > 40 && x < 140) &&
    Object.values(CAMPS).every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 4 + pad) &&
    CAVES.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + 6);
  for (let i = 0; i < 9000; i++) {
    const x = (rand() - 0.5) * 440, z = (rand() - 0.5) * 440, h = terrainHeight(x, z), s = 0.8 + rand() * 0.8;
    if (h < 0.8) continue;
    const dense = noise(x * 0.025 + 7, z * 0.025 + 3);
    if (i < 3200) {
      if (h < 30 && clear(x, z, 0) && (dense > 0.5 || rand() < 0.08) && spots.pine.length < 850) {
        const list = rand() < 0.14 && h < 12 ? spots.sakura : spots.pine;
        list.push([x, h, z, s]);
        physics.addCircle(x, z, 0.55 * s, h + 7 * s);
      }
    } else if (i < 3600) {
      if (clear(x, z, 0)) { spots.rock.push([x, h, z, s]); physics.addCircle(x, z, 1.1 * s, h + 1.0 * s); }
    } else if (h < 20 && spots.grass.length < 2400) spots.grass.push([x, h, z, s]);
  }
  // Cherry trees inside the village.
  for (const [x, z] of [[-12, -12], [12, -16], [-32, -4], [26, 44], [-36, 30], [34, -6]]) {
    spots.sakura.push([x, VILLAGE.h, z, 1.1]);
    physics.addCircle(x, z, 0.6, VILLAGE.h + 7);
  }

  function instanced(list, geo, color, place) {
    const cells = new Map();
    for (const s of list) {
      const k = Math.floor((s[0] + HALF) / 80) + ',' + Math.floor((s[2] + HALF) / 80);
      (cells.get(k) || cells.set(k, []).get(k)).push(s);
    }
    for (const items of cells.values()) {
      const mesh = new THREE.InstancedMesh(geo, toon(color), items.length);
      items.forEach((s, i) => { place(dummy, s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();
      root.add(mesh);
    }
  }
  const at = (lift, sx = 1, sy = 1) => (d, [x, y, z, s]) => {
    d.position.set(x, y + lift * s, z); d.rotation.set(0, x * 7.3, 0); d.scale.set(s * sx, s * sy, s * sx);
  };
  instanced([...spots.pine, ...spots.sakura], cyl(0.25, 0.45, 3, 6), 0x6b4630, at(1.5));
  instanced(spots.pine, cone(2.4, 3.6, 7), 0x2f7d4f, at(3.9));
  instanced(spots.pine, cone(1.7, 3, 7), 0x43985c, at(6));
  instanced(spots.sakura, ball(2.1), 0xffa9c9, at(4.2, 1.15, 0.85));
  instanced(spots.sakura, ball(1.4), 0xffc6dc, at(5.6));
  instanced(spots.rock, ball(1.1), 0x8c8794, at(0.25, 1.1, 0.75));
  instanced(spots.grass, cone(0.28, 0.75, 4), 0x6fbe4a, at(0.3));

  // ---- water ----
  const water = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshBasicMaterial({ color: 0x3fb6e8, transparent: true, opacity: 0.7 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  root.add(water);

  return {
    root,
    update(t, night) {
      glowMat.color.setRGB(0.45 + night * 0.55, 0.3 + night * 0.45, 0.16 + night * 0.2, THREE.SRGBColorSpace);
      flames.forEach((f, i) => f.scale.set(1, 0.85 + Math.sin(t * 11 + i) * 0.2, 1));
      water.position.y = Math.sin(t * 0.9) * 0.08;
    },
  };
}
