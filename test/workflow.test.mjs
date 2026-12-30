import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inspect } from '../src/check.mjs';
import { decode, load, validate } from '../src/input.mjs';
import { questions } from '../src/questions.mjs';
import { cases, make, generate } from '../tools/fixtures.mjs';
import { digest, image, isolated, json, pin, root } from '../tools/mcp.mjs';

const folder = name => join(root, 'fixtures', name);
const output = name => inspect(load(folder(name)));
const file = (name, part) => readFileSync(join(folder(name), part));

test('swapped and fixed differ only in the glow PNG', () => {
  for (const part of ['manifest.json', 'paint.png']) {
    assert.deepEqual(file('swapped', part), file('fixed', part));
  }
  assert.notDeepEqual(file('swapped', 'glow.png'), file('fixed', 'glow.png'));
  const swapped = output('swapped');
  assert.deepEqual(swapped.findings.map(f => [f.code, f.at, f.actual]), [
    ['PROBE', [4, 5], 0], ['PROBE', [9, 5], 255],
    ['PROBE', [32, 5], 255], ['PROBE', [37, 5], 0]
  ]);
  assert.deepEqual(swapped.skipped, []);
  assert.equal(output('fixed').ok, true);
  assert.deepEqual(output('fixed').counts, { pairedPixels: 360, probesRead: 6, probesOutside: 0 });
});

test('layout, drift and ink localize faults and report skipped checks', () => {
  const expected = {
    layout: [['WINDOW', 'COLLISION', 'GUTTER', 'REGISTRATION'], 11],
    drift: [['CLOCK', 'ORIGIN', 'REGISTRATION'], 4], ink: [['EXTRUDE', 'COVERAGE'], 0]
  };
  for (const [name, [codes, skipped]] of Object.entries(expected)) {
    const answer = output(name);
    assert.equal(answer.ok, false);
    assert.deepEqual(answer.lookups.map(q => q.code), codes);
    assert.equal(answer.skipped.length, skipped);
  }
  const [corner, halo] = output('ink').findings;
  assert.deepEqual(corner.first.at, [41, 11]);
  assert.deepEqual(halo.first, { at: [20, 2], paint: 0, glow: 96 });
});

test('regenerating fixtures reproduces all manifests and decoded image bytes', async () => {
  await isolated(dir => {
    generate(dir);
    for (const name of cases) {
      const original = load(folder(name)), rebuilt = load(join(dir, name));
      assert.deepEqual(original.manifest, rebuilt.manifest);
      for (const layer of ['paint', 'glow']) {
        assert.deepEqual(original[layer].data, rebuilt[layer].data);
      }
    }
  });
});

test('all nine rules are exercised, with distinct hit IDs, matching pins and caller redaction', () => {
  const records = json(join(root, 'evidence/session.json')).searches;
  const codes = new Set(cases.flatMap(name => output(name).lookups.map(q => q.code)));
  assert.deepEqual(codes, new Set(Object.keys(questions)));
  assert.equal(new Set(Object.values(records).map(r => r.objectId)).size, codes.size);
  assert.equal(digest(image), pin.sha256);
  for (const code of codes) {
    const base = join(root, 'evidence', code.toLowerCase());
    const file = base + '.receipt.json';
    const bundle = json(file);
    const { receipt } = bundle;
    assert.equal(records[code].receiptId, receipt.receiptId);
    assert.equal(receipt.query, questions[code]);
    assert.equal(receipt.queryResult.hits[0].objectId, records[code].objectId);
    assert.equal(receipt.stateRoot, pin.stateRoot);
    assert.ok(!Object.hasOwn(receipt, 'caller') && !Object.hasOwn(receipt, 'recordDigest'));
    assert.deepEqual(bundle.redacted, { caller: true });
    assert.equal(json(base + '.cite.json').bundleSha256, 'sha256-' + digest(file));
    assert.equal(json(base + '.verify.json').receiptId, receipt.receiptId);
  }
});

test('invalid input fails before inspection', () => {
  for (const change of [
    m => { m.format = 'other'; }, m => { m.paint.frames[1].id = 'port'; },
    m => { m.cues[1][1] = 0; }, m => { m.paint.frames[0].rect[2] = -1; },
    m => { m.glow.frames[0].rect[0] = 0.5; }, m => { m.paint.frames[1].rotated = true; },
    m => { m.glow.clip[0][0] = 'lost'; }, m => { m.probes[0][4] = 239; },
    m => { m.probes.splice(0, 2); }, m => { m.probes[1][1] = 17; },
    m => { m.paint.frames[0].trim[0] = 8; }, m => { m.border = 17; },
    m => { m.anchor = null; }, m => { delete m.paint; }
  ]) {
    const m = make('fixed').manifest;
    change(m);
    assert.throws(() => validate(m), /Invalid input/);
  }
});

test('incomplete, interlaced, oversized and damaged PNGs are refused', () => {
  const bytes = file('fixed', 'glow.png');
  assert.throws(() => decode(bytes.subarray(0, -1)));
  for (const change of [
    b => b.writeUInt32BE(2049, 16), b => { b[28] = 1; }, b => { b[25] = 2; },
    b => { b[b.indexOf('IDAT') + 5] ^= 1; }
  ]) {
    const bad = Buffer.from(bytes);
    change(bad);
    assert.throws(() => decode(bad));
  }
});

function cli(name, ...args) {
  return spawnSync(process.execPath, [join(root, 'src/cli.mjs'), folder(name), ...args],
    { encoding: 'utf8', timeout: 30000 });
}

test('command exits 0 for clean, 1 for findings and 2 for errors', () => {
  assert.equal(cli('fixed').status, 0);
  assert.equal(cli('layout').status, 1);
  assert.equal(cli('missing').status, 2);
  assert.equal(cli('fixed', '--unknown').status, 2);
});

test('live CLI routes a real finding to the pinned MCP object', () => {
  const result = cli('swapped', '--live');
  assert.equal(result.status, 1, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.guides.length, 1);
  assert.equal(data.guides[0].code, 'PROBE');
  assert.equal(data.guides[0].objectId, json(join(root, 'evidence/session.json')).searches.PROBE.objectId);
  assert.equal(data.guides[0].text, readFileSync(join(root, 'rules/probe.md'), 'utf8').trim());
});

test('independent pixel reading contradicts a false claim despite valid CLI verification', () => {
  const proc = spawnSync(process.execPath, [join(root, 'tools/witness.mjs')], { encoding: 'utf8' });
  assert.equal(proc.status, 0, proc.stderr);
  const actual = JSON.parse(proc.stdout);
  assert.equal(actual.lookupVerified, true);
  assert.equal(actual.claimHolds, false);
  assert.deepEqual(actual, json(join(root, 'evidence/witness.json')));
});

test('the saved report agrees with a fresh inspection of every fixture', () => {
  assert.deepEqual(Object.fromEntries(cases.map(name => [name, output(name)])),
    json(join(root, 'evidence/measurements.json')));
});

test('the viewer embeds exactly the shipped PNGs', () => {
  const html = readFileSync(join(root, 'review.html'), 'utf8');
  const data = JSON.parse(html.match(/const pngs = (.*);/)[1]);
  for (const [key, name, part] of [['paint', 'fixed', 'paint.png'],
    ['before', 'swapped', 'glow.png'], ['after', 'fixed', 'glow.png']]) {
    assert.equal(data[key], 'data:image/png;base64,' + file(name, part).toString('base64'));
  }
});

test('Box exports a separate pinned pack and refuses to overwrite it', async () => {
  await isolated(dir => {
    const dest = join(dir, 'out');
    const exportOnce = () => spawnSync(process.execPath,
      [join(root, 'tools/knolo.mjs'), 'export-pack', dest], { encoding: 'utf8', timeout: 30000 });
    const result = exportOnce();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(json(join(dest, 'pin.json')), pin);
    assert.equal(digest(join(dest, 'glow.v5')), pin.sha256);
    assert.match(exportOnce().stderr, /EEXIST/);
  });
});
