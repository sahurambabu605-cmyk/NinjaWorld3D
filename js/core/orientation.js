// Fullscreen + landscape lock for touch devices.
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const upright = matchMedia('(orientation: portrait) and (pointer: coarse)');

/**
 * Must be called from a tap. Android browsers only allow locking while fullscreen.
 * Where either step is refused (iOS, in-app browsers) the rotate message covers it.
 */
export async function enterLandscape() {
  if (!isTouch()) return false;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  } catch { /* fullscreen refused; an installed app can still lock */ }
  try {
    await screen.orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}
