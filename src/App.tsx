import { lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import { BloomScene } from './intro/BloomScene';
import { IntroScreen } from './intro/IntroScreen';
import { InputChooser } from './ui/InputChooser';
import { useAppStore, type InputMode } from './ui/store';

/**
 * The blooming meadow persists across the intro and the input chooser: the
 * canvas mounts once for both stages and only the camera composition changes,
 * so the flowers a visitor watched open are still there while they choose.
 */
function BloomCanvas({ stage }: { stage: 'intro' | 'input' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BloomScene | undefined>(undefined);
  useEffect(() => {
    if (!ref.current) return;
    try {
      scene.current = new BloomScene(ref.current);
    } catch {
      /* No WebGL: the CSS ground gradient stands in for the meadow. */
    }
    return () => {
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, []);
  useEffect(() => {
    scene.current?.setStage(stage);
  }, [stage]);
  return <canvas ref={ref} className="opening-canvas" aria-hidden="true" />;
}

export function App() {
  const { stage, inputMode, set } = useAppStore();
  const enter = useCallback(() => set({ stage: 'input' }), [set]);
  const back = useCallback(() => set({ stage: 'intro' }), [set]);
  const choose = useCallback((mode: InputMode) => set({ stage: 'live', inputMode: mode }), [set]);
  if (stage === 'intro' || stage === 'input') {
    return (
      <div className="opening">
        <BloomCanvas stage={stage} />
        <div className="crt" aria-hidden="true" />
        {stage === 'intro' ? (
          <IntroScreen onEnter={enter} />
        ) : (
          <InputChooser onChoose={choose} onBack={back} />
        )}
      </div>
    );
  }
  return (
    <Suspense fallback={<main className="loading-field">Preparing the material field</main>}>
      <LiveStudio mode={inputMode} />
    </Suspense>
  );
}
const LiveStudio = lazy(() =>
  import('./ui/LiveStudio').then((module) => ({ default: module.LiveStudio })),
);
