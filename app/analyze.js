// Analysis worker: beat grid + waveform for a decoded file.
import { OfflineBeatAnalyzer, WaveformBuilder } from './beatcore.js';

self.onmessage = e => {
  const { samples, sampleRate } = e.data;
  const a = new OfflineBeatAnalyzer(sampleRate);
  const w = new WaveformBuilder(samples.length, 600);
  const chunk = 32768;
  let last = 0;
  for (let i = 0; i < samples.length; i += chunk) {
    const n = Math.min(chunk, samples.length - i);
    a.process(samples, i, n);
    w.process(samples, i, n);
    const p = i / samples.length;
    if (p - last > 0.02) { last = p; self.postMessage({ progress: p * 0.95 }); }
  }
  const g = a.finish();
  self.postMessage({
    done: true,
    grid: g ? { bpm: g.bpm, beats: g.beats, kicks: g.kicks } : null,
    breaks: g ? g.breakRanges() : [],
    waveform: w.finish(),
  });
};
