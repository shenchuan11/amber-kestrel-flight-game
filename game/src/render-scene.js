// render-scene.js — the pseudo-3D valley renderer: perspective projection,
// sky and sun, patchwork fields, river and lake, ridge mountains, pine
// woods, the airfield and its lit runway, post-rings, squall cells, and
// the Kestrel herself in chase view (or her nose in cockpit view).

import { RUNWAY } from './missions.js';
import { terrainHeight, riverXAt, hash2 } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

export function makeView(w, h, state) {
  const focal = h * 1.05;
  return {
    w, h, cx: w / 2, cy: h * 0.46, focal,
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

  // Valley floor base, so no sky ever shows below the horizon.
  ctx.fillStyle = shade(theme.fieldPalette[3], 0.92);
  ctx.fillRect(-view.w, view.horizonY, view.w * 3, view.h * 2.2);

  drawPatchworkFields(ctx, view, state, theme);
  drawRiverAndLake(ctx, view, state, theme);
  drawRoads(ctx, view, state);
  drawAirfield(ctx, view, state, theme, time);
  drawMountainsTreesBuildings(ctx, view, state, theme, world);
  drawSquallCells(ctx, view, state, mission, time);
  drawRings(ctx, view, state, mission, time);
  drawClouds(ctx, view, state, theme, world, time);
  drawAircraftShadow(ctx, view, state);
  ctx.restore();

  if (camera === 'cockpit') drawCockpitNose(ctx, view, state, time);
  else if (camera !== 'none') drawKestrelChaseView(ctx, view, state, time);
}

function drawSky(ctx, view, state, theme, world, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.horizonY + view.h * 0.25);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.55, theme.skyMid);
  grad.addColorStop(1, theme.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.w, view.h);

  if (theme.night > 0.4) {
    ctx.fillStyle = '#ffffff';
    for (const star of world.stars) {
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(time * 0.8 + star.tw));
      ctx.beginPath();
      ctx.arc(star.x * view.w, star.y * view.h, star.r, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Sun (or moon) with a soft halo, fixed to the sky.
  const sx = theme.sunX * view.w;
  const sy = theme.sunY * view.h;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, view.h * 0.34);
  halo.addColorStop(0, theme.sun);
  halo.addColorStop(0.18, theme.night > 0.4 ? 'rgba(200,220,255,0.35)' : 'rgba(255,230,160,0.55)');
  halo.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - view.h * 0.36, sy - view.h * 0.36, view.h * 0.72, view.h * 0.72);
  ctx.fillStyle = theme.sun;
  ctx.beginPath();
  ctx.arc(sx, sy, theme.night > 0.4 ? 21 : 30, 0, 6.29);
  ctx.fill();
  if (theme.night > 0.4) {
    ctx.fillStyle = 'rgba(160,180,215,0.5)';
    ctx.beginPath(); ctx.arc(sx - 7, sy - 4, 4.5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 8, sy + 7, 3.2, 0, 6.29); ctx.fill();
  }
  void state;
}

function drawPatchworkFields(ctx, view, state, theme) {
  const cell = 430;
  const range = 4700;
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
    const tone = 0.86 + hash2(gz * 3, gx * 7) * 0.3;
    let colour = shade(theme.fieldPalette[pick], tone);
    // The airfield meadow is mown grass, not a crop field.
    if (Math.abs(x0 + cell / 2 - RUNWAY.x) < 620 && z0 > -1150 && z0 < 1850) {
      colour = shade(theme.fieldPalette[0], 0.94 + hash2(gx * 5, gz * 9) * 0.2);
    }
    // Haze toward the horizon.
    groundQuad(ctx, view, state, x0, z0, x0 + cell, z0 + cell, colour);
    if (depth < 2600) {
      ctx.strokeStyle = 'rgba(40,60,30,0.35)';
      ctx.lineWidth = Math.max(1, 900 / depth);
      const a = project(view, state, x0, terrainHeight(x0, z0) + 0.4, z0);
      const b = project(view, state, x0 + cell, terrainHeight(x0 + cell, z0) + 0.4, z0);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
  }
}

function drawRiverAndLake(ctx, view, state, theme) {
  const water = theme.night > 0.4 ? '#1d4e79' : '#3d8fc4';
  const glint = theme.night > 0.4 ? '#7fb2dd' : '#a8dcf5';
  const segments = [];
  for (let z = Math.floor((state.z - 4800) / 300) * 300; z < state.z + 4800; z += 300) {
    const mid = project(view, state, riverXAt(z + 150), 2, z + 150);
    if (mid) segments.push({ z, depth: mid.depth });
  }
  segments.sort((a, b) => b.depth - a.depth);
  for (const { z } of segments) {
    const w = 58;
    poly(ctx, [
      project(view, state, riverXAt(z) - w, 1.5, z),
      project(view, state, riverXAt(z) + w, 1.5, z),
      project(view, state, riverXAt(z + 300) + w, 1.5, z + 300),
      project(view, state, riverXAt(z + 300) - w, 1.5, z + 300),
    ], water);
    poly(ctx, [
      project(view, state, riverXAt(z) - 14, 2.2, z),
      project(view, state, riverXAt(z) + 6, 2.2, z),
      project(view, state, riverXAt(z + 300) + 6, 2.2, z + 300),
      project(view, state, riverXAt(z + 300) - 14, 2.2, z + 300),
    ], glint);
  }
  // Lake east of the strip.
  const lakePts = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    lakePts.push(project(view, state, 2250 + Math.cos(a) * 760, 1.8, -500 + Math.sin(a) * 500));
  }
  poly(ctx, lakePts, water);
}

function drawRoads(ctx, view, state) {
  const road = [[150, 420], [420, -300], [700, -1300], [980, -2600], [1250, -4200]];
  for (let i = 0; i < road.length - 1; i++) {
    const [x0, z0] = road[i];
    const [x1, z1] = road[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * 9;
    const nz = (dx / len) * 9;
    poly(ctx, [
      project(view, state, x0 + nx, terrainHeight(x0, z0) + 0.8, z0 + nz),
      project(view, state, x0 - nx, terrainHeight(x0, z0) + 0.8, z0 - nz),
      project(view, state, x1 - nx, terrainHeight(x1, z1) + 0.8, z1 - nz),
      project(view, state, x1 + nx, terrainHeight(x1, z1) + 0.8, z1 + nz),
    ], '#8d8578');
  }
}

function drawAirfield(ctx, view, state, theme, time) {
  const { x, zNear, zFar, width } = RUNWAY;
  const hw = width / 2;
  // Apron and taxiway.
  groundQuad(ctx, view, state, x + hw, 180, x + 210, 620, '#7c7f7d', 0.5);
  // Paved strip, in segments so the near end survives clipping when the
  // Kestrel is rolling on it.
  for (let z = zNear - 30; z < zFar + 30; z += 45) {
    poly(ctx, [
      project(view, state, x - hw, 0.6, z),
      project(view, state, x + hw, 0.6, z),
      project(view, state, x + hw, 0.6, z + 45),
      project(view, state, x - hw, 0.6, z + 45),
    ], theme.night > 0.4 ? '#2c3138' : '#454a50');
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
  // Runway numbers, readable on approach.
  drawRunwayNumber(ctx, view, state, '36', x, zNear + 105, 0);
  drawRunwayNumber(ctx, view, state, '18', x, zFar - 105, Math.PI);
  // Edge lights and threshold lights.
  const blink = Math.sin(time * 2.4) > -0.2;
  for (let z = zNear - 20; z <= zFar + 20; z += 74) {
    for (const side of [-1, 1]) {
      const p = project(view, state, x + side * (hw + 3), 1.4, z);
      if (!p) continue;
      ctx.fillStyle = theme.night > 0.2 || blink ? '#ffd76a' : '#c9a94e';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(p.scale * 1.5, 1.2, 5), 0, 6.29);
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
  if (!p || p.depth > 2600) return;
  const size = clamp(p.scale * 17, 6, 92);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(wrapForText(state.heading - facing));
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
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
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.scale * 1.7, 1.6, 6), 0, 6.29);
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
  const haze = clamp(1 - peak.depth / 13000, 0.45, 1);
  poly(ctx, [left, peak, mid], shade(theme.mountain, (0.72 + m.tone * 0.2) * haze + (1 - haze) * 0.35));
  poly(ctx, [mid, peak, right], shade(theme.mountain, (1.02 + m.tone * 0.22) * haze + (1 - haze) * 0.35));
  // Snow cap.
  const snowL = lerpPoint(peak, left, 0.34);
  const snowR = lerpPoint(peak, right, 0.34);
  const snowM = lerpPoint(peak, mid, 0.42);
  poly(ctx, [snowL, peak, snowM], shade(theme.snow, 0.92));
  poly(ctx, [snowM, peak, snowR], theme.snow);
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, depth: a.depth, scale: a.scale };
}

function drawPineTree(ctx, view, state, theme, tree) {
  const groundY = terrainHeight(tree.x, tree.z);
  const base = project(view, state, tree.x, groundY, tree.z);
  const top = project(view, state, tree.x, groundY + tree.size, tree.z);
  if (!base || !top) return;
  const w = clamp(base.scale * tree.size * 0.34, 1, 26);
  const green = shade(theme.hill, 0.62 + tree.tone * 0.5);
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(base.x - w * 0.08, base.y - (base.y - top.y) * 0.22, w * 0.16, (base.y - top.y) * 0.22);
  ctx.fillStyle = green;
  for (let layer = 0; layer < 3; layer++) {
    const t0 = layer / 3;
    const yBase = base.y - (base.y - top.y) * (0.14 + t0 * 0.5);
    const yTop = base.y - (base.y - top.y) * (0.52 + t0 * 0.48);
    const half = w * (1 - t0 * 0.42);
    ctx.beginPath();
    ctx.moveTo(base.x - half, yBase);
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
  for (const zone of mission.shearZones) {
    const top = project(view, state, zone.x, 560, zone.z);
    const base = project(view, state, zone.x, 40, zone.z);
    if (!top || !base || top.depth > 8000) continue;
    const w = clamp(top.scale * zone.r * 1.15, 30, view.w * 0.52);
    // Rain shaft.
    const rainGrad = ctx.createLinearGradient(0, top.y, 0, base.y);
    rainGrad.addColorStop(0, 'rgba(70,90,120,0.42)');
    rainGrad.addColorStop(1, 'rgba(70,90,120,0.10)');
    ctx.fillStyle = rainGrad;
    ctx.beginPath();
    ctx.moveTo(top.x - w * 0.72, top.y + 14);
    ctx.lineTo(top.x + w * 0.72, top.y + 14);
    ctx.lineTo(base.x + w * 0.95, base.y);
    ctx.lineTo(base.x - w * 0.95, base.y);
    ctx.closePath();
    ctx.fill();
    // Slanted rain streaks, animated.
    ctx.strokeStyle = 'rgba(200,225,250,0.55)';
    ctx.lineWidth = clamp(top.scale * 1.1, 1, 3);
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const fx = hash2(i, Math.floor(time * 2.2)) - 0.5;
      const fy = hash2(i * 7, Math.floor(time * 2.2) + 31);
      const rx = top.x + fx * w * 1.5;
      const ry = top.y + 20 + fy * Math.max(20, base.y - top.y - 30);
      const len = clamp(top.scale * 26, 8, 44);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.34, ry + len);
    }
    ctx.stroke();
    // Dark anvil cloud.
    drawCloudCluster(ctx, top.x, top.y, w, 'rgba(52,60,82,0.96)', 'rgba(34,40,58,0.96)', 6);
  }
}

function drawCloudCluster(ctx, cx, cy, w, light, dark, puffs) {
  for (let i = 0; i < puffs; i++) {
    const t = puffs === 1 ? 0 : i / (puffs - 1) - 0.5;
    const px = cx + t * w * 0.98;
    const py = cy + Math.abs(t) * w * 0.13 + Math.sin(i * 2.4) * w * 0.035;
    const r = w * (0.30 - Math.abs(t) * 0.10);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(px, py + r * 0.32, r * 1.25, r * 0.52, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.2, r * 0.62, 0, 0, 6.29);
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
  for (const { cloud, p } of visible) {
    const w = clamp(p.scale * cloud.size, 24, Math.min(380, view.w * 0.34));
    const alpha = clamp(1.15 - p.depth / 9000, 0.25, 0.92);
    ctx.globalAlpha = alpha;
    const light = theme.night > 0.4 ? 'rgba(70,92,140,0.95)' : theme.night > 0.15 ? 'rgba(255,205,190,0.95)' : 'rgba(255,255,255,0.96)';
    const dark = theme.night > 0.4 ? 'rgba(38,52,88,0.95)' : theme.night > 0.15 ? 'rgba(150,110,140,0.9)' : 'rgba(178,200,226,0.92)';
    drawCloudCluster(ctx, p.x, p.y, w, light, dark, cloud.puffs);
    ctx.globalAlpha = 1;
  }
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
      // Beacon column of light so the goal reads from anywhere.
      const ground = project(view, state, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (ground) {
        const beam = ctx.createLinearGradient(0, p.y - radius, 0, ground.y);
        beam.addColorStop(0, 'rgba(255,200,60,0)');
        beam.addColorStop(0.5, 'rgba(255,200,60,0.20)');
        beam.addColorStop(1, 'rgba(255,200,60,0.02)');
        ctx.fillStyle = beam;
        const bw = clamp(radius * 0.34, 3, 46);
        ctx.fillRect(p.x - bw / 2, p.y - radius, bw, ground.y - p.y + radius);
      }
    }
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
    ctx.save();
    ctx.globalAlpha = passed ? 0.34 : isNext ? 1 : 0.55;
    ctx.strokeStyle = passed ? '#51e07a' : isNext ? '#ffc93c' : '#7fd4ff';
    ctx.lineWidth = clamp(radius * 0.085, 2, 15);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = isNext ? 22 : 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * pulse, 0, 6.29);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = passed ? '#c9ffd8' : isNext ? '#fff3c4' : '#dff4ff';
    ctx.lineWidth = clamp(radius * 0.032, 1, 6);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * pulse * 0.93, 0, 6.29);
    ctx.stroke();
    // Orbiting sparkles on the next ring.
    if (isNext && radius > 26) {
      ctx.fillStyle = '#fff7d6';
      for (let s = 0; s < 8; s++) {
        const a = time * 1.6 + (s / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * radius * pulse, p.y + Math.sin(a) * radius * pulse, clamp(radius * 0.045, 1.6, 6), 0, 6.29);
        ctx.fill();
      }
    }
    ctx.restore();
    if (radius > 20) {
      ctx.font = `800 ${clamp(radius * 0.34, 11, 40)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = passed ? 'rgba(160,255,190,0.9)' : isNext ? '#fff3c4' : 'rgba(210,240,255,0.85)';
      ctx.fillText(passed ? '✓' : String(i + 1), p.x, p.y - radius - clamp(radius * 0.22, 8, 26));
    }
  }
}

function drawAircraftShadow(ctx, view, state) {
  const groundY = terrainHeight(state.x, state.z);
  const agl = state.y - groundY;
  if (agl > 420) return;
  const p = project(view, state, state.x + 14, groundY + 1, state.z + 26);
  if (!p) return;
  ctx.fillStyle = `rgba(20,30,20,${clamp(0.4 - agl / 1100, 0.06, 0.4)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, clamp(p.scale * 8.5, 4, 90), clamp(p.scale * 2.6, 2, 26), 0, 0, 6.29);
  ctx.fill();
}

/** The Kestrel from behind: cream fuselage, burnt-orange wings, teal stripe,
 *  glass canopy, spinning prop blur, gear, nav lights, wingtip vortices. */
export function drawKestrelChaseView(ctx, view, state, time) {
  const s = view.h / 720;
  const cx = view.cx;
  const cy = view.h * 0.625 - state.pitch * view.h * 0.16;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.94);
  ctx.scale(s, s);

  // Wingtip vortices in a hard bank.
  if (Math.abs(state.bank) > 0.42 && state.mode === 'flying') {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 196, 6);
      ctx.quadraticCurveTo(side * 215, 66, side * 196, 128);
      ctx.stroke();
    }
  }

  // Main wing.
  const wingGrad = ctx.createLinearGradient(0, -26, 0, 34);
  wingGrad.addColorStop(0, '#f0832f');
  wingGrad.addColorStop(0.55, '#d96a24');
  wingGrad.addColorStop(1, '#b34f18');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-204, 2);
  ctx.quadraticCurveTo(-120, -20, -30, -16);
  ctx.lineTo(30, -16);
  ctx.quadraticCurveTo(120, -20, 204, 2);
  ctx.quadraticCurveTo(208, 16, 188, 20);
  ctx.quadraticCurveTo(100, 30, 28, 28);
  ctx.lineTo(-28, 28);
  ctx.quadraticCurveTo(-100, 30, -188, 20);
  ctx.quadraticCurveTo(-208, 16, -204, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,10,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Aileron hinge lines and wing lettering.
  ctx.strokeStyle = 'rgba(120,55,15,0.65)';
  ctx.lineWidth = 2.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 96, 24);
    ctx.quadraticCurveTo(side * 150, 22, side * 192, 14);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,244,220,0.92)';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KESTREL POST', -118, 8);
  ctx.fillText('AMBER VALLEY', 118, 8);

  // Landing gear (down) or closed doors (up).
  if (state.gearDown) {
    ctx.strokeStyle = '#3c444c';
    ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 44, 24);
      ctx.lineTo(side * 56, 66);
      ctx.stroke();
      ctx.fillStyle = '#20262c';
      ctx.beginPath();
      ctx.ellipse(side * 58, 74, 11, 15, 0, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#cfd6dc';
      ctx.beginPath();
      ctx.arc(side * 58, 74, 5, 0, 6.29);
      ctx.fill();
    }
    ctx.strokeStyle = '#3c444c';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 2); ctx.stroke();
  }

  // Tailplane and fin.
  ctx.fillStyle = '#d96a24';
  ctx.beginPath();
  ctx.moveTo(-86, 66);
  ctx.quadraticCurveTo(0, 50, 86, 66);
  ctx.quadraticCurveTo(84, 78, 60, 79);
  ctx.quadraticCurveTo(0, 74, -60, 79);
  ctx.quadraticCurveTo(-84, 78, -86, 66);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,10,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Fuselage.
  const bodyGrad = ctx.createLinearGradient(-36, 0, 36, 0);
  bodyGrad.addColorStop(0, '#cdbfa5');
  bodyGrad.addColorStop(0.32, '#f6ecd8');
  bodyGrad.addColorStop(0.58, '#fffaf0');
  bodyGrad.addColorStop(1, '#c4b294');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.bezierCurveTo(34, -72, 44, -40, 42, -6);
  ctx.bezierCurveTo(40, 30, 27, 60, 11, 80);
  ctx.quadraticCurveTo(0, 88, -11, 80);
  ctx.bezierCurveTo(-27, 60, -40, 30, -42, -6);
  ctx.bezierCurveTo(-44, -40, -34, -72, 0, -78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,90,60,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Teal cheatline and cargo door.
  ctx.fillStyle = '#177e7a';
  ctx.beginPath();
  ctx.moveTo(-35, 12);
  ctx.quadraticCurveTo(0, 22, 35, 12);
  ctx.lineTo(33, 26);
  ctx.quadraticCurveTo(0, 36, -33, 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(23,90,86,0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-17, 40, 34, 30);
  ctx.fillStyle = '#8a5a20';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('MAIL', 0, 59);

  // Vertical fin above the tail cone, with the amber kestrel flash.
  ctx.fillStyle = '#e8772a';
  ctx.beginPath();
  ctx.moveTo(-7, 84);
  ctx.quadraticCurveTo(-9, 34, 0, 8);
  ctx.quadraticCurveTo(9, 34, 7, 84);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,10,0.55)';
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(5, 44);
  ctx.lineTo(0, 38);
  ctx.lineTo(-5, 44);
  ctx.closePath();
  ctx.fill();

  // Canopy glass and pilot.
  const glass = ctx.createLinearGradient(-20, -74, 20, -26);
  glass.addColorStop(0, '#bfe6f7');
  glass.addColorStop(0.45, '#3f7ea6');
  glass.addColorStop(1, '#1d4258');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -42, 18, 22, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,66,0.8)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#5a3a28';
  ctx.beginPath();
  ctx.arc(0, -39, 8, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#7a4a2e';
  ctx.beginPath();
  ctx.ellipse(0, -46, 9, 5.5, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-7, -53, 5, 9, -0.5, 0, 6.29);
  ctx.fill();

  // Propeller blur at the nose.
  ctx.save();
  ctx.translate(0, -76);
  ctx.strokeStyle = 'rgba(40,44,50,0.34)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, 0, 88, 17, 0, 0, 6.29);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,44,50,0.55)';
  ctx.lineWidth = 5;
  const blade = time * (14 + state.throttle * 30);
  for (let i = 0; i < 3; i++) {
    const a = blade + (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 84, Math.sin(a) * 16);
    ctx.stroke();
  }
  ctx.fillStyle = '#b34f18';
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 8, 0, 0, 6.29);
  ctx.fill();
  ctx.restore();

  // Navigation lights: red left, green right, white tail strobe.
  const strobe = (time * 1.4) % 1 < 0.08;
  const navLight = (x, y, colour, r) => {
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 13;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    ctx.shadowBlur = 0;
  };
  navLight(-203, 8, '#ff3b30', 5);
  navLight(203, 8, '#2ee66b', 5);
  if (strobe) navLight(0, 88, '#ffffff', 5.5);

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
  ctx.strokeStyle = 'rgba(40,44,50,0.35)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(0, -58, 215, 34, 0, 0, 6.29);
  ctx.stroke();
  const blade = time * (14 + state.throttle * 30);
  ctx.strokeStyle = 'rgba(40,44,50,0.5)';
  ctx.lineWidth = 7;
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
  ctx.lineWidth = view.h * 0.035;
  ctx.beginPath();
  ctx.moveTo(-8, view.h);
  ctx.quadraticCurveTo(view.w * 0.10, view.h * 0.42, view.w * 0.20, -8);
  ctx.moveTo(view.w + 8, view.h);
  ctx.quadraticCurveTo(view.w * 0.90, view.h * 0.42, view.w * 0.80, -8);
  ctx.stroke();
}
