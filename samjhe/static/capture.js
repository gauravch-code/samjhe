// Hands the microphone's sound to helper.js in pieces of about a tenth of a second.
class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.kept = []; this.size = 0; }
  process([[sound]]) {
    if (!sound) return true;
    this.kept.push(sound.slice());
    this.size += sound.length;
    if (this.size >= sampleRate / 10) {
      const all = new Float32Array(this.size);
      let at = 0;
      for (const part of this.kept) { all.set(part, at); at += part.length; }
      this.port.postMessage(all, [all.buffer]);
      this.kept = [];
      this.size = 0;
    }
    return true;
  }
}
registerProcessor("capture", Capture);
