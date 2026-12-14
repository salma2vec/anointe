import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { verifyReport } from './verify-analysis-report.mjs';

const directory = process.argv[2];
if (!directory || process.argv.length !== 3) throw new Error('Usage: node scripts/summarize-analysis-panel.mjs DIRECTORY');
if (existsSync(join(directory, 'summary.json'))) throw new Error('Summary already exists');
const report = JSON.parse(readFileSync(join(directory, 'results.json'), 'utf8'));
verifyReport(report);
const combine = (cases, key) => {
  const sum = (field) => cases.reduce((total, item) => total + item[key][field], 0);
  const correct = sum('correct'), accepted = sum('accepted'), voiced = sum('voiced'), unvoiced = sum('unvoiced');
  return { voiced, unvoiced, accepted, correct, excludedTransitions: sum('excludedTransitions'), falseVoiced: sum('falseVoiced'), octaveErrors: sum('octaveErrors'), precision: accepted ? correct / accepted : null, recall: voiced ? correct / voiced : null, f1: voiced + accepted ? 2 * correct / (voiced + accepted) : null };
};
const groups = [...new Set(report.cases.map((item) => item.spec.kind))].map((kind) => {
  const cases = report.cases.filter((item) => item.spec.kind === kind);
  const statuses = {};
  for (const item of cases) for (const frame of item.frames) statuses[frame.status] = (statuses[frame.status] ?? 0) + 1;
  return { kind, cases: cases.length, pitch: combine(cases, 'pitch'), zeroCrossing: combine(cases, 'zeroCrossing'), statuses };
});
const bins = [[0, .6], [.6, .8], [.8, .9], [.9, .95], [.95, 1.000001]].map(([lower, upper]) => {
  const rows = report.cases.flatMap((item) => item.frames).filter((row) => row.eligibility !== 'transition' && row.frequency !== null && row.confidence >= lower && row.confidence < upper);
  const correct = rows.filter((row) => row.correct).length;
  return { lower, upper: Math.min(1, upper), accepted: rows.length, correct, observedCorrectFraction: rows.length ? correct / rows.length : null };
});
const onsetMatches = report.cases.flatMap((item) => item.onsets.matches);
const predicted = report.cases.reduce((sum, item) => sum + item.onsets.predictedCount, 0), truth = report.cases.reduce((sum, item) => sum + item.onsets.truthCount, 0);
const summary = { schemaVersion: 1, cases: report.cases.length, frames: report.cases.reduce((sum, item) => sum + item.frames.length, 0), sampleRates: [...new Set(report.cases.map((item) => item.spec.sampleRate))], overall: combine(report.cases, 'pitch'), zeroCrossing: combine(report.cases, 'zeroCrossing'), groups, confidenceStrata: bins, onsets: { truth, predicted, matched: onsetMatches.length, precision: predicted ? onsetMatches.length / predicted : null, recall: truth ? onsetMatches.length / truth : null, delayMs: onsetMatches.map((match) => match.delayMs), labelErrorMs: onsetMatches.map((match) => match.errorMs) }, limits: ['Synthetic controls only; no natural recording or microphone/MIDI hardware benchmark.', 'Confidence is a heuristic score, not a calibrated probability.', 'Clipping, weak fundamental conflicts and above-range tones deliberately produce abstention; every case remains in the records.', 'Timing is Node analysis + evaluation time and sample-clock availability, not real audio device latency.'] };
writeFileSync(join(directory, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
const columns = ['id', 'sample_rate', 'kind', 'voiced', 'accepted', 'correct', 'precision', 'recall', 'f1', 'baseline_f1', 'false_voiced', 'runtime_ms'];
const csv = report.cases.map((item) => [item.spec.id, item.spec.sampleRate, item.spec.kind, item.pitch.voiced, item.pitch.accepted, item.pitch.correct, item.pitch.precision, item.pitch.recall, item.pitch.f1, item.zeroCrossing.f1, item.pitch.falseVoiced, item.runtimeMs].map((value) => value ?? '').join(','));
writeFileSync(join(directory, 'cases.csv'), columns.join(',') + '\n' + csv.join('\n') + '\n');
console.log(JSON.stringify({ cases: summary.cases, frames: summary.frames, pitch: summary.overall, onsets: { truth, predicted, matched: onsetMatches.length } }));
