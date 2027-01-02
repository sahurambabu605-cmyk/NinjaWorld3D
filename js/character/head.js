// Head, face, hair and headwear.
export const HEAD = { y: 1.915, rx: 0.205, ry: 0.235, rz: 0.205 };

/** A point on the head surface. t: angle round from the front, p: from the crown (0) to the chin (PI). */
export function headPoint(t, p, grow = 0) {
  const sy = Math.cos(p), sr = Math.sin(p);
  let x = Math.sin(t) * sr, z = Math.cos(t) * sr;
  const low = Math.max(0, -sy); // taper toward a small anime chin
  x *= 1 - low * low * 0.5;
  if (z > 0) z *= 1 - low * 0.08; else z *= 1 - low * 0.45;
  return [x * (HEAD.rx + grow), HEAD.y + sy * (HEAD.ry + grow), z * (HEAD.rz + grow)];
}

function sphere(b, { t0, t1, p0, p1, cols, rows, grow, hex, bone, uvs, shade }) {
  const points = [], tris = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++)
    points.push(headPoint(t0 + ((t1 - t0) * i) / cols, p0 + ((p1 - p0) * j) / rows, grow));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, c = a + cols + 1;
    tris.push(a, c, a + 1, a + 1, c, c + 1);
  }
  b.part(points, tris, hex, bone, { uvs: uvs && uvs(points), shade: shade && ((i) => shade(points[i])) });
}

export function buildHead(b, s, faceRect, hi, THREE) {
  // Map the front of the head onto the painted face; the back samples a blank corner.
  const uvs = (points) => (ids) => {
    const front = ids.reduce((n, i) => n + points[i][2], 0) / 3 > 0.02;
    const out = [];
    for (const i of ids) {
      const [x, y] = points[i];
      const u = front ? Math.min(1, Math.max(0, 0.5 + x / 0.4)) : 0.02, v = front ? Math.min(1, Math.max(0, (y - 1.7) / 0.42)) : 0.98;
      out.push(faceRect[0] + u * (faceRect[2] - faceRect[0]), faceRect[1] + v * (faceRect[3] - faceRect[1]));
    }
    return out;
  };
  sphere(b, { t0: -Math.PI, t1: Math.PI, p0: 0, p1: Math.PI, cols: hi ? 28 : 12, rows: hi ? 20 : 9, grow: 0, hex: s.skin, bone: 'head', uvs, shade: ([, y]) => (y < 1.74 ? 0.9 : 1) });
  if (!hi) return;
  // Nose, ears, eyelids and an open mouth that the talking animation reveals.
  b.shape(new THREE.ConeGeometry(0.018, 0.05, 6), s.skin, 'head', { at: [0, 1.87, 0.204], rot: [1.9, 0, 0] });
  for (const side of [-1, 1]) b.shape(new THREE.SphereGeometry(0.045, 8, 8), s.skin, 'head', { at: [side * 0.2, 1.9, -0.005], scale: [0.45, 1.15, 0.8] });
  for (const side of [-1, 1])
    sphere(b, { t0: side * 0.46 - 0.33, t1: side * 0.46 + 0.33, p0: 1.28, p1: 1.76, cols: 5, rows: 3, grow: 0.004, hex: s.skin, bone: 'lids', shade: () => 0.97 });
  b.shape(new THREE.SphereGeometry(0.034, 10, 6), 0x5a2028, 'mouth', { at: [0, 1.795, 0.183], scale: [1, 0.65, 0.35] });
}

// ---- hair ----
/** One tapered lock following a curve from the scalp. */
function lock(b, hex, from, dir, len, width, droop, bone, sag = 0) {
  const SEG = 4, points = [], tris = [], cols = [], weights = [];
  const [dx, dy, dz] = dir, l = Math.hypot(dx, dy, dz) || 1;
  // A sideways axis flattens the lock against the head.
  let sx = dz / l, sz = -dx / l;
  const sl = Math.hypot(sx, sz) || 1;
  sx /= sl; sz /= sl;
  if (Math.abs(dx) + Math.abs(dz) < 0.05) { sx = 1; sz = 0; }
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, w = width * (1 - t * t * 0.92);
    const x = from[0] + (dx / l) * len * t, z = from[2] + (dz / l) * len * t;
    const y = from[1] + (dy / l) * len * t - droop * len * t * t;
    const out = Math.hypot(x, z) || 1, th = w * 0.55;
    points.push([x - sx * w, y, z - sz * w], [x + (x / out) * th, y + th * 0.4, z + (z / out) * th], [x + sx * w, y, z + sz * w], [x - (x / out) * th * 0.4, y - th * 0.2, z - (z / out) * th * 0.4]);
    for (let k = 0; k < 4; k++) { cols.push(0.78 + t * 0.35 + (k === 1 ? 0.14 : 0)); weights.push(bone === 'head' ? [['head', 1]] : [['head', 1 - t * sag], [bone, t * sag]]); }
  }
  for (let i = 0; i < SEG; i++) for (let k = 0; k < 4; k++) {
    const a = i * 4 + k, c = i * 4 + ((k + 1) % 4);
    tris.push(a, c, a + 4, c, c + 4, a + 4);
  }
  b.part(points, tris, hex, (i) => weights[i], { shade: (i) => cols[i] });
}

/** styles: short, spiky, wild, long, ponytail, topknot, bob, twin, bun, slick, bald, crop */
export function buildHair(b, s, hi, rand, THREE) {
  const style = s.hairStyle, hex = s.hair;
  if (style === 'bald') {
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) lock(b, hex, headPoint(side * (1.5 + i * 0.35), 1.45), [side * 0.4, -1, -0.5], 0.09, 0.035, 0.1, 'head');
    return;
  }
  // Scalp: higher hairline in front, down to the nape behind.
  const hat = s.headgear === 'hood';
  const rows = hi ? 10 : 5, cols = hi ? 24 : 12;
  const points = [], tris = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const t = -Math.PI + (i / cols) * Math.PI * 2;
    const max = 0.82 + Math.min(1, Math.abs(t) / 1.9) * 1.3;
    points.push(headPoint(t, (j / rows) * max, 0.016));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, c = a + cols + 1;
    tris.push(a, c, a + 1, a + 1, c, c + 1);
  }
  b.part(points, tris, hex, 'head', { shade: (i) => 0.82 + Math.sin(i * 2.7) * 0.07 });
  if (hat) return;
  const step = hi ? 1 : 2;
  const wobble = () => (rand() - 0.5) * 0.35;

  // Fringe: locks sweeping down over the forehead.
  const fringe = { slick: 0, crop: 0, topknot: 2 }[style] ?? 9;
  for (let i = 0; i < fringe; i += step) {
    const t = -1.05 + (i / Math.max(1, fringe - 1)) * 2.1;
    const long = style === 'bob' || style === 'twin' || style === 'long' ? 0.14 : 0.11;
    lock(b, hex, headPoint(t * 0.8, 0.55, 0.02), [Math.sin(t) * 0.35 + (s.sweep || 0.25), -1, 0.75], long + rand() * 0.06 + (Math.abs(t) > 0.8 ? 0.08 : 0), 0.042 * step, 0.15, 'hairF', 0.5);
  }
  const crown = (n, len, width, rise, droop, p0 = 0.15, p1 = 1.2, sag = 0, bone = 'head') => {
    for (let i = 0; i < n; i += step) {
      const t = (i / n) * Math.PI * 2 * 3.08, p = p0 + ((p1 - p0) * i) / n;
      const q = headPoint(t, p, 0.012);
      if (q[2] > 0.1 && q[1] < 2.1) continue; // keep the face clear
      lock(b, hex, q, [q[0] * 3 + wobble(), rise + wobble(), q[2] * 3 - 0.25 + wobble()], len * (0.8 + rand() * 0.5), width * step, droop, bone, sag);
    }
  };
  const back = (n, len, width, spread, sag) => {
    for (let i = 0; i < n; i += step) {
      const t = Math.PI + ((i / (n - 1)) - 0.5) * spread;
      lock(b, hex, headPoint(t, 1.15 + (i % 2) * 0.3, 0.012), [Math.sin(t) * 0.25, -1, Math.cos(t) * 0.3], len * (0.85 + rand() * 0.3), width * step, -0.06, 'hairB', sag);
    }
  };
  if (style === 'spiky') { crown(30, 0.2, 0.05, 0.9, 0.15); back(7, 0.18, 0.05, 2.4, 0.4); }
  else if (style === 'wild') { crown(34, 0.27, 0.062, 0.5, 0.4, 0.2, 1.7, 0.4, 'hairB'); back(11, 0.46, 0.065, 2.8, 0.8); }
  else if (style === 'short') { crown(26, 0.14, 0.055, -0.4, 0.5, 0.2, 1.5); }
  else if (style === 'crop') { crown(22, 0.07, 0.04, 0.2, 0.3, 0.1, 1.1); }
  else if (style === 'slick') { for (let i = 0; i < 13; i += step) { const t = -1.3 + (i / 12) * 2.6; lock(b, hex, headPoint(t, 0.62, 0.014), [Math.sin(t) * 0.4, 0.35, -1], 0.27, 0.046 * step, 0.5, 'head'); } }
  else if (style === 'long') { crown(18, 0.16, 0.055, -0.5, 0.6); back(15, 0.62, 0.062, 3.4, 0.85); for (const x of [-1, 1]) lock(b, hex, headPoint(x * 1.15, 0.95, 0.02), [x * 0.1, -1, 0.15], 0.42, 0.045, -0.02, 'hairF', 0.6); }
  else if (style === 'bob') { crown(20, 0.15, 0.06, -0.5, 0.6); back(13, 0.26, 0.068, 4, 0.5); }
  else if (style === 'ponytail' || style === 'topknot') {
    crown(16, 0.11, 0.05, -0.4, 0.4);
    const root = style === 'topknot' ? [0, 2.15, -0.06] : [0, 2.06, -0.19];
    b.shape(new THREE.TorusGeometry(0.052, 0.018, 6, 12), s.accent, 'head', { at: root, rot: [Math.PI / 2 - (style === 'topknot' ? 0.2 : 0.9), 0, 0] });
    for (let i = 0; i < 9; i += step)
      lock(b, hex, root, [(rand() - 0.5) * 0.5, style === 'topknot' ? 0.9 : 0.25, -0.5 - rand() * 0.4], style === 'topknot' ? 0.24 : 0.52, 0.055 * step, style === 'topknot' ? 0.8 : 1.5, 'hairB', 0.9);
  } else if (style === 'twin') {
    crown(16, 0.12, 0.05, -0.5, 0.5);
    for (const x of [-1, 1]) {
      const root = [x * 0.2, 2.02, -0.06];
      b.shape(new THREE.SphereGeometry(0.035, 8, 6), s.accent, 'head', { at: root });
      for (let i = 0; i < 6; i += step) lock(b, hex, root, [x * (0.7 + rand() * 0.3), -0.1, (rand() - 0.6) * 0.4], 0.34, 0.05 * step, 1.3, 'hairB', 0.7);
    }
  } else if (style === 'bun') {
    crown(16, 0.1, 0.05, -0.5, 0.4);
    b.shape(new THREE.SphereGeometry(0.105, 12, 9), hex, 'head', { at: [0, 2.09, -0.17] });
    b.shape(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 5), 0xe8c25a, 'head', { at: [0, 2.1, -0.17], rot: [0, 0, 1.1] });
  }
}

// ---- headwear ----
export function buildHeadgear(b, s, hi, THREE) {
  const g = s.headgear, seg = hi ? 24 : 10;
  const band = (y, r, h, hex) => b.loft([
    { c: [0, y - h / 2, -0.004], rx: r, rz: r, w: [['head', 1]] }, { c: [0, y + h / 2, -0.004], rx: r * 0.985, rz: r * 0.985, w: [['head', 1]] },
  ], seg, hex, { cap: false });
  if (g === 'headband') {
    band(2.035, 0.226, 0.06, s.accent);
    b.shape(new THREE.BoxGeometry(0.17, 0.062, 0.02), 0xcfd8e4, 'head', { at: [0, 2.037, 0.223], flat: true });
    b.shape(new THREE.TorusGeometry(0.019, 0.006, 5, 10), 0x5c6880, 'head', { at: [0, 2.037, 0.236] });
    for (const x of [-1, 1]) b.shape(new THREE.BoxGeometry(0.035, 0.22, 0.012), s.accent, 'hairB', { at: [x * 0.045, 1.9, -0.25], rot: [0.5, 0, x * 0.25], flat: true });
  } else if (g === 'kage') {
    // A broad ridged hat with a cloth veil at the back and sides.
    b.loft([{ c: [0, 2.09, -0.01], rx: 0.43, rz: 0.43, w: [['head', 1]] }, { c: [0, 2.17, -0.01], rx: 0.3, rz: 0.3, w: [['head', 1]] },
      { c: [0, 2.31, -0.01], rx: 0.09, rz: 0.09, w: [['head', 1]] }], seg, 0xf4efe2, { colors: (t, r, j) => (j === 0 ? 0xb3362f : Math.floor((t / (Math.PI * 2)) * 16) % 2 ? 0xf4efe2 : 0xe4dcc8) });
    b.shape(new THREE.SphereGeometry(0.05, 10, 8), 0xe8c25a, 'head', { at: [0, 2.34, -0.01] });
    b.shape(new THREE.BoxGeometry(0.13, 0.1, 0.015), 0xb3362f, 'head', { at: [0, 2.18, 0.29], rot: [-0.9, 0, 0], flat: true });
    b.loft([{ c: [0, 1.66, -0.02], rx: 0.29, rz: 0.29, w: [['neck', 1]] }, { c: [0, 2.09, -0.01], rx: 0.31, rz: 0.31, w: [['head', 1]] }], seg, 0xf0eadc, { cap: false, open: 3.7, fold: 0.05 });
  } else if (g === 'hood') {
    const points = [], tris = [], cols = hi ? 20 : 10, rows = 8;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const t = -Math.PI + (i / cols) * Math.PI * 2, max = Math.abs(t) < 0.9 ? 0.72 : 2.5;
      points.push(headPoint(t, (j / rows) * max, 0.05));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, c = a + cols + 1; tris.push(a, c, a + 1, a + 1, c, c + 1); }
    b.part(points, tris, s.top, 'head', {});
  } else if (g === 'straw') {
    b.loft([{ c: [0, 2.08, 0], rx: 0.4, rz: 0.4, w: [['head', 1]] }, { c: [0, 2.15, 0], rx: 0.25, rz: 0.25, w: [['head', 1]] }, { c: [0, 2.27, 0], rx: 0.06, rz: 0.06, w: [['head', 1]] }], seg, 0xd9b86c, { fold: 0.03 });
    band(2.15, 0.255, 0.035, s.accent);
  } else if (g === 'bandana' || g === 'medic') {
    const hex = g === 'medic' ? 0xf4f6f2 : s.accent;
    const points = [], tris = [], cols = hi ? 20 : 10;
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= cols; i++) points.push(headPoint(-Math.PI + (i / cols) * Math.PI * 2, (j / 4) * (1.0 + Math.min(1, Math.abs(-Math.PI + (i / cols) * Math.PI * 2) / 2) * 0.35), 0.045));
    for (let j = 0; j < 4; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, c = a + cols + 1; tris.push(a, c, a + 1, a + 1, c, c + 1); }
    b.part(points, tris, hex, 'head', {});
    if (g === 'medic') for (const [w, h] of [[0.09, 0.03], [0.03, 0.09]]) b.shape(new THREE.BoxGeometry(w, h, 0.012), 0x3aa06a, 'head', { at: [0, 2.11, 0.215], rot: [-0.55, 0, 0], flat: true });
  }
  if (s.mask === 'cloth') {
    sphere(b, { t0: -1.6, t1: 1.6, p0: 1.93, p1: 2.85, cols: hi ? 14 : 6, rows: 4, grow: 0.012, hex: s.maskColor ?? 0x24202e, bone: 'head' });
  } else if (s.mask === 'spirit') {
    // Porcelain animal-spirit mask with original markings.
    sphere(b, { t0: -1.05, t1: 1.05, p0: 0.95, p1: 2.5, cols: 12, rows: 8, grow: 0.035, hex: 0xf6f2ea, bone: 'head' });
    for (const x of [-1, 1]) {
      b.shape(new THREE.BoxGeometry(0.075, 0.017, 0.01), 0x151018, 'head', { at: [x * 0.085, 1.94, 0.238], rot: [0, x * 0.38, x * 0.3], flat: true });
      b.shape(new THREE.BoxGeometry(0.018, 0.085, 0.01), s.accent, 'head', { at: [x * 0.125, 1.86, 0.215], rot: [0, x * 0.6, x * 0.5], flat: true });
      b.shape(new THREE.ConeGeometry(0.052, 0.13, 4), 0xf6f2ea, 'head', { at: [x * 0.13, 2.16, 0.12], rot: [0.25, 0, -x * 0.45], flat: true });
    }
    b.shape(new THREE.BoxGeometry(0.02, 0.07, 0.01), s.accent, 'head', { at: [0, 2.04, 0.232], rot: [-0.4, 0, 0], flat: true });
  } else if (s.mask === 'oni') {
    for (const x of [-1, 1]) b.shape(new THREE.ConeGeometry(0.042, 0.24, 7), 0xf0e6d0, 'head', { at: [x * 0.12, 2.17, 0.12], rot: [0.35, 0, -x * 0.45] });
  }
  if (s.beard) {
    const long = s.beard === 'long';
    for (let i = 0; i < 9; i++) {
      const t = -0.75 + (i / 8) * 1.5;
      lock(b, s.beardColor ?? s.hair, headPoint(t, 2.52, 0.004), [Math.sin(t) * 0.2, -1, 0.22], (long ? 0.26 : 0.07) * (1 - Math.abs(t) * 0.5), 0.035, 0, 'head');
    }
    // A drooping moustache goes with a long beard.
    if (long) for (const x of [-1, 1]) lock(b, s.beardColor ?? s.hair, [x * 0.012, 1.828, 0.197], [x * 0.55, -0.8, 0.1], 0.095, 0.03, 0.2, 'head');
  }
  if (s.glasses) for (const x of [-1, 1]) {
    b.shape(new THREE.TorusGeometry(0.062, 0.001, 3, 16), 0x30283a, 'head', { at: [x * 0.083, 1.925, 0.222], rot: [0, x * 0.22, 0] });
    b.shape(new THREE.BoxGeometry(0.004, 0.004, 0.2), 0x30283a, 'head', { at: [x * 0.17, 1.93, 0.12], rot: [0, x * -0.28, 0] });
  }
}
