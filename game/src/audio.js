// EMBER BANNER — WebAudio synth: every sound is generated, no audio files.
// Starts only after a user gesture (browser policy); M or the speaker button mutes.
export class Sound {
  constructor() {
    this.ctx = null; this.muted = false; this.musicOn = false; this.master = null;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startAmbience();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.linearRampToValueAtTime(m ? 0 : 0.5, this.ctx.currentTime + 0.1);
  }
  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  noise(dur, vol, filterFreq, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq || 1200; f.Q.value = 0.8;
    const g = this.ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }
  // Slow ember-pad ambience: two detuned triangles through a breathing gain.
  startAmbience() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    const chords = [[110, 164.8, 220], [98, 146.8, 196], [87.3, 130.8, 174.6], [110, 164.8, 261.6]];
    let step = 0;
    const playChord = () => {
      if (!this.ctx) return;
      const chord = chords[step++ % chords.length];
      for (const f of chord) this.tone(f, 4.6, 'triangle', 0.045, f * 1.001);
      this.tone(chord[0] * 2, 4.6, 'sine', 0.02);
      this.timer = setTimeout(playChord, 4200);
    };
    playChord();
  }
  select() { this.tone(660, 0.08, 'sine', 0.12, 880); }
  move() { this.noise(0.09, 0.06, 700); }
  confirm() { this.tone(523, 0.1, 'triangle', 0.16); this.tone(784, 0.14, 'triangle', 0.16, null, 0.07); }
  cancel() { this.tone(392, 0.1, 'triangle', 0.12, 294); }
  swing() { this.noise(0.14, 0.14, 2400); }
  hit() { this.noise(0.16, 0.3, 500); this.tone(140, 0.18, 'square', 0.14, 70); }
  crit() { this.noise(0.25, 0.4, 900); this.tone(880, 0.3, 'sawtooth', 0.16, 220); this.tone(1320, 0.2, 'square', 0.1, 440, 0.03); }
  miss() { this.noise(0.18, 0.1, 3200); }
  heal() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.13, null, i * 0.09)); }
  poison() { this.tone(300, 0.4, 'sawtooth', 0.08, 150); }
  fire() { this.noise(0.5, 0.32, 600); this.tone(90, 0.5, 'sawtooth', 0.12, 45); }
  death() { this.tone(330, 0.5, 'triangle', 0.18, 82); this.noise(0.4, 0.18, 400); }
  levelup() { [440, 554, 659, 880, 1108].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, null, i * 0.1)); }
  banner() { this.tone(196, 0.5, 'triangle', 0.2); this.tone(294, 0.5, 'triangle', 0.16, null, 0.12); }
  victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.18, null, i * 0.16)); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.18, null, i * 0.22)); }
  coin() { this.tone(988, 0.1, 'square', 0.08); this.tone(1319, 0.22, 'square', 0.08, null, 0.08); }
}
