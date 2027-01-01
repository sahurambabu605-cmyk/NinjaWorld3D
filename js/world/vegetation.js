// Forests with three levels of detail, GPU-placed grass, rocks and flowers.
import { rng, noise, smooth } from '../core/utils.js';
import { HALF, VILLAGE, CAMPS, CAVES, LANDMARKS, LAKE, TRAINING, HOUSES, riverX, roadDist } from './layout.js';
import { terrainHeight, slopeAt, N, CELL } from './terrain.js';
import { shared, windy, TWO_SIDED_LIGHT } from './shaders.js';

const CHUNK = 75;

export function buildVegetation(THREE, geom, textures, physics, heightTex, splatTex) {
  const root = new THREE.Group();
  const rand = rng(2026);
  const { Batch } = geom;
  const L = textures.LEAF;
  const leafMat = windy(new THREE.MeshLambertMaterial({ map: textures.foliage, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide }), true);
  const plane = new THREE.PlaneGeometry(1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.55, 1, 1, 7, 1, true);
  const bark = (b, hex, x, y, z, r, h, rz = 0, ry = 0) => b.add(trunkGeo, hex, { x, y, z, sx: r, sy: h, sz: r, rz, ry, rect: L.bark, ao: 0.35 });
  // A leaf cluster is two crossed cards.
  const cluster = (b, rect, hex, x, y, z, s, turn) => {
    for (const [dry, rx] of [[0, -0.25], [1.05, 0.5], [2.1, -0.75], [0.5, -1.4]])
      b.add(plane, hex, { x, y, z, sx: s, sy: s, ry: turn + dry, rx: rx + (rand() - 0.5) * 0.4, rz: rand() * 6.28, rect, wind: 1, up: 1.6 });
  };

  function broadleaf(rect, colors, barkColor, clusters) {
    const b = new Batch();
    bark(b, barkColor, 0, 2.6, 0, 0.5, 5.2);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.4;
      bark(b, barkColor, Math.sin(a) * 0.9, 5.2 + i * 0.35, Math.cos(a) * 0.9, 0.22, 3.2, -0.6, a + Math.PI / 2);
    }
    for (let i = 0; i < clusters; i++) {
      const y = 1 - (i + 0.5) / clusters, a = i * 2.4, r = Math.sqrt(1 - (y * 2 - 1) ** 2);
      const shade = colors[y > 0.62 ? 2 : y > 0.3 ? 1 : 0]; // darker underneath
      cluster(b, rect, shade, Math.sin(a) * r * 3.3, 5.2 + y * 4.8, Math.cos(a) * r * 3.3, 2.9 + rand() * 1.0 + (clusters < 12 ? 1.5 : 0), a);
    }
    return b.geometry(true);
  }
  function pine(tiers, cards) {
    const b = new Batch();
    bark(b, 0x8a6248, 0, 4.5, 0, 0.42, 9);
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1), y = 3 + k * 9, r = 3.5 * (1 - k * 0.75);
      for (let i = 0; i < cards; i++) {
        const a = (i / cards) * Math.PI * 2 + t * 0.9;
        b.add(plane, [0x2c5f3e, 0x3b7a4b, 0x55955a][Math.min(2, Math.floor(k * 3))], {
          x: Math.sin(a) * r * 0.5, y, z: Math.cos(a) * r * 0.5, sx: r * 1.5 * (6 / cards) ** 0.6, sy: r * 1.45,
          ry: a, rx: -1.0, rect: L.pine, wind: 0.6, up: 1.2,
        });
      }
    }
    cluster(b, L.pine, 0x55955a, 0, 12.6, 0, 1.8, 0);
    return b.geometry(true);
  }

  const leafGreens = [0x4d7f35, 0x69a43f, 0x93c452], pinks = [0xe58fb2, 0xffadc9, 0xffd0e0];
  const TYPES = [
    { near: broadleaf(L.broad, leafGreens, 0x8a6a50, 22), mid: broadleaf(L.broad, leafGreens, 0x8a6a50, 8), h: 11, r: 0.55, far: [0x69a43f, 8.5, 10.5] },
    { near: pine(8, 6), mid: pine(5, 4), h: 13, r: 0.5, far: [0x3b7a4b, 6.5, 13] },
    { near: broadleaf(L.blossom, pinks, 0x6e4a40, 22), mid: broadleaf(L.blossom, pinks, 0x6e4a40, 8), h: 10, r: 0.55, far: [0xffadc9, 8.5, 10.5] },
  ];

  // ---- where the trees go ----
  const chunks = new Map();
  const chunkAt = (x, z) => {
    const k = Math.floor((x + HALF) / CHUNK) + ',' + Math.floor((z + HALF) / CHUNK);
    if (!chunks.has(k)) chunks.set(k, { x: Math.floor((x + HALF) / CHUNK) * CHUNK - HALF + CHUNK / 2, z: Math.floor((z + HALF) / CHUNK) * CHUNK - HALF + CHUNK / 2, trees: [[], [], []], rocks: [] });
    return chunks.get(k);
  };
  const blockedByPlace = (x, z, pad) =>
    Math.abs(x - riverX(z)) < 20 || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 8 || roadDist(x, z) < 3.5 + pad ||
    Object.values(CAMPS).some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 8 + pad) ||
    CAVES.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 10) ||
    Math.hypot(x - LANDMARKS.pagoda.x, z - LANDMARKS.pagoda.z) < 26 || Math.hypot(x - LANDMARKS.greatTree.x, z - LANDMARKS.greatTree.z) < 30 ||
    (Math.abs(x - LANDMARKS.falls.x) < 20 && z > 480);
  const plant = (type, x, z, s) => {
    chunkAt(x, z).trees[type].push([x, terrainHeight(x, z) - 0.15, z, s, rand() * 6.28]);
    physics.addCircle(x, z, TYPES[type].r * s, terrainHeight(x, z) + TYPES[type].h * s * 0.8);
  };
  const STEP = 8.5;
  for (let gx = -HALF + 12; gx < HALF - 12; gx += STEP) for (let gz = -HALF + 12; gz < HALF - 12; gz += STEP) {
    const x = gx + (rand() - 0.5) * STEP * 0.8, z = gz + (rand() - 0.5) * STEP * 0.8, h = terrainHeight(x, z);
    const dense = noise(x * 0.012 + 7, z * 0.012 + 3);
    if (Math.hypot(x, z) < VILLAGE.r + 14 || h < 1 || h > 62 || blockedByPlace(x, z, 0) || slopeAt(x, z) > 0.8) continue;
    if (!(dense > 0.56 ? rand() < 0.72 : rand() < 0.035)) continue;
    const pick = noise(x * 0.008 + 31, z * 0.008);
    const type = h > 24 || pick > 0.6 ? 1 : rand() < 0.05 ? 2 : 0;
    plant(type, x, z, 0.75 + rand() * 0.55);
  }
  // Cherry trees in the village gardens and along the north road.
  for (let i = 0, placed = 0; i < 700 && placed < 55; i++) {
    const x = (rand() - 0.5) * 240, z = (rand() - 0.5) * 240;
    if (Math.hypot(x, z) > 122 || roadDist(x, z) < 3 || Math.hypot(x, z - 10) < 22 || Math.hypot(x - TRAINING.x, z - TRAINING.z) < 20) continue;
    if (Math.abs(x) < 26 && Math.abs(z - 104) < 20) continue;
    if (HOUSES.some((hs) => Math.abs(x - hs.x) < hs.w / 2 + 3.4 && Math.abs(z - hs.z) < hs.d / 2 + 3.4)) continue;
    plant(2, x, z, 0.65 + rand() * 0.25);
    placed++;
  }

  // ---- rocks ----
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  {
    const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.75 + noise(p.getX(i) * 2.3 + p.getZ(i), p.getY(i) * 2.9) * 0.55;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k);
    }
    rockGeo.computeVertexNormals();
  }
  for (let i = 0; i < 2600; i++) {
    const x = (rand() - 0.5) * 1150, z = (rand() - 0.5) * 1150, h = terrainHeight(x, z);
    const s = rand() < 0.05 ? 2.2 + rand() * 2 : 0.4 + rand() * 1.1;
    if (h < -0.5 || (Math.hypot(x, z) < VILLAGE.r + 8) || roadDist(x, z) < s + 1.5 || (Math.abs(x - riverX(z)) < 9) || blockedByPlace(x, z, -2) && Math.abs(x - riverX(z)) >= 20) continue;
    chunkAt(x, z).rocks.push([x, h, z, s, rand() * 6.28]);
    if (s > 0.8) physics.addCircle(x, z, s * 0.85, h + s * 0.7);
  }

  // ---- build the instanced meshes ----
  const rockMat = new THREE.MeshLambertMaterial({ map: textures.rock, color: 0xd5cfc8 });
  const dummy = new THREE.Object3D();
  const instanced = (geo, mat, list, scale) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, s, r], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(s * scale); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.computeBoundingSphere();
    m.visible = false;
    root.add(m);
    return m;
  };
  for (const c of chunks.values()) {
    c.near = []; c.mid = [];
    const far = new Batch();
    c.trees.forEach((list, t) => {
      if (!list.length) return;
      for (const [level, geo] of [['near', TYPES[t].near], ['mid', TYPES[t].mid]]) {
        const m = instanced(geo, leafMat, list, 1);
        m.castShadow = level === 'near';
        c[level].push(m);
      }
      const [hex, w, h] = TYPES[t].far, rect = [L.broad, L.pine, L.blossom][t];
      for (const [x, y, z, s, r] of list) for (const ry of [r, r + Math.PI / 2])
        far.add(plane, hex, { x, y: y + h * s * (t === 1 ? 0.5 : 0.62), z, ry, sx: w * s, sy: h * s * (t === 1 ? 1 : 0.8), rect, up: 2 });
    });
    if (!far.empty) {
      c.far = new THREE.Mesh(far.geometry(true), leafMat);
      c.far.visible = false;
      root.add(c.far);
    }
    if (c.rocks.length) {
      c.rockMesh = instanced(rockGeo, rockMat, c.rocks, 1);
      c.rockMesh.castShadow = c.rockMesh.receiveShadow = true;
    }
  }

  // ---- grass: a patch that follows the player, positioned entirely on the GPU ----
  const blades = [], bladeNor = [], bladeCol = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = i ? 0.12 + (i % 3) * 0.14 : 0, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const h = 0.17 + (i % 4) * 0.055, w = 0.032, lean = 0.12 + (i % 3) * 0.05, cx = Math.cos(a) * w, cz = -Math.sin(a) * w;
    blades.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x + Math.sin(a) * lean, h, z + Math.cos(a) * lean);
    for (let k = 0; k < 3; k++) bladeNor.push(0, 1, 0);
    bladeCol.push(0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 1.55, 1.55, 1.25);
  }
  const SIDE = 72, MAX = 11000;
  const grassGeo = new THREE.InstancedBufferGeometry();
  grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  grassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bladeNor, 3));
  grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeCol, 3));
  const offs = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) offs.set([rand() * SIDE, rand() * SIDE, 0.7 + rand() * 0.8, rand()], i * 4);
  grassGeo.setAttribute('offset', new THREE.InstancedBufferAttribute(offs, 4));
  grassGeo.instanceCount = MAX;
  const grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.uTime, uWind: shared.uWind, uCenter: shared.uCenter, tHeight: { value: heightTex }, tSplat: { value: splatTex } });
    s.vertexShader = /* glsl */ `
      attribute vec4 offset; uniform float uTime, uWind; uniform vec3 uCenter; uniform sampler2D tHeight, tSplat;
      float H(ivec2 p){ return texelFetch(tHeight, clamp(p, ivec2(0), ivec2(${N - 1})), 0).r; }
    ` + s.vertexShader.replace('#include <color_vertex>', /* glsl */ `
      vec2 base = mod(offset.xy - uCenter.xz + ${(SIDE / 2).toFixed(1)}, ${SIDE.toFixed(1)}) - ${(SIDE / 2).toFixed(1)} + uCenter.xz;
      vec2 g = (base + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)};
      ivec2 ij = ivec2(floor(g)); vec2 f = fract(g);
      float gy = mix(mix(H(ij), H(ij + ivec2(1,0)), f.x), mix(H(ij + ivec2(0,1)), H(ij + ivec2(1,1)), f.x), f.y);
      vec3 sp = texture2D(tSplat, (base + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}).rgb;
      float slope = abs(H(ij + ivec2(1,0)) - H(ij)) + abs(H(ij + ivec2(0,1)) - H(ij));
      float keep = offset.z * (1.0 - smoothstep(0.08, 0.35, max(sp.r, max(sp.g, sp.b)))) * step(0.7, gy) * step(gy, 40.0) * step(slope, 1.6);
      keep *= 1.0 - smoothstep(${(SIDE * 0.34).toFixed(1)}, ${(SIDE * 0.48).toFixed(1)}, distance(base, uCenter.xz));
      float patchN = fract(sin(dot(floor(base / 9.0), vec2(12.9, 78.2))) * 43758.5);
      #include <color_vertex>
      vColor.rgb *= mix(vec3(0.12, 0.30, 0.05), vec3(0.30, 0.48, 0.10), patchN * 0.6 + offset.w * 0.4);
    `).replace('#include <begin_vertex>', /* glsl */ `
      float c = cos(offset.w * 6.283), sn = sin(offset.w * 6.283);
      vec3 transformed = vec3(c * position.x - sn * position.z, position.y, sn * position.x + c * position.z) * keep;
      float sway = (sin(uTime * 2.0 + base.x * 0.35 + base.y * 0.22) + 0.4 * sin(uTime * 4.3 + base.y)) * uWind * position.y * 0.28;
      vec2 away = base - uCenter.xz; float near = max(0.0, 1.0 - length(away) / 1.3);
      transformed.xz += sway + normalize(away + 0.001) * near * position.y * 1.2; // parts around the player
      transformed += vec3(base.x, gy, base.y);
    `);
    s.fragmentShader = s.fragmentShader.replace(...TWO_SIDED_LIGHT);
  };
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.frustumCulled = false;
  grass.receiveShadow = true;
  root.add(grass);

  return {
    root,
    count: [...chunks.values()].reduce((n, c) => n + c.trees.reduce((m, l) => m + l.length, 0), 0),
    setQuality(q) { grassGeo.instanceCount = q === 'low' ? 3500 : q === 'high' ? MAX : 7500; },
    update(x, z, q) {
      const nearD = q === 'low' ? 45 : q === 'high' ? 110 : 75, midD = q === 'low' ? 130 : q === 'high' ? 280 : 200;
      const farD = q === 'low' ? 420 : 700;
      for (const c of chunks.values()) {
        const d = Math.max(0, Math.hypot(c.x - x, c.z - z) - CHUNK * 0.6);
        const level = d < nearD ? 0 : d < midD ? 1 : d < farD ? 2 : 3;
        c.near.forEach((m) => (m.visible = level === 0));
        c.mid.forEach((m) => (m.visible = level === 1));
        if (c.far) c.far.visible = level === 2;
        if (c.rockMesh) c.rockMesh.visible = d < midD;
      }
    },
  };
}
export { smooth };
