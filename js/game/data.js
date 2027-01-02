import { CAMPS, CAVES, TRAINING, HALL } from '../world/layout.js';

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

// look: key into the character catalogue. act: 'train' practises, 'chat' gestures, 'sit' stays seated.
export const NPCS = [
  { id: 'elder',    name: 'Lord Hoshi, the Kage', x: HALL.x, z: HALL.z + 2.2, sit: true, line: 'Every roof you see is a family. Remember that when you draw your blade.' },
  { id: 'merchant', name: 'Merchant Kiko', x: 13.5, z: 9,    line: 'Fresh stock, fair prices!', shop: true },
  { id: 'healer',   name: 'Healer Mika',   x: -13,  z: 18,   line: 'Rest a moment. You look tired.', heal: true },
  { id: 'smith',    name: 'Smith Goro',    x: 19,   z: -17,  line: 'A dull blade is a dead ninja.' },
  { id: 'scout',    name: 'Scout Ren',     x: -6,   z: -120, line: 'Watch the hills at night.' },
  { id: 'kid',      name: 'Sora',          x: -8,   z: 2,    line: 'I will be the best ninja ever!', wander: 9, pace: 3.6 },
  { id: 'farmer',   name: 'Farmer Taro',   x: 40,   z: -2,   line: 'Rain is good for the rice.', wander: 8 },
  { id: 'aunt',     name: 'Auntie Yui',    x: -34,  z: -3,   line: 'Save often, dear. Your progress matters.', wander: 7 },
  { id: 'guard',    name: 'Guard Jiro',    x: 7,    z: -122, line: 'The western road crosses the river to a bandit camp.' },

  // Townsfolk
  ...[['Hana', 2, 34, 'The cherry blossoms are early this year.'], ['Old Ume', -2, -34, 'My knees say rain is coming.', 0.9],
    ['Daichi', 55, -6, 'Have you seen the great tree to the south-west? Something pale guards it.'], ['Rin', -55, -6, 'The pagoda bell rang at dawn.'],
    ['Kenta', 0, 60, 'One day I will see the northern waterfall.'], ['Nao', 0, -66, 'Fresh bread! Well, nearly.'],
    ['Shiro', 78, 0, 'The night watch is long.'], ['Emi', -78, 0, 'Stay on the roads after dark.'],
    ['Botan', 24, 5, 'Best market in the land.'], ['Kiri', -24, 12, 'I lost a coin somewhere on the road.', 3.4]]
    .map(([name, x, z, line, pace]) => ({ id: name, look: name, name, x, z, line, wander: 11, pace })),
  { id: 'gate', look: 'Gate', name: 'Gate Guard Sumi', x: -7, z: 123, line: 'Nothing passes this gate unseen.' },

  // The ninja academy, beside the training yard
  { id: 'teacher', look: 'Teacher', name: 'Sensei Iwao', x: -44, z: -36, act: 'chat', line: 'Breathe out as you strike. Again.' },
  { id: 'yuta', look: 'Yuta', name: 'Student Yuta', x: -48, z: -32, act: 'train', style: 'punch', line: 'One hundred punches before lunch!' },
  { id: 'mei',  look: 'Mei',  name: 'Student Mei',  x: -44, z: -30, act: 'train', style: 'kick', line: 'My kick is the best in class.' },
  { id: 'taku', look: 'Taku', name: 'Student Taku', x: -40, z: -31, act: 'train', style: 'punch', line: 'Sensei, my arms are tired...' },

  // Ninja of the village
  { id: 'beginner', look: 'Beginner', name: 'Genji, new recruit', x: -60, z: -34, act: 'train', style: 'throw', line: 'I finally got my headband!' },
  { id: 'advanced', look: 'Advanced', name: 'Kaede, field ninja', x: 30, z: -6, wander: 10, line: 'Twin blades: one to guard, one to answer.' },
  { id: 'elite', look: 'Elite', name: 'Captain Renjiro', x: 7, z: 88, line: 'The Kage is inside. Mind your manners.' },
  { id: 'masked', look: 'Masked', name: 'Masked Guard', x: -7, z: 95.5, line: '...' },
  { id: 'sword', look: 'Sword', name: 'Blade Master Tsuki', x: -58, z: -52, act: 'train', style: 'sword', line: 'A sword is drawn once. Make it count.' },
  { id: 'medic', look: 'Medic', name: 'Field Medic Sen', x: -18, z: 24, act: 'chat', line: 'Potions are cheaper than funerals.' },
  { id: 'swift', look: 'Swift', name: 'Shade Runner Yoru', x: -4, z: -78, wander: 14, pace: 6.5, line: 'Blink and you will miss me.' },
  { id: 'sage', look: 'Sage', name: 'Storm Adept Raiga', x: 12, z: 66, act: 'cast', line: 'Chakra is a river. Do not dam it.' },
];
