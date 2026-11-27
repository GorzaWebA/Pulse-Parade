// AudioWorklet that reports the exact position of every impulse it receives.
// currentFrame is the frame index of the first sample of this render quantum, so
// (currentFrame + i) / sampleRate is the true audio-clock time of sample i.
// A start time between two samples is rendered by interpolation (the impulse is split
// across neighbouring samples), so we report the energy centroid: sub-sample accurate.
class OnsetDetector extends AudioWorkletProcessor {
  constructor() { super(); this.w = 0; this.wx = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > 0.02) { this.w += v; this.wx += v * (currentFrame + i); }
      else if (this.w > 0) {
        if (this.w > 0.5) this.port.postMessage(this.wx / this.w);
        this.w = 0; this.wx = 0;
      }
    }
    return true;
  }
}
registerProcessor('onset-detector', OnsetDetector);
