# ANOINTE

> Can you paint with all the colors of the wind?

ANOINTE is a real-time synesthetic piano instrument for the browser. A key does not request an image or trigger a finished animation. It writes itself into a living score: pitch is position, velocity is impact, holding a key lets matter bloom, chords weave luminous ligatures, fast passages leave comet trails, and the pedal allows the material to remember.

The default temperament, **Fairytale — Moss, Tin and Faraway Light**, is tender, pastoral, old, and slightly strange. Charcoal bears weight. Blush keeps warmth beneath the surface. Porcelain holds breath. Silver is caught light, never white.

## The instrument

ANOINTE keeps the real-time domains separate:

```text
AudioWorklet → lock-free feature ring → compact commands
                                        ↓
React UI      ← controls and archive    WebGL2 material field
```

- MIDI note-on and note-off take the direct path to the render command queue. Nothing delays the reflex.
- Microphone features are calculated locally in an `AudioWorklet`: envelope, onset, register energy, flux, sharpness, zero-crossing rate, and a lightweight pitch candidate.
- A `SharedArrayBuffer` circular transport is used when the document is cross-origin isolated. The fallback sends compact typed feature frames.
- A single `requestAnimationFrame` owns rendering: a ping-pong trail buffer is advected by the music's own wind (run direction, note density), then one instanced draw places every note form, and a composite pass grades everything in the fairytale gamut. The field is shallow 3D — earth voices sit near, sky voices far — and the music steers a perspective camera: melodic runs pan it, register weight tilts it, note density leans it in.
- Every sounded note owns a form. Its petal count is the pitch class, its size the velocity, its bloom the hold, its decay what the pedal permits. Repeated pitches strengthen their lineage instead of scattering duplicates.

No account is required. No sound is uploaded. No cloud inference or image-generation service is called.

## Entering

The opening is a procedural three.js meadow at dusk: flowers grow and slowly unfurl in front of a blurred, Bayer-dithered landscape under a soft CRT patina, while the wordmark writes itself in a single monoline script stroke. The same bloomed meadow persists behind the input chooser — only the camera drifts. Everything is generated at runtime, with a reduced-motion interpretation that opens the meadow instantly.

After entering, choose (keys `1`–`4` also work — each option keeps a small living emblem beside it):

- **Hear through microphone** — low-latency local analysis.
- **Connect MIDI** — the fastest and most expressive path.
- **Open audio** — listen to a recording from this device.
- **Silent studio** — play the field with `A W S E D F T G Y H U J K O L P ;`. Adjacent keys are a third apart, so any three neighbours make a triad. Touch and pointer strikes play the canvas directly: horizontal position is pitch.

The browser asks for microphone or MIDI access only after that explicit choice.

## Keyboard

Letters play notes; commands ride on Shift so the two never collide.

| Key     | Action                        |
| ------- | ----------------------------- |
| `⇧F`    | Fullscreen                    |
| `⇧H`    | Hide the interface            |
| `⇧P`    | Preserve a still              |
| `⇧C`    | Gentle clear                  |
| `⇧L`    | Hold or release the field     |
| `⇧M`    | Emphasize metal               |
| `⇧A`    | Archive locally               |
| `Space` | Pause interpretation          |
| `Esc`   | Close the temper panel / back |

## Run locally

ANOINTE uses [portless](https://github.com/vercel-labs/portless) for stable local routing.

```bash
corepack pnpm install
portless proxy start
portless anointe corepack pnpm dev
```

Open `http://anointe.localhost:1355`. For a direct development server without portless, run `PORT=5173 corepack pnpm dev` and open `http://127.0.0.1:5173`.

## Verify

```bash
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm verify:worklet
corepack pnpm exec playwright install chromium webkit
corepack pnpm test:e2e
corepack pnpm benchmark
```

The worklet check executes the emitted JavaScript and verifies channel passthrough, silence, feature values and shared-buffer publication. Browser tests run against the production preview. Microphone and physical MIDI-device behavior still depend on browser support and device permissions.

The Vite development and preview servers set COOP/COEP headers so the lock-free shared feature buffer is available. A static host should preserve those headers for the lowest-latency microphone path.

## Material grammar

The renderer organizes space as an unequal triad rather than a random field:

- **Earth** — the low register: umber and ember, grounded in the lower band.
- **Human** — the middle: blush membrane, bodily warmth.
- **Sky** — the high register: silver filament and porcelain light.

Chords are drawn as ligatures between co-sounding notes; consonant intervals stay silver, dissonant ones warm toward ember. Silence is active — it dries pigment, oxidizes silver, and lets the intervals become legible. Holding the field stops new pressure without redesigning the image, so any instant can remain a reference for physical work.

---

_I press a key and matter answers._
