import { useEffect, useRef } from 'react';
import { AsciiWindScene } from './AsciiWindScene';

export function IntroScreen({ onEnter }: { onEnter: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const scene = new AsciiWindScene(ref.current);
    return () => scene.dispose();
  }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Enter') onEnter();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onEnter]);
  return (
    <main className="intro" aria-label="ANOINTE opening">
      <canvas ref={ref} className="intro-canvas" aria-hidden="true" />
      <div className="intro-sequence">
        <p className="intro-kicker">A real-time synesthetic instrument</p>
        <h1>ANOINTE</h1>
        <p className="tagline">Can you paint with all the colors of the wind?</p>
        <button className="enter-button" onClick={onEnter}>
          <span>Enter</span>
          <i aria-hidden="true">↗</i>
        </button>
      </div>
      <p className="intro-note">Sound remains on this device</p>
    </main>
  );
}
