import { useEffect, useRef, useState } from 'react';
import { AudioEngine } from '../audio/AudioEngine';
import { MidiEngine } from '../audio/MidiEngine';
import { RealtimeEngine } from '../engine/RealtimeEngine';
import { CanvasFallbackEngine } from '../engine/CanvasFallbackEngine';
import { CaptureManager } from '../export/CaptureManager';
import type { InputMode } from './store';
import { useAppStore } from './store';
import { ControlPanel } from './ControlPanel';

const KEY_NOTES: Record<string, number> = {
  a: 36,
  w: 40,
  s: 43,
  e: 47,
  d: 50,
  f: 53,
  t: 57,
  g: 60,
  y: 64,
  h: 67,
  u: 71,
  j: 74,
  k: 77,
  o: 81,
  l: 84,
  p: 88,
  ';': 91,
};
const voiceFor = (note: number): 0 | 1 | 2 => (note < 48 ? 0 : note < 67 ? 1 : 2);

export function LiveStudio({ mode }: { mode: InputMode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<RealtimeEngine | CanvasFallbackEngine | undefined>(undefined);
  const audio = useRef<AudioEngine | undefined>(undefined);
  const [latency, setLatency] = useState(0);
  const [status, setStatus] = useState('Preparing the field');
  const [reveal, setReveal] = useState(true);
  const state = useAppStore();
  useEffect(() => {
    if (!canvas.current) return;
    const timer = setTimeout(() => setReveal(false), 2300);
    try {
      engine.current = new RealtimeEngine(canvas.current);
      engine.current.onLatency(setLatency);
    } catch {
      try {
        engine.current = new CanvasFallbackEngine(canvas.current);
        engine.current.onLatency(setLatency);
        setStatus('Compatibility field ready — listening locally');
      } catch (fallbackError) {
        setStatus(
          fallbackError instanceof Error ? fallbackError.message : 'Visual canvas unavailable',
        );
      }
    }
    return () => {
      clearTimeout(timer);
      engine.current?.dispose();
    };
  }, []);
  useEffect(() => {
    engine.current?.setSettings({
      restraint: state.restraint,
      metal: state.metal,
      blush: state.blush,
      charcoal: state.charcoal,
      porcelain: state.porcelain,
    });
  }, [state.restraint, state.metal, state.blush, state.charcoal, state.porcelain]);
  useEffect(() => engine.current?.setFrozen(state.frozen), [state.frozen]);
  useEffect(() => {
    let cancelled = false;
    let inputAudio: AudioEngine | undefined;
    const start = async () => {
      try {
        if (mode === 'midi') {
          const devices = await new MidiEngine().connect(
            (event) =>
              engine.current?.impulse(
                event.note,
                event.velocity,
                voiceFor(event.note),
                event.timestamp,
              ),
            (value, time) => engine.current?.setPedal(value, time),
          );
          if (!cancelled)
            setStatus(devices.length ? devices.join(', ') : 'MIDI ready — awaiting a device');
        } else if (mode === 'microphone') {
          let lastImpulseAt = 0;
          let adaptiveFloor = 0.0025;
          let heardSound = false;
          inputAudio = new AudioEngine();
          audio.current = inputAudio;
          await inputAudio.startMicrophone((frame) => {
            const now = performance.now();
            const gain = useAppStore.getState().gain;
            const sensitivity = useAppStore.getState().sensitivity;
            const activity = Math.max(frame.rms * gain, frame.peak * gain * 0.32);

            if (activity < adaptiveFloor * 2.2) {
              adaptiveFloor = adaptiveFloor * 0.997 + activity * 0.003;
            }

            const audible = activity > Math.max(0.0025, adaptiveFloor * 1.45);
            const sharpAttack = frame.onset > 0.025 / Math.max(0.25, sensitivity);
            const cadence = sharpAttack ? 28 : 68;

            if (audible && now - lastImpulseAt >= cadence) {
              const register =
                frame.pitch > 0.34 || frame.high > frame.low * 1.18
                  ? 2
                  : frame.pitch < 0.13 && frame.low >= frame.mid * 0.96
                    ? 0
                    : 1;
              const pressure = Math.min(
                1,
                Math.max(
                  0.1,
                  ((activity - adaptiveFloor) * 15 + frame.onset * 0.9) * (0.85 + sensitivity),
                ),
              );
              const note = 34 + Math.round(frame.pitch * 50 + register * 7);
              engine.current?.impulse(note, pressure, register, now);
              lastImpulseAt = now;

              if (!heardSound) {
                heardSound = true;
                setStatus('Microphone active — sound is shaping matter');
              }
            }
          });
          if (!cancelled) setStatus('Listening through microphone');
        } else if (mode === 'audio') {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = 'audio/*';
          input.onchange = async () => {
            const file = input.files?.[0];
            if (!file) return;
            inputAudio = new AudioEngine();
            audio.current = inputAudio;
            await inputAudio.openFile(file, (frame) => {
              if (frame.onset > 0.12)
                engine.current?.impulse(
                  38 + Math.round(frame.pitch * 45),
                  Math.min(1, frame.peak * 3),
                  frame.high > frame.low ? 2 : frame.mid > frame.low ? 1 : 0,
                );
            });
            setStatus(file.name);
          };
          input.click();
        } else setStatus('Silent studio — A to ; plays the field');
      } catch (error) {
        if (!cancelled)
          setStatus(error instanceof Error ? error.message : 'Input could not be opened');
      }
    };
    void start();
    return () => {
      cancelled = true;
      inputAudio?.stop();
    };
  }, [mode]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.repeat && KEY_NOTES[event.key.toLowerCase()] === undefined) return;
      const key = event.key.toLowerCase(),
        note = KEY_NOTES[key];
      if (note !== undefined) {
        engine.current?.impulse(
          note,
          0.5 + Math.min(0.45, event.repeat ? 0.18 : 0),
          voiceFor(note),
        );
        return;
      }
      if (key === 'f') void document.documentElement.requestFullscreen();
      if (key === 'h') state.set({ uiHidden: !state.uiHidden });
      if (key === 'p')
        new CaptureManager(
          () => engine.current?.capture() ?? '',
          () => ({ seed: state.seed, preset: 'fairytale' }),
        ).downloadPng();
      if (key === 'c') engine.current?.clear();
      if (key === 'l') state.set({ frozen: !state.frozen });
      if (key === ' ') state.set({ paused: !state.paused });
      if (key === 'm') state.set({ metal: Math.min(1, state.metal + 0.15) });
      if (key === 'a')
        void new CaptureManager(
          () => engine.current?.capture() ?? '',
          () => ({ seed: state.seed, preset: 'fairytale' }),
        ).archive(state.seed);
    };
    addEventListener('keydown', keydown);
    return () => removeEventListener('keydown', keydown);
  }, [state]);
  return (
    <main className={`studio ${state.uiHidden ? 'ui-hidden' : ''}`}>
      <canvas ref={canvas} className="matter-canvas" aria-label="Live synesthetic material field" />
      <div className={`invocation ${reveal ? 'is-visible' : ''}`} aria-hidden={!reveal}>
        <span>Hear</span>
        <span>and</span>
        <span>respond</span>
      </div>
      <header className="studio-header">
        <div className="wordmark">
          ANOINTE <i>01</i>
        </div>
        <div className="preset">
          <span>Current temperament</span>
          <b>Fairytale</b>
          <em>Moss, Tin and Faraway Light</em>
        </div>
        <button className="panel-trigger" onClick={() => state.set({ panelOpen: true })}>
          Temper the matter <span>+</span>
        </button>
      </header>
      <div className="triad-labels" aria-hidden="true">
        <span>
          SKY <i />
        </span>
        <span>
          HUMAN <i />
        </span>
        <span>
          EARTH <i />
        </span>
      </div>
      <footer className="studio-footer">
        <div className="input-status">
          <i className="status-dot" />
          <span>{status}</span>
        </div>
        <div className="metrics">
          <span>
            REFLEX <b>{latency.toFixed(1)} ms</b>
          </span>
          <span>
            FRAME <b>{engine.current?.quality.averageFrameMs.toFixed(1) ?? '—'} ms</b>
          </span>
        </div>
        <div className="shortcuts">
          <span>H</span> hide <span>P</span> still <span>L</span> freeze <span>C</span> clear
        </div>
      </footer>
      {state.frozen && (
        <div className="frozen-mark">
          FIELD HELD <button onClick={() => state.set({ frozen: false })}>Release</button>
        </div>
      )}
      <ControlPanel />
    </main>
  );
}
