// Day/night cycle, weather and the lights that go with them.
import { clamp, lerp, damp } from '../core/utils.js';

const DAY_LENGTH = 420; // seconds for a full 24 h
const WEATHER = ['clear', 'clear', 'rain', 'clear', 'fog', 'snow', 'storm'];
const ICON = { clear: '☀️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '❄️' };

export class Sky {
  constructor(THREE, scene) {
    this.THREE = THREE;
    this.scene = scene;
    this.hour = 9;
    this.weather = 'clear';
    this.timer = 70;
    this.next = 1;
    this.night = 0;
    this.gloom = 0;
    this.flash = 0;
    this.thunder = false;
    scene.background = new THREE.Color(0x8fd3ff);
    scene.fog = new THREE.Fog(0x8fd3ff, 60, 250);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x57704a, 1.6);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.8);
    scene.add(this.hemi, this.sun);

    this.orb = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff2b0, fog: false }));
    scene.add(this.orb);

    const points = (n, spread, height, color, size) => {
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = (Math.random() - 0.5) * spread;
        arr[i * 3 + 1] = Math.random() * height;
        arr[i * 3 + 2] = (Math.random() - 0.5) * spread;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, fog: false, transparent: true, opacity: 0.85 }));
      p.frustumCulled = false;
      p.visible = false;
      scene.add(p);
      return p;
    };
    this.stars = points(350, 420, 150, 0xffffff, 1.1);
    this.rain = points(900, 60, 30, 0xaad4ff, 0.16);
    this.snow = points(600, 60, 30, 0xffffff, 0.24);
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

    const a = ((this.hour - 6) / 24) * Math.PI * 2; // sunrise at 06:00
    const up = Math.sin(a);
    const day = clamp(up * 2.5 + 0.35, 0, 1);
    this.night = 1 - day;
    const dusk = clamp(1 - Math.abs(up) * 3, 0, 1);
    const wet = this.weather === 'rain' || this.weather === 'storm';
    this.gloom = damp(this.gloom, wet ? 0.7 : this.weather === 'clear' ? 0 : 0.45, 0.6, dt);

    const mix = (n, d, s, g) => lerp(lerp(lerp(n, d, day), s, dusk * 0.7), g * (0.25 + day * 0.75), this.gloom);
    const bg = this.scene.background;
    const srgb = this.THREE.SRGBColorSpace;
    bg.setRGB(mix(0.05, 0.52, 1.0, 0.55), mix(0.07, 0.80, 0.55, 0.6), mix(0.18, 1.0, 0.38, 0.68), srgb);
    if (this.flash > 0) { this.flash -= dt; bg.setRGB(0.9, 0.92, 1, srgb); }
    this.scene.fog.color.copy(bg);
    this.scene.fog.near = this.weather === 'fog' ? 12 : 60;
    this.scene.fog.far = this.weather === 'fog' ? 90 : wet ? 170 : 260;

    this.hemi.intensity = lerp(0.75, 1.7, day) - this.gloom * 0.35;
    this.sun.intensity = Math.max(0.35, day * 1.8 * (1 - this.gloom * 0.7));
    this.sun.color.setRGB(mix(0.45, 1, 1, 0.7), mix(0.55, 0.94, 0.65, 0.75), mix(0.95, 0.82, 0.45, 0.85), srgb);
    const dir = up >= 0 ? 1 : -1; // the moon takes over at night
    this.sun.position.set(Math.cos(a) * 60 * dir, Math.abs(up) * 70 + 10, 30);
    this.orb.position.set(focus.x + Math.cos(a) * 180 * dir, Math.abs(up) * 120 + 8, focus.z + 110);
    this.orb.material.color.setRGB(1, up >= 0 ? 0.92 : 0.97, up >= 0 ? 0.6 : 1, srgb);
    this.orb.visible = this.gloom < 0.3;

    this.stars.visible = this.night > 0.6 && this.gloom < 0.3;
    this.stars.position.set(focus.x, 40, focus.z);
    this.fall(this.rain, wet, 26, dt, focus);
    this.fall(this.snow, this.weather === 'snow', 4, dt, focus);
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
