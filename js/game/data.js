import { CAMPS, CAVES, TRAINING } from '../world/layout.js';

export const ITEMS = {
  potion:   { name: 'Health Potion', icon: '🧪', price: 25, use: 'hp',     desc: 'Restores 60 health' },
  pill:     { name: 'Chakra Pill',   icon: '🔵', price: 25, use: 'chakra', desc: 'Restores 60 chakra' },
  shuriken: { name: 'Shuriken ×10',  icon: '✴️', price: 30, amount: 10,    desc: 'Throwing stars' },
  blade:    { name: 'Sharpen Blade', icon: '🗡️', price: 150, upgrade: true, max: 4, desc: '+6 attack damage' },
  armor:    { name: 'Ninja Armor',   icon: '🦺', price: 180, upgrade: true, max: 4, desc: '-8% damage taken' },
  herb:     { name: 'Moonleaf Herb', icon: '🌿', desc: 'Healer Mika wants these' },
  ore:      { name: 'Star Iron',     icon: '🪨', desc: 'Blacksmith Goro wants these' },
  scroll:   { name: 'Ancient Scroll', icon: '📜', desc: 'Sealed lightning technique' },
};
export const SHOP = ['potion', 'pill', 'shuriken', 'blade', 'armor'];

export const ABILITIES = [
  { id: 'shuriken',  name: 'Star',    icon: '✴️', cost: 0,  cd: 0.45 },
  { id: 'fireball',  name: 'Fire',    icon: '🔥', cost: 25, cd: 2.5 },
  { id: 'whirlwind', name: 'Cyclone', icon: '🌀', cost: 35, cd: 6 },
  { id: 'clone',     name: 'Clone',   icon: '👥', cost: 40, cd: 18, locked: true },
  { id: 'lightning', name: 'Bolt',    icon: '⚡', cost: 50, cd: 9,  locked: true },
];

const at = (p) => ({ x: p.x, z: p.z });

// type: kill (target = enemy group), collect (target = item), visit (target = cave ids)
export const QUESTS = {
  m1: { main: 1, giver: 'elder', title: 'First Lesson', type: 'kill', target: 'dummy', need: 3, marker: at(TRAINING),
        text: 'Show me your blade. Break 3 training dummies in the yard south-east of the village square.',
        reward: { coins: 30, xp: 40, items: { potion: 2 } } },
  m2: { main: 2, giver: 'elder', title: 'Shadows in the Forest', type: 'kill', target: 'forest', need: 5, marker: at(CAMPS.forest),
        text: 'Rogue ninja have camped in the forest. Follow the road due east. Defeat 5 of them.',
        reward: { coins: 80, xp: 90, unlock: 'clone' } },
  m3: { main: 3, giver: 'elder', title: 'Across the River', type: 'kill', target: 'river', need: 5, marker: at(CAMPS.river),
        text: 'Take the west road over the red bridge and break the Riverside Camp.',
        reward: { coins: 120, xp: 130, items: { pill: 3, shuriken: 10 } } },
  m4: { main: 4, giver: 'elder', title: 'The Sealed Scroll', type: 'collect', target: 'scroll', need: 1, marker: at(CAVES[0]),
        text: 'A lightning scroll lies in Mossfang Cave. Take the trail north-east from the forest camp.',
        reward: { coins: 100, xp: 150, unlock: 'lightning' } },
  m5: { main: 5, giver: 'elder', title: 'Storm the Heights', type: 'kill', target: 'mountain', need: 6, marker: at(CAMPS.mountain),
        text: 'Their lookouts hold the southern mountains. Defeat 6 of them.',
        reward: { coins: 180, xp: 220, items: { potion: 3 } } },
  m6: { main: 6, giver: 'elder', title: 'The Shadow Lord', type: 'kill', target: 'boss', need: 1, marker: at(CAMPS.fortress),
        text: 'Kurogane, the Shadow Lord, waits in his fortress north-west, beyond the upper bridge. End this.',
        reward: { coins: 600, xp: 500 } },
  herbs: { giver: 'healer', title: 'Moonleaf Remedy', type: 'collect', target: 'herb', need: 5,
        text: 'Please gather 5 Moonleaf herbs. They grow around the forests and glow green.',
        reward: { coins: 70, xp: 60, items: { potion: 3 } } },
  ore:   { giver: 'smith', title: 'Fallen Star Iron', type: 'collect', target: 'ore', need: 4,
        text: 'Bring me 4 chunks of Star Iron from the hills and caves and I will reforge your blade.',
        reward: { coins: 50, xp: 80, items: { blade: 1 } } },
  caves: { giver: 'scout', title: 'Echoes Below', type: 'visit', target: ['moss', 'frost'], need: 2,
        text: 'There are two hidden caves: one in the north-eastern hills, one deep in the southern range. Find both.',
        reward: { coins: 130, xp: 120, items: { pill: 3 } } },
};

export const NPCS = [
  { id: 'elder',    name: 'Elder Hoshi',   x: 0,    z: 88,   color: 0xe8e4da, hair: 0xdddddd, line: 'The village rests easier with you here.' },
  { id: 'merchant', name: 'Merchant Kiko', x: 13.5, z: 9,    color: 0x2e9e8f, hair: 0x7a3b22, line: 'Fresh stock, fair prices!', shop: true },
  { id: 'healer',   name: 'Healer Mika',   x: -13,  z: 18,   color: 0xf29ac0, hair: 0x3a2a55, line: 'Rest a moment. You look tired.', heal: true },
  { id: 'smith',    name: 'Smith Goro',    x: 19,   z: -17,  color: 0x8a4b2a, hair: 0x222222, line: 'A dull blade is a dead ninja.' },
  { id: 'scout',    name: 'Scout Ren',     x: -6,   z: -120, color: 0x4b7a3a, hair: 0xc98a2b, line: 'Watch the hills at night.' },
  { id: 'kid',      name: 'Sora',          x: -8,   z: 2,    color: 0xf5a623, hair: 0xf2d14a, line: 'I will be the best ninja ever!', wander: 9, small: true },
  { id: 'farmer',   name: 'Farmer Taro',   x: 40,   z: -2,   color: 0x6a7fb5, hair: 0x443322, line: 'Rain is good for the rice.', wander: 8 },
  { id: 'aunt',     name: 'Auntie Yui',    x: -34,  z: -3,   color: 0x9b5fb8, hair: 0x2a1a1a, line: 'Save often, dear. Your progress matters.', wander: 7 },
  { id: 'guard',    name: 'Guard Jiro',    x: 7,    z: -122, color: 0x35507a, hair: 0x111111, line: 'The western road crosses the river to a bandit camp.' },
  // Townsfolk who walk the streets.
  ...[['Hana', 2, 34, 'The cherry blossoms are early this year.'], ['Old Ume', -2, -34, 'My knees say rain is coming.'],
    ['Daichi', 55, -6, 'Have you seen the great tree to the south-west?'], ['Rin', -55, -6, 'The pagoda bell rang at dawn.'],
    ['Kenta', 0, 60, 'One day I will see the northern waterfall.'], ['Nao', 0, -66, 'Fresh bread! Well, nearly.'],
    ['Shiro', 78, 0, 'The night watch is long.'], ['Emi', -78, 0, 'Stay on the roads after dark.'],
    ['Botan', 24, 5, 'Best market in the land.'], ['Kiri', -24, 12, 'I lost a coin somewhere on the road.']]
    .map(([name, x, z, line], i) => ({ id: 'town' + i, name, x, z, line, wander: 11, small: i % 5 === 3,
      color: [0x7d8fc4, 0xc4767d, 0x6fa378, 0xb99a5a, 0x8b74ad][i % 5], hair: [0x2a1a1a, 0x8a8a90, 0x5a3a22, 0x1d1d2a][i % 4] })),
];
