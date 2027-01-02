import { ABILITIES } from '../game/data.js';
import { dist2d } from '../core/utils.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(game) {
    this.game = game;
    this.layer = $('bars3d');
    this.layer.textContent = '';
    this.v = new game.THREE.Vector3();
    this.bars = new Map();
    this.cache = {};
    const box = $('abilities');
    box.textContent = '';
    this.buttons = ABILITIES.map((a, i) => {
      const b = document.createElement('button');
      b.className = 'ab';
      b.innerHTML = `${a.icon}<small></small><i></i>`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!game.progress.unlocked.includes(a.id)) return game.toast('Locked — follow the main quests');
        game.player.selected = i;
        game.player.useAbility(a.id);
      });
      box.appendChild(b);
      return b;
    });
  }

  set(id, prop, value) {
    const key = id + prop;
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    const el = $(id);
    if (prop === 'width') el.style.width = value; else el[prop] = value;
  }

  flash() {
    const f = $('flash');
    f.style.opacity = 0.35;
    setTimeout(() => (f.style.opacity = 0), 90);
  }

  toast(text) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 3200);
  }

  /** World position to screen pixels, or null when behind the camera. */
  project(x, y, z) {
    this.v.set(x, y, z).project(this.game.cam.camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) return null;
    return [(this.v.x + 1) * 0.5 * this.layer.clientWidth, (1 - this.v.y) * 0.5 * this.layer.clientHeight];
  }

  damageNumber(pos, n) {
    const s = this.project(pos.x, pos.y + 2.4, pos.z);
    if (!s) return;
    const el = document.createElement('div');
    el.className = 'dmg';
    el.textContent = n;
    el.style.left = s[0] + Math.random() * 24 - 12 + 'px';
    el.style.top = s[1] + 'px';
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  bar(key, cls, html) {
    let el = this.bars.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = cls;
      el.innerHTML = html;
      this.layer.appendChild(el);
      this.bars.set(key, el);
    }
    return el;
  }

  place(el, s) {
    el.style.display = s ? '' : 'none';
    if (s) { el.style.left = s[0] + 'px'; el.style.top = s[1] + 'px'; }
  }

  update() {
    const g = this.game, p = g.progress, pl = g.player;
    this.set('lvl', 'textContent', `Lv ${p.level} · XP ${p.xp}/${p.xpNeeded}`);
    this.set('hpFill', 'width', (100 * pl.hp) / p.maxHp + '%');
    this.set('hpText', 'textContent', `HP ${Math.ceil(pl.hp)}/${p.maxHp}`);
    this.set('ckFill', 'width', (100 * pl.chakra) / p.maxChakra + '%');
    this.set('ckText', 'textContent', `Chakra ${Math.floor(pl.chakra)}/${p.maxChakra}`);
    this.set('stFill', 'width', Math.round(pl.stamina) + '%');
    this.set('coins', 'textContent', `🪙 ${p.coins}  ✴️ ${p.items.shuriken}  🧪 ${p.items.potion}`);
    this.set('tracker', 'innerText', p.tracker());
    this.set('clock', 'textContent', g.sky.clockText);

    ABILITIES.forEach((a, i) => {
      const b = this.buttons[i], open = p.unlocked.includes(a.id);
      const label = open ? a.name : '🔒';
      if (b.children[0].textContent !== label) b.children[0].textContent = label;
      b.classList.toggle('sel', pl.selected === i);
      b.style.opacity = open ? 1 : 0.45;
      b.children[1].style.height = (100 * (pl.cooldowns[a.id] || 0)) / a.cd + '%';
    });

    const talk = g.menus.open ? null : g.npcs.nearest(pl.pos);
    const btn = $('btnTalk');
    btn.classList.toggle('hidden', !talk || !pl.alive);
    if (talk) this.set('btnTalk', 'textContent', `💬 Talk to ${talk.def.name}`);

    for (const e of g.enemies.list) {
      const d = dist2d(e.pos.x, e.pos.z, pl.pos.x, pl.pos.z);
      const show = e.alive && d < 30 && !e.def.elite;
      if (!show) { const el = this.bars.get(e); if (el) el.style.display = 'none'; continue; }
      const el = this.bar(e, 'enemybar', `<b></b><i></i>`);
      const alert = e.state === 'windup' ? '❗' : e.state === 'stunned' ? '💫' : '';
      if (el.firstChild.textContent !== alert) el.firstChild.textContent = alert;
      el.lastChild.style.width = (100 * e.hp) / e.maxHp + '%';
      this.place(el, this.project(e.pos.x, e.pos.y + 2.45 * e.rig.scale, e.pos.z));
    }
    for (const n of g.npcs.list) {
      const el = this.bar(n, 'tag', '');
      // Quest givers are named from further off than passers-by.
      if (dist2d(n.pos.x, n.pos.z, pl.pos.x, pl.pos.z) > (p.questFor(n.def.id) ? 22 : 13)) { el.style.display = 'none'; continue; }
      const id = p.questFor(n.def.id), state = id && p.quests[id]?.state;
      const text = (id ? (state === 'ready' ? '❓ ' : state ? '' : '❗ ') : '') + n.def.name;
      if (el.textContent !== text) el.textContent = text;
      this.place(el, this.project(n.pos.x, n.pos.y + (n.def.sit ? 2.05 : 2.4) * n.rig.scale, n.pos.z));
    }

    const boss = [g.enemies.boss, g.enemies.legend].find((e) => e.alive && dist2d(e.pos.x, e.pos.z, pl.pos.x, pl.pos.z) < 35);
    $('bossBar').classList.toggle('hidden', !boss);
    if (boss) {
      $('bossBar').firstElementChild.textContent = boss.def.name;
      $('bossBar').querySelector('i').style.width = (100 * boss.hp) / boss.maxHp + '%';
    }
  }
}
