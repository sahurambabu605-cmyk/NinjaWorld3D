// Pooled GPU particles plus the ambient emitters: petals, dust, footsteps, chakra, smoke and embers.
import { terrainHeight, surfaceAt } from '../world/terrain.js';
import { shared } from '../world/shaders.js';
import { dist2d } from '../core/utils.js';

class Pool {
  constructor(THREE, max, texture, additive) {
    this.max = max;
    this.next = 0;
    this.color = new THREE.Color();
    this.items = Array.from({ length: max }, () => ({ life: 0 }));
    const g = new THREE.BufferGeometry();
    this.attr = (size) => new THREE.BufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage);
    this.pos = this.attr(3); this.col = this.attr(4); this.size = this.attr(1);
    g.setAttribute('position', this.pos); g.setAttribute('tint', this.col); g.setAttribute('size', this.size);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, uScale: { value: 500 } },
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vC;
        void main(){ vC = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(size * uScale / -mv.z, 160.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; varying vec4 vC;
        void main(){ float a = texture2D(map, gl_PointCoord).a * vC.a; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
  }

  emit(x, y, z, o) {
    const i = this.next;
    this.next = (i + 1) % this.max;
    const p = this.items[i];
    this.color.set(o.color ?? 0xffffff);
    Object.assign(p, {
      x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, gravity: o.gravity || 0, drag: o.drag || 0,
      life: o.life || 0.6, max: o.life || 0.6, s0: o.size || 0.3, s1: o.end ?? o.size ?? 0.3, a: o.alpha ?? 1,
      r: this.color.r, g: this.color.g, b: this.color.b,
    });
  }

  update(dt) {
    const pos = this.pos.array, col = this.col.array, size = this.size.array;
    for (let i = 0; i < this.max; i++) {
      const p = this.items[i];
      if (p.life <= 0) { if (size[i]) { size[i] = 0; col[i * 4 + 3] = 0; } continue; }
      p.life -= dt;
      const k = 1 - Math.max(0, p.life) / p.max, drag = Math.max(0, 1 - p.drag * dt);
      p.vy -= p.gravity * dt;
      p.vx *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      pos.set([p.x, p.y, p.z], i * 3);
      col.set([p.r, p.g, p.b, p.a * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85)], i * 4);
      size[i] = p.life > 0 ? p.s0 + (p.s1 - p.s0) * k : 0;
    }
    this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = true;
  }
}

const STEP_LOOK = {
  grass: { color: 0x9ccc62, n: 3 }, dirt: { color: 0xc9a97a, n: 5 }, sand: { color: 0xe6d3a0, n: 5 }, stone: { color: 0xcfc8ba, n: 2 },
  rock: { color: 0xb5b0a8, n: 2 }, snow: { color: 0xffffff, n: 6 }, water: { color: 0xcdeeff, n: 8 }, wood: { color: 0xc9a97a, n: 2 },
};

export class Particles {
  constructor(game) {
    const THREE = game.THREE;
    this.game = game;
    const tex = game.scenery.textures.soft;
    this.smoke = new Pool(THREE, 420, tex, false);
    this.glow = new Pool(THREE, 480, tex, true);
    game.scene.add(this.smoke.points, this.glow.points);
    this.stride = 0;
    this.timer = 0;

    // Cherry petals: a box of them that wraps around the camera, animated on the GPU.
    const N = 260, seed = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.petalU = { uTime: shared.uTime, uCenter: shared.uCenter, uAmount: { value: 1 }, uScale: this.smoke.points.material.uniforms.uScale, uDay: { value: 1 } };
    this.petals = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.petalU, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime, uScale, uAmount; uniform vec3 uCenter; varying float vSpin;
        void main(){
          float speed = 0.55 + position.y * 0.5;
          vec3 p;
          p.x = mod(position.x * 44.0 + uTime * 1.1 + sin(uTime * 0.9 + position.z * 20.0) * 1.2 - uCenter.x, 44.0) - 22.0 + uCenter.x;
          p.z = mod(position.z * 44.0 + uTime * 0.35 + cos(uTime * 0.7 + position.x * 30.0) - uCenter.z, 44.0) - 22.0 + uCenter.z;
          p.y = uCenter.y + 11.0 - mod(position.y * 12.0 + uTime * speed, 12.0);
          vSpin = uTime * (1.0 + position.x * 2.0) + position.z * 6.3;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = position.x < uAmount ? min(0.17 * uScale / -mv.z, 22.0) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay; varying float vSpin;
        void main(){
          vec2 q = gl_PointCoord - 0.5; float c = cos(vSpin), s = sin(vSpin);
          q = mat2(c, -s, s, c) * q;
          if (length(q * vec2(1.0, 1.9 + sin(vSpin * 1.7))) > 0.48) discard;
          gl_FragColor = vec4(vec3(1.0, 0.52, 0.68) * (0.25 + 0.75 * uDay), 0.95);
          #include <colorspace_fragment>
        }`,
    }));
    this.petals.frustumCulled = false;
    game.scene.add(this.petals);
  }

  resize(height, fov) { this.smoke.points.material.uniforms.uScale.value = this.glow.points.material.uniforms.uScale.value = height / (2 * Math.tan((fov * Math.PI) / 360)); }

  burst(x, y, z, color, n, speed, o = {}) {
    const pool = o.soft ? this.smoke : this.glow;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, up = Math.random() * 2 - 0.5, v = speed * (0.35 + Math.random() * 0.65);
      pool.emit(x, y, z, { color, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * v * 0.7, gravity: o.gravity ?? 6, drag: 2, life: 0.25 + Math.random() * (o.life || 0.4), size: o.size || 0.22, end: 0.02 });
    }
  }

  /** Called by the player every time a foot lands. */
  footstep(pos, running) {
    const onDeck = pos.y > terrainHeight(pos.x, pos.z) + 0.4;
    const surface = onDeck ? 'wood' : surfaceAt(pos.x, pos.z);
    this.game.sound.footfall(surface, running);
    const look = STEP_LOOK[surface];
    const y = surface === 'water' ? 0.1 : pos.y + 0.1;
    for (let i = 0; i < look.n * (running ? 2 : 1); i++)
      this.smoke.emit(pos.x + (Math.random() - 0.5) * 0.5, y, pos.z + (Math.random() - 0.5) * 0.5, {
        color: look.color, vx: (Math.random() - 0.5) * 1.2, vz: (Math.random() - 0.5) * 1.2,
        vy: surface === 'water' ? 1.5 + Math.random() * 2 : 0.3 + Math.random() * 0.7, gravity: surface === 'water' || surface === 'grass' ? 6 : 0.6,
        life: 0.45 + Math.random() * 0.35, size: surface === 'grass' ? 0.16 : 0.28, end: surface === 'grass' || surface === 'water' ? 0.08 : 0.9, alpha: running ? 0.65 : 0.4,
      });
  }

  update(dt) {
    const g = this.game, pl = g.player, p = pl.pos;
    this.timer += dt;
    const moving = pl.alive && pl.grounded && pl.speed > 1.5;
    if (moving) {
      this.stride += pl.speed * dt;
      if (this.stride > (pl.speed > 9 ? 2.6 : 1.9)) { this.stride = 0; this.footstep(p, pl.speed > 5); }
    }
    // Chakra aura while casting or rolling, and drifting motes when the gauge is full.
    if (pl.alive && (pl.castT > 0 || pl.auraT > 0)) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * 6.283, r = 0.3 + Math.random() * 0.5;
        this.glow.emit(p.x + Math.cos(a) * r, p.y + Math.random() * 1.4, p.z + Math.sin(a) * r, { color: pl.auraColor, vy: 2 + Math.random() * 2, life: 0.5, size: 0.34, end: 0.02 });
      }
      this.glow.emit(p.x, p.y + 1, p.z, { color: pl.auraColor, life: 0.18, size: 2.4, alpha: 0.35 });
    } else if (pl.alive && pl.chakra >= g.progress.maxChakra && Math.random() < dt * 5) {
      const a = Math.random() * 6.283;
      this.glow.emit(p.x + Math.cos(a) * 0.6, p.y + 0.2, p.z + Math.sin(a) * 0.6, { color: 0x4fb8ff, vy: 0.9, life: 1.2, size: 0.14, alpha: 0.8 });
    }
    // Projectiles leave glowing trails.
    for (const s of g.effects.shots) {
      const q = s.mesh.position;
      if (s.kind === 'fire') {
        this.glow.emit(q.x, q.y, q.z, { color: 0xff7a1f, life: 0.3, size: 1.7, end: 0.2, alpha: 0.9 });
        this.glow.emit(q.x, q.y, q.z, { color: 0xffd060, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 0.45, size: 0.28, end: 0.02 });
      } else this.glow.emit(q.x, q.y, q.z, { color: s.owner === 'enemy' ? 0xff5a70 : 0x8fd8ff, life: 0.2, size: 0.45, end: 0.05, alpha: 0.7 });
    }
    // Campfires, chimneys and the waterfall, only when close.
    if (this.timer > 0.09) {
      this.timer = 0;
      for (const f of g.scenery.structures.fires) {
        const q = f.position;
        if (dist2d(q.x, q.z, p.x, p.z) > 70) continue;
        this.glow.emit(q.x, q.y + 0.4, q.z, { color: 0xffa040, vx: (Math.random() - 0.5), vy: 1.5 + Math.random() * 1.5, vz: (Math.random() - 0.5), life: 1.1, size: 0.14, end: 0.02 });
        this.glow.emit(q.x, q.y, q.z, { color: 0xff6a18, life: 0.22, size: 3.4, alpha: 0.22 + g.sky.night * 0.2 });
        if (Math.random() < 0.5) this.smoke.emit(q.x, q.y + 1, q.z, { color: 0x8a8690, vx: 0.5, vy: 1.4, life: 2.6, size: 0.6, end: 2.4, alpha: 0.28 });
      }
      for (const s of g.scenery.structures.smokes)
        if (dist2d(s.x, s.z, p.x, p.z) < 60 && Math.random() < 0.3) this.smoke.emit(s.x, s.y, s.z, { color: 0xe8e4ee, vx: 0.6, vy: 0.9, life: 3, size: 0.5, end: 2.2, alpha: 0.3 });
      const w = g.scenery.spray;
      if (dist2d(w.x, w.z, p.x, p.z) < 220) for (let i = 0; i < 5; i++)
        this.smoke.emit(w.x + (Math.random() - 0.5) * 18, w.y, w.z + Math.random() * 3, { color: 0xf2fbff, vy: 2 + Math.random() * 3, vz: -Math.random() * 2, gravity: 3, life: 1.4, size: 1.4, end: 3.6, alpha: 0.4 });
    }
    // More petals in the village and near the great tree; none in rain or snow.
    const village = Math.max(0, 1 - Math.max(0, Math.hypot(p.x, p.z) - 120) / 80);
    this.petalU.uAmount.value = g.sky.weather === 'clear' ? 0.06 + village * 0.6 : 0.03;
    this.petalU.uDay.value = g.sky.env.day.value;
    this.smoke.update(dt);
    this.glow.update(dt);
  }
}
