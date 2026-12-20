'use strict';
/* NEXUS — bộ phân tích âm thanh: dải tần, RMS, phổ 64 băng, waveform, beat & transient. */
class NexusAudioEngine {
  constructor(ctx, opts = {}) {
    this.ctx = ctx;
    this.sensitivity = opts.sensitivity || 1;
    const a = ctx.createAnalyser();
    a.fftSize = 2048; a.smoothingTimeConstant = 0.4; a.minDecibels = -88; a.maxDecibels = -12;
    this.analyser = a; this.input = a;
    this.n = a.frequencyBinCount;
    this.freq = new Uint8Array(this.n);
    this.time = new Uint8Array(a.fftSize);
    this.prev = new Float32Array(this.n);
    const hz = ctx.sampleRate / a.fftSize; this.hz = hz;
    const bin = (f) => Math.max(1, Math.min(this.n - 1, Math.round(f / hz)));
    // bass, low-mid, mid, high-mid, treble
    this.ranges = [[20, 150], [150, 400], [400, 2000], [2000, 5000], [5000, 16000]]
      .map(([l, h]) => [bin(l), Math.max(bin(l) + 1, bin(h))]);
    this.peak = new Float32Array(5).fill(0.35);
    this.bassFlux = [bin(30), Math.max(bin(30) + 1, bin(200))];
    this.highFlux = [bin(2000), bin(12000)];
    this.hB = []; this.hH = [];
    this.lastBeat = 0; this.lastTrans = 0; this.silentSince = null;
  }
  _at(x) { // nội suy tuyến tính theo chỉ số bin thực
    const i = Math.max(0, Math.min(this.n - 2, Math.floor(x))), t = x - i;
    return this.freq[i] * (1 - t) + this.freq[i + 1] * t;
  }
  _stats(h) {
    let m = 0; for (const x of h) m += x; m /= h.length;
    let s = 0; for (const x of h) s += (x - m) * (x - m);
    return [m, Math.sqrt(s / h.length)];
  }
  analyze() {
    const f = this.freq, now = performance.now();
    this.analyser.getByteFrequencyData(f);
    this.analyser.getByteTimeDomainData(this.time);

    const bands = [];
    for (let b = 0; b < 5; b++) {
      const [lo, hi] = this.ranges[b]; let s = 0;
      for (let i = lo; i < hi; i++) s += f[i];
      const e = s / ((hi - lo) * 255);
      this.peak[b] = Math.max(e, this.peak[b] * 0.9992);   // AGC theo từng dải
      bands.push(Math.min(1, e / Math.max(this.peak[b], 0.3)));
    }
    let sq = 0; for (let i = 0; i < this.time.length; i++) { const v = (this.time[i] - 128) / 128; sq += v * v; }
    const rms = Math.sqrt(sq / this.time.length);

    // Phổ 64 băng chia theo thang log 30 Hz – 16 kHz
    const spec = new Array(64), fmin = 30, fmax = 16000;
    for (let k = 0; k < 64; k++) {
      const f0 = fmin * Math.pow(fmax / fmin, k / 64), f1 = fmin * Math.pow(fmax / fmin, (k + 1) / 64);
      const b0 = f0 / this.hz, b1 = f1 / this.hz; let v;
      if (b1 - b0 < 1) v = this._at((b0 + b1) / 2);
      else { let s = 0, c = 0; for (let i = Math.floor(b0); i <= Math.min(this.n - 1, Math.floor(b1)); i++) { s += f[i]; c++; } v = s / c; }
      spec[k] = Math.max(0, Math.min(255, Math.round(v * (1 + k / 64 * 0.5))));   // bù độ dốc tần cao
    }
    const wave = new Array(32), step = this.time.length / 32;
    for (let i = 0; i < 32; i++) wave[i] = this.time[Math.floor(i * step)] - 128;

    // Spectral flux
    let fb = 0, nb = 0, fh = 0, nh = 0;
    for (let i = this.bassFlux[0]; i < this.bassFlux[1]; i++) { const d = f[i] - this.prev[i]; if (d > 0) fb += d; nb++; }
    for (let i = this.highFlux[0]; i < this.highFlux[1]; i++) { const d = f[i] - this.prev[i]; if (d > 0) fh += d; nh++; }
    for (let i = 0; i < this.n; i++) this.prev[i] = f[i];
    fb /= nb * 255; fh /= nh * 255;

    let beat = 0, trans = 0;
    if (this.hB.length >= 12) {
      const [m, sd] = this._stats(this.hB), thr = m + Math.max(0.010, (1.6 / this.sensitivity) * sd);
      if (fb > thr && fb > 0.018 && bands[0] > 0.3 && now - this.lastBeat > 230) {
        beat = Math.min(1, 0.5 + (fb - thr) * 10 + bands[0] * 0.25); this.lastBeat = now;
      }
    }
    if (this.hH.length >= 12) {
      const [m, sd] = this._stats(this.hH), thr = m + Math.max(0.008, (1.9 / this.sensitivity) * sd);
      if (fh > thr && fh > 0.012 && rms > 0.01 && now - this.lastTrans > 70) {
        trans = Math.min(1, 0.45 + (fh - thr) * 14); this.lastTrans = now;
      }
    }
    this.hB.push(fb); if (this.hB.length > 45) this.hB.shift();
    this.hH.push(fh); if (this.hH.length > 45) this.hH.shift();

    if (rms < 0.003) { if (this.silentSince == null) this.silentSince = now; } else this.silentSince = null;
    const silent = this.silentSince != null && now - this.silentSince > 1500;
    const r3 = (x) => Math.round(x * 1000) / 1000;
    return { b: bands.map(r3), rms: r3(rms), beat: r3(beat), trans: r3(trans), spec, wave, silent, ac: this.ctx.state };
  }
  dispose() { try { this.analyser.disconnect(); } catch {} }
}
if (typeof module !== 'undefined') module.exports = NexusAudioEngine;
