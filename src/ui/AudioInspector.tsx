import type { ReactNode } from 'react';
import type { AudioFeatureFrame } from '../audio/AudioEngine';

export function AudioInspector({ frame, children }: { frame: AudioFeatureFrame | null; children?: ReactNode }) {
  const pitch = frame?.analysis.pitch;
  const windowDelay = frame ? (frame.analysis.clock.availableTime - frame.analysis.clock.centerTime) * 1000 : 0;
  return <section className="audio-inspector" aria-label="Audio analysis">
    <div className="analysis-controls">{children}</div>
    <div className="analysis-reading"><span>Measured pitch</span><output data-testid="pitch-frequency">{pitch?.frequency ? `${pitch.frequency.toFixed(1)} Hz` : 'No stable pitch'}</output></div>
    <div className="analysis-details">
      <span>Status <b data-testid="pitch-status">{pitch?.status ?? 'waiting'}</b></span>
      <span>Periodicity score <b>{pitch?.confidence.toFixed(2) ?? '0.00'}</b></span>
      <span>Window delay <b>{windowDelay.toFixed(1)} ms</b></span>
      <span>Transport <b data-testid="audio-transport">{frame?.transport ?? 'waiting'}</b></span>
      <span>Dropped frames <b>{frame?.droppedFrames ?? 0}</b></span>
      <span>Clipped samples <b>{((frame?.analysis.clippingFraction ?? 0) * 100).toFixed(1)}%</b></span>
    </div>
    <small>One pitch at a time. The score measures periodicity and competing candidates; it is not a probability.</small>
  </section>;
}
