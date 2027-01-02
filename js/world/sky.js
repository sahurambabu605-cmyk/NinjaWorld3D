// Sky dome with moving clouds, the day/night cycle, weather and the lights that go with them.
import { clamp, lerp, damp } from '../core/utils.js';
import { shared } from './shaders.js';

const DAY_LENGTH = 420; // seconds for a full 24 h
const WEATHER = ['clear', 'clear', 'rain', 'clear', 'fog', 'snow', 'storm'];
const ICON = { clear: '☀️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '❄️' };

/** Uniforms shared by everything that has to agree with the sky. */
export function createEnvironment(THREE) {
  return {
    skyTop: { value: new THREE.Color(0x4a90e0) }, skyHorizon: { value: new THREE.Color(0xbfe4ff) },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color(0xfff2d0) },
    day: { value: 1 }, cloud: { value: 0.45 }, stars: { value: 0 },
    fogColor: { value: new THREE.Color(0xbfe4ff) }, fogNear: { value: 90 }, fogFar: { value: 620 },
  };
}

export class Sky {
  constructor(THREE, scene, env) {
    this.THREE = THREE;
    this.scene = scene;
    this.env = env;
    this.hour = 9;
    this.weather = 'clear';
    this.timer = 70;
    this.next = 1;
    this.night = 0;
    this.gloom = 0;
    this.flash = 0;
    this.thunder = false;
    scene.fog = new THREE.Fog(0xbfe4ff, 90, 620);
    this.hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6b7a45, 1.5);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -42; cam.right = cam.top = 42; cam.near = 1; cam.far = 260;
    scene.add(this.hemi, this.sun, this.sun.target);

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: shared.uTime, uTop: env.skyTop, uHorizon: env.skyHorizon, uSunDir: env.sunDir, uSunColor: env.sunColor, uDay: env.day, uCloud: env.cloud, uStars: env.stars },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uDay, uCloud, uStars; uniform vec3 uTop, uHorizon, uSunDir, uSunColor; varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.3; a *= 0.5; } return s; }
        void main(){
          vec3 d = normalize(vDir);
          vec3 col = mix(uHorizon, uTop, pow(clamp(d.y, 0.0, 1.0), 0.55));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sd, 900.0) * 3.0 + pow(sd, 12.0) * 0.22);
          if (d.y > 0.0) {
            vec2 st = floor(d.xz / (d.y + 0.35) * 260.0);
            col += vec3(step(0.9965, hash(st))) * uStars * smoothstep(0.05, 0.3, d.y);
            vec2 p = d.xz / (d.y + 0.12) * 1.5 + vec2(uTime * 0.012, uTime * 0.004);
            float shape = fbm(p);
            float c = smoothstep(1.0 - uCloud - 0.07, 1.0 - uCloud + 0.16, shape);
            float lit = fbm(p + uSunDir.xz * 0.12);
            vec3 cloudCol = mix(uHorizon * 0.9, vec3(1.0, 0.98, 0.95) * (0.16 + 0.9 * uDay), clamp(0.65 + (shape - lit) * 3.5, 0.0, 1.0));
            cloudCol = mix(cloudCol, uSunColor, pow(sd, 5.0) * 0.4);
            col = mix(col, cloudCol, c * smoothstep(0.015, 0.2, d.y));
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome);

    const points = (n, spread, height, color, size) => {
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) arr.set([(Math.random() - 0.5) * spread, Math.random() * height, (Math.random() - 0.5) * spread], i * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.8, depthWrite: false }));
      p.frustumCulled = false;
      p.visible = false;
      scene.add(p);
      return p;
    };
    this.rain = points(1100, 60, 30, 0xbfdcff, 0.14);
    this.snow = points(700, 60, 30, 0xffffff, 0.22);
    this.update(0, { x: 0, y: 3, z: 0 });
  }

  get clockText() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour % 1) * 6) * 10;
    return `${ICON[this.weather]} ${this.night > 0.5 ? '🌙 ' : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  setWeather(w) { this.weather = w; this.timer = w === 'clear' ? 90 : 55; }

  update(dt, focus) {
    this.hour = (this.hour + (dt * 24) / DAY_LENGTH) % 24;
    this.timer -= dt;
    if (this.timer <= 0) { this.setWeather(WEATHER[this.next % WEATHER.length]); this.next++; }

    const env = this.env, srgb = this.THREE.SRGBColorSpace;
    const a = ((this.hour - 6) / 24) * Math.PI * 2; // sunrise at 06:00
    const up = Math.sin(a);
    const day = clamp(up * 2.5 + 0.35, 0, 1);
    this.night = 1 - day;
    const dusk = clamp(1 - Math.abs(up) * 2.6, 0, 1);
    const wet = this.weather === 'rain' || this.weather === 'storm';
    this.gloom = damp(this.gloom, wet ? 0.8 : this.weather === 'clear' ? 0 : 0.5, 0.6, dt);

    // night, day, sunset and overcast colours
    const mix = (n, d, s, g) => lerp(lerp(lerp(n, d, day), s, dusk * 0.75), g * (0.2 + day * 0.8), this.gloom);
    env.skyTop.value.setRGB(mix(0.03, 0.23, 0.34, 0.42), mix(0.05, 0.5, 0.35, 0.47), mix(0.14, 0.9, 0.62, 0.55), srgb);
    env.skyHorizon.value.setRGB(mix(0.08, 0.72, 1.0, 0.66), mix(0.12, 0.87, 0.64, 0.7), mix(0.26, 0.98, 0.46, 0.76), srgb);
    if (this.flash > 0) { this.flash -= dt; env.skyHorizon.value.setRGB(0.9, 0.92, 1, srgb); env.skyTop.value.setRGB(0.75, 0.8, 1, srgb); }
    const fog = this.scene.fog;
    fog.color.copy(env.skyHorizon.value);
    fog.near = this.weather === 'fog' ? 12 : wet || this.weather === 'snow' ? 40 : 110;
    fog.far = this.weather === 'fog' ? 120 : wet ? 320 : this.weather === 'snow' ? 360 : 680;
    env.fogColor.value.copy(fog.color); env.fogNear.value = fog.near; env.fogFar.value = fog.far;

    const dir = up >= 0 ? 1 : -1; // the moon takes over at night
    env.sunDir.value.set(Math.cos(a) * dir, Math.abs(up) * 0.95 + 0.06, 0.42).normalize();
    env.sunColor.value.setRGB(mix(0.5, 1, 1, 0.6), mix(0.62, 0.94, 0.62, 0.65), mix(0.95, 0.8, 0.36, 0.75), srgb);
    env.day.value = day;
    env.cloud.value = lerp(0.46, 0.85, this.gloom);
    env.stars.value = clamp((this.night - 0.6) * 2.5, 0, 1) * (1 - this.gloom);

    this.hemi.intensity = lerp(0.85, 1.55, day) - this.gloom * 0.25;
    this.hemi.color.copy(env.skyTop.value).lerp(new this.THREE.Color(0xffffff), 0.55);
    this.sun.intensity = Math.max(0.5, day * 2.5 * (1 - this.gloom * 0.75)) * (1 - dusk * 0.25);
    this.sun.color.copy(env.sunColor.value);
    // Film lighting: a stronger key light and darker shade.
    if (this.contrast) { this.sun.intensity *= 1.18; this.hemi.intensity *= 0.86; }
    // Keep the shadow box on the player, snapped to whole texels so edges do not crawl.
    const texel = 84 / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    const d = env.sunDir.value;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx + d.x * 120, focus.y + Math.max(0.25, d.y) * 120, fz + d.z * 120);
    this.dome.position.set(focus.x, 0, focus.z);

    this.fall(this.rain, wet, 26, dt, focus);
    this.fall(this.snow, this.weather === 'snow', 4, dt, focus);
    shared.uWind.value = damp(shared.uWind.value, this.weather === 'storm' ? 2.6 : wet ? 1.7 : 1, 1, dt);
    if (this.weather === 'storm' && Math.random() < dt * 0.12) { this.flash = 0.09; this.thunder = true; }
  }

  fall(p, on, speed, dt, focus) {
    p.visible = on;
    if (!on) return;
    p.position.set(focus.x, focus.y - 4, focus.z);
    const attr = p.geometry.attributes.position, a = attr.array;
    for (let i = 1; i < a.length; i += 3) { a[i] -= speed * dt; if (a[i] < 0) a[i] += 30; }
    attr.needsUpdate = true;
  }
}
