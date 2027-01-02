// Turns a character description into a skinned, animated model.
import { rng } from '../core/utils.js';
import { createBuilder, BONES, BONE_NAMES } from '../character/builder.js';
import { createFaceAtlas } from '../character/face.js';
import { buildHead, buildHair, buildHeadgear } from '../character/head.js';
import { buildBody } from '../character/body.js';
export { animate } from '../character/animation.js';

const DEFAULTS = {
  skin: 0xffd9bd, hair: 0x2b2140, hairStyle: 'short', eyes: 'round', iris: 0x3a6ab0, mouth: 'line',
  top: 0x3d5a80, bottom: 0x2e2a40, accent: 0xc8463c, scale: 1,
};

export function createModels(THREE, toon) {
  const atlas = createFaceAtlas(THREE);
  const Builder = createBuilder(THREE);

  // Cel shading with a warm shadow tone and a soft rim light.
  const ramp = new THREE.DataTexture(new Uint8Array([150, 118, 138, 255, 196, 168, 172, 255, 255, 250, 244, 255, 255, 255, 255, 255]), 4, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const stepped = ramp.image.data.slice();
  /** Swaps between hard anime shading and a smooth, skin-like falloff. */
  function setLook(film) {
    const a = film ? [128, 96, 112] : null, data = ramp.image.data;
    if (!film) data.set(stepped);
    else for (let i = 0; i < 4; i++) {
      const k = [0, 0.18, 0.8, 1][i];
      data.set([a[0] + (255 - a[0]) * k, a[1] + (250 - a[1]) * k, a[2] + (245 - a[2]) * k, 255], i * 4);
    }
    ramp.minFilter = ramp.magFilter = film ? THREE.LinearFilter : THREE.NearestFilter;
    ramp.needsUpdate = true;
  }
  function material(flash = 0) {
    const m = new THREE.MeshToonMaterial({ map: atlas.texture, vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide, emissive: flash });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * 0.55;\n#include <opaque_fragment>');
    };
    return m;
  }
  const solid = material(), flashing = material(0x884444);
  const outline = new THREE.MeshBasicMaterial({ color: 0x1a1024, side: THREE.BackSide });
  outline.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(objectNormal) * 0.0095;'); };
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });
  const shadowGeo = new THREE.CircleGeometry(0.45, 16);

  let outlines = true;
  const rigs = new Set();
  const geometries = new Map();

  /** Geometry is cached by description, at two levels of detail. */
  function geometry(spec, hi) {
    const key = JSON.stringify(spec) + hi;
    let g = geometries.get(key);
    if (g) return g;
    const s = { ...DEFAULTS, ...spec };
    const feats = { eyes: s.eyes, iris: s.iris, brow: s.old ? 0xd8d8de : s.hair, mouth: s.mouth, female: s.female, old: s.old, child: s.child, scar: s.scar, paint: s.paint };
    const face = atlas.face(JSON.stringify(feats), feats);
    const b = new Builder(atlas.fabric);
    const rand = rng([...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7));
    buildBody(b, s, hi, rand, THREE);
    // The head is built full size, then enlarged around the neck for young characters.
    const start = b.pos.length;
    buildHead(b, s, face, hi, THREE);
    buildHair(b, s, hi, rand, THREE);
    buildHeadgear(b, s, hi, THREE);
    const head = s.head || 1;
    if (head !== 1) for (let i = start; i < b.pos.length; i += 3) {
      b.pos[i] *= head;
      b.pos[i + 1] = 1.7 + (b.pos[i + 1] - 1.7) * head;
      b.pos[i + 2] *= head;
    }
    g = b.geometry();
    geometries.set(key, g);
    return g;
  }

  function character(spec) {
    const s = { ...DEFAULTS, ...spec };
    const bones = {}, list = [];
    for (const name of BONE_NAMES) {
      const [parent, at] = BONES[name];
      const bone = new THREE.Bone();
      const p = parent ? BONES[parent][1] : [0, 0, 0];
      bone.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
      if (parent) bones[parent].add(bone);
      bones[name] = bone;
      list.push(bone);
    }
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    body.add(bones.hips);
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(list);
    const make = (mat) => {
      const m = new THREE.SkinnedMesh(geometry(spec, false), mat);
      m.bind(skeleton, new THREE.Matrix4());
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.2);
      body.add(m);
      return m;
    };
    const mesh = make(solid), ink = make(outline);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    root.add(shadow);
    root.scale.setScalar(s.scale);
    const rig = {
      root, body, bones, mesh, ink, shadow, spec, scale: s.scale, detail: false, seed: Math.random() * 10, restHip: BONES.hips[1][1],
      hasWeapon: !!s.weapon, sheathed: ['katana', 'darkblade', 'twin'].includes(s.weapon), keepSheath: s.weapon === 'twin',
      state: { time: Math.random() * 10, phase: Math.random() * 6, yaw: 0, grounded: true, land: 0, blink: 1 + Math.random() * 3, curl: 0.35, hipY: 0, lean: 0, roll: 0, bodyX: 0, bodyY: 0, armed: 0 },
    };
    bones.lids.scale.y = bones.mouth.scale.y = 0.001;
    bones.weapon.scale.setScalar(rig.sheathed ? 0.001 : 1);
    rigs.add(rig);
    lod(rig, 100);
    return rig;
  }

  /** Full detail up close, a light version further away. Returns nothing. */
  function lod(rig, distance) {
    const detail = distance < 17;
    const near = distance < 30;
    if (detail !== rig.detail) {
      rig.detail = detail;
      rig.mesh.geometry = rig.ink.geometry = geometry(rig.spec, detail);
    }
    rig.mesh.castShadow = near;
    rig.ink.visible = outlines && near;
  }

  /** Changes a character's looks in place (used by the wardrobe). */
  function restyle(rig, spec) {
    for (const key of [...geometries.keys()]) if (key.startsWith(JSON.stringify(rig.spec))) { geometries.get(key).dispose(); geometries.delete(key); }
    rig.spec = spec;
    rig.mesh.geometry = rig.ink.geometry = geometry(spec, rig.detail);
    rig.hasWeapon = !!spec.weapon;
  }

  const flash = (rig, on) => { if (rig.mesh) rig.mesh.material = on ? flashing : solid; };

  function dummy() {
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const add = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); m.castShadow = true; body.add(m); };
    add(new THREE.CylinderGeometry(0.11, 0.14, 1.2, 10), 0x7a5232, 0, 0.6, 0);
    add(new THREE.CylinderGeometry(0.32, 0.27, 0.85, 14), 0xd8b56a, 0, 1.25, 0);
    for (const y of [0.98, 1.5]) add(new THREE.TorusGeometry(0.3, 0.025, 6, 18).rotateX(Math.PI / 2), 0x8a6a3a, 0, y, 0);
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.35, 8).rotateZ(Math.PI / 2), 0x7a5232, 0, 1.45, 0);
    add(new THREE.SphereGeometry(0.28, 16, 12), 0xd8b56a, 0, 1.95, 0);
    add(new THREE.TorusGeometry(0.16, 0.03, 6, 18), 0xd8382f, 0, 1.25, 0.31);
    add(new THREE.SphereGeometry(0.05, 8, 8), 0xd8382f, 0, 1.25, 0.31);
    return { root, body, scale: 1 };
  }

  const setOutlines = (on) => { outlines = on; for (const r of rigs) if (!on) r.ink.visible = false; };
  const release = (rig) => rigs.delete(rig);

  return { setLook, character, dummy, lod, restyle, flash, release, setOutlines, atlas };
}
