import { useEffect, useRef } from 'react';
import { createEmblem, type EmblemKind } from './OptionEmblems';
import type { InputMode } from './store';

const options: {
  mode: InputMode;
  emblem: EmblemKind;
  index: string;
  title: string;
  detail: string;
}[] = [
  {
    mode: 'microphone',
    emblem: 'microphone',
    index: '01',
    title: 'Hear through microphone',
    detail: 'Listen to the room. Nothing leaves this device.',
  },
  {
    mode: 'midi',
    emblem: 'midi',
    index: '02',
    title: 'Connect MIDI',
    detail: 'The quickest path from key to matter.',
  },
  {
    mode: 'audio',
    emblem: 'audio',
    index: '03',
    title: 'Open audio',
    detail: 'Play a local recording through the instrument.',
  },
  {
    mode: 'silent',
    emblem: 'silent',
    index: '04',
    title: 'Silent studio',
    detail: 'Use the computer keyboard to shape the field.',
  },
];

function Emblem({ kind }: { kind: EmblemKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return createEmblem(ref.current, kind);
  }, [kind]);
  return <canvas ref={ref} className="option-emblem" aria-hidden="true" />;
}

export function InputChooser({
  onChoose,
  onBack,
}: {
  onChoose: (mode: InputMode) => void;
  onBack: () => void;
}) {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onBack();
      if (event.key === '5') onChoose('reference');
      const index = Number(event.key) - 1;
      const option = options[index];
      if (option && event.key >= '1' && event.key <= '4') onChoose(option.mode);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onChoose, onBack]);
  return (
    <main className="chooser">
      <header>
        <p className="chooser-mark">
          ANOINTE <em>/</em> INPUT
        </p>
        <span>Choose how the instrument will listen</span>
      </header>
      <section className="chooser-copy">
        <h1>
          Before matter
          <br />
          <em>there is listening.</em>
        </h1>
        <p>The browser asks for access only after you choose a source.</p>
      </section>
      <div className="input-options">
        {options.map((option) => (
          <button key={option.mode} onClick={() => onChoose(option.mode)}>
            <span className="option-index">{option.index}</span>
            <Emblem kind={option.emblem} />
            <span className="option-copy">
              <b>{option.title}</b>
              <small>{option.detail}</small>
            </span>
            <span className="option-arrow" aria-hidden="true">
              ↗
            </span>
          </button>
        ))}
      </div>
      <button className="reference-choice" onClick={() => onChoose('reference')}>Reference tone <small>Check measured pitch with a generated signal. Starts muted.</small></button>
      <footer>
        <span>
          <kbd>1–4</kbd> choose · <kbd>esc</kbd> return
        </span>
        <span>Fairytale — Moss, Tin and Faraway Light</span>
      </footer>
    </main>
  );
}
