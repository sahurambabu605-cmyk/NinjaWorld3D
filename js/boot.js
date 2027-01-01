// Loads the bundled Three.js, then starts the game.
const msg = document.getElementById('loadMsg');

async function boot() {
  let THREE;
  try { THREE = await import('../vendor/three.module.min.js'); }
  catch (e) {
    console.error(e);
    msg.textContent = 'Could not load the game files. Check your connection and reload.';
    return;
  }
  msg.textContent = 'Building the world…';
  await new Promise((r) => setTimeout(r, 60)); // let the message paint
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
