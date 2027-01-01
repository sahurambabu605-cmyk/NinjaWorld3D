// River, lake and waterfall shaders: moving ripples, sky reflection, sun glint and shore foam.
import { HALF, LANDMARKS, LAKE } from './layout.js';
import { N, CELL, terrainHeight } from './terrain.js';
import { shared } from './shaders.js';

const NOISE = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
`;

export function buildWater(THREE, heightTex, env) {
  const group = new THREE.Group();
  const uniforms = {
    uTime: shared.uTime, tHeight: { value: heightTex },
    uSky: env.skyHorizon, uZenith: env.skyTop, uSunDir: env.sunDir, uSunColor: env.sunColor, uDay: env.day,
    fogColor: env.fogColor, fogNear: env.fogNear, fogFar: env.fogFar,
  };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms, transparent: true,
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec3 vW;
        void main(){
          vec3 p = position;
          p.y += sin(uTime * 1.1 + p.x * 0.12 + p.z * 0.2) * 0.06;
          vW = p;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDay, fogNear, fogFar; uniform sampler2D tHeight;
        uniform vec3 uSky, uZenith, uSunDir, uSunColor, fogColor;
        varying vec3 vW;
        ${NOISE}
        float H(ivec2 p){ return texelFetch(tHeight, clamp(p, ivec2(0), ivec2(${N - 1})), 0).r; }
        float waves(vec2 p){ return vnoise(p * 0.35 + vec2(0.0, uTime * 0.9)) + 0.5 * vnoise(p * 0.9 + vec2(uTime * 0.5, uTime * 1.3)); }
        void main(){
          vec2 g = (vW.xz + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)}; ivec2 ij = ivec2(floor(g)); vec2 f = fract(g);
          float bed = mix(mix(H(ij), H(ij+ivec2(1,0)), f.x), mix(H(ij+ivec2(0,1)), H(ij+ivec2(1,1)), f.x), f.y);
          float depth = vW.y - bed;
          if (depth < -0.05) discard;
          float w = waves(vW.xz);
          vec3 n = normalize(vec3((w - waves(vW.xz + vec2(0.5, 0.0))) * 0.7, 1.0, (w - waves(vW.xz + vec2(0.0, 0.5))) * 0.7));
          vec3 view = normalize(cameraPosition - vW);
          float fresnel = 0.08 + 0.92 * pow(1.0 - max(dot(view, n), 0.0), 3.0);
          vec3 r = reflect(-view, n);
          vec3 refl = mix(uSky, uZenith, clamp(r.y * 1.8, 0.0, 1.0));
          vec3 body = mix(vec3(0.12, 0.52, 0.55), vec3(0.015, 0.14, 0.27), smoothstep(0.2, 2.4, depth)) * (0.15 + 0.85 * uDay);
          vec3 col = mix(body, refl, fresnel);
          col += uSunColor * pow(max(dot(r, uSunDir), 0.0), 180.0) * 2.5;
          float foam = smoothstep(0.55, 0.0, depth + (vnoise(vW.xz * 1.7 + uTime) - 0.5) * 0.5);
          col = mix(col, vec3(0.9) * (0.2 + 0.8 * uDay), foam * 0.8);
          col = mix(col, fogColor, smoothstep(fogNear, fogFar, distance(cameraPosition, vW)));
          gl_FragColor = vec4(col, clamp(0.55 + depth * 0.25 + fresnel * 0.3, 0.0, 0.94));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  group.add(water);

  // Waterfall from the northern plateau into the lake, with spray at its foot.
  const fx = LANDMARKS.falls.x;
  let top = 500;
  while (top < 560 && terrainHeight(fx, top) < 40) top += 2;
  const path = [];
  for (let z = top + 4; z >= LAKE.z + 20; z -= 2) path.push([z, Math.max(0, terrainHeight(fx, z)) + 0.7]);
  const pos = [], uv = [], idx = [];
  let len = 0;
  path.forEach(([z, y], i) => {
    if (i) len += Math.hypot(z - path[i - 1][0], y - path[i - 1][1]);
    const w = 7 + Math.min(4, len * 0.05);
    pos.push(fx - w, y, z, fx + w, y, z);
    uv.push(0, len, 1, len);
    if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const falls = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uDay, fogNear, fogFar; uniform vec3 fogColor; varying vec2 vUv; varying vec3 vW;
      ${NOISE}
      void main(){
        float s = vnoise(vec2(vUv.x * 14.0, vUv.y * 0.22 - uTime * 3.2)) * 0.7 + vnoise(vec2(vUv.x * 33.0, vUv.y * 0.6 - uTime * 6.0)) * 0.3;
        vec3 col = mix(vec3(0.22, 0.55, 0.68), vec3(0.95), smoothstep(0.38, 0.75, s)) * (0.2 + 0.8 * uDay);
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, distance(cameraPosition, vW)));
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        gl_FragColor = vec4(col, edge * (0.65 + s * 0.35));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  group.add(falls);
  const foot = path.find(([, y]) => y < 2) || path[path.length - 1];
  return { group, spray: { x: fx, y: 1, z: foot[0] } };
}
