// All sound is synthesised with Web Audio, so there are no audio files to load.
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
const MELODY = [0, 2, 4, 5, 4, 2, 3, -1, 4, 5, 7, 5, 4, 2, 0, -1];

export class Sound {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.combat = false;
    this.step = 0;
    this.nextNote = 0;
  }

  /** Browsers only allow audio after a user gesture. */
  start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, len);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // Continuous rain bed, silent until it rains.
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 1800;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      src.connect(f).connect(this.rainGain).connect(this.master);
      src.start();
      this.nextNote = this.ctx.currentTime + 0.2;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  suspend() { if (this.ctx) this.ctx.suspend(); }

  tone(freq, dur, type = 'square', vol = 0.15, slide = 0, when = 0) {
    if (!this.ctx) return;
    const t = when || this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, freq, vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }

  play(name) {
    if (!this.sfxOn || !this.ctx) return;
    switch (name) {
      case 'swing': this.noise(0.13, 1400); break;
      case 'hit': this.noise(0.1, 500, 0.45); this.tone(150, 0.1, 'square', 0.18, -90); break;
      case 'block': this.tone(900, 0.12, 'triangle', 0.25, -200); this.noise(0.06, 3000, 0.2); break;
      case 'jump': this.tone(260, 0.16, 'sine', 0.2, 300); break;
      case 'dodge': this.noise(0.22, 700, 0.3); break;
      case 'throw': this.noise(0.1, 2600, 0.25); break;
      case 'fire': this.noise(0.5, 380, 0.5); this.tone(120, 0.4, 'sawtooth', 0.15, -60); break;
      case 'zap': this.tone(1400, 0.25, 'sawtooth', 0.2, -1200); this.noise(0.25, 2400, 0.3); break;
      case 'clone': this.tone(330, 0.3, 'triangle', 0.2, 500); break;
      case 'heal': [440, 554, 659].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.2, 0, this.ctx.currentTime + i * 0.08)); break;
      case 'hurt': this.tone(200, 0.2, 'sawtooth', 0.2, -130); break;
      case 'coin': this.tone(988, 0.08, 'square', 0.12); this.tone(1319, 0.16, 'square', 0.12, 0, this.ctx.currentTime + 0.07); break;
      case 'quest': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.22, 0, this.ctx.currentTime + i * 0.11)); break;
      case 'thunder': this.noise(1.4, 90, 0.9); break;
      case 'no': this.tone(130, 0.14, 'square', 0.12); break;
    }
  }

  footfall(surface, running) {
    if (!this.sfxOn || !this.ctx) return;
    const [freq, dur, vol] = { grass: [2600, 0.07, 0.07], dirt: [700, 0.07, 0.13], sand: [1500, 0.1, 0.09], stone: [1900, 0.035, 0.14], rock: [1700, 0.04, 0.13], snow: [3600, 0.12, 0.08], water: [900, 0.22, 0.2], wood: [320, 0.07, 0.22] }[surface];
    this.noise(dur, freq * (0.85 + Math.random() * 0.3), vol * (running ? 1.2 : 0.8));
  }

  /** Schedules the generative score a little ahead of time. */
  update(raining, night) {
    if (!this.ctx) return;
    this.rainGain.gain.value = raining && this.sfxOn ? 0.09 : 0;
    const now = this.ctx.currentTime;
    if (this.nextNote < now - 1) this.nextNote = now + 0.1;
    while (this.nextNote < now + 0.25) {
      const beat = this.combat ? 0.19 : night ? 0.52 : 0.4;
      if (this.musicOn) {
        const n = MELODY[(this.step + (this.step % 64 > 31 ? 3 : 0)) % MELODY.length];
        if (n >= 0) this.tone(SCALE[n] * (night && !this.combat ? 0.5 : 1), beat * 1.6, 'triangle', 0.07, 0, this.nextNote);
        if (this.step % 4 === 0) this.tone(SCALE[(this.step / 4) % 3] / 2, beat * 3.5, 'sine', 0.1, 0, this.nextNote);
        if (this.combat && this.step % 2 === 0) this.tone(90, 0.12, 'sine', 0.3, -50, this.nextNote);
      }
      this.nextNote += beat;
      this.step++;
    }
  }
}
