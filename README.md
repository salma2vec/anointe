# ANOINTE

> Can you paint with all the colors of the wind?

ANOINTE is a real-time synesthetic piano instrument for the browser. A key does not request an image or trigger a finished animation. It applies pressure to a living field. Bass gathers as earth, harmony folds into a body, melody pulls a stem toward the air, and pedal allows the material to remember.

The default temperament, **Fairytale — Moss, Tin and Faraway Light**, is tender, pastoral, old, and slightly strange. Charcoal bears weight. Blush keeps warmth beneath the surface. Porcelain holds breath. Silver is caught light, never white.

## The instrument

ANOINTE keeps four real-time domains separate:

```text
AudioWorklet → lock-free feature ring → interpretation → compact commands
                                                        ↓
React UI       ← controls and archive          WebGL2 material field
```

- MIDI note-on takes the direct path to the render command queue. Voice and phrase interpretation may refine growth later, but never delays the reflex.
- Microphone features are calculated locally in an `AudioWorklet`: envelope, onset, register energy, flux, sharpness, zero-crossing rate, and a lightweight pitch candidate.
- A `SharedArrayBuffer` circular transport is used when the document is cross-origin isolated. The fallback sends compact typed feature frames.
- A single `requestAnimationFrame` owns rendering. Living forms advance through a bounded fixed-step simulation; visual interpolation remains variable-step.
- The field is a WebGL2 shader composition with a persistent lineage pool. Repeated notes strengthen existing matter before a new seed is permitted.

No account is required. No sound is uploaded. No cloud inference or image-generation service is called.

## Entering

The opening is an original, procedural wind-listening figure drawn from pixel masses, ASCII streamlines, moving glyph leaves, temporal grain, and cursor-gathered silver. It is generated at runtime and has a reduced-motion interpretation.

After entering, choose:

- **Hear through microphone** — low-latency local analysis.
- **Connect MIDI** — the fastest and most expressive path.
- **Open audio** — listen to a recording from this device.
- **Silent studio** — play the field with `A W S E D F T G Y H U J K O L P ;`.

The browser asks for microphone or MIDI access only after that explicit choice.

## Keyboard

| Key     | Action                                         |
| ------- | ---------------------------------------------- |
| `F`     | Fullscreen                                     |
| `H`     | Hide the interface                             |
| `P`     | Preserve a still                               |
| `Space` | Pause interpretation                           |
| `C`     | Gentle clear                                   |
| `L`     | Hold or release the field                      |
| `M`     | Emphasize metal                                |
| `A`     | Archive locally when not used as a studio note |

## Run locally

ANOINTE uses [portless](https://github.com/vercel-labs/portless) for stable local routing.

```bash
corepack pnpm install
portless proxy start
portless anointe corepack pnpm dev
```

Open `http://anointe.localhost:1355`.

## Verify

```bash
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:e2e
corepack pnpm build
corepack pnpm benchmark
```

The Vite development and preview servers set COOP/COEP headers so the lock-free shared feature buffer is available. A static host should preserve those headers for the lowest-latency microphone path.

## Material grammar

The renderer organizes space as an unequal triad rather than a random field:

- **Earth** — basin, charcoal, root, sediment, hammered plate.
- **Human** — blush membrane, porcelain chamber, bodily fold.
- **Sky** — silver filament, stem, aperture, distal bloom.

Silence is active. It dries pigment, oxidizes silver, and lets the intervals become legible. Holding the field stops new pressure without redesigning the image, so any instant can remain a reference for physical work.

---

_I press a key and matter answers._
