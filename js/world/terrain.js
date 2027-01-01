// Heightfield terrain: one precomputed grid used by both physics and rendering,
// drawn in chunks with three levels of detail and a textured splat shader.
import { fbm, noise, smooth, lerp, clamp } from '../core/utils.js';
import { HALF, VILLAGE, CAMPS, CAVES, LANDMARKS, LAKE, ROADS, WATER_Y, riverX, BRIDGES } from './layout.js';

export const CELL = 2;
export const N = (HALF * 2) / CELL + 1;
const heights = new Float32Array(N * N);
const flats = [...Object.values(CAMPS), ...CAVES, LANDMARKS.pagoda, LANDMARKS.greatTree];

const ridge = (x, z) => 1 - Math.abs(fbm(x, z) * 2 - 1);

function baseHeight(x, z) {
  // Rolling meadows with wide valleys.
  let h = 4 + (fbm(x * 0.0085, z * 0.0085) - 0.46) * 26 + (noise(x * 0.043, z * 0.043) - 0.5) * 2.2;
  h = Math.max(h, 1.2 + noise(x * 0.03, z * 0.03) * 1.5);
  // Mountain ranges: the south, the far rim, and hills around the north-east.
  const south = smooth(-200, -430, z);
  h += south * (10 + ridge(x * 0.009, z * 0.009) ** 2 * 62);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(470, HALF - 10, edge) * (45 + ridge(x * 0.012, z * 0.012) ** 2 * 85);
  h += smooth(190, 30, Math.hypot(x + 470, z - 330)) * (18 + ridge(x * 0.02, z * 0.02) * 30);
  // Stepped cliffs in the south-west hills.
  const mesa = smooth(190, 90, Math.hypot(x - 430, z + 420));
  if (mesa > 0) {
    const t = (fbm(x * 0.012, z * 0.012) * 60) / 14;
    h += mesa * (Math.floor(t) + smooth(0.72, 1, t - Math.floor(t))) * 14;
  }
  // The northern plateau that the waterfall drops from.
  h += smooth(492, 512, z) * smooth(110, 60, Math.abs(x - LANDMARKS.falls.x)) * Math.max(0, 46 - h);
  return h;
}

function shape(x, z) {
  let h = baseHeight(x, z);
  for (const f of flats) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r * 2.4) h = lerp(f.h, h, smooth(f.r * 1.1, f.r * 2.4, d));
  }
  const vd = Math.hypot(x, z);
  if (vd < 185) h = lerp(VILLAGE.h, h, smooth(VILLAGE.r + 6, 185, vd));
  const lake = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (lake < LAKE.r * 1.7) h = lerp(-3, h, smooth(LAKE.r * 0.7, LAKE.r * 1.7, lake));
  // River valley, fed by the lake.
  const rx = z > LAKE.z - 40 ? lerp(riverX(z), LAKE.x, smooth(LAKE.z - 40, LAKE.z + 10, z)) : riverX(z);
  const rd = z > LAKE.z - 40 ? Math.hypot(x - rx, (z - Math.min(z, LAKE.z)) * 1.5) : Math.abs(x - rx);
  if (rd < 44) h = lerp(-2.4, h, smooth(9, 44, rd));
  return h;
}

/** Fills the grid, then levels the roads into it. */
export function generateHeights() {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = shape(-HALF + i * CELL, -HALF + j * CELL);
  const target = new Float32Array(N * N), weight = new Float32Array(N * N);
  for (const road of ROADS) for (let s = 1; s < road.p.length; s++) {
    const [ax, az] = road.p[s - 1], [bx, bz] = road.p[s], dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const ha = terrainHeight(ax, az), hb = terrainHeight(bx, bz), m = road.w + 9;
    const i0 = Math.floor((Math.min(ax, bx) - m + HALF) / CELL), i1 = Math.ceil((Math.max(ax, bx) + m + HALF) / CELL);
    const j0 = Math.floor((Math.min(az, bz) - m + HALF) / CELL), j1 = Math.ceil((Math.max(az, bz) + m + HALF) / CELL);
    for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
      const x = -HALF + i * CELL, z = -HALF + j * CELL;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1);
      const w = 1 - smooth(road.w + 1, m, Math.hypot(x - ax - dx * t, z - az - dz * t));
      const k = j * N + i;
      if (w > weight[k] && heights[k] > WATER_Y + 0.6) { weight[k] = w; target[k] = lerp(ha, hb, t); }
    }
  }
  for (let k = 0; k < heights.length; k++) if (weight[k]) heights[k] = lerp(heights[k], Math.max(target[k], 1), weight[k]);
  // Both ends of each bridge meet the deck exactly.
  for (const bz of BRIDGES) {
    const cx = riverX(bz);
    for (let j = Math.floor((bz - 16 + HALF) / CELL); j <= (bz + 16 + HALF) / CELL; j++)
      for (let i = Math.floor((cx - 58 + HALF) / CELL); i <= (cx + 58 + HALF) / CELL; i++) {
        const dx = Math.abs(-HALF + i * CELL - cx), dz = Math.abs(-HALF + j * CELL - bz), k = j * N + i;
        const side = 1 - smooth(7, 15, dz);
        // Nothing pokes up through the deck; beyond its ends the ground meets it.
        if (dx < 20) heights[k] = lerp(heights[k], Math.min(heights[k], 2.3), side);
        else heights[k] = lerp(heights[k], 2.3, side * (1 - smooth(34, 56, dx)));
      }
  }
}

/** Matches the triangles of the most detailed terrain mesh exactly. */
export function terrainHeight(x, z) {
  const gx = clamp((x + HALF) / CELL, 0, N - 1.001), gz = clamp((z + HALF) / CELL, 0, N - 1.001);
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * N + i;
  const h00 = heights[k], h10 = heights[k + 1], h01 = heights[k + N], h11 = heights[k + N + 1];
  return u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}
export const slopeAt = (x, z) => Math.hypot(terrainHeight(x + 1.5, z) - terrainHeight(x - 1.5, z), terrainHeight(x, z + 1.5) - terrainHeight(x, z - 1.5)) / 3;

// ---- splat map: red = dirt, green = paving, blue = sand ----
const SPLAT = 1024;
let splatData = null;
const toPx = (v) => ((v + HALF) / (HALF * 2)) * SPLAT;

export function paintSplat() {
  const c = document.createElement('canvas');
  c.width = c.height = SPLAT;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, SPLAT, SPLAT);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = g.lineJoin = 'round';
  const k = SPLAT / (HALF * 2);
  const line = (pts, w, style) => { g.strokeStyle = style; g.lineWidth = w * k; g.beginPath(); pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](toPx(x), toPx(z))); g.stroke(); };
  const disc = (x, z, r, style) => {
    const px = toPx(x), pz = toPx(z), grad = g.createRadialGradient(px, pz, r * k * 0.65, px, pz, r * k);
    grad.addColorStop(0, style); grad.addColorStop(1, '#000');
    g.fillStyle = grad; g.beginPath(); g.arc(px, pz, r * k, 0, 7); g.fill();
  };
  for (const r of ROADS) {
    const color = r.stone ? '#00a000' : '#a00000';
    line(r.p, r.w * 2 + 2.4, r.stone ? '#003000' : '#300000');
    line(r.p, r.w * 2, color);
  }
  disc(0, 10, 30, '#00d000');
  disc(0, 104, 26, '#00b000');
  disc(-52, -44, 18, '#c00000');
  for (const camp of Object.values(CAMPS)) disc(camp.x, camp.z, camp.r * 1.15, '#d00000');
  for (const cave of CAVES) disc(cave.x, cave.z, cave.r * 1.3, '#b00000');
  disc(LANDMARKS.pagoda.x, LANDMARKS.pagoda.z, 20, '#00b000');
  splatData = g.getImageData(0, 0, SPLAT, SPLAT).data;
  // Beaches, worked out from the heights.
  const img = g.getImageData(0, 0, SPLAT, SPLAT);
  for (let y = 0; y < SPLAT; y++) for (let x = 0; x < SPLAT; x++) {
    const h = terrainHeight(-HALF + (x + 0.5) / k, -HALF + (y + 0.5) / k);
    if (h < 1.3) img.data[(y * SPLAT + x) * 4 + 2] = 255 * (1 - smooth(0.5, 1.3, h));
  }
  g.putImageData(img, 0, 0);
  splatData = img.data;
  return c;
}
/** 'water' | 'sand' | 'stone' | 'dirt' | 'rock' | 'snow' | 'grass' */
export function surfaceAt(x, z) {
  const h = terrainHeight(x, z);
  if (h < WATER_Y - 0.05) return 'water';
  const p = (clamp(Math.floor(toPx(z)), 0, SPLAT - 1) * SPLAT + clamp(Math.floor(toPx(x)), 0, SPLAT - 1)) * 4;
  if (splatData[p + 1] > 90) return 'stone';
  if (splatData[p] > 90) return 'dirt';
  if (h > 66) return 'snow';
  if (splatData[p + 2] > 90) return 'sand';
  return slopeAt(x, z) > 0.85 ? 'rock' : 'grass';
}

export function heightTexture(THREE) {
  const t = new THREE.DataTexture(heights, N, N, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

// ---- rendering ----
const CHUNKS = 12;
const SIZE = (HALF * 2) / CHUNKS;

function chunkGeometry(THREE, cx, cz, step) {
  const seg = SIZE / CELL / step, side = seg + 1;
  const pos = [], nor = [], idx = [];
  const i0 = (cx * SIZE) / CELL, j0 = (cz * SIZE) / CELL;
  const H = (i, j) => heights[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
  const vertex = (i, j, drop = 0) => {
    pos.push(-HALF + i * CELL, H(i, j) - drop, -HALF + j * CELL);
    const nx = H(i - 1, j) - H(i + 1, j), nz = H(i, j - 1) - H(i, j + 1), l = Math.hypot(nx, CELL * 2, nz);
    nor.push(nx / l, (CELL * 2) / l, nz / l);
  };
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) vertex(i0 + i * step, j0 + j * step);
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * side + i, b = a + side;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // Skirts hide the seams between detail levels.
  const edges = [
    Array.from({ length: side }, (_, i) => [i, 0]), Array.from({ length: side }, (_, i) => [seg - i, seg]),
    Array.from({ length: side }, (_, j) => [0, seg - j]), Array.from({ length: side }, (_, j) => [seg, j]),
  ];
  for (const e of edges) {
    const base = pos.length / 3;
    for (const [i, j] of e) vertex(i0 + i * step, j0 + j * step, 2 + step);
    for (let k = 0; k < e.length - 1; k++) {
      const a = e[k][1] * side + e[k][0], b = e[k + 1][1] * side + e[k + 1][0];
      idx.push(a, b, base + k, b, base + k + 1, base + k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function terrainMaterial(THREE, textures, splat) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tGrass: { value: textures.grass }, tDirt: { value: textures.dirt }, tStone: { value: textures.cobble },
      tRock: { value: textures.rock }, tSplat: { value: splat },
    });
    s.vertexShader = 'varying vec3 vW; varying vec3 vN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
    s.fragmentShader = /* glsl */ `
      varying vec3 vW; varying vec3 vN;
      uniform sampler2D tGrass, tDirt, tStone, tRock, tSplat;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    ` + s.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      vec3 splat = texture2D(tSplat, (vW.xz + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}).rgb;
      float n1 = vnoise(vW.xz * 0.035), n2 = vnoise(vW.xz * 0.19);
      vec3 grassTex = texture2D(tGrass, vW.xz * 0.23).rgb * (0.7 + 0.6 * texture2D(tGrass, vW.xz * 0.031).g);
      vec3 grassCol = mix(vec3(0.09, 0.27, 0.045), vec3(0.28, 0.46, 0.09), n1);
      grassCol = mix(grassCol, vec3(0.42, 0.42, 0.13), smoothstep(0.62, 0.9, vnoise(vW.xz * 0.011 + 7.0)) * 0.7);
      vec3 col = grassCol * grassTex * 2.1 * (0.88 + 0.24 * n2);
      col = mix(col, texture2D(tDirt, vW.xz * 0.2).rgb, smoothstep(0.12, 0.62, splat.r + (n2 - 0.5) * 0.3));
      col = mix(col, texture2D(tStone, vW.xz * 0.22).rgb, smoothstep(0.25, 0.55, splat.g + (n2 - 0.5) * 0.1));
      col = mix(col, vec3(0.70, 0.58, 0.35) * texture2D(tDirt, vW.xz * 0.33).g * 2.2, splat.b);
      float steep = 1.0 - normalize(vN).y;
      vec3 rockCol = texture2D(tRock, vec2(vW.x + vW.z, vW.y * 2.0) * 0.06).rgb;
      rockCol *= 0.9 + 0.2 * vnoise(vec2(vW.y * 0.5, n1 * 4.0));
      col = mix(col, rockCol, max(smoothstep(0.2, 0.36, steep + (n2 - 0.5) * 0.12), smoothstep(46.0, 60.0, vW.y + n1 * 12.0)));
      col = mix(col, vec3(0.82, 0.86, 0.95), smoothstep(66.0, 74.0, vW.y + n2 * 10.0) * (1.0 - smoothstep(0.35, 0.55, steep)));
      col *= mix(0.55, 1.0, smoothstep(-2.4, 0.3, vW.y)); // damp river bed
      diffuseColor.rgb *= col;
    `);
  };
  return mat;
}

export function buildTerrain(THREE, textures, splatCanvas) {
  const splat = new THREE.CanvasTexture(splatCanvas);
  splat.flipY = false;
  const material = terrainMaterial(THREE, textures, splat);
  const group = new THREE.Group();
  const chunks = [];
  for (let cz = 0; cz < CHUNKS; cz++) for (let cx = 0; cx < CHUNKS; cx++) {
    const meshes = [1, 2, 5].map((step) => {
      const m = new THREE.Mesh(chunkGeometry(THREE, cx, cz, step), material);
      m.receiveShadow = true;
      m.visible = false;
      group.add(m);
      return m;
    });
    chunks.push({ x: -HALF + SIZE * (cx + 0.5), z: -HALF + SIZE * (cz + 0.5), meshes });
  }
  return {
    group, splat,
    /** Picks a detail level for every chunk from its distance to the viewer. */
    update(x, z, near = 1) {
      for (const c of chunks) {
        const d = Math.max(Math.abs(c.x - x), Math.abs(c.z - z));
        const level = d < 110 * near ? 0 : d < 260 * near ? 1 : 2;
        c.meshes.forEach((m, i) => (m.visible = i === level));
      }
    },
  };
}
export { BRIDGES };
