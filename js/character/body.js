// Torso, limbs, hands, feet, clothing layers, accessories and weapons.

const W = (bone) => [[bone, 1]];
const mix = (a, b, t) => [[a, 1 - t], [b, t]];

export function buildBody(b, s, hi, rand, THREE) {
  const seg = hi ? 16 : 7;
  const wide = s.build || 1;                // shoulder and limb thickness
  const fem = s.female ? 1 : 0;
  const top = s.top, bottom = s.bottom, skin = s.skin, trim = s.trim ?? 0x231c30;
  const ring = (y, rx, rz, w, extra = {}) => ({ c: [0, y, extra.z || 0], rx: rx * (extra.raw ? 1 : wide), rz: rz * wide, w, ...extra });

  // ---- neck ----
  b.loft([{ c: [0, 1.55, 0], rx: 0.084 * wide, rz: 0.08 * wide, w: mix('chest', 'neck', 0.4), s: 0.86 }, { c: [0, 1.72, 0], rx: 0.074 * wide, rz: 0.072 * wide, w: mix('neck', 'head', 0.5) }], seg, skin, { cap: false });

  // ---- torso: jacket with a hem flare, waist and shoulders ----
  const chestX = 0.205 + (fem ? -0.015 : 0.01), waistX = fem ? 0.138 : 0.168, hipX = fem ? 0.195 : 0.175;
  const torso = [
    ring(0.9, hipX, 0.135, W('hips'), { color: bottom, s: 0.9 }),
    ring(1.01, hipX, 0.135, W('hips'), { color: bottom }),
    ring(1.015, hipX + 0.018, 0.15, mix('hips', 'spine', 0.2), { s: 0.9 }),
    ring(1.12, waistX, 0.115, W('spine'), { s: 0.93 }),
    ring(1.24, waistX + 0.012, 0.125, mix('spine', 'chest', 0.4)),
    ring(1.37, chestX, 0.152 + fem * 0.02, W('chest'), { z: fem * 0.012 }),
    ring(1.47, chestX + 0.018, 0.135, W('chest')),
    ring(1.55, 0.17, 0.11, W('chest')),
    ring(1.6, 0.085, 0.08, mix('chest', 'neck', 0.3), { s: 0.9 }),
  ];
  const inner = s.inner ?? 0x2b2438;
  // The jacket opens in a V over an undershirt, with a trim line down the front.
  b.loft(torso, seg * 2, top, { fold: 0.028, colors: (t, r) => {
    const a = Math.atan2(Math.sin(t), Math.cos(t)), y = r.c[1];
    if (r.color) return r.color;
    if (y > 1.3 && Math.abs(a) < (y - 1.28) * 2.1) return inner;
    return Math.abs(a) < 0.1 && s.zip !== false ? trim : top;
  } });
  // Collar
  if (s.collar !== 'none') {
    const high = s.collar === 'high';
    b.loft([ring(1.545, 0.135, 0.115, W('chest')), ring(high ? 1.7 : 1.625, high ? 0.125 : 0.11, high ? 0.115 : 0.1, mix('chest', 'neck', high ? 0.7 : 0.4))], seg * 2, s.collarColor ?? trim, { cap: false, open: 0.9, fold: 0.02 });
  }
  // Belt or sash with a buckle and hanging tails.
  b.loft([ring(1.03, waistX + 0.022, 0.142, mix('hips', 'spine', 0.5)), ring(1.1, waistX + 0.012, 0.132, W('spine'))], seg, s.accent, { cap: false, fold: 0.02 });
  b.shape(new THREE.BoxGeometry(0.07, 0.065, 0.02), 0xd9c07a, 'spine', { at: [0, 1.065, 0.145 * wide], flat: true });
  if (s.sashTails) for (const x of [-1, 1]) b.shape(new THREE.BoxGeometry(0.06, 0.32, 0.012), s.accent, 'hips', { at: [0.1 + x * 0.035, 0.88, 0.16 * wide], rot: [-0.06, 0, x * 0.1], flat: true });

  // ---- legs ----
  const baggy = s.baggy ?? 1;
  for (const [x, leg, shin, foot] of [[1, 'legL', 'shinL', 'footL'], [-1, 'legR', 'shinR', 'footR']]) {
    const r = (y, cx, rx, rz, w, extra = {}) => ({ c: [x * cx, y, 0], rx: rx * wide, rz: rz * wide, w, ...extra });
    const skirt = s.skirt || s.shorts;
    const lower = s.shorts ? skin : s.tights ?? bottom;
    b.loft([
      r(0.98, 0.095, 0.095, 0.105, mix('hips', leg, 0.4)),
      r(0.86, 0.115, 0.102 * baggy, 0.105 * baggy, W(leg)),
      r(0.68, 0.122, 0.085 * baggy, 0.088 * baggy, W(leg)),
      r(0.57, 0.125, 0.072 * baggy, 0.077 * baggy, mix(leg, shin, 0.25), { s: 0.9 }),
    ], seg, s.skirt ? lower : bottom, { fold: s.shorts ? 0.01 : 0.045, cap: false });
    b.loft([
      r(0.57, 0.125, 0.072 * baggy, 0.077 * baggy, mix(leg, shin, 0.25), { s: 0.9 }),
      r(0.5, 0.125, 0.066 * baggy, 0.074 * baggy, mix(leg, shin, 0.75), { s: 0.93 }),
      r(0.39, 0.127, 0.074 * baggy, 0.078 * baggy, W(shin)),
      r(0.24, 0.129, 0.06 * baggy, 0.062 * baggy, W(shin), { s: 0.9 }),
      r(0.1, 0.13, 0.047, 0.052, mix(shin, foot, 0.5)),
    ], seg, skirt ? lower : bottom, { fold: skirt ? 0.01 : 0.04, cap: false });
    // Ankle wraps
    if (s.wraps !== false) b.loft([r(0.12, 0.13, 0.057, 0.062, mix(shin, foot, 0.4)), r(0.31, 0.128, 0.068 * baggy, 0.072 * baggy, W(shin))], seg, s.wrapColor ?? 0xe9e0cc, { fold: 0.05, cap: false });
    // Kunai pouch on the right thigh.
    if (x < 0 && s.pouch) {
      b.shape(new THREE.BoxGeometry(0.06, 0.15, 0.1), 0x4a3828, leg, { at: [-0.225, 0.74, 0], flat: true });
      for (let i = 0; i < 2; i++) b.shape(new THREE.ConeGeometry(0.014, 0.08, 4), 0xaab4c4, leg, { at: [-0.232, 0.855, -0.022 + i * 0.045], flat: true });
      b.loft([r(0.76, 0.122, 0.096 * baggy, 0.098 * baggy, W(leg)), r(0.79, 0.12, 0.098 * baggy, 0.1 * baggy, W(leg))], seg, trim, { cap: false });
    }
    // Foot: sandal sole, foot and toes, straps.
    const boots = s.boots;
    b.shape(new THREE.BoxGeometry(0.125, 0.035, 0.27), boots ? 0x1c1826 : 0x5a4330, foot, { at: [x * 0.13, 0.02, 0.055], flat: true });
    b.loft([{ c: [x * 0.13, 0.035, 0.05], rx: 0.058, rz: 0.118, w: W(foot) }, { c: [x * 0.13, 0.085, 0.035], rx: 0.05, rz: 0.092, w: W(foot) }, { c: [x * 0.13, 0.135, 0], rx: 0.044, rz: 0.05, w: mix(foot, shin, 0.3) }], seg, boots ? s.bootColor ?? 0x2a2438 : skin);
    if (!boots) {
      if (hi) for (let i = 0; i < 4; i++) b.shape(new THREE.SphereGeometry(0.017, 6, 5), skin, foot, { at: [x * 0.13 + (i - 1.5) * 0.028, 0.05, 0.17 - Math.abs(i - 1) * 0.006], scale: [1, 0.85, 1.4] });
      b.shape(new THREE.BoxGeometry(0.118, 0.022, 0.035), 0x24202e, foot, { at: [x * 0.13, 0.09, 0.085], rot: [0.28, 0, 0], flat: true });
      b.loft([r(0.105, 0.13, 0.054, 0.058, mix(shin, foot, 0.5)), r(0.145, 0.13, 0.052, 0.056, W(shin))], seg, 0x24202e, { cap: false });
    }
  }

  // ---- skirt, tabard or long robe ----
  if (s.skirt || s.robe) {
    const len = s.robe ? 0.2 : 0.66;
    const flare = (y, rx, rz, t) => ({ c: [0, y, 0], rx: rx * wide, rz: rz * wide, w: mix('hips', 'legL', 0), t });
    const rows = [flare(1.04, waistX + 0.035, 0.15, 0), flare(0.84, hipX + 0.045, 0.18, 0.4), flare(len + 0.07, hipX + (s.robe ? 0.085 : 0.064), s.robe ? 0.212 : 0.195, 0.65), flare(len, hipX + (s.robe ? 0.095 : 0.07), s.robe ? 0.22 : 0.2, 0.7)];
    // Each side of the hem follows the leg under it, so it moves with a stride.
    const points = [], tris = [], skins = [], cols = [], n = seg * 2 + 1;
    rows.forEach((q, j) => {
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1)) * (Math.PI * 2 - (s.robe ? 0.5 : 0)) + (s.robe ? 0.25 : 0);
        const wr = Math.sin(t * 6 + j) * 0.03 * j;
        points.push([Math.sin(t) * q.rx * (1 + wr), q.c[1], Math.cos(t) * q.rz * (1 + wr)]);
        const leg = Math.sin(t) >= 0 ? 'legL' : 'legR';
        skins.push(j ? [['hips', 1 - q.t * Math.abs(Math.sin(t) * 0.5 + Math.cos(t) * 0.5)], [leg, q.t * Math.abs(Math.sin(t) * 0.5 + Math.cos(t) * 0.5)]] : [['hips', 1]]);
      }
    });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) {
      const p = j * n + i, q = p + n;
      tris.push(p, q, p + 1, p + 1, q, q + 1);
      const hex = j === rows.length - 2 && s.hem ? s.hem : s.skirt ?? s.robe;
      cols.push(hex, hex);
    }
    b.part(points, tris, s.skirt ?? s.robe, (i) => skins[i], { faceColors: cols, shade: (i) => 1 + Math.sin((i % n) * 1.9) * 0.08 });
  }

  // ---- arms and hands ----
  const sleeve = s.sleeve ?? 'long';
  for (const [x, arm, fore, hand, fing] of [[1, 'armL', 'foreL', 'handL', 'fingL'], [-1, 'armR', 'foreR', 'handR', 'fingR']]) {
    const r = (y, cx, rad, w, extra = {}) => ({ c: [x * cx, y, 0], rx: rad * wide, rz: rad * wide, w, ...extra });
    const upper = sleeve === 'none' ? skin : top;
    const lower = sleeve === 'long' || sleeve === 'wide' ? top : skin;
    const puff = sleeve === 'wide' ? 1.5 : 1;
    b.loft([
      r(1.57, 0.185, 0.05, mix('chest', arm, 0.35)),
      r(1.5, 0.25, 0.082, mix('chest', arm, 0.8)),
      r(1.4, 0.275, 0.068, W(arm)),
      r(1.27, 0.298, 0.056, W(arm)),
      r(1.22, 0.305, 0.05, mix(arm, fore, 0.3), { s: 0.9 }),
    ], seg, upper, { fold: upper === skin ? 0 : 0.04, cap: false });
    b.loft([
      r(1.22, 0.305, 0.05, mix(arm, fore, 0.3), { s: 0.9 }),
      r(1.16, 0.313, 0.048 * puff, mix(arm, fore, 0.75), { s: 0.93 }),
      r(1.05, 0.324, 0.05 * puff, W(fore)),
      r(sleeve === 'wide' ? 0.95 : 0.9, 0.34, sleeve === 'wide' ? 0.085 : 0.033, W(fore)),
    ], seg, lower, { fold: lower === skin ? 0 : 0.045, cap: false });
    if (sleeve === 'wide') b.loft([r(0.95, 0.337, 0.034, W(fore)), r(0.9, 0.34, 0.032, mix(fore, hand, 0.5))], seg, skin, { cap: false });
    // Arm guard or wrist wrap
    if (s.guards) {
      b.loft([r(0.91, 0.339, 0.047, W(fore)), r(1.09, 0.32, 0.061, W(fore))], seg, s.guardColor ?? 0x3a4258, { cap: false });
      b.loft([r(1.055, 0.323, 0.062, W(fore)), r(1.085, 0.32, 0.064, W(fore))], seg, s.accent, { cap: false });
    }
    // Palm, four fingers and a thumb; gloves leave fingertips bare.
    const palm = s.gloves ?? skin;
    b.loft([{ c: [x * 0.34, 0.915, 0], rx: 0.029, rz: 0.036, w: mix(fore, hand, 0.6) }, { c: [x * 0.344, 0.87, 0.004], rx: 0.026, rz: 0.05, w: W(hand) }, { c: [x * 0.345, 0.825, 0.004], rx: 0.021, rz: 0.046, w: W(hand) }], hi ? 10 : 6, palm);
    const finger = (z, len, r0, bone, px = 0.345, py = 0.828, lean = 0) => b.loft([
      { c: [x * px, py, z], rx: r0, rz: r0, w: W(hand), color: palm },
      { c: [x * (px + 0.002), py - len * 0.55, z + lean * 0.5], rx: r0 * 0.9, rz: r0 * 0.9, w: W(bone), color: skin },
      { c: [x * (px + 0.002), py - len, z + lean], rx: r0 * 0.6, rz: r0 * 0.6, w: W(bone), color: skin },
    ], 5, skin);
    if (hi) {
      [[0.033, 0.075], [0.011, 0.085], [-0.012, 0.08], [-0.033, 0.062]].forEach(([z, len]) => finger(z, len, 0.0115, fing));
      finger(0.046, 0.06, 0.0135, hand, 0.338, 0.885, 0.035);
    } else finger(0, 0.07, 0.03, fing);
    // Pauldron
    if (s.pauldrons === 'both' || (s.pauldrons === 'left' && x > 0)) {
      for (let i = 0; i < 3; i++) b.shape(new THREE.SphereGeometry(0.1 - i * 0.006, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), i % 2 ? trim : s.armorColor ?? 0x59627a, arm, { at: [x * (0.27 + i * 0.012), 1.5 - i * 0.055, 0], rot: [0, 0, -x * 0.45], scale: [wide, 0.75, 1.15 * wide] });
    }
  }

  // ---- vest or chest armour ----
  if (s.vest) {
    const grow = 0.022;
    b.loft([
      ring(1.13, waistX + grow, 0.115 + grow, W('spine')), ring(1.25, waistX + 0.012 + grow, 0.125 + grow, mix('spine', 'chest', 0.4)),
      ring(1.37, chestX + grow, 0.155 + grow + fem * 0.02, W('chest'), { z: fem * 0.012 }), ring(1.47, chestX + 0.018 + grow, 0.138 + grow, W('chest')),
      ring(1.55, 0.168, 0.118, W('chest')),
    ], seg * 2, s.vest, { open: 0.32, cap: false, colors: (t, r) => (r.c[1] < 1.16 || r.c[1] > 1.52 ? trim : s.vest) });
    for (const x of [-1, 1]) for (let i = 0; i < 2; i++)
      b.shape(new THREE.BoxGeometry(0.065, 0.085, 0.035), s.vest, i ? 'spine' : 'chest', { at: [x * (0.075 + i * 0.012), 1.33 - i * 0.12, (0.17 - i * 0.028) * wide + fem * 0.02], flat: true, shade: () => 0.82 });
  }
  if (s.armor) {
    b.loft([ring(1.2, waistX + 0.035, 0.15, W('spine')), ring(1.38, chestX + 0.032, 0.185, W('chest')), ring(1.52, chestX, 0.15, W('chest'))], seg * 2, s.armorColor ?? 0x59627a, { cap: false, flat: false });
    for (let i = 0; i < 3; i++) b.loft([ring(1.18 - i * 0.055, waistX + 0.03 + i * 0.012, 0.145 + i * 0.012, W('spine')), ring(1.225 - i * 0.055, waistX + 0.026 + i * 0.012, 0.14 + i * 0.012, W('spine'))], seg * 2, i % 2 ? trim : s.armorColor ?? 0x59627a, { cap: false });
  }
  if (s.apron) {
    b.shape(new THREE.BoxGeometry(0.28, 0.5, 0.015), s.apron, 'hips', { at: [0, 0.83, 0.175 * wide], flat: true });
    b.shape(new THREE.BoxGeometry(0.2, 0.28, 0.015), s.apron, 'chest', { at: [0, 1.3, 0.165 * wide], rot: [-0.08, 0, 0], flat: true });
  }
  // Scarf with a tail that the animation swings.
  if (s.scarf) {
    b.loft([ring(1.54, 0.15, 0.13, W('chest')), ring(1.62, 0.13, 0.122, mix('chest', 'neck', 0.4)), ring(1.665, 0.095, 0.095, W('neck'))], seg * 2, s.scarf, { fold: 0.07, cap: false });
    const tail = (y, z, w, bone, x) => ({ c: [x, y, z], rx: w, rz: 0.014, w: W(bone) });
    b.loft([tail(1.6, -0.125, 0.07, 'chest', 0.04), tail(1.34, -0.21, 0.06, 'cape', 0.085), tail(1.02, -0.25, 0.048, 'cape2', 0.12), tail(0.9, -0.26, 0.02, 'cape2', 0.13)], 6, s.scarf);
  }
  // Cloak: a wrap from the shoulders, open at the front.
  if (s.cloak) {
    const c = (y, rx, rz, w) => ({ c: [0, y, -0.02], rx: rx * wide, rz: rz * wide, w });
    const flame = (t, r, j) => (j >= 3 && Math.sin(t * 11) > 0.1 - (j - 3) * 0.6 ? s.cloakTrim ?? s.accent : j === 0 ? s.cloakTrim ?? s.accent : s.cloak);
    b.loft([
      c(1.6, 0.17, 0.15, W('chest')), c(1.47, 0.34, 0.21, W('cape')), c(1.08, 0.33, 0.24, mix('cape', 'cape2', 0.4)),
      c(0.62, 0.36, 0.29, W('cape2')), c(0.34, 0.39, 0.32, W('cape2')),
    ], seg * 2, s.cloak, { open: s.cloakOpen ?? 1.5, fold: 0.06, cap: false, colors: flame });
  }
  if (s.backpack) {
    b.shape(new THREE.BoxGeometry(0.28, 0.32, 0.15), s.backpack, 'chest', { at: [0, 1.3, -0.23], flat: true });
    b.shape(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 8), 0xe6dcc0, 'chest', { at: [0, 1.5, -0.23], rot: [0, 0, Math.PI / 2] });
  }
  if (s.scroll) {
    b.shape(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 10), 0xf0e4c0, 'spine', { at: [0, 1.07, -0.22], rot: [0, 0, Math.PI / 2] });
    for (const x of [-1, 1]) b.shape(new THREE.CylinderGeometry(0.084, 0.084, 0.045, 10), s.accent, 'spine', { at: [x * 0.24, 1.07, -0.22], rot: [0, 0, Math.PI / 2] });
  }
  buildWeapons(b, s, THREE);
}

// Weapons are modelled in the hand pointing forward (+z); a second copy rides on the back.
function buildWeapons(b, s, THREE) {
  const H = [-0.345, 0.855, 0.01];
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const put = (geo, hex, bone, dx, dy, dz, rot = [0, 0, 0]) => b.shape(geo, hex, bone, { at: [H[0] + dx, H[1] + dy, H[2] + dz], rot, flat: true });
  const katana = (bone, len, hex) => {
    put(box(0.034, 0.034, 0.22), s.accent, bone, 0, 0, 0.0);
    put(box(0.11, 0.09, 0.022), 0xe8b93c, bone, 0, 0, 0.12);
    put(box(0.014, 0.055, len), hex, bone, 0, 0, 0.13 + len / 2);
    put(new THREE.ConeGeometry(0.028, 0.1, 4), hex, bone, 0, 0, 0.18 + len, [Math.PI / 2, 0, 0]);
  };
  const back = (len, hex, tilt, x = 0) => {
    const rot = [0, 0, tilt];
    b.shape(box(0.06, len, 0.04), 0x2b1c28, 'sheath', { at: [x, 1.3, -0.215], rot, flat: true });
    b.shape(box(0.037, 0.2, 0.037), s.accent, 'sheath', { at: [x - Math.sin(tilt) * (len / 2 + 0.09), 1.3 + Math.cos(tilt) * (len / 2 + 0.09), -0.215], rot, flat: true });
    b.shape(box(0.1, 0.022, 0.08), hex, 'sheath', { at: [x - Math.sin(tilt) * (len / 2), 1.3 + Math.cos(tilt) * (len / 2), -0.215], rot, flat: true });
  };
  switch (s.weapon) {
    case 'katana': katana('weapon', 0.82, 0xe4eef8); back(0.86, 0xe8b93c, 0.62); break;
    case 'darkblade': katana('weapon', 1.05, 0xb48cff); back(1, 0x7a1030, 0.62); break;
    case 'twin': katana('weapon', 0.5, 0xe4eef8); back(0.5, 0xe8b93c, 0.75); back(0.5, 0xe8b93c, -0.75); break;
    case 'kunai':
      put(box(0.022, 0.022, 0.1), 0x2b2438, 'weapon', 0, 0, 0);
      put(new THREE.TorusGeometry(0.022, 0.006, 5, 10), 0x9aa4b8, 'weapon', 0, 0, -0.07, [0, Math.PI / 2, 0]);
      put(new THREE.ConeGeometry(0.035, 0.2, 4), 0xcfd8e8, 'weapon', 0, 0, 0.15, [Math.PI / 2, 0, 0]);
      break;
    case 'club':
      put(new THREE.CylinderGeometry(0.028, 0.028, 0.7, 7), 0x4a3424, 'weapon', 0, 0, 0.26, [Math.PI / 2, 0, 0]);
      put(new THREE.CylinderGeometry(0.11, 0.085, 0.4, 8), 0x55525e, 'weapon', 0, 0, 0.74, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 8; i++) { const a = i * 2.4; put(new THREE.ConeGeometry(0.025, 0.08, 4), 0xc9ced8, 'weapon', Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.62 + (i % 3) * 0.12, [0, 0, a - Math.PI / 2]); }
      break;
    case 'staff':
      put(new THREE.CylinderGeometry(0.022, 0.022, 1.7, 7), 0x6a4a30, 'weapon', 0, 0, 0.25, [Math.PI / 2, 0, 0]);
      put(new THREE.OctahedronGeometry(0.075), s.accent, 'weapon', 0, 0, 1.15);
      break;
    case 'cane':
      put(new THREE.CylinderGeometry(0.018, 0.022, 0.86, 7), 0x5a3a24, 'weapon', 0, -0.43, 0.04);
      break;
  }
}
