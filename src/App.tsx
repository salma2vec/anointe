import { lazy, Suspense, useCallback } from 'react';
import { IntroScreen } from './intro/IntroScreen';
import { InputChooser } from './ui/InputChooser';
import { useAppStore, type InputMode } from './ui/store';

export function App() {
  const { stage, inputMode, set } = useAppStore();
  const enter = useCallback(() => set({ stage: 'input' }), [set]);
  const choose = useCallback((mode: InputMode) => set({ stage: 'live', inputMode: mode }), [set]);
  if (stage === 'intro') return <IntroScreen onEnter={enter} />;
  if (stage === 'input') return <InputChooser onChoose={choose} />;
  return (
    <Suspense fallback={<main className="loading-field">Preparing the material field</main>}>
      <LiveStudio mode={inputMode} />
    </Suspense>
  );
}
const LiveStudio = lazy(() =>
  import('./ui/LiveStudio').then((module) => ({ default: module.LiveStudio })),
);
