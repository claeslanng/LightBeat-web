import { BeatDetector, BeatGrid, FlashPlanner, Profiles, TapTempo, halfBeat } from './beatcore.js';

// ---------- Texts (Danish or English, from the phone's language) ----------
const T = {
  en: {
    mic: 'Microphone', file: 'File', chooseFile: 'Choose audio file', changeFile: 'Change file',
    analyzing: 'Analyzing beat grid…', position: 'Position', break: 'Break',
    back15: 'Skip back 15 seconds', fwd15: 'Skip forward 15 seconds',
    ready: 'Ready', start: 'START', stop: 'STOP', lock: 'Lock', tap: 'TAP',
    listening: 'Listening…', following: 'Following the beat', waiting: 'Waiting for the kick',
    rounded: 'Rounded', locked: 'Locked', grid: 'Beat grid', playing: 'Playing',
    note: 'Play music on a speaker near the phone. Music on this phone stops when the microphone starts; use File mode to play your own music here.',
    madeBy: 'LightBeat is made by', moreApps: 'More apps', settings: 'Settings', profile: 'Profile',
    pStandard: 'Normal', pClub: 'Club', pLive: 'Live', pOutdoor: 'Outdoor',
    exStandard: "Good for most music. Flashes on the kicks and stops as soon as they stop, e.g. in breaks.",
    exClub: "Electronic music with a steady tempo: holds the tempo more firmly, so it doesn't drift during fills and breaks.",
    exLive: "Live bands: follows tempo changes faster and doesn't round the BPM.",
    exOutdoor: 'Like Normal, plus a filter against wind noise on the microphone.',
    flashOn: 'Flash on', halfBeat: '½ beat', everyBeat: 'Every beat', every2: 'Every 2nd', every4: 'Every 4th',
    sensitivity: 'Sensitivity', flashLength: 'Flash length', offset: 'Latency offset',
    offsetHint: 'Play a track with a clear kick and move the slider until the flash hits the kick. Negative = earlier.',
    quantize: 'Round BPM to whole numbers', screenFlash: 'Flash the screen too',
    aboutWeb: 'This is the web version of LightBeat. The flashlight is tested in Safari and Chrome on iPhone; Android is untested.',
    done: 'Done', warnTitle: 'Warning: flashing lights',
    warnText: "LightBeat flashes the flashlight quickly and repeatedly. Flashing lights can trigger seizures in people with photosensitive epilepsy. Don't use the app if you or anyone nearby may be sensitive to flashing lights, and don't point the light at people's eyes.",
    understand: 'I understand',
    noTorch: "This browser can't control the flashlight, so only the screen flashes.",
    noMic: "LightBeat doesn't have access to the microphone. Allow it in the browser's settings, or use an audio file instead.",
    noCamera: "No access to the camera, so the flashlight can't be used. Only the screen flashes.",
    chooseFirst: 'Choose an audio file first.', badFile: "Couldn't open the file.",
    noGrid: "Couldn't find a beat grid – using live analysis instead.",
  },
  da: {
    mic: 'Mikrofon', file: 'Fil', chooseFile: 'Vælg lydfil', changeFile: 'Skift fil',
    analyzing: 'Analyserer beat-grid …', position: 'Position', break: 'Break',
    back15: 'Spring 15 sekunder tilbage', fwd15: 'Spring 15 sekunder frem',
    ready: 'Klar', start: 'START', stop: 'STOP', lock: 'Lås', tap: 'TAP',
    listening: 'Lytter …', following: 'Følger beatet', waiting: 'Venter på kick',
    rounded: 'Afrundet', locked: 'Låst', grid: 'Beat-grid', playing: 'Afspiller',
    note: 'Spil musik på en højttaler nær telefonen. Musik på selve telefonen stopper, når mikrofonen starter; brug Fil til at afspille din egen musik her.',
    madeBy: 'LightBeat er lavet af', moreApps: 'Flere apps', settings: 'Indstillinger', profile: 'Profil',
    pStandard: 'Normal', pClub: 'Klub', pLive: 'Live', pOutdoor: 'Udendørs',
    exStandard: 'Til det meste musik. Blinker på kicks og stopper, så snart de stopper, fx i breaks.',
    exClub: 'Elektronisk musik med fast tempo: holder tempoet mere fast, så det ikke glider under fills og breaks.',
    exLive: 'Livebands: følger tempoændringer hurtigere og runder ikke BPM af.',
    exOutdoor: 'Som Normal, plus et filter mod vindstøj på mikrofonen.',
    flashOn: 'Blink på', halfBeat: '½ beat', everyBeat: 'Hvert beat', every2: 'Hvert 2.', every4: 'Hvert 4.',
    sensitivity: 'Følsomhed', flashLength: 'Blinklængde', offset: 'Latens-offset',
    offsetHint: 'Spil et nummer med tydelig kick-tromme, og flyt slideren, til blinket rammer kicket. Negativ = tidligere.',
    quantize: 'Rund BPM til hele tal', screenFlash: 'Blink også med skærmen',
    aboutWeb: 'Dette er webversionen af LightBeat. Lygten er testet i Safari og Chrome på iPhone; Android er ikke testet.',
    done: 'Færdig', warnTitle: 'Advarsel: blinkende lys',
    warnText: 'LightBeat blinker hurtigt og gentagne gange med lommelygten. Blinkende lys kan udløse anfald hos personer med fotosensitiv epilepsi. Brug ikke appen, hvis du eller andre i nærheden kan være følsomme over for blinkende lys, og ret ikke lyset mod folks øjne.',
    understand: 'Jeg forstår',
    noTorch: 'Denne browser kan ikke styre lommelygten, så kun skærmen blinker.',
    noMic: 'LightBeat har ikke adgang til mikrofonen. Giv adgang i browserens indstillinger, eller brug en lydfil i stedet.',
    noCamera: 'Ingen adgang til kameraet, så lygten kan ikke bruges. Kun skærmen blinker.',
    chooseFirst: 'Vælg en lydfil først.', badFile: 'Kunne ikke åbne filen.',
    noGrid: 'Kunne ikke finde et beat-grid – bruger live-analyse i stedet.',
  },
};
const lang = (navigator.language || 'en').toLowerCase().startsWith('da') ? 'da' : 'en';
const t = k => T[lang][k] ?? T.en[k] ?? k;
document.documentElement.lang = lang;
document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-label]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));

const $ = id => document.getElementById(id);

// ---------- Settings ----------
const defaults = { profile: 'standard', divisor: 1, sensitivity: 0.5, flashMs: 80, offsetMs: 0, quantize: true, screenFlash: false, source: 'mic' };
const settings = { ...defaults, ...JSON.parse(localStorage.getItem('lightbeat.settings') || '{}') };
const save = () => localStorage.setItem('lightbeat.settings', JSON.stringify(settings));
// Torch switching latency (web, measured on iPhone: the light follows a click
// scheduled at the same moment), plus the mic path's extra delay. Fine-tuned by the offset slider.
const TORCH_LEAD_MS = 20;

// ---------- State ----------
let ctx = null, tapNode = null, sink = null;
let running = false;
let camStream = null, micStream = null, torchTrack = null, torchBusy = false, torchOn = false;
let detector = null, streamStartFrame = null;
const planner = new FlashPlanner();
const tap = new TapTempo();
let wakeLock = null;
const timers = new Set();

// File state
let fileBuffer = null, fileGrid = null, fileBreaks = [], waveform = null, fileName = null;
let fileSource = null, fileStartCtx = 0, fileStartOffset = 0, filePos = 0, tempoFactor = 1;
let analysisWorker = null;

// ---------- Audio ----------
// iOS treats Web Audio as "ambient" sound, which the Ring/Silent switch mutes.
// Asking for "playback" (Safari's Audio Session API) and playing a silent
// <audio> element alongside makes it count as media, so the file is heard.
function setAudioSessionType() {
  try { if (navigator.audioSession) navigator.audioSession.type = settings.source === 'mic' ? 'play-and-record' : 'playback'; } catch (e) {}
}
let silentEl = null;
function silentWavUrl() {
  const n = 8000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function startMediaPlayback() {
  if (!silentEl) {
    silentEl = document.createElement('audio');
    silentEl.src = silentWavUrl();
    silentEl.loop = true;
    silentEl.setAttribute('playsinline', '');
    silentEl.setAttribute('x-webkit-airplay', 'deny');
  }
  silentEl.play().catch(() => {});
}
function stopMediaPlayback() { silentEl?.pause(); }

async function ensureAudio() {
  setAudioSessionType();
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    ctx.resume();   // inside the tap, before any await (iOS needs a user gesture)
    await ctx.audioWorklet.addModule('worklet.js');
    tapNode = new AudioWorkletNode(ctx, 'lightbeat-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    sink = ctx.createGain(); sink.gain.value = 0;
    tapNode.connect(sink).connect(ctx.destination);
    tapNode.port.onmessage = e => onBlock(e.data);
  }
  if (ctx.state !== 'running') await ctx.resume();
}

function newDetector() {
  detector = new BeatDetector(ctx.sampleRate);
  detector.applyProfile(settings.profile);
  detector.sensitivity = settings.sensitivity;
  detector.quantizeToWholeBPM = settings.quantize;
  streamStartFrame = null;
}

function onBlock({ frame, data }) {
  if (!running || !detector) return;
  if (streamStartFrame == null) streamStartFrame = frame;
  detector.process(data, 0, data.length);
}

// Context time <-> performance.now() (ms). getOutputTimestamp says when a
// context time reaches the speaker.
function ctxToPerf(c) {
  const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  if (ts && ts.performanceTime) return ts.performanceTime + (c - ts.contextTime) * 1000;
  return performance.now() + (c - ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0)) * 1000;
}
function perfToCtx(p) {
  const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
  if (ts && ts.performanceTime) return ts.contextTime + (p - ts.performanceTime) / 1000;
  return ctx.currentTime + (p - performance.now()) / 1000 + (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
}
// Mic: the output timestamp of an input frame lies one round trip after it was
// heard. Subtract the latencies the browser reports.
const micRoundTrip = () => ((ctx.baseLatency || 0) * 2 + (ctx.outputLatency || 0)) * 1000;
const streamToPerf = s => ctxToPerf(streamStartFrame / ctx.sampleRate + s) - micRoundTrip();
const perfToStream = p => perfToCtx(p + micRoundTrip()) - streamStartFrame / ctx.sampleRate;

// ---------- Torch ----------
async function openCamera() {
  if (camStream) return true;
  const tries = [{ facingMode: { exact: 'environment' } }, { facingMode: 'environment' }];
  for (const video of tries) {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video });
      break;
    } catch (e) { if (e.name === 'NotAllowedError') break; }
  }
  if (!camStream) { showMessage(t('noCamera')); return false; }
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.srcObject = camStream;
  v.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(v);
  try { await v.play(); } catch (e) {}
  torchTrack = camStream.getVideoTracks()[0];
  const caps = torchTrack.getCapabilities ? torchTrack.getCapabilities() : {};
  const supported = navigator.mediaDevices.getSupportedConstraints?.().torch;
  if (!caps.torch && !supported) { showMessage(t('noTorch')); torchTrack = null; }
  return true;
}
function closeCamera() {
  setTorch(false);
  torchOn = false;
  camStream?.getTracks().forEach(tr => tr.stop());
  camStream = null; torchTrack = null;
  document.querySelectorAll('body > video').forEach(v => v.remove());
}
let torchWanted = false;
async function setTorch(on) {
  $('flash').classList.toggle('on', on && (settings.screenFlash || !torchTrack));
  torchWanted = on;
  if (!torchTrack || torchBusy) return;   // a busy call re-checks torchWanted when it finishes
  torchBusy = true;
  try {
    while (torchTrack && torchOn !== torchWanted) {
      const want = torchWanted;
      try { await torchTrack.applyConstraints({ advanced: [{ torch: want }] }); }
      catch (e) { await torchTrack.applyConstraints({ torch: want }); }
      torchOn = want;
    }
  } catch (e) { /* torch unavailable */ }
  finally { torchBusy = false; }
}

// ---------- Flash scheduling ----------
function at(perfMs, fn) {
  const id = setTimeout(() => { timers.delete(id); fn(); }, Math.max(0, perfMs - performance.now()));
  timers.add(id);
}
function clearTimers() { timers.forEach(clearTimeout); timers.clear(); }

function flashSettings() {
  const half = settings.divisor === 0;
  return {
    flashLength: settings.flashMs / 1000,
    leadTime: (TORCH_LEAD_MS - settings.offsetMs) / 1000,
    divisor: half ? 1 : settings.divisor,
    subdivision: half ? 2 : 1,
    minOnTime: 0.03, minOffTime: 0.05,
  };
}

/** The next beat (perf seconds) at or after `query` (perf seconds), or null. */
function nextBeat(query) {
  const s = flashSettings();
  let b = null;
  if (settings.source === 'file' && fileGrid && fileSource) {
    // File time when `query` sounds.
    const ft = fileStartOffset + (perfToCtx(query * 1000) - fileStartCtx);
    const g = fileGrid.kickBeat(ft, tempoFactor);
    if (!g) return null;
    const toPerf = ftime => ctxToPerf(fileStartCtx + ftime - fileStartOffset) / 1000;
    b = { time: toPerf(g.time), period: g.period, index: g.index };
  } else if (detector && streamStartFrame != null) {
    const st = detector.state;
    if (!st.isActive || !(st.periodSeconds > 0)) return null;
    const P = st.periodSeconds;
    let tb = streamToPerf(st.nextBeatTime) / 1000;
    const k = Math.ceil((query - tb) / P);
    if (k > 0) tb += k * P;
    b = { time: tb, period: P, index: null };
  }
  if (!b) return null;
  return s.subdivision === 2 ? halfBeat(b, query) : b;
}

function scheduler() {
  if (!running) return;
  const now = performance.now() / 1000, s = flashSettings();
  const q = planner.queryTime(now, s);
  const b = nextBeat(q);
  if (b && b.time - s.leadTime - now < 0.06) {
    const plan = planner.plan(b.time, b.period, b.index, s);
    if (plan) {
      at(plan.beatTime * 1000 + 0, () => pulse());
      if (plan.fire) {
        at(plan.onTime * 1000, () => setTorch(true));
        at(plan.offTime * 1000, () => setTorch(false));
      }
    }
  }
  setTimeout(scheduler, 5);
}

function pulse() {
  const p = $('pulse');
  p.classList.add('hit');
  requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove('hit')));
}

// ---------- Start / stop ----------
async function start() {
  if (settings.source === 'file' && !fileBuffer) { showMessage(t('chooseFirst')); return; }
  hideMessage();
  if (settings.source === 'file') startMediaPlayback();   // inside the tap, before any await
  await ensureAudio();
  newDetector();
  planner.reset();
  if (settings.source === 'mic') {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) { showMessage(t('noMic')); return; }
    const src = ctx.createMediaStreamSource(micStream);
    src.connect(tapNode);
    micStream._src = src;
  }
  await openCamera();
  running = true;
  if (settings.source === 'file') playFile(filePos);
  requestWake();
  setTimeout(scheduler, 5);
  updateUI();
}

function stop() {
  running = false;
  clearTimers();
  if (settings.source === 'file') { pauseFile(); stopMediaPlayback(); }
  if (micStream) { micStream._src?.disconnect(); micStream.getTracks().forEach(tr => tr.stop()); micStream = null; }
  closeCamera();
  releaseWake();
  updateUI();
}

// ---------- File playback ----------
function playFile(from) {
  stopSource();
  const src = ctx.createBufferSource();
  src.buffer = fileBuffer;
  src.connect(ctx.destination);
  src.connect(tapNode);
  fileStartCtx = ctx.currentTime + 0.05;
  fileStartOffset = Math.max(0, Math.min(from, fileBuffer.duration - 0.5));
  src.start(fileStartCtx, fileStartOffset);
  src.onended = () => { if (fileSource === src && running) { filePos = 0; stop(); } };
  fileSource = src;
}
function stopSource() {
  if (fileSource) { const s = fileSource; fileSource = null; try { s.stop(); } catch (e) {} s.disconnect(); }
}
function currentFileTime() {
  if (!fileBuffer) return 0;
  if (!fileSource) return filePos;
  return Math.max(0, Math.min(fileBuffer.duration, fileStartOffset + ctx.currentTime - fileStartCtx));
}
function pauseFile() { filePos = currentFileTime(); stopSource(); }
function seekFile(sec) {
  if (!fileBuffer) return;
  filePos = Math.max(0, Math.min(sec, fileBuffer.duration - 0.5));
  if (running && settings.source === 'file') {
    clearTimers(); setTorch(false); planner.reset();
    newDetector();
    playFile(filePos);
  }
  drawWave();
}

async function loadFile(file) {
  hideMessage();
  if (running) stop();
  try {
    await ensureAudio();
    const bytes = await file.arrayBuffer();
    fileBuffer = await ctx.decodeAudioData(bytes);
  } catch (e) { showMessage(t('badFile')); return; }
  fileName = file.name.replace(/\.[^.]+$/, '');
  fileGrid = null; fileBreaks = []; waveform = null; filePos = 0; tempoFactor = 1;
  $('fileName').textContent = fileName; $('fileName').hidden = false;
  $('fileBtnText').textContent = t('changeFile');
  $('waveWrap').hidden = false;
  analyze();
  updateUI(); drawWave();
}

function analyze() {
  const ch = fileBuffer.numberOfChannels, n = fileBuffer.length;
  const mono = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = fileBuffer.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
  analysisWorker?.terminate();
  analysisWorker = new Worker('analyze.js', { type: 'module' });
  $('progress').hidden = false;
  analysisWorker.onmessage = e => {
    const m = e.data;
    if (m.progress != null) $('progress').firstElementChild.style.width = (m.progress * 100) + '%';
    if (m.done) {
      $('progress').hidden = true;
      waveform = m.waveform;
      fileBreaks = m.breaks;
      fileGrid = m.grid ? new BeatGrid(m.grid.bpm, m.grid.beats, m.grid.kicks) : null;
      if (!fileGrid) showMessage(t('noGrid'));
      analysisWorker.terminate(); analysisWorker = null;
      updateUI(); drawWave();
    }
  };
  analysisWorker.postMessage({ samples: mono, sampleRate: fileBuffer.sampleRate }, [mono.buffer]);
}

// ---------- Waveform ----------
const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
let dragPos = null;
function drawWave() {
  const cv = $('wave');
  if (!fileBuffer || cv.offsetParent === null) return;
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const dur = fileBuffer.duration, pos = dragPos ?? currentFileTime(), px = pos / dur * w, mid = h / 2;
  g.fillStyle = 'rgba(251,146,60,0.22)';
  for (const [a, b] of fileBreaks) g.fillRect(a / dur * w, 0, Math.max(1, (b - a) / dur * w), h);
  if (waveform) {
    const bars = Math.max(1, Math.floor(w / 3)), n = waveform.peaks.length;
    for (let i = 0; i < bars; i++) {
      const lo = Math.floor(i * n / bars), hi = Math.max(lo + 1, Math.floor((i + 1) * n / bars));
      let p = 0, r = 0;
      for (let j = lo; j < Math.min(hi, n); j++) { p = Math.max(p, waveform.peaks[j]); r = Math.max(r, waveform.rms[j]); }
      const x = i * w / bars, bw = Math.max(1, w / bars - 1), played = x + bw / 2 <= px;
      const ph = Math.max(1, p * (h - 2)), rh = Math.max(1, r * (h - 2) * 0.8);
      g.fillStyle = played ? 'rgba(34,211,238,0.45)' : 'rgba(139,146,156,0.35)';
      g.fillRect(x, mid - ph / 2, bw, ph);
      g.fillStyle = played ? '#22d3ee' : 'rgba(139,146,156,0.7)';
      g.fillRect(x, mid - rh / 2, bw, rh);
    }
  } else {
    g.fillStyle = 'rgba(139,146,156,0.5)'; g.fillRect(0, mid - 1, w, 2);
    g.fillStyle = '#22d3ee'; g.fillRect(0, mid - 1, px, 2);
  }
  g.fillStyle = '#fff'; g.fillRect(px - 1, 0, 2, h);
  $('tPos').textContent = fmt(pos);
  $('tDur').textContent = fmt(dur);
  $('breakKey').hidden = !fileBreaks.length;
  cv.setAttribute('aria-valuetext', fmt(pos));
}
function waveTime(e) {
  const r = $('wave').getBoundingClientRect();
  return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (fileBuffer?.duration || 0);
}
$('wave').addEventListener('pointerdown', e => { if (!fileBuffer) return; $('wave').setPointerCapture(e.pointerId); dragPos = waveTime(e); drawWave(); });
$('wave').addEventListener('pointermove', e => { if (dragPos != null) { dragPos = waveTime(e); drawWave(); } });
$('wave').addEventListener('pointerup', e => { if (dragPos != null) { const p = waveTime(e); dragPos = null; seekFile(p); } });
$('wave').addEventListener('pointercancel', () => { dragPos = null; drawWave(); });
$('wave').addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') { seekFile(currentFileTime() + 15); e.preventDefault(); }
  if (e.key === 'ArrowLeft') { seekFile(currentFileTime() - 15); e.preventDefault(); }
});
$('back15').onclick = () => seekFile(currentFileTime() - 15);
$('fwd15').onclick = () => seekFile(currentFileTime() + 15);
$('fileInput').onchange = e => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ''; };

// ---------- UI ----------
function usingGrid() { return settings.source === 'file' && !!fileGrid; }

function updateUI() {
  $('srcMic').classList.toggle('on', settings.source === 'mic');
  $('srcFile').classList.toggle('on', settings.source === 'file');
  $('fileSection').hidden = settings.source !== 'file';
  $('note').hidden = settings.source !== 'mic';
  $('srcMic').disabled = $('srcFile').disabled = running;
  const sb = $('startBtn');
  sb.textContent = running ? t('stop') : t('start');
  sb.classList.toggle('stop', running);
  const grid = usingGrid();
  $('lockBtn').disabled = !running || grid;
  $('tapBtn').disabled = !running || grid;
  $('halfBtn').disabled = $('doubleBtn').disabled = !running && !grid;
  $('lockBtn').classList.toggle('on', !!detector?.state.isLocked && running);
  drawWave();
}

function statusLoop() {
  let bpm = 0, active = false, text = t('ready'), cls = '';
  if (running) {
    if (usingGrid()) {
      const ft = currentFileTime();
      const b = fileGrid.beat(ft, tempoFactor);
      const kick = fileGrid.kickBeat(ft, tempoFactor);
      bpm = fileGrid.bpm * tempoFactor;
      active = !!(b && kick && Math.abs(kick.time - b.time) < 1e-6);
      text = active ? t('grid') : t('waiting');
      cls = active ? 'active' : 'waiting';
    } else if (detector) {
      const st = detector.state;
      bpm = st.bpm; active = st.isActive;
      if (!st.bpm) { text = t('listening'); }
      else if (active) { text = t('following'); cls = 'active'; }
      else { text = t('waiting'); cls = 'waiting'; }
      if (st.isLocked) text += ' · ' + t('locked');
      else if (st.isQuantized) text += ' · ' + t('rounded');
    }
  }
  const q = detector?.state.isQuantized && !usingGrid();
  $('bpm').textContent = bpm > 0 ? (q ? bpm.toFixed(0) : bpm.toFixed(1)) : '–';
  $('status').textContent = text;
  const ring = $('ring');
  ring.classList.toggle('active', cls === 'active');
  ring.classList.toggle('waiting', cls === 'waiting');
  $('lockBtn').classList.toggle('on', !!detector?.state.isLocked && running);
  if (settings.source === 'file' && fileSource && dragPos == null) drawWave();
  requestAnimationFrame(statusLoop);
}

function showMessage(m) { $('message').textContent = m; $('message').hidden = false; }
function hideMessage() { $('message').hidden = true; }

$('startBtn').onclick = () => running ? stop() : start();
$('srcMic').onclick = () => { if (running) return; settings.source = 'mic'; save(); hideMessage(); updateUI(); };
$('srcFile').onclick = () => { if (running) return; settings.source = 'file'; save(); hideMessage(); updateUI(); };
$('halfBtn').onclick = () => {
  if (usingGrid()) { if (tempoFactor > 0.5) tempoFactor /= 2; planner.reset(); }
  else detector?.halveTempo();
};
$('doubleBtn').onclick = () => {
  if (usingGrid()) { if (tempoFactor < 2 && fileGrid.bpm * tempoFactor * 2 <= BeatDetector.maxManualBPM) tempoFactor *= 2; planner.reset(); }
  else detector?.doubleTempo();
};
$('lockBtn').onclick = () => { if (detector) { detector.setLocked(!detector.state.isLocked); updateUI(); } };
$('tapBtn').onclick = () => {
  if (!detector || streamStartFrame == null) return;
  const now = performance.now();
  const bpm = tap.tap(now / 1000);
  if (bpm) { detector.setManualTempo(bpm, perfToStream(now)); planner.reset(); updateUI(); }
};

// Settings dialog
function bindSegment(id, key, parse) {
  const el = $(id);
  const paint = () => el.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[key]) === b.dataset.v));
  el.querySelectorAll('button').forEach(b => b.onclick = () => { settings[key] = parse(b.dataset.v); paint(); applySettings(); });
  paint();
}
function bindRange(id, key, out, fmtv) {
  const el = $(id); el.value = settings[key];
  const show = () => $(out).textContent = fmtv(settings[key]);
  el.oninput = () => { settings[key] = Number(el.value); show(); applySettings(); };
  show();
}
function profileText() {
  const k = { standard: 'exStandard', club: 'exClub', live: 'exLive', outdoor: 'exOutdoor' }[settings.profile];
  $('profileText').textContent = t(k);
}
let lastProfile = settings.profile;
function applySettings() {
  if (settings.profile !== lastProfile) {
    lastProfile = settings.profile;
    settings.quantize = Profiles[settings.profile].quantize;
    $('quant').checked = settings.quantize;
  }
  profileText();
  if (detector) {
    detector.applyProfile(settings.profile);
    detector.sensitivity = settings.sensitivity;
    detector.quantizeToWholeBPM = settings.quantize;
  }
  planner.reset();
  save();
}
bindSegment('profile', 'profile', v => v);
bindSegment('divisor', 'divisor', Number);
bindRange('sens', 'sensitivity', 'sensOut', v => Math.round(v * 100) + ' %');
bindRange('len', 'flashMs', 'lenOut', v => v + ' ms');
bindRange('off', 'offsetMs', 'offOut', v => (v > 0 ? '+' : '') + v + ' ms');
$('quant').checked = settings.quantize;
$('quant').onchange = () => { settings.quantize = $('quant').checked; applySettings(); };
$('screenFlash').checked = settings.screenFlash;
$('screenFlash').onchange = () => { settings.screenFlash = $('screenFlash').checked; save(); };
profileText();
$('settingsBtn').onclick = () => $('settings').showModal();

// Screen wake lock
async function requestWake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {} }
function releaseWake() { try { wakeLock?.release(); } catch (e) {} wakeLock = null; }

// Never leave the light on in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) stop();
});
window.addEventListener('pagehide', () => { if (running) stop(); });
window.addEventListener('resize', drawWave);

// First run: flashing-lights warning.
if (!localStorage.getItem('lightbeat.warned')) {
  $('warning').showModal();
  $('warning').addEventListener('close', () => localStorage.setItem('lightbeat.warned', '1'), { once: true });
}

updateUI();
requestAnimationFrame(statusLoop);
