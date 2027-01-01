// Small geometry toolkit: bake many primitives into one vertex-coloured mesh.
export function createGeom(THREE) {
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  const nm = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();

  class Batch {
    constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.wind = []; }
    get empty() { return !this.pos.length; }

    /**
     * opts: x y z rx ry rz sx sy sz, uv: 'world' (box projected, texel scale `tile`) or 'own',
     * rect: atlas rectangle [u0, v0, u1, v1], ao: darken toward the bottom, wind: sway weight,
     * up: blend normals upward (soft foliage lighting).
     */
    add(geo, hex, o = {}) {
      dummy.position.set(o.x || 0, o.y || 0, o.z || 0);
      dummy.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
      dummy.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
      dummy.updateMatrix();
      nm.getNormalMatrix(dummy.matrix);
      color.set(hex);
      const p = geo.attributes.position, nn = geo.attributes.normal, uv = geo.attributes.uv, idx = geo.index;
      const count = idx ? idx.count : p.count;
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < p.count; i++) { minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
      const tile = o.tile || 0.25, rect = o.rect;
      for (let k = 0; k < count; k++) {
        const i = idx ? idx.getX(k) : k;
        const h = (p.getY(i) - minY) / (maxY - minY || 1);
        v.fromBufferAttribute(p, i).applyMatrix4(dummy.matrix);
        n.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
        this.pos.push(v.x, v.y, v.z);
        if (o.up) n.y += o.up, n.normalize();
        this.nor.push(n.x, n.y, n.z);
        const s = o.ao ? 1 - o.ao * (1 - h) : 1; // baked ambient occlusion
        this.col.push(color.r * s, color.g * s, color.b * s);
        if (rect) this.uv.push(rect[0] + uv.getX(i) * (rect[2] - rect[0]), rect[1] + uv.getY(i) * (rect[3] - rect[1]));
        else if (o.uv === 'own') this.uv.push(uv.getX(i), uv.getY(i));
        else {
          const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
          if (ay > 0.5 && ay >= ax * 0.8 && ay >= az * 0.8) this.uv.push(v.x * tile, v.z * tile);
          else if (ax > az) this.uv.push(v.z * tile, v.y * tile);
          else this.uv.push(v.x * tile, v.y * tile);
        }
        this.wind.push(typeof o.wind === 'function' ? o.wind(h) : o.wind || 0);
      }
    }

    geometry(withWind = false) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      if (withWind) g.setAttribute('wind', new THREE.Float32BufferAttribute(this.wind, 1));
      g.computeBoundingSphere();
      return g;
    }
  }
  return { Batch };
}
