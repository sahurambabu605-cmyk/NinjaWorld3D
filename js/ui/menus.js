// Dialogue, shop, inventory, quest log, map and pause panels. The game pauses while one is open.
import { enterLandscape, isTouch } from '../core/orientation.js';
import { WARDROBE, DEFAULT_LOOK, playerSpec } from '../character/catalog.js';
import { QUESTS, ITEMS, SHOP, ABILITIES } from '../game/data.js';

const $ = (id) => document.getElementById(id);

export class Menus {
  constructor(game) {
    this.game = game;
    this.kind = null;
    $('panelClose').onclick = () => this.close();
  }

  get open() { return this.kind !== null; }

  show(kind, title, build) {
    this.kind = kind;
    if (!this.keep) this.actor = null;
    this.keep = false;
    // Dialogue and the wardrobe sit to one side so the character stays in view.
    $('panel').classList.toggle('docked', kind === 'talk' || kind === 'wardrobe');
    $('bars3d').classList.toggle('hidden', kind === 'talk' || kind === 'wardrobe');
    this.game.input.reset();
    const body = $('panelBody');
    body.textContent = '';
    this.el('h2', title);
    build?.();
    $('panel').classList.remove('hidden');
  }
  close() {
    this.kind = null;
    this.actor = null;
    $('panel').classList.add('hidden');
    $('bars3d').classList.remove('hidden');
    this.game.input.reset();
  }

  el(tag, text, parent = $('panelBody')) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  button(text, onClick, parent, disabled = false) {
    const b = this.el('button', text, parent);
    b.disabled = disabled;
    b.onclick = onClick;
    return b;
  }
  row(label, buttonText, onClick, disabled) {
    const r = this.el('div');
    r.className = 'item';
    this.el('span', label, r);
    if (buttonText) this.button(buttonText, onClick, r, disabled);
  }

  talk(npc) {
    const g = this.game, p = g.progress, def = npc.def;
    this.actor = npc;
    this.keep = true;
    this.show('talk', def.name, () => {
      if (def.heal) {
        g.player.hp = p.maxHp;
        g.player.chakra = p.maxChakra;
        this.el('p', 'Mika tends your wounds. Health and chakra restored.');
      }
      const id = p.questFor(def.id);
      if (id) {
        const q = QUESTS[id], state = p.quests[id]?.state;
        this.el('p', `📜 ${q.title}`);
        this.el('p', q.text);
        const r = q.reward;
        const extra = Object.entries(r.items || {}).map(([k, n]) => `${n}× ${ITEMS[k].name}`);
        if (r.unlock) extra.push(`ability: ${ABILITIES.find((a) => a.id === r.unlock).name}`);
        this.el('p', `Reward: ${[`${r.coins} coins`, `${r.xp} XP`, ...extra].join(', ')}`);
        if (!state) this.button('Accept quest', () => { p.accept(id); this.close(); });
        else if (state === 'ready') this.button('Claim reward', () => { p.turnIn(id); if (this.kind === 'talk') this.talk(npc); });
        else this.el('p', `Progress: ${p.quests[id].count}/${q.need}`);
      } else this.el('p', `“${def.line}”`);
      if (def.shop) this.button('Browse wares', () => this.shop());
    });
  }

  wardrobe() {
    const g = this.game;
    const look = (g.settings.appearance ||= { ...DEFAULT_LOOK });
    this.show('wardrobe', 'Wardrobe', () => {
      for (const [key, def] of Object.entries(WARDROBE)) {
        const i = (look[key] ?? 0) % def.options.length;
        this.row(def.label, def.options[i][0] + ' ›', () => {
          look[key] = (i + 1) % def.options.length;
          g.models.restyle(g.player.rig, playerSpec(look));
          g.save();
          this.wardrobe();
        });
      }
      this.button('Done', () => this.close());
    });
  }

  shop() {
    const p = this.game.progress;
    this.show('shop', `Shop — 🪙 ${p.coins}`, () => {
      for (const id of SHOP) {
        const it = ITEMS[id], maxed = it.upgrade && p.items[id] >= it.max;
        this.row(`${it.icon} ${it.name} — ${it.desc} (have ${p.items[id]})`, maxed ? 'Max' : `🪙 ${p.price(id)}`,
          () => { p.buy(id); this.game.save(); this.shop(); }, maxed || p.coins < p.price(id));
      }
    });
  }

  bag() {
    const p = this.game.progress, pl = this.game.player;
    this.show('bag', 'Inventory', () => {
      this.button('Change outfit', () => this.wardrobe());
      this.el('p', `Level ${p.level} · Attack ${p.damage} · Armor ${Math.round(p.defence * 100)}% · 🪙 ${p.coins}`);
      for (const [id, n] of Object.entries(p.items)) {
        if (!n) continue;
        const it = ITEMS[id];
        this.row(`${it.icon} ${it.upgrade ? it.name : it.name.replace(' ×10', '')} × ${n} — ${it.desc}`,
          it.use ? 'Use' : null, () => { pl.useItem(id); this.bag(); });
      }
    });
  }

  log() {
    const p = this.game.progress;
    this.show('log', 'Quest Log', () => {
      const ids = Object.keys(p.quests);
      if (!ids.length) this.el('p', 'No quests yet. Visit the Kage in the great hall, north of the village square.');
      for (const id of ids) {
        const q = p.quests[id], d = QUESTS[id];
        this.row(`${q.state === 'done' ? '✅' : q.state === 'ready' ? '❓' : '▫️'} ${d.title} — ${q.state === 'done' ? 'done' : q.state === 'ready' ? 'return to giver' : q.count + '/' + d.need}`);
        if (q.state !== 'done') this.el('p', d.text);
      }
    });
  }

  map() {
    this.show('map', 'World Map', () => {
      const c = this.el('canvas');
      c.id = 'bigmap';
      c.width = c.height = 480;
      this.game.minimap.draw(c, 512);
      this.el('p', 'North is up. Yellow: quests · Red: enemies · Purple: caves you have found');
    });
  }

  pause() {
    const g = this.game, s = g.settings;
    this.show('pause', 'Paused', () => {
      const toggle = (label, key, values) => this.row(label, String(values[s[key]] ?? s[key]), () => {
        const keys = Object.keys(values), cur = keys.indexOf(String(s[key]));
        const next = keys[(cur + 1) % keys.length];
        s[key] = next === 'true' ? true : next === 'false' ? false : next;
        g.applySettings();
        this.pause();
      });
      toggle('Music', 'music', { true: 'On', false: 'Off' });
      toggle('Sound effects', 'sfx', { true: 'On', false: 'Off' });
      toggle('Visual style', 'look', { cinematic: 'Cinematic', anime: 'Anime' });
      toggle('Graphics quality', 'quality', { auto: 'Auto', low: 'Low', high: 'High' });
      this.row('Your character', 'Wardrobe', () => this.wardrobe());
      this.row('Progress also saves automatically', 'Save now', () => { g.toast(g.save() ? 'Game saved' : 'Could not save: storage is blocked'); this.close(); });
      this.row('Stuck somewhere?', 'Return to village', () => { g.player.spawn(); this.close(); });
      this.row('Full screen', 'Toggle', () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (isTouch()) enterLandscape();
        else document.documentElement.requestFullscreen?.().catch(() => {});
      });
      this.button('Resume', () => this.close());
    });
  }

  message(title, lines, buttonText, onClick) {
    this.show('message', title, () => {
      for (const l of lines) this.el('p', l);
      this.button(buttonText, () => { this.close(); onClick?.(); });
    });
  }
}
