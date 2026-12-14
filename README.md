# ANOINTE

ANOINTE is a browser instrument that turns musical input into a moving visual score. Pitch controls position, pitch class sets a form's petal count, velocity sets its size, held notes bloom and the pedal extends their decay.

Play through MIDI, microphone, a local audio recording or the silent keyboard / touch studio. Audio features are calculated locally in an AudioWorklet. A compact command queue drives the WebGL2 renderer, which combines instanced note forms with a persistent trail buffer. MIDI events take the direct path to that queue.

The shared feature ring uses SharedArrayBuffer when cross-origin isolation is available, with a message transport fallback. Palette, motion and material controls change the instrument's response. Stills can be kept in a local archive. Audio processing stays on the device; no account is required.

## Run

```bash
corepack pnpm install
PORT=5173 corepack pnpm dev
```

Open <http://127.0.0.1:5173>. Optional [portless routing](https://github.com/vercel-labs/portless) provides a stable local hostname.

## Verify

```bash
corepack pnpm test
corepack pnpm build
corepack pnpm verify:worklet
corepack pnpm exec playwright install chromium webkit
corepack pnpm test:e2e
```

The [verified CI run](https://github.com/salma2vec/anointe/actions/runs/49379409369) passed 11 unit tests, production build and emitted-worklet checks for stereo passthrough, silence, RMS and shared transport. Browser smoke tests passed 10 cases across desktop Chromium and iPhone-emulated WebKit, with two intentional desktop skips for mobile-only cases.

These checks cover the tested studio controls and transport behavior. Physical microphone / MIDI devices and subjective rendering quality need device testing. Development and preview servers set COOP/COEP headers; a static host should preserve them for shared-buffer transport.
