// Inventory, experience, quests and rewards. No rendering in here.
import { QUESTS, ITEMS, ABILITIES } from './data.js';

export class Progress {
  constructor(events) {
    this.events = events; // { toast, sound, changed }
    this.coins = 40;
    this.xp = 0;
    this.level = 1;
    this.items = { potion: 2, pill: 1, shuriken: 15, herb: 0, ore: 0, scroll: 0, blade: 0, armor: 0 };
    this.quests = {};          // id -> { state: 'active'|'ready'|'done', count }
    this.unlocked = ABILITIES.filter((a) => !a.locked).map((a) => a.id);
    this.collected = [];       // ids of one-time pickups
    this.visited = [];         // discovered caves
    this.bossDead = false;
    this.legendDead = false;
  }

  get maxHp() { return 100 + (this.level - 1) * 15; }
  get maxChakra() { return 100 + (this.level - 1) * 8; }
  get damage() { return 16 + (this.level - 1) * 2 + this.items.blade * 6; }
  get defence() { return this.items.armor * 0.08; }
  get xpNeeded() { return 60 + (this.level - 1) * 55; }

  addXp(n) {
    this.xp += n;
    let up = false;
    while (this.xp >= this.xpNeeded) { this.xp -= this.xpNeeded; this.level++; up = true; }
    if (up) { this.events.toast(`Level up! You are level ${this.level}`); this.events.sound('quest'); this.events.levelUp(); }
  }

  addItem(id, n = 1) {
    this.items[id] = (this.items[id] || 0) + n;
    if (ITEMS[id].max) this.items[id] = Math.min(this.items[id], ITEMS[id].max);
    this.refreshCollect();
  }

  buy(id) {
    const it = ITEMS[id];
    if (!it || !it.price) return false;
    if (it.upgrade && this.items[id] >= it.max) return false;
    const price = this.price(id);
    if (this.coins < price) return false;
    this.coins -= price;
    this.addItem(id, it.amount || 1);
    this.events.sound('coin');
    return true;
  }
  price(id) { return ITEMS[id].upgrade ? ITEMS[id].price * (1 + this.items[id]) : ITEMS[id].price; }

  /** The quest this NPC should talk about now: hand-in first, then progress, then a new one. */
  questFor(npc) {
    const mine = Object.keys(QUESTS).filter((id) => QUESTS[id].giver === npc);
    const find = (s) => mine.find((id) => this.quests[id]?.state === s);
    const offer = mine.find((id) => {
      if (this.quests[id]) return false;
      const n = QUESTS[id].main;
      return !n || n === 1 || this.quests['m' + (n - 1)]?.state === 'done';
    });
    return find('ready') || find('active') || offer || null;
  }

  accept(id) {
    if (this.quests[id]) return;
    this.quests[id] = { state: 'active', count: 0 };
    this.events.toast(`Quest accepted: ${QUESTS[id].title}`);
    this.events.sound('quest');
    if (QUESTS[id].target === 'boss' && this.bossDead) this.bump(id, 1);
    this.refreshCollect();
    this.refreshVisit();
    this.events.changed(id);
  }

  bump(id, value, absolute = false) {
    const q = this.quests[id], def = QUESTS[id];
    if (!q || q.state === 'done') return;
    const before = q.state;
    q.count = Math.min(def.need, absolute ? value : q.count + value);
    q.state = q.count >= def.need ? 'ready' : 'active';
    if (before === 'active' && q.state === 'ready') {
      this.events.toast(`${def.title} complete — return to the giver`);
      this.events.sound('quest');
    }
  }

  onKill(group) {
    if (group === 'boss') this.bossDead = true;
    for (const id in this.quests) if (QUESTS[id].type === 'kill' && QUESTS[id].target === group) this.bump(id, 1);
  }
  refreshCollect() {
    for (const id in this.quests) if (QUESTS[id].type === 'collect') this.bump(id, this.items[QUESTS[id].target], true);
  }
  refreshVisit() {
    for (const id in this.quests) if (QUESTS[id].type === 'visit')
      this.bump(id, QUESTS[id].target.filter((c) => this.visited.includes(c)).length, true);
  }
  visit(cave) {
    if (this.visited.includes(cave)) return false;
    this.visited.push(cave);
    this.refreshVisit();
    return true;
  }

  turnIn(id) {
    const q = this.quests[id], def = QUESTS[id];
    if (!q || q.state !== 'ready') return false;
    q.state = 'done';
    if (def.type === 'collect') this.items[def.target] -= def.need;
    const r = def.reward;
    this.coins += r.coins || 0;
    for (const [item, n] of Object.entries(r.items || {})) this.addItem(item, n);
    if (r.unlock && !this.unlocked.includes(r.unlock)) {
      this.unlocked.push(r.unlock);
      this.events.toast(`New ability: ${ABILITIES.find((a) => a.id === r.unlock).name}`);
    }
    this.events.toast(`Reward: ${r.coins} coins, ${r.xp} XP`);
    this.events.sound('coin');
    this.addXp(r.xp);
    if (id === 'm6') this.events.victory();
    this.events.changed(id);
    return true;
  }

  /** Text for the HUD: the active main quest plus one side quest. */
  tracker() {
    const open = Object.keys(this.quests).filter((id) => this.quests[id].state !== 'done');
    open.sort((a, b) => (QUESTS[a].main ? 0 : 1) - (QUESTS[b].main ? 0 : 1));
    if (!open.length) return this.quests.m6 ? 'The village is safe. Explore freely!' : 'Visit the Kage in the great hall (yellow ! on the map)';
    return open.slice(0, 2).map((id) => {
      const q = this.quests[id], d = QUESTS[id];
      return `${d.title}: ${q.state === 'ready' ? 'return to giver ✔' : q.count + '/' + d.need}`;
    }).join('\n');
  }

  serialize() {
    const { coins, xp, level, items, quests, unlocked, collected, visited, bossDead, legendDead } = this;
    return { coins, xp, level, items, quests, unlocked, collected, visited, bossDead, legendDead };
  }
  restore(d) {
    for (const k of ['coins', 'xp', 'level']) if (Number.isFinite(d[k])) this[k] = d[k];
    Object.assign(this.items, d.items);
    for (const [id, q] of Object.entries(d.quests || {})) if (QUESTS[id]) this.quests[id] = q;
    for (const k of ['unlocked', 'collected', 'visited']) if (Array.isArray(d[k])) this[k] = d[k];
    this.bossDead = !!d.bossDead;
    this.legendDead = !!d.legendDead;
  }
}
