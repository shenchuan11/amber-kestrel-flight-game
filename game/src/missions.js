// missions.js — the three courier sorties of Amber Kestrel: Valley Post Run.
// Each mission is a route of glowing post-rings over the valley, weather that
// changes how the sortie must be flown, and a scored landing back at the strip.

export const RUNWAY = {
  x: 0,            // centreline, metres east of the valley origin
  zNear: 0,        // threshold of runway 36 (land heading north)
  zFar: 720,       // threshold of runway 18 (land heading south)
  width: 46,
  elevation: 0,
};

export const MISSIONS = [
  {
    id: 'morning-post',
    name: '1 · Morning Post',
    brief: 'Four post-rings over the patchwork valley, then land on runway 36. Gentle breeze, full tanks — learn the Kestrel.',
    goal: 'Thread 4 rings, land gently',
    start: { x: -350, y: 330, z: -2900, headingDeg: 8, speed: 56 },
    fuel: 100,
    wind: { x: 2.5, z: -1.5, gust: 0.6 },
    parSeconds: 210,
    seed: 11,
    theme: {
      skyTop: '#2e6fd8', skyMid: '#7db8ee', skyLow: '#dcefff',
      sun: '#fff3c4', sunX: 0.78, sunY: 0.16, night: 0,
      fieldPalette: ['#7fae4c', '#93bd55', '#c9b458', '#6d9c46', '#a8c46a', '#d8c26a'],
      hill: '#5d8a4a', mountain: '#7d92a6', snow: '#f4f8ff',
    },
    rings: [
      { x: 0, y: 300, z: -1650, r: 62 },
      { x: 1050, y: 350, z: -250, r: 62 },
      { x: 250, y: 320, z: 1250, r: 62 },
      { x: -1050, y: 250, z: 150, r: 62 },
    ],
    shearZones: [],
  },
  {
    id: 'squall-ridge',
    name: '2 · Squall over the Ridge',
    brief: 'Six rings at dusk. Two rain squalls sit on the route: inside one the headwind dies and the air sinks — add power early or go around.',
    goal: 'Thread 6 rings through wind shear, land at dusk',
    start: { x: 500, y: 380, z: -3100, headingDeg: -6, speed: 58 },
    fuel: 82,
    wind: { x: -5, z: -3, gust: 1.8 },
    parSeconds: 300,
    seed: 47,
    theme: {
      skyTop: '#3a3f7d', skyMid: '#b85c7a', skyLow: '#ffb36b',
      sun: '#ffd9a0', sunX: 0.16, sunY: 0.34, night: 0.25,
      fieldPalette: ['#6f8f4a', '#7d9a50', '#b3924e', '#5f7f42', '#93a55c', '#c2a15a'],
      hill: '#4f6e46', mountain: '#5d6078', snow: '#ffe9d6',
    },
    rings: [
      { x: 150, y: 340, z: -1800, r: 56 },
      { x: 1250, y: 300, z: -700, r: 56 },
      { x: 1450, y: 430, z: 650, r: 56 },
      { x: 350, y: 380, z: 1550, r: 56 },
      { x: -950, y: 300, z: 900, r: 56 },
      { x: -850, y: 230, z: -650, r: 56 },
    ],
    shearZones: [
      { x: 1250, z: -150, r: 520, strength: 1.0 },
      { x: -500, z: -1500, r: 560, strength: 1.25 },
    ],
  },
  {
    id: 'night-mail',
    name: '3 · Night Mail, Low Tanks',
    brief: 'Seven rings by moonlight on 46% fuel. The strip lights and the PAPI are your friends; every litre you waste is a litre you land without.',
    goal: 'Thread 7 rings at night, land on fumes',
    start: { x: -700, y: 420, z: -3200, headingDeg: 14, speed: 57 },
    fuel: 46,
    wind: { x: 4, z: 2, gust: 1.2 },
    parSeconds: 330,
    seed: 93,
    theme: {
      skyTop: '#060d2b', skyMid: '#12275c', skyLow: '#274b7a',
      sun: '#e8efff', sunX: 0.82, sunY: 0.14, night: 1,
      fieldPalette: ['#27452e', '#2e5234', '#4a4a2c', '#23402c', '#35583a', '#55502e'],
      hill: '#1e3a2c', mountain: '#2c3a55', snow: '#cfe0ff',
    },
    rings: [
      { x: -150, y: 380, z: -1900, r: 54 },
      { x: 950, y: 320, z: -1050, r: 54 },
      { x: 1500, y: 460, z: 250, r: 54 },
      { x: 700, y: 360, z: 1450, r: 54 },
      { x: -650, y: 420, z: 1350, r: 54 },
      { x: -1350, y: 300, z: 100, r: 54 },
      { x: -650, y: 210, z: -1150, r: 54 },
    ],
    shearZones: [
      { x: 900, z: 900, r: 500, strength: 0.9 },
    ],
  },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}
