# Analysis panel v1 / retained development result

63 deterministic scenes at 16, 44.1 + 48 kHz; 7,266 frames. The protocol records
all seeds, sample-clock rules, source hashes and the executed base commit.

This panel revealed repeated false attacks on low steady tones at 48 kHz. The
rectangular-window mean was being subtracted before a Hann spectrum, introducing
phase-dependent low-frequency leakage. The permissive onset gate also accepted
small spectral fluctuations without a material energy rise.

There were 138 predicted onsets, 66 matches to 69 known onsets within 50 ms.
The same controls are repeated in [v2](../analysis_v2/README.md) after the fix.
These are development controls, not an independently held-out generalization claim.

Pitch results are unchanged by that spectral/onset correction. Across 4,718
eligible voiced frames, 2,995 estimates were accepted and all were within 50 cents.
1,918 eligible unvoiced frames produced no accepted pitch. The low overall recall
includes deliberate abstentions for clipping, weak-fundamental conflicts and
above-range tones, plus missed estimates under 10 dB noise.

`results.json.gz` losslessly preserves every original frame and note event; `cases.csv` lists all cases.
`summary.json` includes confidence strata and timing. `preview.svg` visualizes
selected comparisons without hiding the complete records. `protocol.json`
distinguishes the base commit from any differing executed file hashes.

## Exact archive extraction

Run `node scripts/extract-analysis-archives.mjs` from the repository root. It
checks compressed and recovered SHA256 hashes + byte lengths, then restores
ignored `results.json` files for the existing verifier. Existing results with a
different hash are rejected. No frames or precision are removed by compression.
