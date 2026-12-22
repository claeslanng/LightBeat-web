// Analysis worker: beat grid, waveform, levels and structure for a decoded file.
import { OfflineBeatAnalyzer, WaveformBuilder, LevelBuilder, findStructure } from './beatcore.js';

self.onmessage = e => {
  const { samples, sampleRate } = e.data;
  const a = new OfflineBeatAnalyzer(sampleRate);
  const w = new WaveformBuilder(samples.length, 600);
  const v = new LevelBuilder(sampleRate, samples.length);
  const chunk = 32768;
  let last = 0;
  for (let i = 0; i < samples.length; i += chunk) {
    const n = Math.min(chunk, samples.length - i);
    a.process(samples, i, n);
    w.process(samples, i, n);
    v.process(samples, i, n);
    const p = i / samples.length;
    if (p - last > 0.02) { last = p; self.postMessage({ progress: p * 0.95 }); }
  }
  const g = a.finish(), levels = v.finish();
  const s = g ? findStructure(g, levels) : { downbeat: 0, sections: [] };
  self.postMessage({
    done: true,
    grid: g ? { bpm: g.bpm, beats: g.beats, kicks: g.kicks, downbeat: s.downbeat } : null,
    breaks: g ? g.breakRanges() : [],
    sections: s.sections,
    levels,
    waveform: w.finish(),
  });
};
