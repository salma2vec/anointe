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
