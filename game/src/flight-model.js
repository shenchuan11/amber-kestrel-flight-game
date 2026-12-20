// flight-model.js — how the Kestrel flies: throttle/drag/energy, banked
// turns, stall, flaps and gear drag, fuel burn, wind and wind-shear
// downdraughts, ground roll, touchdown judgement and landing score.

import { RUNWAY } from './missions.js';
import { terrainHeight, overRunway } from './world.js';

export const DEG = Math.PI / 180;
export const KT = 1.94384;      // m/s -> knots
export const FT = 3.28084;      // m -> feet
export const FPM = 196.85;      // m/s -> feet per minute

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createFlight(mission) {
  return {
    x: mission.start.x, y: mission.start.y, z: mission.start.z,
    heading: mission.start.headingDeg * DEG,
    pitch: 0, bank: 0,
    speed: mission.start.speed,
    throttle: 0.72,
    vs: 0,
    fuel: mission.fuel,
    gearDown: false, flaps: 0, braking: false,
    gearVisual: 0, flapsVisual: 0,
    ringIndex: 0, ringsPassed: 0,
    score: 0, time: 0,
    damage: 0, cargo: 100,
    mode: 'flying',           // flying | ground | ended
    stall: false, inShear: false, shearCooldown: 0,
    turbulence: 0, shake: 0,
    touchdown: null, landing: null,
    result: null,
    message: '', messageUntil: 0,
    warnedGear: false,
  };
}

export function stallSpeed(state) {
  return state.flaps > 0 ? 23.5 : 27.5;
}

export function say(state, text, seconds = 3.2) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

/** Advance the aircraft one step. Returns event names for sound/messages. */
export function stepFlight(state, mission, input, dt) {
  const events = [];
  if (state.mode === 'ended') return events;
  state.time += dt;
  const wind = mission.wind;
  const gust = Math.sin(state.time * 1.7) * Math.sin(state.time * 0.63 + 2) * wind.gust;

  // --- controls: pitch and bank ease toward the pilot's input, and the
  // wings self-level gently when the stick is released.
  const pitchTarget = input.pitch * 24 * DEG;
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 3.1);
  if (input.bank !== 0) {
    state.bank = clamp(state.bank + input.bank * 102 * DEG * dt, -62 * DEG, 62 * DEG);
  } else {
    state.bank += (0 - state.bank) * Math.min(1, dt * 1.35);
  }
  state.throttle = clamp(state.throttle + input.throttleRate * dt, 0, 1);
  // Smooth mechanical transitions for landing gear and flaps.
  state.gearVisual += ((state.gearDown ? 1 : 0) - (state.gearVisual ?? 0)) * Math.min(1, dt * 4.2);
  state.flapsVisual += ((state.flaps > 0 ? 1 : 0) - (state.flapsVisual ?? 0)) * Math.min(1, dt * 3.6);

  // --- wind shear: inside a squall cell the headwind collapses (airspeed
  // bleeds away) and a downdraught pushes the aircraft at the ground.
  state.inShear = false;
  let shearSink = 0;
  if (state.shearCooldown > 0) state.shearCooldown -= dt;
  for (const zone of mission.shearZones) {
    const d = Math.hypot(state.x - zone.x, state.z - zone.z);
    if (d < zone.r && state.y < 620 && state.mode === 'flying') {
      state.inShear = true;
      const depth = 1 - d / zone.r;
      state.speed -= zone.strength * (2.2 + depth * 3.4) * dt;
      shearSink = -zone.strength * (3.5 + depth * 5.5);
      state.turbulence = Math.min(1, state.turbulence + dt * 2.5);
      state.cargo = Math.max(0, state.cargo - dt * 0.7 * zone.strength);
      if (state.shearCooldown <= 0) {
        events.push('shear');
        state.shearCooldown = 9;
      }
    }
  }
  if (!state.inShear) state.turbulence = Math.max(0, state.turbulence - dt * 0.7);
  state.shake = state.turbulence * 7 + Math.abs(gust) * 0.8;

  // --- energy: thrust against drag and gravity along the flight path.
  const engineOn = state.fuel > 0;
  if (engineOn && state.mode === 'flying') {
    state.fuel = Math.max(0, state.fuel - (0.035 + state.throttle * 0.155) * dt);
    if (state.fuel === 0) events.push('fuel-empty');
  }
  let drag = 0.00155 * state.speed * state.speed;
  if (state.gearDown) drag += 0.55;
  if (state.flaps > 0) drag += 0.75;
  if (state.braking) drag += 1.9;
  if (state.mode === 'flying') {
    const thrust = engineOn ? state.throttle * 8.6 : 0;
    state.speed += (thrust - drag - Math.sin(state.pitch) * 9.81) * dt;
    state.speed = clamp(state.speed, 8, 96);
  }

  // --- stall: below the wing's speed the nose drops and lift goes away.
  const wasStall = state.stall;
  state.stall = state.mode === 'flying' && state.speed < stallSpeed(state);
  if (state.stall && !wasStall) events.push('stall');
  if (state.stall) state.pitch = Math.max(state.pitch - 26 * DEG * dt, -20 * DEG);

  // --- turn: banked lift turns the aircraft, tighter when slow.
  if (state.mode === 'flying') {
    const turnRate = Math.tan(state.bank) * 9.81 / Math.max(24, state.speed);
    state.heading = wrapAngle(state.heading + turnRate * dt);
  }

  // --- vertical speed from flight path, lift deficit, ground effect and shear sink.
  const liftDeficit = state.stall ? (stallSpeed(state) - state.speed) * 0.55 : 0;
  const flapLift = state.flaps > 0 && state.speed > 24 ? 0.85 : 0;
  const aglNow = Math.max(0, state.y - terrainHeight(state.x, state.z));
  const groundEffect = state.mode === 'flying' && aglNow < 16 && state.speed > 22 && state.vs < 0
    ? (1 - aglNow / 16) * Math.min(1.15, Math.abs(state.vs) * 0.34)
    : 0;
  state.vs = state.mode === 'flying'
    ? Math.sin(state.pitch) * state.speed - liftDeficit + flapLift + shearSink + groundEffect
    : 0;

  // --- move through the world (wind pushes the ground track).
  const groundSpeed = state.speed * Math.cos(state.pitch);
  if (state.mode === 'flying') {
    state.x += (Math.sin(state.heading) * groundSpeed + wind.x + gust) * dt;
    state.z += (Math.cos(state.heading) * groundSpeed + wind.z) * dt;
    state.y += state.vs * dt;
  } else if (state.mode === 'ground') {
    stepGroundRoll(state, input, dt, events);
  }

  // --- rings: fly through the glowing post-ring to collect it.
  const ring = mission.rings[state.ringIndex];
  if (ring && state.mode === 'flying') {
    const d = Math.hypot(state.x - ring.x, state.y - ring.y, state.z - ring.z);
    if (d < ring.r) {
      state.ringIndex += 1;
      state.ringsPassed += 1;
      state.score += 1000;
      events.push('ring');
      say(state, state.ringIndex >= mission.rings.length
        ? 'All rings threaded — bring her home to the strip'
        : `Ring ${state.ringsPassed} of ${mission.rings.length} threaded  +1000`);
    }
  }

  // --- ground contact.
  const groundY = terrainHeight(state.x, state.z);
  if (state.mode === 'flying' && state.y <= groundY + 1.6) {
    touchDown(state, mission, groundY, events);
  }
  if (state.y > 1500) { state.y = 1500; state.pitch = Math.min(state.pitch, 0); }
  return events;
}

function stepGroundRoll(state, input, dt, events) {
  const engineOn = state.fuel > 0;
  if (engineOn) state.fuel = Math.max(0, state.fuel - (0.02 + state.throttle * 0.1) * dt);
  const accel = (engineOn ? state.throttle * 6.5 : 0)
    - 0.0016 * state.speed * state.speed
    - (state.braking ? 5.2 : 0.55);
  state.speed = Math.max(0, state.speed + accel * dt);
  state.heading = wrapAngle(state.heading + input.bank * 0.35 * dt * clamp(state.speed / 18, 0, 1));
  state.bank *= Math.max(0, 1 - dt * 4);
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;
  state.y = terrainHeight(state.x, state.z) + 1.6;
  state.pitch = 0;

  const onStrip = overRunway(state.x, state.z);
  if (!onStrip && state.speed > 17) {
    crash(state, events, 'Ran off the strip at speed and ground-looped in the rough.');
    return;
  }
  // Rotate and fly again (a go-around after an early touchdown).
  if (state.speed > 35 && input.pitch > 0.25) {
    state.mode = 'flying';
    state.pitch = 9 * DEG;
    state.y += 2;
    state.landing = null;
    say(state, 'Airborne again — go around and rejoin the circuit');
    events.push('takeoff');
    return;
  }
  if (state.speed < 2.2 && state.throttle < 0.25) {
    finishOnGround(state, events);
  }
}

function touchDown(state, mission, groundY, events) {
  state.y = groundY + 1.6;
  const onStrip = overRunway(state.x, state.z);
  const sinkFpm = state.vs * FPM;
  state.touchdown = {
    vs: state.vs, speed: state.speed, x: state.x, z: state.z,
    heading: state.heading, gearDown: state.gearDown, onStrip,
  };

  if (!onStrip) {
    if (state.vs > -3.2 && state.speed < 42 && state.gearDown) {
      state.mode = 'ground';
      state.damage = Math.min(100, state.damage + 35);
      say(state, 'Forced landing in a field — the mail is safe, the Kestrel is bent');
      events.push('rough-landing');
    } else {
      crash(state, events, 'Struck the terrain away from the strip.');
    }
    return;
  }
  if (state.vs < -7.5) {
    crash(state, events, `Slammed onto the runway at ${Math.round(-sinkFpm)} ft/min. The gear folded.`);
    return;
  }
  if (!state.gearDown) {
    state.mode = 'ground';
    state.damage = Math.min(100, state.damage + 55);
    state.cargo = Math.max(0, state.cargo - 25);
    say(state, 'BELLY LANDING — gear was up! She slides to a stop, sparking.');
    events.push('belly-landing');
    return;
  }
  state.mode = 'ground';
  state.landing = scoreLanding(state);
  state.score += state.landing.total;
  const quality = state.landing.total > 2400 ? 'Greased it on — barely a chirp from the tyres'
    : state.landing.total > 1700 ? 'Firm, honest touchdown'
    : state.landing.total > 1000 ? 'Heavy arrival, but she is down in one piece'
    : 'That one rattled the mail sacks';
  say(state, `${quality}  ·  landing ${state.landing.total} / 3000`, 4.5);
  events.push('touchdown');
  if (state.ringIndex < mission.rings.length) {
    say(state, 'Down safely — but rings remain. Throttle up, rotate, go again.', 4.5);
  }
}

function finishOnGround(state, events) {
  state.mode = 'ended';
  const ringsDone = state.touchdown && state.landing;
  const stoppedAtField = Math.abs(state.x - RUNWAY.x) < 95
    && state.z > RUNWAY.zNear - 90 && state.z < RUNWAY.zFar + 110;
  if (ringsDone && stoppedAtField) {
    const fuelBonus = Math.round(state.fuel * 9);
    const cargoBonus = Math.round(state.cargo * 6);
    state.score += fuelBonus + cargoBonus;
    state.result = {
      success: true,
      title: 'Mail delivered',
      detail: `Parked on the strip with ${Math.round(state.fuel)}% fuel and the cargo ${Math.round(state.cargo)}% intact.`,
      fuelBonus, cargoBonus,
    };
    events.push('delivered');
  } else {
    state.result = {
      success: false,
      title: 'Sortie incomplete',
      detail: 'The Kestrel stopped before the route was finished. The mail waits another day.',
      fuelBonus: 0, cargoBonus: 0,
    };
    events.push('incomplete');
  }
}

function crash(state, events, detail) {
  state.mode = 'ended';
  state.damage = 100;
  state.cargo = Math.max(0, state.cargo - 60);
  state.result = { success: false, title: 'The Kestrel is down', detail, fuelBonus: 0, cargoBonus: 0 };
  events.push('crash');
}

/** Judge a touchdown the way a check pilot would: sink rate, centreline,
 *  speed, alignment and touchdown zone, 3000 points in all. */
export function scoreLanding(state) {
  const t = state.touchdown;
  const sink = Math.abs(t.vs * FPM);
  const sinkPts = Math.round(clamp(1000 - Math.max(0, sink - 160) * 1.55, 0, 1000));
  const centrePts = Math.round(clamp(800 * (1 - Math.abs(t.x - RUNWAY.x) / (RUNWAY.width / 2)), 0, 800));
  const speedKt = t.speed * KT;
  const speedPts = Math.round(clamp(600 - Math.abs(speedKt - 64) * 17, 0, 600));
  const axisDiff = Math.min(Math.abs(wrapAngle(t.heading)), Math.abs(wrapAngle(t.heading - Math.PI)));
  const alignPts = Math.round(clamp(400 * (1 - axisDiff / (22 * DEG)), 0, 400));
  const northbound = Math.abs(wrapAngle(t.heading)) < Math.PI / 2;
  const fromThreshold = northbound ? t.z - RUNWAY.zNear : RUNWAY.zFar - t.z;
  const zonePts = Math.round(clamp(200 - Math.abs(fromThreshold - 190) * 0.55, 0, 200));
  return {
    total: sinkPts + centrePts + speedPts + alignPts + zonePts,
    sinkPts, centrePts, speedPts, alignPts, zonePts,
    sinkFpm: Math.round(t.vs * FPM), speedKt: Math.round(speedKt),
    centreOffset: Math.round(Math.abs(t.x - RUNWAY.x)),
  };
}

export function gradeFor(score, mission) {
  const max = mission.rings.length * 1000 + 3000 + 900 + 600;
  const pct = score / max;
  if (pct > 0.88) return 'S — Postmaster';
  if (pct > 0.76) return 'A — Valley ace';
  if (pct > 0.62) return 'B — Steady hand';
  if (pct > 0.45) return 'C — Mail still moved';
  return 'D — Back to the circuit';
}
