# Analysis panel v2 / corrected spectral preprocessing

The same 63 deterministic development scenes + seeds as v1, with 7,266 frames.
The correction uses the Hann-weighted mean for the onset spectrum and requires
a material level rise for small spectral changes. Strong spectral changes can
still mark a new pitch at similar level. Falling tails cannot start a new attack.

| Control | Eligible voiced frames | Accepted + correct within 50 cents | Pitch recall |
| --- | ---: | ---: | ---: |
| Clean sinusoid | 768 | 768 | 100% |
| Missing fundamental (harmonics 2 + 3) | 768 | 768 | 100% |
| 10 dB additive Gaussian noise | 768 | 325 | 42.3% |
| Weak fundamental + strong octave | 768 | 0 | 0% (ambiguous) |
| Known dropout | 636 | 636 | 100% |
| Pitch step | 242 | 242 | 100% |
| Chirp | 256 | 256 | 100% |
| Clipping | 256 | 0 | 0% (clipped) |
| Above configured range | 256 | 0 | 0% (outside range) |

All 2,995 accepted eligible estimates are correct within 50 cents. Overall pitch
recall is 63.48%; the full-window zero-crossing baseline is retained for comparison.
There are no accepted pitches in 1,918 eligible unvoiced frames. Transition windows
are explicitly excluded from pitch scoring; their raw results remain in the archive.
The confidence score is not a correctness probability.

Onset predictions fall from 138 to 85 while retaining 66 / 69 true matches within
50 ms. Observed precision is 77.65%, recall 95.65%. Availability delay and label
error are separate. Nine clean-tone cases now produce one attack + one release
each. Noise and other difficult scenes still produce false or missed onsets.

These are synthetic development controls. They do not establish natural-audio
quality, a hard realtime deadline, physical microphone latency or model superiority.
The source hashes identify the exact executed files; two DSP files differ from
the base commit recorded during this run.

Reproduce with `corepack pnpm benchmark:analysis --output benchmarks/new-run`, then
`node scripts/verify-analysis-report.mjs benchmarks/new-run --self-test` and
`node scripts/summarize-analysis-panel.mjs benchmarks/new-run`. Optional figure:
`python scripts/plot-analysis-panel.py benchmarks/new-run` (matplotlib + NumPy).

## Exact archive extraction

Run `node scripts/extract-analysis-archives.mjs` from the repository root. It
checks compressed and recovered SHA256 hashes + byte lengths, then restores
ignored `results.json` files for the existing verifier. Existing results with a
different hash are rejected. No frames or precision are removed by compression.
