import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

// Execute the emitted JavaScript, catching raw TypeScript/MIME asset regressions
// and checking that analyzing an audio file does not silence its output.
const assets = new URL('../dist/assets/', import.meta.url);
const file = readdirSync(assets).find((name) => /^AudioWorkletProcessor-.*\.js$/.test(name));
assert.ok(file, 'build must emit the worklet as a JavaScript module');
const messages = [];
let Processor;
vm.runInNewContext(readFileSync(new URL(file, assets), 'utf8'), {
  AudioWorkletProcessor: class {
    constructor() {
      this.port = { postMessage: (value) => messages.push(value), onmessage: null };
    }
  },
  registerProcessor(name, implementation) {
    assert.equal(name, 'anointe-features');
    Processor = implementation;
  },
  sampleRate: 48000,
  currentTime: 1,
  SharedArrayBuffer,
  Atomics,
});
assert.ok(Processor);
const processor = new Processor();
const left = Float32Array.from({ length: 128 }, (_, i) => Math.sin(i / 8) * 0.3);
const right = Float32Array.from(left, (value) => value * 0.5);
const output = [new Float32Array(128), new Float32Array(128)];
for (let i = 0; i < 2; ++i) processor.process([[left, right]], [output]);
assert.deepEqual(output[0], left);
assert.deepEqual(output[1], right);
assert.equal(messages.length, 1);
assert.equal(messages[0].length, 12);
assert.ok(messages[0][1] > 0.1, 'RMS must respond to actual samples');
assert.ok(Array.from(messages[0]).every(Number.isFinite));
processor.process([], [output]);
assert.ok(output.every((channel) => channel.every((value) => value === 0)));

const shared = new SharedArrayBuffer(8 + 128 * 12 * 4);
processor.port.onmessage({ data: { sab: shared } });
for (let i = 0; i < 2; ++i) processor.process([[left]], [output]);
assert.equal(Atomics.load(new Int32Array(shared, 0, 2), 1), 1);
assert.ok(new Float32Array(shared, 8)[1] > 0.1);
assert.equal(messages.at(-1), 0);
console.log(
  'Built worklet: JavaScript loading, stereo passthrough, silence, RMS and shared transport passed.',
);
