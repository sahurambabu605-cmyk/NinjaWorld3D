// TEST ONLY. A tiny stand-in for the parts of Three.js the game uses, so the
// test suite can run without downloading anything. The game never loads this.
export const BackSide = 1, DoubleSide = 2, RedFormat = 3, NearestFilter = 4;

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  project(cam) {
    const m = mul(cam.projectionMatrix.elements, cam.matrixWorldInverse), { x, y, z } = this;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return this.set((m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w);
  }
}
function mul(a, b) {
  const r = new Array(16);
  for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++)
    r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
  return r;
}
export class Matrix4 {
  constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  clone() { const m = new Matrix4(); m.elements = this.elements.slice(); return m; }
  compose(p, r, s) {
    const a = Math.cos(r.x), b = Math.sin(r.x), c = Math.cos(r.y), d = Math.sin(r.y), e = Math.cos(r.z), f = Math.sin(r.z);
    this.elements = [
      c * e * s.x, (a * f + b * e * d) * s.x, (b * f - a * e * d) * s.x, 0,
      -c * f * s.y, (a * e - b * f * d) * s.y, (b * e + a * f * d) * s.y, 0,
      d * s.z, -b * c * s.z, a * c * s.z, 0,
      p.x, p.y, p.z, 1];
    return this;
  }
}
export class Object3D {
  constructor() {
    this.position = new Vector3(); this.rotation = new Vector3(); this.scale = new Vector3(1, 1, 1);
    this.children = []; this.parent = null; this.visible = true; this.matrix = new Matrix4();
  }
  add(...o) { for (const c of o) { c.parent?.remove(c); c.parent = this; this.children.push(c); } return this; }
  remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } }
  updateMatrix() { this.matrix.compose(this.position, this.rotation, this.scale); }
  traverse(fn) { fn(this); this.children.forEach((c) => c.traverse(fn)); }
}
export class Group extends Object3D {}
export class Scene extends Object3D {}
export class Mesh extends Object3D {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
}
export class Points extends Mesh {}
export class InstancedMesh extends Mesh {
  constructor(g, m, n) { super(g, m); this.count = n; this.matrices = []; this.instanceMatrix = {}; }
  setMatrixAt(i, m) { this.matrices[i] = m.elements.slice(); }
}
export class PerspectiveCamera extends Object3D {
  constructor(fov, aspect, near, far) {
    super(); Object.assign(this, { fov, aspect, near, far });
    this.projectionMatrix = new Matrix4(); this.matrixWorldInverse = new Matrix4().elements; this.look = new Vector3(0, 0, -1);
    this.updateProjectionMatrix();
  }
  updateProjectionMatrix() {
    const f = 1 / Math.tan((this.fov * Math.PI) / 360), n = this.near, F = this.far;
    this.projectionMatrix.elements = [f / this.aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, (2 * F * n) / (n - F), 0];
  }
  lookAt(t) { this.look = new Vector3(t.x, t.y, t.z); this.updateMatrixWorld(); }
  updateMatrixWorld() {
    const e = this.position, t = this.look;
    const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const z = norm([e.x - t.x, e.y - t.y, e.z - t.z]), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    const d = (a) => -(a[0] * e.x + a[1] * e.y + a[2] * e.z);
    this.matrixWorldInverse = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
  }
}
export class BufferAttribute {
  constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.version = 0; }
  get count() { return this.array.length / this.itemSize; }
  set needsUpdate(v) { if (v) this.version++; }
  getX(i) { return this.array[i * this.itemSize]; }
  getZ(i) { return this.array[i * this.itemSize + 2]; }
  setY(i, v) { this.array[i * this.itemSize + 1] = v; }
}
export class Float32BufferAttribute extends BufferAttribute {
  constructor(a, n) { super(new Float32Array(a), n); }
}
export class BufferGeometry {
  constructor() { this.attributes = {}; this.index = null; }
  setAttribute(n, a) { this.attributes[n] = a; return this; }
  clone() {
    const g = new BufferGeometry();
    for (const [k, a] of Object.entries(this.attributes)) g.attributes[k] = new BufferAttribute(a.array.slice(), a.itemSize);
    g.index = this.index && this.index.slice();
    return g;
  }
  toNonIndexed() {
    const g = new BufferGeometry();
    for (const [k, a] of Object.entries(this.attributes)) {
      const out = [];
      for (const i of this.index) for (let j = 0; j < a.itemSize; j++) out.push(a.array[i * a.itemSize + j]);
      g.attributes[k] = new Float32BufferAttribute(out, a.itemSize);
    }
    return g;
  }
  applyMatrix4(m) {
    const e = m.elements;
    for (const [name, w] of [['position', 1], ['normal', 0]]) {
      const a = this.attributes[name]?.array;
      if (!a) continue;
      for (let i = 0; i < a.length; i += 3) {
        const x = a[i], y = a[i + 1], z = a[i + 2];
        a[i] = e[0] * x + e[4] * y + e[8] * z + e[12] * w;
        a[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] * w;
        a[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] * w;
      }
    }
    return this;
  }
  translate(x, y, z) { const m = new Matrix4(); m.elements[12] = x; m.elements[13] = y; m.elements[14] = z; return this.applyMatrix4(m); }
  rotateX(a) { return this.applyMatrix4(new Matrix4().compose(new Vector3(), new Vector3(a, 0, 0), new Vector3(1, 1, 1))); }
  computeVertexNormals() {}
  dispose() {}
}
// Surface of revolution / grid builder shared by the primitive shapes.
function grid(geo, nu, nv, fn) {
  const pos = [], nor = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = fn(i / nu, j / nv); pos.push(...p); nor.push(...n); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  geo.index = idx;
}
export class PlaneGeometry extends BufferGeometry {
  constructor(w, h, sx = 1, sy = 1) { super(); grid(this, sx, sy, (u, v) => [[(u - 0.5) * w, (0.5 - v) * h, 0], [0, 0, 1]]); }
}
export class CylinderGeometry extends BufferGeometry {
  constructor(rt, rb, h, s = 8) {
    super();
    const rings = [[0, h / 2, 1], [rt, h / 2, 1], [rt, h / 2, 0], [rb, -h / 2, 0], [rb, -h / 2, -1], [0, -h / 2, -1]];
    grid(this, s, 5, (u, v) => {
      const [r, y, cap] = rings[Math.round(v * 5)], a = u * Math.PI * 2;
      return [[Math.sin(a) * r, y, Math.cos(a) * r], cap ? [0, cap, 0] : [Math.sin(a), 0, Math.cos(a)]];
    });
  }
}
export class ConeGeometry extends CylinderGeometry { constructor(r, h, s) { super(0, r, h, s); } }
export class BoxGeometry extends BufferGeometry {
  constructor(w, h, d) {
    super();
    const pos = [], nor = [], idx = [];
    for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
      const base = pos.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0], n = [0, 0, 0];
        p[axis] = s; p[(axis + 1) % 3] = u * s; p[(axis + 2) % 3] = v; n[axis] = s;
        pos.push((p[0] * w) / 2, (p[1] * h) / 2, (p[2] * d) / 2); nor.push(...n);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    this.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    this.index = idx;
  }
}
export class SphereGeometry extends BufferGeometry {
  constructor(r, w = 8, h = 6) {
    super();
    grid(this, w, h, (u, v) => {
      const a = u * Math.PI * 2, b = v * Math.PI, n = [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)];
      return [n.map((c) => c * r), n];
    });
  }
}
export class CircleGeometry extends BufferGeometry {
  constructor(r, s) { super(); grid(this, s, 1, (u, v) => { const a = u * Math.PI * 2; return [[Math.cos(a) * r * v, Math.sin(a) * r * v, 0], [0, 0, 1]]; }); }
}
export class TorusGeometry extends BufferGeometry {
  constructor(r, t, rs, ts, arc = Math.PI * 2) {
    super();
    grid(this, ts, rs, (u, v) => {
      const a = u * arc, b = v * Math.PI * 2, n = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
      return [[(r + t * Math.cos(b)) * Math.cos(a), (r + t * Math.cos(b)) * Math.sin(a), t * Math.sin(b)], n];
    });
  }
}
export class Color {
  constructor(hex = 0xffffff) { this.r = ((hex >> 16) & 255) / 255; this.g = ((hex >> 8) & 255) / 255; this.b = (hex & 255) / 255; }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  copy(c) { return this.setRGB(c.r, c.g, c.b); }
}
class Material {
  constructor(p = {}) { Object.assign(this, { opacity: 1, transparent: false }, p); this.color = new Color(p.color); }
  dispose() {}
}
export class MeshToonMaterial extends Material { get lit() { return true; } }
export class MeshBasicMaterial extends Material {}
export class PointsMaterial extends Material {}
export class DataTexture { constructor() {} }
export class Fog { constructor(color, near, far) { this.color = new Color(color); this.near = near; this.far = far; } }
export class HemisphereLight extends Object3D { constructor(a, b, i) { super(); this.intensity = i; } }
export class DirectionalLight extends Object3D { constructor(c, i) { super(); this.color = new Color(c); this.intensity = i; } }

export class WebGLRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    const gl = (this.gl = this.domElement.getContext('webgl'));
    this.ratio = 1; this.calls = 0;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = (this.prog = gl.createProgram());
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `attribute vec3 position, normal, color; uniform mat4 vp, model; uniform float size;
      varying vec3 n, vc; varying float dist;
      void main(){ vec4 c = vp * model * vec4(position,1.0); gl_Position = c; gl_PointSize = size; n = mat3(model)*normal; vc = color; dist = c.w; }`));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision mediump float; uniform vec3 tint, fogColor, sun; uniform float lit, alpha, near, far, bright;
      varying vec3 n, vc; varying float dist;
      void main(){ float k = 1.0; if (lit > 0.5) { float d = dot(normalize(n), sun); k = (d > 0.5 ? 1.0 : d > -0.1 ? 0.82 : 0.6) * bright; }
        vec3 col = tint * vc * k; gl_FragColor = vec4(mix(col, fogColor, clamp((dist-near)/(far-near),0.0,1.0)), alpha); }`));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    this.buffers = new WeakMap();
  }
  setPixelRatio(r) { this.ratio = r; }
  setSize(w, h) { this.domElement.width = w * this.ratio; this.domElement.height = h * this.ratio; }
  buffer(attr) {
    const gl = this.gl;
    let b = this.buffers.get(attr);
    if (!b) { b = { buf: gl.createBuffer(), version: -1 }; this.buffers.set(attr, b); }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
    if (b.version !== attr.version) { gl.bufferData(gl.ARRAY_BUFFER, attr.array, gl.STATIC_DRAW); b.version = attr.version; }
  }
  render(scene, cam) {
    const gl = this.gl, p = this.prog, bg = scene.background, loc = (n) => gl.getUniformLocation(p, n);
    this.u ||= Object.fromEntries(['vp', 'model', 'size', 'tint', 'fogColor', 'sun', 'lit', 'alpha', 'near', 'far', 'bright'].map((n) => [n, loc(n)]));
    const u = this.u;
    gl.viewport(0, 0, this.domElement.width, this.domElement.height);
    gl.clearColor(bg.r, bg.g, bg.b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(p); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(u.vp, false, mul(cam.projectionMatrix.elements, cam.matrixWorldInverse));
    let sun = [0.4, 0.8, 0.4], bright = 1;
    for (const o of scene.children) {
      if (o instanceof DirectionalLight) { const l = Math.hypot(o.position.x, o.position.y, o.position.z) || 1; sun = [o.position.x / l, o.position.y / l, o.position.z / l]; }
      if (o instanceof HemisphereLight) bright = 0.35 + o.intensity * 0.4;
    }
    gl.uniform3fv(u.sun, sun); gl.uniform1f(u.bright, bright);
    gl.uniform3f(u.fogColor, scene.fog.color.r, scene.fog.color.g, scene.fog.color.b);
    this.calls = 0;
    const later = [];
    const attr = (name, a, fallback) => {
      const l = gl.getAttribLocation(p, name);
      if (a) { this.buffer(a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, a.itemSize, gl.FLOAT, false, 0, 0); }
      else { gl.disableVertexAttribArray(l); gl.vertexAttrib3f(l, ...fallback); }
    };
    const draw = (o, matrices) => {
      const g = o.geometry, m = o.material, a = g.attributes;
      attr('position', a.position); attr('normal', a.normal, [0, 1, 0]); attr('color', m.vertexColors ? a.color : null, [1, 1, 1]);
      gl.uniform3f(u.tint, m.color.r, m.color.g, m.color.b);
      gl.uniform1f(u.lit, m.lit ? 1 : 0); gl.uniform1f(u.alpha, m.transparent ? m.opacity : 1);
      gl.uniform1f(u.near, m.fog === false ? 1e6 : scene.fog.near); gl.uniform1f(u.far, m.fog === false ? 2e6 : scene.fog.far);
      gl.uniform1f(u.size, 2);
      if (m.side === BackSide) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); } else gl.disable(gl.CULL_FACE);
      gl.depthMask(m.depthWrite !== false);
      let ib;
      if (g.index) {
        ib = g.ib || (g.ib = gl.createBuffer());
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        if (!g.uploaded) { gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.index), gl.STATIC_DRAW); g.uploaded = true; }
      }
      for (const mm of matrices) {
        gl.uniformMatrix4fv(u.model, false, mm);
        if (o instanceof Points) gl.drawArrays(gl.POINTS, 0, a.position.count);
        else if (g.index) gl.drawElements(gl.TRIANGLES, g.index.length, gl.UNSIGNED_SHORT, 0);
        else gl.drawArrays(gl.TRIANGLES, 0, a.position.count);
        this.calls++;
      }
    };
    const walk = (o, parent) => {
      if (!o.visible) return;
      o.updateMatrix();
      const world = mul(parent, o.matrix.elements);
      if (o.geometry) {
        const list = o instanceof InstancedMesh ? o.matrices.map((m) => mul(world, m)) : [world];
        if (o.material.transparent) later.push([o, list]); else draw(o, list);
      }
      for (const c of o.children) walk(c, world);
    };
    walk(scene, new Matrix4().elements);
    later.forEach(([o, l]) => draw(o, l));
  }
}
