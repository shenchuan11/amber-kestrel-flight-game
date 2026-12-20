// world.js — the valley the Kestrel flies over: rolling terrain height,
// patchwork fields, a river and lake, snow-capped ridge mountains, pine
// woods, farm buildings, the airfield, clouds and squall cells.
// Everything is generated from a seed; no image assets anywhere.

import { RUNWAY } from './missions.js';

export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Ground height in metres. Flat at the airfield, rolling hills beyond,
 *  rising toward the ridge line that rings the valley. */
export function terrainHeight(x, z) {
  const distField = Math.hypot(x - RUNWAY.x, z - 360);
  const open = smooth(750, 2300, distField);
  let h = 0;
  h += Math.sin(x * 0.00042 + 1.7) * Math.cos(z * 0.00036 - 0.6) * 62;
  h += Math.sin(x * 0.0011 - z * 0.0007) * 26;
  h += Math.cos((x + z) * 0.00055) * 34;
  h = Math.max(-6, h);
  const rim = smooth(3400, 6200, Math.hypot(x, z + 300)) * 260;
  return h * open + rim * open;
}

export function riverXAt(z) {
  return -1750 + Math.sin(z * 0.00045) * 420 + Math.sin(z * 0.0013) * 120;
}

export function inLake(x, z, pad = 0) {
  const lx = (x - 2250) / (760 + pad);
  const lz = (z + 500) / (500 + pad);
  return lx * lx + lz * lz <= 1;
}

export function buildWorld(mission) {
  const rand = seededRandom(mission.seed * 7919 + 13);
  const mountains = [];
  for (let i = 0; i < 90; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 3600 + rand() * 3400;
    const x = Math.sin(angle) * dist;
    const z = Math.cos(angle) * dist - 300;
    if (Math.abs(x) < 1500 && z > -4200 && z < 2600) continue; // keep the route clear
    mountains.push({
      x, z,
      height: 320 + rand() * 460,
      base: 650 + rand() * 850,
      lean: (rand() - 0.5) * 0.35,
      tone: rand(),
    });
  }
  // A nearer ridge shoulder east and west so the valley reads at a glance.
  for (let i = 0; i < 26; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    mountains.push({
      x: side * (3050 + rand() * 900),
      z: -3400 + rand() * 6800,
      height: 240 + rand() * 340,
      base: 700 + rand() * 700,
      lean: (rand() - 0.5) * 0.3,
      tone: rand(),
    });
  }

  const trees = [];
  for (let i = 0; i < 820; i++) {
    const x = (rand() - 0.5) * 7600;
    const z = -4200 + rand() * 7600;
    if (Math.abs(x - RUNWAY.x) < 150 && z > -700 && z < 1500) continue;
    if (Math.abs(x - riverXAt(z)) < 110) continue;
    if (inLake(x, z, 85)) continue;
    trees.push({ x, z, size: 9 + rand() * 14, tone: rand() });
  }

  const clouds = [];
  for (let i = 0; i < 70; i++) {
    clouds.push({
      x: (rand() - 0.5) * 11000,
      y: 620 + rand() * 520,
      z: -5200 + rand() * 10400,
      size: 190 + rand() * 340,
      puffs: 4 + Math.floor(rand() * 4),
      tone: rand(),
    });
  }

  const buildings = [
    { x: 150, z: 300, w: 64, d: 40, h: 17, kind: 'hangar', roof: '#8a4b3a', wall: '#cbb9a0' },
    { x: 165, z: 430, w: 46, d: 34, h: 14, kind: 'hangar', roof: '#5d6e7a', wall: '#b7c0c4' },
    { x: 120, z: 540, w: 22, d: 22, h: 34, kind: 'tower', roof: '#33414f', wall: '#d8d2c4' },
    { x: -210, z: 180, w: 30, d: 22, h: 11, kind: 'barn', roof: '#9c3f31', wall: '#e3d7bd' },
    { x: 620, z: -900, w: 34, d: 24, h: 12, kind: 'barn', roof: '#7a4a35', wall: '#e8dfc8' },
    { x: -820, z: 980, w: 30, d: 22, h: 11, kind: 'barn', roof: '#8a4b3a', wall: '#ddd2ba' },
    { x: 980, z: 1500, w: 38, d: 26, h: 13, kind: 'barn', roof: '#6e5640', wall: '#e3d7bd' },
    { x: -1250, z: -1400, w: 32, d: 24, h: 12, kind: 'barn', roof: '#9c3f31', wall: '#e8dfc8' },
  ];

  const stars = [];
  for (let i = 0; i < 260; i++) stars.push({ x: rand(), y: rand() * 0.55, r: 0.6 + rand() * 1.5, tw: rand() * 6.28 });

  return { mountains, trees, clouds, buildings, stars, seed: mission.seed };
}

/** True when (x,z) is over the paved strip itself. */
export function overRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 && z >= RUNWAY.zNear - 10 && z <= RUNWAY.zFar + 10;
}
