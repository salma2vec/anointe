# Streaming analysis contract

ANOINTE estimates one monophonic pitch from trailing, overlapping sample windows.
Window centers and availability times are separate: a centered label cannot be
available before its last sample arrives. There is no future padding or invented
tail. Reset starts a new stream at an explicit sample origin. Callback chunk size
does not affect windows. Default hops are approximately 10 ms; window size is a
bounded power of two containing at least two periods at the configured pitch floor.

## Sources and scope

- [SwiftF0, 2025](https://arxiv.org/abs/2508.18440) and its
  [2026 streaming/range changes](https://github.com/lars76/swift-f0/blob/main/CHANGELOG.md)
  motivate explicit timing, voicing and note segmentation. ANOINTE does not run
  its neural model or claim to reproduce its accuracy or speed.
- [de Cheveigne and Kawahara, YIN, 2002](https://doi.org/10.1121/1.1458024)
  provides the normalized-difference pitch-estimation foundation. This project
  implements its own bounded overlapping-frame variant.
- [Web Audio API 1.1, September 2026 working draft](https://www.w3.org/TR/2026/WD-webaudio-1.1-20260922/)
  describes worklet rendering and the audio sample clock. It is a working draft.

Confidence scores are DSP diagnostics, not calibrated correctness probabilities.
Synthetic controls do not establish performance on real voices, instruments,
rooms or polyphonic recordings. Browser computation is measured separately from
algorithmic availability delay and physical input/output latency.

## Estimator and decisions

Each frame uses a zero-padded FFT to compute linear autocorrelation. Prefix sums
supply the two overlap energies. The squared difference at lag `tau` is divided
by the actual overlap count; its cumulative mean normalizes it. Local minima are
refined with a parabola. The first sufficiently deep minimum is the primitive
period candidate, with up to eight alternatives retained internally.

A strong above-band primitive period is rejected before an in-band subharmonic
can be selected. Silence uses AC RMS. Clipping and strong harmonic competition
produce explicit abstention states. Exact integer multiples of a clean period
are not counted as independent competing pitches. This is a heuristic decision
policy; weak fundamentals and mixtures can still be intrinsically ambiguous.

Onsets use a separate Hann spectrum with its weighted mean removed. Positive
spectral change is normalized by spectral energy. The threshold is past median
plus three median absolute deviations + 0.025. A small change requires a 6%
RMS rise; a change of at least 0.35 can pass at similar level (within 2%). Peaks
are confirmed one hop later, with a 70 ms refractory period. Initial audio has
no preceding observed context, which can create a startup candidate.

Notes require two pitched frames to start, three to change pitch and four
uncertain frames to release. A 0.7-semitone continuity band tolerates small
vibrato. Same-note onsets can retrigger after 100 ms. A sustained chirp may become
several discrete notes; this is causal hysteresis, not optimal score transcription.

## Transport and instrument

Version 2 uses Float64 payloads so long-session sample clocks retain precision.
The shared ring has 128 slots, per-slot sequence guards and explicit overrun
counts. The consumer drains every retained frame. A source reset starts a new
epoch. Held visual notes are reconciled with complete active-note state after
loss, preventing a missed release from leaving a form held indefinitely. A
message transport uses the same codec. Corrupt clocks or transitions are rejected.

Stereo playback passes through unchanged; the analyzer uses the channel mean.
Opposite-phase stereo can therefore cancel in the analysis path. Reference mode
starts muted and lets the user compare 110 / 220 / 440 / 880 Hz against measured
pitch without microphone access. File completion and cancelled asynchronous input
requests release resources. Audio remains local.

## Evidence and reproduction

[v1](../benchmarks/analysis_v1/README.md) preserves the development failure and
[v2](../benchmarks/analysis_v2/README.md) reruns the identical 63 controls after the
spectral correction. Both include all 7,266 frames, per-case CSV, source hashes,
confidence strata, note transitions and onset availability. No test outcome was
removed to improve the aggregate. The fixed panel was used to diagnose the onset
issue, so its improvement is a regression result, not held-out generalization.

The report verifier independently recomputes pitch counts, cents, denominators,
window delays and note lifetimes. Mutation controls change a metric, a clock, a
frequency and a note transition; all must be rejected. Algorithmic availability
is derived from sample indices. Node runtime includes evaluation overhead and
cannot establish a browser audio callback deadline or hardware latency.

## Archived records

The two retained result JSON files are stored as lossless gzip archives because
the repository publication connector could not complete the large raw-file
uploads. `benchmarks/analysis-archives.json` records their exact original and
compressed byte lengths + SHA256 hashes. Run
`node scripts/extract-analysis-archives.mjs` before inspecting raw records or
calling the unchanged report verifier. Fresh benchmark runs still write raw JSON.
Analysis + collector source hashes and all measured outcomes are unchanged.
