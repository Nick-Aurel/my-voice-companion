/**
 * AudioWorklet: downsample input to 16 kHz mono PCM16 and report level.
 * Posts ~40 ms chunks as { pcm: ArrayBuffer, level: number }.
 */
class Pcm16Worklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this._ratio = sampleRate / 16000;
    this._phase = 0;
    this._buffer = [];
    this._chunkSamples = 640; // 40 ms at 16 kHz
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || channel.length === 0) {
      return true;
    }

    let sumSquares = 0;
    for (let i = 0; i < channel.length; i++) {
      const sample = channel[i];
      sumSquares += sample * sample;
      this._phase += 1;
      if (this._phase >= this._ratio) {
        this._phase -= this._ratio;
        const clamped = Math.max(-1, Math.min(1, sample));
        this._buffer.push((clamped * 0x7fff) | 0);
        if (this._buffer.length >= this._chunkSamples) {
          const pcm = new Int16Array(this._buffer.splice(0, this._chunkSamples));
          const level = Math.sqrt(sumSquares / channel.length);
          this.port.postMessage({ pcm: pcm.buffer, level }, [pcm.buffer]);
          sumSquares = 0;
        }
      }
    }

    return true;
  }
}

registerProcessor("pcm16-worklet", Pcm16Worklet);
