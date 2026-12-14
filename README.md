# ANOINTE

A browser instrument that turns musical input into a moving visual score. MIDI,
microphone, local recordings and keyboard / touch input drive held note forms,
material response and persistent trails. Audio stays on the device.

Microphone and recording analysis now estimates monophonic pitch instead of
mapping zero crossings directly to notes. A bounded FFT estimator computes
normalized lag differences, refines candidate periods and separates reliable
pitch from silence, clipping, range violations and harmonic ambiguity. A causal
spectral-flux detector + note-state hysteresis track attacks, changes and releases.

Sample-clock timestamps distinguish a frame's center from when its result becomes
available. Versioned Float64 transport uses a shared ring with overwrite guards
and dropped-frame accounting, or an equivalent message path. Complete active-note
state repairs missed visual releases after transport loss.

Reference mode generates 110 / 220 / 440 / 880 Hz controls, initially muted. Its
inspector shows measured frequency, periodicity score, timing and transport state.
No microphone permission is needed.

## Run

```sh
corepack pnpm install --frozen-lockfile
PORT=5173 corepack pnpm dev
```

## Verify and reproduce

```sh
corepack pnpm test
corepack pnpm build
corepack pnpm verify:worklet
corepack pnpm verify:analysis
corepack pnpm exec playwright install chromium webkit
corepack pnpm test:e2e
corepack pnpm benchmark:analysis --output benchmarks/new-run
```

The [retained development panel](benchmarks/analysis_v2/README.md) has 63 synthetic
scenes + 7,266 frames across three sample rates. All 2,995 accepted eligible pitch
estimates are within 50 cents; overall recall is 63.48%, including deliberate
abstentions and noise failures. The earlier false-onset result remains beside the
corrected run. Lossless archives preserve the exact JSON; `verify:analysis`
extracts them after checking both hashes. Confidence is a heuristic score, not a
calibrated probability.

Tests cover independent numerical oracles, note lifetimes, cancellation, transport
loss and the emitted worklet. Browser CI exercises real generated audio, stereo
passthrough, shared/message agreement and studio controls. Physical devices and
natural-recording quality remain unmeasured.

[Methods, timing + research sources](docs/ANALYSIS.md). Static hosts should retain
COOP/COEP headers for shared-buffer transport; the message path remains available.
