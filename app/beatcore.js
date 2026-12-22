// LightBeat beat detection, ported from the iOS app's BeatCore (Swift).
// Pure JavaScript, no DOM: used by the page, the analysis worker and the tests.
// Times are in "stream seconds": seconds of audio fed since the last reset.

export class RealFFT {
  constructor(size) {
    this.size = size;
    const half = size / 2;
    this.re = new Float32Array(size);
    this.im = new Float32Array(size);
    this.cos = new Float32Array(half);
    this.sin = new Float32Array(half);
    for (let k = 0; k < half; k++) {
      const a = -2 * Math.PI * k / size;
      this.cos[k] = Math.cos(a); this.sin[k] = Math.sin(a);
    }
    const bits = Math.round(Math.log2(size));
    this.rev = new Int32Array(size);
    for (let i = 0; i < size; i++) {
      let x = i, r = 0;
      for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      this.rev[i] = r;
    }
  }
  /** |X[k]| for k < size/2 into `out`. */
  magnitudes(input, out) {
    const n = this.size, re = this.re, im = this.im;
    for (let i = 0; i < n; i++) { re[this.rev[i]] = input[i]; im[i] = 0; }
    for (let len = 2; len <= n; len <<= 1) {
      const halfLen = len >> 1, step = n / len;
      for (let start = 0; start < n; start += len) {
        for (let j = 0; j < halfLen; j++) {
          const wr = this.cos[j * step], wi = this.sin[j * step];
          const a = start + j, b = a + halfLen;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
    for (let k = 0; k < n / 2; k++) out[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
  }
}

/** Log-compressed, bass-weighted spectral flux. One novelty value per hop. */
export class OnsetDetector {
  static lagFraction = 0.38;
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.fftSize = sampleRate >= 32000 ? 1024 : 512;
    this.hopSize = this.fftSize / 4;
    this.frameRate = sampleRate / this.hopSize;
    this.onsetLagSamples = this.fftSize * OnsetDetector.lagFraction;
    const n = this.fftSize, bins = n / 2;
    this.fft = new RealFFT(n);
    this.window = new Float32Array(n);
    for (let i = 0; i < n; i++) this.window[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
    this.ring = new Float32Array(n);
    this.frame = new Float32Array(n);
    this.mags = new Float32Array(bins);
    this.prev = new Float32Array(bins);
    this.weights = new Float32Array(bins);
    this.magNorm = 4 / n;
    // Plain (not log-compressed) rises: the kick's band and the snare's band.
    const binHz = sampleRate / n;
    this.lowBins = [Math.max(1, Math.round(35 / binHz)), Math.max(2, Math.round(130 / binHz))];
    this.midBins = [Math.ceil(300 / binHz), Math.floor(3000 / binHz)];
    this.prevMag = new Float32Array(bins);
    this.reset();
    this.setBandWeights(false);
  }
  setBandWeights(windReduction) {
    const binHz = this.sampleRate / this.fftSize;
    const bands = windReduction
      ? [[60, 0.0], [160, 2.0], [400, 3.0], [4000, 2.0], [Infinity, 0.6]]
      : [[30, 0.1], [160, 4.0], [400, 2.0], [4000, 1.5], [Infinity, 0.6]];
    const bins = this.weights.length;
    const bandOf = new Int32Array(bins), count = new Array(bands.length).fill(0);
    for (let k = 0; k < bins; k++) {
      const f = k * binHz;
      let b = bands.findIndex(x => f < x[0]); if (b < 0) b = bands.length - 1;
      bandOf[k] = b; count[b]++;
    }
    this.weightSum = 0;
    for (let k = 0; k < bins; k++) {
      this.weights[k] = bands[bandOf[k]][1] / Math.max(1, count[bandOf[k]]);
      this.weightSum += this.weights[k];
    }
  }
  reset() {
    this.ring.fill(0); this.prev.fill(0); this.prevMag.fill(0); this.low = 0; this.mid = 0;
    this.ringPos = 0; this.untilHop = this.hopSize; this.frameCount = 0;
  }
  /** Processes samples[from, from+count); calls emit(frameIndex, novelty) per hop.
   *  `this.low` and `this.mid` then hold the frame's kick-band and snare-band rise. */
  process(samples, from, count, emit) {
    let i = from; const end = from + count, n = this.fftSize;
    while (i < end) {
      const m = Math.min(this.untilHop, end - i);
      let p = this.ringPos;
      for (let j = 0; j < m; j++) { this.ring[p] = samples[i + j]; if (++p === n) p = 0; }
      this.ringPos = p; i += m; this.untilHop -= m;
      if (this.untilHop === 0) {
        this.untilHop = this.hopSize;
        emit(this.frameCount, this.computeFrame());
        this.frameCount++;
      }
    }
  }
  computeFrame() {
    const n = this.fftSize; let r = this.ringPos;
    for (let j = 0; j < n; j++) { this.frame[j] = this.ring[r] * this.window[j]; if (++r === n) r = 0; }
    this.fft.magnitudes(this.frame, this.mags);
    let flux = 0;
    for (let k = 0; k < n / 2; k++) {
      const l = Math.log1p(100 * this.mags[k] * this.magNorm);
      const d = l - this.prev[k];
      if (d > 0) flux += d * this.weights[k];
      this.prev[k] = l;
    }
    let low = 0, mid = 0;
    for (let k = this.lowBins[0]; k <= this.lowBins[1]; k++) low += Math.max(0, this.mags[k] - this.prevMag[k]);
    for (let k = this.midBins[0]; k <= this.midBins[1]; k++) mid += Math.max(0, this.mags[k] - this.prevMag[k]);
    this.prevMag.set(this.mags);
    this.low = low * this.magNorm; this.mid = mid * this.magNorm;
    return flux / this.weightSum;
  }
}

/** Autocorrelation + harmonic comb tempo estimate over a novelty signal. */
export class TempoEstimator {
  static harmonics = 4;
  constructor(frameRate, minBPM = 60, maxBPM = 200, maxFrames) {
    this.frameRate = frameRate;
    this.maxFrames = maxFrames;
    this.minLag = Math.max(2, Math.floor(60 * frameRate / maxBPM));
    this.maxLag = Math.ceil(60 * frameRate / minBPM);
    const H = TempoEstimator.harmonics;
    this.acLength = 2 * H * this.maxLag + H + 2;
    this.x = new Float32Array(maxFrames);
    this.ac = new Float32Array(this.acLength);
    this.prior = new Float32Array(this.maxLag + 2);
    for (let l = 1; l < this.prior.length; l++) {
      const oct = Math.log2(60 * frameRate / l / 120) / 1.5;
      this.prior[l] = Math.exp(-0.5 * oct * oct);
    }
  }
  /** Estimates from env[start, start+count). Returns {periodFrames, bpm, confidence} or null. */
  estimate(env, start, count) {
    const n = Math.min(count, this.maxFrames);
    if (n < 2 * this.maxLag + 2) return null;
    const s0 = start + count - n, x = this.x, ac = this.ac;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += env[s0 + i];
    mean /= n;
    for (let i = 0; i < n; i++) x[i] = env[s0 + i] - mean;
    const lags = Math.min(this.acLength, n - 1);
    for (let l = 0; l < lags; l++) {
      let s = 0; const len = n - l;
      for (let i = 0; i < len; i++) s += x[i + l] * x[i];
      ac[l] = s / n;
    }
    for (let l = lags; l < this.acLength; l++) ac[l] = 0;
    const ac0 = ac[0];
    if (!(ac0 > 1e-12)) return null;
    let bestL = -1, bestScore = -Infinity;
    for (let l = this.minLag; l <= this.maxLag; l++) {
      const at = (c, r) => { let m = 0; for (let j = c - r; j <= c + r; j++) if (j < this.acLength && ac[j] > m) m = ac[j]; return m; };
      // Music repeats after 1, 2 and 4 beats, not after 3. And a true beat also
      // splits in two: at 2/3 of the real tempo (178 heard as 119) nothing
      // repeats on the half beat.
      const one = at(l, 1);
      let s = one + 0.7 * at(2 * l, 1) + 0.5 * at(4 * l, 2);
      const half = at(Math.round(l / 2), 1);
      s *= 0.5 + 0.5 * (one > 0 ? Math.min(1, half / (0.5 * one)) : 0);
      s *= 0.5 + 0.5 * this.prior[l];
      if (s > bestScore) { bestScore = s; bestL = l; }
    }
    if (bestL <= 0) return null;
    const halfL = Math.round(bestL / 2);
    if (halfL >= this.minLag) {
      const atHalf = this.peak(halfL, 1, lags), atFull = this.peak(bestL, 1, lags);
      if (atFull > 0 && atHalf >= 0.65 * atFull) bestL = halfL;
    }
    // Read the exact period further and further out: 1, 2, 4 and 8 beats.
    let period = bestL;
    for (let k = 1; k <= 8; k *= 2) {
      const c = Math.round(k * period), r = k === 1 ? 2 : Math.max(2, Math.round(0.02 * c));
      const lo = Math.max(1, c - r), hi = c + r;
      if (hi >= lags - 1 || hi > 0.6 * n) break;
      let m = lo;
      for (let j = lo; j <= hi; j++) if (ac[j] > ac[m]) m = j;
      if (m <= lo || m >= hi || ac[m] < 0.4 * ac[bestL]) continue;
      const a = ac[m - 1], cc = ac[m + 1], d = a - 2 * ac[m] + cc;
      period = (m + (d < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - cc) / d)) : 0)) / k;
    }
    const conf = Math.max(0, Math.min(1, Math.max(this.peak(bestL, 1, lags), this.peak(2 * bestL, 1, lags), this.peak(4 * bestL, 2, lags)) / ac0));
    return { periodFrames: period, bpm: 60 * this.frameRate / period, confidence: conf };
  }
  peak(c, radius, limit) {
    let m = 0;
    for (let j = Math.max(0, c - radius); j <= Math.min(limit - 1, c + radius); j++) m = Math.max(m, this.ac[j]);
    return m;
  }
}

export const Profiles = {
  standard: { quantize: true,  wind: false, tuning: { periodGain: 0.004, periodPull: 0.03, periodClamp: 0.03, tempoChangeCount: 4 } },
  club:     { quantize: true,  wind: false, tuning: { periodGain: 0.004, periodPull: 0.03, periodClamp: 0.03, tempoChangeCount: 6 } },
  live:     { quantize: false, wind: false, tuning: { periodGain: 0.01,  periodPull: 0.06, periodClamp: 0.06, tempoChangeCount: 3 } },
  outdoor:  { quantize: true,  wind: true,  tuning: { periodGain: 0.004, periodPull: 0.03, periodClamp: 0.03, tempoChangeCount: 4 } },
};

/** Real-time beat detector: tempo (autocorrelation), phase (comb + PLL), kick check. */
export class BeatDetector {
  static quantizeWindow = 0.3;
  static quantizeRelease = 0.45;
  static maxManualBPM = 500;
  static breakFloor = 3.0;
  static kickFraction = 0.3;
  static patternGap = 5;

  constructor(sampleRate, minBPM = 60, maxBPM = 200) {
    this.sampleRate = sampleRate;
    this.onset = new OnsetDetector(sampleRate);
    this.frameRate = this.onset.frameRate;
    this.hop = this.onset.hopSize;
    this.lag = this.onset.onsetLagSamples;
    this.histCapacity = Math.floor(10 * this.frameRate);
    this.hist = new Float32Array(this.histCapacity);
    this.lin = new Float32Array(this.histCapacity);
    this.lowHist = new Float32Array(this.histCapacity);
    this.midHist = new Float32Array(this.histCapacity);
    this.tempo = new TempoEstimator(this.frameRate, minBPM, maxBPM, this.histCapacity);
    this.meanRing = new Float32Array(Math.max(4, Math.floor(0.25 * this.frameRate)));
    this.levelWindow = Math.floor(0.5 * sampleRate);
    this.tempoInterval = Math.floor(0.5 * this.frameRate);
    this.minFramesForTempo = Math.floor(3 * this.frameRate);
    this.phaseInterval = 3;
    this.phaseScores = new Float32Array(Math.floor(60 * this.frameRate / 40 + 4) + 2);
    this.combWeights = new Float32Array(64);
    this.sensitivity = 0.5;
    this.quantizeToWholeBPM = false;
    this.tuning = { ...Profiles.standard.tuning };
    this._wind = false;
    this.reset();
  }

  get windReduction() { return this._wind; }
  set windReduction(v) { if (v !== this._wind) { this._wind = v; this.onset.setBandWeights(v); } }
  applyProfile(name) {
    const p = Profiles[name] || Profiles.standard;
    this.tuning = { ...p.tuning };
    this.windReduction = p.wind;
  }

  reset() {
    this.onset.reset();
    this.hist.fill(0); this.meanRing.fill(0); this.lowHist.fill(0); this.midHist.fill(0);
    this.lowMean = 0; this.midMean = 0; this.halfVotes = 0; this.farCount = 0; this.steady = 0; this.misses = 0; this.kickRate = 1; this.beatIndex = 0;
    this.histCount = 0; this.lastFrame = -1; this.meanPos = 0; this.meanSum = 0;
    this.sumSquares = 0; this.levelSamples = 0;
    this.period = null; this.pendingPeriod = null; this.pendingCount = 0; this.quantizedBPM = null;
    this.octaveDisagree = 0; this.octaveOverride = false; this.tempoConfidence = 0;
    this.framesSinceTempo = 0; this.framesSincePhase = 0;
    this.pllPeriod = 0; this.beatRef = 0; this.hasPhase = false; this.locked = false;
    this.rhythmStrength = 0; this.typicalStrength = 0;
    this.typicalBeatPeak = 0; this.lastBeatPeak = 0; this.lastCheckedBeat = -Infinity; this.kickPresent = false;
    this.samplesProcessed = 0;
    this.state = { bpm: 0, periodSeconds: 0, nextBeatTime: 0, confidence: 0, isActive: false,
      isLocked: false, isQuantized: false, kickPresent: false, levelDB: -120, streamTime: 0, beatIndex: 0 };
    this.anchor = null;
  }

  get breakThreshold() { return Math.max(BeatDetector.breakFloor, 0.25 * this.typicalStrength); }
  get inBreak() { return this.rhythmStrength < this.breakThreshold; }

  setLocked(on) { this.locked = on && this.period != null; this.updateState(); }
  halveTempo() { this.scaleTempo(2); }
  doubleTempo() { this.scaleTempo(0.5); }
  scaleTempo(f) {
    if (this.period == null) return;
    const p = this.period * f, bpm = 60 * this.frameRate / p;
    if (bpm < 30 || bpm > BeatDetector.maxManualBPM) return;
    this.period = p; this.pllPeriod *= f;
    this.octaveOverride = true; this.octaveDisagree = 0; this.pendingCount = 0;
    this.anchor = null;
    this.updateState();
  }
  /** Tap tempo: `beatTime` in stream seconds sets the phase. Locks the tempo. */
  setManualTempo(bpm, beatTime) {
    if (bpm < 30 || bpm > BeatDetector.maxManualBPM) return;
    const p = 60 * this.frameRate / bpm;
    this.period = p; this.pllPeriod = p;
    if (beatTime != null) { this.beatRef = (beatTime * this.sampleRate + this.lag) / this.hop - 1; this.hasPhase = true; }
    this.locked = true; this.octaveOverride = true; this.pendingCount = 0;
    if (this.tempoConfidence < 0.5) this.tempoConfidence = 0.5;
    // A tapped beat counts as present until the next beat is checked.
    this.kickPresent = true; this.typicalBeatPeak = 0; this.misses = 0;
    this.updateState();
  }

  /** Processes samples[from, from+count). */
  process(samples, from = 0, count = samples.length - from) {
    if (count <= 0) return;
    let ss = 0;
    for (let i = from; i < from + count; i++) ss += samples[i] * samples[i];
    this.sumSquares += ss; this.levelSamples += count;
    if (this.levelSamples >= this.levelWindow) {
      const rms = Math.sqrt(this.sumSquares / this.levelSamples);
      this.state.levelDB = 20 * Math.log10(Math.max(rms, 1e-6));
      this.sumSquares = 0; this.levelSamples = 0;
    }
    this.onset.process(samples, from, count, (n, v) => this.handleFrame(n, v));
    this.samplesProcessed += count;
    this.updateState();
  }

  handleFrame(n, raw) {
    this.meanSum += raw - this.meanRing[this.meanPos];
    this.meanRing[this.meanPos] = raw;
    if (++this.meanPos === this.meanRing.length) this.meanPos = 0;
    const o = Math.max(0, raw - this.meanSum / this.meanRing.length);
    this.hist[n % this.histCapacity] = o;
    this.lowHist[n % this.histCapacity] = this.onset.low;
    this.midHist[n % this.histCapacity] = this.onset.mid;
    const slow = 1 / (4 * this.frameRate);
    this.lowMean += Math.max(slow, 1 / (n + 1)) * (this.onset.low - this.lowMean);
    this.midMean += Math.max(slow, 1 / (n + 1)) * (this.onset.mid - this.midMean);
    this.lastFrame = n;
    if (this.histCount < this.histCapacity) this.histCount++;
    if (++this.framesSinceTempo >= this.tempoInterval && this.histCount >= this.minFramesForTempo) {
      this.framesSinceTempo = 0; this.updateTempo(); this.checkHalfBeat();
    }
    if (++this.framesSincePhase >= this.phaseInterval && this.period != null) {
      this.framesSincePhase = 0; this.updatePhase();
    }
    this.checkKick();
  }

  checkKick() {
    const P = this.pllPeriod;
    if (!this.hasPhase || P < 2) return;
    const win = Math.max(2, Math.round(0.035 * this.frameRate));
    const now = this.lastFrame;
    const center = this.beatRef + Math.floor((now - win - this.beatRef) / P) * P;
    if (!(center > this.lastCheckedBeat + 0.5 * P)) return;
    this.lastCheckedBeat = center;
    const c = Math.round(center), oldest = this.lastFrame - this.histCount + 1;
    let peak = 0;
    for (let f = c - win; f <= c + win; f++) if (f >= oldest && f <= this.lastFrame) peak = Math.max(peak, this.lowHist[f % this.histCapacity]);
    this.lastBeatPeak = peak;
    const typ = this.typicalBeatPeak;
    const hit = typ === 0 || peak >= BeatDetector.kickFraction * typ;
    if (hit) {
      this.typicalBeatPeak = typ === 0 ? peak : typ + (peak > typ ? 0.3 : 0.1) * (peak - typ);
      // Learn the pattern: short gaps belong to it, long ones were a break.
      if (this.misses <= BeatDetector.patternGap) for (let i = 0; i < this.misses; i++) this.kickRate *= 0.88;
      this.kickRate += 0.12 * (1 - this.kickRate);
      this.misses = 0;
    } else {
      this.typicalBeatPeak *= 0.995;
      this.misses++;
    }
    // A kick on every beat (house, techno): one missing kick stops the light.
    // Broken beats (DnB, hip hop) leave beats empty, so wait longer there.
    this.kickPresent = this.misses <= (this.kickRate > 0.8 ? 0 : BeatDetector.patternGap);
  }

  /** Off-beat kicks can pull the phase half a beat off. Kick and snare together
   *  land on the beat, so compare both positions and move after steady evidence. */
  checkHalfBeat() {
    const P = this.pllPeriod;
    if (!this.hasPhase || this.locked || this.inBreak || (this.kickRate > 0.8 && this.misses > 0) || P < 8 || this.histCount < 6 * P) return;
    const on = this.accent(this.beatRef, P), off = this.accent(this.beatRef + P / 2, P);
    this.halfVotes = off > 1.1 * on ? this.halfVotes + 1 : Math.max(0, this.halfVotes - 1);
    if (this.halfVotes < 8) return;
    this.halfVotes = 0; this.beatRef += P / 2; this.lastCheckedBeat = -Infinity;
    this.typicalBeatPeak = 0; this.misses = 0;
  }
  /** With a kick on every beat, only a real kick elsewhere may move the beat (not
   *  an off-beat bass line in a break). */
  kickAtPhase(phase, P) {
    if (!(this.kickRate > 0.8) || this.misses === 0 || !(this.typicalBeatPeak > 0)) return true;
    let hits = 0;
    for (let k = 0; k < 4; k++) {
      const c = Math.round(this.lastFrame - 1 - phase - k * P);
      let m = 0;
      for (let f = c - 3; f <= c + 3; f++) if (f <= this.lastFrame && f > this.lastFrame - this.histCount) m = Math.max(m, this.lowHist[f % this.histCapacity]);
      if (m >= 0.6 * this.typicalBeatPeak) hits++;
    }
    return hits >= 3;
  }
  accent(ref, P) {
    const oldest = this.lastFrame - this.histCount + 1, cap = this.histCapacity;
    let sum = 0, n = 0;
    for (let c = ref + Math.floor((this.lastFrame - 3 - ref) / P) * P; c - 3 >= oldest; c -= P) {
      let l = 0, m = 0; const r = Math.round(c);
      for (let f = r - 3; f <= r + 3; f++) { l = Math.max(l, this.lowHist[f % cap]); m = Math.max(m, this.midHist[f % cap]); }
      sum += hitStrength(l / (this.lowMean + 1e-9), m / (this.midMean + 1e-9)); n++;
    }
    return n ? sum / n : 0;
  }

  updateTempo() {
    const first = this.lastFrame - this.histCount + 1;
    for (let i = 0; i < this.histCount; i++) this.lin[i] = this.hist[(first + i) % this.histCapacity];
    const est = this.tempo.estimate(this.lin, 0, this.histCount);
    if (!est) { this.tempoConfidence *= 0.8; return; }
    const raw = est.periodFrames;
    let trustworthy = !this.inBreak;
    if (this.inBreak) { const chk = this.scorePhases(raw); if (chk) trustworthy = chk.peakiness >= this.breakThreshold; }
    if (trustworthy) this.tempoConfidence = 0.7 * this.tempoConfidence + 0.3 * est.confidence;
    if (!(est.confidence >= 0.05) || this.locked || !(trustworthy || this.period == null)) return;
    const cur = this.period;
    this.steady = cur != null && Math.abs(raw / cur - 1) < 0.02 ? Math.min(8, this.steady + 1) : Math.max(0, this.steady - 2);
    if (cur == null) { this.period = raw; this.pllPeriod = raw; this.hasPhase = false; return; }
    const rel = (a, b) => Math.abs(a / b - 1);
    let mapped = raw;
    if (rel(raw * 2, cur) < rel(mapped, cur)) mapped = raw * 2;
    if (rel(raw / 2, cur) < rel(mapped, cur)) mapped = raw / 2;
    if (rel(mapped, cur) < 0.06) {
      this.pendingCount = 0;
      if (rel(raw, cur) < 0.06) {
        this.octaveDisagree = 0; this.period = cur + 0.3 * (raw - cur);
      } else {
        this.period = cur + 0.3 * (mapped - cur);
        if (!this.octaveOverride && ++this.octaveDisagree >= 10) {
          const factor = raw / cur;
          this.period = raw; this.pllPeriod *= factor; this.octaveDisagree = 0;
        }
      }
    } else {
      if (this.pendingPeriod != null && rel(raw, this.pendingPeriod) < 0.05) {
        this.pendingCount++; this.pendingPeriod = 0.5 * (this.pendingPeriod + raw);
      } else { this.pendingPeriod = raw; this.pendingCount = 1; }
      if (this.pendingCount >= this.tuning.tempoChangeCount) {
        this.period = this.pendingPeriod; this.pllPeriod = this.pendingPeriod;
        this.octaveOverride = false; this.octaveDisagree = 0; this.pendingCount = 0;
      }
    }
  }

  novelty(pos) {
    const oldest = this.lastFrame - this.histCount + 1, i0 = Math.floor(pos);
    if (i0 < oldest || i0 + 1 > this.lastFrame) return 0;
    const f = pos - i0, a = this.hist[i0 % this.histCapacity], b = this.hist[(i0 + 1) % this.histCapacity];
    return a + (b - a) * f;
  }

  scorePhases(P) {
    if (!(P >= 2)) return null;
    const nPhases = Math.min(Math.ceil(P), this.phaseScores.length);
    const span = Math.min(this.histCount - 3, 4 * this.frameRate);
    const K = Math.min(Math.floor(span / P), this.combWeights.length);
    if (K < 2) return null;
    const tau = 1.5 * this.frameRate;
    for (let k = 0; k < K; k++) this.combWeights[k] = Math.exp(-k * P / tau);
    const now = this.lastFrame;
    let best = 0, bestScore = -1, sum = 0;
    for (let phi = 0; phi < nPhases; phi++) {
      let s = 0;
      for (let k = 0; k < K; k++) {
        const pos = now - 1 - phi - k * P;
        s += this.combWeights[k] * (0.25 * this.novelty(pos - 1) + 0.5 * this.novelty(pos) + 0.25 * this.novelty(pos + 1));
      }
      this.phaseScores[phi] = s; sum += s;
      if (s > bestScore) { bestScore = s; best = phi; }
    }
    return { best, bestScore, nPhases, peakiness: sum > 0 ? bestScore * nPhases / sum : 1 };
  }

  updatePhase() {
    const P = this.pllPeriod, r = this.scorePhases(P);
    if (!r) return;
    const { bestScore, nPhases, peakiness } = r;
    let best = r.best;
    const now = this.lastFrame;
    this.rhythmStrength += 0.05 * (peakiness - this.rhythmStrength);
    if (!this.inBreak) this.typicalStrength += 0.002 * (this.rhythmStrength - this.typicalStrength);
    if (!(bestScore > 0)) return;
    if (this.hasPhase && this.inBreak) return;
    const ps = this.phaseScores;
    if (this.hasPhase) {
      // Follow the peak nearest the predicted beat, so an off-beat kick can't
      // drag the beat along. Jump only if another place is clearly stronger for 2 s.
      const phi = (((now - 1 - this.beatRef) % P) + P) % P, reach = Math.floor(P / 5);
      let near = -1, nearScore = -1;
      for (let d = -reach; d <= reach; d++) {
        const i = ((Math.round(phi) + d) % nPhases + nPhases) % nPhases;
        if (ps[i] > nearScore) { nearScore = ps[i]; near = i; }
      }
      this.farCount = bestScore > 1.8 * nearScore && this.kickAtPhase(best, P) ? this.farCount + 1 : Math.max(0, this.farCount - 2);
      if (this.farCount * this.phaseInterval < 2 * this.frameRate) {
        // A kick on every beat and now it's gone: hold the beat through the break.
        if (this.kickRate > 0.8 && this.misses > 0) return;
        best = near;
      }
      else { this.farCount = 0; this.hasPhase = false; this.lastCheckedBeat = -Infinity; }
    }
    const l = ps[(best - 1 + nPhases) % nPhases], c = ps[best], rr = ps[(best + 1) % nPhases];
    const d = l - 2 * c + rr;
    const off = d < 0 ? 0.5 * (l - rr) / d : 0;
    const measured = now - 1 - (best + Math.max(-0.5, Math.min(0.5, off)));
    if (!this.hasPhase) { this.beatRef = measured; this.hasPhase = true; return; }
    const k = Math.round((measured - this.beatRef) / P);
    const predicted = this.beatRef + k * P, e = measured - predicted;
    this.beatRef = predicted + 0.12 * e;
    if (!this.locked && this.period != null) {
      const q = this.quantizedPeriod(this.period);
      if (q != null) this.pllPeriod = q;
      else {
        const t = this.tuning;
        this.pllPeriod += t.periodGain * e;
        this.pllPeriod += t.periodPull * (this.period - this.pllPeriod);
        this.pllPeriod = Math.min(Math.max(this.pllPeriod, this.period * (1 - t.periodClamp)), this.period * (1 + t.periodClamp));
      }
    }
  }

  quantizedPeriod(target) {
    if (!this.quantizeToWholeBPM) { this.quantizedBPM = null; return null; }
    const bpm = 60 * this.frameRate / target;
    if (this.quantizedBPM != null && Math.abs(bpm - this.quantizedBPM) < BeatDetector.quantizeRelease) return 60 * this.frameRate / this.quantizedBPM;
    const r = Math.round(bpm);
    if (Math.abs(bpm - r) >= BeatDetector.quantizeWindow) { this.quantizedBPM = null; return null; }
    this.quantizedBPM = r;
    return 60 * this.frameRate / r;
  }

  updateState() {
    const st = this.state, now = this.samplesProcessed / this.sampleRate;
    st.streamTime = now;
    st.isLocked = this.locked;
    st.isQuantized = this.quantizeToWholeBPM && this.quantizedBPM != null && !this.locked;
    // Dense, loud mixes repeat less clearly; the same tempo again and again counts too.
    st.confidence = Math.min(1, this.tempoConfidence * (1 + this.steady / 6));
    if (this.period == null || !(this.pllPeriod > 0)) { st.bpm = 0; st.isActive = false; return; }
    st.bpm = 60 * this.frameRate / this.pllPeriod;
    st.periodSeconds = this.pllPeriod * this.hop / this.sampleRate;
    if (this.hasPhase) {
      const refTime = ((this.beatRef + 1) * this.hop - this.lag) / this.sampleRate;
      const k = Math.floor((now - refTime) / st.periodSeconds) + 1;
      st.nextBeatTime = refTime + k * st.periodSeconds;
      // Number the beats, also the silent ones.
      if (this.anchor == null) this.anchor = { t: st.nextBeatTime, i: 0 };
      const step = Math.round((st.nextBeatTime - this.anchor.t) / st.periodSeconds);
      if (step !== 0) this.anchor = { t: st.nextBeatTime, i: this.anchor.i + step };
      else this.anchor.t = st.nextBeatTime;
      st.beatIndex = this.anchor.i;
    }
    const gate = this.hasPhase && BeatDetector.isActive(st.confidence, st.levelDB, this.sensitivity);
    st.kickPresent = this.kickPresent;
    st.isActive = gate && this.kickPresent;
  }

  static isActive(confidence, levelDB, sensitivity) {
    const s = Math.max(0, Math.min(1, sensitivity));
    return confidence >= 0.30 - 0.25 * s && levelDB >= -40 - 30 * s;
  }
}

/** Beat grid of a whole file: beat times (s), per-beat kick flags. */
export class BeatGrid {
  constructor(bpm, beats, kicks) {
    this.bpm = bpm; this.beats = beats;
    this.kicks = kicks || beats.map(() => true);
  }
  firstBeatIndex(t) {
    let lo = 0, hi = this.beats.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.beats[mid] < t) lo = mid + 1; else hi = mid; }
    return lo;
  }
  beat(t, tempoFactor = 1) {
    const b = this.beats;
    if (b.length <= 1) return null;
    const i = this.firstBeatIndex(t);
    const spacing = j => j + 1 < b.length ? b[j + 1] - b[j] : b[j] - b[j - 1];
    if (tempoFactor >= 2) {
      if (i >= b.length) return null;
      if (i > 0) { const mid = 0.5 * (b[i - 1] + b[i]); if (mid >= t) return { time: mid, period: 0.5 * spacing(i - 1), index: 2 * (i - 1) + 1 }; }
      return { time: b[i], period: 0.5 * spacing(i), index: 2 * i };
    }
    if (tempoFactor <= 0.5) {
      const even = i % 2 === 0 ? i : i + 1;
      if (even >= b.length) return null;
      return { time: b[even], period: 2 * spacing(even), index: even / 2 };
    }
    if (i >= b.length) return null;
    return { time: b[i], period: spacing(i), index: i };
  }
  /** Like beat(), but skips beats without a kick. */
  kickBeat(t, tempoFactor = 1) {
    let q = t;
    for (let n = 0; n < 2 * this.beats.length + 2; n++) {
      const b = this.beat(q, tempoFactor);
      if (!b) return null;
      const gi = this.firstBeatIndex(b.time - 1e-6);
      if (gi < this.kicks.length && this.kicks[gi]) return b;
      q = b.time + 1e-4;
    }
    return null;
  }
  /** Ranges [start, end] (s) with at least `minBeats` beats in a row without a kick. */
  breakRanges(minBeats = 8) {
    const out = [], n = Math.min(this.beats.length, this.kicks.length);
    let start = null;
    const close = end => {
      if (start == null || end - start < minBeats) return;
      const hi = end < this.beats.length ? this.beats[end] : this.beats[end - 1] + 60 / this.bpm;
      out.push([this.beats[start], hi]);
    };
    for (let i = 0; i < n; i++) {
      if (!this.kicks[i]) { if (start == null) start = i; }
      else { close(i); start = null; }
    }
    close(n);
    return out;
  }
}

/** Whole-file analysis: global tempo + dynamic-programming beat tracking (Ellis 2007). */
export class OfflineBeatAnalyzer {
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.onset = new OnsetDetector(sampleRate);
    this.raw = []; this.low = []; this.mid = [];
  }
  get frameRate() { return this.onset.frameRate; }
  process(samples, from = 0, count = samples.length - from) {
    this.onset.process(samples, from, count, (_, v) => { this.raw.push(v); this.low.push(this.onset.low); this.mid.push(this.onset.mid); });
  }
  finish(minBPM = 60, maxBPM = 200, tightness = 100) {
    const raw = this.raw, n = raw.length, fr = this.onset.frameRate;
    if (n <= Math.floor(4 * fr)) return null;
    const half = Math.max(2, Math.floor(0.125 * fr));
    const o = new Float32Array(n), prefix = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + raw[i];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - half), b = Math.min(n, i + half + 1);
      o[i] = Math.max(0, raw[i] - (prefix[b] - prefix[a]) / (b - a));
    }
    let sd = 0;
    for (let i = 0; i < n; i++) sd += o[i] * o[i];
    sd = Math.sqrt(sd / n);
    if (!(sd > 1e-9)) return null;
    for (let i = 0; i < n; i++) o[i] /= sd;

    const win = Math.floor(10 * fr);
    const est = new TempoEstimator(fr, minBPM, maxBPM, Math.min(win, n));
    const estimates = [];
    let start = 0;
    do {
      const len = Math.min(win, n - start);
      const e = est.estimate(o, start, len);
      if (e && e.confidence > 0.05) estimates.push([e.periodFrames, e.confidence]);
      start += Math.floor(win / 2);
    } while (start + Math.floor(win / 2) < n);
    if (!estimates.length) return null;
    const ref = estimates.reduce((a, b) => b[1] > a[1] ? b : a)[0];
    const folded = estimates.map(([p, c]) => {
      let q = p;
      while (q > ref * 1.414) q /= 2;
      while (q < ref / 1.414) q *= 2;
      return [q, c];
    }).sort((a, b) => a[0] - b[0]);
    const total = folded.reduce((s, x) => s + x[1], 0);
    let acc = 0, period = folded[0][0];
    for (const [p, c] of folded) { acc += c; if (acc >= total / 2) { period = p; break; } }
    const near = folded.filter(x => Math.abs(x[0] / period - 1) < 0.03);
    if (near.length) {
      const w = near.reduce((s, x) => s + x[1], 0);
      period = near.reduce((s, x) => s + x[0] * x[1], 0) / w;
    }

    const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
    const minPrev = Math.round(period / 2), maxPrev = Math.round(2 * period);
    const penalty = new Float64Array(maxPrev + 1);
    for (let d = Math.max(1, minPrev); d <= maxPrev; d++) { const x = Math.log(d / period); penalty[d] = -tightness * x * x; }
    for (let t = 0; t < n; t++) {
      let best = -Infinity, arg = -1;
      const lo = t - maxPrev, hi = t - minPrev;
      if (hi >= 0) for (let tau = Math.max(0, lo); tau <= hi; tau++) {
        const v = score[tau] + penalty[t - tau];
        if (v > best) { best = v; arg = tau; }
      }
      if (arg >= 0 && best > 0) { score[t] = o[t] + best; back[t] = arg; } else score[t] = o[t];
    }
    let end = n - 1, bestEnd = -Infinity;
    for (let t = Math.max(0, n - Math.floor(period)); t < n; t++) if (score[t] > bestEnd) { bestEnd = score[t]; end = t; }
    const frames = [];
    for (let t = end; t >= 0; t = back[t]) frames.push(t);
    frames.reverse();

    const w2 = Math.max(1, Math.floor(0.4 * period));
    const energy = f => {
      const a = Math.max(0, f - w2), b = Math.min(n, f + w2 + 1);
      let s = 0; for (let i = a; i < b; i++) s += o[i];
      return s / (b - a);
    };
    const energies = frames.map(energy);
    const medianEnergy = [...energies].sort((a, b) => a - b)[energies.length >> 1];
    let firstIdx = 0, lastIdx = frames.length - 1;
    while (firstIdx < lastIdx && energies[firstIdx] < 0.15 * medianEnergy) firstIdx++;
    while (lastIdx > firstIdx && energies[lastIdx] < 0.15 * medianEnergy) lastIdx--;
    let kept = frames.slice(firstIdx, lastIdx + 1);
    const around = (a, f) => { let m = 0; const c = Math.round(f); for (let i = Math.max(0, c - 3); i <= Math.min(n - 1, c + 3); i++) m = Math.max(m, a[i]); return m; };
    const strongest = a => { const v = kept.map(f => around(a, f)).concat(kept.map(f => around(a, f + period / 2))).sort((x, y) => x - y); return v[Math.floor(v.length * 0.9)] || 1e-9; };
    // 1 = as strong as the track's clear kicks (or snares); a hi-hat counts less.
    const kickTop = strongest(this.low), snareTop = strongest(this.mid);
    const accent = f => hitStrength(8 * around(this.low, f) / kickTop, 8 * around(this.mid, f) / snareTop) / 8;
    // Judge only where the kick plays: in a break just the hi-hats are left.
    const kickNear = f => { for (let k = -4; k <= 4; k++) if (Math.max(around(this.low, f + k * period), around(this.low, f + (k + 0.5) * period)) > 0.4 * kickTop) return true; return false; };
    const strength = list => mean(list.filter(kickNear).map(accent));
    // Music made to a click has one tempo all the way: then a straight grid is
    // more exact than following every hit, and it holds through the breaks.
    const straight = straightGrid(o, period, kept);
    if (straight) { kept = straight.frames; period = straight.period; }
    // Kick and snare land on the beat; off-beat kicks must not win.
    const halfway = kept.slice(1).map((f, i) => 0.5 * (f + kept[i]));
    if (halfway.length && strength(halfway) > 1.1 * strength(kept)) kept = halfway;
    // Drum & bass found at half tempo: kick and snare then take turns on and
    // between the beats, about equally strong, and most 10-second windows say so.
    const mids = kept.slice(1).map((f, i) => 0.5 * (f + kept[i]));
    let fast = 0, slow = 0;
    for (const [p, c] of estimates) { if (Math.abs(2 * p / period - 1) < 0.04) fast += c; else if (Math.abs(p / period - 1) < 0.04) slow += c; }
    const on = strength(kept), between = strength(mids);
    if (straight && 120 * fr / period >= 155 && 120 * fr / period <= maxBPM && between > 0.75 * on && fast > slow) {
      kept = kept.flatMap((f, i) => i < mids.length ? [f, mids[i]] : [f]);
      period /= 2;
    }

    const hop = this.onset.hopSize, lagS = this.onset.onsetLagSamples;
    const beats = kept.map(f => {
      let pos = f;
      if (!straight && Number.isInteger(f) && f > 0 && f < n - 1) {
        const a = o[f - 1], b = o[f], c = o[f + 1];
        if (b >= a && b >= c) { const d = a - 2 * b + c; if (d < 0) pos += Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / d)); }
      }
      return ((pos + 1) * hop - lagS) / this.sampleRate;
    });
    const kw = Math.max(2, Math.round(0.035 * fr));
    const peaks = kept.map(f => {
      let p = 0; const c = Math.round(f);
      for (let i = Math.max(0, c - kw); i <= Math.min(n - 1, c + kw); i++) p = Math.max(p, this.low[i]);
      return p;
    });
    const strong = [...peaks].sort((a, b) => a - b)[Math.floor(peaks.length * 0.75)];
    const hits = peaks.map(p => p >= BeatDetector.kickFraction * strong);
    const kicks = kickPattern(hits);
    const bpm = 60 * fr / period;
    const near2 = Math.round(bpm * 2) / 2;
    const grid = new BeatGrid(Math.abs(bpm - near2) < 0.03 ? near2 : bpm, beats, kicks);
    grid.hits = hits;
    return grid;
  }
}

/** Kick or snare counts as one hit; both at once only a little more. */
const hitStrength = (low, mid) => { const l = Math.min(8, low), m = Math.min(8, mid); return Math.max(l, m) + 0.25 * Math.min(l, m); };
const mean = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; };

/** Best constant-tempo grid, or null if the music doesn't hold one tempo. */
function straightGrid(o, period, dp) {
  const n = o.length, span = dp[dp.length - 1] - dp[0], beats = Math.round(span / period);
  if (beats < 32) return null;
  const val = x => { const i = Math.round(x); return i > 0 && i < n - 1 ? Math.max(o[i], 0.7 * o[i - 1], 0.7 * o[i + 1]) : 0; };
  const score = (P, phase) => { let s = 0, c = 0; for (let x = phase; x < n; x += P) { s += val(x); c++; } return s / c; };
  // Widen in steps: a short stretch fixes the tempo roughly, the whole track exactly.
  let best = { s: -1, P: period, ph: 0 };
  const step = 1 / beats;
  for (let P = period * 0.985; P <= period * 1.015; P += step) {
    for (let ph = 0; ph < P; ph += 2) { const s = score(P, ph); if (s > best.s) best = { s, P, ph }; }
  }
  const { P: P0, ph: ph0 } = best;
  for (let P = P0 - step; P <= P0 + step; P += step / 8)
    for (let ph = ph0 - 3; ph <= ph0 + 3; ph += 0.25) { const s = score(P, ph); if (s > best.s) best = { s, P, ph }; }
  const free = mean(dp.map(val));
  if (best.s < 0.5 * free || best.s < 3 * mean(o)) return null;
  const P = best.P, ph = ((best.ph % P) + P) % P, frames = [];
  for (let x = ph; x < n - 1; x += P) if (x >= dp[0] - 0.5 * P && x <= dp[dp.length - 1] + 0.5 * P) frames.push(x);
  // Average distance from the grid to the hits: removes the last fraction of a frame.
  let e = 0, w = 0;
  for (const x of frames) { let m = Math.round(x); for (let i = m - 3, c = m; i <= c + 3; i++) if (o[i] > (o[m] || 0)) m = i; const v = o[m] || 0; if (v > 1) { e += v * (m - x); w += v; } }
  const shift = w ? e / w : 0;
  return { period: P, frames: frames.map(x => x + shift) };
}

/** Which beats may flash: all beats with a kick, plus the gaps of a broken-beat pattern. */
function kickPattern(hits) {
  const n = hits.length, out = hits.slice();
  for (let i = 0; i < n; i++) {
    if (hits[i]) continue;
    let a = i, b = i;
    while (a >= 0 && !hits[a]) a--;
    while (b < n && !hits[b]) b++;
    if (a < 0 || b >= n || b - a - 1 > BeatDetector.patternGap) continue;
    let c = 0, m = 0;
    for (let j = Math.max(0, i - 16); j <= Math.min(n - 1, i + 16); j++) { m++; if (hits[j]) c++; }
    if (c / m < 0.8 && c / m > 0.12) out[i] = true;
  }
  return out;
}

/** Waveform overview: one normalised peak and RMS value per bin. */
export class WaveformBuilder {
  constructor(totalFrames, bins = 600) {
    const b = Math.max(1, bins);
    this.framesPerBin = Math.max(1, Math.max(1, totalFrames) / b);
    this.peaks = new Float32Array(b); this.sum = new Float64Array(b); this.count = new Int32Array(b);
    this.frame = 0;
  }
  process(samples, from = 0, count = samples.length - from) {
    const last = this.peaks.length - 1;
    for (let i = 0; i < count; i++) {
      const bin = Math.min(last, Math.floor((this.frame + i) / this.framesPerBin));
      const s = samples[from + i], a = Math.abs(s);
      if (a > this.peaks[bin]) this.peaks[bin] = a;
      this.sum[bin] += s * s; this.count[bin]++;
    }
    this.frame += count;
  }
  finish() {
    const rms = Array.from(this.sum, (s, i) => this.count[i] ? Math.sqrt(s / this.count[i]) : 0);
    const mp = Math.max(...this.peaks, 1e-6), mr = Math.max(...rms, 1e-6);
    return { peaks: Array.from(this.peaks, p => p / mp), rms: rms.map(r => r / mr) };
  }
}

/** Turns predicted beats into torch on/off times within the torch's limits. */
export class FlashPlanner {
  constructor() { this.reset(); }
  reset() { this.lastBeatTime = -Infinity; this.lastPeriod = 0.5; this.lastOffTime = -Infinity; this.counter = 0; }
  queryTime(now, s) { return Math.max(now + s.leadTime - 0.001, this.lastBeatTime + 0.5 * this.lastPeriod); }
  plan(beatTime, period, index, s) {
    if (!(beatTime > this.lastBeatTime + 0.4 * period)) return null;
    const n = index ?? this.counter;
    this.counter++;
    this.lastBeatTime = beatTime; this.lastPeriod = period;
    const divisor = Math.max(1, s.divisor);
    let fire = n % divisor === 0;
    const on = beatTime - s.leadTime;
    const maxOn = period * divisor - s.minOffTime;
    const duration = Math.max(s.minOnTime, Math.min(s.flashLength, maxOn));
    if (on < this.lastOffTime + s.minOffTime - 1e-6) fire = false;
    if (maxOn < s.minOnTime) fire = fire && n % (2 * divisor) === 0;
    const plan = { beatTime, onTime: on, offTime: on + duration, fire };
    if (fire) this.lastOffTime = plan.offTime;
    return plan;
  }
}

/** Half-beat (8th note) source from a beat source. */
export function halfBeat(beat, query) {
  const mid = beat.time - beat.period / 2;
  if (mid >= query) return { time: mid, period: beat.period / 2, index: beat.index == null ? null : 2 * beat.index - 1 };
  return { time: beat.time, period: beat.period / 2, index: beat.index == null ? null : 2 * beat.index };
}

export class TapTempo {
  constructor() { this.taps = []; }
  tap(t) {
    const last = this.taps[this.taps.length - 1];
    if (last != null && (t - last > 2 || t <= last)) this.taps = [];
    this.taps.push(t);
    if (this.taps.length > 8) this.taps.splice(0, this.taps.length - 8);
    return this.bpm;
  }
  get bpm() {
    if (this.taps.length < 3) return null;
    const iv = [];
    for (let i = 1; i < this.taps.length; i++) iv.push(this.taps[i] - this.taps[i - 1]);
    iv.sort((a, b) => a - b);
    const med = iv[iv.length >> 1];
    const good = iv.filter(x => Math.abs(x - med) < 0.15 * med);
    return 60 / (good.reduce((a, b) => a + b, 0) / good.length);
  }
  reset() { this.taps = []; }
}

/** Loudness and shape of a whole track, for the visuals: 50 levels a second
 *  (low band and full mix) and 400 min/max pairs a second for the scope. */
export class LevelBuilder {
  static rate = 50;
  static scopeRate = 400;
  constructor(sampleRate, totalFrames) {
    this.sr = sampleRate;
    const sec = totalFrames / sampleRate;
    this.low = new Float32Array(Math.ceil(sec * LevelBuilder.rate) + 1);
    this.full = new Float32Array(this.low.length);
    this.high = new Float32Array(this.low.length);
    this.min = new Int8Array(Math.ceil(sec * LevelBuilder.scopeRate) + 1);
    this.max = new Int8Array(this.min.length);
    this.k = 1 - Math.exp(-2 * Math.PI * 120 / sampleRate);
    this.h = 1 - Math.exp(-2 * Math.PI * 2500 / sampleRate);
    this.a = this.b = this.c = 0; this.frame = 0;
  }
  process(x, from, count) {
    const perLevel = this.sr / LevelBuilder.rate, perScope = this.sr / LevelBuilder.scopeRate;
    for (let i = from; i < from + count; i++, this.frame++) {
      const s = x[i];
      this.a += this.k * (s - this.a); this.b += this.k * (this.a - this.b); this.c += this.h * (s - this.c);
      const l = Math.floor(this.frame / perLevel), q = Math.floor(this.frame / perScope);
      this.low[l] += this.b * this.b; this.full[l] += s * s; this.high[l] += (s - this.c) * (s - this.c);
      const v = Math.max(-127, Math.min(127, Math.round(s * 127)));
      if (v < this.min[q]) this.min[q] = v;
      if (v > this.max[q]) this.max[q] = v;
    }
  }
  finish() {
    const per = this.sr / LevelBuilder.rate;
    for (const a of [this.low, this.full, this.high]) for (let i = 0; i < a.length; i++) a[i] = Math.sqrt(a[i] / per);
    return { low: this.low, full: this.full, high: this.high, min: this.min, max: this.max };
  }
}

/** Finds beat 1 of the bar (0-3: index of the first downbeat) and splits the track
 *  into intro / groove / break / build / drop / outro on bar lines. */
export function findStructure(grid, levels) {
  const b = grid.beats, n = b.length, R = LevelBuilder.rate;
  if (n < 32) return { downbeat: 0, sections: [] };
  const db = (a, t0, t1) => {
    let s = 0, c = 0;
    for (let i = Math.max(0, Math.floor(t0 * R)); i < Math.min(a.length, Math.ceil(t1 * R)); i++) { s += a[i] * a[i]; c++; }
    return Math.max(-60, 10 * Math.log10((c ? s / c : 0) + 1e-7));
  };
  const end = i => i + 1 < n ? b[i + 1] : b[n - 1] + (b[n - 1] - b[n - 2]);
  const F = b.map((t, i) => [db(levels.low, t, end(i)), db(levels.full, t, end(i)), db(levels.high, t, end(i))]);
  // The music changes on beat 1: new parts, instruments and drops start there.
  const change = [];
  for (let i = 4; i + 8 <= n; i++) {   // not the very end: a cut-off tail isn't a new part
    let d = 0;
    for (let f = 0; f < 3; f++) {
      let p = 0, q = 0;
      for (let j = 0; j < 4; j++) { p += F[i - 4 + j][f]; q += F[i + j][f]; }
      d += Math.abs(q - p) / 4;
    }
    change.push([i, d]);
  }
  const peaks = change.filter(([, d], k) => d >= (change[k - 1]?.[1] ?? 0) && d >= (change[k + 1]?.[1] ?? 0));
  const sum = [0, 1, 2, 3].map(p => {
    const v = peaks.filter(c => c[0] % 4 === p).map(c => c[1]).sort((x, y) => y - x);
    return v.slice(0, 12).reduce((s, x) => s + x, 0);
  });
  const downbeat = sum.indexOf(Math.max(...sum));

  const bars = [];
  for (let i = downbeat; i + 4 <= n; i += 4) bars.push({ i, low: F.slice(i, i + 4).reduce((s, x) => s + x[0], 0) / 4 });
  const top = bars.map(x => x.low).sort((x, y) => y - x)[Math.floor(bars.length * 0.15)];
  const loud = bars.map(x => x.low > top - 4.5);
  // A bar or two of fill doesn't end a part.
  const fill = (v, max) => { for (let i = 0; i < loud.length;) { let j = i; while (j < loud.length && loud[j] === loud[i]) j++; if (loud[i] !== v && j - i <= max && i > 0 && j < loud.length) for (let k = i; k < j; k++) loud[k] = v; i = j; } };
  fill(true, 2); fill(false, 1);
  // A song at one level all the way (a ballad) has no drops.
  const contrast = loud.filter(Boolean).length < 0.8 * loud.length;
  const sections = [], add = (type, x, y) => { if (y > x) sections.push({ type, start: b[bars[x].i], end: y < bars.length ? b[bars[y].i] : end(n - 1), bars: y - x }); };
  for (let i = 0; i < loud.length;) {
    let j = i; while (j < loud.length && loud[j] === loud[i]) j++;
    if (loud[i]) add(contrast && i >= 4 ? 'drop' : 'groove', i, j);
    else if (j === loud.length) add('outro', i, j);
    else { const build = contrast ? Math.min(8, Math.floor((j - i) / 2)) : 0; add(i === 0 ? 'intro' : 'break', i, j - build); add('build', j - build, j); }
    i = j;
  }
  return { downbeat, sections };
}
