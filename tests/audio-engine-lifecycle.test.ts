import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/audio/AudioEngine';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};
afterEach(() => vi.unstubAllGlobals());

describe('audio source lifetime', () => {
  it('stops a microphone stream arriving after cancellation', async () => {
    const media = deferred<MediaStream>(), trackStop = vi.fn(), createSource = vi.fn();
    const close = vi.fn(() => Promise.resolve());
    class Context {
      audioWorklet = { addModule: () => Promise.resolve() };
      resume = () => Promise.resolve(); close = close; createMediaStreamSource = createSource;
    }
    vi.stubGlobal('AudioContext', Context);
    const getUserMedia = vi.fn(() => media.promise);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    const engine = new AudioEngine(), started = engine.startMicrophone(() => undefined);
    await Promise.resolve(); expect(getUserMedia).toHaveBeenCalledOnce();
    engine.stop(); media.resolve({ getTracks: () => [{ stop: trackStop }] } as unknown as MediaStream);
    await started; expect(trackStop).toHaveBeenCalledOnce(); expect(createSource).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledOnce();
  });
  it('does not construct playback after a cancelled asynchronous decode', async () => {
    const decoded = deferred<AudioBuffer>(), addModule = vi.fn(), createSource = vi.fn(), close = vi.fn(() => Promise.resolve());
    class Context {
      audioWorklet = { addModule }; resume = () => Promise.resolve(); close = close;
      decodeAudioData = () => decoded.promise; createBufferSource = createSource;
    }
    vi.stubGlobal('AudioContext', Context);
    const engine = new AudioEngine(), opened = engine.openFile({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) } as File, () => undefined);
    await Promise.resolve(); engine.stop(); decoded.resolve({} as AudioBuffer); await opened;
    expect(createSource).not.toHaveBeenCalled(); expect(addModule).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledOnce();
  });
  it('rejects reuse and invalid reference frequencies without allocating audio', async () => {
    const factory = vi.fn(); vi.stubGlobal('AudioContext', factory);
    const engine = new AudioEngine();
    await expect(engine.startReference(20, () => undefined)).rejects.toThrow('65..1200');
    expect(factory).not.toHaveBeenCalled(); engine.stop();
    await expect(engine.startReference(440, () => undefined)).rejects.toThrow('single-use');
    expect(factory).not.toHaveBeenCalled();
  });
});
