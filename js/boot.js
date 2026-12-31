// Loads Three.js (with a fallback CDN) before starting the game.
const SOURCES = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
];

const msg = document.getElementById('loadMsg');

async function boot() {
  let THREE = null;
  for (const url of SOURCES) {
    try { THREE = await import(url); break; } catch (e) { console.warn('Could not load', url, e); }
  }
  if (!THREE) {
    msg.textContent = 'Could not download Three.js. Check your connection and reload.';
    return;
  }
  try {
    const { Game } = await import('./main.js');
    window.game = new Game(THREE);
    msg.textContent = '';
  } catch (e) {
    console.error(e);
    msg.textContent = 'Failed to start: ' + e.message;
  }
}
boot();
