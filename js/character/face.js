// Anime faces painted into one shared atlas, so every character uses the same material.
const CELLS = 8, SIZE = 256;

export function createFaceAtlas(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELLS * SIZE;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  // Cell 0 is a cloth weave.
  for (let i = 0; i < SIZE; i += 4) {
    g.fillStyle = i % 8 ? '#fafafa' : '#f4f4f4';
    g.fillRect(i, 0, 2, SIZE);
    g.fillStyle = i % 8 ? '#00000007' : '#0000000c';
    g.fillRect(0, i, SIZE, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const rect = (cell) => {
    const x = cell % CELLS, y = Math.floor(cell / CELLS), m = 2 / (CELLS * SIZE);
    return [x / CELLS + m, 1 - (y + 1) / CELLS + m, (x + 1) / CELLS - m, 1 - y / CELLS - m];
  };
  const slots = new Map();
  let next = 1;

  const hex = (n, k = 1) => `rgb(${[16, 8, 0].map((s) => Math.min(255, Math.round(((n >> s) & 255) * k))).join()})`;

  /** f: { eyes: 'round'|'sharp'|'soft'|'closed', iris, brow, mouth, female, old, child, scar, paint, beardShadow } */
  function paint(cell, f) {
    const ox = (cell % CELLS) * SIZE, oy = Math.floor(cell / CELLS) * SIZE;
    g.save();
    g.translate(ox, oy);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, SIZE, SIZE);
    // Soft blush and nose shading.
    const blush = (x) => {
      const r = g.createRadialGradient(x, 158, 2, x, 158, 30);
      r.addColorStop(0, f.female || f.child ? '#ff8a8a66' : '#ff9a8a2a');
      r.addColorStop(1, '#ff8a8a00');
      g.fillStyle = r; g.fillRect(x - 32, 128, 64, 60);
    };
    blush(58); blush(198);
    g.strokeStyle = '#c9806a'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(132, 140); g.lineTo(134, 160); g.lineTo(126, 163); g.stroke();

    const h = f.eyes === 'sharp' ? 19 : f.child ? 36 : f.old ? 14 : f.female ? 32 : 27;
    const w = f.child ? 30 : 29;
    for (const side of [-1, 1]) {
      const cx = 128 + side * 47, cy = 122;
      g.save();
      g.translate(cx, cy);
      g.scale(side, 1); // mirrored, so +x is always the outer corner
      const tilt = f.eyes === 'sharp' ? -9 : f.eyes === 'soft' ? 3 : -3;
      if (f.eyes !== 'closed') {
        g.beginPath();
        g.moveTo(-w, 2); g.quadraticCurveTo(-w * 0.4, -h * 0.95, w * 0.7, -h * 0.6 + tilt);
        g.quadraticCurveTo(w + 2, -2 + tilt, w * 0.78, h * 0.45); g.quadraticCurveTo(0, h * 0.78, -w * 0.72, h * 0.52);
        g.closePath();
        g.fillStyle = '#fff'; g.fill();
        g.save(); g.clip();
        const ir = f.eyes === 'sharp' ? 13 : f.child ? 22 : 18;
        const grad = g.createLinearGradient(0, -ir, 0, ir);
        grad.addColorStop(0, hex(f.iris, 0.35)); grad.addColorStop(0.55, hex(f.iris, 1)); grad.addColorStop(1, hex(f.iris, 1.8));
        g.fillStyle = grad; g.beginPath(); g.ellipse(-1, 0, ir * 0.88, ir * 1.14, 0, 0, 7); g.fill();
        g.fillStyle = '#0d0a14'; g.beginPath(); g.ellipse(-1, -1, ir * 0.38, ir * 0.55, 0, 0, 7); g.fill();
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(side * -7, -ir * 0.5, ir * 0.27, ir * 0.33, 0, 0, 7); g.fill();
        g.beginPath(); g.arc(side * 7, ir * 0.5, ir * 0.13, 0, 7); g.fill();
        g.fillStyle = '#00000030'; g.fillRect(-w, -h, w * 2, h * 0.42); // lid shadow
        g.restore();
        g.strokeStyle = '#231626';
        g.lineWidth = f.female ? 8 : 6.5;
        g.beginPath(); g.moveTo(-w - 1, 2); g.quadraticCurveTo(-w * 0.4, -h * 0.98, w * 0.7, -h * 0.63 + tilt); g.lineTo(w + 3, -h * 0.28 + tilt); g.stroke();
        if (f.female) { g.lineWidth = 3.5; g.beginPath(); g.moveTo(w - 2, -h * 0.4 + tilt); g.lineTo(w + 11, -h * 0.75 + tilt); g.moveTo(w, -h * 0.15 + tilt); g.lineTo(w + 13, -h * 0.35 + tilt); g.stroke(); }
        g.lineWidth = 2.2; g.beginPath(); g.moveTo(-w * 0.35, h * 0.72); g.quadraticCurveTo(w * 0.2, h * 0.8, w * 0.72, h * 0.5); g.stroke();
      } else {
        g.strokeStyle = '#231626'; g.lineWidth = 6;
        g.beginPath(); g.moveTo(-w, -2); g.quadraticCurveTo(0, 12, w, -4); g.stroke();
      }
      // Eyebrow
      g.strokeStyle = hex(f.brow, f.old ? 1 : 0.7);
      g.lineWidth = f.old ? 11 : f.female ? 4.5 : 8;
      const by = -h - 13, angry = f.eyes === 'sharp';
      g.beginPath(); g.moveTo(-w * 0.75, by + (angry ? 11 : 1)); g.quadraticCurveTo(0, by - 7, w * 0.95, by + (angry ? -9 : 3)); g.stroke();
      g.restore();
    }
    // Mouth
    g.strokeStyle = '#8a3a3e'; g.fillStyle = '#8a3a3e'; g.lineWidth = 4.5;
    g.beginPath();
    if (f.mouth === 'grin') { g.moveTo(102, 188); g.quadraticCurveTo(128, 218, 154, 188); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(110, 188, 36, 6); }
    else if (f.mouth === 'smile') { g.moveTo(107, 190); g.quadraticCurveTo(128, 205, 149, 190); g.stroke(); }
    else if (f.mouth === 'frown') { g.moveTo(109, 198); g.quadraticCurveTo(128, 187, 147, 198); g.stroke(); }
    else { g.moveTo(112, 193); g.quadraticCurveTo(128, 197, 144, 192); g.stroke(); }
    if (f.female) { g.fillStyle = '#d9606a88'; g.beginPath(); g.ellipse(128, 199, 13, 4.5, 0, 0, 7); g.fill(); }
    if (f.old) {
      g.strokeStyle = '#b87a68'; g.lineWidth = 2.5;
      for (const s of [-1, 1]) {
        const x = 128 + s * 47;
        g.beginPath(); g.moveTo(x - 20, 146); g.quadraticCurveTo(x, 154, x + 20, 146); g.moveTo(128 + s * 22, 168); g.lineTo(128 + s * 36, 196);
        g.moveTo(x + s * 30, 112); g.lineTo(x + s * 45, 106); g.moveTo(x + s * 30, 122); g.lineTo(x + s * 46, 124); g.stroke();
      }
      g.beginPath(); g.moveTo(92, 60); g.quadraticCurveTo(128, 52, 164, 60); g.stroke();
    }
    if (f.scar) { g.strokeStyle = '#b5524c'; g.lineWidth = 5; g.beginPath(); g.moveTo(62, 74); g.lineTo(96, 172); g.stroke(); }
    if (f.paint) {
      g.fillStyle = f.paint;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 38, 160); g.lineTo(128 + s * 88, 150); g.lineTo(128 + s * 44, 178); g.fill(); }
      g.beginPath(); g.moveTo(128, 58); g.lineTo(138, 82); g.lineTo(128, 96); g.lineTo(118, 82); g.fill();
    }
    g.restore();
    texture.needsUpdate = true;
  }

  return {
    texture,
    fabric: rect(0),
    /** Returns the atlas rectangle for a face, painting it the first time. */
    face(key, features) {
      let cell = slots.get(key);
      if (cell === undefined) {
        cell = next < CELLS * CELLS ? next++ : 1 + (slots.size % (CELLS * CELLS - 1));
        slots.set(key, cell);
        paint(cell, features);
      }
      return rect(cell);
    },
  };
}
