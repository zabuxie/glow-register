// A second measurement for the supplied art only. Does not import the checker,
// use the manifest, or derive tolerances from either of the PNGs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
import { image, root, run, isolated } from './mcp.mjs';

const bundle = join(root, 'evidence/probe.receipt.json');
const receipt = await isolated(dir => run(dir, 'cli',
  ['receipt', 'verify', bundle, '--pack', image]));
assert.equal(receipt.ok, true);
assert.equal(receipt.integrity, 'record-and-replay');
const row = 5;
const columns = [4, 9, 18, 23, 32, 37];
const target = [255, 0, 255, 255, 0, 255];

function read(name) {
  const png = PNG.sync.read(readFileSync(join(root, 'fixtures', name, 'glow.png')));
  assert.deepEqual([png.width, png.height], [42, 12]);
  const a = [...png.data].filter((_, i) => i % 4 === 3);
  const samples = columns.map(x => a[row * png.width + x]);
  const wrong = columns.filter((_, i) => samples[i] !== target[i]);
  return { samples, wrong, litPixels: a.filter(v => v > 0).length };
}

const swapped = read('swapped'), fixed = read('fixed');
assert.equal(swapped.litPixels, 16);
assert.equal(fixed.litPixels, 16);
assert.deepEqual(swapped.wrong, [4, 9, 32, 37]);
assert.deepEqual(fixed.wrong, []);
// A valid retrieval cannot make a false assertion about the swapped PNG true.
const falseClaim = 'All six socket samples in swapped match the brief';
const claimHolds = swapped.wrong.length === 0;
assert.equal(claimHolds, false);
console.log(JSON.stringify({ receiptId: receipt.receiptId, lookupVerified: receipt.ok,
  row, columns, target, swapped, fixed, falseClaim, claimHolds }, null, 2));
