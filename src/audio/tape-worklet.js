/**
 * The tape: plays decoded audio at any speed, forwards and backwards.
 * Runs on the audio thread, so animations can never interrupt the sound.
 * Plain JavaScript because it is loaded as a separate file.
 */
class Tape extends AudioWorkletProcessor {
  constructor() {
    super();
    this.gen = 0;
    this.chunks = []; // sorted by start: { start, end, rate, ch: Float32Array[] | null }
    this.at = 0; // index of the chunk last read
    this.pos = 0; // seconds
    this.length = 0;
    this.rate = 0;
    this.target = 0;
    this.effects = true;
    this.hiss = true;
    this.clock = 0;
    this.sinceReport = 0;
    this.stalled = false;
    this.noise = 0;
    this.port.onmessage = (e) => this.receive(e.data);
  }

  receive(m) {
    if (m.type === 'reset') {
      Object.assign(this, { gen: m.gen, chunks: [], at: 0, pos: m.pos, length: m.length });
      if (m.halt) this.rate = this.target = 0;
    } else if (m.type === 'chunk') {
      if (m.gen !== this.gen) return;
      const c = m.chunk;
      let i = this.chunks.length;
      while (i > 0 && this.chunks[i - 1].start > c.start) i--;
      this.chunks.splice(i, 0, c);
      this.at = 0;
    } else if (m.type === 'evict') {
      if (m.gen !== this.gen) return;
      this.chunks = this.chunks.filter((c) => c.end > m.lo && c.start < m.hi);
      this.at = 0;
    } else if (m.type === 'speed') {
      this.target = m.target;
    } else if (m.type === 'options') {
      this.effects = m.effects;
      this.hiss = m.hiss;
    }
  }

  /** Index of the chunk that covers `t`, or -1 while it is not decoded yet. */
  find(t) {
    const { chunks } = this;
    let i = this.at;
    if (i >= chunks.length) i = 0;
    while (i > 0 && chunks[i].start > t) i--;
    while (i + 1 < chunks.length && chunks[i + 1].start <= t) i++;
    const c = chunks[i];
    // Neighbouring chunks may leave a gap of a few microseconds from rounding.
    if (!c || t < c.start - 0.002 || t >= c.end + 0.002) return -1;
    this.at = i;
    return i;
  }

  sample(i, t, channel) {
    const c = this.chunks[i];
    if (!c.ch) return 0;
    const data = c.ch[Math.min(channel, c.ch.length - 1)];
    const x = Math.min(Math.max((t - c.start) * c.rate, 0), data.length - 1);
    const n = Math.floor(x);
    let next = n + 1 < data.length ? data[n + 1] : data[n];
    if (n + 1 >= data.length) {
      const after = this.chunks[i + 1];
      if (after?.ch) next = after.ch[Math.min(channel, after.ch.length - 1)][0];
    }
    return data[n] + (next - data[n]) * (x - n);
  }

  process(_, outputs) {
    const [left, right] = outputs[0];
    const step = 1 / sampleRate;
    // Time constants in seconds: a motor needs a moment, without effects only declick.
    const spooling = Math.abs(this.target) > 2 || Math.abs(this.rate) > 2;
    const tau = !this.effects ? 0.004 : spooling ? 0.18 : this.target === 0 ? 0.13 : 0.16;
    const ease = 1 - Math.exp(-step / tau);

    for (let k = 0; k < left.length; k++) {
      this.clock += step;
      this.rate += (this.target - this.rate) * ease;
      if (Math.abs(this.target - this.rate) < 0.002) this.rate = this.target;
      const speed = Math.abs(this.rate);
      let l = 0, r = 0;

      if (speed > 0) {
        const i = this.find(this.pos);
        this.stalled = i < 0;
        if (i >= 0) {
          // While spooling several samples pass at once: averaging them avoids harsh noise.
          const taps = speed > 1.5 ? Math.min(8, Math.ceil(speed)) : 1;
          for (let n = 0; n < taps; n++) {
            const t = this.pos + (this.rate * step * n) / taps;
            l += this.sample(i, t, 0);
            r += this.sample(i, t, 1);
          }
          const fade = Math.min(1, speed * 1.6);
          const gain = (fade * (speed > 1.5 ? Math.max(0.22, 1.5 / speed) : 1)) / taps;
          l *= gain;
          r *= gain;
          if (this.hiss && speed < 1.5) {
            // About 65 dB below full level: there in the pauses, gone behind a voice.
            this.noise += (Math.random() * 2 - 1 - this.noise) * 0.45;
            const h = this.noise * 0.0016 * fade;
            l += h;
            r += h;
          }
          const wow = this.hiss && speed < 1.5
            // Two slow waves that never quite repeat (0.5 and 0.8 Hz) and a trace of flutter at 7.3 Hz. Together
            // about 0.05 %, like a good deck. The ear is most sensitive to wobble around 4 Hz, so that is left out.
            ? 1 + 0.0005 * Math.sin(this.clock * 3.3) + 0.0004 * Math.sin(this.clock * 5.2) + 0.00012 * Math.sin(this.clock * 46)
            : 1;
          this.pos += this.rate * wow * step;
          if (this.pos >= this.length || this.pos < 0) this.stopAtEdge(this.pos >= this.length);
        }
      }
      left[k] = l;
      if (right) right[k] = r;
    }

    this.sinceReport += left.length;
    if (this.sinceReport > sampleRate / 45) {
      this.sinceReport = 0;
      this.port.postMessage({ type: 'position', gen: this.gen, pos: this.pos, rate: this.rate, stalled: this.stalled });
    }
    return true;
  }

  stopAtEdge(end) {
    this.pos = end ? this.length : 0;
    this.rate = this.target = 0;
    this.port.postMessage({ type: 'edge', gen: this.gen, end });
  }
}

registerProcessor('kassettenkind-tape', Tape);
