class ShrutiCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(4096);
    this.n = 0;
    this.running = true;
    this.port.onmessage = (event) => {
      if (event.data === 'stop') {
        this.flush();
        this.running = false;
      }
    };
  }

  flush() {
    if (!this.n) return;
    const out = this.block.slice(0, this.n);
    this.port.postMessage(out, [out.buffer]);
    this.n = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (this.running && input && input.length) {
      const channels = input.length;
      const first = input[0];
      for (let i = 0; i < first.length; i++) {
        let sample = first[i];
        for (let channel = 1; channel < channels; channel++) sample += input[channel][i];
        this.block[this.n++] = sample / channels;
        if (this.n === this.block.length) {
          const out = this.block;
          this.port.postMessage(out, [out.buffer]);
          this.block = new Float32Array(4096);
          this.n = 0;
        }
      }
    }
    return this.running;
  }
}

registerProcessor('shruti-capture', ShrutiCapture);
