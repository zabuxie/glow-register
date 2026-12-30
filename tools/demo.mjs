import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cases } from './fixtures.mjs';
import { load } from '../src/input.mjs';
import { inspect } from '../src/check.mjs';

const root = join(import.meta.dirname, '..');
const evidence = JSON.parse(readFileSync(join(root, 'evidence/session.json'))).searches;
const seen = new Set();
for (const name of cases) {
  const result = inspect(load(join(root, 'fixtures', name)));
  assert.equal(result.ok, name === 'fixed');
  console.log('\n' + name.toUpperCase(), result.ok ? 'PASS' : 'REVIEW',
    '•', result.counts.pairedPixels, 'paired pixels •', result.counts.probesRead, 'probes read');
  for (const { code, ...data } of result.findings) console.log(' ', code, JSON.stringify(data));
  if (result.skipped.length) console.log(' ', result.skipped.length, 'dependent checks skipped');
  for (const { code, query } of result.lookups) {
    seen.add(code);
    const saved = evidence[code];
    assert.equal(saved.query, query);
    console.log('  Guide:', saved.source, '• saved lookup', saved.receiptId);
  }
}
assert.deepEqual(seen, new Set(Object.keys(evidence)));
console.log('\nThese references are recorded lookups. Run npm run smoke for fresh MCP and CLI checks.');
