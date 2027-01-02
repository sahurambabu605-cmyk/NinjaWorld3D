// Who looks like what. Every entry is original.
const M = (o) => o;

// ---- the player's wardrobe ----
export const WARDROBE = {
  hairStyle: { label: 'Hairstyle', options: [['Tousled', 'spiky'], ['Wild mane', 'wild'], ['Short', 'short'], ['Ponytail', 'ponytail'], ['Long', 'long'], ['Topknot', 'topknot'], ['Swept back', 'slick']] },
  hair: { label: 'Hair colour', options: [['Midnight', 0x2a2348], ['Chestnut', 0x7a4526], ['Silver', 0xd9dde8], ['Flame', 0xc8481f], ['Gold', 0xf0c24a], ['Rose', 0xd0608a]] },
  top: { label: 'Jacket', options: [['Deep teal', 0x1f7a80], ['Sunset', 0xf07a1c], ['Crimson', 0xa82c3c], ['Indigo', 0x35449a], ['Forest', 0x3c7040], ['Shadow', 0x2a2a36], ['Snow', 0xe8e6e0]] },
  bottom: { label: 'Trousers', options: [['Ink', 0x252138], ['Slate', 0x454c62], ['Earth', 0x57402e], ['Navy', 0x232c58], ['Sand', 0xa89570]] },
  accent: { label: 'Scarf and sash', options: [['Vermilion', 0xd8432f], ['Amber', 0xeaa624], ['Azure', 0x2c7ad0], ['Violet', 0x8a4fc4], ['Leaf', 0x58a83c], ['White', 0xf0ece0]] },
};
export const DEFAULT_LOOK = { hairStyle: 0, hair: 0, top: 0, bottom: 0, accent: 0 };

export function playerSpec(look = DEFAULT_LOOK) {
  const pick = (k) => WARDROBE[k].options[(look[k] ?? 0) % WARDROBE[k].options.length][1];
  return {
    hairStyle: pick('hairStyle'), hair: pick('hair'), top: pick('top'), bottom: pick('bottom'), accent: pick('accent'), scarf: pick('accent'),
    iris: 0x1f9a8a, eyes: 'round', mouth: 'smile', headgear: 'headband', collar: 'low', trim: 0xe8c25a, vest: 0x2c3148, gloves: 0x2a2232,
    guards: true, guardColor: 0x3a4258, pauldrons: 'left', armorColor: 0x4a5270, pouch: true, sashTails: true, weapon: 'katana', sleeve: 'long',
  };
}

// ---- named villagers and townsfolk ----
export const PEOPLE = {
  elder: M({ hairStyle: 'long', hair: 0xe8e8ee, old: true, eyes: 'soft', iris: 0x6a5230, beard: 'long', headgear: 'kage', top: 0xf4efe2, bottom: 0x3a3048, accent: 0xb3362f, robe: 0xf4efe2, hem: 0xb3362f, cloak: 0xf4efe2, cloakTrim: 0xb3362f, sleeve: 'wide', collar: 'high', collarColor: 0xb3362f, inner: 0xb3362f, mouth: 'smile', build: 1.04, skin: 0xf4caa8 }),
  merchant: M({ hairStyle: 'topknot', hair: 0x6a3418, top: 0x2e9e8f, bottom: 0x4a3a2a, accent: 0xf0b43c, apron: 0xe9ddc0, sleeve: 'wide', mouth: 'grin', build: 1.13, iris: 0x6a4020, beard: 'short', backpack: 0x8a6438, collar: 'low', scale: 0.98 }),
  healer: M({ female: true, hairStyle: 'long', hair: 0xf08ab4, top: 0xf6f6f0, bottom: 0x3a6a5a, accent: 0x3aa06a, headgear: 'medic', skirt: 0xf6f6f0, hem: 0x3aa06a, sleeve: 'wide', iris: 0x2f9a60, eyes: 'soft', mouth: 'smile', tights: 0x3a4a58, scale: 0.96 }),
  smith: M({ hairStyle: 'bald', hair: 0x2a2020, top: 0x8a4b2a, bottom: 0x34302c, accent: 0x55525e, sleeve: 'none', apron: 0x4a3424, build: 1.28, beard: 'long', beardColor: 0x2a2020, headgear: 'bandana', eyes: 'sharp', gloves: 0x5a3a24, boots: true, scale: 1.03, skin: 0xd9a077 }),
  scout: M({ female: true, hairStyle: 'ponytail', hair: 0xc98a2b, top: 0x4b7a3a, bottom: 0x3a3428, accent: 0xd9a42c, scarf: 0xd9a42c, vest: 0x5a4a30, sleeve: 'short', guards: true, pouch: true, boots: true, weapon: 'kunai', iris: 0x8a7a20, scale: 0.97 }),
  kid: M({ child: true, head: 1.22, scale: 0.68, hairStyle: 'spiky', hair: 0xf2d14a, top: 0xf5a623, bottom: 0x2f3f70, accent: 0x2c7ad0, shorts: true, mouth: 'grin', headgear: 'headband', iris: 0x2a78c8, sleeve: 'short', pouch: true }),
  farmer: M({ hairStyle: 'short', hair: 0x443322, headgear: 'straw', top: 0x6a7fb5, bottom: 0x6a5a40, accent: 0x8a3a2a, sleeve: 'short', baggy: 1.2, skin: 0xe0ac84, mouth: 'smile', wraps: true, build: 1.05, iris: 0x4a3418 }),
  aunt: M({ female: true, hairStyle: 'bun', hair: 0x2a1a1a, top: 0x9b5fb8, bottom: 0x3a2a48, accent: 0xf0c24a, robe: 0x9b5fb8, hem: 0xf0c24a, sleeve: 'wide', apron: 0xf0e8d8, mouth: 'smile', build: 1.1, scale: 0.95, iris: 0x5a3060 }),
  guard: M({ hairStyle: 'crop', hair: 0x151515, headgear: 'headband', top: 0x35507a, bottom: 0x222a40, accent: 0xb33030, armor: true, armorColor: 0x58607a, pauldrons: 'both', guards: true, weapon: 'staff', build: 1.16, scale: 1.05, eyes: 'sharp', boots: true, scar: true }),

  Hana: M({ female: true, hairStyle: 'twin', hair: 0x5a2a4a, top: 0xf0a8bc, bottom: 0x4a3a58, accent: 0xd8607a, skirt: 0xb85a80, sleeve: 'wide', mouth: 'smile', iris: 0x9a3a6a, scale: 0.94 }),
  'Old Ume': M({ female: true, old: true, hairStyle: 'bun', hair: 0xc4c4cc, top: 0x6a5a7a, bottom: 0x38303e, accent: 0x8a8a55, robe: 0x6a5a7a, eyes: 'soft', stoop: true, weapon: 'cane', scale: 0.88, glasses: true }),
  Daichi: M({ hairStyle: 'wild', hair: 0x7a3a1a, top: 0x4a7a9a, bottom: 0x3a3a44, accent: 0xe8a030, sleeve: 'short', backpack: 0x6a4a2a, mouth: 'grin', iris: 0x3a7a3a, scale: 1.02, boots: true }),
  Rin: M({ female: true, hairStyle: 'bob', hair: 0x24305a, top: 0xd9c9a0, bottom: 0x30405a, accent: 0x3a6ac0, skirt: 0x2c4a80, scarf: 0x3a6ac0, iris: 0x3060c0, glasses: true, scale: 0.96 }),
  Kenta: M({ hairStyle: 'short', hair: 0x30241c, top: 0x9a4a3a, bottom: 0x2a2a2a, accent: 0xd0c0a0, vest: 0x6a5a48, sleeve: 'short', mouth: 'smile', build: 1.1, scale: 1.06, iris: 0x5a3a20 }),
  Nao: M({ female: true, hairStyle: 'ponytail', hair: 0xa8522a, top: 0xe8d48a, bottom: 0x6a4a3a, accent: 0xc8463c, apron: 0xf4f0e4, headgear: 'bandana', skirt: 0x8a5a48, mouth: 'grin', iris: 0x8a5a20, scale: 0.93 }),
  Shiro: M({ hairStyle: 'slick', hair: 0xcfd6e4, top: 0x2c3a4a, bottom: 0x1c2430, accent: 0x5a8ab0, cloak: 0x24304a, collar: 'high', eyes: 'sharp', iris: 0x50a0c0, scale: 1.08, boots: true }),
  Emi: M({ female: true, hairStyle: 'short', hair: 0x1d1d2a, top: 0x587a5a, bottom: 0x2e3a2e, accent: 0xe0c060, vest: 0x44503a, shorts: true, tights: 0x2a2a34, sleeve: 'none', guards: true, iris: 0x306a40, scale: 0.98 }),
  Botan: M({ hairStyle: 'topknot', hair: 0x1a1a1a, top: 0xc0583a, bottom: 0x40342a, accent: 0x2a6a6a, apron: 0x2a5a6a, build: 1.2, beard: 'short', mouth: 'grin', headgear: 'bandana', scale: 0.97, skin: 0xe8b48c }),
  Kiri: M({ female: true, child: true, head: 1.2, scale: 0.72, hairStyle: 'twin', hair: 0x4aa0a8, top: 0xf0e070, bottom: 0x507090, accent: 0xe06080, skirt: 0xe06080, mouth: 'grin', iris: 0x208090 }),

  // Academy
  Teacher: M({ hairStyle: 'ponytail', hair: 0x4a2a20, top: 0x2c3a5a, bottom: 0x242a3a, accent: 0xb33030, vest: 0x4a6a4a, headgear: 'headband', glasses: true, scar: false, mouth: 'smile', iris: 0x4a3a28, scale: 1.05, scroll: true, pouch: true }),
  Yuta: M({ child: true, head: 1.18, scale: 0.76, hairStyle: 'short', hair: 0x2a2030, top: 0x5a8ac0, bottom: 0x2a3050, accent: 0xf0f0f0, shorts: true, headgear: 'headband', iris: 0x404080 }),
  Mei: M({ child: true, female: true, head: 1.18, scale: 0.74, hairStyle: 'ponytail', hair: 0x9a3a2a, top: 0xc04a60, bottom: 0x3a2a40, accent: 0xf0c040, skirt: 0x8a2a48, tights: 0x2a2438, iris: 0xa04030, mouth: 'smile' }),
  Taku: M({ child: true, head: 1.18, scale: 0.8, hairStyle: 'wild', hair: 0x3a5a3a, top: 0x8a8a40, bottom: 0x343428, accent: 0xd86030, scarf: 0xd86030, mouth: 'grin', iris: 0x607020, sleeve: 'short' }),
  Gate: M({ female: true, hairStyle: 'crop', hair: 0x5a1c28, headgear: 'headband', top: 0x35507a, bottom: 0x222a40, accent: 0xb33030, armor: true, armorColor: 0x6a7088, guards: true, weapon: 'staff', eyes: 'sharp', boots: true, iris: 0x8a2030, scale: 1.02 }),

  // Village ninja
  Beginner: M({ hairStyle: 'spiky', hair: 0x8a5a30, top: 0x8a9a6a, bottom: 0x2e3040, accent: 0x4080c0, headgear: 'headband', pouch: true, weapon: 'kunai', iris: 0x507030, scale: 0.94, sleeve: 'short', mouth: 'grin' }),
  Advanced: M({ female: true, hairStyle: 'long', hair: 0x1c1c30, top: 0x4a3a70, bottom: 0x242034, accent: 0xc060a0, vest: 0x465038, headgear: 'headband', guards: true, pouch: true, weapon: 'twin', iris: 0x8040a0, boots: true, scale: 0.99 }),
  Elite: M({ hairStyle: 'slick', hair: 0x201818, top: 0x1f2c44, bottom: 0x181c2a, accent: 0xd0a030, vest: 0x2a3a30, cloak: 0x1c2438, cloakTrim: 0xd0a030, cloakOpen: 2.2, headgear: 'headband', guards: true, pauldrons: 'both', weapon: 'katana', eyes: 'sharp', scale: 1.08, boots: true, scar: true }),
  Masked: M({ hairStyle: 'short', hair: 0xb8c4d8, mask: 'spirit', top: 0x22222e, bottom: 0x1a1a24, accent: 0xc83838, armor: true, armorColor: 0xc8ccd8, guards: true, guardColor: 0xc8ccd8, weapon: 'katana', sleeve: 'none', gloves: 0x181820, boots: true, scale: 1.02 }),
  Sword: M({ female: true, hairStyle: 'ponytail', hair: 0xe8e0f0, top: 0x8a2030, bottom: 0x2a2030, accent: 0x202030, robe: 0x2a2030, sleeve: 'wide', weapon: 'darkblade', eyes: 'sharp', iris: 0xc03050, pauldrons: 'left', guards: true, scale: 1.01 }),
  Medic: M({ hairStyle: 'short', hair: 0x2a6a5a, top: 0xe8eee8, bottom: 0x2a4a44, accent: 0x3aa06a, headgear: 'medic', vest: 0x3a7a64, backpack: 0xe8e8dc, scroll: true, glasses: true, iris: 0x208060, mouth: 'smile' }),
  Swift: M({ female: true, hairStyle: 'bob', hair: 0x3a2060, mask: 'cloth', maskColor: 0x241c34, top: 0x30244a, bottom: 0x201a30, accent: 0x50d0c0, sleeve: 'none', gloves: 0x201a30, scarf: 0x50d0c0, weapon: 'twin', eyes: 'sharp', iris: 0x30c0b0, boots: true, build: 0.92, scale: 0.97 }),
  Sage: M({ hairStyle: 'wild', hair: 0xe8f0ff, top: 0x2a4a7a, bottom: 0x20283a, accent: 0x70d0ff, cloak: 0x243a6a, cloakTrim: 0x70d0ff, paint: '#3a9ae0', iris: 0x50c0ff, weapon: 'staff', sleeve: 'wide', scroll: true, scale: 1.04, inner: 0x16223a }),
};

// ---- enemies: three looks per kind so a camp never looks cloned ----
const vary = (base, ...list) => list.map((v) => ({ ...base, ...v }));
const rogue = { eyes: 'sharp', mouth: 'frown', mask: 'cloth', collar: 'low', boots: true, trim: 0x7a2a30 };
export const ENEMY_LOOKS = {
  grunt: vary({ ...rogue, top: 0x3b3152, bottom: 0x22202e, accent: 0x8a2a34, weapon: 'kunai', iris: 0x903030, pouch: true },
    { hairStyle: 'short', hair: 0x22202a }, { hairStyle: 'spiky', hair: 0x4a3030, headgear: 'bandana', sleeve: 'short' }, { hairStyle: 'ponytail', hair: 0x303848, female: true, top: 0x44304a }),
  archer: vary({ ...rogue, top: 0x2f5d4a, bottom: 0x24302a, accent: 0xb07a30, headgear: 'hood', weapon: 'kunai', vest: 0x3a4430, scroll: true, iris: 0x808020 },
    { hairStyle: 'short', hair: 0x7a3022 }, { hairStyle: 'bob', hair: 0x2a4a30, female: true, top: 0x4a5a30 }),
  brute: vary({ ...rogue, mask: null, top: 0x6e2b2b, bottom: 0x2a2424, accent: 0x2a2020, build: 1.5, sleeve: 'none', armor: true, armorColor: 0x50444a, pauldrons: 'both', weapon: 'club', scale: 1.28, guards: true, scar: true, iris: 0xa05020 },
    { hairStyle: 'bald', hair: 0x111111, beard: 'long', beardColor: 0x201414, skin: 0xd09870 }, { hairStyle: 'topknot', hair: 0x8a2a1a, beard: 'short', paint: '#8a1a1a' }),
  stalker: vary({ ...rogue, top: 0x1e1a2a, bottom: 0x15131e, accent: 0xd8385a, scarf: 0xd8385a, headgear: 'hood', build: 0.9, sleeve: 'none', gloves: 0x14121c, weapon: 'twin', iris: 0xd03050, scale: 0.98 },
    { hairStyle: 'short', hair: 0x101018 }, { hairStyle: 'bob', hair: 0x701830, female: true, headgear: null }),
  ronin: vary({ eyes: 'sharp', mouth: 'line', top: 0x4a4a58, bottom: 0x2a2a34, robe: 0x2e2e3a, accent: 0x9a7a30, sleeve: 'wide', weapon: 'katana', pauldrons: 'left', guards: true, scar: true, iris: 0x606878, scale: 1.08, collar: 'high' },
    { hairStyle: 'topknot', hair: 0x181820, headgear: 'straw', beard: 'short' }, { hairStyle: 'long', hair: 0x8a8a96, headgear: 'bandana' }),
  boss: [{ hairStyle: 'long', hair: 0xe8e8ff, eyes: 'sharp', iris: 0xe02848, mouth: 'frown', mask: 'cloth', maskColor: 0x14101c, top: 0x1d1330, bottom: 0x120c1c, accent: 0x9a1840, armor: true, armorColor: 0x3a2858, pauldrons: 'both', cloak: 0x140c24, cloakTrim: 0xb0102c, cloakOpen: 1.9, weapon: 'darkblade', build: 1.22, scale: 1.55, guards: true, guardColor: 0x3a2858, boots: true, collar: 'high', paint: '#6a1030' }],
  legend: [{ hairStyle: 'wild', hair: 0xf4f4fa, skin: 0xd8d0e4, eyes: 'sharp', iris: 0xffb020, mouth: 'grin', mask: 'oni', paint: '#c01828', top: 0xe8e4ec, bottom: 0x2a1830, accent: 0xc01828, sleeve: 'wide', robe: 0x3a1848, hem: 0xc01828, scarf: 0xc01828, pauldrons: 'both', armorColor: 0x8a1830, weapon: 'club', build: 1.3, scale: 1.75, guards: true, boots: true, beard: 'long', beardColor: 0xf4f4fa, inner: 0x2a0c20 }],
};
