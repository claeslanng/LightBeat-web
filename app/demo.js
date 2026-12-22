// A short demo track made in code (126 BPM: intro, break, build, drop), so the
// visuals can be tried without choosing a file.
export function makeDemo(ctx) {
  const sr = 44100, bpm = 126, B = 60 / bpm, bars = 34, n = Math.ceil(bars * 4 * B * sr) + sr / 2;
  const buf = ctx.createBuffer(1, n, sr), x = buf.getChannelData(0);
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  const kick = (t, g) => { let ph = 0; const s = Math.round(t * sr); for (let i = 0; i < 0.3 * sr && s + i < n; i++) { const u = i / sr; ph += 2 * Math.PI * (48 + 130 * Math.exp(-u * 42)) / sr; x[s + i] += g * Math.sin(ph) * Math.exp(-u * 11); } };
  const noise = (t, g, dec, len) => { let p = 0; const s = Math.round(t * sr); for (let i = 0; i < len * sr && s + i < n; i++) { const v = rnd(); x[s + i] += g * (v - p) * Math.exp(-i / sr * dec); p = v; } };
  const tone = (t, f, len, g, bright, attack) => {
    const s = Math.round(t * sr), m = Math.round(len * sr);
    for (let i = 0; i < m && s + i < n; i++) {
      const u = i / sr, e = Math.min(1, u / attack) * Math.min(1, (m - i) / (0.02 * sr));
      let v = 0; for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * f * h * u) / h * Math.pow(bright, h - 1);
      x[s + i] += g * e * v;
    }
  };
  const roots = [55, 43.65, 65.41, 49], chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]];
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * B, r = roots[Math.floor(bar / 2) % 4], c = chords[Math.floor(bar / 2) % 4];
    const part = bar < 8 ? 'intro' : bar < 14 ? 'break' : bar < 18 ? 'build' : 'drop', loud = part === 'drop';
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * B;
      if (part === 'intro') kick(t, 0.32);
      if (loud) kick(t, 0.75);
      if (loud || part === 'intro') { noise(t + B / 2, loud ? 0.13 : 0.07, 30, 0.12); if (b % 2) noise(t, loud ? 0.2 : 0.09, 22, 0.18); }
      if (loud) { tone(t + B / 2, r, B * 0.42, 0.24, 0.6, 0.006); for (const q of [0, 0.75, 1.5, 2.5, 3.25]) if (Math.floor(q) === b) for (const f of c) tone(t0 + q * B, f, 0.16, 0.055, 0.75, 0.004); }
      if (part === 'build') { const div = bar < 16 ? 2 : 4; for (let q = 0; q < div; q++) noise(t + q * B / div, 0.05 + 0.03 * (bar - 14), 35, 0.09); }
    }
    if (part === 'break' || part === 'build') for (const f of c) tone(t0, f, 4 * B, 0.045 + (part === 'build' ? 0.008 * (bar - 14) : 0), 0.35 + (part === 'build' ? 0.1 * (bar - 14) : 0), 0.3);
  }
  for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * 1.1);
  return buf;
}
