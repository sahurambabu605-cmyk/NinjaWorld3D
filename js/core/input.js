// Keyboard, mouse and multi-touch input, reduced to one set of game actions.
import { clamp } from './utils.js';

const KEYS = {
  KeyJ: 'attack', KeyK: 'block', KeyL: 'dodge', Space: 'jump', KeyI: 'special',
  KeyU: 'cycle', KeyE: 'talk', KeyH: 'potion', KeyC: 'walk', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Escape: 'pause', KeyB: 'bag', KeyM: 'map', Digit1: 'ab0', Digit2: 'ab1', Digit3: 'ab2', Digit4: 'ab3', Digit5: 'ab4',
};

export class Input {
  constructor(view) {
    this.held = new Set();
    this.pressed = new Set();
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.lookX = 0;
    this.lookY = 0;

    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      const a = KEYS[e.code];
      if (a) { if (!e.repeat) this.press(a); e.preventDefault(); }
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (KEYS[e.code]) this.held.delete(KEYS[e.code]); });
    addEventListener('blur', () => this.reset());
    addEventListener('contextmenu', (e) => e.preventDefault());
    this.bindLook(view);
    this.bindJoystick();
    this.bindButtons();
  }

  press(a) { this.held.add(a); this.pressed.add(a); }
  take(a) { return this.pressed.delete(a); }
  reset() {
    this.held.clear(); this.pressed.clear(); this.keys.clear();
    this.stick.x = this.stick.y = this.lookX = this.lookY = 0;
    const knob = document.getElementById('knob');
    knob.style.transform = '';
    document.querySelectorAll('#pad button').forEach((b) => b.classList.remove('active'));
  }

  /** Movement vector: x = right, y = forward, length 0..1. */
  move() {
    const k = (c) => (this.keys.has(c) ? 1 : 0);
    let x = this.stick.x + k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    let y = this.stick.y + k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  bindLook(view) {
    const active = new Map();
    view.addEventListener('pointerdown', (e) => { active.set(e.pointerId, [e.clientX, e.clientY]); view.setPointerCapture(e.pointerId); });
    view.addEventListener('pointermove', (e) => {
      const last = active.get(e.pointerId);
      if (!last) return;
      this.lookX += e.clientX - last[0];
      this.lookY += e.clientY - last[1];
      active.set(e.pointerId, [e.clientX, e.clientY]);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(t, (e) => active.delete(e.pointerId));
  }

  bindJoystick() {
    const zone = document.getElementById('joyZone'), base = document.getElementById('joy'), knob = document.getElementById('knob');
    let id = null;
    const update = (e) => {
      const r = base.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy), max = r.width * 0.38;
      if (d > max) { dx *= max / d; dy *= max / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const dead = Math.min(d, max) < max * 0.17;
      this.stick.x = dead ? 0 : clamp(dx / max, -1, 1);
      this.stick.y = dead ? 0 : clamp(-dy / max, -1, 1);
    };
    zone.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); update(e); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) update(e); });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; this.stick.x = this.stick.y = 0; knob.style.transform = '';
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, end);
  }

  bindButtons() {
    document.querySelectorAll('#pad button').forEach((b) => {
      const act = b.dataset.act;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('active');
        // The dash button dodges on tap and sprints while held.
        if (act === 'dash') { this.press('dodge'); this.held.add('sprint'); }
        else this.press(act);
      });
      const up = () => { b.classList.remove('active'); this.held.delete(act === 'dash' ? 'sprint' : act); };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    });
  }
}
