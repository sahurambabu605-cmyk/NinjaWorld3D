// Timber-framed houses with tiled roofs, the village, camps, caves, bridges and landmarks.
import { rng, noise } from '../core/utils.js';
import { HALF, VILLAGE, CAMPS, CAVES, BRIDGES, TRAINING, LANDMARKS, HOUSES, HALL, riverX, roadDist } from './layout.js';
import { terrainHeight } from './terrain.js';
import { windy } from './shaders.js';

const SECTOR = 150;

export function buildStructures(THREE, geom, textures, physics) {
  const root = new THREE.Group();
  const rand = rng(1337);
  const { Batch } = geom;
  const D = textures.DETAIL;

  const materials = {
    plaster: new THREE.MeshLambertMaterial({ map: textures.plaster, vertexColors: true }),
    wood: new THREE.MeshLambertMaterial({ map: textures.wood, vertexColors: true }),
    roof: new THREE.MeshLambertMaterial({ map: textures.tiles, vertexColors: true, side: THREE.DoubleSide }),
    stone: new THREE.MeshLambertMaterial({ map: textures.rock, vertexColors: true }),
    detail: new THREE.MeshLambertMaterial({ map: textures.detail, vertexColors: true, side: THREE.DoubleSide }),
    cloth: windy(new THREE.MeshLambertMaterial({ map: textures.detail, vertexColors: true, side: THREE.DoubleSide })),
  };
  const sectors = new Map();
  function batch(mat, x, z) {
    const key = Math.floor((x + HALF) / SECTOR) + ',' + Math.floor((z + HALF) / SECTOR);
    let s = sectors.get(key);
    if (!s) sectors.set(key, (s = { x: Math.floor((x + HALF) / SECTOR) * SECTOR - HALF + SECTOR / 2, z: Math.floor((z + HALF) / SECTOR) * SECTOR - HALF + SECTOR / 2, batches: {} }));
    return s.batches[mat] || (s.batches[mat] = new Batch());
  }

  const geos = new Map();
  const cached = (k, make) => geos.get(k) || (geos.set(k, make()), geos.get(k));
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const PLANE = new THREE.PlaneGeometry(1, 1);
  const cyl = (rt, rb, s = 10) => cached(`c${rt},${rb},${s}`, () => new THREE.CylinderGeometry(rt, rb, 1, s));
  const cone = (s) => cached(`k${s}`, () => new THREE.ConeGeometry(1, 1, s));
  const ball = cached('ball', () => new THREE.IcosahedronGeometry(1, 1));

  const box = (mat, color, x, y, z, w, h, d, extra = {}) => batch(mat, x, z).add(BOX, color, { x, y, z, sx: w, sy: h, sz: d, ...extra });
  const post = (mat, color, x, y, z, r, h, extra = {}) => batch(mat, x, z).add(cyl(0.9, 1), color, { x, y, z, sx: r, sy: h, sz: r, ...extra });
  const card = (cell, x, y, z, w, h, ry = 0, mat = 'detail', extra = {}) =>
    batch(mat, x, z).add(PLANE, 0xffffff, { x, y, z, sx: w, sy: h, ry, rect: D[cell], ...extra });

  // Glowing windows, lanterns and fires are brighter at night.
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffc766 });
  const glowBatches = new Map();
  const glow = (x, y, z, w, h, d) => {
    const key = Math.floor((x + HALF) / SECTOR) + ',' + Math.floor((z + HALF) / SECTOR);
    (glowBatches.get(key) || glowBatches.set(key, new Batch()).get(key)).add(BOX, 0xffffff, { x, y, z, sx: w, sy: h, sz: d });
  };
  const fires = [], smokes = [], flameGeo = new THREE.ConeGeometry(0.55, 1.5, 7);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa032, transparent: true, opacity: 0.9 });
  const fire = (x, z, y = terrainHeight(x, z)) => {
    for (let i = 0; i < 6; i++) post('wood', 0x5a3a22, x, y + 0.25, z, 0.14, 1.6, { ry: i * 1.05, rz: 1.25 });
    for (let i = 0; i < 9; i++) batch('stone', x, z).add(ball, 0x8a8580, { x: x + Math.sin(i * 0.7) * 1.1, y: y + 0.1, z: z + Math.cos(i * 0.7) * 1.1, sx: 0.3, sy: 0.25, sz: 0.3 });
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(x, y + 0.95, z);
    root.add(f);
    fires.push(f);
    physics.addCircle(x, z, 0.9, y + 0.8);
  };

  /** A hip roof with concave slopes and upturned corners. */
  function roofGeo(w, d, h, ridge) {
    return cached(`r${w},${d},${h},${ridge}`, () => {
      const pos = [], uv = [], idx = [];
      const ROWS = 5, COLS = 8;
      for (let side = 0; side < 4; side++) {
        const along = side % 2 === 0;
        const len = along ? w / 2 : d / 2, out = along ? d / 2 : w / 2;
        const topLen = along ? ridge / 2 : 0, topOut = along ? 0 : ridge / 2;
        const base = pos.length / 3, dir = side < 2 ? 1 : -1;
        for (let r = 0; r <= ROWS; r++) {
          const t = r / ROWS, halfLen = len + (topLen - len) * t, o = out + (topOut - out) * t;
          for (let c = 0; c <= COLS; c++) {
            const s = (c / COLS) * 2 - 1;
            const y = h * Math.pow(t, 1.45) + (1 - t) ** 3 * Math.abs(s) ** 3 * 0.75;
            const a = s * halfLen;
            if (along) pos.push(a * dir, y, o * dir); else pos.push(o * dir, y, -a * dir);
            uv.push(a * 0.45, t * Math.hypot(out - topOut, h) * 0.45);
          }
        }
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
          const a = base + r * (COLS + 1) + c, b = a + COLS + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    });
  }
  const WOOD = 0x8a5a38, DARK = 0x5a3823;
  function roof(color, x, y, z, w, d, h, ridge, ry = 0) {
    batch('roof', x, z).add(roofGeo(w, d, h, ridge), color, { x, y, z, ry, uv: 'own' });
    const along = ry ? [0.5, ridge + 0.8] : [ridge + 0.8, 0.5];
    if (ridge > 0.5) box('roof', 0x4a4550, x, y + h + 0.1, z, along[0], 0.35, along[1]);
    box('wood', DARK, x, y - 0.05, z, (ry ? d : w) * 0.9, 0.22, (ry ? w : d) * 0.9); // eave soffit
  }

  /** One storey: plaster panels, timber frame, windows on every side, optional door. */
  function storey(x, y, z, w, d, h, wall, front, door) {
    box('plaster', wall, x, y + h / 2, z, w, h, d, { ao: 0.28 });
    for (const sx of [-1, -0.34, 0.34, 1]) for (const sz of [-1, 1]) box('wood', DARK, x + (sx * w) / 2, y + h / 2, z + (sz * d) / 2, 0.24, h, 0.24);
    for (const sx of [-1, 1]) box('wood', DARK, x + (sx * w) / 2, y + h / 2, z, 0.24, h, 0.24);
    for (const yy of [0.1, h - 0.12]) {
      for (const sz of [-1, 1]) box('wood', DARK, x, y + yy, z + (sz * d) / 2, w + 0.3, 0.22, 0.26);
      for (const sx of [-1, 1]) box('wood', DARK, x + (sx * w) / 2, y + yy, z, 0.26, 0.22, d + 0.3);
    }
    const fz = z + front * (d / 2 + 0.14), bz = z - front * (d / 2 + 0.14);
    if (door) card(0, x, y + 1.25, fz, 2.3, 2.5, front > 0 ? 0 : Math.PI);
    for (const sx of door ? [-1, 1] : [-1, 0, 1]) {
      card(1, x + sx * w * 0.32, y + 1.75, fz, 1.5, 1.3, front > 0 ? 0 : Math.PI);
      box('wood', WOOD, x + sx * w * 0.32, y + 1.02, fz, 1.75, 0.12, 0.3);
    }
    for (const sx of [-0.25, 0.25]) card(1, x + sx * w, y + 1.75, bz, 1.4, 1.2, front > 0 ? Math.PI : 0);
    for (const s of [-1, 1]) card(1, x + s * (w / 2 + 0.14), y + 1.75, z, 1.5, 1.3, (s * Math.PI) / 2);
  }

  const ROOFS = [0xc4493c, 0x3d7394, 0x578a55, 0x77587f, 0xc2763a];
  const WALLS = [0xfff3da, 0xf7ddc0, 0xe6efe2, 0xf6e0dc, 0xfdf6ea];
  function house({ x, z, w, d, storeys, style, front }) {
    const y = VILLAGE.h;
    box('stone', 0xb5ada0, x, y + 0.2, z, w + 1, 0.55, d + 1);
    let top = y + 0.45;
    storey(x, top, z, w, d, 3.2, WALLS[style], front, true);
    // Porch with its own small roof.
    const pz = z + front * (d / 2 + 1);
    box('wood', WOOD, x, y + 0.35, pz, w * 0.82, 0.22, 1.7);
    for (const s of [-1, 1]) post('wood', DARK, x + s * w * 0.38, y + 1.8, pz + front * 0.65, 0.13, 2.9);
    box('roof', ROOFS[style], x, top + 2.95, pz + front * 0.1, w * 0.9, 0.16, 2.3, { rx: front * 0.24 });
    glow(x + w * 0.38, top + 2.25, pz + front * 0.65, 0.34, 0.46, 0.34);
    top += 3.2;
    if (storeys > 1) {
      roof(ROOFS[style], x, top, z, w + 2.6, d + 2.6, 0.9, w - d + 2);
      storey(x, top + 0.45, z, w - 1.8, d - 1.4, 2.9, WALLS[(style + 2) % 5], front, false);
      box('wood', WOOD, x, top + 1.35, z + front * (d / 2 - 0.35), w - 1.6, 0.14, 0.14); // balcony rail
      for (let i = -3; i <= 3; i++) box('wood', WOOD, x + (i * (w - 2)) / 7, top + 1.0, z + front * (d / 2 - 0.35), 0.1, 0.7, 0.1);
      top += 3.35;
    }
    roof(ROOFS[style], x, top, z, w + 2.4, d + 2.4, 2.3 + (d - 7) * 0.2, Math.max(0.6, w - d));
    // Yard clutter.
    const side = rand() < 0.5 ? -1 : 1, cx = x + side * (w / 2 + 1), cz = z + (rand() - 0.5) * d * 0.6;
    if (roadDist(cx, cz) > 1) {
      if (rand() < 0.5) { post('wood', 0x9a6a42, cx, y + 0.55, cz, 0.5, 1.1); physics.addCircle(cx, cz, 0.55, y + 1.1); }
      else { box('wood', 0xb58a5c, cx, y + 0.45, cz, 0.9, 0.9, 0.9, { ry: rand() }); physics.addCircle(cx, cz, 0.6, y + 0.9); }
    }
    physics.addBox(x, z, w / 2 + 0.15, d / 2 + 0.15, top + 0.6);
  }
  HOUSES.forEach(house);

  // ---- the Elder's hall ----
  {
    const { x, z } = HALL, y = VILLAGE.h;
    box('stone', 0xb5ada0, x, y + 0.4, z, 28, 0.8, 18);
    for (let i = 0; i < 3; i++) box('stone', 0xc2baad, x, y + 0.12 + i * 0.13, z - 10.4 + i * 0.5, 8, 0.25 + i * 0.26, 1);
    office(x, y + 0.8, z);
    for (let i = -5; i <= 5; i += 2) post('wood', 0xb3362f, x + i * 2.3, y + 3, z - 7.6, 0.34, 4.6);
    roof(0xb3362f, x, y + 5.3, z, 29, 19, 2.4, 13);
    storey(x, y + 6.9, z, 15, 8, 3.6, 0xfdf0d6, -1, false);
    roof(0xb3362f, x, y + 10.5, z, 20, 13, 3.4, 8);
    box('roof', 0xe8c25a, x, y + 14.4, z, 0.5, 0.9, 0.5);
    for (const s of [-1, 1]) { card(2, x + s * 13, y + 5, z - 9, 2, 4.6, Math.PI, 'cloth', { wind: (h) => 1 - h }); post('wood', DARK, x + s * 13, y + 4, z - 9.2, 0.18, 7.6); }
    // Steps up to the office.
    physics.addBox(x, z - 10.4, 4, 0.5, y + 0.27, true);
    physics.addBox(x, z - 9.8, 4, 0.5, y + 0.54, true);
    for (const s of [-1, 1]) physics.addCircle(x + s * 13, z - 9.2, 0.4, y + 8);
    physics.addBox(x, z, 14, 9, y + 0.8, true);
  }

  // ---- the Kage's office ----
  function office(x, y, z) {
    const H = 4.4;
    // Two closed wings either side, and a wall behind the desk.
    for (const s of [-1, 1]) {
      storey(x + s * 9, y, z, 4, 12, H, 0xfdf0d6, -1, false);
      physics.addBox(x + s * 9.1, z, 2.2, 6.2, y + 13);
    }
    box('plaster', 0xf2e2c2, x, y + H / 2, z + 5.9, 14, H, 0.3, { ao: 0.25 });
    physics.addBox(x, z + 6, 7, 0.35, y + 13);
    box('wood', DARK, x, y + H - 0.15, z - 5.9, 14.4, 0.4, 0.45); // lintel over the open front
    for (const s of [-1, 1]) for (const px of [3.6, 7]) {
      post('wood', 0xb3362f, x + s * px, y + H / 2, z - 5.9, 0.22, H);
      physics.addCircle(x + s * px, z - 5.9, 0.25, y + H);
    }
    // Floor boards, ceiling beams and a rug.
    box('wood', 0xc99a68, x, y + 0.03, z, 13.9, 0.08, 11.8);
    box('detail', 0x9a2a2a, x, y + 0.08, z - 1.6, 4.4, 0.04, 6.4, { rect: [0.99, 0.5, 0.995, 0.55] });
    for (let i = -2; i <= 2; i++) box('wood', DARK, x + i * 2.8, y + H - 0.06, z, 0.24, 0.22, 11.8);
    // Desk with scrolls, and the Kage's chair.
    box('wood', 0x8a4e2c, x, y + 0.86, z + 1.05, 3.4, 0.14, 1.15);
    box('wood', 0x6e3c22, x, y + 0.44, z + 0.72, 3.1, 0.74, 0.14);
    for (const s of [-1.55, 1.55]) box('wood', 0x6e3c22, x + s, y + 0.44, z + 1.1, 0.14, 0.76, 0.95);
    for (const [dx, dz, r] of [[-1.1, 0.9, 0.3], [-0.85, 1.2, -0.4], [1.15, 1.05, 0.9]]) batch('plaster', x, z).add(cyl(1, 1, 8), 0xf4e8c4, { x: x + dx, y: y + 1.02, z: z + dz, sx: 0.09, sy: 0.62, sz: 0.09, rz: Math.PI / 2, ry: r });
    box('plaster', 0xfaf6ea, x + 0.35, y + 0.94, z + 0.95, 0.6, 0.02, 0.45);
    physics.addBox(x, z + 1.05, 1.75, 0.62, y + 0.93);
    box('wood', 0x7a2a22, x, y + 0.55, z + 2.35, 1.1, 0.14, 0.8);
    box('wood', 0x7a2a22, x, y + 1.35, z + 2.8, 1.25, 1.65, 0.14);
    for (const s of [-0.5, 0.5]) box('wood', DARK, x + s, y + 0.25, z + 2.35, 0.12, 0.5, 0.7);
    // Banners, shelves of scrolls and lamps.
    card(2, x, y + 2.75, z + 5.72, 1.9, 2.8, Math.PI);
    for (const s of [-1, 1]) {
      card(1, x + s * 2.6, y + 2.5, z + 5.72, 2.2, 1.9, Math.PI);
      for (let level = 0; level < 3; level++) {
        box('wood', DARK, x + s * 5.4, y + 0.7 + level * 0.9, z + 5.45, 2.4, 0.1, 0.6);
        for (let i = 0; i < 8; i++) batch('plaster', x, z).add(cyl(1, 1, 7), [0xf4e8c4, 0xb3362f, 0x3d7394][(i + level) % 3], { x: x + s * 5.4 - 0.95 + i * 0.27, y: y + 0.87 + level * 0.9, z: z + 5.45, sx: 0.11, sy: 0.5, sz: 0.11, rx: Math.PI / 2 });
      }
      physics.addBox(x + s * 5.4, z + 5.45, 1.25, 0.35, y + 3.4);
      glow(x + s * 6.4, y + 2.9, z - 2, 0.3, 0.55, 0.3);
    }
  }

  // ---- village square, gates, walls, street furniture ----
  function torii(x, z, ry, s = 1) {
    const y = terrainHeight(x, z), ax = ry ? 0 : 1, az = ry ? 1 : 0;
    for (const k of [-1, 1]) {
      post('wood', 0xe0402f, x + ax * k * 6 * s, y + 4 * s, z + az * k * 6 * s, 0.55 * s, 8.4 * s);
      box('stone', 0x8a8580, x + ax * k * 6 * s, y + 0.4, z + az * k * 6 * s, 1.5 * s, 0.9, 1.5 * s);
      physics.addCircle(x + ax * k * 6 * s, z + az * k * 6 * s, 0.75 * s, y + 8 * s);
    }
    box('wood', 0x33221c, x, y + 8.6 * s, z, 16 * s, 0.6 * s, 1.1 * s, { ry });
    box('wood', 0xe0402f, x, y + 7.1 * s, z, 13.4 * s, 0.5 * s, 0.7 * s, { ry });
    box('wood', 0x33221c, x, y + 7.8 * s, z, 0.7 * s, 1.1 * s, 0.5 * s, { ry });
  }
  torii(0, -VILLAGE.r, 0); torii(0, VILLAGE.r, 0); torii(-VILLAGE.r, -6, Math.PI / 2); torii(VILLAGE.r, -6, Math.PI / 2);
  for (const p of [[-182, 229, Math.PI / 2], [-160, 227, Math.PI / 2], [-80, 340, 0], [380, -216, -0.4]]) torii(p[0], p[1], p[2], 0.55);

  // Timber palisade with gatehouses.
  for (let i = 0; i < 560; i++) {
    const a = (i / 560) * Math.PI * 2, x = Math.sin(a) * VILLAGE.r, z = Math.cos(a) * VILLAGE.r;
    if (Math.abs(x) < 9 || Math.abs(z + 6) < 9) continue;
    const y = terrainHeight(x, z), h = 4.8 + (i % 3) * 0.25;
    post('wood', i % 2 ? 0x9a6a44 : 0x86593a, x, y + h / 2 - 0.2, z, 0.74, h, { ao: 0.4 });
    batch('wood', x, z).add(cone(8), 0x6e4830, { x, y: y + h + 0.25, z, sx: 0.68, sy: 1, sz: 0.68 });
    physics.addCircle(x, z, 0.85, y + h);
  }
  for (const [x, z, ry] of [[-10.5, -VILLAGE.r, 0], [10.5, -VILLAGE.r, 0], [-10.5, VILLAGE.r, 0], [10.5, VILLAGE.r, 0], [-VILLAGE.r, -16.5, 1], [-VILLAGE.r, 4.5, 1], [VILLAGE.r, -16.5, 1], [VILLAGE.r, 4.5, 1]]) {
    const y = terrainHeight(x, z);
    for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) post('wood', DARK, x + sx, y + 4.5, z + sz, 0.28, 9);
    box('wood', WOOD, x, y + 7, z, 4.2, 0.35, 4.2);
    for (const s of [-2, 2]) { box('wood', WOOD, x, y + 8.1, z + s, 4.2, 0.18, 0.18); box('wood', WOOD, x + s, y + 8.1, z, 0.18, 0.18, 4.2); }
    roof(0x3d7394, x, y + 9.4, z, 6, 6, 2, 0.4);
    physics.addBox(x, z, 1.8, 1.8, y + 9);
  }

  // Lanterns and banners along the streets.
  function lantern(x, z) {
    const y = terrainHeight(x, z);
    box('stone', 0x9a948c, x, y + 0.15, z, 0.8, 0.3, 0.8);
    post('wood', DARK, x, y + 1.6, z, 0.14, 2.8);
    glow(x, y + 3.25, z, 0.55, 0.65, 0.55);
    batch('roof', x, z).add(cone(4), 0x4a4550, { x, y: y + 3.85, z, ry: Math.PI / 4, sx: 0.75, sy: 0.55, sz: 0.75 });
    physics.addCircle(x, z, 0.3, y + 3.4);
  }
  for (let v = -108; v <= 108; v += 24) {
    if (Math.abs(v + 6) > 12 && Math.abs(v - 10) > 26 && v < 90) for (const s of [-6.4, 6.4]) lantern(s, v);
    if (Math.abs(v) > 20) for (const s of [-6.4, 6.4]) lantern(v, -6 + s);
  }
  for (const [x, z] of [[-9, -95], [9, -95], [-9, 66], [9, 66], [-95, 4], [95, 4]]) {
    const y = terrainHeight(x, z);
    post('wood', DARK, x, y + 3.5, z, 0.16, 7);
    card(2, x, y + 5, z, 1.6, 3.6, 0, 'cloth', { wind: (h) => (1 - h) * 1.6 });
    box('wood', DARK, x, y + 6.9, z, 2, 0.14, 0.14);
    physics.addCircle(x, z, 0.3, y + 7);
  }

  // Market stalls round the square.
  const goods = [0xe8574a, 0xf0a030, 0x7ac74f, 0x9a5bc4];
  for (const [x, z, c] of [[17, 9, 0xe8574a], [17, 22, 0x3f8fd0], [-17, 18, 0xe5b93c], [-17, 2, 0x57a35a], [19, -14, 0xc4493c], [-20, 32, 0x3f8fd0]]) {
    const y = VILLAGE.h;
    box('wood', 0xb5844f, x, y + 0.55, z, 3.8, 1.1, 1.7, { ao: 0.35 });
    for (const sx of [-1.85, 1.85]) for (const sz of [-1.1, 1.1]) post('wood', DARK, x + sx, y + 1.6, z + sz, 0.11, 3.2);
    batch('cloth', x, z).add(PLANE, c, { x, y: y + 3.3, z, sx: 4.6, sy: 3.2, rx: -Math.PI / 2 + 0.16, rect: D[3], wind: 0.12 });
    for (let i = 0; i < 14; i++) batch('plaster', x, z).add(ball, goods[i % 4], { x: x - 1.5 + (i % 7) * 0.5, y: y + 1.24, z: z - 0.35 + Math.floor(i / 7) * 0.6, sx: 0.2, sy: 0.2, sz: 0.2 });
    physics.addBox(x, z, 1.9, 0.85, y + 1.1);
  }
  {
    const y = VILLAGE.h; // the well
    batch('stone', 0, 12).add(cyl(0.95, 1, 16), 0xb8b2a8, { x: 0, y: y + 0.55, z: 12, sx: 1.8, sy: 1.1, sz: 1.8 });
    post('detail', 0x3a8fb8, 0, y + 1.12, 12, 1.45, 0.05);
    for (const s of [-1.6, 1.6]) post('wood', DARK, s, y + 2, 12, 0.14, 3);
    roof(0x77587f, 0, y + 3.4, 12, 4.4, 2.8, 1, 2);
    physics.addCircle(0, 12, 1.9, y + 1.1);
  }
  // Training yard.
  for (let i = -5; i <= 5; i++) {
    const x = TRAINING.x + i * 2.6, z = TRAINING.z - 9, y = terrainHeight(x, z);
    post('wood', 0x86593a, x, y + 0.7, z, 0.22, 1.4);
    box('wood', 0x86593a, x + 1.3, y + 1.1, z, 2.6, 0.14, 0.1);
    physics.addCircle(x, z, 0.35, y + 1.4);
  }

  // ---- bridges ----
  for (const bz of BRIDGES) {
    const cx = riverX(bz), deck = 2.4, half = 30;
    for (let x = cx - half; x <= cx + half; x += 1.5) {
      const g = terrainHeight(x, bz);
      if (g > deck) continue;
      box('wood', 0xc08a5a, x, deck - 0.16, bz, 1.45, 0.32, 7.4);
      physics.addBox(x, bz, 0.8, 3.7, deck, true);
      for (const s of [-3.7, 3.7]) {
        box('wood', 0xd8432f, x, deck + 1.15, bz + s, 1.5, 0.2, 0.24);
        box('wood', 0xd8432f, x, deck + 0.65, bz + s, 1.5, 0.14, 0.14);
        box('wood', 0x8d2a22, x, deck + 0.6, bz + s, 0.22, 1.2, 0.22);
      }
      if (Math.round(x - cx) % 6 === 0) for (const s of [-2.6, 2.6]) post('wood', DARK, x, (deck + g) / 2, bz + s, 0.34, deck - g);
    }
    for (const s of [-half + 2, half - 2]) for (const k of [-3.9, 3.9]) {
      if (terrainHeight(cx + s, bz + k) > deck + 1) continue;
      post('wood', 0x8d2a22, cx + s, deck + 0.9, bz + k, 0.35, 2.2);
      batch('roof', cx, bz).add(ball, 0xe8c25a, { x: cx + s, y: deck + 2.2, z: bz + k, sx: 0.42, sy: 0.42, sz: 0.42 });
    }
  }

  // ---- enemy camps ----
  for (const [key, c] of Object.entries(CAMPS)) {
    const dark = key === 'fortress', tents = dark ? 8 : 5;
    for (let i = 0; i < tents; i++) {
      const a = (i / tents) * Math.PI * 2 + 0.7, x = c.x + Math.sin(a) * c.r * 0.72, z = c.z + Math.cos(a) * c.r * 0.72, y = terrainHeight(x, z);
      batch('plaster', x, z).add(cone(8), dark ? 0x5a3a7a : 0xd9b580, { x, y: y + 2, z, sx: 3.2, sy: 4, sz: 3.2, ry: a, ao: 0.45 });
      batch('plaster', x, z).add(cone(8), dark ? 0x9a1840 : 0x9a4a32, { x, y: y + 3.2, z, sx: 1.34, sy: 1.65, sz: 1.34, ry: a });
      box('detail', 0x1c120c, x - Math.sin(a) * 2.6, y + 0.9, z - Math.cos(a) * 2.6, 1.2, 1.9, 0.25, { ry: a });
      post('wood', DARK, x, y + 4.2, z, 0.1, 1);
      physics.addCircle(x, z, 2.5, y + 3);
    }
    fire(c.x, c.z);
    const by = terrainHeight(c.x, c.z + 8);
    post('wood', DARK, c.x, by + 4.5, c.z + 8, 0.2, 9);
    batch('cloth', c.x, c.z).add(PLANE, dark ? 0x9a1840 : 0xc23a32, { x: c.x + 1.5, y: by + 7, z: c.z + 8, sx: 2.8, sy: 3.4, rect: [0.99, 0.5, 0.995, 0.55], wind: 1.2 });
    physics.addCircle(c.x, c.z + 8, 0.35, by + 9);
    const posts = Math.round(c.r * 4.4);
    for (let i = 0; i < posts; i++) {
      const a = (i / posts) * Math.PI * 2, x = c.x + Math.sin(a) * c.r, z = c.z + Math.cos(a) * c.r;
      if ((i % Math.round(posts / 4)) < posts / 12 || roadDist(x, z) < 1.5) continue;
      const y = terrainHeight(x, z), h = dark ? 6 : 3.4;
      batch('wood', x, z).add(cone(6), dark ? 0x3a2a48 : 0x8a5c3a, { x, y: y + h / 2 - 0.2, z, sx: 0.65, sy: h, sz: 0.65, ao: 0.4 });
      physics.addCircle(x, z, 0.75, y + h * 0.85);
    }
  }
  // The fortress keep behind the Shadow Lord.
  {
    const c = CAMPS.fortress, x = c.x, z = c.z + 52, y = terrainHeight(x, z);
    box('stone', 0x6d6478, x, y + 2, z, 34, 8, 20);
    storey(x, y + 6, z, 24, 12, 5, 0x8a7a9a, -1, false);
    roof(0x3d2458, x, y + 11, z, 31, 19, 3, 14);
    storey(x, y + 13.2, z, 15, 8, 4, 0x8a7a9a, -1, false);
    roof(0x3d2458, x, y + 17.2, z, 21, 13, 4.4, 8);
    physics.addBox(x, z, 17, 10, y + 18);
  }

  // ---- hidden caves: boulders ringed under a rock dome ----
  for (const cave of CAVES) {
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - cave.mouth), Math.cos(a - cave.mouth))) < 0.4) continue;
      const x = cave.x + Math.sin(a) * cave.r, z = cave.z + Math.cos(a) * cave.r;
      batch('stone', x, z).add(ball, i % 2 ? 0x9a93a4 : 0x857f92, { x, y: cave.h + 1.6, z, ry: i, sx: 2.4, sy: 3.8, sz: 2.4, ao: 0.5 });
      batch('stone', x, z).add(ball, 0x77718a, { x: cave.x + Math.sin(a) * cave.r * 0.74, y: cave.h + 7, z: cave.z + Math.cos(a) * cave.r * 0.74, ry: i, rz: i, sx: 3.4, sy: 2.2, sz: 3.4 });
      physics.addCircle(x, z, 2, cave.h + 11);
    }
    batch('stone', cave.x, cave.z).add(ball, 0x6d6880, { x: cave.x, y: cave.h + 9.4, z: cave.z, sx: 9, sy: 3.2, sz: 9 });
    for (let i = 0; i < 8; i++) {
      const a = cave.mouth + 1 + i * 0.62, x = cave.x + Math.sin(a) * (cave.r - 3), z = cave.z + Math.cos(a) * (cave.r - 3);
      glow(x, cave.h + 0.5, z, 0.25, 1, 0.25);
    }
  }

  // ---- landmarks ----
  {
    const p = LANDMARKS.pagoda, y = terrainHeight(p.x, p.z);
    box('stone', 0xa8a096, p.x, y + 0.6, p.z, 15, 1.4, 15);
    for (let i = 0; i < 5; i++) {
      const s = 10 - i * 1.4, by = y + 1.3 + i * 5.2;
      storey(p.x, by, p.z, s, s, 3.6, 0xfbe9d0, 1, i === 0);
      roof(0x3f7f6a, p.x, by + 3.6, p.z, s + 5, s + 5, 2, 0.4);
    }
    post('roof', 0xe8c25a, p.x, y + 30, p.z, 0.25, 5);
    physics.addBox(p.x, p.z, 5.2, 5.2, y + 28);

    const t = LANDMARKS.greatTree, ty = terrainHeight(t.x, t.z);
    post('wood', 0x8a6248, t.x, ty + 13, t.z, 5, 28, { ao: 0.4 });
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7, x = t.x + Math.sin(a) * 5, z = t.z + Math.cos(a) * 5;
      post('wood', 0x7a5540, x, terrainHeight(x, z) + 1.2, z, 1.2, 6, { rz: -0.8, ry: a + Math.PI / 2 });
      post('wood', 0x8a6248, t.x + Math.sin(a) * 7, ty + 25 + (i % 3) * 2, t.z + Math.cos(a) * 7, 1.1, 14, { rz: -0.9, ry: a + Math.PI / 2 });
    }
    physics.addCircle(t.x, t.z, 5.4, ty + 28);
    const crown = [];
    for (let i = 0; i < 260; i++) {
      const v = (i + 0.5) / 260, a = i * 2.4, r = Math.sqrt(1 - (v * 2 - 1) ** 2) * (16 + rand() * 4);
      crown.push([t.x + Math.sin(a) * r, ty + 25 + v * 18, t.z + Math.cos(a) * r, a]);
    }
    const b = new Batch();
    for (const [x, cy, z, a] of crown) for (const ry of [a, a + 1.57]) b.add(PLANE, rand() < 0.5 ? 0x5f9a3e : 0x86bd4c, { x, y: cy, z, ry, sx: 7.5, sy: 7.5, rx: rand() - 0.5, rect: textures.LEAF.broad, wind: 1, up: 1.4 });
    const crownMesh = new THREE.Mesh(b.geometry(true), windy(new THREE.MeshLambertMaterial({ map: textures.foliage, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide })));
    root.add(crownMesh);
  }

  // ---- turn the batches into meshes ----
  const groups = [];
  for (const [key, s] of sectors) {
    const group = new THREE.Group();
    for (const [mat, b] of Object.entries(s.batches)) {
      const m = new THREE.Mesh(b.geometry(mat === 'cloth'), materials[mat]);
      m.castShadow = mat !== 'detail';
      m.receiveShadow = true;
      group.add(m);
    }
    const lights = glowBatches.get(key);
    if (lights) group.add(new THREE.Mesh(lights.geometry(), glowMat));
    root.add(group);
    groups.push({ x: s.x, z: s.z, group });
  }
  for (const [key, b] of glowBatches) if (!sectors.has(key)) root.add(new THREE.Mesh(b.geometry(), glowMat));
  for (const h of HOUSES) if (noise(h.x, h.z) > 0.62) smokes.push({ x: h.x + h.w * 0.25, y: VILLAGE.h + (h.storeys > 1 ? 10.5 : 6.5), z: h.z });

  return {
    root, smokes, fires,
    update(t, night, x, z) {
      glowMat.color.setRGB(0.55 + night * 0.45, 0.36 + night * 0.4, 0.18 + night * 0.14, THREE.SRGBColorSpace);
      fires.forEach((f, i) => f.scale.set(1 + Math.sin(t * 7 + i) * 0.1, 0.9 + Math.sin(t * 11 + i) * 0.25, 1));
      for (const g of groups) g.group.visible = Math.hypot(g.x - x, g.z - z) < 520;
    },
  };
}
