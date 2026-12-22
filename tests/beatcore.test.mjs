// Tests for lightbeat/beatcore.js with synthetic audio. Run: node tests/beatcore.test.mjs
import { LevelBuilder, findStructure, BeatDetector, OfflineBeatAnalyzer, FlashPlanner, BeatGrid } from '../app/beatcore.js';

const SR = 48000;
let failures = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) failures++; };

// Deterministic noise.
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 * 2 - 1; };

/** Kick drum track. `kickAt(i)` says whether beat i has a kick; pads/hats optional. */
function track({ bpm, seconds, offset = 0.1, kickAt = () => true, hats = false, pad = false, noise = 0.005 }) {
  const n = Math.floor(seconds * SR), x = new Float32Array(n), period = 60 / bpm, beats = [];
  for (let i = 0; ; i++) {
    const t = offset + i * period;
    if (t >= seconds - 0.3) break;
    beats.push(t);
    const s0 = Math.round(t * SR);
    if (kickAt(i, t)) {
      for (let j = 0; j < 0.25 * SR && s0 + j < n; j++) {
        const tt = j / SR, f = 50 + 90 * Math.exp(-tt * 30);
        x[s0 + j] += 0.8 * Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * 12) + (j < 0.003 * SR ? 0.3 * rnd() : 0);
      }
    }
    if (hats) {
      const h0 = Math.round((t + period / 2) * SR);
      for (let j = 0; j < 0.04 * SR && h0 + j < n; j++) x[h0 + j] += 0.15 * rnd() * Math.exp(-j / SR * 80);
    }
  }
  for (let i = 0; i < n; i++) {
    x[i] += noise * rnd();
    if (pad) x[i] += 0.1 * Math.sin(2 * Math.PI * 220 * i / SR) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.3 * i / SR));
  }
  return { x, beats, period };
}

/** Feeds in 512-sample blocks; calls probe(state, time) after each block. */
function run(det, x, probe) {
  for (let i = 0; i < x.length; i += 512) { det.process(x, i, Math.min(512, x.length - i)); probe?.(det.state); }
}
const phaseErr = (t, beats, period) => {
  let best = Infinity;
  for (const b of beats) { const d = Math.abs(t - b); if (d < best) best = d; }
  return Math.min(best, period - best);
};

// 1. Tempo and phase at several tempos.
for (const bpm of [90, 120, 128, 174]) {
  const { x, beats, period } = track({ bpm, seconds: 20, hats: true });
  const d = new BeatDetector(SR);
  const errs = []; let on = 0, total = 0;
  // The track stops 0.3 s before the end, so judge "active" up to 1 s before it.
  run(d, x, st => {
    if (st.streamTime > 12 && st.streamTime < 19) { total++; if (st.isActive) { on++; errs.push(phaseErr(st.nextBeatTime, beats, period)); } }
  });
  const st = d.state;
  const maxErr = errs.length ? Math.max(...errs) * 1000 : NaN;
  check(Math.abs(st.bpm - bpm) <= 1 && on === total && maxErr < 10,
    `${bpm} BPM: found ${st.bpm.toFixed(2)}, active ${on}/${total}, max phase error ${maxErr.toFixed(1)} ms`);
}

// 2. Whole-BPM rounding: 127.85 → 128 shown.
{
  const { x } = track({ bpm: 127.85, seconds: 20 });
  const d = new BeatDetector(SR); d.quantizeToWholeBPM = true;
  run(d, x);
  check(d.state.isQuantized && Math.abs(d.state.bpm - 128) < 1e-6, `rounding 127.85: ${d.state.bpm.toFixed(3)}, quantized ${d.state.isQuantized}`);
}

// 3. Break: no flashing while the kick is gone (pads keep playing), back on after.
{
  const bpm = 128, bs = 16, be = 32;
  const { x, beats, period } = track({ bpm, seconds: 44, pad: true, kickAt: (i, t) => t < bs || t >= be });
  const d = new BeatDetector(SR);
  let activeInBreak = 0, samplesInBreak = 0, backOn = null, errs = [];
  run(d, x, st => {
    const t = st.streamTime;
    if (t > bs + 2.5 * period && t < be) { samplesInBreak++; if (st.isActive) activeInBreak++; }
    if (t >= be && st.isActive && backOn == null) backOn = t - be;
    if (t > be + 2.5 * period && st.isActive) errs.push(phaseErr(st.nextBeatTime, beats, period));
  });
  const maxErr = Math.max(...errs) * 1000;
  check(activeInBreak === 0 && backOn != null && backOn < 1.5 && maxErr < 15,
    `break: active in break ${activeInBreak}/${samplesInBreak}, back on after ${backOn?.toFixed(2)} s, phase error after ${maxErr.toFixed(1)} ms`);
}

// 4. Silence and noise never flash.
{
  const d = new BeatDetector(SR);
  const x = new Float32Array(SR * 15); for (let i = 0; i < x.length; i++) x[i] = 0.3 * rnd();
  let act = 0; run(d, x, st => { if (st.isActive) act++; });
  check(act === 0, `white noise: active ${act} times`);
}

// 5. Offline grid: tempo, beat accuracy, kick flags in a break.
{
  const bpm = 124;
  const { x, beats, period } = track({ bpm, seconds: 60, hats: true, kickAt: (i, t) => t < 25 || t >= 40 });
  const a = new OfflineBeatAnalyzer(SR);
  for (let i = 0; i < x.length; i += 4096) a.process(x, i, Math.min(4096, x.length - i));
  const g = a.finish();
  const errs = g.beats.filter(t => t > 1 && t < 24).map(t => phaseErr(t, beats, period));
  const breaks = g.breakRanges();
  check(Math.abs(g.bpm - bpm) < 0.5 && Math.max(...errs) < 0.004 && breaks.length === 1 && Math.abs(breaks[0][0] - 25) < 0.6 && Math.abs(breaks[0][1] - 40) < 0.6,
    `grid: ${g.bpm.toFixed(2)} BPM, max beat error ${(Math.max(...errs) * 1000).toFixed(1)} ms, breaks ${JSON.stringify(breaks.map(r => r.map(v => +v.toFixed(2))))}`);
  const kb = g.kickBeat(30);
  check(kb && kb.time >= 39.5, `grid kickBeat skips the break: next kick at ${kb?.time.toFixed(2)} s`);
}

// 6. Flash planner limits at 500 BPM.
{
  const p = new FlashPlanner(), s = { flashLength: 0.08, leadTime: 0.05, divisor: 1, minOnTime: 0.03, minOffTime: 0.05 };
  let fired = 0; const per = 60 / 500;
  for (let i = 0; i < 100; i++) { const pl = p.plan(i * per, per, i, s); if (pl.fire) { fired++; if (pl.offTime - pl.onTime < 0.03 - 1e-9) failures++; } }
  check(fired === 100, `planner at 500 BPM: ${fired}/100 flashes`);
}

// ---- Harder music: patterns that used to fool the detector ----
function pattern({ bpm, seconds, kicks, snares = [], bass = [], hats = [], quiet = () => false }) {
  const n = Math.floor(seconds * SR), x = new Float32Array(n), P = 60 / bpm;
  const burst = (t, g, dec) => { for (let j = 0, s = Math.round(t * SR); j < 0.15 * SR && s + j < n; j++) x[s + j] += g * rnd() * Math.exp(-j / SR * dec); };
  for (let bar = 0; bar * 4 * P < seconds; bar++) {
    const at = b => (bar * 4 + b) * P;
    if (!quiet(bar)) for (const b of kicks) { let ph = 0; for (let j = 0, s = Math.round(at(b) * SR); j < 0.2 * SR && s + j < n; j++) { const u = j / SR; ph += 2 * Math.PI * (50 + 110 * Math.exp(-u * 40)) / SR; x[s + j] += 0.8 * Math.sin(ph) * Math.exp(-u * 18); } }
    for (const b of snares) burst(at(b), 0.45, 22);
    for (const b of hats) burst(at(b), 0.12, 60);
    for (const b of bass) for (let j = 0, s = Math.round(at(b) * SR), m = Math.round(P * 0.4 * SR); j < m && s + j < n; j++) { const e = Math.min(1, j / 200, (m - j) / 400); for (let h = 1; h < 8; h++) x[s + j] += 0.2 * e * Math.sin(2 * Math.PI * 55 * h * j / SR) / h; }
  }
  for (let i = 0; i < n; i++) x[i] += 0.002 * rnd();
  return { x, P };
}
const eighths = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], off = [0.5, 1.5, 2.5, 3.5], four = [0, 1, 2, 3];
const gap = (t, P) => { const e = ((t / P) % 1 + 1) % 1; return Math.min(e, 1 - e) * P * 1000; };
for (const [name, o] of [
  ['drum & bass 174 (was 116)', { bpm: 174, kicks: [0, 2.5], snares: [1, 3], hats: eighths }],
  ['hip hop 88 with off-beat kicks', { bpm: 88, kicks: [0, 1.5, 2.5], snares: [1, 3], hats: eighths }],
]) {
  const { x, P } = pattern({ ...o, seconds: 40 }), d = new BeatDetector(SR); d.quantizeToWholeBPM = true;
  let on = 0, all = 0, worst = 0;
  run(d, x, st => { if (st.streamTime > 15 && st.streamTime < 38) { all++; if (st.isActive) { on++; worst = Math.max(worst, gap(st.nextBeatTime, P)); } } });
  const a = new OfflineBeatAnalyzer(SR); a.process(x); const g = a.finish();
  const fileErr = Math.max(...g.beats.map(b => gap(b, P)));
  check(Math.abs(d.state.bpm - o.bpm) < 0.5 && on / all > 0.95 && worst < 15, `${name}: live ${d.state.bpm.toFixed(1)}, active ${(100 * on / all).toFixed(0)} %, max error ${worst.toFixed(1)} ms`);
  check(Math.abs(g.bpm - o.bpm) < 0.1 && fileErr < 15, `${name}: file ${g.bpm.toFixed(2)}, max error ${fileErr.toFixed(1)} ms`);
}
for (const [name, extra] of [['off-beat bass', { bass: off }], ['claps', { snares: [1, 3] }]]) {
  const bpm = 126, { x, P } = pattern({ bpm, seconds: 60, kicks: four, hats: off, quiet: b => b >= 16 && b < 23, ...extra });
  const t0 = 64 * P, t1 = 92 * P, d = new BeatDetector(SR); d.quantizeToWholeBPM = true;
  let lit = 0, all = 0, before = null, after = null;
  run(d, x, st => {
    const t = st.streamTime;
    if (t > t0 + 1.5 * P && t < t1) { all++; if (st.isActive) lit++; }
    if (t < t0 && st.isActive) before = st.beatIndex - Math.round(st.nextBeatTime / P);
    if (t > t1 + 3 && st.isActive) after = st.beatIndex - Math.round(st.nextBeatTime / P);
  });
  check(lit === 0, `break with ${name}, no kick: lit ${lit}/${all}`);
  check(before === after, `beat count is the same before and after the break (${before}, ${after})`);
}
{
  const { x, P } = pattern({ bpm: 126, seconds: 64 * 4 * 60 / 126, kicks: four, hats: off, bass: off, quiet: b => b >= 24 && b < 40 });
  for (let i = Math.floor(96 * P * SR); i < 160 * P * SR; i++) x[i] *= 0.3;
  const a = new OfflineBeatAnalyzer(SR), l = new LevelBuilder(SR, x.length); a.process(x); l.process(x, 0, x.length);
  const g = a.finish(), s = findStructure(g, l.finish()), drop = s.sections.find(q => q.type === 'drop');
  check(s.downbeat === 0 && drop && Math.abs(drop.start - 160 * P) < 0.03, `structure: beat 1 at ${s.downbeat}, drop at ${drop?.start.toFixed(2)} s (expected ${(160 * P).toFixed(2)})`);
}

console.log(failures ? `${failures} FAILED` : 'all passed');
process.exit(failures ? 1 : 0);
