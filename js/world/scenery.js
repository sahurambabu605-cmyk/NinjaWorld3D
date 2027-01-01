// Assembles the static world: terrain, water, forests, buildings and distant peaks.
import { createGeom } from './geom.js';
import { createTextures } from './textures.js';
import { generateHeights, paintSplat, buildTerrain, heightTexture } from './terrain.js';
import { buildVegetation } from './vegetation.js';
import { buildStructures } from './buildings.js';
import { buildWater } from './water.js';
import { createEnvironment } from './sky.js';
import { noise } from '../core/utils.js';

/** Two hazy rings of mountains far beyond the playable area. */
function distantPeaks(THREE, env) {
  const group = new THREE.Group();
  for (const [radius, height, haze, seed] of [[900, 150, 0.52, 3], [1300, 280, 0.74, 9]]) {
    const SEG = 240, pos = [], shade = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, k = i % SEG;
      const peak = height * (0.25 + noise(k * 0.11 + seed, seed) * 0.6 + noise(k * 0.37, seed * 2) * 0.35 + noise(k * 1.3, seed) * 0.07);
      for (const [h, r, s] of [[-30, radius - 120, 0], [peak * 0.55, radius - 40, 0.45], [peak, radius, 1]]) {
        pos.push(Math.sin(a) * r, h, Math.cos(a) * r);
        shade.push(s);
      }
      if (i) { const b = i * 3; for (let j = 0; j < 2; j++) idx.push(b - 3 + j, b + j, b - 2 + j, b + j, b + 1 + j, b - 2 + j); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uSky: env.skyHorizon, uDay: env.day, uHaze: { value: haze } },
      side: THREE.DoubleSide,
      vertexShader: 'attribute float shade; varying float vS; varying float vY; void main(){ vS = shade; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uSky; uniform float uDay, uHaze; varying float vS; varying float vY;
        void main(){
          vec3 rock = mix(vec3(0.09, 0.17, 0.16), vec3(0.17, 0.2, 0.33), vS);
          rock = mix(rock, vec3(0.75, 0.8, 0.95), smoothstep(${(height * 0.7).toFixed(1)}, ${(height * 0.82).toFixed(1)}, vY));
          vec3 col = mix(rock * (0.12 + 0.88 * uDay), uSky, uHaze + (1.0 - smoothstep(0.0, ${(height * 0.6).toFixed(1)}, vY)) * (1.0 - uHaze));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false;
    group.add(m);
  }
  return group;
}

export function buildScenery(THREE, physics, anisotropy) {
  const env = createEnvironment(THREE);
  generateHeights();
  const splatCanvas = paintSplat();
  const textures = createTextures(THREE, anisotropy);
  const geom = createGeom(THREE);
  const heightTex = heightTexture(THREE);
  const terrain = buildTerrain(THREE, textures, splatCanvas);
  const vegetation = buildVegetation(THREE, geom, textures, physics, heightTex, terrain.splat);
  const structures = buildStructures(THREE, geom, textures, physics);
  const water = buildWater(THREE, heightTex, env);
  const root = new THREE.Group();
  root.add(terrain.group, vegetation.root, structures.root, water.group, distantPeaks(THREE, env));

  let last = null, quality = 'medium';
  return {
    root, env, textures, terrain, vegetation, structures, spray: water.spray,
    setQuality(q) { quality = q; vegetation.setQuality(q); last = null; },
    update(t, night, x, z) {
      structures.update(t, night, x, z);
      // Levels of detail only need revisiting after the viewer has moved a little.
      if (last && Math.hypot(x - last.x, z - last.z) < 6) return;
      last = { x, z };
      terrain.update(x, z, quality === 'low' ? 0.6 : 1);
      vegetation.update(x, z, quality);
    },
  };
}
