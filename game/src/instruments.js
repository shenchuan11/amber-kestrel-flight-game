// instruments.js — everything the pilot reads: crisp SPD / ALT / HDG tapes,
// compass ribbon, translucent center pitch ladder, objective guidance, ILS
// needles, warnings, the lit bottom instrument panel (with zero overlapping
// readouts, an Attitude Indicator, throttle quadrant, lamps & radar scope).

import { RUNWAY } from './missions.js';
import { KT, FT, FPM, DEG, wrapAngle, stallSpeed } from './flight-model.js';
import { terrainHeight } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pad3 = (n) => String(Math.round(n)).padStart(3, '0');

export function headingDeg(state) {
  return ((state.heading / DEG) % 360 + 360) % 360;
}

function panelBox(ctx, x, y, w, h, radius = 11, border = 'rgba(180,210,235,0.34)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = 'rgba(9,16,26,0.70)';
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.3;
  ctx.stroke();
}

export function drawHud(ctx, view, state, mission, camera, time) {
  drawCompassRibbon(ctx, view, state);
  drawSpeedTape(ctx, view, state);
  drawAltitudeTape(ctx, view, state);
  drawPitchLadder(ctx, view, state);
  drawObjectiveCard(ctx, view, state, mission);
  drawFlightStatusCard(ctx, view, state, mission);
  drawGuidanceArrow(ctx, view, state, mission);
  if (state.ringIndex >= mission.rings.length && state.mode === 'flying') {
    drawIlsNeedles(ctx, view, state);
  }
  drawWarnings(ctx, view, state, time);
  if (state.message && state.time < state.messageUntil) {
    drawMessageBanner(ctx, view, state.message, camera);
  }
  drawInstrumentPanel(ctx, view, state, mission, camera, time);
}

function drawCompassRibbon(ctx, view, state) {
  const w = Math.min(480, view.w * 0.42);
  const x = view.cx - w / 2;
  const y = 14;
  panelBox(ctx, x, y, w, 46, 11);
  const hdg = headingDeg(state);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 3, w - 8, 40, 8);
  ctx.clip();
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = view.cx + (d - (hdg - Math.round(hdg / 5) * 5)) * (w / 150);
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffe49e' : 'rgba(200,225,245,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(px, y + 33);
    ctx.lineTo(px, y + (major ? 21 : 27));
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      ctx.fillStyle = deg % 90 === 0 ? '#ffd76a' : '#dcecff';
      ctx.fillText(label, px, y + 17);
    }
  }
  ctx.restore();
  // Heading readout pill.
  ctx.fillStyle = '#0d1a26';
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(view.cx - 50, y + 38, 100, 28, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.font = '800 16px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${pad3(hdg)}°`, view.cx, y + 57);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(view.cx, y + 36);
  ctx.lineTo(view.cx - 6, y + 28);
  ctx.lineTo(view.cx + 6, y + 28);
  ctx.closePath();
  ctx.fill();
}

function drawSpeedTape(ctx, view, state) {
  const kt = state.speed * KT;
  const x = 18;
  const y = view.h * 0.255;
  const h = view.h * 0.40;
  panelBox(ctx, x, y, 80, h, 11);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, 74, h - 6, 8);
  ctx.clip();
  ctx.font = '700 12px ui-monospace, monospace';
  ctx.textAlign = 'left';
  const stallKt = stallSpeed(state) * KT;
  // Red stall band.
  const stallY = y + h / 2 + (kt - stallKt) * 2.05;
  ctx.fillStyle = 'rgba(255,64,54,0.42)';
  ctx.fillRect(x + 54, stallY, 22, h);
  for (let v = Math.floor((kt - 70) / 10) * 10; v < kt + 80; v += 10) {
    if (v < 0) continue;
    const py = y + h / 2 + (kt - v) * 2.05;
    ctx.strokeStyle = 'rgba(210,232,250,0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 52, py); ctx.lineTo(x + 68, py); ctx.stroke();
    ctx.fillStyle = 'rgba(232,244,255,0.88)';
    ctx.fillText(String(v), x + 10, py + 4);
  }
  ctx.restore();
  // Readout pill.
  ctx.fillStyle = '#0d1a26';
  ctx.strokeStyle = state.stall ? '#ff4f42' : '#4ce09f';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - 4, y + h / 2 - 20, 92, 40, 8);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = state.stall ? '#ff8f85' : '#96ffcf';
  ctx.font = '800 22px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(kt)}`, x + 31, y + h / 2 + 8);
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillStyle = '#b9d6ea';
  ctx.fillText('KT', x + 70, y + h / 2 + 6);
  // Header pill.
  ctx.fillStyle = 'rgba(9,16,26,0.78)';
  ctx.beginPath(); ctx.roundRect(x + 14, y - 24, 52, 19, 6); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('SPD', x + 40, y - 10);
}

function drawAltitudeTape(ctx, view, state) {
  const altFt = state.y * FT;
  const w = 90;
  const x = view.w - w - 18;
  const y = view.h * 0.255;
  const h = view.h * 0.40;
  panelBox(ctx, x, y, w, h, 11);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8);
  ctx.clip();
  ctx.font = '700 12px ui-monospace, monospace';
  ctx.textAlign = 'right';
  for (let v = Math.floor((altFt - 700) / 100) * 100; v < altFt + 800; v += 100) {
    if (v < 0) continue;
    const py = y + h / 2 + (altFt - v) * 0.205;
    ctx.strokeStyle = 'rgba(210,232,250,0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 8, py); ctx.lineTo(x + 22, py); ctx.stroke();
    ctx.fillStyle = 'rgba(232,244,255,0.88)';
    ctx.fillText(String(v), x + w - 9, py + 4);
  }
  ctx.restore();
  // Readout pill.
  ctx.fillStyle = '#0d1a26';
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - 8, y + h / 2 - 20, w + 12, 40, 8);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e0f4ff';
  ctx.font = '800 20px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(altFt)}`, x + w / 2 - 10, y + h / 2 + 7);
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillStyle = '#b9d6ea';
  ctx.fillText('FT', x + w - 12, y + h / 2 + 6);
  // Header pill.
  ctx.fillStyle = 'rgba(9,16,26,0.78)';
  ctx.beginPath(); ctx.roundRect(x + w / 2 - 26, y - 24, 52, 19, 6); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('ALT', x + w / 2, y - 10);
  // Compact V/S & AGL box below.
  const agl = Math.max(0, state.y - terrainHeight(state.x, state.z)) * FT;
  panelBox(ctx, x - 8, y + h + 10, w + 12, 48, 9);
  ctx.fillStyle = state.vs < -4 ? '#ff9d94' : '#e6f4ff';
  ctx.font = '800 13px ui-monospace, monospace';
  ctx.fillText(`${state.vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(state.vs * FPM))} fpm`, x + w / 2 - 2, y + h + 30);
  ctx.fillStyle = agl < 260 ? '#ffd76a' : '#9fc6e8';
  ctx.font = '700 12px ui-monospace, monospace';
  ctx.fillText(`AGL ${Math.round(agl)} ft`, x + w / 2 - 2, y + h + 49);
}

/** Sleek translucent glass-HUD pitch ladder & bore sight reticle, leaving
 *  the central sky and mountains completely unobstructed. */
function drawPitchLadder(ctx, view, state) {
  const cx = view.cx;
  const cy = view.h * 0.41;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank * 0.86);
  const pxPerDeg = view.h * 0.0085;
  ctx.strokeStyle = 'rgba(255,250,235,0.44)';
  ctx.fillStyle = 'rgba(255,250,235,0.58)';
  ctx.font = '700 10px ui-monospace, monospace';
  ctx.lineWidth = 1.6;
  ctx.textBaseline = 'middle';

  for (const deg of [-15, -10, -5, 0, 5, 10, 15]) {
    const py = (state.pitch / DEG - deg) * pxPerDeg;
    if (Math.abs(py) > view.h * 0.16) continue;
    const isZero = deg === 0;
    const inner = isZero ? 36 : 42;
    const outer = isZero ? 94 : 68;
    ctx.setLineDash(deg < 0 ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(-outer, py);
    ctx.lineTo(-inner, py);
    ctx.moveTo(inner, py);
    ctx.lineTo(outer, py);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!isZero) {
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.abs(deg)), -outer - 5, py);
      ctx.textAlign = 'left';
      ctx.fillText(String(Math.abs(deg)), outer + 5, py);
    }
  }
  ctx.restore();

  // Subtle fixed aircraft datum symbol at center-horizon.
  ctx.strokeStyle = 'rgba(255,215,106,0.78)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy);
  ctx.lineTo(cx - 9, cy);
  ctx.lineTo(cx - 5, cy + 6);
  ctx.moveTo(cx + 24, cy);
  ctx.lineTo(cx + 9, cy);
  ctx.lineTo(cx + 5, cy + 6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,215,106,0.9)';
  ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 6.29); ctx.fill();
  ctx.lineCap = 'butt';
}

export function objectiveTarget(state, mission) {
  const ring = mission.rings[state.ringIndex];
  if (ring) return { x: ring.x, y: ring.y, z: ring.z, label: `Ring ${state.ringIndex + 1}` };
  return { x: RUNWAY.x, y: 60, z: RUNWAY.zNear + 190, label: 'Runway 36' };
}

function drawObjectiveCard(ctx, view, state, mission) {
  const target = objectiveTarget(state, mission);
  const dist = Math.hypot(target.x - state.x, target.z - state.z);
  const x = 18;
  const y = 14;
  panelBox(ctx, x, y, 240, 96, 11);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText(mission.name.toUpperCase(), x + 14, y + 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px system-ui, sans-serif';
  const ringsText = state.mode === 'ended'
    ? '✓ Sortie complete'
    : state.ringIndex < mission.rings.length
      ? `◎ ${target.label} of ${mission.rings.length}`
      : '✈ Land on Runway 36';
  ctx.fillText(ringsText, x + 14, y + 48);
  ctx.fillStyle = '#bfe0f7';
  ctx.font = '700 14px ui-monospace, monospace';
  const altDiff = Math.round((target.y - state.y) * FT);
  ctx.fillText(state.mode === 'ended'
    ? 'Parked on the strip'
    : `${(dist / 1000).toFixed(1)} km · ${altDiff >= 0 ? '+' : ''}${altDiff} ft`, x + 14, y + 69);
  // Ring progress pips.
  for (let i = 0; i < mission.rings.length; i++) {
    ctx.fillStyle = i < state.ringsPassed ? '#39e08c' : i === state.ringIndex ? '#ffc93c' : 'rgba(160,190,215,0.38)';
    ctx.beginPath();
    ctx.arc(x + 20 + i * 22, y + 85, 6, 0, 6.29);
    ctx.fill();
  }
  void view;
}

function drawFlightStatusCard(ctx, view, state, mission) {
  const w = 224;
  const x = view.w - w - 18;
  const y = 14;
  panelBox(ctx, x, y, w, 96, 11);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText('SCORE', x + 14, y + 23);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(String(state.score), x + w - 14, y + 26);
  ctx.textAlign = 'left';
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  ctx.fillStyle = '#bfe0f7';
  ctx.font = '700 13px ui-monospace, monospace';
  ctx.fillText(`⏱ ${mins}:${String(secs).padStart(2, '0')}  par ${Math.floor(mission.parSeconds / 60)}:${String(mission.parSeconds % 60).padStart(2, '0')}`, x + 14, y + 48);
  // Fuel bar.
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('FUEL', x + 14, y + 69);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 56, y + 58, w - 110, 12, 6); ctx.fill();
  ctx.fillStyle = state.fuel < 14 ? '#ff4f42' : state.fuel < 30 ? '#ffb02e' : '#39e08c';
  ctx.beginPath(); ctx.roundRect(x + 56, y + 58, (w - 110) * clamp(state.fuel / 100, 0, 1), 12, 6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(state.fuel)}%`, x + w - 14, y + 69);
  // Cargo integrity.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('MAIL', x + 14, y + 88);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 56, y + 77, w - 110, 12, 6); ctx.fill();
  ctx.fillStyle = state.cargo < 45 ? '#ff4f42' : '#7fd4ff';
  ctx.beginPath(); ctx.roundRect(x + 56, y + 77, (w - 110) * clamp(state.cargo / 100, 0, 1), 12, 6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(state.cargo)}%`, x + w - 14, y + 88);
}

function drawGuidanceArrow(ctx, view, state, mission) {
  if (state.mode !== 'flying') return;
  const target = objectiveTarget(state, mission);
  const bearing = Math.atan2(target.x - state.x, target.z - state.z);
  const rel = wrapAngle(bearing - state.heading);
  const cx = view.cx;
  const cy = view.h * 0.41;
  const r = Math.min(118, view.h * 0.16);
  const ax = cx + Math.sin(rel) * r;
  const ay = cy - Math.cos(rel) * r;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(rel);
  ctx.fillStyle = state.ringIndex < mission.rings.length ? '#ffc93c' : '#39e08c';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, 8);
  ctx.lineTo(0, 3);
  ctx.lineTo(-9, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawIlsNeedles(ctx, view, state) {
  const cx = view.cx;
  const cy = view.h * 0.41;
  const r = Math.min(72, view.h * 0.10);
  const lateral = clamp((RUNWAY.x - state.x) / 260, -1, 1);
  const idealY = Math.tan(3.2 * DEG) * Math.max(0, -state.z);
  const vertical = clamp((idealY - state.y) / 90, -1, 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 5]);
  ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ff6ad5';
  ctx.shadowColor = '#ff6ad5';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(cx + lateral * r * 0.8, cy - r - 10);
  ctx.lineTo(cx + lateral * r * 0.8 - 7, cy - r - 22);
  ctx.lineTo(cx + lateral * r * 0.8 + 7, cy - r - 22);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + r + 10, cy + vertical * r * 0.8);
  ctx.lineTo(cx + r + 22, cy + vertical * r * 0.8 - 7);
  ctx.lineTo(cx + r + 22, cy + vertical * r * 0.8 + 7);
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffc4ee';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ILS', cx, cy - r - 30);
}

function drawWarnings(ctx, view, state, time) {
  const warnings = [];
  if (state.stall) warnings.push({ text: '⚠ STALL — nose down, add power', colour: '#ff4f42' });
  if (state.inShear) warnings.push({ text: '⚠ WIND SHEAR — airspeed falling, full power', colour: '#ff9d2e' });
  if (state.fuel <= 0 && state.mode === 'flying') warnings.push({ text: '⚠ FUEL EXHAUSTED — glide to the strip', colour: '#ff4f42' });
  else if (state.fuel < 13 && state.mode === 'flying') warnings.push({ text: '⚠ LOW FUEL', colour: '#ffb02e' });
  const agl = state.y - terrainHeight(state.x, state.z);
  if (state.mode === 'flying' && agl < 55 && state.vs < -4.5) {
    warnings.push({ text: '⚠ SINK RATE — pull up', colour: '#ff4f42' });
  }
  if (state.mode === 'flying' && agl < 190 && !state.gearDown && state.speed * KT < 92) {
    warnings.push({ text: 'GEAR UP — press G before landing', colour: '#ffb02e' });
  }
  warnings.slice(0, 2).forEach((warning, i) => {
    if (Math.sin(time * 7) < -0.88 && i === 0) return;
    const y = view.h * 0.14 + i * 40;
    ctx.font = '800 17px system-ui, sans-serif';
    const w = ctx.measureText(warning.text).width + 36;
    ctx.fillStyle = 'rgba(28,8,8,0.82)';
    ctx.strokeStyle = warning.colour;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(view.cx - w / 2, y - 22, w, 34, 9);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = warning.colour;
    ctx.textAlign = 'center';
    ctx.fillText(warning.text, view.cx, y + 1);
  });
}

function drawMessageBanner(ctx, view, text, camera) {
  const panelH = camera === 'cockpit' ? Math.min(184, view.h * 0.25) : Math.min(114, view.h * 0.158);
  ctx.font = '700 15px system-ui, sans-serif';
  const w = Math.min(view.w * 0.72, ctx.measureText(text).width + 36);
  const y = view.h - panelH - 18;
  ctx.fillStyle = 'rgba(9,18,26,0.78)';
  ctx.strokeStyle = 'rgba(255,215,106,0.52)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(view.cx - w / 2, y - 20, w, 30, 8);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff5d8';
  ctx.textAlign = 'center';
  ctx.fillText(text, view.cx, y);
}

/** The lit instrument panel along the bottom: round gauges with zero
 *  overlapping text, Attitude Indicator, compass rose, throttle quadrant,
 *  gear/flap lamps and the radar scope. */
export function drawInstrumentPanel(ctx, view, state, mission, camera, time) {
  const panelH = camera === 'cockpit' ? Math.min(184, view.h * 0.25) : Math.min(114, view.h * 0.158);
  const y = view.h - panelH;
  const grad = ctx.createLinearGradient(0, y, 0, view.h);
  grad.addColorStop(0, '#27303b');
  grad.addColorStop(0.14, '#181f28');
  grad.addColorStop(1, '#0b1016');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, view.w, panelH);
  // Burnt-orange & brass accent trim.
  ctx.fillStyle = '#e87826';
  ctx.fillRect(0, y, view.w, 3);
  ctx.fillStyle = 'rgba(255,215,106,0.45)';
  ctx.fillRect(0, y + 3, view.w, 1);

  // Subtle rivets along upper bezel.
  ctx.fillStyle = 'rgba(200,215,228,0.38)';
  for (let x = 22; x < view.w; x += 72) {
    ctx.beginPath(); ctx.arc(x, y + 11, 1.8, 0, 6.29); ctx.fill();
  }

  const cy = y + panelH * 0.56;
  const r = Math.min(43, panelH * 0.365);
  const startX = Math.max(66, view.w * 0.068);
  const gap = Math.min(126, (view.w - startX * 2 - 190) / 6);

  drawRoundGauge(ctx, startX, cy, r, 'SPD', `${Math.round(state.speed * KT)}`, 'KT',
    clamp(state.speed * KT / 180, 0, 1), '#5ef2b2');
  drawRoundGauge(ctx, startX + gap, cy, r, 'ALT', `${Math.round(state.y * FT)}`, 'FT',
    clamp((state.y * FT % 1000) / 1000, 0, 1), '#7fd4ff');
  drawPanelAttitude(ctx, startX + gap * 2, cy, r, state);
  drawCompassRose(ctx, startX + gap * 3, cy, r, state);
  drawRoundGauge(ctx, startX + gap * 4, cy, r, 'V/S', `${Math.round(state.vs * FPM)}`, 'FPM',
    clamp(0.5 + state.vs * FPM / 4000, 0, 1), '#ffd76a');
  drawRoundGauge(ctx, startX + gap * 5, cy, r, 'FUEL', `${Math.round(state.fuel)}%`, '',
    clamp(state.fuel / 100, 0, 1), state.fuel < 14 ? '#ff5f52' : '#4ce09f');

  const quadX = startX + gap * 5 + r * 2.05;
  drawThrottleQuadrant(ctx, quadX, y, panelH, state);
  drawGearFlapLamps(ctx, quadX + 62, cy, state, time);
  drawRadarScope(ctx, view.w - panelH * 0.50 - 20, y + panelH * 0.48, panelH * 0.365, state, mission, time);
}

function drawPanelAttitude(ctx, cx, cy, r, state) {
  ctx.fillStyle = '#090e14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, 0, 6.29);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank);
  const pitchPx = state.pitch / DEG * (r * 0.036);
  ctx.fillStyle = '#3d86c6';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7c5c36';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  for (const deg of [-10, 10]) {
    const py = pitchPx - deg * (r * 0.036);
    ctx.beginPath(); ctx.moveTo(-r * 0.28, py); ctx.lineTo(r * 0.28, py); ctx.stroke();
  }
  ctx.restore();

  // Fixed miniature wings symbol.
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.48, cy);
  ctx.lineTo(cx - r * 0.16, cy);
  ctx.moveTo(cx + r * 0.16, cy);
  ctx.lineTo(cx + r * 0.48, cy);
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 6.29); ctx.fill();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, r - 2.5, 0, 6.29); ctx.stroke();
}

function drawRoundGauge(ctx, cx, cy, r, label, value, unit, fraction, colour) {
  ctx.fillStyle = '#090e14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, 6.29); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? '#e8f4ff' : 'rgba(200,220,240,0.48)';
    ctx.lineWidth = i % 5 === 0 ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.73, cy + Math.sin(a) * r * 0.73);
    ctx.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.shadowColor = colour;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needle) * r * 0.14, cy - Math.sin(needle) * r * 0.14);
  ctx.lineTo(cx + Math.cos(needle) * r * 0.70, cy + Math.sin(needle) * r * 0.70);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.10, 0, 6.29); ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${Math.max(9, Math.round(r * 0.24))}px system-ui, sans-serif`;
  ctx.fillText(label, cx, cy - r * 0.36);

  // Recessed readout pill so digits never collide with ticks or rim.
  const pw = r * 1.32;
  const ph = Math.max(15, r * 0.44);
  const py = cy + r * 0.28;
  ctx.fillStyle = 'rgba(9,16,24,0.92)';
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, py, pw, ph, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.max(10, Math.round(r * 0.30))}px ui-monospace, monospace`;
  ctx.fillText(value, cx, py + ph * 0.73);

  if (unit) {
    ctx.fillStyle = '#8fb6d4';
    ctx.font = `700 ${Math.max(8, Math.round(r * 0.19))}px system-ui, sans-serif`;
    ctx.fillText(unit, cx, cy + r * 0.90);
  }
}

function drawCompassRose(ctx, cx, cy, r, state) {
  ctx.fillStyle = '#090e14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();
  const hdg = headingDeg(state);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-hdg * DEG);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 15) {
    const a = d * DEG - Math.PI / 2;
    const major = d % 90 === 0;
    ctx.strokeStyle = major ? '#ffd76a' : 'rgba(200,220,240,0.52)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74);
    ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
    ctx.stroke();
    if (d % 90 === 0) {
      const label = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : 'W';
      ctx.fillStyle = d === 0 ? '#ff6b60' : '#dcecff';
      ctx.font = `800 ${Math.max(8, Math.round(r * 0.24))}px system-ui, sans-serif`;
      ctx.fillText(label, Math.cos(a) * r * 0.57, Math.sin(a) * r * 0.57);
    }
  }
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  // Top lubber triangle.
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r - 1);
  ctx.lineTo(cx - 5.5, cy - r + 9);
  ctx.lineTo(cx + 5.5, cy - r + 9);
  ctx.closePath(); ctx.fill();
  // Clean centered pill so digits never collide with cardinal letters.
  const pw = r * 1.12;
  const ph = Math.max(16, r * 0.42);
  ctx.fillStyle = '#0d1a26';
  ctx.strokeStyle = 'rgba(255,215,106,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.font = `800 ${Math.max(10, Math.round(r * 0.29))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${pad3(hdg)}°`, cx, cy + ph * 0.24);
}

function drawThrottleQuadrant(ctx, x, panelY, panelH, state) {
  const trackH = panelH * 0.54;
  const trackY = panelY + panelH * 0.24;
  ctx.fillStyle = '#090e14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(x - 12, trackY - 7, 24, trackH + 14, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x - 3, trackY, 6, trackH);
  // Subtle amber fill bar up to lever.
  const fillH = state.throttle * trackH;
  ctx.fillStyle = 'rgba(240,131,47,0.45)';
  ctx.fillRect(x - 3, trackY + trackH - fillH, 6, fillH);
  const leverY = trackY + (1 - state.throttle) * trackH;
  ctx.fillStyle = '#f0832f';
  ctx.shadowColor = '#f0832f';
  ctx.shadowBlur = 7;
  ctx.beginPath(); ctx.roundRect(x - 15, leverY - 7, 30, 14, 6); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', x, panelY + panelH - 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 11px ui-monospace, monospace';
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, x, trackY - 12);
}

function drawGearFlapLamps(ctx, x, cy, state, time) {
  const lamp = (lx, ly, on, colour, label) => {
    ctx.fillStyle = on ? colour : '#1d252e';
    ctx.strokeStyle = on ? colour : '#4f5f6e';
    ctx.lineWidth = 1.4;
    if (on) { ctx.shadowColor = colour; ctx.shadowBlur = 8; }
    ctx.beginPath(); ctx.roundRect(lx - 22, ly - 10, 44, 20, 5); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = on ? '#0e161d' : '#7d8fa0';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + 4);
  };
  lamp(x, cy - 26, state.gearDown, '#4ce09f', 'GEAR');
  lamp(x, cy, state.flaps > 0, '#7fd4ff', 'FLAP');
  lamp(x, cy + 26, state.braking, '#ffb02e', 'BRK');
  void time;
}

function drawRadarScope(ctx, cx, cy, r, state, mission, time) {
  ctx.fillStyle = '#04140d';
  ctx.strokeStyle = '#328562';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(57,224,140,0.32)';
  ctx.lineWidth = 1.1;
  for (const f of [0.36, 0.68]) {
    ctx.beginPath(); ctx.arc(cx, cy, r * f, 0, 6.29); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  // Sweep.
  const sweep = (time * 0.9) % (Math.PI * 2);
  const sweepGrad = ctx.createConicGradient ? ctx.createConicGradient(sweep, cx, cy) : null;
  if (sweepGrad) {
    sweepGrad.addColorStop(0, 'rgba(57,224,140,0.32)');
    sweepGrad.addColorStop(0.14, 'rgba(57,224,140,0)');
    sweepGrad.addColorStop(1, 'rgba(57,224,140,0)');
    ctx.fillStyle = sweepGrad;
    ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, 6.29); ctx.fill();
  }
  const range = 4200;
  const plot = (wx, wz, colour, size, ring = false) => {
    const dx = wx - state.x;
    const dz = wz - state.z;
    const cos = Math.cos(state.heading);
    const sin = Math.sin(state.heading);
    const right = dx * cos - dz * sin;
    const fwd = dx * sin + dz * cos;
    let px = cx + (right / range) * r;
    let py = cy - (fwd / range) * r;
    const d = Math.hypot(px - cx, py - cy);
    if (d > r - 5) {
      px = cx + ((px - cx) / d) * (r - 5);
      py = cy + ((py - cy) / d) * (r - 5);
    }
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(px, py, size, 0, 6.29); ctx.fill();
    if (ring) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(px, py, size + 4, 0, 6.29); ctx.stroke();
    }
    ctx.shadowBlur = 0;
  };
  plot(RUNWAY.x, (RUNWAY.zNear + RUNWAY.zFar) / 2, '#ffffff', 3.2);
  mission.shearZones.forEach((zone) => plot(zone.x, zone.z, '#ff9500', 4.6));
  mission.rings.forEach((ring, i) => {
    if (i < state.ringIndex) plot(ring.x, ring.z, '#2e7d5b', 2.4);
    else if (i === state.ringIndex) plot(ring.x, ring.z, '#ffc93c', 3.8, true);
    else plot(ring.x, ring.z, '#7fd4ff', 2.8);
  });
  // Own ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx - 5, cy + 5.5);
  ctx.lineTo(cx + 5, cy + 5.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7dffbe';
  ctx.font = '800 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RADAR', cx, cy + r + 11);
}
