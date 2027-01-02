// Collects coloured, bone-weighted triangles into one skinned geometry per character.
export const BONES = {
  // name: [parent, rest position in model space]
  hips: [null, [0, 0.98, 0]], spine: ['hips', [0, 1.12, 0]], chest: ['spine', [0, 1.34, 0]],
  neck: ['chest', [0, 1.6, 0]], head: ['neck', [0, 1.7, 0]],
  hairB: ['head', [0, 1.9, -0.18]], hairF: ['head', [0, 2.08, 0.12]],
  lids: ['head', [0, 1.965, 0.2]], mouth: ['head', [0, 1.795, 0.2]],
  armL: ['chest', [0.25, 1.5, 0]], foreL: ['armL', [0.31, 1.19, 0]], handL: ['foreL', [0.34, 0.9, 0]], fingL: ['handL', [0.345, 0.82, 0]],
  armR: ['chest', [-0.25, 1.5, 0]], foreR: ['armR', [-0.31, 1.19, 0]], handR: ['foreR', [-0.34, 0.9, 0]], fingR: ['handR', [-0.345, 0.82, 0]],
  legL: ['hips', [0.115, 0.94, 0]], shinL: ['legL', [0.125, 0.52, 0]], footL: ['shinL', [0.13, 0.11, 0]],
  legR: ['hips', [-0.115, 0.94, 0]], shinR: ['legR', [-0.125, 0.52, 0]], footR: ['shinR', [-0.13, 0.11, 0]],
  cape: ['chest', [0, 1.5, -0.17]], cape2: ['cape', [0, 0.98, -0.25]],
  weapon: ['handR', [-0.34, 0.85, 0.01]], sheath: ['chest', [0, 1.34, -0.2]],
};
export const BONE_NAMES = Object.keys(BONES);
const INDEX = Object.fromEntries(BONE_NAMES.map((n, i) => [n, i]));

export function createBuilder(THREE) {
  const color = new THREE.Color();
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

  class Builder {
    constructor(fabric) {
      this.pos = []; this.nor = []; this.col = []; this.uv = []; this.si = []; this.sw = [];
      this.fabric = fabric; // atlas rectangle with a cloth weave, used by everything but faces
    }

    /**
     * Adds an indexed part. points: [[x,y,z]], tris: [i,j,k], skin: (i) => [[bone, weight], ...] or a bone name,
     * shade: (i) => brightness, uvs: (triangle point indices) => [u0,v0,u1,v1,u2,v2] or null for fabric.
     */
    part(points, tris, hex, skin, { shade, uvs, flat, faceColors } = {}) {
      const normals = points.map(() => new THREE.Vector3());
      for (let t = 0; t < tris.length; t += 3) {
        a.fromArray(points[tris[t]]); b.fromArray(points[tris[t + 1]]); c.fromArray(points[tris[t + 2]]);
        c.sub(b); a.sub(b); c.cross(a);
        for (let k = 0; k < 3; k++) normals[tris[t + k]].add(c);
      }
      // Weld shading across seams where rings wrap round.
      const seen = new Map();
      points.forEach((p, i) => {
        const key = p.map((n) => Math.round(n * 2000)).join();
        const j = seen.get(key);
        if (j === undefined) seen.set(key, i); else { normals[j].add(normals[i]); normals[i] = normals[j]; }
      });
      const f = this.fabric;
      for (let t = 0; t < tris.length; t += 3) {
        const ids = [tris[t], tris[t + 1], tris[t + 2]];
        let uv = uvs?.(ids);
        if (!uv) {
          // Each triangle gets a small patch of weave, so the cloth has texture without seams.
          const p = points[ids[0]], u = (((p[0] + p[2]) * 1.7) % 1 + 1) % 1 * 0.7, w = (((p[1] * 1.7) % 1) + 1) % 1 * 0.7;
          uv = [];
          for (const i of ids) {
            const q = points[i];
            uv.push(f[0] + (f[2] - f[0]) * Math.min(1, Math.max(0, u + (q[0] + q[2] - p[0] - p[2]) * 1.7)), f[1] + (f[3] - f[1]) * Math.min(1, Math.max(0, w + (q[1] - p[1]) * 1.7)));
          }
        }
        let fn = null;
        if (flat) { a.fromArray(points[ids[0]]); b.fromArray(points[ids[1]]); c.fromArray(points[ids[2]]); fn = c.sub(b).cross(a.sub(b)).clone(); }
        ids.forEach((i, k) => {
          this.pos.push(...points[i]);
          v.copy(fn || normals[i]).normalize();
          this.nor.push(v.x, v.y, v.z);
          color.set(faceColors ? faceColors[t / 3] : hex);
          const s = shade ? shade(i) : 1;
          this.col.push(color.r * s, color.g * s, color.b * s);
          this.uv.push(uv[k * 2], uv[k * 2 + 1]);
          const w = typeof skin === 'string' ? [[skin, 1]] : skin(i);
          for (let q = 0; q < 4; q++) { this.si.push(w[q] ? INDEX[w[q][0]] : 0); this.sw.push(w[q] ? w[q][1] : 0); }
        });
      }
    }

    /**
     * A tube through rings {c:[x,y,z], rx, rz, w: [[bone, weight]], s: brightness, color}.
     * fold adds cloth wrinkles; cap closes the ends.
     */
    loft(rings, seg, hex, { fold = 0, cap = true, open = 0, colors, flat } = {}) {
      const points = [], tris = [], skins = [], shades = [], cols = [];
      const n = seg + 1;
      rings.forEach((r, j) => {
        for (let i = 0; i < n; i++) {
          const t = (i / seg) * (Math.PI * 2 - open) + open / 2; // angle 0 = front
          const wr = fold * (r.fold ?? 1) * (Math.sin(t * 3 + j * 2.4) * 0.6 + Math.sin(t * 7 - j * 1.3) * 0.4);
          const k = 1 + wr;
          points.push([r.c[0] + Math.sin(t) * r.rx * k, r.c[1] + (r.dy ? r.dy(t) : 0), r.c[2] + Math.cos(t) * r.rz * k]);
          skins.push(r.w);
          shades.push((r.s ?? 1) * (1 + wr * 3.2));
        }
      });
      const colorAt = (i, j) => {
        const r = rings[j], next = rings[Math.min(j + 1, rings.length - 1)];
        if (!colors) return r.color ?? hex;
        const t = ((i + 0.5) / seg) * (Math.PI * 2 - open) + open / 2;
        return colors(t, { ...r, c: [r.c[0], (r.c[1] + next.c[1]) / 2, r.c[2]] }, j);
      };
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
        const p = j * n + i, q = p + n;
        tris.push(p, p + 1, q, p + 1, q + 1, q);
        cols.push(colorAt(i, j), colorAt(i, j));
      }
      // Rings may run downwards (limbs) or upwards (torso); keep the faces outward.
      if (rings[0].c[1] > rings[rings.length - 1].c[1]) for (let t = 0; t < tris.length; t += 3) [tris[t + 1], tris[t + 2]] = [tris[t + 2], tris[t + 1]];
      if (cap) for (const j of [0, rings.length - 1]) {
        const r = rings[j], center = points.length;
        points.push([...r.c]); skins.push(r.w); shades.push(r.s ?? 1);
        const end = colorAt(0, Math.min(j, rings.length - 2));
        const up = (j === 0) === (rings[0].c[1] > rings[rings.length - 1].c[1]);
        for (let i = 0; i < seg; i++) {
          const p = j * n + i;
          if (up) tris.push(center, p, p + 1); else tris.push(center, p + 1, p);
          cols.push(end);
        }
      }
      this.part(points, tris, hex, (i) => skins[i], { shade: (i) => shades[i], faceColors: cols, flat });
    }

    /** A rigid primitive (any THREE geometry) attached to one bone. */
    shape(geo, hex, bone, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], flat = false, shade } = {}) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), new THREE.Vector3(...scale));
      const p = geo.attributes.position, idx = geo.index;
      const points = [];
      for (let i = 0; i < p.count; i++) points.push(v.fromBufferAttribute(p, i).applyMatrix4(m).toArray());
      const tris = idx ? Array.from(idx.array) : points.map((_, i) => i);
      this.part(points, tris, hex, bone, { flat, shade });
    }

    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.2);
      return g;
    }
  }
  return Builder;
}
