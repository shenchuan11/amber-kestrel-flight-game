// render-scene.js — the pseudo-3D valley renderer: perspective projection,
// atmospheric sky and sun, patchwork fields with horizon haze, river and
// shoreline lake, ridge mountains, pine woods, the airfield and its lit
// runway, post-rings, dramatic squall cells, and the Kestrel herself in
// chase view (or her nose in cockpit view).

import { RUNWAY } from './missions.js';
import { terrainHeight, riverXAt, hash2 } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shade(hex, f) {
  const [r, g, b] = parseHex(hex);
  return `rgb(${clamp(Math.round(r * f), 0, 255)},${clamp(Math.round(g * f), 0, 255)},${clamp(Math.round(b * f), 0, 255)})`;
}

function mixHex(hexA, hexB, t, shadeA = 1) {
  const k = clamp(t, 0, 1);
  const [ar, ag, ab] = parseHex(hexA);
  const [br, bg, bb] = parseHex(hexB);
  const r = clamp(Math.round(ar * shadeA * (1 - k) + br * k), 0, 255);
  const g = clamp(Math.round(ag * shadeA * (1 - k) + bg * k), 0, 255);
  const b = clamp(Math.round(ab * shadeA * (1 - k) + bb * k), 0, 255);
  return `rgb(${r},${g},${b})`;
}

export function makeView(w, h, state, cxRatio = 0.5) {
  const speedRatio = clamp(((state.speed || 50) - 30) / 66, 0, 1);
  const focal = h * (1.06 - speedRatio * 0.055);
  return {
    w, h, cx: w * cxRatio, cy: h * 0.46, focal,
    horizonY: h * 0.46 + Math.tan(state.pitch) * focal * 0.92,
    // Chase camera: behind and above the aircraft, so the strip and the
    // ground below stay in frame on approach and during the roll-out.
    camX: state.x - Math.sin(state.heading) * 26,
    camY: state.y + 7,
    camZ: state.z - Math.cos(state.heading) * 26,
  };
}

/** Project a world point into screen space (before bank roll is applied). */
export function project(view, state, x, y, z) {
  const dx = x - view.camX;
  const dz = z - view.camZ;
  const cos = Math.cos(state.heading);
  const sin = Math.sin(state.heading);
  const right = dx * cos - dz * sin;
  const depth = dx * sin + dz * cos;
  if (depth < 7) return null;
  return {
    x: view.cx + (right / depth) * view.focal,
    y: view.horizonY - ((y - view.camY) / depth) * view.focal,
    depth,
    scale: view.focal / depth,
  };
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function groundQuad(ctx, view, state, x0, z0, x1, z1, fill, lift = 0) {
  poly(ctx, [
    project(view, state, x0, terrainHeight(x0, z0) + lift, z0),
    project(view, state, x1, terrainHeight(x1, z0) + lift, z0),
    project(view, state, x1, terrainHeight(x1, z1) + lift, z1),
    project(view, state, x0, terrainHeight(x0, z1) + lift, z1),
  ], fill);
}

export function drawScene(ctx, view, state, mission, world, camera, time) {
  const theme = mission.theme;
  drawSky(ctx, view, state, theme, world, time);

  ctx.save();
  const shakeX = state.shake ? Math.sin(time * 47) * state.shake : 0;
  const shakeY = state.shake ? Math.cos(time * 53) * state.shake * 0.7 : 0;
  ctx.translate(view.cx + shakeX, view.cy + shakeY);
  ctx.rotate(-state.bank * 0.86);
  ctx.translate(-view.cx, -view.cy);

  // Valley floor base softened with horizon haze, so no seam ever shows.
  const floorGrad = ctx.createLinearGradient(0, view.horizonY, 0, view.horizonY + view.h * 0.9);
  floorGrad.addColorStop(0, mixHex(theme.fieldPalette[3], theme.skyLow, 0.52, 0.96));
  floorGrad.addColorStop(0.28, mixHex(theme.fieldPalette[3], theme.skyLow, 0.22, 0.94));
  floorGrad.addColorStop(1, shade(theme.fieldPalette[3], 0.9));
  ctx.fillStyle = floorGrad;
  ctx.fillRect(-view.w, view.horizonY, view.w * 3, view.h * 2.2);

  drawPatchworkFields(ctx, view, state, theme);
  drawRiverAndLake(ctx, view, state, theme, time);
  drawRoads(ctx, view, state, theme);
  drawAirfield(ctx, view, state, theme, time);
  drawMountainsTreesBuildings(ctx, view, state, theme, world);
  drawHorizonHaze(ctx, view, theme);
  drawSquallCells(ctx, view, state, mission, time);
  drawRings(ctx, view, state, mission, time);
  drawClouds(ctx, view, state, theme, world, time);
  drawAircraftShadow(ctx, view, state);
  ctx.restore();

  // Subtle screen-edge wind streaks during high speed or wind shear.
  if (state.inShear || (state.mode === 'flying' && state.speed > 68)) {
    drawSpeedStreaks(ctx, view, state, time);
  }

  if (camera === 'cockpit') drawCockpitNose(ctx, view, state, time);
  else if (camera !== 'none') drawKestrelChaseView(ctx, view, state, time);
}

function drawSky(ctx, view, state, theme, world, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.horizonY + view.h * 0.14);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.52, theme.skyMid);
  grad.addColorStop(0.88, theme.skyLow);
  grad.addColorStop(1, mixHex(theme.skyLow, theme.sun, theme.night > 0.4 ? 0.08 : 0.28));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);

  // Stars at night.
  if (theme.night > 0.4) {
    ctx.fillStyle = '#ffffff';
    for (const star of world.stars) {
      ctx.globalAlpha = 0.28 + 0.65 * Math.abs(Math.sin(time * 0.8 + star.tw));
      ctx.beginPath();
      ctx.arc(star.x * view.w, star.y * view.h, star.r, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Soft high-altitude cirrus wisps for atmosphere.
  ctx.save();
  const [cr, cg, cb] = theme.night > 0.4
    ? [130, 165, 220]
    : theme.night > 0.15
      ? [255, 210, 185]
      : [255, 255, 255];
  const baseAlpha = theme.night > 0.4 ? 0.09 : theme.night > 0.15 ? 0.22 : 0.24;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 270 + time * (3 + i * 0.4)) % (view.w + 460)) - 230;
    const cy = view.h * (0.08 + (i % 3) * 0.075);
    const rx = 160 + (i % 3) * 55;
    const ry = 13 + (i % 2) * 5;
    const wg = ctx.createRadialGradient(cx, cy, ry * 0.2, cx, cy, rx);
    wg.addColorStop(0, `rgba(${cr},${cg},${cb},${baseAlpha})`);
    wg.addColorStop(0.55, `rgba(${cr},${cg},${cb},${(baseAlpha * 0.45).toFixed(3)})`);
    wg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.04 + (i % 2) * 0.07, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();

  // Sun (or moon) with layered bloom halo.
  const sx = theme.sunX * view.w;
  const sy = theme.sunY * view.h;
  const outer = ctx.createRadialGradient(sx, sy, 6, sx, sy, view.h * 0.46);
  if (theme.night > 0.4) {
    outer.addColorStop(0, 'rgba(232,240,255,0.95)');
    outer.addColorStop(0.14, 'rgba(175,205,250,0.34)');
    outer.addColorStop(0.45, 'rgba(120,160,220,0.10)');
    outer.addColorStop(1, 'rgba(100,140,210,0)');
  } else {
    outer.addColorStop(0, theme.sun);
    outer.addColorStop(0.12, 'rgba(255,238,185,0.72)');
    outer.addColorStop(0.38, theme.night > 0.15 ? 'rgba(255,175,115,0.28)' : 'rgba(255,235,175,0.26)');
    outer.addColorStop(1, 'rgba(255,230,180,0)');
  }
  ctx.fillStyle = outer;
  ctx.fillRect(sx - view.h * 0.48, sy - view.h * 0.48, view.h * 0.96, view.h * 0.96);

  ctx.fillStyle = theme.sun;
  ctx.beginPath();
  ctx.arc(sx, sy, theme.night > 0.4 ? 22 : 28, 0, 6.29);
  ctx.fill();
  if (theme.night > 0.4) {
    ctx.fillStyle = 'rgba(145,165,205,0.45)';
    ctx.beginPath(); ctx.arc(sx - 7, sy - 4, 4.8, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 8, sy + 7, 3.4, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 2, sy - 10, 2.4, 0, 6.29); ctx.fill();
  }
  void state;
}

function drawHorizonHaze(ctx, view, theme) {
  const hazeTop = view.horizonY - view.h * 0.03;
  const hazeH = view.h * 0.16;
  const grad = ctx.createLinearGradient(0, hazeTop, 0, hazeTop + hazeH);
  const [r, g, b] = parseHex(theme.skyLow);
  grad.addColorStop(0, `rgba(${r},${g},${b},${theme.night > 0.4 ? 0.34 : 0.46})`);
  grad.addColorStop(0.35, `rgba(${r},${g},${b},${theme.night > 0.4 ? 0.18 : 0.28})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(-view.w, hazeTop, view.w * 3, hazeH);
}

function drawPatchworkFields(ctx, view, state, theme) {
  const cell = 430;
  const range = 4900;
  const gx0 = Math.floor((state.x - range) / cell);
  const gx1 = Math.floor((state.x + range) / cell);
  const gz0 = Math.floor((state.z - range) / cell);
  const gz1 = Math.floor((state.z + range) / cell);
  const cells = [];
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const cx = (gx + 0.5) * cell;
      const cz = (gz + 0.5) * cell;
      const centre = project(view, state, cx, terrainHeight(cx, cz), cz);
      if (!centre || centre.depth > range) continue;
      if (centre.x < -view.w * 0.7 || centre.x > view.w * 1.7) continue;
      cells.push({ gx, gz, depth: centre.depth });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const { gx, gz, depth } of cells) {
    const x0 = gx * cell;
    const z0 = gz * cell;
    const pick = Math.floor(hash2(gx, gz) * theme.fieldPalette.length);
    const tone = 0.88 + hash2(gz * 3, gx * 7) * 0.26;
    let baseHex = theme.fieldPalette[pick];
    // The airfield meadow is mown grass, not a crop field.
    if (Math.abs(x0 + cell / 2 - RUNWAY.x) < 620 && z0 > -1150 && z0 < 1850) {
      baseHex = theme.fieldPalette[0];
    }
    const haze = clamp((depth - 1400) / 4200, 0, 0.56);
    const colour = mixHex(baseHex, theme.skyLow, haze, tone);
    groundQuad(ctx, view, state, x0, z0, x0 + cell, z0 + cell, colour);
    if (depth < 2400) {
      const edgeAlpha = clamp(0.28 * (1 - depth / 2400), 0.04, 0.28);
      ctx.strokeStyle = `rgba(36,54,28,${edgeAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 780 / depth);
      const a = project(view, state, x0, terrainHeight(x0, z0) + 0.4, z0);
      const b = project(view, state, x0 + cell, terrainHeight(x0 + cell, z0) + 0.4, z0);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      // Subtle crop furrow lines on close fields for texture.
      if (depth < 1450 && pick % 2 === 1 && !(Math.abs(x0 + cell / 2 - RUNWAY.x) < 620 && z0 > -1150 && z0 < 1850)) {
        ctx.strokeStyle = `rgba(255,248,220,${(0.11 * (1 - depth / 1450)).toFixed(3)})`;
        ctx.lineWidth = 1;
        for (let f = 1; f < 4; f++) {
          const zf = z0 + (f / 4) * cell;
          const fa = project(view, state, x0 + 18, terrainHeight(x0 + 18, zf) + 0.35, zf);
          const fb = project(view, state, x0 + cell - 18, terrainHeight(x0 + cell - 18, zf) + 0.35, zf);
          if (fa && fb) {
            ctx.beginPath();
            ctx.moveTo(fa.x, fa.y);
            ctx.lineTo(fb.x, fb.y);
            ctx.stroke();
          }
        }
      }
    }
  }
}

function drawRiverAndLake(ctx, view, state, theme, time) {
  const bank = theme.night > 0.4 ? '#2c3d32' : '#b7a97e';
  const water = theme.night > 0.4 ? '#1b4770' : theme.night > 0.15 ? '#356995' : '#2f82ba';
  const deepWater = theme.night > 0.4 ? '#123354' : theme.night > 0.15 ? '#265078' : '#23689a';
  const glint = theme.night > 0.4 ? 'rgba(170,210,255,0.48)' : theme.night > 0.15 ? 'rgba(255,205,165,0.52)' : 'rgba(195,238,255,0.62)';

  const segments = [];
  for (let z = Math.floor((state.z - 4800) / 300) * 300; z < state.z + 4800; z += 300) {
    const mid = project(view, state, riverXAt(z + 150), 2, z + 150);
    if (mid) segments.push({ z, depth: mid.depth });
  }
  segments.sort((a, b) => b.depth - a.depth);
  for (const { z } of segments) {
    const w = 62;
    // Soft riverbank rim.
    poly(ctx, [
      project(view, state, riverXAt(z) - w - 12, 1.1, z),
      project(view, state, riverXAt(z) + w + 12, 1.1, z),
      project(view, state, riverXAt(z + 300) + w + 12, 1.1, z + 300),
      project(view, state, riverXAt(z + 300) - w - 12, 1.1, z + 300),
    ], bank);
    poly(ctx, [
      project(view, state, riverXAt(z) - w, 1.6, z),
      project(view, state, riverXAt(z) + w, 1.6, z),
      project(view, state, riverXAt(z + 300) + w, 1.6, z + 300),
      project(view, state, riverXAt(z + 300) - w, 1.6, z + 300),
    ], water);
    const shimmer = Math.sin(time * 2.2 + z * 0.01) * 5;
    poly(ctx, [
      project(view, state, riverXAt(z) - 12 + shimmer, 2.2, z),
      project(view, state, riverXAt(z) + 5 + shimmer, 2.2, z),
      project(view, state, riverXAt(z + 300) + 5 - shimmer, 2.2, z + 300),
      project(view, state, riverXAt(z + 300) - 12 - shimmer, 2.2, z + 300),
    ], glint);
  }

  // Lake east of the strip: sandy shore, main water, deeper center, subtle ripples.
  const shorePts = [];
  const lakePts = [];
  const deepPts = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 5 + 0.4) * 0.035;
    shorePts.push(project(view, state, 2250 + Math.cos(a) * 805 * wobble, 1.2, -500 + Math.sin(a) * 540 * wobble));
    lakePts.push(project(view, state, 2250 + Math.cos(a) * 760 * wobble, 1.8, -500 + Math.sin(a) * 500 * wobble));
    deepPts.push(project(view, state, 2290 + Math.cos(a) * 520 * wobble, 2.0, -510 + Math.sin(a) * 330 * wobble));
  }
  poly(ctx, shorePts, bank);
  poly(ctx, lakePts, water);
  poly(ctx, deepPts, deepWater);

  // Subtle sunlit water glints across the lake surface.
  ctx.strokeStyle = glint;
  for (let i = 0; i < 8; i++) {
    const wx = 1950 + i * 95 + Math.sin(time * 1.4 + i) * 18;
    const wz = -680 + (i % 4) * 125;
    const a = project(view, state, wx - 42, 2.3, wz);
    const b = project(view, state, wx + 42, 2.3, wz);
    if (a && b && a.depth < 6500) {
      ctx.lineWidth = clamp(a.scale * 1.2, 1, 3);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function drawRoads(ctx, view, state, theme) {
  const road = [[150, 420], [420, -300], [700, -1300], [980, -2600], [1250, -4200]];
  const roadColor = theme.night > 0.4 ? '#4a4e54' : '#968b7a';
  for (let i = 0; i < road.length - 1; i++) {
    const [x0, z0] = road[i];
    const [x1, z1] = road[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * 9.5;
    const nz = (dx / len) * 9.5;
    poly(ctx, [
      project(view, state, x0 + nx, terrainHeight(x0, z0) + 0.8, z0 + nz),
      project(view, state, x0 - nx, terrainHeight(x0, z0) + 0.8, z0 - nz),
      project(view, state, x1 - nx, terrainHeight(x1, z1) + 0.8, z1 - nz),
      project(view, state, x1 + nx, terrainHeight(x1, z1) + 0.8, z1 + nz),
    ], roadColor);
  }
}

function drawAirfield(ctx, view, state, theme, time) {
  const { x, zNear, zFar, width } = RUNWAY;
  const hw = width / 2;
  // Apron and taxiway.
  groundQuad(ctx, view, state, x + hw, 180, x + 210, 620, theme.night > 0.4 ? '#393e44' : '#7b807e', 0.5);
  // Subtle grassy runway shoulder.
  for (let z = zNear - 45; z < zFar + 45; z += 45) {
    poly(ctx, [
      project(view, state, x - hw - 10, 0.4, z),
      project(view, state, x + hw + 10, 0.4, z),
      project(view, state, x + hw + 10, 0.4, z + 45),
      project(view, state, x - hw - 10, 0.4, z + 45),
    ], theme.night > 0.4 ? '#233827' : '#658845');
  }
  // Paved strip, in segments so the near end survives clipping when rolling.
  for (let z = zNear - 30; z < zFar + 30; z += 45) {
    const shadeStrip = ((z / 45) | 0) % 2 === 0 ? 1 : 0.94;
    poly(ctx, [
      project(view, state, x - hw, 0.6, z),
      project(view, state, x + hw, 0.6, z),
      project(view, state, x + hw, 0.6, z + 45),
      project(view, state, x - hw, 0.6, z + 45),
    ], shade(theme.night > 0.4 ? '#2c3138' : '#40464d', shadeStrip));
    for (const side of [-1, 1]) {
      poly(ctx, [
        project(view, state, x + side * (hw - 1.6), 0.9, z),
        project(view, state, x + side * hw, 0.9, z),
        project(view, state, x + side * hw, 0.9, z + 45),
        project(view, state, x + side * (hw - 1.6), 0.9, z + 45),
      ], '#f2f2ea');
    }
  }
  // Threshold piano keys, both ends.
  for (const zBase of [zNear + 8, zFar - 44]) {
    for (let i = 0; i < 6; i++) {
      const kx = x - hw + 4 + i * ((width - 8) / 6);
      poly(ctx, [
        project(view, state, kx, 0.95, zBase),
        project(view, state, kx + 4.4, 0.95, zBase),
        project(view, state, kx + 4.4, 0.95, zBase + 36),
        project(view, state, kx, 0.95, zBase + 36),
      ], '#f6f6ee');
    }
  }
  // Centreline dashes and touchdown-zone marks.
  for (let z = zNear + 70; z < zFar - 60; z += 62) {
    poly(ctx, [
      project(view, state, x - 0.9, 0.95, z),
      project(view, state, x + 0.9, 0.95, z),
      project(view, state, x + 0.9, 0.95, z + 30),
      project(view, state, x - 0.9, 0.95, z + 30),
    ], '#ffffff');
  }
  for (const zBase of [zNear + 150, zFar - 190]) {
    for (const side of [-1, 1]) {
      poly(ctx, [
        project(view, state, x + side * 8, 0.95, zBase),
        project(view, state, x + side * 12, 0.95, zBase),
        project(view, state, x + side * 12, 0.95, zBase + 42),
        project(view, state, x + side * 8, 0.95, zBase + 42),
      ], '#ffffff');
    }
  }
  // Runway numbers, readable on approach without towering when parked.
  drawRunwayNumber(ctx, view, state, '36', x, zNear + 105, 0);
  drawRunwayNumber(ctx, view, state, '18', x, zFar - 105, Math.PI);

  // Edge lights with soft halo glow.
  const blink = Math.sin(time * 2.4) > -0.2;
  for (let z = zNear - 20; z <= zFar + 20; z += 74) {
    for (const side of [-1, 1]) {
      const p = project(view, state, x + side * (hw + 3), 1.4, z);
      if (!p) continue;
      const lit = theme.night > 0.15 || blink;
      if (lit) {
        ctx.fillStyle = 'rgba(255,215,106,0.28)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(p.scale * 3.8, 2.5, 10), 0, 6.29);
        ctx.fill();
      }
      ctx.fillStyle = lit ? '#ffe28a' : '#c9a94e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * 1.4, 1.2, 4.5), 0, 6.29);
      ctx.fill();
    }
  }
  drawPapiLights(ctx, view, state);
  // Windsock by the apron.
  const poleBase = project(view, state, x + 95, 0, 240);
  const poleTop = project(view, state, x + 95, 11, 240);
  if (poleBase && poleTop) {
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = clamp(poleTop.scale * 0.5, 1, 4);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const sockLen = poleTop.scale * 7;
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath();
    ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + sockLen, poleTop.y + sockLen * 0.16 + Math.sin(time * 3) * 2);
    ctx.lineTo(poleTop.x, poleTop.y + sockLen * 0.3);
    ctx.closePath(); ctx.fill();
  }
}

function drawRunwayNumber(ctx, view, state, text, x, z, facing) {
  const p = project(view, state, x, 1, z);
  if (!p || p.depth > 2600 || p.depth < 140) return;
  const size = clamp(p.scale * 13, 6, 36);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(wrapForText(state.heading - facing));
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function wrapForText(a) {
  return Math.atan2(Math.sin(a), Math.cos(a)) * 0.55;
}

/** PAPI glidepath lights: two white, two red means you are on the slope. */
function drawPapiLights(ctx, view, state) {
  const distToThreshold = Math.hypot(state.x - RUNWAY.x, state.z - RUNWAY.zNear);
  const idealY = Math.tan(3.2 * Math.PI / 180) * Math.max(0, -state.z);
  const error = state.y - idealY;
  const whites = state.z < 0 && distToThreshold < 4200
    ? clamp(Math.round(2 + error / 26), 0, 4)
    : 2;
  for (let i = 0; i < 4; i++) {
    const p = project(view, state, RUNWAY.x - RUNWAY.width / 2 - 14 - i * 7, 1.6, RUNWAY.zNear + 150);
    if (!p) continue;
    ctx.fillStyle = i < whites ? '#ffffff' : '#ff3b30';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.scale * 1.8, 1.8, 6.2), 0, 6.29);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawMountainsTreesBuildings(ctx, view, state, theme, world) {
  const items = [];
  for (const m of world.mountains) {
    const p = project(view, state, m.x, 0, m.z);
    if (p && p.depth < 11000) items.push({ kind: 'mountain', obj: m, depth: p.depth });
  }
  for (const t of world.trees) {
    const p = project(view, state, t.x, terrainHeight(t.x, t.z), t.z);
    if (p && p.depth < 3400 && p.depth > 25) items.push({ kind: 'tree', obj: t, depth: p.depth });
  }
  for (const b of world.buildings) {
    const p = project(view, state, b.x, 0, b.z);
    if (p && p.depth < 6000) items.push({ kind: 'building', obj: b, depth: p.depth });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) {
    if (item.kind === 'mountain') drawMountain(ctx, view, state, theme, item.obj);
    else if (item.kind === 'tree') drawPineTree(ctx, view, state, theme, item.obj);
    else drawBuilding(ctx, view, state, item.obj);
  }
}

function drawMountain(ctx, view, state, theme, m) {
  const baseY = terrainHeight(m.x, m.z) - 30;
  const peak = project(view, state, m.x + m.lean * m.base, baseY + m.height, m.z);
  const left = project(view, state, m.x - m.base, baseY, m.z);
  const right = project(view, state, m.x + m.base, baseY, m.z);
  const mid = project(view, state, m.x + m.lean * m.base * 0.4, baseY, m.z);
  if (!peak || !left || !right || !mid) return;
  const haze = clamp((peak.depth - 2200) / 8800, 0.08, 0.62);
  poly(ctx, [left, peak, mid], mixHex(theme.mountain, theme.skyLow, haze, 0.72 + m.tone * 0.2));
  poly(ctx, [mid, peak, right], mixHex(theme.mountain, theme.skyLow, haze * 0.85, 1.04 + m.tone * 0.2));
  // Softly jagged snow cap blended with haze.
  const snowL = lerpPoint(peak, left, 0.34);
  const snowR = lerpPoint(peak, right, 0.32);
  const snowM = lerpPoint(peak, mid, 0.44);
  const snowShade = lerpPoint(snowL, snowM, 0.5);
  snowShade.y -= Math.max(2, (snowM.y - peak.y) * 0.14);
  poly(ctx, [snowL, peak, snowM, snowShade], mixHex(theme.snow, theme.skyLow, haze * 0.65, 0.88));
  poly(ctx, [snowM, peak, snowR], mixHex(theme.snow, theme.skyLow, haze * 0.55, 1.0));
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, depth: a.depth, scale: a.scale };
}

function drawPineTree(ctx, view, state, theme, tree) {
  const groundY = terrainHeight(tree.x, tree.z);
  const base = project(view, state, tree.x, groundY, tree.z);
  const top = project(view, state, tree.x, groundY + tree.size, tree.z);
  if (!base || !top) return;
  const w = clamp(base.scale * tree.size * 0.36, 1, 26);
  const haze = clamp((base.depth - 1200) / 2800, 0, 0.48);
  const green = mixHex(theme.hill, theme.skyLow, haze, 0.62 + tree.tone * 0.45);
  const darkGreen = mixHex(theme.hill, theme.skyLow, haze, 0.46 + tree.tone * 0.3);
  if (w > 2.2) {
    ctx.fillStyle = 'rgba(20,30,18,0.22)';
    ctx.beginPath();
    ctx.ellipse(base.x + w * 0.3, base.y, w * 0.85, Math.max(1.2, w * 0.24), 0, 0, 6.29);
    ctx.fill();
  }
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(base.x - w * 0.08, base.y - (base.y - top.y) * 0.22, w * 0.16, (base.y - top.y) * 0.22);
  for (let layer = 0; layer < 3; layer++) {
    const t0 = layer / 3;
    const yBase = base.y - (base.y - top.y) * (0.14 + t0 * 0.5);
    const yTop = base.y - (base.y - top.y) * (0.52 + t0 * 0.48);
    const half = w * (1 - t0 * 0.42);
    ctx.fillStyle = darkGreen;
    ctx.beginPath();
    ctx.moveTo(base.x - half, yBase);
    ctx.lineTo(base.x, yTop);
    ctx.lineTo(base.x, yBase);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(base.x, yBase);
    ctx.lineTo(base.x, yTop);
    ctx.lineTo(base.x + half, yBase);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBuilding(ctx, view, state, b) {
  const y0 = terrainHeight(b.x, b.z);
  const hw = b.w / 2;
  const hd = b.d / 2;
  const corner = (dx, dy, dz) => project(view, state, b.x + dx, y0 + dy, b.z + dz);
  // Walls: south and east faces, then the roof.
  poly(ctx, [corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, b.h, -hd), corner(-hw, b.h, -hd)], shade(b.wall, 0.94));
  poly(ctx, [corner(hw, 0, -hd), corner(hw, 0, hd), corner(hw, b.h, hd), corner(hw, b.h, -hd)], shade(b.wall, 0.76));
  if (b.kind === 'tower') {
    poly(ctx, [corner(-hw - 3, b.h, -hd - 3), corner(hw + 3, b.h, -hd - 3), corner(hw + 3, b.h + 7, -hd - 3), corner(-hw - 3, b.h + 7, -hd - 3)], '#9fd4e8');
    poly(ctx, [corner(-hw - 5, b.h + 7, -hd - 5), corner(hw + 5, b.h + 7, -hd - 5), corner(hw + 5, b.h + 7, hd + 5), corner(-hw - 5, b.h + 7, hd + 5)], b.roof);
  } else {
    const ridge = b.h + b.d * 0.24;
    poly(ctx, [corner(-hw - 2, b.h, -hd - 2), corner(hw + 2, b.h, -hd - 2), corner(hw + 2, ridge, 0), corner(-hw - 2, ridge, 0)], shade(b.roof, 1.05));
    poly(ctx, [corner(hw + 2, b.h, -hd - 2), corner(hw + 2, b.h, hd + 2), corner(hw + 2, ridge, 0)], shade(b.roof, 0.8));
  }
  // Lit windows.
  const win = corner(0, b.h * 0.55, -hd - 0.5);
  if (win && win.depth < 2600) {
    ctx.fillStyle = '#ffd76a';
    const s = clamp(win.scale * 2.4, 1.5, 7);
    ctx.fillRect(win.x - s * 1.6, win.y, s, s * 0.8);
    ctx.fillRect(win.x + s * 0.6, win.y, s, s * 0.8);
  }
}

function drawSquallCells(ctx, view, state, mission, time) {
  for (let zi = 0; zi < mission.shearZones.length; zi++) {
    const zone = mission.shearZones[zi];
    const top = project(view, state, zone.x, 560, zone.z);
    const base = project(view, state, zone.x, 20, zone.z);
    if (!top || !base || top.depth > 8200) continue;
    const w = clamp(top.scale * zone.r * 1.25, 40, view.w * 0.56);
    // Volumetric rain mist curtain.
    const rainGrad = ctx.createLinearGradient(top.x, top.y, top.x, base.y);
    rainGrad.addColorStop(0, 'rgba(38,50,74,0.58)');
    rainGrad.addColorStop(0.55, 'rgba(54,70,98,0.28)');
    rainGrad.addColorStop(1, 'rgba(70,88,118,0.06)');
    ctx.fillStyle = rainGrad;
    ctx.beginPath();
    ctx.moveTo(top.x - w * 0.78, top.y + 8);
    ctx.lineTo(top.x + w * 0.78, top.y + 8);
    ctx.lineTo(base.x + w * 1.05, base.y);
    ctx.lineTo(base.x - w * 1.05, base.y);
    ctx.closePath();
    ctx.fill();

    // Subtle distant forked lightning inside the squall shaft.
    if (Math.sin(time * 2.7 + zi * 2.1) > 0.35 || state.inShear) {
      ctx.save();
      ctx.strokeStyle = 'rgba(220,238,255,0.68)';
      ctx.shadowColor = '#a8d5ff';
      ctx.shadowBlur = 12;
      ctx.lineWidth = clamp(top.scale * 1.4, 1.2, 3.2);
      const lx = top.x - w * 0.14;
      const ly0 = top.y + w * 0.08;
      const lh = Math.max(40, (base.y - top.y) * 0.72);
      ctx.beginPath();
      ctx.moveTo(lx, ly0);
      ctx.lineTo(lx - 14, ly0 + lh * 0.28);
      ctx.lineTo(lx + 8, ly0 + lh * 0.36);
      ctx.lineTo(lx - 18, ly0 + lh * 0.68);
      ctx.lineTo(lx + 2, ly0 + lh * 0.92);
      ctx.stroke();
      ctx.restore();
    }

    // Denser slanted rain streaks.
    ctx.strokeStyle = 'rgba(210,232,255,0.52)';
    ctx.lineWidth = clamp(top.scale * 0.95, 0.9, 2.4);
    ctx.beginPath();
    const tick = Math.floor(time * 3.0);
    for (let i = 0; i < 64; i++) {
      const fx = hash2(i, tick + zi * 13) - 0.5;
      const fy = hash2(i * 7, tick + 31 + zi * 19);
      const rx = top.x + fx * w * 1.6;
      const ry = top.y + 18 + fy * Math.max(20, base.y - top.y - 26);
      const len = clamp(top.scale * 28, 9, 48);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.36, ry + len);
    }
    ctx.stroke();

    // Towering billowing storm anvil cloud.
    drawCloudCluster(ctx, top.x, top.y - w * 0.04, w * 1.08, '#46516d', '#232b40', 7, true);
    drawCloudCluster(ctx, top.x - w * 0.22, top.y - w * 0.14, w * 0.62, '#626f90', '#2b344d', 5, true);
  }
}

function drawCloudCluster(ctx, cx, cy, w, lightHex, darkHex, puffs, storm = false) {
  const [lr, lg, lb] = parseHex(lightHex);
  const [dr, dg, db] = parseHex(darkHex);
  // Soft shadow underside first so puffs blend organically.
  for (let i = 0; i < puffs; i++) {
    const t = puffs === 1 ? 0 : i / (puffs - 1) - 0.5;
    const px = cx + t * w * 0.94;
    const py = cy + Math.abs(t) * w * 0.11 + Math.sin(i * 2.1) * w * 0.04;
    const rx = w * (0.32 - Math.abs(t) * 0.11);
    const ry = rx * (storm ? 0.56 : 0.48);
    const grad = ctx.createRadialGradient(px, py + ry * 0.18, rx * 0.08, px, py + ry * 0.18, rx * 1.15);
    grad.addColorStop(0, `rgba(${dr},${dg},${db},${storm ? 0.92 : 0.68})`);
    grad.addColorStop(0.65, `rgba(${dr},${dg},${db},${storm ? 0.58 : 0.32})`);
    grad.addColorStop(1, `rgba(${dr},${dg},${db},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py + ry * 0.24, rx * 1.18, ry * 0.95, 0, 0, 6.29);
    ctx.fill();
  }
  // Soft sunlit upper puffs.
  for (let i = 0; i < puffs; i++) {
    const t = puffs === 1 ? 0 : i / (puffs - 1) - 0.5;
    const px = cx + t * w * 0.90;
    const arch = Math.cos(t * Math.PI) * w * (storm ? 0.15 : 0.12);
    const py = cy - arch + Math.sin(i * 2.4) * w * 0.03;
    const rx = w * (0.30 - Math.abs(t) * 0.10);
    const ry = rx * (storm ? 0.64 : 0.56);
    const grad = ctx.createRadialGradient(px - rx * 0.12, py - ry * 0.18, rx * 0.06, px, py, rx * 1.1);
    grad.addColorStop(0, `rgba(${lr},${lg},${lb},${storm ? 0.95 : 0.96})`);
    grad.addColorStop(0.58, `rgba(${lr},${lg},${lb},${storm ? 0.66 : 0.62})`);
    grad.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 1.12, ry * 1.02, 0, 0, 6.29);
    ctx.fill();
  }
}

function drawClouds(ctx, view, state, theme, world, time) {
  const drift = time * 4;
  const visible = [];
  for (const cloud of world.clouds) {
    const p = project(view, state, cloud.x + drift % 400, cloud.y, cloud.z);
    if (p && p.depth < 9500) visible.push({ cloud, p });
  }
  visible.sort((a, b) => b.p.depth - a.p.depth);
  const light = theme.night > 0.4 ? '#4d6598' : theme.night > 0.15 ? '#ffd4c0' : '#ffffff';
  const dark = theme.night > 0.4 ? '#26365c' : theme.night > 0.15 ? '#966d8c' : '#a9c5e2';
  for (const { cloud, p } of visible) {
    const w = clamp(p.scale * cloud.size, 32, Math.min(420, view.w * 0.36));
    const alpha = clamp(1.12 - p.depth / 9200, 0.22, 0.9);
    ctx.globalAlpha = alpha;
    drawCloudCluster(ctx, p.x, p.y, w, light, dark, cloud.puffs, false);
  }
  ctx.globalAlpha = 1;
}

function drawRings(ctx, view, state, mission, time) {
  // Far rings first so the next ring draws on top.
  const order = mission.rings.map((ring, i) => ({ ring, i })).reverse();
  for (const { ring, i } of order) {
    const p = project(view, state, ring.x, ring.y, ring.z);
    if (!p || p.depth > 9000) continue;
    const radius = clamp(p.scale * ring.r, 3, view.h * 0.85);
    const isNext = i === state.ringIndex;
    const passed = i < state.ringIndex;
    if (isNext) {
      // Soft golden beacon column so the goal pops against sky and fields.
      const ground = project(view, state, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (ground) {
        const beam = ctx.createLinearGradient(0, p.y - radius * 1.4, 0, ground.y);
        beam.addColorStop(0, 'rgba(255,212,92,0)');
        beam.addColorStop(0.45, 'rgba(255,205,70,0.22)');
        beam.addColorStop(1, 'rgba(255,200,60,0.03)');
        ctx.fillStyle = beam;
        const bw = clamp(radius * 0.38, 4, 52);
        ctx.fillRect(p.x - bw / 2, p.y - radius * 1.4, bw, ground.y - p.y + radius * 1.4);
      }
    }
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.04 : 1;
    const rOuter = radius * pulse;
    ctx.save();
    ctx.globalAlpha = passed ? 0.34 : isNext ? 1 : 0.56;
    if (isNext) {
      const innerGlow = ctx.createRadialGradient(p.x, p.y, rOuter * 0.55, p.x, p.y, rOuter * 1.18);
      innerGlow.addColorStop(0, 'rgba(255,215,90,0)');
      innerGlow.addColorStop(0.65, 'rgba(255,205,70,0.18)');
      innerGlow.addColorStop(1, 'rgba(255,190,40,0)');
      ctx.fillStyle = innerGlow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rOuter * 1.18, 0, 6.29);
      ctx.fill();
    }
    ctx.strokeStyle = passed ? '#51e07a' : isNext ? '#ffb82e' : '#7fd4ff';
    ctx.lineWidth = clamp(radius * 0.095, 2.2, 16);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = isNext ? 26 : 8;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rOuter * 0.94, rOuter, 0, 0, 6.29);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = passed ? '#c9ffd8' : isNext ? '#fff6cf' : '#dff4ff';
    ctx.lineWidth = clamp(radius * 0.036, 1, 6);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rOuter * 0.94 * 0.93, rOuter * 0.93, 0, 0, 6.29);
    ctx.stroke();
    // Orbiting sparkles on the next ring.
    if (isNext && radius > 24) {
      ctx.fillStyle = '#fff9de';
      for (let s = 0; s < 10; s++) {
        const a = time * 1.5 + (s / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * rOuter * 0.94, p.y + Math.sin(a) * rOuter, clamp(radius * 0.042, 1.8, 5.5), 0, 6.29);
        ctx.fill();
      }
    }
    ctx.restore();
    if (radius > 20) {
      const label = passed ? '✓' : String(i + 1);
      const fontSize = clamp(radius * 0.34, 12, 36);
      const ly = p.y - radius - clamp(radius * 0.24, 10, 28);
      ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(12,20,30,0.58)';
      ctx.beginPath();
      ctx.arc(p.x, ly, fontSize * 0.72, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = passed ? '#8affb0' : isNext ? '#ffe999' : '#d2f0ff';
      ctx.fillText(label, p.x, ly + 1);
    }
  }
}

function drawAircraftShadow(ctx, view, state) {
  const groundY = terrainHeight(state.x, state.z);
  const agl = state.y - groundY;
  if (agl > 420) return;
  const p = project(view, state, state.x + 12, groundY + 1, state.z + 24);
  if (!p) return;
  ctx.fillStyle = `rgba(14,22,16,${clamp(0.42 - agl / 1050, 0.06, 0.42)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, clamp(p.scale * 9, 4, 92), clamp(p.scale * 2.8, 2, 26), 0, 0, 6.29);
  ctx.fill();
}

function drawSpeedStreaks(ctx, view, state, time) {
  const intensity = state.inShear ? 0.55 : clamp((state.speed - 68) / 28, 0, 0.38);
  ctx.save();
  ctx.strokeStyle = state.inShear
    ? `rgba(210,232,255,${(intensity * 0.65).toFixed(3)})`
    : `rgba(255,255,255,${(intensity * 0.45).toFixed(3)})`;
  ctx.lineWidth = state.inShear ? 1.8 : 1.4;
  ctx.beginPath();
  const count = state.inShear ? 28 : 14;
  const step = Math.floor(time * 6);
  for (let i = 0; i < count; i++) {
    const a = hash2(i, step) * Math.PI * 2;
    const r0 = view.h * (0.36 + hash2(i * 5, step + 7) * 0.24);
    const len = view.h * (0.08 + intensity * 0.14);
    const x0 = view.cx + Math.cos(a) * r0 * 1.45;
    const y0 = view.cy + Math.sin(a) * r0;
    const x1 = view.cx + Math.cos(a) * (r0 + len) * 1.45;
    const y1 = view.cy + Math.sin(a) * (r0 + len);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  }
  ctx.stroke();
  ctx.restore();
}

/** The Kestrel from behind: sleek cream fuselage, sunlit burnt-orange wings,
 *  teal cheatline, bubble canopy, spinning prop blur, animated gear & flaps,
 *  nav lights and tapering wingtip vortices. */
export function drawKestrelChaseView(ctx, view, state, time) {
  const s = view.h / 720;
  const cx = view.cx;
  const cy = view.h * 0.64 - state.pitch * view.h * 0.15;
  const gearAmt = state.gearVisual !== undefined ? state.gearVisual : (state.gearDown ? 1 : 0);
  const flapAmt = state.flapsVisual !== undefined ? state.flapsVisual : (state.flaps > 0 ? 1 : 0);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.92);
  ctx.scale(s, s);

  // Soft wingtip vortices when banking or flying fast.
  const bankStrength = clamp((Math.abs(state.bank) - 0.16) / 0.55, 0, 1);
  if (bankStrength > 0.05 && state.mode === 'flying') {
    for (const side of [-1, 1]) {
      const vGrad = ctx.createLinearGradient(side * 204, 8, side * 212, 130);
      vGrad.addColorStop(0, `rgba(255,255,255,${(0.48 * bankStrength).toFixed(3)})`);
      vGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = vGrad;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(side * 202, 4);
      ctx.quadraticCurveTo(side * 218, 62, side * 206, 132);
      ctx.stroke();
    }
  }

  // Spinning propeller blur ahead of the cowling.
  ctx.save();
  ctx.translate(0, -68);
  const propDisc = ctx.createRadialGradient(0, 0, 8, 0, 0, 86);
  propDisc.addColorStop(0, 'rgba(255,250,235,0.22)');
  propDisc.addColorStop(0.75, 'rgba(55,62,70,0.18)');
  propDisc.addColorStop(0.95, 'rgba(255,244,210,0.30)');
  propDisc.addColorStop(1, 'rgba(40,44,50,0)');
  ctx.fillStyle = propDisc;
  ctx.beginPath();
  ctx.ellipse(0, 0, 88, 18, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,50,0.36)';
  ctx.lineWidth = 4.5;
  const blade = time * (15 + state.throttle * 32);
  for (let i = 0; i < 3; i++) {
    const a = blade + (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 82, Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.fillStyle = '#c8581c';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 8, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,200,0.55)';
  ctx.beginPath();
  ctx.ellipse(-3, -2, 4, 2.5, -0.3, 0, 6.29);
  ctx.fill();
  ctx.restore();

  // Main wing with sunlit leading edge and subtle dihedral.
  const wingGrad = ctx.createLinearGradient(0, -24, 0, 32);
  wingGrad.addColorStop(0, '#f79538');
  wingGrad.addColorStop(0.45, '#df6d22');
  wingGrad.addColorStop(1, '#a74512');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-208, -2);
  ctx.quadraticCurveTo(-124, -22, -32, -14);
  ctx.lineTo(32, -14);
  ctx.quadraticCurveTo(124, -22, 208, -2);
  ctx.quadraticCurveTo(212, 13, 190, 18);
  ctx.quadraticCurveTo(104, 29, 28, 26);
  ctx.lineTo(-28, 26);
  ctx.quadraticCurveTo(-104, 29, -190, 18);
  ctx.quadraticCurveTo(-212, 13, -208, -2);
  ctx.closePath();
  ctx.fill();
  // Leading edge highlight.
  ctx.strokeStyle = 'rgba(255,230,175,0.58)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-200, -1);
  ctx.quadraticCurveTo(-120, -19, -30, -12);
  ctx.moveTo(30, -12);
  ctx.quadraticCurveTo(120, -19, 200, -1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(84,34,8,0.58)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Flaps (visible deflection when flaps are lowered).
  if (flapAmt > 0.05) {
    ctx.fillStyle = '#923a0f';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 34, 24);
      ctx.lineTo(side * 96, 22);
      ctx.lineTo(side * 94, 22 + 9 * flapAmt);
      ctx.lineTo(side * 34, 24 + 10 * flapAmt);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Aileron hinge lines and subtle wing lettering.
  ctx.strokeStyle = 'rgba(110,48,12,0.6)';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 100, 22);
    ctx.quadraticCurveTo(side * 154, 19, side * 194, 12);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,244,218,0.92)';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KESTREL POST', -122, 7);
  ctx.fillText('AMBER VALLEY', 122, 7);

  // Landing gear (smoothly animated extension).
  if (gearAmt > 0.05) {
    const ext = 24 + 48 * gearAmt;
    ctx.strokeStyle = '#363e46';
    ctx.lineWidth = 5.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 44, 22);
      ctx.lineTo(side * (44 + 14 * gearAmt), ext);
      ctx.stroke();
      ctx.fillStyle = '#1b2026';
      ctx.beginPath();
      ctx.ellipse(side * (44 + 15 * gearAmt), ext + 6, 10, 14, 0, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#cfd6dc';
      ctx.beginPath();
      ctx.arc(side * (44 + 15 * gearAmt), ext + 6, 4.4, 0, 6.29);
      ctx.fill();
    }
  }

  // Horizontal tailplane.
  const tailGrad = ctx.createLinearGradient(0, 50, 0, 78);
  tailGrad.addColorStop(0, '#ec7b26');
  tailGrad.addColorStop(1, '#b34c16');
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-88, 60);
  ctx.quadraticCurveTo(0, 48, 88, 60);
  ctx.quadraticCurveTo(86, 72, 62, 73);
  ctx.quadraticCurveTo(0, 68, -62, 73);
  ctx.quadraticCurveTo(-86, 72, -88, 60);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(84,34,8,0.52)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Tapered fuselage with sunlit cream shading.
  const bodyGrad = ctx.createLinearGradient(-38, 0, 38, 0);
  bodyGrad.addColorStop(0, '#c2b092');
  bodyGrad.addColorStop(0.28, '#f6ebd6');
  bodyGrad.addColorStop(0.55, '#fffaf0');
  bodyGrad.addColorStop(1, '#bca888');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.bezierCurveTo(32, -64, 42, -34, 40, -4);
  ctx.bezierCurveTo(37, 28, 25, 56, 12, 74);
  ctx.quadraticCurveTo(0, 82, -12, 74);
  ctx.bezierCurveTo(-25, 56, -37, 28, -40, -4);
  ctx.bezierCurveTo(-42, -34, -32, -64, 0, -70);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(100,82,54,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Teal cheatline across the mid fuselage.
  ctx.fillStyle = '#177e7a';
  ctx.beginPath();
  ctx.moveTo(-34, 14);
  ctx.quadraticCurveTo(0, 24, 34, 14);
  ctx.lineTo(31, 26);
  ctx.quadraticCurveTo(0, 36, -31, 26);
  ctx.closePath();
  ctx.fill();
  // Clean gold accent pinstripe below cheatline.
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-30, 28);
  ctx.quadraticCurveTo(0, 37, 30, 28);
  ctx.stroke();

  // Bubble canopy with smooth sky reflection & pilot silhouette.
  const glass = ctx.createLinearGradient(-18, -62, 18, -16);
  glass.addColorStop(0, '#c8ecfb');
  glass.addColorStop(0.42, '#3d7da4');
  glass.addColorStop(1, '#1a3a4e');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -34, 18, 24, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(26,42,56,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Pilot helmet & shoulders inside glass.
  ctx.fillStyle = 'rgba(42,30,22,0.78)';
  ctx.beginPath();
  ctx.arc(0, -28, 7.5, 0, 6.29);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -19, 11, 5.5, 0, Math.PI, 0);
  ctx.fill();
  // Curved canopy glass reflection.
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.beginPath();
  ctx.ellipse(-6.5, -44, 4.4, 9.5, -0.45, 0, 6.29);
  ctx.fill();

  // Sleek vertical tailfin (cleanly above tail cone with gold kestrel flash).
  const finGrad = ctx.createLinearGradient(-7, 20, 7, 20);
  finGrad.addColorStop(0, '#c25418');
  finGrad.addColorStop(0.5, '#f2822c');
  finGrad.addColorStop(1, '#a84412');
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(-6, 78);
  ctx.quadraticCurveTo(-8, 38, 0, 14);
  ctx.quadraticCurveTo(8, 38, 6, 78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(84,34,8,0.58)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.lineTo(4.2, 46);
  ctx.lineTo(0, 41);
  ctx.lineTo(-4.2, 46);
  ctx.closePath();
  ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  const strobe = (time * 1.4) % 1 < 0.08;
  const navLight = (x, y, colour, r) => {
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    ctx.shadowBlur = 0;
  };
  navLight(-206, 4, '#ff3b30', 4.6);
  navLight(206, 4, '#2ee66b', 4.6);
  if (strobe) navLight(0, 80, '#ffffff', 5.2);

  ctx.restore();
}

function drawCockpitNose(ctx, view, state, time) {
  const s = view.h / 720;
  ctx.save();
  ctx.translate(view.cx, view.h * 0.86);
  ctx.scale(s, s);
  // Engine cowling.
  const cowl = ctx.createLinearGradient(-150, 0, 150, 0);
  cowl.addColorStop(0, '#b34f18');
  cowl.addColorStop(0.5, '#f0832f');
  cowl.addColorStop(1, '#a8480f');
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(-165, 130);
  ctx.quadraticCurveTo(-120, -38, 0, -58);
  ctx.quadraticCurveTo(120, -38, 165, 130);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#177e7a';
  ctx.fillRect(-165, 66, 330, 15);
  // Prop blur.
  ctx.strokeStyle = 'rgba(40,44,50,0.32)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(0, -58, 215, 34, 0, 0, 6.29);
  ctx.stroke();
  const blade = time * (15 + state.throttle * 32);
  ctx.strokeStyle = 'rgba(40,44,50,0.48)';
  ctx.lineWidth = 6.5;
  for (let i = 0; i < 3; i++) {
    const a = blade + (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(Math.cos(a) * 208, -58 + Math.sin(a) * 32);
    ctx.stroke();
  }
  ctx.restore();
  // Canopy frame pillars.
  ctx.strokeStyle = 'rgba(24,30,38,0.92)';
  ctx.lineWidth = view.h * 0.032;
  ctx.beginPath();
  ctx.moveTo(-8, view.h);
  ctx.quadraticCurveTo(view.w * 0.10, view.h * 0.42, view.w * 0.20, -8);
  ctx.moveTo(view.w + 8, view.h);
  ctx.quadraticCurveTo(view.w * 0.90, view.h * 0.42, view.w * 0.80, -8);
  ctx.stroke();
}
