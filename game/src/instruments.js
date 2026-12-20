// instruments.js — everything the pilot reads: big SPD / ALT / HDG tapes,
// compass ribbon, artificial horizon, objective guidance, ILS needles,
// warnings, the lit round-gauge instrument panel and the moving-map radar.

import { RUNWAY } from './missions.js';
import { KT, FT, FPM, DEG, wrapAngle, stallSpeed } from './flight-model.js';
import { terrainHeight } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pad3 = (n) => String(Math.round(n)).padStart(3, '0');

export function headingDeg(state) {
  return ((state.heading / DEG) % 360 + 360) % 360;
}

function panelBox(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = 'rgba(10,18,28,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,240,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawHud(ctx, view, state, mission, camera, time) {
  drawCompassRibbon(ctx, view, state);
  drawSpeedTape(ctx, view, state);
  drawAltitudeTape(ctx, view, state);
  drawArtificialHorizon(ctx, view, state);
  drawObjectiveCard(ctx, view, state, mission);
  drawFlightStatusCard(ctx, view, state, mission);
  drawGuidanceArrow(ctx, view, state, mission);
  if (state.ringIndex >= mission.rings.length && state.mode === 'flying') {
    drawIlsNeedles(ctx, view, state);
  }
  drawWarnings(ctx, view, state, time);
  if (state.message && state.time < state.messageUntil) {
    drawMessageBanner(ctx, view, state.message);
  }
  drawInstrumentPanel(ctx, view, state, mission, camera, time);
}

function drawCompassRibbon(ctx, view, state) {
  const w = Math.min(520, view.w * 0.46);
  const x = view.cx - w / 2;
  const y = 14;
  panelBox(ctx, x, y, w, 52, 12);
  const hdg = headingDeg(state);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, w - 8, 44, 9);
  ctx.clip();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = view.cx + (d - (hdg - Math.round(hdg / 5) * 5)) * (w / 150);
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffe9a8' : 'rgba(190,220,245,0.6)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + 34);
    ctx.lineTo(px, y + (major ? 20 : 27));
    ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
      ctx.fillStyle = deg % 90 === 0 ? '#ffd76a' : '#d7ecff';
      ctx.fillText(label, px, y + 17);
    }
  }
  ctx.restore();
  // Heading readout box.
  ctx.fillStyle = '#0b2a1e';
  ctx.strokeStyle = '#39e08c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(view.cx - 58, y + 40, 116, 34, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7dffbe';
  ctx.font = '800 21px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`HDG ${pad3(hdg)}°`, view.cx, y + 64);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(view.cx, y + 38);
  ctx.lineTo(view.cx - 7, y + 28);
  ctx.lineTo(view.cx + 7, y + 28);
  ctx.closePath();
  ctx.fill();
}

function drawSpeedTape(ctx, view, state) {
  const kt = state.speed * KT;
  const x = 18;
  const y = view.h * 0.24;
  const h = view.h * 0.42;
  panelBox(ctx, x, y, 92, h, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, 86, h - 6, 9);
  ctx.clip();
  ctx.font = '700 14px ui-monospace, monospace';
  ctx.textAlign = 'left';
  const stallKt = stallSpeed(state) * KT;
  // Red stall band.
  const stallY = y + h / 2 + (kt - stallKt) * 2.1;
  ctx.fillStyle = 'rgba(255,59,48,0.35)';
  ctx.fillRect(x + 58, stallY, 30, h);
  for (let v = Math.floor((kt - 70) / 10) * 10; v < kt + 80; v += 10) {
    if (v < 0) continue;
    const py = y + h / 2 + (kt - v) * 2.1;
    ctx.strokeStyle = '#cfe9ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 58, py); ctx.lineTo(x + 76, py); ctx.stroke();
    ctx.fillStyle = '#e6f4ff';
    ctx.fillText(String(v), x + 12, py + 5);
  }
  ctx.restore();
  ctx.fillStyle = '#0b2a1e';
  ctx.strokeStyle = '#39e08c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - 4, y + h / 2 - 24, 104, 48, 9);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7dffbe';
  ctx.font = '800 24px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(kt)}`, x + 34, y + h / 2 + 9);
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('KT', x + 78, y + h / 2 + 8);
  ctx.fillStyle = 'rgba(10,18,28,0.78)';
  ctx.beginPath(); ctx.roundRect(x + 18, y - 26, 56, 20, 7); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('SPD', x + 46, y - 11);
}

function drawAltitudeTape(ctx, view, state) {
  const altFt = state.y * FT;
  const w = 104;
  const x = view.w - w - 18;
  const y = view.h * 0.24;
  const h = view.h * 0.42;
  panelBox(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 9);
  ctx.clip();
  ctx.font = '700 13px ui-monospace, monospace';
  ctx.textAlign = 'right';
  for (let v = Math.floor((altFt - 700) / 100) * 100; v < altFt + 800; v += 100) {
    if (v < 0) continue;
    const py = y + h / 2 + (altFt - v) * 0.21;
    ctx.strokeStyle = '#cfe9ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 8, py); ctx.lineTo(x + 26, py); ctx.stroke();
    ctx.fillStyle = '#e6f4ff';
    ctx.fillText(String(v), x + w - 10, py + 5);
  }
  ctx.restore();
  ctx.fillStyle = '#0b2a1e';
  ctx.strokeStyle = '#39e08c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x - 8, y + h / 2 - 24, w + 12, 48, 9);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7dffbe';
  ctx.font = '800 23px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(altFt)}`, x + w / 2 - 8, y + h / 2 + 9);
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('FT', x + w - 12, y + h / 2 + 8);
  ctx.fillStyle = 'rgba(10,18,28,0.78)';
  ctx.beginPath(); ctx.roundRect(x + w / 2 - 28, y - 26, 56, 20, 7); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('ALT', x + w / 2, y - 11);
  // Vertical speed and height above ground under the tape.
  const agl = Math.max(0, state.y - terrainHeight(state.x, state.z)) * FT;
  panelBox(ctx, x - 8, y + h + 12, w + 12, 54, 10);
  ctx.fillStyle = state.vs < -4 ? '#ff9d94' : '#d7ecff';
  ctx.font = '800 16px ui-monospace, monospace';
  ctx.fillText(`${state.vs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(state.vs * FPM))} fpm`, x + w / 2, y + h + 35);
  ctx.fillStyle = agl < 260 ? '#ffd76a' : '#9fc6e8';
  ctx.font = '700 13px ui-monospace, monospace';
  ctx.fillText(`AGL ${Math.round(agl)} ft`, x + w / 2, y + h + 56);
}

function drawArtificialHorizon(ctx, view, state) {
  const cx = view.cx;
  const cy = view.h * 0.315;
  const r = Math.min(56, view.h * 0.078);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 6.29);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank);
  const pitchPx = state.pitch / DEG * 2.4;
  ctx.fillStyle = 'rgba(70,150,225,0.88)';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = 'rgba(122,92,52,0.92)';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  for (const deg of [-20, -10, 10, 20]) {
    const py = pitchPx - deg * 2.4;
    const half = deg % 20 === 0 ? r * 0.34 : r * 0.22;
    ctx.beginPath(); ctx.moveTo(-half, py); ctx.lineTo(half, py); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(220,240,255,0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.12, cy + 8);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.12, cy + 8);
  ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 6.29); ctx.fill();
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
  panelBox(ctx, x, y, 252, 104, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(mission.name.toUpperCase(), x + 14, y + 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 19px system-ui, sans-serif';
  const ringsText = state.mode === 'ended'
    ? '✓ Sortie complete'
    : state.ringIndex < mission.rings.length
      ? `◎ ${target.label} of ${mission.rings.length}`
      : '✈ Land on the strip';
  ctx.fillText(ringsText, x + 14, y + 53);
  ctx.fillStyle = '#bfe0f7';
  ctx.font = '700 15px ui-monospace, monospace';
  const altDiff = Math.round((target.y - state.y) * FT);
  ctx.fillText(state.mode === 'ended'
    ? 'Parked on the strip'
    : `${(dist / 1000).toFixed(1)} km · ${altDiff >= 0 ? '+' : ''}${altDiff} ft`, x + 14, y + 76);
  // Ring progress pips.
  for (let i = 0; i < mission.rings.length; i++) {
    ctx.fillStyle = i < state.ringsPassed ? '#39e08c' : i === state.ringIndex ? '#ffc93c' : 'rgba(160,190,215,0.45)';
    ctx.beginPath();
    ctx.arc(x + 20 + i * 24, y + 93, 7, 0, 6.29);
    ctx.fill();
  }
  void view;
}

function drawFlightStatusCard(ctx, view, state, mission) {
  const w = 236;
  const x = view.w - w - 18;
  const y = 14;
  panelBox(ctx, x, y, w, 104, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('SCORE', x + 14, y + 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(String(state.score), x + w - 14, y + 30);
  ctx.textAlign = 'left';
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  ctx.fillStyle = '#bfe0f7';
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.fillText(`⏱ ${mins}:${String(secs).padStart(2, '0')}  par ${Math.floor(mission.parSeconds / 60)}:${String(mission.parSeconds % 60).padStart(2, '0')}`, x + 14, y + 55);
  // Fuel bar.
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('FUEL', x + 14, y + 79);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 62, y + 66, w - 118, 15, 7); ctx.fill();
  ctx.fillStyle = state.fuel < 14 ? '#ff3b30' : state.fuel < 30 ? '#ffb02e' : '#39e08c';
  ctx.beginPath(); ctx.roundRect(x + 62, y + 66, (w - 118) * clamp(state.fuel / 100, 0, 1), 15, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px ui-monospace, monospace';
  ctx.fillText(`${Math.round(state.fuel)}%`, x + w - 48, y + 79);
  // Cargo integrity.
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('MAIL', x + 14, y + 99);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 62, y + 86, w - 118, 13, 6); ctx.fill();
  ctx.fillStyle = state.cargo < 45 ? '#ff3b30' : '#7fd4ff';
  ctx.beginPath(); ctx.roundRect(x + 62, y + 86, (w - 118) * clamp(state.cargo / 100, 0, 1), 13, 6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14px ui-monospace, monospace';
  ctx.fillText(`${Math.round(state.cargo)}%`, x + w - 48, y + 98);
}

function drawGuidanceArrow(ctx, view, state, mission) {
  if (state.mode !== 'flying') return;
  const target = objectiveTarget(state, mission);
  const bearing = Math.atan2(target.x - state.x, target.z - state.z);
  const rel = wrapAngle(bearing - state.heading);
  const cx = view.cx;
  const cy = view.h * 0.315;
  const r = Math.min(84, view.h * 0.118);
  const ax = cx + Math.sin(rel) * r;
  const ay = cy - Math.cos(rel) * r;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(rel);
  ctx.fillStyle = state.ringIndex < mission.rings.length ? '#ffc93c' : '#39e08c';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 9);
  ctx.lineTo(0, 3);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawIlsNeedles(ctx, view, state) {
  const cx = view.cx;
  const cy = view.h * 0.315;
  const r = Math.min(56, view.h * 0.078);
  const lateral = clamp((RUNWAY.x - state.x) / 260, -1, 1);
  const idealY = Math.tan(3.2 * DEG) * Math.max(0, -state.z);
  const vertical = clamp((idealY - state.y) / 90, -1, 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 5]);
  ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ff5fd2';
  ctx.shadowColor = '#ff5fd2';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(cx + lateral * r * 0.8, cy - r - 14);
  ctx.lineTo(cx + lateral * r * 0.8 - 8, cy - r - 28);
  ctx.lineTo(cx + lateral * r * 0.8 + 8, cy - r - 28);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + r + 14, cy + vertical * r * 0.8);
  ctx.lineTo(cx + r + 28, cy + vertical * r * 0.8 - 8);
  ctx.lineTo(cx + r + 28, cy + vertical * r * 0.8 + 8);
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffb7e6';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ILS', cx, cy - r - 38);
}

function drawWarnings(ctx, view, state, time) {
  const warnings = [];
  if (state.stall) warnings.push({ text: '⚠ STALL — nose down, add power', colour: '#ff3b30' });
  if (state.inShear) warnings.push({ text: '⚠ WIND SHEAR — airspeed falling, full power', colour: '#ff9500' });
  if (state.fuel <= 0 && state.mode === 'flying') warnings.push({ text: '⚠ FUEL EXHAUSTED — glide to the strip', colour: '#ff3b30' });
  else if (state.fuel < 13 && state.mode === 'flying') warnings.push({ text: '⚠ LOW FUEL', colour: '#ffb02e' });
  const agl = state.y - terrainHeight(state.x, state.z);
  if (state.mode === 'flying' && agl < 55 && state.vs < -4.5) {
    warnings.push({ text: '⚠ SINK RATE — pull up', colour: '#ff3b30' });
  }
  if (state.mode === 'flying' && agl < 190 && !state.gearDown && state.speed * KT < 92) {
    warnings.push({ text: 'GEAR UP — press G before landing', colour: '#ffb02e' });
  }
  warnings.slice(0, 2).forEach((warning, i) => {
    if (Math.sin(time * 7) < -0.88 && i === 0) return; // brief flash
    const y = view.h * 0.155 + i * 46;
    ctx.font = '800 21px system-ui, sans-serif';
    const w = ctx.measureText(warning.text).width + 44;
    ctx.fillStyle = 'rgba(30,6,6,0.78)';
    ctx.strokeStyle = warning.colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(view.cx - w / 2, y - 27, w, 40, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = warning.colour;
    ctx.textAlign = 'center';
    ctx.fillText(warning.text, view.cx, y + 2);
  });
}

function drawMessageBanner(ctx, view, text) {
  ctx.font = '800 20px system-ui, sans-serif';
  const w = Math.min(view.w * 0.86, ctx.measureText(text).width + 48);
  const y = view.h - (view.h > 640 ? 168 : 138);
  ctx.fillStyle = 'rgba(8,24,20,0.82)';
  ctx.strokeStyle = 'rgba(57,224,140,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(view.cx - w / 2, y - 28, w, 42, 11);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c9ffe2';
  ctx.textAlign = 'center';
  ctx.fillText(text, view.cx, y);
}

/** The lit instrument panel along the bottom: round gauges, throttle
 *  quadrant, gear/flap lamps and the radar scope. */
export function drawInstrumentPanel(ctx, view, state, mission, camera, time) {
  const panelH = camera === 'cockpit' ? Math.min(196, view.h * 0.27) : Math.min(122, view.h * 0.17);
  const y = view.h - panelH;
  const grad = ctx.createLinearGradient(0, y, 0, view.h);
  grad.addColorStop(0, '#2a323c');
  grad.addColorStop(0.14, '#1b222b');
  grad.addColorStop(1, '#0d1218');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, view.w, panelH);
  ctx.fillStyle = '#f0832f';
  ctx.fillRect(0, y, view.w, 4);
  // Rivets.
  ctx.fillStyle = 'rgba(200,215,228,0.5)';
  for (let x = 16; x < view.w; x += 64) {
    ctx.beginPath(); ctx.arc(x, y + 13, 2.4, 0, 6.29); ctx.fill();
  }

  const cy = y + panelH * 0.56;
  const r = panelH * 0.34;
  const startX = Math.max(70, view.w * 0.07);
  const gap = Math.min(148, (view.w - startX * 2) / 6.4);
  drawRoundGauge(ctx, startX, cy, r, 'SPD', `${Math.round(state.speed * KT)}`, 'KT',
    clamp(state.speed * KT / 180, 0, 1), '#7dffbe');
  drawRoundGauge(ctx, startX + gap, cy, r, 'ALT', `${Math.round(state.y * FT)}`, 'FT',
    clamp((state.y * FT % 1000) / 1000, 0, 1), '#7fd4ff');
  drawCompassRose(ctx, startX + gap * 2, cy, r, state);
  drawRoundGauge(ctx, startX + gap * 3, cy, r, 'V/S', `${Math.round(state.vs * FPM)}`, 'FPM',
    clamp(0.5 + state.vs * FPM / 4000, 0, 1), '#ffd76a');
  drawRoundGauge(ctx, startX + gap * 4, cy, r, 'FUEL', `${Math.round(state.fuel)}%`, state.fuel < 14 ? 'LOW' : 'TANKS',
    clamp(state.fuel / 100, 0, 1), state.fuel < 14 ? '#ff6b60' : '#39e08c');

  drawThrottleQuadrant(ctx, startX + gap * 5, y, panelH, state);
  drawGearFlapLamps(ctx, startX + gap * 5 + 64, cy, state, time);
  drawRadarScope(ctx, view.w - panelH * 0.52 - 18, cy, panelH * 0.40, state, mission, time);
}

function drawRoundGauge(ctx, cx, cy, r, label, value, unit, fraction, colour) {
  ctx.fillStyle = '#0a0f14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, 6.29); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? '#e8f4ff' : 'rgba(200,220,240,0.55)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74);
    ctx.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.shadowColor = colour;
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needle) * r * 0.16, cy - Math.sin(needle) * r * 0.16);
  ctx.lineTo(cx + Math.cos(needle) * r * 0.78, cy + Math.sin(needle) * r * 0.78);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, 6.29); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 ${Math.max(10, r * 0.30)}px system-ui, sans-serif`;
  ctx.fillText(label, cx, cy - r * 0.40);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.max(12, r * 0.42)}px ui-monospace, monospace`;
  ctx.fillText(value, cx, cy + r * 0.62);
  ctx.fillStyle = '#8fb6d4';
  ctx.font = `700 ${Math.max(8, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText(unit, cx, cy + r * 0.86);
}

function drawCompassRose(ctx, cx, cy, r, state) {
  ctx.fillStyle = '#0a0f14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 3;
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
    ctx.strokeStyle = major ? '#ffd76a' : 'rgba(200,220,240,0.6)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    ctx.lineTo(Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87);
    ctx.stroke();
    if (d % 90 === 0) {
      const label = d === 0 ? 'N' : d === 45 ? 'NE' : d === 90 ? 'E' : d === 135 ? 'SE'
        : d === 180 ? 'S' : d === 225 ? 'SW' : d === 270 ? 'W' : 'NW';
      ctx.fillStyle = d === 0 ? '#ff6b60' : '#e8f4ff';
      ctx.font = `800 ${Math.max(9, r * 0.30)}px system-ui, sans-serif`;
      ctx.fillText(label, Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52);
    }
  }
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r - 2);
  ctx.lineTo(cx - 7, cy - r + 12);
  ctx.lineTo(cx + 7, cy - r + 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.max(11, r * 0.38)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${pad3(hdg)}°`, cx, cy + r * 0.30);
  ctx.fillStyle = '#8fb6d4';
  ctx.font = `700 ${Math.max(8, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText('HDG', cx, cy + r * 0.58);
}

function drawThrottleQuadrant(ctx, x, panelY, panelH, state) {
  const trackH = panelH * 0.62;
  const trackY = panelY + panelH * 0.20;
  ctx.fillStyle = '#0a0f14';
  ctx.strokeStyle = '#5a6a78';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - 13, trackY - 8, 26, trackH + 16, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x - 3, trackY, 6, trackH);
  const leverY = trackY + (1 - state.throttle) * trackH;
  ctx.fillStyle = '#f0832f';
  ctx.shadowColor = '#f0832f';
  ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.roundRect(x - 16, leverY - 8, 32, 16, 7); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', x, panelY + panelH - 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 13px ui-monospace, monospace';
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, x, trackY - 16);
}

function drawGearFlapLamps(ctx, x, cy, state, time) {
  const lamp = (lx, ly, on, colour, label) => {
    ctx.fillStyle = on ? colour : '#232c35';
    ctx.strokeStyle = '#5a6a78';
    ctx.lineWidth = 1.6;
    if (on) { ctx.shadowColor = colour; ctx.shadowBlur = 10; }
    ctx.beginPath(); ctx.roundRect(lx - 21, ly - 12, 42, 24, 6); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = on ? '#10161d' : '#7d8fa0';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + 4);
  };
  const gearTransit = Math.sin(time * 9) > 0;
  lamp(x, cy - 30, state.gearDown, '#39e08c', 'GEAR');
  lamp(x, cy + 2, state.flaps > 0, '#7fd4ff', 'FLAP');
  lamp(x, cy + 34, state.braking, '#ffb02e', 'BRK');
  void gearTransit;
}

function drawRadarScope(ctx, cx, cy, r, state, mission, time) {
  ctx.fillStyle = '#04140d';
  ctx.strokeStyle = '#2e7d5b';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(57,224,140,0.35)';
  ctx.lineWidth = 1.2;
  for (const f of [0.36, 0.68]) {
    ctx.beginPath(); ctx.arc(cx, cy, r * f, 0, 6.29); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  // Sweep.
  const sweep = (time * 0.9) % (Math.PI * 2);
  const sweepGrad = ctx.createConicGradient
    ? ctx.createConicGradient(sweep, cx, cy)
    : null;
  if (sweepGrad) {
    sweepGrad.addColorStop(0, 'rgba(57,224,140,0.34)');
    sweepGrad.addColorStop(0.12, 'rgba(57,224,140,0)');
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
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px, py, size + 4.5, 0, 6.29); ctx.stroke();
    }
    ctx.shadowBlur = 0;
  };
  // Runway as a bright bar, rings as blips, squalls as orange smudges.
  plot(RUNWAY.x, (RUNWAY.zNear + RUNWAY.zFar) / 2, '#ffffff', 3.4);
  mission.shearZones.forEach((zone) => plot(zone.x, zone.z, '#ff9500', 5));
  mission.rings.forEach((ring, i) => {
    if (i < state.ringIndex) plot(ring.x, ring.z, '#2e7d5b', 2.6);
    else if (i === state.ringIndex) plot(ring.x, ring.z, '#ffc93c', 4, true);
    else plot(ring.x, ring.z, '#7fd4ff', 3);
  });
  // Own ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx - 5.5, cy + 6);
  ctx.lineTo(cx + 5.5, cy + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7dffbe';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RADAR', cx, cy + r + 13);
}
