import { fbm, noise, smooth, lerp, clamp } from '../core/utils.js';
import { HALF, VILLAGE, CAMPS, CAVES, WATER_Y, riverX } from './layout.js';

const flats = [VILLAGE, ...Object.values(CAMPS), ...CAVES];

export function terrainHeight(x, z) {
  let h = 2 + (fbm(x * 0.018, z * 0.018) - 0.45) * 13;
  // Rim mountains and the southern / western ranges.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(185, HALF, edge) * (38 + noise(x * 0.05, z * 0.05) * 22);
  h += smooth(-95, -200, z) * (10 + fbm(x * 0.03, z * 0.03) * 24);
  h += smooth(95, 0, Math.hypot(x + 185, z - 135)) * 22;
  // Level the village, camps and cave floors.
  for (const f of flats) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r * 1.9) h = lerp(f.h, h, smooth(f.r * 1.05, f.r * 1.9, d));
  }
  // Carve the river.
  const rd = Math.abs(x - riverX(z));
  if (rd < 20) h = lerp(-2.2, h, smooth(6, 20, rd));
  return h;
}

export function terrainColor(x, z, h, out) {
  const n = noise(x * 0.11, z * 0.11);
  let c;
  if (h < WATER_Y + 0.7) c = [0.83, 0.74, 0.52];
  else if (h > 36) c = [0.93, 0.95, 1.0];
  else if (h > 22) c = [0.52, 0.49, 0.55];
  else c = [0.30 + n * 0.16, 0.62 + n * 0.14, 0.27 + n * 0.06];
  if (Math.hypot(x, z) < VILLAGE.r * 0.95 && (Math.abs(x) < 4 || Math.abs(z + 6) < 4 || Math.hypot(x, z - 8) < 13)) c = [0.78, 0.65, 0.45];
  for (const camp of Object.values(CAMPS)) if (Math.hypot(x - camp.x, z - camp.z) < camp.r) c = [0.55, 0.43, 0.32];
  for (const cave of CAVES) if (Math.hypot(x - cave.x, z - cave.z) < cave.r) c = [0.33, 0.29, 0.34];
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  return out;
}

export function buildTerrain(THREE, toon) {
  const group = new THREE.Group();
  const CHUNKS = 6, SEG = 28, size = (HALF * 2) / CHUNKS, col = [0, 0, 0];
  const tmp = new THREE.Color();
  for (let cx = 0; cx < CHUNKS; cx++) for (let cz = 0; cz < CHUNKS; cz++) {
    const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    geo.translate(-HALF + size * (cx + 0.5), 0, -HALF + size * (cz + 0.5));
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z);
      pos.setY(i, h);
      terrainColor(x, z, h, col);
      tmp.setRGB(clamp(col[0], 0, 1), clamp(col[1], 0, 1), clamp(col[2], 0, 1));
      if (tmp.convertSRGBToLinear) tmp.convertSRGBToLinear();
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true })));
  }
  return group;
}
