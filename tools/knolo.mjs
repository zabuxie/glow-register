import assert from 'node:assert/strict';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { questions } from '../src/questions.mjs';
import {
  root, pin, policy, image, json, write, digest, ruleName, isolated, run, mount, session, lookup
} from './mcp.mjs';

const mode = process.argv[2];
assert.ok(['verify', 'capture', 'smoke', 'build', 'export-pack'].includes(mode));
const evidence = join(root, 'evidence');
const codes = Object.keys(questions);
const prefix = code => code.toLowerCase();

function verifyImage(dir) {
  const report = run(dir, 'cli', ['verify', image]);
  assert.equal(report.verified, true);
  assert.equal(report.version, 5);
  assert.equal(report.stateRoot, pin.stateRoot);
  assert.equal(digest(image), pin.sha256);
  return report;
}

// Build from an explicit allowlist. No agent home, local notes or audit files.
function build(dir, destination) {
  const config = join(dir, 'box.json');
  const output = join(dir, 'build');
  const rules = join(dir, 'rules');
  mkdirSync(rules);
  for (const code of codes) {
    const file = ruleName(code);
    copyFileSync(join(root, file), join(dir, file));
  }
  write(config, {
    output,
    scopes: {
      files: { roots: [rules] },
      skills: { roots: [] }, memory: { roots: [] }, transcripts: { roots: [] }
    }
  });
  const status = run(dir, 'box', ['build', '--config', config]);
  assert.equal(status.length, 1);
  assert.equal(status[0].pinMatches, true);
  const report = run(dir, 'box', ['export', '--config', config, '--out', 'export',
    '--license', 'Apache-2.0']);
  assert.equal(report.ok, true);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.overrides, []);
  assert.equal(report.images.length, 1);
  const { path, ...details } = report.images[0];
  assert.equal(details.chunks, codes.length);
  assert.equal(details.scope, 'files');
  const exported = join(dir, 'export/files.v5');
  const bytes = readFileSync(exported);
  assert.ok(bytes.equals(readFileSync(join(output, 'files.v5'))));
  const verification = run(dir, 'cli', ['verify', exported]);
  assert.equal(verification.verified, true);
  assert.equal(verification.stateRoot, details.stateRoot);
  assert.equal(digest(exported), details.sha256);
  if (destination) {
    mkdirSync(destination); // Never overwrite a previous release.
    copyFileSync(exported, join(destination, 'glow.v5'));
    copyFileSync(join(output, 'policy.json'), join(destination, 'policy.json'));
    write(join(destination, 'pin.json'), { sha256: details.sha256, stateRoot: details.stateRoot });
  } else {
    assert.equal(details.sha256, pin.sha256);
    assert.equal(details.stateRoot, pin.stateRoot);
    assert.ok(bytes.equals(readFileSync(image)), 'rebuild differs from pack/glow.v5');
    assert.deepEqual(json(join(output, 'policy.json')), json(policy));
  }
  return { ...report, images: [details] }; // drop temporary path only
}

function replay(dir, bundle, code, objectId) {
  const { receipt, redacted, policy: authorizer } = json(bundle);
  assert.deepEqual(authorizer, json(policy));
  assert.deepEqual(redacted, { caller: true });
  assert.ok(!('caller' in receipt) && !('recordDigest' in receipt));
  assert.equal(receipt.query, questions[code]);
  assert.equal(receipt.match, 'all');
  assert.equal(receipt.hitCount, 1);
  assert.deepEqual(receipt.queryResult.hits, [{ kind: 'chunk', objectId }]);
  assert.equal(receipt.returned[0].objectId, objectId);
  const exec = action => run(dir, 'cli', ['receipt', action, bundle, '--pack', image]);
  const verify = exec('verify');
  assert.equal(verify.ok, true);
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(verify.redactedCaller, true);
  assert.equal(verify.decision, 'allow');
  assert.equal(verify.receiptId, receipt.receiptId);
  assert.equal(verify.byteSha256, pin.sha256);
  assert.equal(verify.stateRoot, pin.stateRoot);
  const cite = exec('cite');
  assert.equal(cite.bundleSha256, 'sha256-' + digest(bundle));
  assert.equal(cite.pack.stateRoot, pin.stateRoot);
  assert.equal(cite.pack.byteSha256, pin.sha256);
  return { verify, cite };
}

function saved(dir) {
  verifyImage(dir);
  const log = json(join(evidence, 'session.json'));
  assert.deepEqual(Object.keys(log.searches), codes);
  for (const code of codes) {
    const entry = log.searches[code];
    const base = join(evidence, prefix(code));
    const checked = replay(dir, base + '.receipt.json', code, entry.objectId);
    assert.equal(entry.source, ruleName(code));
    assert.equal(entry.query, questions[code]);
    assert.equal(checked.verify.receiptId, entry.receiptId);
    assert.deepEqual(checked.verify, json(base + '.verify.json'));
    assert.deepEqual(checked.cite, json(base + '.cite.json'));
    console.log(code, checked.verify.receiptId, 'verified and cited');
  }
}

function rejectTampering(dir, config, original) {
  const copy = join(dir, 'changed.v5');
  const bytes = readFileSync(image);
  bytes[Math.floor(bytes.length / 2)] ^= 1;
  writeFileSync(copy, bytes);
  const stale = json(config);
  stale.mounts[0].path = copy;
  const badMount = join(dir, 'bad-mount.json');
  write(badMount, stale);
  const badBundle = join(dir, 'changed.json');
  const edited = json(original);
  edited.receipt.queryResult.hits[0].objectId = 'sha256-' + '0'.repeat(64);
  write(badBundle, edited);
  const failures = {
    modifiedImageMcp: run(dir, 'mcp', ['--config', badMount], /IMAGE_INVALID.*SHA-256 pin/)
  };
  for (const action of ['verify', 'cite']) {
    failures['modifiedImage_' + action] = run(dir, 'cli',
      ['receipt', action, original, '--pack', copy], /pack byte digest mismatch/);
    failures['modifiedResult_' + action] = run(dir, 'cli',
      ['receipt', action, badBundle, '--pack', image], /query result root mismatch/);
  }
  return failures;
}

async function fresh(dir, builds) {
  const out = join(dir, 'captured');
  mkdirSync(out);
  const verified = verifyImage(dir);
  const config = mount(dir);
  const searches = {};
  const server = await session(dir, config, async (call, hello) => {
    for (const code of codes) {
      const { text, ...entry } = await lookup(call, code);
      searches[code] = entry;
      if (mode === 'smoke') {
        assert.equal(entry.objectId, json(join(evidence, 'session.json')).searches[code].objectId);
      }
    }
    return hello;
  });
  assert.equal(new Set(Object.values(searches).map(entry => entry.objectId)).size, codes.length);
  for (const code of codes) {
    const base = prefix(code);
    const entry = searches[code];
    const bundle = base + '.receipt.json';
    const result = run(dir, 'cli', ['receipt', 'export', entry.receiptId, '--config', config,
      '--redact', '--out', bundle]);
    assert.ok(result.ok && result.redactedCaller);
    const path = join(dir, bundle);
    const { verify, cite } = replay(dir, path, code, entry.objectId);
    assert.equal(verify.receiptId, entry.receiptId);
    copyFileSync(path, join(out, bundle));
    write(join(out, base + '.verify.json'), verify);
    write(join(out, base + '.cite.json'), cite);
    console.log(code, entry.query, '→', entry.source, '→', entry.receiptId);
  }
  const rejected = rejectTampering(dir, config, join(out, 'probe.receipt.json'));
  console.log('Rejected both edited files in all five negative checks.');
  write(join(out, 'session.json'), { node: process.version, builds, verified, server, searches, rejected });
  if (mode === 'capture') cpSync(out, evidence, { recursive: true });
}

if (mode === 'verify' || mode === 'smoke') await isolated(saved);
if (mode === 'export-pack') {
  assert.ok(process.argv.length === 4 && process.argv[3], 'Supply a new directory name');
  console.log(await isolated(dir => build(dir, process.argv[3])));
} else if (mode !== 'verify') {
  const builds = [await isolated(build), await isolated(build)];
  assert.deepEqual(builds[0], builds[1]);
  console.log('Two independent Box builds match the shipped V5 byte for byte.', pin.sha256);
  if (mode !== 'build') await isolated(dir => fresh(dir, builds));
}
