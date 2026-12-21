// Forwards input audio (mono) to the page in blocks of 2048 samples, with the
// context frame of the first sample. Outputs silence.
class LightBeatTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(2048);
    this.n = 0;
    this.startFrame = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length) {
      const ch = input.length, len = input[0].length;
      for (let i = 0; i < len; i++) {
        if (this.n === 0) this.startFrame = currentFrame + i;
        let s = 0;
        for (let c = 0; c < ch; c++) s += input[c][i];
        this.buf[this.n++] = s / ch;
        if (this.n === this.buf.length) {
          this.port.postMessage({ frame: this.startFrame, data: this.buf }, [this.buf.buffer]);
          this.buf = new Float32Array(2048);
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('lightbeat-tap', LightBeatTap);
