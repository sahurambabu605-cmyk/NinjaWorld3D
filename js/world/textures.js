// All textures are painted on canvases at load time, so there is nothing to download.
import { rng } from '../core/utils.js';

export function createTextures(THREE, anisotropy = 4) {
  const rand = rng(77);
  function canvas(size, paint) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d'), size);
    return c;
  }
  function texture(c, repeat = true) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  // Draws a shape nine times so it tiles seamlessly.
  const wrap = (s, x, y, draw) => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) draw(x + dx, y + dy); };
  const speckle = (g, s, n, colors, r0, r1, alpha = 1) => {
    g.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      g.fillStyle = colors[Math.floor(rand() * colors.length)];
      const r = r0 + rand() * (r1 - r0);
      wrap(s, rand() * s, rand() * s, (x, y) => { g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rand() * 0.4), rand() * 3, 0, 7); g.fill(); });
    }
    g.globalAlpha = 1;
  };
  const fill = (g, s, c) => { g.fillStyle = c; g.fillRect(0, 0, s, s); };

  const grass = texture(canvas(256, (g, s) => {
    fill(g, s, '#b9c9a0');
    speckle(g, s, 500, ['#a6ba8c', '#cbdcae', '#aec394'], 5, 16, 0.5);
    g.lineCap = 'round';
    for (let i = 0; i < 1700; i++) {
      const x = rand() * s, y = rand() * s, len = 4 + rand() * 8, a = (rand() - 0.5) * 0.9;
      g.strokeStyle = ['#8fa874', '#d8ecb4', '#b4cc92', '#e6f2c4'][i % 4];
      g.lineWidth = 1.3;
      wrap(s, x, y, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(a) * len, py - Math.cos(a) * len); g.stroke(); });
    }
  }));
  const dirt = texture(canvas(256, (g, s) => {
    fill(g, s, '#b9976b');
    speckle(g, s, 380, ['#a8855c', '#c8a87a', '#997a55'], 4, 14, 0.55);
    speckle(g, s, 260, ['#d9c49e', '#8a6f52', '#c2b49a'], 1, 4);
  }));
  const cobble = texture(canvas(256, (g, s) => {
    fill(g, s, '#786d5e');
    const step = 42.67;
    for (let row = 0; row < 6; row++) for (let i = 0; i < 6; i++) {
      const x = i * step + (row % 2) * 21 + 20 + (rand() - 0.5) * 5, y = row * step + 21 + (rand() - 0.5) * 5;
      const w = 17 + rand() * 4, h = 16 + rand() * 4, col = ['#c3b9a6', '#b4aa98', '#cfc6b2', '#a89f90'][Math.floor(rand() * 4)];
      wrap(s, x, y, (px, py) => {
        g.fillStyle = col; g.beginPath(); g.roundRect(px - w, py - h, w * 2, h * 2, 9); g.fill();
        g.fillStyle = '#ffffff30'; g.beginPath(); g.roundRect(px - w + 3, py - h + 3, w * 1.5, 5, 3); g.fill();
      });
    }
    speckle(g, s, 500, ['#6e6456', '#d9d1bf'], 0.6, 1.8, 0.5);
  }));
  const rock = texture(canvas(256, (g, s) => {
    fill(g, s, '#9a948f');
    speckle(g, s, 200, ['#847e7c', '#b2aba3', '#8f8a90', '#a59a8c'], 8, 26, 0.6);
    for (let i = 0; i < 60; i++) {
      let x = rand() * s, y = rand() * s;
      const pts = [[x, y]];
      for (let k = 0; k < 4; k++) pts.push([(x += (rand() - 0.3) * 24), (y += (rand() - 0.5) * 9)]);
      g.strokeStyle = '#5f5a5c'; g.lineWidth = 1 + rand() * 1.5; g.globalAlpha = 0.6;
      wrap(s, 0, 0, (ox, oy) => { g.beginPath(); pts.forEach(([a, b], k) => g[k ? 'lineTo' : 'moveTo'](a + ox, b + oy)); g.stroke(); });
    }
    g.globalAlpha = 1;
  }));
  // Building materials are near-white so vertex colours can tint them.
  const plaster = texture(canvas(128, (g, s) => {
    fill(g, s, '#f4efe6');
    speckle(g, s, 500, ['#e6dfd2', '#fffaf0', '#dcd4c6'], 0.6, 3, 0.6);
  }));
  const wood = texture(canvas(256, (g, s) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = ['#e0c9aa', '#d2b794', '#e9d5b6', '#c9ad89'][i % 4];
      g.fillRect(i * 32, 0, 32, s);
      g.fillStyle = '#6b4e36'; g.fillRect(i * 32, 0, 2, s);
    }
    g.strokeStyle = '#8a6a4c';
    for (let i = 0; i < 260; i++) {
      const x = rand() * s, y = rand() * s;
      g.globalAlpha = 0.35; g.lineWidth = 0.8 + rand();
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 2, y + 10, x - 2, y + 22, x, y + 34); g.stroke();
    }
    g.globalAlpha = 1;
  }));
  const tiles = texture(canvas(256, (g, s) => {
    fill(g, s, '#b8b8b8');
    const w = 32, h = 32;
    for (let row = 0; row < 8; row++) for (let i = 0; i < 8; i++) {
      const x = i * w, y = row * h;
      const grad = g.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#8e8e8e'); grad.addColorStop(0.45, '#ffffff'); grad.addColorStop(1, '#8e8e8e');
      g.fillStyle = grad; g.fillRect(x + 1, y, w - 2, h);
      g.fillStyle = '#00000066'; g.fillRect(x, y + h - 4, w, 4);
      g.fillStyle = '#ffffff55'; g.fillRect(x + 4, y + h - 7, w - 8, 2);
    }
  }));

  // Atlas for doors, windows, banners and signs: a 4x1 strip of square cells.
  const detailCanvas = document.createElement('canvas');
  detailCanvas.width = 1024; detailCanvas.height = 256;
  const d = detailCanvas.getContext('2d');
  const frame = (x, y, w, h, c, lw) => { d.strokeStyle = c; d.lineWidth = lw; d.strokeRect(x, y, w, h); };
  // 0: sliding paper door
  d.fillStyle = '#5a3a26'; d.fillRect(0, 0, 256, 256);
  d.fillStyle = '#efe2c4'; d.fillRect(14, 14, 228, 228);
  for (let x = 14; x <= 242; x += 38) { d.fillStyle = '#6b4830'; d.fillRect(x - 2, 14, 4, 170); }
  for (let y = 14; y <= 184; y += 34) d.fillRect(14, y - 2, 228, 4);
  d.fillStyle = '#7a5236'; d.fillRect(14, 184, 228, 58); d.fillStyle = '#4a2f1e'; d.fillRect(124, 14, 8, 228);
  // 1: latticed window
  d.fillStyle = '#4e3322'; d.fillRect(256, 0, 256, 256);
  const glass = d.createLinearGradient(256, 0, 512, 256);
  glass.addColorStop(0, '#ffe2a0'); glass.addColorStop(1, '#d9a45c');
  d.fillStyle = glass; d.fillRect(282, 26, 204, 204);
  d.fillStyle = '#4e3322';
  for (let i = 1; i < 4; i++) { d.fillRect(282 + i * 51 - 4, 26, 8, 204); d.fillRect(282, 26 + i * 51 - 4, 204, 8); }
  frame(270, 14, 228, 228, '#8a6244', 10);
  // 2: village banner with an original leaf-and-stone mark
  d.fillStyle = '#b3362f'; d.fillRect(512, 0, 256, 256);
  frame(526, 12, 228, 232, '#e8c25a', 10);
  d.fillStyle = '#f6ead0';
  d.beginPath(); d.moveTo(640, 45); d.quadraticCurveTo(725, 115, 640, 190); d.quadraticCurveTo(555, 115, 640, 45); d.fill();
  d.fillStyle = '#b3362f'; d.fillRect(636, 70, 8, 150);
  d.fillStyle = '#f6ead0'; d.fillRect(590, 205, 100, 18);
  // 3: shop awning stripes
  for (let i = 0; i < 8; i++) { d.fillStyle = i % 2 ? '#f6ead0' : '#c9473c'; d.fillRect(768 + i * 32, 0, 32, 256); }
  const detail = texture(detailCanvas, false);
  const DETAIL = [0, 1, 2, 3].map((i) => [i / 4 + 0.002, 0, (i + 1) / 4 - 0.002, 1]);

  // Foliage atlas (4 cells of 256): broad leaves, blossom, pine needles, solid bark.
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = 1024; atlasCanvas.height = 256;
  const a = atlasCanvas.getContext('2d');
  const leaf = (x, y, r, ang, c) => { a.fillStyle = c; a.beginPath(); a.ellipse(x, y, r, r * 0.48, ang, 0, 7); a.fill(); };
  const clump = (ox, colors, n, r) => {
    for (let i = 0; i < n; i++) {
      const t = rand() * 6.28, q = Math.sqrt(rand()) * 108;
      const shade = Math.min(colors.length - 1, Math.floor((1 - (Math.sin(t) * q + 108) / 216) * colors.length));
      leaf(ox + 128 + Math.cos(t) * q, 128 + Math.sin(t) * q * 0.92, r * (0.7 + rand() * 0.6), rand() * 3, colors[Math.max(0, shade)]);
    }
  };
  clump(0, ['#8fb07a', '#b9d39a', '#e4f3c4'], 300, 17);
  clump(256, ['#e59ab9', '#ffc4da', '#fff0f5'], 380, 13);
  for (let i = 0; i < 420; i++) { // needle sprays
    const t = rand(), x = 512 + 128 + (rand() - 0.5) * 230 * (0.25 + t * 0.75), y = 20 + t * 205;
    a.strokeStyle = ['#a9c79c', '#d3e8bd', '#88a882'][i % 3]; a.lineWidth = 3;
    a.beginPath(); a.moveTo(x, y); a.lineTo(x + (x < 640 ? -1 : 1) * (10 + rand() * 16), y + 12 + rand() * 10); a.stroke();
  }
  a.fillStyle = '#d8cfc4'; a.fillRect(768, 0, 256, 256);
  a.strokeStyle = '#8c8078';
  for (let i = 0; i < 90; i++) {
    const x = 768 + rand() * 256, y = rand() * 256;
    a.lineWidth = 2 + rand() * 3; a.beginPath(); a.moveTo(x, y); a.lineTo(x + (rand() - 0.5) * 8, y + 30 + rand() * 40); a.stroke();
  }
  const foliage = texture(atlasCanvas, false);
  const LEAF = { broad: [0.005, 0.01, 0.245, 0.99], blossom: [0.255, 0.01, 0.495, 0.99], pine: [0.505, 0.01, 0.745, 0.99], bark: [0.78, 0.05, 0.97, 0.95] };

  // Soft round sprite for particles and glows.
  const soft = texture(canvas(64, (g, s) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#ffffffff'); r.addColorStop(0.35, '#ffffffaa'); r.addColorStop(1, '#ffffff00');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  }), false);

  return { grass, dirt, cobble, rock, plaster, wood, tiles, detail, DETAIL, foliage, LEAF, soft };
}
