import { BeatDetector, BeatGrid, FlashPlanner, LevelBuilder, Profiles, TapTempo, halfBeat } from './beatcore.js';
import { Visuals, MODES } from './visuals.js';
import { makeDemo } from './demo.js';

// The try-out page on claude.ai can't use the camera or the microphone.
const PREVIEW = !!window.LIGHTBEAT_PREVIEW;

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
    visuals: 'Visuals', close: 'Close', demo: 'Play demo track', demoName: 'LightBeat demo', full: 'Full screen',
    vscope: 'Scope', vtunnel: 'Tunnel', vname: 'Name', vvinyl: 'Vinyl', vwave: 'Wave',
    sintro: 'Intro', sgroove: 'Groove', sbreak: 'Break', sbuild: 'Build', sdrop: 'Drop', soutro: 'Outro', dropIn: 'Drop in',
    yourName: 'Name in the visuals', phones: 'Phones in the wave', phoneNo: 'This phone is number',
    waveHint: 'Place the phones side by side, give each its own number, and use Microphone on all of them. The wave and the flashlight then run from phone to phone. They follow the same music, so they need no connection.',
    pauseV: 'Pause', playV: 'Play',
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
    visuals: 'Visuals', close: 'Luk', demo: 'Afspil demo-nummer', demoName: 'LightBeat demo', full: 'Fuld skærm',
    vscope: 'Scope', vtunnel: 'Tunnel', vname: 'Navn', vvinyl: 'Vinyl', vwave: 'Bølge',
    sintro: 'Intro', sgroove: 'Groove', sbreak: 'Break', sbuild: 'Build', sdrop: 'Drop', soutro: 'Outro', dropIn: 'Drop om',
    yourName: 'Navn i visuals', phones: 'Telefoner i bølgen', phoneNo: 'Denne telefon er nummer',
    waveHint: 'Læg telefonerne ved siden af hinanden, giv hver sit nummer, og brug Mikrofon på dem alle. Så løber bølgen og lommelygten fra telefon til telefon. De følger den samme musik og behøver ingen forbindelse.',
    pauseV: 'Pause', playV: 'Afspil',
  },
};
const lang = (navigator.language || 'en').toLowerCase().startsWith('da') ? 'da' : 'en';
const t = k => T[lang][k] ?? T.en[k] ?? k;
document.documentElement.lang = lang;
document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-label]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));

const $ = id => document.getElementById(id);

// ---------- Settings ----------
const defaults = { profile: 'standard', divisor: 1, sensitivity: 0.5, flashMs: 80, offsetMs: 0, quantize: true, screenFlash: false, source: 'mic', visual: 'scope', name: 'CLAES LANNG', phones: 1, phone: 1 };
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
};
let saved = {};
try { saved = JSON.parse(store.get('lightbeat.settings') || '{}'); } catch (e) { /* start fresh */ }
const settings = { ...defaults, ...saved };
if (PREVIEW) settings.source = 'file';
if (!MODES.includes(settings.visual)) settings.visual = 'scope';
const save = () => store.set('lightbeat.settings', JSON.stringify(settings));
// Torch switching latency (web, measured on iPhone: the light follows a click
// scheduled at the same moment), plus the mic path's extra delay. Fine-tuned by the offset slider.
const TORCH_LEAD_MS = 20;

// ---------- State ----------
let ctx = null, tapNode = null, sink = null;
let running = false, starting = false;
let camStream = null, micStream = null, torchTrack = null, torchBusy = false, torchOn = false;
let detector = null, streamStartFrame = null;
const planner = new FlashPlanner();
const tap = new TapTempo();
let wakeLock = null;
const timers = new Set();

// File state
let fileSections = [], fileLevels = null;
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
    try {
      await ctx.audioWorklet.addModule('worklet.js');
      tapNode = new AudioWorkletNode(ctx, 'lightbeat-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      sink = ctx.createGain(); sink.gain.value = 0;
      tapNode.connect(sink).connect(ctx.destination);
      tapNode.port.onmessage = e => onBlock(e.data);
    } catch (e) { tapNode = null; }   // files still play from their beat grid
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
  live.push(data, (frame - streamStartFrame) / ctx.sampleRate);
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
  if (PREVIEW) return false;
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
  // The visuals follow the kick themselves: no white flash on top of them.
  $('flash').classList.toggle('on', on && !visOpen && (settings.screenFlash || !torchTrack));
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
    // Count from beat 1 of the bar, so "every 4th" lands on the 1.
    b = { time: toPerf(g.time), period: g.period, index: g.index - Math.round((fileGrid.downbeat || 0) * tempoFactor) };
  } else if (detector && streamStartFrame != null) {
    const st = detector.state;
    if (!st.isActive || !(st.periodSeconds > 0)) return null;
    const P = st.periodSeconds;
    let tb = streamToPerf(st.nextBeatTime) / 1000;
    const k = Math.ceil((query - tb) / P);
    if (k > 0) tb += k * P;
    // The detector numbers silent beats too, so the pattern survives a break.
    b = { time: tb, period: P, index: st.beatIndex + Math.max(0, k) };
  }
  if (!b) return null;
  return s.subdivision === 2 ? halfBeat(b, query) : b;
}

function scheduler() {
  if (!running) return;
  const now = performance.now() / 1000, s = flashSettings();
  const q = planner.queryTime(now, s);
  // In a wave of phones, each one is a little later than the one before.
  const late = waveDelay();
  const b = nextBeat(q - late);
  if (b) b.time += late;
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

let lastPulse = -1e9;
function pulse() {
  lastPulse = performance.now();
  const p = $('pulse');
  p.classList.add('hit');
  requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove('hit')));
}

// ---------- Start / stop ----------
async function start() {
  if (running || starting) return;   // a second tap while the phone asks for permission
  starting = true;
  try { await begin(); } finally { starting = false; updateUI(); }
}
async function begin() {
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
    if (!tapNode) { micStream.getTracks().forEach(tr => tr.stop()); micStream = null; showMessage(t('noMic')); return; }
    src.connect(tapNode);
    micStream._src = src;
  }
  await openCamera();
  if (document.hidden) { stop(); return; }
  running = true;
  live.reset();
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
  if (tapNode) src.connect(tapNode);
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
    if (file.demo) { await new Promise(r => setTimeout(r, 30)); fileBuffer = makeDemo(ctx); }
    else fileBuffer = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch (e) { showMessage(t('badFile')); return; }
  fileName = file.name.replace(/\.[^.]+$/, '');
  fileSections = []; fileLevels = null; vis.setTitle(fileName.replace(/_+/g, ' ')); vis.setTrack(null);
  fileGrid = null; fileBreaks = []; waveform = null; filePos = 0; tempoFactor = 1;
  $('fileName').textContent = fileName; $('fileName').hidden = false;
  $('fileBtnText').textContent = t('changeFile');
  $('waveWrap').hidden = false;
  const ready = analyze();
  updateUI(); drawWave();
  return ready;
}

function analyze() {
  const ch = fileBuffer.numberOfChannels, n = fileBuffer.length;
  const mono = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = fileBuffer.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
  analysisWorker?.terminate();
  analysisWorker = new Worker('analyze.js', { type: 'module' });
  $('progress').hidden = false;
  let ok; const ready = new Promise(r => { ok = r; });
  analysisWorker.onmessage = e => {
    const m = e.data;
    if (m.progress != null) $('progress').firstElementChild.style.width = (m.progress * 100) + '%';
    if (m.done) {
      $('progress').hidden = true;
      waveform = m.waveform;
      fileBreaks = m.breaks;
      fileGrid = m.grid ? new BeatGrid(m.grid.bpm, m.grid.beats, m.grid.kicks) : null;
      if (fileGrid) fileGrid.downbeat = m.grid.downbeat;
      fileSections = m.sections || [];
      fileLevels = m.levels && normalize(m.levels);
      vis.setTrack(waveform.rms);
      if (!fileGrid) showMessage(t('noGrid'));
      analysisWorker.terminate(); analysisWorker = null;
      updateUI(); drawWave(); ok();
    }
  };
  analysisWorker.postMessage({ samples: mono, sampleRate: fileBuffer.sampleRate }, [mono.buffer]);
  return ready;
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
  g.fillStyle = 'rgba(34,211,238,0.16)';
  for (const x of fileSections) if (x.type === 'drop') g.fillRect(x.start / dur * w, 0, (x.end - x.start) / dur * w, h);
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
  $('startBtn').disabled = starting;
  $('vPlay').textContent = running ? t('pauseV') : t('playV');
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

// ---------- Visuals ----------
const vis = new Visuals($('vgl'), $('vflat'));
document.fonts?.load?.('800 40px Archivo').then(() => vis.setName(settings.name)).catch(() => {});
vis.name = settings.name;

function normalize(l) {
  const n = l.full.length, pick = a => { const s = Float32Array.from(a).sort(); return s[Math.floor(n * 0.97)] || 1e-6; };
  const f = pick(l.full), w = pick(l.low);
  l.full = l.full.map(v => Math.min(1, v / f)); l.low = l.low.map(v => Math.min(1, v / w));
  let m = 1; for (let i = 0; i < l.max.length; i++) m = Math.max(m, l.max[i], -l.min[i]);
  l.gain = 1 / m;
  return l;
}

/** The last 12 seconds from the microphone, in the same form as a file's levels. */
const live = {
  R: 400, n: 4800, min: new Float32Array(4800), max: new Float32Array(4800), end: 0, peak: 0.05,
  reset() { this.min.fill(0); this.max.fill(0); this.end = 0; this.peak = 0.05; },
  push(x, t0) {
    const per = ctx.sampleRate / this.R;
    for (let i = 0; i < x.length; i++) {
      const q = Math.floor(t0 * this.R + i / per);
      if (q > this.end) { for (let j = Math.max(this.end + 1, q - this.n); j <= q; j++) this.min[j % this.n] = this.max[j % this.n] = 0; this.end = q; }
      const j = q % this.n;
      if (x[i] < this.min[j]) this.min[j] = x[i];
      if (x[i] > this.max[j]) this.max[j] = x[i];
    }
    let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
    this.peak = Math.max(0.01, m, this.peak * 0.997);
  },
  at(t, dt) {
    const a = Math.floor(t * this.R), b = Math.max(a, Math.floor((t + dt) * this.R));
    if (a < 0 || b > this.end || a <= this.end - this.n + 2) return null;
    let lo = 0, hi = 0;
    for (let i = a; i <= b; i++) { lo = Math.min(lo, this.min[i % this.n]); hi = Math.max(hi, this.max[i % this.n]); }
    return [lo / this.peak, hi / this.peak];
  },
};

// How the wave spreads over the phones: one pass takes two beats, as in visuals.js.
function waveDelay() {
  if (settings.phones < 2) return 0;
  const P = usingGrid() ? 60 / (fileGrid.bpm * tempoFactor) : detector?.state.periodSeconds || 0;
  return P * 2 / 1.45 * (settings.phone - 1) / settings.phones;
}

const smooth = { open: 0, level: 0, low: 0, since: 0, liveDrop: 0, wasOpen: false, idle: 0 };
let vLast = 0;
function signal(now) {
  const dt = Math.min(0.1, (now - vLast) / 1000); vLast = now;
  const S = { beat: 0, kick: 0, level: 0, low: 0, open: 0, build: 0, drop: 0, pos: 0, ahead: () => 0, scope: () => null, section: '', dropIn: null };
  let on = false, level = 0, low = 0;
  if (usingGrid() && fileLevels) {
    // The moment that is sounding right now, after the phone's audio delay.
    const ft = fileSource ? Math.max(0, fileStartOffset + perfToCtx(now) - fileStartCtx) : filePos;
    const b = fileGrid.beats, i = Math.max(0, Math.min(b.length - 2, fileGrid.firstBeatIndex(ft + 1e-6) - 1));
    const P = 60 / fileGrid.bpm, L = fileLevels, R = LevelBuilder.rate, Q = LevelBuilder.scopeRate;
    const raw = i + (ft - b[i]) / (b[i + 1] - b[i]);
    S.beat = raw - fileGrid.downbeat;
    const timeAt = bt => { const k = bt + fileGrid.downbeat, j = Math.max(0, Math.min(b.length - 2, Math.floor(k))); return b[j] + (k - j) * (b[j + 1] - b[j]); };
    on = !!fileSource && fileGrid.kicks[Math.max(0, Math.round(raw - 0.3))] === true;
    level = L.full[Math.floor(ft * R)] || 0; low = L.low[Math.floor(ft * R)] || 0;
    S.pos = ft / fileBuffer.duration;
    S.ahead = k => { const x = Math.floor((ft + k / 8 * P) * R); return Math.max(L.full[x] || 0, L.full[x + 1] || 0); };
    S.scope = (bt, w) => {
      const x = timeAt(bt); if (x < 0 || x > ft) return null;
      const p = Math.floor(x * Q), q = Math.max(p, Math.min(Math.floor((x + w * P) * Q), Math.floor(ft * Q)));
      let lo = 0, hi = 0; for (let j = p; j <= q; j++) { if (L.min[j] < lo) lo = L.min[j]; if (L.max[j] > hi) hi = L.max[j]; }
      return [lo * L.gain, hi * L.gain];
    };
    const si = fileSections.findIndex(x => ft >= x.start - 0.02 && ft < x.end - 0.02), sec = fileSections[si];
    if (sec) {
      S.section = sec.type;
      if (sec.type === 'build') { S.build = Math.pow((ft - sec.start) / (sec.end - sec.start), 1.3); S.dropIn = Math.max(1, Math.ceil((sec.end - ft) / P - 0.02)); }
      if (sec.type === 'drop') S.drop = Math.max(0, 1 - (ft - sec.start) / (8 * P));
      if (sec.type === 'break' || sec.type === 'build') on = on && low > 0.35;
    }
  } else if (running && detector && streamStartFrame != null) {
    const st = detector.state, x = perfToStream(now), P = st.periodSeconds || 0.5;
    S.beat = st.beatIndex + (x - st.nextBeatTime) / P;
    on = st.isActive;
    const v = live.at(live.end / live.R - 0.03, 0.03);
    level = low = v ? Math.max(-v[0], v[1]) : 0;
    S.pos = 0.15 + 0.7 * ((S.beat / 512) % 1 + 1) % 1;
    S.ahead = k => { const q = live.at(live.end / live.R - 0.03 - k / 8 * P, 0.02); return q ? Math.max(-q[0], q[1]) : 0; };
    S.scope = (bt, w) => live.at(x + (bt - S.beat) * P, w * P);
    // Live there's no looking ahead: a kick that returns after 16 beats is a drop.
    if (on && !smooth.wasOpen && smooth.since > 16 * P) smooth.liveDrop = S.beat;
    if (!on) smooth.since += dt; else smooth.since = 0;
    smooth.wasOpen = on;
    S.section = !st.bpm ? '' : on ? (S.beat - smooth.liveDrop < 32 && smooth.liveDrop ? 'drop' : 'groove') : 'break';
    if (smooth.liveDrop && on) S.drop = Math.max(0, 1 - Math.max(0, S.beat - smooth.liveDrop) / 8);
  } else {
    smooth.idle += dt * 0.5; S.beat = smooth.idle;
  }
  // The light comes at once on a kick and leaves softly.
  smooth.open += ((on ? 1 : 0) - smooth.open) * (1 - Math.exp(-dt * (on ? 18 : 3)));
  smooth.level += (level - smooth.level) * (1 - Math.exp(-dt * (level > smooth.level ? 30 : 6)));
  smooth.low += (low - smooth.low) * (1 - Math.exp(-dt * (low > smooth.low ? 40 : 9)));
  S.open = smooth.open; S.level = smooth.level; S.low = smooth.low;
  const f = S.beat - Math.floor(S.beat);
  S.kick = on ? Math.exp(-f * 4.2) : 0;
  return S;
}

let visOpen = false, hudTimer = 0;
function visLoop(now) {
  if (!visOpen) return;
  const S = signal(now);
  vis.me = settings.phone - 1; vis.count = settings.phones;
  vis.draw(S, now);
  const label = S.dropIn != null && S.dropIn <= 32 ? `${t('dropIn')} ${S.dropIn}` : S.section ? t('s' + S.section) : '';
  if ($('vSection').textContent !== label) $('vSection').textContent = label;
  requestAnimationFrame(visLoop);
}
function showHud() {
  $('stage').classList.remove('quiet');
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => { if (running) $('stage').classList.add('quiet'); }, 3500);
}
function setVisual(m) {
  settings.visual = vis.mode = m; save();
  $('vModes').querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-pressed', b.dataset.m === m); });
}
function openVisuals() {
  visOpen = true; $('stage').hidden = false; document.body.classList.add('staged');
  setVisual(settings.visual); showHud(); vLast = performance.now();
  requestAnimationFrame(visLoop); $('vClose').focus({ preventScroll: true });
}
function closeVisuals() {
  visOpen = false; $('stage').hidden = true; document.body.classList.remove('staged');
  if (document.fullscreenElement) document.exitFullscreen?.();
  $('visBtn').focus({ preventScroll: true }); drawWave();
}
$('vModes').innerHTML = MODES.map(m => `<button data-m="${m}">${t('v' + m)}</button>`).join('');
$('vModes').onclick = e => { const b = e.target.closest('button'); if (b) { setVisual(b.dataset.m); showHud(); } };
$('visBtn').onclick = openVisuals;
$('vClose').onclick = closeVisuals;
$('vPlay').onclick = () => { if (running) stop(); else start().then(showHud); };
$('stage').addEventListener('pointerdown', showHud);
$('stage').addEventListener('focusin', showHud);
$('vFull').hidden = !document.documentElement.requestFullscreen;
$('vFull').onclick = () => { const p = document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen(); p?.catch?.(() => { $('vFull').hidden = true; }); };
addEventListener('keydown', e => {
  if (!visOpen) return;
  if (e.key === 'Escape') closeVisuals();
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { setVisual(MODES[(MODES.indexOf(settings.visual) + (e.key === 'ArrowRight' ? 1 : MODES.length - 1)) % MODES.length]); showHud(); }
});
$('demoBtn').onclick = async () => {
  settings.source = 'file'; save(); updateUI();
  if (settings.source === 'file') startMediaPlayback();
  await loadFile({ name: t('demoName'), demo: true });
  await start(); openVisuals();
};
$('nameInput').value = settings.name;
$('nameInput').oninput = () => { settings.name = $('nameInput').value.trim().toUpperCase().slice(0, 24) || 'LIGHTBEAT'; save(); vis.setName(settings.name); };
bindRange('phones', 'phones', 'phonesOut', v => String(v));
bindRange('phone', 'phone', 'phoneOut', v => String(v));
$('phones').addEventListener('input', () => { $('phone').max = settings.phones; if (settings.phone > settings.phones) { settings.phone = settings.phones; $('phone').value = settings.phone; $('phoneOut').textContent = settings.phone; save(); } });
$('phone').max = settings.phones; $('phone').value = settings.phone;
if (PREVIEW) { $('srcMic').parentElement.hidden = true; document.body.classList.add('preview'); }
window.lightbeat = { settings, signal, vis, seekFile, loadFile, start, stop, openVisuals, setVisual, get grid() { return fileGrid; }, get sections() { return fileSections; } };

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
if (!store.get('lightbeat.warned')) {
  $('warning').showModal();
  $('warning').addEventListener('close', () => store.set('lightbeat.warned', '1'), { once: true });
}

updateUI();
requestAnimationFrame(statusLoop);
