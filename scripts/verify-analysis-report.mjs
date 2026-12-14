import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const close = (a, b, label) => {
  if (a === null || b === null) assert.equal(a, b, label);
  else assert.ok(Number.isFinite(a) && Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b)), `${label}: ${a} != ${b}`);
};
export function verifyReport(report) {
  assert.equal(report.schemaVersion, 1); assert.equal(report.cases.length, 63);
  assert.equal(new Set(report.cases.map((item) => item.spec.id)).size, 63);
  for (const item of report.cases) {
    assert.ok(item.runtimeMs >= 0 && Number.isFinite(item.runtimeMs));
    for (const baseline of [false, true]) {
      let voiced = 0, unvoiced = 0, accepted = 0, correct = 0, falseVoiced = 0, octaveErrors = 0, excludedTransitions = 0;
      const absolute = [];
      let prior = -Infinity;
      for (const row of item.frames) {
        assert.ok(Number.isFinite(row.availableTime) && row.availableTime > prior); prior = row.availableTime;
        assert.ok(row.availableTime >= row.centerTime);
        close(row.availableTime - row.centerTime, (item.config.windowSize + 1) / (2 * item.spec.sampleRate), 'sample window delay');
        const frequency = baseline ? row.baselineFrequency : row.frequency;
        const cents = frequency !== null && row.truth > 0 ? 1200 * Math.log2(frequency / row.truth) : null;
        close(baseline ? row.baselineCents : row.cents, cents, 'cents');
        if (!baseline) assert.equal(row.correct, row.eligibility === 'voiced' && cents !== null && Math.abs(cents) <= 50);
        if (row.eligibility === 'transition') { excludedTransitions += 1; continue; }
        assert.ok(row.eligibility === 'voiced' || row.eligibility === 'unvoiced');
        if (row.eligibility === 'voiced') voiced += 1; else unvoiced += 1;
        if (frequency === null) continue;
        assert.ok(frequency > 0 && Number.isFinite(frequency)); accepted += 1;
        if (row.eligibility === 'unvoiced') falseVoiced += 1;
        else if (cents !== null) {
          absolute.push(Math.abs(cents)); if (Math.abs(cents) <= 50) correct += 1;
          if (Math.abs(Math.abs(cents) - 1200) <= 50) octaveErrors += 1;
        }
      }
      const metrics = baseline ? item.zeroCrossing : item.pitch;
      for (const [key, value] of Object.entries({ voiced, unvoiced, accepted, correct, falseVoiced, octaveErrors, excludedTransitions })) assert.equal(metrics[key], value, `${item.spec.id} ${key}`);
      close(metrics.precision, accepted ? correct / accepted : null, 'precision');
      close(metrics.recall, voiced ? correct / voiced : null, 'recall');
      close(metrics.f1, voiced + accepted ? 2 * correct / (voiced + accepted) : null, 'f1');
      close(metrics.falseVoicedRate, unvoiced ? falseVoiced / unvoiced : null, 'false voiced rate');
      absolute.sort((a, b) => a - b); const mid = Math.floor(absolute.length / 2);
      close(metrics.medianAbsoluteCents, absolute.length ? absolute.length % 2 ? absolute[mid] : (absolute[mid - 1] + absolute[mid]) / 2 : null, 'median cents');
    }
    assert.equal(item.onsets.predictedCount, item.frames.filter((row) => row.onsetTime !== null).length);
    assert.equal(item.onsets.matchedCount, item.onsets.matches.length);
    assert.equal(new Set(item.onsets.matches.map((match) => match.truth)).size, item.onsets.matches.length);
    for (const match of item.onsets.matches) {
      close(match.errorMs, (match.estimate - match.truth) * 1000, 'onset label error');
      close(match.delayMs, (match.available - match.truth) * 1000, 'onset delay');
      assert.ok(Math.abs(match.errorMs) <= 50 + 1e-9); assert.ok(match.delayMs >= 0);
    }
    const active = new Map();
    for (const event of item.events) {
      assert.ok(event.availableTime >= event.eventTime);
      if (event.kind === 'on') { assert.equal(active.size, 0); active.set(event.id, event.note); }
      else { assert.equal(active.get(event.id), event.note); active.delete(event.id); }
    }
    assert.equal(active.size, 0, 'complete scene must release its note');
  }
  return { cases: report.cases.length, frames: report.cases.reduce((sum, item) => sum + item.frames.length, 0) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length < 1 || args.length > 2 || (args[1] && args[1] !== '--self-test')) throw new Error('Usage: node scripts/verify-analysis-report.mjs DIRECTORY [--self-test]');
  const report = JSON.parse(readFileSync(join(args[0], 'results.json'), 'utf8'));
  const result = verifyReport(report);
  if (args[1]) {
    for (const mutate of [
      (copy) => { copy.cases[0].pitch.correct += 1; },
      (copy) => { copy.cases[0].frames[0].availableTime += 1; },
      (copy) => { const row = copy.cases[0].frames.find((frame) => frame.frequency); row.frequency *= 2; },
      (copy) => { copy.cases[0].events[0].kind = 'off'; },
    ]) { const copy = structuredClone(report); mutate(copy); assert.throws(() => verifyReport(copy)); }
    result.rejectedMutations = 4;
  }
  console.log(JSON.stringify({ verified: true, ...result }));
}
