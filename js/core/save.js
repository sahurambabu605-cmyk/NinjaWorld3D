const KEY = 'ninjaworld3d.save.v1';

export function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return data && data.version === 1 && data.player && data.progress ? data : null;
  } catch { return null; }
}
export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify({ version: 1, ...data })); return true; } catch { return false; }
}
export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
