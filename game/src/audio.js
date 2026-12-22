// The Clockmaker's Vault — every sound is synthesized with WebAudio.
// No audio files, no network: oscillators, filtered noise and envelopes.

export class VaultAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.tickTimer = 0;
  }

  // Browsers only let audio start after a user gesture.
  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { vol = 0.15, freq = 1200, q = 0.8, delay = 0, type = 'bandpass' } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  click() { this.noise(0.05, { vol: 0.12, freq: 2400 }); this.tone(880, 0.05, { type: 'triangle', vol: 0.05 }); }
  hover() { this.tone(1320, 0.03, { type: 'sine', vol: 0.02 }); }
  keyBeep(n) { this.tone(620 + n * 45, 0.09, { type: 'square', vol: 0.05 }); }
  dialTurn() { this.noise(0.07, { vol: 0.16, freq: 700, q: 2 }); this.tone(190, 0.07, { type: 'triangle', vol: 0.12 }); }
  error() {
    this.tone(160, 0.22, { type: 'sawtooth', vol: 0.1, slideTo: 110 });
    this.tone(118, 0.26, { type: 'sawtooth', vol: 0.08, delay: 0.05 });
  }
  drawer() { this.noise(0.45, { vol: 0.14, freq: 420, q: 0.6 }); this.tone(90, 0.4, { type: 'triangle', vol: 0.08, slideTo: 60 }); }
  screws() {
    for (let i = 0; i < 4; i++) {
      this.noise(0.09, { vol: 0.1, freq: 3100, q: 3, delay: i * 0.16 });
      this.tone(1500 + i * 120, 0.06, { type: 'triangle', vol: 0.04, delay: i * 0.16 });
    }
  }
  pickup() {
    this.tone(784, 0.12, { type: 'triangle', vol: 0.14 });
    this.tone(1175, 0.18, { type: 'triangle', vol: 0.14, delay: 0.09 });
  }
  unlock() {
    this.noise(0.08, { vol: 0.22, freq: 1800, q: 1.5 });
    this.tone(240, 0.16, { type: 'square', vol: 0.09, slideTo: 160, delay: 0.03 });
    this.tone(1046, 0.3, { type: 'triangle', vol: 0.12, delay: 0.14 });
    this.tone(1568, 0.42, { type: 'triangle', vol: 0.1, delay: 0.24 });
  }
  powerOn() {
    this.tone(70, 0.5, { type: 'sawtooth', vol: 0.06, slideTo: 140 });
    this.noise(0.3, { vol: 0.06, freq: 5200, q: 0.5 });
    this.tone(880, 0.16, { type: 'square', vol: 0.05, delay: 0.32 });
    this.tone(1320, 0.22, { type: 'square', vol: 0.05, delay: 0.46 });
  }
  doorCreak() {
    this.tone(140, 1.1, { type: 'sawtooth', vol: 0.05, slideTo: 260 });
    this.noise(1.0, { vol: 0.05, freq: 900, q: 4 });
  }
  clockTick() { this.noise(0.03, { vol: 0.045, freq: 3400, q: 2 }); }
  alarmTick() { this.tone(1568, 0.07, { type: 'square', vol: 0.06 }); }
  win() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', vol: 0.16, delay: i * 0.15 }));
    this.noise(0.8, { vol: 0.05, freq: 6000, type: 'highpass', delay: 0.2 });
  }
  lose() {
    const notes = [392, 330, 262, 196];
    notes.forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', vol: 0.15, delay: i * 0.24 }));
    this.tone(98, 1.2, { type: 'sine', vol: 0.16, delay: 0.9 });
  }
}
