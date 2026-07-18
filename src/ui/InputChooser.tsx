import type { InputMode } from './store';

const options: { mode: InputMode; index: string; title: string; detail: string }[] = [
  {
    mode: 'microphone',
    index: '01',
    title: 'Hear through microphone',
    detail: 'Listen to the room. Nothing leaves this device.',
  },
  {
    mode: 'midi',
    index: '02',
    title: 'Connect MIDI',
    detail: 'The quickest path from key to matter.',
  },
  {
    mode: 'audio',
    index: '03',
    title: 'Open audio',
    detail: 'Play a local recording through the instrument.',
  },
  {
    mode: 'silent',
    index: '04',
    title: 'Silent studio',
    detail: 'Use the computer keyboard to shape the field.',
  },
];
export function InputChooser({ onChoose }: { onChoose: (mode: InputMode) => void }) {
  return (
    <main className="chooser">
      <header>
        <p>ANOINTE / INPUT</p>
        <span>Choose how the instrument will listen</span>
      </header>
      <section className="chooser-copy">
        <h1>
          Before matter
          <br />
          <em>there is listening.</em>
        </h1>
        <p>Permission is requested only when its source is selected.</p>
      </section>
      <div className="input-options">
        {options.map((option) => (
          <button key={option.mode} onClick={() => onChoose(option.mode)}>
            <span className="option-index">{option.index}</span>
            <span className="option-copy">
              <b>{option.title}</b>
              <small>{option.detail}</small>
            </span>
            <span className="option-arrow">↗</span>
          </button>
        ))}
      </div>
      <footer>
        <span>ESC — RETURN</span>
        <span>LOCAL / OFFLINE</span>
      </footer>
    </main>
  );
}
