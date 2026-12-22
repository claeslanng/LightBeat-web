# LightBeat

LightBeat flashes your phone's flashlight on the beat of the music.

It listens through the microphone or plays your own audio files, finds the tempo (BPM) and where the
beats fall, and fires the flashlight a little *before* each beat, so the light hits right on the kick.
In breaks, where the kick drops out, the light goes dark and comes back on the first kick.

**Open it on your phone: [claeslanng.shop/lightbeat](https://claeslanng.shop/lightbeat/)**

<p align="center">
  <img src="docs/images/demo.gif" width="300" alt="LightBeat playing a file: the waveform scrolls, the ring pulses on every kick, turns amber in the break and blue again when the kick returns">
  &nbsp;&nbsp;
  <img src="docs/images/mic.png" width="260" alt="Microphone mode: following the beat at 126 BPM, rounded to a whole number">
  &nbsp;&nbsp;
  <img src="docs/images/file.png" width="260" alt="File mode: a demo track at 126 BPM with its waveform, the played part in cyan and a break shaded orange">
</p>

*Recorded with a synthetic 126 BPM demo track. The ring pulses on every kick, turns amber in the
break (no flashing) and blue again when the kick returns. The flashlight itself doesn't show up in a
screen recording.*

> **Warning:** LightBeat flashes a bright light quickly and repeatedly. Flashing lights can trigger
> seizures in people with photosensitive epilepsy. Don't point the light at people's eyes.

## Visuals

Tap **Visuals** for a full-screen picture that follows the beat. In breaks it opens up or falls apart,
in a build it tightens, and on the drop it lets go. In File mode the whole track is known beforehand,
so it also counts down to the drop.

- **Scope:** a 2-bar oscilloscope locked to the bars.
- **Tunnel:** the panels ahead show how loud the music will be when you get there.
- **Name:** your name (change it in Settings) in 14,000 particles.
- **Vinyl:** the groove is the track's waveform, and the needle shows where you are.
- **Wave:** for several phones side by side. Give each its own number in Settings and use the
  microphone on all of them; the wave and the flashlight run from phone to phone. No connection needed.

The visuals move shapes and light small areas on the kick; they never flash the whole screen white.

## Get started

1. Open [claeslanng.shop/lightbeat](https://claeslanng.shop/lightbeat/) on your phone.
2. **Add it to your Home Screen** to use it like an app: in Safari, tap Share → *Add to Home Screen*.
3. Open LightBeat from the icon, read the flashing-lights warning, and choose a source:
   - **Microphone:** play music on a speaker near the phone and tap **START**. Allow the camera
     (for the flashlight) and the microphone when asked.
   - **File:** choose an audio file on your phone and tap **START**. The music plays from the phone
     and the light follows it.
4. **Calibrate once:** play a track with a clear kick and move *Settings → Latency offset* until the
   flash lands exactly on the kick. Negative values flash earlier.

Nothing is recorded, stored or sent anywhere: the audio is analyzed on the phone.

Tested in Safari and Chrome on iPhone. Android is untested.

## What it can do

- **Flashes only on kicks.** On every beat it checks that a kick actually came. If it's missing (a
  break, a breakdown), the light stops from the next beat and starts again on the first kick when it
  returns. Tempo and phase are frozen during the break, so the first flash afterwards is already on
  time.
- **Finds the tempo in 3–5 seconds,** between 60 and 200 BPM. Buttons for half and double tempo,
  lock BPM, and tap tempo as a manual fallback. With 2× and tap tempo you can go up to 500 BPM.
- **Rounds to whole BPM** (on by default): a tempo within ±0.3 BPM of a whole number, such as 127.85,
  is locked to exactly 128, while the flash still follows the music.
- **Flash on** every half beat, every beat, every 2nd or every 4th beat, with an adjustable flash
  length.
- **Your own audio files:** the whole track is analyzed first, so the flash is on the beat from the
  very first kick. A waveform shows where you are, with breaks shaded orange; drag it or use ±15 s to
  skip a long intro. Files play even when the phone is on silent.
- **Profiles:** *Normal* for most music; *Club* holds a steady electronic tempo more firmly through
  fills and breaks; *Live* follows a band's drifting tempo faster and doesn't round the BPM;
  *Outdoor* adds a filter against wind noise on the microphone.
- **Flash the screen too,** for phones or browsers where the flashlight can't be controlled.
- **Safe by default:** the flashlight never switches faster than 30 ms on / 50 ms off, turns off as
  soon as you leave the app, and the screen stays on while it runs.
- In Danish or English, following the phone's language.

## Good to know

- **Music on the same phone:** while a web page uses the microphone, the iPhone pauses music in other
  apps such as Spotify. Use the microphone with music from a speaker or another device, or play your
  own files in File mode.
- **Brightness** can't be set from a web page; the flashlight always runs at full brightness.
- Real music in a room is harder than a clean recording: reverb, talking and breakdowns without drums
  lower the confidence, and the light then pauses until the rhythm is clear again.
- In File mode LightBeat finds beat 1 of the bar, so *every 4th beat* lands on it. With the microphone
  it counts from the first beat it found, and keeps counting through breaks.

## How the beat detection works

1. **Onsets:** the audio is split into 21 ms frames every 5 ms. For each frame, the rise in energy
   across the spectrum is summed, with extra weight on the kick drum (30–160 Hz) and the bass.
2. **Tempo:** every half second, the last 10 seconds of that onset signal are compared with
   themselves at every possible beat spacing (autocorrelation). Spacings that also line up at 2 and
   4 beats, and on the half beat, score higher. That keeps 178 BPM from being heard as 119.
3. **Smoothing:** the tempo moves gradually. Jumping to half or double tempo needs about 5 seconds of
   consistent evidence; a new track's tempo is taken after about 2 seconds.
4. **Phase:** every 16 ms, a comb of pulses at the current tempo is slid across the last 4 seconds to
   find where the beats are. A phase-locked loop keeps the predicted next beat on the kick.
5. **Kicks and breaks:** every predicted beat is checked for a real kick. When the rhythm drops away,
   tempo and phase are held, and the light waits for the kick to come back.
6. **Files:** the whole file is analyzed first. The tempo comes from many 10-second windows, and the
   beats are placed with dynamic programming (Ellis 2007). If the track holds one tempo, a straight
   grid replaces them. Beat 1, breaks, builds and drops are found from where the sound changes.

On synthetic test tracks at 90, 120, 128 and 174 BPM it finds the tempo within 0.03 BPM, and the
predicted beats land within about 1 ms of the real ones.

## The code

LightBeat is a plain static web app: HTML, CSS and JavaScript modules, no framework and no build
step. The live version at [claeslanng.shop/lightbeat](https://claeslanng.shop/lightbeat/) is served
from the website's repository; this repository holds the same files.

```
app/
  index.html            the page: sources, BPM display, controls, settings and warning dialogs
  app.js                audio input, file playback, flash scheduling, flashlight, UI
  app.css               styles (the Archivo font loads from claeslanng.shop)
  beatcore.js           the beat detection: FFT, onset detector, tempo estimator, beat tracker,
                        whole-file beat grid, flash planner, tap tempo, waveform
  visuals.js            the five visuals (WebGL and canvas, no libraries)
  demo.js               a short demo track made in code
  worklet.js            AudioWorklet that passes the audio to the detector in blocks
  analyze.js            Web Worker that analyzes a whole file (beat grid, waveform, breaks)
  manifest.webmanifest  Home Screen app settings, with the icons
tests/
  beatcore.test.mjs     tests with synthetic audio
docs/images/            the pictures in this README
```

**How it fits together**
- **Flashlight:** the rear camera is opened with `getUserMedia`, and the light is switched with
  `MediaStreamTrack.applyConstraints({ advanced: [{ torch: true }] })`. No video is recorded or shown.
- **Microphone:** `getUserMedia` with echo cancellation, noise suppression and automatic gain turned
  off, into an `AudioWorklet` that hands blocks of samples to `BeatDetector`.
- **Files:** decoded with `decodeAudioData`, analyzed in a Web Worker, and played with an
  `AudioBufferSourceNode`. Because the playback time is known exactly, the flash follows the beat
  grid instead of the live detector.
- **Timing:** audio clock times are converted to `performance.now()` with
  `AudioContext.getOutputTimestamp()`, and every flash is planned a little before the beat to make up
  for the flashlight's delay, plus the user's latency offset.

**Run it locally:** serve the repository with any static server, for example
`python3 -m http.server` in the repository folder, and open `http://localhost:8000/app/`. The
microphone works on localhost; the flashlight only works on a phone, which needs the page over
HTTPS.

**Tests:** `node tests/beatcore.test.mjs` (Node 18 or later). They feed synthetic kick tracks to the
detector and check the tempo, the beat timing, breaks, rounding, noise, the file beat grid and the
flash planner.

## License

MIT, see [LICENSE](LICENSE). Made by [Claes Lanng](https://claeslanng.com).
