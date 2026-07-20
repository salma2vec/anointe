import { PALETTE_IDS, PALETTES, type PaletteId } from '../materials/palette';
import { useAppStore, type QualityLevel } from './store';

const Range = ({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) => (
  <label className="range-control">
    <span>{label}</span>
    <output>{step >= 1 ? value.toFixed(0) : value.toFixed(2)}</output>
    <input
      type="range"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  </label>
);

export function ControlPanel() {
  const state = useAppStore();
  const update = (key: keyof typeof state) => (value: number) => state.set({ [key]: value });
  return (
    <aside
      className={`control-panel ${state.panelOpen ? 'is-open' : ''}`}
      aria-hidden={!state.panelOpen}
    >
      <div className="panel-heading">
        <div>
          <span>Matter / Composition</span>
          <h2>Instrument temper</h2>
        </div>
        <button onClick={() => state.set({ panelOpen: false })} aria-label="Close controls">
          ×
        </button>
      </div>
      <div className="control-scroll">
        <section>
          <h3>Response</h3>
          <Range label="Input gain" value={state.gain} onChange={update('gain')} min={0} max={2} />
          <Range label="Sensitivity" value={state.sensitivity} onChange={update('sensitivity')} />
          <Range label="Visual restraint" value={state.restraint} onChange={update('restraint')} />
          <Range
            label="Negative space"
            value={state.negativeSpace}
            onChange={update('negativeSpace')}
            min={0.2}
            max={0.6}
          />
        </section>
        <section>
          <h3>Matter</h3>
          <label className="select-control">
            <span>Ink palette</span>
            <select
              value={state.palette}
              onChange={(event) => state.set({ palette: event.target.value as PaletteId })}
            >
              {PALETTE_IDS.map((id) => (
                <option key={id} value={id}>
                  {PALETTES[id].label}
                </option>
              ))}
            </select>
          </label>
          <Range label="Metal presence" value={state.metal} onChange={update('metal')} />
          <Range label="Blush warmth" value={state.blush} onChange={update('blush')} />
          <Range label="Charcoal weight" value={state.charcoal} onChange={update('charcoal')} />
          <Range
            label="Porcelain presence"
            value={state.porcelain}
            onChange={update('porcelain')}
          />
        </section>
        <section>
          <h3>Composition</h3>
          <Range label="Earth ↔ sky" value={state.earthSky} onChange={update('earthSky')} />
          <Range label="Pedal memory" value={state.pedalMemory} onChange={update('pedalMemory')} />
          <Range label="Living mutation" value={state.mutation} onChange={update('mutation')} />
        </section>
        <section>
          <h3>Performance</h3>
          <label className="select-control">
            <span>Quality</span>
            <select
              value={state.quality}
              onChange={(event) => state.set({ quality: event.target.value as QualityLevel })}
            >
              <option value="auto">Auto</option>
              <option value="exhibition">Exhibition</option>
              <option value="high">High</option>
              <option value="balanced">Balanced</option>
              <option value="low">Low</option>
            </select>
          </label>
          <Range
            label="Deterministic seed"
            value={state.seed}
            onChange={update('seed')}
            min={1}
            max={9999}
            step={1}
          />
          <p className="panel-note">
            Silence is active — it dries the pigment and lets the intervals become legible.
          </p>
        </section>
      </div>
    </aside>
  );
}
