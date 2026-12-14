import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(readFileSync('benchmarks/analysis-archives.json', 'utf8'));
assert.equal(manifest.schemaVersion, 1);
assert.equal(manifest.archives.length, 2);
const outputs = new Set();
for (const record of manifest.archives) {
  assert.match(record.archive, /^benchmarks\/analysis_v[12]\/results\.json\.gz$/);
  assert.equal(record.output, record.archive.slice(0, -3));
  assert.ok(!outputs.has(record.output)); outputs.add(record.output);
  assert.ok(Number.isSafeInteger(record.rawBytes) && record.rawBytes > 0 && record.rawBytes < 8 * 1024 * 1024);
  const compressed = readFileSync(record.archive);
  assert.equal(compressed.length, record.compressedBytes);
  assert.equal(digest(compressed), record.compressedSha256, 'compressed archive hash mismatch');
  const raw = gunzipSync(compressed, { maxOutputLength: record.rawBytes });
  assert.equal(raw.length, record.rawBytes);
  assert.equal(digest(raw), record.rawSha256, 'recovered JSON hash mismatch');
  if (existsSync(record.output)) {
    const existing = readFileSync(record.output);
    assert.equal(existing.length, record.rawBytes);
    assert.equal(digest(existing), record.rawSha256, 'existing JSON differs; refusing overwrite');
  } else {
    const temporary = `${record.output}.extract-${process.pid}`;
    writeFileSync(temporary, raw, { flag: 'wx' }); renameSync(temporary, record.output);
  }
}
console.log(JSON.stringify({ extractedAndVerified: outputs.size, exactOriginalBytes: true }));
