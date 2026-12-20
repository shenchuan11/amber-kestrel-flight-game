// main.js — Amber Kestrel game shell: mission select, the flight loop,
// particles, event sounds and messages, pause, the sortie debrief with
// landing-score breakdown, and deterministic ?shot= scenes for screenshots.

import { MISSIONS } from './missions.js';
import { buildWorld } from './world.js';
import { createFlight, stepFlight, say, gradeFor, scoreLanding, DEG } from './flight-model.js';
import { drawScene, makeView, project } from './render-scene.js';
import { drawHud } from './instruments.js';
import { createInput } from './input.js';
import { KestrelAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const menuEl = document.getElementById('menu');
const pauseEl = document.getElementById('pause');
const debriefEl = document.getElementById('debrief');
const toastEl = document.getElementById('toast');

const audio = new KestrelAudio();
let missionIndex = 0;
let mission = MISSIONS[0];
let world = buildWorld(mission);
let state = createFlight(mission);
let camera = 'chase';
let screen = 'menu';          // menu | flying | paused | debrief
let frozenShot = false;
let endedAt = 0;
let particles = [];
let toastUntil = 0;

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function bestScore(id) {
  try { return Number(localStorage.getItem(`amber-kestrel-best-${id}`)) || 0; }
  catch { return 0; }
}
function saveBest(id, score) {
  try {
    if (score > bestScore(id)) localStorage.setItem(`amber-kestrel-best-${id}`, String(score));
  } catch { /* private mode: scores simply do not persist */ }
}

function buildMissionCards() {
  const list = document.getElementById('mission-list');
  list.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const card = document.createElement('button');
    card.className = 'mission' + (i === missionIndex ? ' selected' : '');
    const best = bestScore(m.id);
    card.innerHTML = `<h3>${m.name}</h3><p>${m.brief}</p>`
      + `<p class="goal">◎ ${m.goal}</p>`
      + (best ? `<p class="best">Best score ${best}</p>` : '<p class="best">Not flown yet</p>');
    card.addEventListener('click', () => selectMission(i));
    list.appendChild(card);
  });
}

function selectMission(i) {
  missionIndex = i;
  mission = MISSIONS[i];
  world = buildWorld(mission);
  state = createFlight(mission);
  particles = [];
  buildMissionCards();
}

function startSortie() {
  audio.start();
  selectMission(missionIndex);
  screen = 'flying';
  menuEl.classList.add('hidden');
  pauseEl.classList.add('hidden');
  debriefEl.classList.add('hidden');
  say(state, `${mission.name} — ${mission.goal}`, 4.2);
}

function backToHangar() {
  screen = 'menu';
  selectMission(missionIndex);
  menuEl.classList.remove('hidden');
  pauseEl.classList.add('hidden');
  debriefEl.classList.add('hidden');
}

function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.remove('hidden');
  toastUntil = performance.now() + 2200;
}

const input = createInput(canvas, {
  toggleGear() {
    if (screen !== 'flying' || state.mode === 'ended') return;
    state.gearDown = !state.gearDown;
    audio.gearClunk();
    say(state, state.gearDown ? 'Gear down — three greens' : 'Gear up', 1.8);
  },
  toggleFlaps() {
    if (screen !== 'flying' || state.mode === 'ended') return;
    state.flaps = state.flaps > 0 ? 0 : 1;
    audio.gearClunk();
    say(state, state.flaps ? 'Flaps down — slower, draggier, kinder stall' : 'Flaps up', 1.8);
  },
  toggleCamera() {
    camera = camera === 'chase' ? 'cockpit' : 'chase';
    showToast(camera === 'cockpit' ? 'Cockpit view' : 'Chase view');
  },
  togglePause() {
    if (screen === 'flying') {
      screen = 'paused';
      pauseEl.classList.remove('hidden');
    } else if (screen === 'paused') {
      screen = 'flying';
      pauseEl.classList.add('hidden');
    }
  },
  restart() {
    if (screen === 'flying' || screen === 'paused' || screen === 'debrief') startSortie();
  },
  toggleMute() {
    showToast(audio.toggleMute() ? 'Sound off' : 'Sound on');
  },
  nudgeThrottle(delta) {
    if (screen === 'flying') {
      state.throttle = Math.max(0, Math.min(1, state.throttle + delta));
    }
  },
  note(text) { showToast(text); },
  confirm() {
    if (screen === 'menu' || screen === 'debrief') startSortie();
  },
});

document.getElementById('start-button').addEventListener('click', startSortie);
document.getElementById('resume-button').addEventListener('click', () => input && actionsResume());
document.getElementById('pause-restart-button').addEventListener('click', startSortie);
document.getElementById('pause-menu-button').addEventListener('click', backToHangar);
document.getElementById('again-button').addEventListener('click', startSortie);
document.getElementById('debrief-menu-button').addEventListener('click', backToHangar);
document.getElementById('next-button').addEventListener('click', () => {
  missionIndex = (missionIndex + 1) % MISSIONS.length;
  startSortie();
});
function actionsResume() {
  screen = 'flying';
  pauseEl.classList.add('hidden');
}

function spawnParticles(x, y, z, count, colour, speed, life, size, up = 2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: Math.random() * up,
      vz: Math.sin(a) * speed * Math.random(),
      life: life * (0.5 + Math.random() * 0.8),
      maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      colour,
    });
  }
}

function handleFlightEvents(events) {
  for (const event of events) {
    if (event === 'ring') {
      audio.ringChime();
      const ring = mission.rings[state.ringIndex - 1];
      if (ring) spawnParticles(ring.x, ring.y, ring.z, 42, '#ffc93c', 16, 1.1, 3.2, 5);
    } else if (event === 'shear') {
      audio.warningHorn();
      say(state, 'Wind shear! Headwind collapsing — full power, hold her level', 3.6);
    } else if (event === 'stall') {
      audio.warningHorn();
    } else if (event === 'fuel-empty') {
      say(state, 'Tanks dry. She glides well — pick the strip and commit', 4);
    } else if (event === 'touchdown') {
      audio.touchdownChirp();
      spawnParticles(state.x, state.y, state.z, 30, '#e8e2d2', 7, 0.9, 4, 3);
    } else if (event === 'belly-landing' || event === 'rough-landing') {
      audio.crashCrunch();
      spawnParticles(state.x, state.y, state.z, 46, '#ffb02e', 11, 1.2, 4, 5);
    } else if (event === 'crash') {
      audio.crashCrunch();
      spawnParticles(state.x, state.y + 2, state.z, 90, '#ff7a2f', 17, 1.8, 6, 9);
      spawnParticles(state.x, state.y + 2, state.z, 50, '#3a3f45', 10, 2.4, 8, 7);
    } else if (event === 'delivered') {
      const timeBonus = Math.max(0, Math.round((mission.parSeconds - state.time) * 4));
      state.timeBonus = timeBonus;
      state.score += timeBonus;
      audio.deliveredFanfare();
    }
    if (state.mode === 'ended' && !endedAt) endedAt = performance.now();
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy += 1.6 * dt;
  }
  particles = particles.filter((p) => p.life > 0);
  // Exhaust puffs at high power.
  if (screen === 'flying' && state.mode === 'flying' && state.throttle > 0.82 && Math.random() < 0.5) {
    spawnParticles(state.x, state.y - 1, state.z - 6, 1, 'rgba(230,230,230,0.8)', 1.5, 0.7, 2.6, 0.5);
  }
}

function drawParticles(view) {
  for (const p of particles) {
    const point = project(view, state, p.x, p.y, p.z);
    if (!point) continue;
    ctx.globalAlpha = Math.max(0, Math.min(0.9, p.life / p.maxLife));
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(point.x, point.y, Math.max(1.2, point.scale * p.size * 0.32), 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function showDebrief() {
  screen = 'debrief';
  saveBest(mission.id, state.score);
  buildMissionCards();
  const result = state.result || { success: false, title: 'Sortie over', detail: '' };
  document.getElementById('debrief-title').textContent = result.title;
  document.getElementById('debrief-detail').textContent = result.detail;
  const rows = [];
  rows.push([`Post-rings threaded (${state.ringsPassed}/${mission.rings.length})`, state.ringsPassed * 1000]);
  if (state.landing) {
    const l = state.landing;
    rows.push([`Landing — sink rate ${l.sinkFpm} fpm`, l.sinkPts]);
    rows.push([`Landing — centreline (${l.centreOffset} m off)`, l.centrePts]);
    rows.push([`Landing — touchdown speed ${l.speedKt} kt`, l.speedPts]);
    rows.push([`Landing — runway alignment`, l.alignPts]);
    rows.push([`Landing — touchdown zone`, l.zonePts]);
  }
  if (result.fuelBonus) rows.push([`Fuel remaining bonus (${Math.round(state.fuel)}%)`, result.fuelBonus]);
  if (result.cargoBonus) rows.push([`Mail intact bonus (${Math.round(state.cargo)}%)`, result.cargoBonus]);
  if (state.timeBonus) rows.push(['Beat the par time', state.timeBonus]);
  const table = document.getElementById('debrief-table');
  table.innerHTML = rows
    .map(([label, value]) => `<tr><td>${label}</td><td>${value}</td></tr>`)
    .join('')
    + `<tr class="total"><td>Total score</td><td>${state.score}</td></tr>`;
  document.getElementById('debrief-grade').textContent = result.success
    ? `Grade ${gradeFor(state.score, mission)}`
    : 'The valley post office believes in second chances.';
  debriefEl.classList.remove('hidden');
}

function drawFrame(now) {
  const view = makeView(window.innerWidth, window.innerHeight, state, screen === 'debrief' ? 0.34 : 0.5);
  const cam = state.mode === 'ended' && state.result && !state.result.success && state.damage >= 100
    ? 'none' : camera;
  drawScene(ctx, view, state, mission, world, cam, now / 1000);
  drawParticles(view);
  if (screen === 'flying' || screen === 'paused') drawHud(ctx, view, state, mission, camera, now / 1000);
  if (toastUntil && now > toastUntil) {
    toastEl.classList.add('hidden');
    toastUntil = 0;
  }
}

let lastTime = performance.now();
function gameLoop(now) {
  const dt = Math.min(0.033, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;

  if (screen === 'menu') {
    // Attract mode: the Kestrel cruises over the valley behind the menu.
    state.heading = 12 * DEG + Math.sin(now / 5200) * 0.16;
    state.bank = Math.cos(now / 5200) * 0.18;
    state.x += Math.sin(state.heading) * 14 * dt;
    state.z += Math.cos(state.heading) * 14 * dt;
    if (state.z > 900) { state.z = -2900; state.x = -350; }
  } else if (screen === 'flying' && !frozenShot) {
    const sample = input.sample();
    state.braking = sample.braking;
    const steps = 2;
    for (let i = 0; i < steps; i++) {
      handleFlightEvents(stepFlight(state, mission, sample, dt / steps));
    }
    if (state.stall || state.inShear) audio.warningHorn();
    updateParticles(dt);
    if (state.mode === 'ended' && endedAt && now - endedAt > 1500) {
      endedAt = 0;
      showDebrief();
    }
  }
  audio.update(state, screen === 'flying' && state.mode !== 'ended');
  drawFrame(now);
  requestAnimationFrame(gameLoop);
}

/** Deterministic scenes for the submission screenshots (?shot=cover etc).
 *  These are the game's own renderer and HUD, posed mid-sortie. */
function setupShotScene(name) {
  frozenShot = true;
  screen = 'flying';
  menuEl.classList.add('hidden');
  const pose = (missionIdx, fields) => {
    missionIndex = missionIdx;
    mission = MISSIONS[missionIdx];
    world = buildWorld(mission);
    state = Object.assign(createFlight(mission), fields);
    state.messageUntil = 99999;
  };
  if (name === 'cover') {
    pose(0, {
      x: -420, y: 312, z: -2380, heading: 13 * DEG, bank: -10 * DEG, pitch: 1.5 * DEG,
      speed: 56, throttle: 0.74, fuel: 94, time: 38, score: 0, vs: 1.2,
      message: 'Thread the golden post-ring — then bring the mail home',
    });
  } else if (name === 'approach') {
    pose(1, {
      x: -72, y: 64, z: -640, heading: 6 * DEG, bank: 4 * DEG, pitch: -3.2 * DEG,
      speed: 33, throttle: 0.36, fuel: 52, time: 284, score: 6000,
      ringIndex: 6, ringsPassed: 6, gearDown: true, gearVisual: 1, flaps: 1, flapsVisual: 1, vs: -2.4,
      message: 'Finals: gear down, flaps out, 64 kt — two white, two red',
    });
  } else if (name === 'storm') {
    pose(1, {
      x: 720, y: 332, z: -1560, heading: 24 * DEG, bank: 21 * DEG, pitch: 2 * DEG,
      speed: 42, throttle: 1, fuel: 61, time: 168, score: 1000,
      ringIndex: 1, ringsPassed: 1, inShear: true, turbulence: 0.85, shake: 5, vs: -3.8,
      message: 'Wind shear in the squall — full power, hold her level',
    });
  } else if (name === 'debrief') {
    pose(0, {
      x: 0, y: 1.6, z: 430, heading: 0, bank: 0, pitch: 0,
      speed: 0, throttle: 0, fuel: 63, time: 196, score: 0,
      ringIndex: 4, ringsPassed: 4, gearDown: true, gearVisual: 1, flaps: 1, flapsVisual: 1, mode: 'ended',
      message: '',
    });
    state.touchdown = {
      vs: -1.15, speed: 32.5, x: 3, z: 205, heading: 1.5 * DEG,
      gearDown: true, onStrip: true,
    };
    state.landing = scoreLanding(state);
    state.result = {
      success: true, title: 'Mail delivered',
      detail: 'Parked on the strip with 63% fuel and the cargo 97% intact.',
      fuelBonus: 567, cargoBonus: 582,
    };
    state.cargo = 97;
    state.timeBonus = 56;
    state.score = 4000 + state.landing.total + 567 + 582 + 56;
    drawFrame(performance.now());
    showDebrief();
    drawFrame(performance.now());
    return;
  }
  drawFrame(performance.now());
}

buildMissionCards();
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) setupShotScene(shotName);
requestAnimationFrame(gameLoop);
