// Map layout. North is +z, east is -x. The world spans -HALF..HALF on both axes.
export const HALF = 240;
export const WATER_Y = 0;
export const VILLAGE = { x: 0, z: 0, r: 58, h: 3 };
export const riverX = (z) => 82 + Math.sin(z * 0.022) * 18 + Math.sin(z * 0.057) * 6;
export const BRIDGES = [-6, 118];           // z positions
export const CAMPS = {
  forest:   { x: -125, z: 20,   r: 19, h: 4,  name: 'Forest Camp' },
  river:    { x: 140,  z: 40,   r: 19, h: 3,  name: 'Riverside Camp' },
  mountain: { x: -90,  z: -140, r: 20, h: 14, name: 'Mountain Camp' },
  fortress: { x: 110,  z: 160,  r: 26, h: 10, name: 'Shadow Fortress' },
};
// Each cave: centre, radius and the direction its mouth faces.
export const CAVES = [
  { id: 'moss',  x: -175, z: 125,  r: 11, h: 6,  mouth: Math.PI * 0.75, name: 'Mossfang Cave' },
  { id: 'frost', x: 60,   z: -185, r: 11, h: 12, mouth: 0,              name: 'Frostecho Cave' },
];
export const TRAINING = { x: -34, z: -30 };
