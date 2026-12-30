import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, intersection } from '../src/check.mjs';
import { make } from '../tools/fixtures.mjs';

const findings = (data, code) => inspect(data).findings.filter(f => f.code === code);

test('half-open intersection agrees with enumerated pixel sets on a 4 × 4 grid', () => {
  const all = [];
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    for (let w = 1; w <= 4 - x; w++) for (let h = 1; h <= 4 - y; h++) {
      all.push([x, y, w, h]);
    }
  }
  function pixels([x, y, w, h]) {
    const result = new Set();
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) result.add(j * 4 + i);
    return result;
  }
  assert.equal(all.length, 100);
  for (const a of all) for (const b of all) {
    const actual = intersection(a, b);
    const bp = pixels(b);
    const common = new Set([...pixels(a)].filter(x => bp.has(x)));
    assert.deepEqual(actual ? pixels(actual) : new Set(), common);
  }
});

test('one column in common is ten pixels and blocks affected reads', () => {
  const input = make('fixed');
  for (const k of ['paint', 'glow']) input.manifest[k].frames[1].rect[0] = 12;
  const answer = inspect(input);
  assert.deepEqual(findings(input, 'COLLISION').map(f => f.pixels), [10, 10]);
  assert.equal(answer.counts.pairedPixels, 120);
  assert.equal(answer.counts.probesRead, 2);
  assert.ok(answer.skipped.some(s => s.id === 'both' && s.code === 'PROBE'));
});

test('right edge is legal content but has no space for an external ring', () => {
  const input = make('fixed');
  input.manifest.glow.frames[2].rect[0] = 30;
  assert.equal(findings(input, 'WINDOW').length, 0);
  assert.equal(findings(input, 'GUTTER')[0].issue, 'sheet margin');
  input.manifest.glow.frames[2].rect[0]++;
  assert.equal(findings(input, 'WINDOW').length, 1);
});

test('negative origin and bottom overflow fail before sampling', () => {
  const input = make('fixed');
  input.manifest.paint.frames[0].rect[0] = -1;
  input.manifest.glow.frames[1].rect[1] = 3;
  assert.equal(findings(input, 'WINDOW').length, 2);
  assert.equal(inspect(input).counts.pairedPixels, 120);
});

test('one pixel of gap fails independent rings while two pixels suffice', () => {
  const input = make('fixed');
  assert.equal(findings(input, 'GUTTER').length, 0);
  input.manifest.paint.frames[0].rect[0] = 2;
  assert.deepEqual(findings(input, 'GUTTER')[0].conflict, [14, 0, 1, 12]);
  assert.equal(findings(input, 'COLLISION').length, 0);
});

test('all sides, corners and hidden RGB values matter to exact extrusion', () => {
  const input = make('fixed');
  for (const [x, y] of [[0, 0], [13, 0], [0, 11], [13, 11], [5, 0], [0, 4], [13, 4], [5, 11]]) {
    input.glow.data[4 * (y * 42 + x)] = 1;
  }
  assert.equal(findings(input, 'EXTRUDE')[0].count, 8);
  input.manifest.border = 0;
  assert.ok(inspect(input).ok);
});

test('two-pixel border checks the outer ring as well as the first', () => {
  const input = make('fixed');
  const m = input.manifest;
  m.border = 2;
  for (const layer of ['paint', 'glow']) {
    input[layer].data.fill(0);
    for (const f of m[layer].frames) f.rect = [f.rect[0] + 1, 2, 10, 8];
  }
  for (const sample of m.probes) sample[3] = 0;
  assert.ok(inspect(input).ok);
  input.paint.data[3] = 100;
  assert.deepEqual(findings(input, 'EXTRUDE')[0].first.copyFrom, [2, 2]);
});

test('pose order in the frame table is immaterial', () => {
  const input = make('fixed');
  input.manifest.glow.frames.reverse();
  assert.ok(inspect(input).ok);
});

test('same rectangles with different actual PNG sizes invalidate sampling', () => {
  const input = make('fixed');
  input.glow.height++;
  input.glow.data = Buffer.concat([input.glow.data, Buffer.alloc(42 * 4)]);
  assert.equal(inspect(input).counts.pairedPixels, 0);
  assert.deepEqual(findings(input, 'REGISTRATION')[0].glowSize, [42, 13]);
});

test('different trims with compensated local pivots still break shared registration', () => {
  const input = make('fixed');
  const frame = input.manifest.glow.frames[0];
  frame.trim[0]++;
  frame.pivot[0]--;
  assert.equal(findings(input, 'ORIGIN').length, 0);
  assert.equal(findings(input, 'REGISTRATION').length, 1);
  assert.equal(inspect(input).counts.probesRead, 4);
});

test('source anchor accepts a negative local pivot when declared', () => {
  const input = make('fixed');
  input.manifest.anchor = [1, 2];
  for (const k of ['paint', 'glow']) for (const f of input.manifest[k].frames) f.pivot = [-1, -1];
  assert.ok(inspect(input).ok);
  input.manifest.paint.frames[1].pivot = [0, -1];
  assert.deepEqual(findings(input, 'ORIGIN')[0].actual, [2, 2]);
});

test('equal loop duration does not hide unequal holds', () => {
  const [clock] = findings(make('drift'), 'CLOCK');
  assert.equal(clock.expectedTotalMs, 300);
  assert.equal(clock.actualTotalMs, 300);
  assert.deepEqual(clock.actual, ['port', 100]);
  assert.deepEqual(clock.expected, ['port', 80]);
});

test('repeated visits, missing visits and order changes are distinct', () => {
  const input = make('fixed');
  const m = input.manifest;
  for (const clip of [m.cues, m.paint.clip, m.glow.clip]) clip.push(['port', 15]);
  assert.ok(inspect(input).ok);
  m.paint.clip.pop();
  const [clock] = findings(input, 'CLOCK');
  assert.equal(clock.startMs, 300);
  assert.equal(clock.actual, null);
  m.glow.clip.reverse();
  assert.equal(findings(input, 'CLOCK').length, 2);
});

test('partial alpha is compared by value, not presence', () => {
  const input = make('fixed');
  const i = (5 * 42 + 5) * 4 + 3;
  input.paint.data[i] = 64;
  input.glow.data[i] = 64;
  assert.ok(inspect(input).ok);
  input.glow.data[i]++;
  assert.equal(findings(input, 'COVERAGE')[0].first.glow, 65);
});

test('probes accept both endpoints and reject one step outside', () => {
  const input = make('fixed');
  const i = (5 * 42 + 4) * 4 + 3;
  const j = (5 * 42 + 9) * 4 + 3;
  input.glow.data[i] = 240;
  input.glow.data[j] = 8;
  assert.ok(inspect(input).ok);
  input.glow.data[i]--;
  input.glow.data[j]++;
  assert.equal(findings(input, 'PROBE').length, 2);
});

test('a dark probe outside the crop is an error, not a fabricated zero', () => {
  const input = make('fixed');
  input.manifest.probes[1][1] = 0;
  assert.equal(inspect(input).counts.probesOutside, 1);
  assert.equal(findings(input, 'PROBE')[0].issue, 'outside crop');
});

test('mask alterations between probes can legitimately escape this limited contract', () => {
  const input = make('fixed');
  input.glow.data[(5 * 42 + 5) * 4 + 3] = 0;
  assert.ok(inspect(input).ok);
});
