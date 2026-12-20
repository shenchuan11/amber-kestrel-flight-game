// audio.js — every sound is synthesised with WebAudio: the Kestrel's
// piston engine, wind rush, ring chime, warning horn, touchdown chirp
// and the unhappy crunch. No audio files, works fully offline.

export class KestrelAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.lastHorn = 0;
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Piston engine: two detuned saws through a low-pass filter.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 2.2;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 36;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    this.engineOsc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    sub.start();
    this.subOsc = sub;
    this.engineFilter = filter;

    // Wind rush: filtered noise whose level follows airspeed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 760;
    windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    noise.start();
  }

  update(state, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = this.muted || !flying ? 0 : 0.028 + state.throttle * 0.05;
    this.engineGain.gain.setTargetAtTime(state.fuel > 0 ? level : level * 0.25, t, 0.12);
    const rpm = 58 + state.throttle * 74 + state.speed * 0.22;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.09);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.09);
    this.engineFilter.frequency.setTargetAtTime(360 + state.throttle * 720, t, 0.1);
    const wind = this.muted || !flying ? 0 : Math.min(0.075, Math.max(0, (state.speed - 26) * 0.0016));
    this.windGain.gain.setTargetAtTime(wind, t, 0.18);
  }

  tone(freq, seconds, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const start = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  ringChime() {
    this.tone(880, 0.34, 'sine', 0.14);
    this.tone(1318, 0.42, 'sine', 0.12, null, 0.09);
    this.tone(1760, 0.5, 'triangle', 0.08, null, 0.18);
  }

  warningHorn() {
    const now = performance.now();
    if (now - this.lastHorn < 950) return;
    this.lastHorn = now;
    this.tone(392, 0.22, 'square', 0.045);
    this.tone(392, 0.22, 'square', 0.045, null, 0.28);
  }

  gearClunk() {
    this.tone(120, 0.16, 'triangle', 0.16, 62);
    this.tone(720, 0.07, 'square', 0.03, null, 0.05);
  }

  touchdownChirp() {
    this.tone(1560, 0.16, 'sawtooth', 0.035, 940);
    this.tone(96, 0.24, 'triangle', 0.17, 54);
  }

  crashCrunch() {
    this.tone(64, 0.85, 'sawtooth', 0.24, 28);
    this.tone(210, 0.5, 'square', 0.1, 47, 0.04);
    this.tone(1240, 0.3, 'sawtooth', 0.05, 180, 0.02);
  }

  deliveredFanfare() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      this.tone(freq, 0.55, 'triangle', 0.13, null, i * 0.14);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
