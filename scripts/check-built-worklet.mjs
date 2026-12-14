import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

// Execute emitted JavaScript with the real process callback and a sample clock.
const assets = new URL('../dist/assets/', import.meta.url);
const file = readdirSync(assets).find((name) => /^AudioWorkletProcessor-.*\.js$/.test(name));
assert.ok(file, 'build must emit the worklet as a JavaScript module');
const messages = [];
let Processor;
const scope = {
  AudioWorkletProcessor: class {
    constructor() { this.port = { postMessage: (value) => messages.push(structuredClone(value)), onmessage: null }; }
  },
  registerProcessor(name, implementation) { assert.equal(name, 'anointe-features'); Processor = implementation; },
  sampleRate: 48000, currentTime: 0, currentFrame: 0, SharedArrayBuffer, Atomics,
};
vm.runInNewContext(readFileSync(new URL(file, assets), 'utf8'), scope);
assert.ok(Processor);
const processor = new Processor(), output = [new Float32Array(128), new Float32Array(128)];
const processTone = () => {
  const left = Float32Array.from({ length: 128 }, (_, i) => Math.sin(2 * Math.PI * 440 * (scope.currentFrame + i) / 48000) * .3);
  const right = Float32Array.from(left, (value) => value * .5);
  processor.process([[left, right]], [output]);
  assert.deepEqual(output[0], left); assert.deepEqual(output[1], right);
  scope.currentFrame += 128; scope.currentTime = scope.currentFrame / 48000;
};
for (let i = 0; i < 40; ++i) processTone();
const frames = messages.filter((message) => message.type === 'frame');
assert.ok(frames.length >= 6);
for (const { frame, version } of frames) {
  assert.equal(version, 2); assert.equal(frame.length, 51);
  assert.ok(Array.from(frame).every(Number.isFinite));
  assert.ok(Math.abs(frame[18] - 440) < 1, 'measured pitch must resolve the generated 440 Hz tone');
  assert.ok(frame[20] > .98, 'periodicity confidence must reflect the actual tone');
  assert.ok(frame[16] > frame[0], 'availability must follow the labeled frame center');
}
assert.ok(frames.some(({ frame }) => frame[31] > 0), 'actual input must create a note transition');
processor.process([], [output]); scope.currentFrame += 128;
assert.ok(output.every((channel) => channel.every((value) => value === 0)));
const shared = new SharedArrayBuffer(16 + 128 * 4 + 128 * 51 * 8);
new Int32Array(shared, 0, 4)[0] = 2;
processor.port.onmessage({ data: { sab: shared, version: 2 } });
for (let i = 0; i < 8; ++i) processTone();
assert.ok(Atomics.load(new Int32Array(shared, 0, 4), 1) > 0);
assert.ok(new Float64Array(shared, 528)[1] > .1);
assert.equal(messages.at(-1).type, 'available');
// A discontinuity starts a new epoch and waits for a full new window.
scope.currentFrame += 48000;
const before = Atomics.load(new Int32Array(shared, 0, 4), 1);
processTone();
assert.equal(Atomics.load(new Int32Array(shared, 0, 4), 1), before);
console.log('Built worklet: stereo passthrough, monophonic pitch, note events, sample clocks, silence, shared transport and discontinuity reset passed.');
