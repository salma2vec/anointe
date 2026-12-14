import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioEngine, type AudioFeatureFrame } from '../audio/AudioEngine';
import { AudioNoteBridge } from '../audio/AudioNoteBridge';
import { AudioInspector } from './AudioInspector';
import { MidiEngine } from '../audio/MidiEngine';
import { PALETTES } from '../materials/palette';
import { RealtimeEngine } from '../engine/RealtimeEngine';
import { CanvasFallbackEngine } from '../engine/CanvasFallbackEngine';
import { CaptureManager } from '../export/CaptureManager';
import { VoiceSeparator } from '../music/VoiceSeparator';
import type { ActiveNote, VisualVoice } from '../music/MusicalState';
import { ControlPanel } from './ControlPanel';
import type { InputMode } from './store';
import { selectSettings, useAppStore } from './store';

type FieldEngine = RealtimeEngine | CanvasFallbackEngine;

/**
 * Physical key → note, by key position (event.code) so shifted commands never
 * collide with notes. Adjacent keys are a third apart: any two neighbours make
 * an interval worth hearing, any three make a triad.
 */
const NOTE_CODES: Record<string, number> = {
  KeyA: 36,
  KeyW: 40,
  KeyS: 43,
  KeyE: 47,
  KeyD: 50,
  KeyF: 53,
  KeyT: 57,
  KeyG: 60,
  KeyY: 64,
  KeyH: 67,
  KeyU: 71,
  KeyJ: 74,
  KeyK: 77,
  KeyO: 81,
  KeyL: 84,
  KeyP: 88,
  Semicolon: 91,
};
const LEGEND: { code: string; label: string; raised: boolean }[] = [
  { code: 'KeyA', label: 'A', raised: false },
  { code: 'KeyW', label: 'W', raised: true },
  { code: 'KeyS', label: 'S', raised: false },
  { code: 'KeyE', label: 'E', raised: true },
  { code: 'KeyD', label: 'D', raised: false },
  { code: 'KeyF', label: 'F', raised: false },
  { code: 'KeyT', label: 'T', raised: true },
  { code: 'KeyG', label: 'G', raised: false },
  { code: 'KeyY', label: 'Y', raised: true },
  { code: 'KeyH', label: 'H', raised: false },
  { code: 'KeyU', label: 'U', raised: true },
  { code: 'KeyJ', label: 'J', raised: false },
  { code: 'KeyK', label: 'K', raised: false },
  { code: 'KeyO', label: 'O', raised: true },
  { code: 'KeyL', label: 'L', raised: false },
  { code: 'KeyP', label: 'P', raised: true },
  { code: 'Semicolon', label: ';', raised: false },
];

const voiceIndex = (voice: VisualVoice): 0 | 1 | 2 =>
  voice === 'earth-accompaniment' ? 0 : voice === 'sky-melody' || voice === 'ornament' ? 2 : 1;

const silentStatus = (): string =>
  matchMedia('(pointer: coarse)').matches
    ? 'Silent studio — touch the field to play; hold to let matter bloom'
    : 'Silent studio — the letter row plays; hold keys to let matter bloom';

const STATUS_BY_MODE: Record<InputMode, string> = {
  none: 'Preparing the field',
  microphone: 'Opening the microphone',
  midi: 'Reaching for MIDI',
  audio: 'Waiting for a recording',
  silent: 'Silent studio',
  reference: 'Reference ready; start a generated tone',
};

export function LiveStudio({ mode }: { mode: InputMode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<FieldEngine | undefined>(undefined);
  const audio = useRef<AudioEngine | undefined>(undefined);
  const separator = useRef(new VoiceSeparator());
  const activeNotes = useRef<ActiveNote[]>([]);
  const pointerNotes = useRef(new Map<number, number>());
  const heldCodes = useRef(new Set<string>());
  const heldCounts = useRef(new Map<number, number>());
  const [status, setStatus] = useState(() =>
    mode === 'silent' ? silentStatus() : STATUS_BY_MODE[mode],
  );
  const [reveal, setReveal] = useState(true);
  const [keysDown, setKeysDown] = useState<ReadonlySet<string>>(new Set());
  const [strikes, setStrikes] = useState(0);
  const [metrics, setMetrics] = useState({ fps: 0, forms: 0, latencyMs: 0 });
  const [analysisFrame, setAnalysisFrame] = useState<AudioFeatureFrame | null>(null);
  const [referenceFrequency, setReferenceFrequency] = useState(440);
  const [referenceRunning, setReferenceRunning] = useState(false);
  const [referenceAudible, setReferenceAudible] = useState(false);
  const referenceStart = useRef<(() => Promise<void>) | null>(null);
  const chooseRecording = useRef<(() => void) | null>(null);
  const state = useAppStore();
  const set = state.set;

  const classify = useCallback((note: number, velocity: number, timestamp: number): 0 | 1 | 2 => {
    const entry: ActiveNote = { note, velocity, startedAt: timestamp, channel: 0 };
    activeNotes.current.push(entry);
    if (activeNotes.current.length > 16) activeNotes.current.shift();
    return voiceIndex(separator.current.classify(entry, activeNotes.current));
  }, []);
  const strike = useCallback(
    (note: number, velocity: number, timestamp: number, hold: boolean) => {
      if (hold) heldCounts.current.set(note, (heldCounts.current.get(note) ?? 0) + 1);
      engine.current?.impulse(note, velocity, classify(note, velocity, timestamp), timestamp, hold);
      setStrikes((count) => count + 1);
    },
    [classify],
  );
  /**
   * Reference-counted release: the same pitch can be held by two fingers, or
   * a finger and a key, at once. The note only lifts when the last holder does.
   */
  const releaseNote = useCallback((note: number) => {
    const remaining = Math.max(0, (heldCounts.current.get(note) ?? 1) - 1);
    if (remaining > 0) {
      heldCounts.current.set(note, remaining);
      return;
    }
    heldCounts.current.delete(note);
    activeNotes.current = activeNotes.current.filter((entry) => entry.note !== note);
    engine.current?.release(note);
  }, []);

  /* Engine lifecycle. Probe WebGL2 on a scratch canvas first: a failed
     getContext('webgl2') on the real canvas would not poison it, but a
     successful context followed by a renderer failure would — and then the
     2D fallback could never attach. The probe keeps the real canvas clean. */
  useEffect(() => {
    if (!canvas.current) return;
    const timer = setTimeout(() => setReveal(false), 2300);
    const probe = document.createElement('canvas');
    let supportsWebGL2 = false;
    try {
      supportsWebGL2 = probe.getContext('webgl2') !== null;
    } catch {
      supportsWebGL2 = false;
    }
    try {
      if (!supportsWebGL2) throw new Error('WebGL2 unavailable');
      engine.current = new RealtimeEngine(canvas.current);
    } catch {
      try {
        engine.current = new CanvasFallbackEngine(canvas.current);
        setStatus('Compatibility field ready — listening locally');
      } catch (fallbackError) {
        setStatus(
          fallbackError instanceof Error ? fallbackError.message : 'Visual canvas unavailable',
        );
      }
    }
    const stats = setInterval(() => {
      if (engine.current) setMetrics(engine.current.stats);
    }, 600);
    return () => {
      clearTimeout(timer);
      clearInterval(stats);
      engine.current?.dispose();
      engine.current = undefined;
    };
  }, []);

  /* Settings, quality, freeze, pause, seed — everything wired. */
  useEffect(() => {
    engine.current?.setSettings(selectSettings(state));
  }, [
    state.restraint,
    state.negativeSpace,
    state.metal,
    state.blush,
    state.charcoal,
    state.porcelain,
    state.earthSky,
    state.pedalMemory,
    state.mutation,
    state.palette,
    state,
  ]);
  useEffect(() => engine.current?.setQuality(state.quality), [state.quality]);
  useEffect(() => engine.current?.setFrozen(state.frozen), [state.frozen]);
  useEffect(() => engine.current?.setPaused(state.paused), [state.paused]);
  useEffect(() => engine.current?.setSeed(state.seed), [state.seed]);

  /* Input source. */
  useEffect(() => {
    let cancelled = false;
    let inputAudio: AudioEngine | undefined;
    let midi: MidiEngine | undefined;
    let lastInspectorAt = -Infinity;
    const bridge = new AudioNoteBridge(strike, releaseNote);
    const consume = (frame: AudioFeatureFrame) => {
      if (cancelled) return;
      const now = performance.now(), current = useAppStore.getState();
      engine.current?.updateAudio(Math.min(1, frame.low * current.gain * 2.4), Math.min(1, frame.mid * current.gain * 2.2), Math.min(1, frame.high * current.gain * 1.8), Math.min(1, frame.rms * current.gain * 3.2));
      bridge.consume(frame, now, current.gain * (.5 + current.sensitivity));
      if (now - lastInspectorAt >= 150) { setAnalysisFrame(frame); lastInspectorAt = now; }
    };
    const createAudio = () => new AudioEngine({ onEnded: () => { bridge.clear(); if (!cancelled) setStatus('Recording ended; choose another recording'); }, onError: (message) => { bridge.clear(); if (!cancelled) setStatus(message); } });
    const start = async () => {
      try {
        if (mode === 'midi') {
          midi = new MidiEngine();
          const devices = await midi.connect(
            (event) => strike(event.note, event.velocity, event.timestamp, true),
            (note) => releaseNote(note),
            (value, time) => engine.current?.setPedal(value, time),
          );
          if (cancelled) {
            midi.disconnect();
            return;
          }
          setStatus(devices.length ? devices.join(', ') : 'MIDI ready — awaiting a device');
        } else if (mode === 'microphone') {
          inputAudio = createAudio(); audio.current = inputAudio;
          await inputAudio.startMicrophone(consume);
          if (!cancelled) setStatus('Listening through microphone');
        } else if (mode === 'audio') {
          const input = document.createElement('input'); input.type = 'file'; input.accept = 'audio/*';
          input.onchange = async () => {
            const file = input.files?.[0]; if (!file || cancelled) return;
            try {
              inputAudio?.stop(); bridge.clear();
              inputAudio = createAudio(); audio.current = inputAudio;
              await inputAudio.openFile(file, consume);
              if (!cancelled) setStatus(file.name);
            } catch { if (!cancelled) setStatus('That recording could not be decoded; try another file'); }
          };
          chooseRecording.current = () => input.click(); input.click();
        } else if (mode === 'reference') {
          referenceStart.current = async () => {
            try {
              inputAudio?.stop(); bridge.clear();
              inputAudio = createAudio(); audio.current = inputAudio;
              await inputAudio.startReference(440, consume);
              if (!cancelled) { setReferenceRunning(true); setReferenceFrequency(440); setReferenceAudible(false); setStatus('Generated reference active; no microphone access'); }
            } catch (error) { if (!cancelled) setStatus(error instanceof Error ? error.message : 'Reference source could not start'); }
          };
        } else {
          setStatus(silentStatus());
        }
      } catch (error) {
        if (cancelled) return;
        const name = error instanceof Error ? error.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError')
          setStatus(
            mode === 'midi'
              ? 'MIDI access was declined — allow it in the browser, or change input above'
              : 'Microphone access was declined — allow it in the browser, or change input above',
          );
        else if (name === 'NotFoundError')
          setStatus('No input device was found — change input above to keep playing');
        else setStatus(error instanceof Error ? error.message : 'Input could not be opened');
      }
    };
    void start();
    return () => {
      cancelled = true;
      referenceStart.current = null; chooseRecording.current = null;
      inputAudio?.stop(); bridge.clear();
      midi?.disconnect();
    };
  }, [mode, strike, releaseNote]);

  /* Keyboard: bare keys are notes, shifted keys are commands. Never both. */
  useEffect(() => {
    const command = (code: string): boolean => {
      if (code === 'KeyF') {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen().catch(() => undefined);
      } else if (code === 'KeyH') set({ uiHidden: !useAppStore.getState().uiHidden });
      else if (code === 'KeyP')
        new CaptureManager(
          () => engine.current?.capture() ?? '',
          () => ({ seed: useAppStore.getState().seed, preset: useAppStore.getState().palette }),
        ).downloadPng();
      else if (code === 'KeyC') engine.current?.clear();
      else if (code === 'KeyL') set({ frozen: !useAppStore.getState().frozen });
      else if (code === 'KeyM') set({ metal: Math.min(1, useAppStore.getState().metal + 0.15) });
      else if (code === 'KeyA')
        void new CaptureManager(
          () => engine.current?.capture() ?? '',
          () => ({ seed: useAppStore.getState().seed, preset: useAppStore.getState().palette }),
        ).archive(useAppStore.getState().seed);
      else return false;
      return true;
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') {
        if (useAppStore.getState().panelOpen) set({ panelOpen: false });
        return;
      }
      // Sliders, selects, and buttons keep their native keyboard behavior —
      // Space on a focused control must activate it, not pause the field.
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) set({ paused: !useAppStore.getState().paused });
        return;
      }
      if (event.shiftKey) {
        if (!event.repeat && command(event.code)) event.preventDefault();
        return;
      }
      const note = NOTE_CODES[event.code];
      if (note !== undefined && !event.repeat && !heldCodes.current.has(event.code)) {
        heldCodes.current.add(event.code);
        strike(note, 0.72, performance.now(), true);
        setKeysDown((down) => {
          const next = new Set(down);
          next.add(event.code);
          return next;
        });
      }
    };
    const keyup = (event: KeyboardEvent) => {
      const note = NOTE_CODES[event.code];
      if (note !== undefined) {
        heldCodes.current.delete(event.code);
        releaseNote(note);
        setKeysDown((down) => {
          if (!down.has(event.code)) return down;
          const next = new Set(down);
          next.delete(event.code);
          return next;
        });
      }
    };
    // A lost keyup (tab switch, fullscreen prompt, dead browser focus) must
    // never leave a note blooming forever.
    const releaseEverything = () => {
      heldCodes.current.clear();
      heldCounts.current.clear();
      pointerNotes.current.clear();
      activeNotes.current = [];
      engine.current?.releaseAll();
      setKeysDown(new Set());
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') releaseEverything();
    };
    addEventListener('keydown', keydown);
    addEventListener('keyup', keyup);
    addEventListener('blur', releaseEverything);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      removeEventListener('keydown', keydown);
      removeEventListener('keyup', keyup);
      removeEventListener('blur', releaseEverything);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [set, strike, releaseNote]);

  /* Pointer strikes: x is pitch, y is voice. Touch plays the field directly. */
  const pointerNote = (event: React.PointerEvent<HTMLCanvasElement>): number => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    return 21 + Math.round(x * 87);
  };
  const pointerVelocity = (event: React.PointerEvent<HTMLCanvasElement>): number =>
    event.pressure > 0 && event.pressure !== 0.5 ? Math.min(1, event.pressure * 1.4) : 0.72;
  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* Capture is a nicety; strikes must land regardless. */
    }
    const note = pointerNote(event);
    pointerNotes.current.set(event.pointerId, note);
    strike(note, pointerVelocity(event), performance.now(), true);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const previous = pointerNotes.current.get(event.pointerId);
    if (previous === undefined) return;
    const note = pointerNote(event);
    if (note !== previous) {
      releaseNote(previous);
      pointerNotes.current.set(event.pointerId, note);
      strike(note, pointerVelocity(event), performance.now(), true);
    }
  };
  const onPointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const note = pointerNotes.current.get(event.pointerId);
    if (note !== undefined) {
      releaseNote(note);
      pointerNotes.current.delete(event.pointerId);
    }
  };

  const stillLive = metrics.fps > 1;
  return (
    <main className={`studio ${state.uiHidden ? 'ui-hidden' : ''}`}>
      <canvas
        ref={canvas}
        className="matter-canvas"
        aria-label="Live synesthetic material field — press or touch to play"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      />
      <div className={`invocation ${reveal ? 'is-visible' : ''}`} aria-hidden={!reveal}>
        <span>Hear</span>
        <span>and</span>
        <span>respond</span>
      </div>
      <header className="studio-header">
        <button className="wordmark" onClick={() => set({ stage: 'input' })}>
          ANOINTE
          <small>Change input</small>
        </button>
        <div className="preset">
          <span>Temperament</span>
          <b>{PALETTES[state.palette].label}</b>
          <em>{PALETTES[state.palette].subtitle}</em>
        </div>
        <button className="panel-trigger" onClick={() => set({ panelOpen: true })}>
          Temper
          <span aria-hidden="true">≡</span>
        </button>
      </header>
      <div className="triad-labels" aria-hidden="true">
        <span>
          Sky <i />
        </span>
        <span>
          Human <i />
        </span>
        <span>
          Earth <i />
        </span>
      </div>
      {mode === 'silent' && (
        <div className={`key-legend ${strikes > 14 ? 'is-quiet' : ''}`} aria-hidden="true">
          {LEGEND.map((key) => (
            <i
              key={key.code}
              className={`${key.raised ? 'is-black' : ''} ${keysDown.has(key.code) ? 'is-down' : ''}`}
            >
              {key.label}
            </i>
          ))}
        </div>
      )}
      {(mode === 'microphone' || mode === 'audio' || mode === 'reference') && (
        <AudioInspector frame={analysisFrame}>
          {mode === 'audio' && <button onClick={() => chooseRecording.current?.()}>Choose recording</button>}
          {mode === 'reference' && <>
            <button onClick={() => { void referenceStart.current?.(); }}>{referenceRunning ? 'Restart reference' : 'Start reference'}</button>
            <label>Reference frequency <select aria-label="Reference frequency" value={referenceFrequency} disabled={!referenceRunning} onChange={(event) => { const value = Number(event.target.value); setReferenceFrequency(value); audio.current?.setReferenceFrequency(value); }}>
              <option value={110}>110 Hz</option><option value={220}>220 Hz</option><option value={440}>440 Hz</option><option value={880}>880 Hz</option>
            </select></label>
            <label><input type="checkbox" checked={referenceAudible} disabled={!referenceRunning} onChange={(event) => { setReferenceAudible(event.target.checked); audio.current?.setReferenceAudible(event.target.checked); }} />Hear reference</label>
          </>}
        </AudioInspector>
      )}
      <footer className="studio-footer">
        <div className="input-status" role="status" aria-live="polite">
          <i className={`status-dot ${stillLive ? 'is-live' : ''}`} />
          <span>{state.paused ? 'Interpretation paused — space resumes' : status}</span>
        </div>
        <div className="metrics" aria-hidden="true">
          <span>
            Frames
            <b>{metrics.fps.toFixed(0)}</b>
          </span>
          <span>
            Forms
            <b>{metrics.forms}</b>
          </span>
          <span>
            Reflex
            <b>{`${metrics.latencyMs.toFixed(1)}ms`}</b>
          </span>
        </div>
        <div className="shortcuts" aria-hidden="true">
          <span>
            <kbd>⇧F</kbd>full
          </span>
          <span>
            <kbd>⇧H</kbd>hide
          </span>
          <span>
            <kbd>⇧P</kbd>still
          </span>
          <span>
            <kbd>⇧C</kbd>clear
          </span>
          <span>
            <kbd>⇧L</kbd>hold
          </span>
          <span>
            <kbd>⇧M</kbd>metal
          </span>
          <span>
            <kbd>⇧A</kbd>archive
          </span>
          <span>
            <kbd>␣</kbd>pause
          </span>
        </div>
      </footer>
      {state.frozen && (
        <div className="frozen-mark">
          Field held
          <button onClick={() => set({ frozen: false })}>Release</button>
        </div>
      )}
      <div
        className={`panel-scrim ${state.panelOpen ? 'is-open' : ''}`}
        onClick={() => set({ panelOpen: false })}
        aria-hidden="true"
      />
      <ControlPanel />
    </main>
  );
}
