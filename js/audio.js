// Small procedural sound engine: no audio files to load, everything synthesised.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noise = null;
    this.stormGain = null;
    this.stormSrc = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  noiseBurst({ dur = 0.12, gain = 0.3, freq = 900, q = 1, type = 'lowpass', pan = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(freq, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.35), t + dur);
    filt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (p) {
      p.pan.value = pan;
      src.connect(filt).connect(g).connect(p).connect(this.master);
    } else {
      src.connect(filt).connect(g).connect(this.master);
    }
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  tone({ freq = 440, dur = 0.12, gain = 0.18, type = 'sine', slide = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  shot(kind = 'ar', vol = 1) {
    if (kind === 'shotgun') {
      this.noiseBurst({ dur: 0.22, gain: 0.34 * vol, freq: 1400, q: 0.7 });
      this.tone({ freq: 90, dur: 0.16, gain: 0.16 * vol, type: 'triangle', slide: -50 });
    } else if (kind === 'sniper') {
      this.noiseBurst({ dur: 0.35, gain: 0.4 * vol, freq: 2200, q: 0.6 });
      this.tone({ freq: 140, dur: 0.28, gain: 0.2 * vol, type: 'sawtooth', slide: -110 });
    } else if (kind === 'rpg') {
      this.noiseBurst({ dur: 0.5, gain: 0.45 * vol, freq: 700, q: 0.8 });
      this.tone({ freq: 70, dur: 0.45, gain: 0.22 * vol, type: 'square', slide: -40 });
    } else if (kind === 'pistol') {
      this.noiseBurst({ dur: 0.09, gain: 0.2 * vol, freq: 1700, q: 1.1 });
    } else {
      this.noiseBurst({ dur: 0.1, gain: 0.24 * vol, freq: 1500, q: 0.9 });
      this.tone({ freq: 120, dur: 0.08, gain: 0.1 * vol, type: 'square', slide: -60 });
    }
  }

  hit() { this.tone({ freq: 900, dur: 0.06, gain: 0.16, type: 'triangle', slide: -300 }); }
  kill() {
    this.tone({ freq: 520, dur: 0.1, gain: 0.2, type: 'triangle' });
    setTimeout(() => this.tone({ freq: 780, dur: 0.14, gain: 0.18, type: 'triangle' }), 70);
  }
  pickup(rarity = 0) {
    const base = 440 + rarity * 110;
    this.tone({ freq: base, dur: 0.08, gain: 0.14, type: 'square' });
    setTimeout(() => this.tone({ freq: base * 1.5, dur: 0.09, gain: 0.12, type: 'square' }), 60);
  }
  chest() { this.noiseBurst({ dur: 0.25, gain: 0.2, freq: 1000, q: 2 }); this.pickup(2); }
  heal() { this.tone({ freq: 620, dur: 0.18, gain: 0.14, type: 'sine', slide: 260 }); }
  empty() { this.noiseBurst({ dur: 0.05, gain: 0.12, freq: 2600, q: 3 }); }
  reload() {
    this.noiseBurst({ dur: 0.05, gain: 0.12, freq: 1800, q: 2 });
    setTimeout(() => this.noiseBurst({ dur: 0.05, gain: 0.12, freq: 1200, q: 2 }), 220);
  }
  storm() {
    if (!this.ctx || this.stormSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 380;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(filt).connect(g).connect(this.master);
    src.start();
    this.stormSrc = src;
    this.stormGain = g;
  }
  setStorm(level) {
    if (!this.stormGain) return;
    this.stormGain.gain.setTargetAtTime(level * 0.16, this.ctx.currentTime, 0.4);
  }
  bus() { this.tone({ freq: 96, dur: 1.2, gain: 0.1, type: 'sawtooth', slide: -14 }); }
  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => setTimeout(() => this.tone({ freq: f, dur: 0.22, gain: 0.2, type: 'triangle' }), i * 130));
  }
  lose() {
    const notes = [392, 330, 262];
    notes.forEach((f, i) => setTimeout(() => this.tone({ freq: f, dur: 0.3, gain: 0.18, type: 'sine' }), i * 180));
  }
}
