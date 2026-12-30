import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { questions } from '../src/questions.mjs';

export const root = resolve(import.meta.dirname, '..');
export const json = file => JSON.parse(readFileSync(file, 'utf8'));
export const write = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
export const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
export const image = join(root, 'pack/glow.v5');
const pinFile = join(root, 'pack/pin.json');
export const pin = existsSync(pinFile) ? json(pinFile) : null;
export const policy = join(root, 'pack/policy.json');
export const ruleName = code => 'rules/' + code.toLowerCase() + '.md';

const bin = {
  box: join(root, 'node_modules/@knolo/box/bin/knolo-box.mjs'),
  cli: join(root, 'node_modules/@knolo/cli/bin/knolo.mjs'),
  mcp: join(root, 'node_modules/@knolo/mcp/bin/knolo-mcp.mjs')
};

// Only a temporary home, with no inherited Knolo settings or service credentials.
function options(cwd) {
  const env = { HOME: cwd, USERPROFILE: cwd, TMPDIR: cwd, TEMP: cwd, TMP: cwd };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  return { cwd, env, windowsHide: true };
}

export async function isolated(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'glow-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function run(dir, tool, args, failure) {
  const p = spawnSync(process.execPath, [bin[tool], ...args], {
    ...options(dir), encoding: 'utf8', timeout: 30000
  });
  if (p.error) throw p.error;
  if (failure) {
    assert.equal(p.status, 1);
    assert.equal(p.stdout.trim(), '');
    assert.match(p.stderr, failure);
    return { exit: p.status, stderr: p.stderr.trim() };
  }
  assert.equal(p.status, 0, p.stderr || p.stdout);
  return JSON.parse(p.stdout);
}

export function mount(dir) {
  assert.equal(digest(image), pin.sha256);
  const config = join(dir, 'mount.json');
  const result = run(dir, 'cli', ['mount', 'add', 'sha256:' + pin.sha256,
    '--path', image, '--policy', policy, '--id', 'glow', '--agent', 'reviewer',
    '--audit-dir', join(dir, 'audit'), '--config', config]);
  assert.equal(result.ok, true);
  assert.equal(result.stateRoot, pin.stateRoot);
  assert.equal(result.principal, 'box:reader');
  return config;
}

// One request at a time. Ignore notifications, reject malformed or unrelated replies.
export async function session(dir, config, fn) {
  const proc = spawn(process.execPath, [bin.mcp, '--config', config], options(dir));
  const closed = new Promise(resolve => proc.once('close', resolve));
  let stderr = '';
  proc.stderr.on('data', part => { stderr += part; });
  proc.stdin.on('error', error => { stderr += error.message; });
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function rpc(method, params, notify = false) {
    const request = { jsonrpc: '2.0', method, params };
    if (!notify) request.id = ++id;
    proc.stdin.write(JSON.stringify(request) + '\n');
    if (notify) return;
    const timer = setTimeout(() => proc.kill(), 15000);
    try {
      while (true) {
        const line = await lines.next();
        if (line.done) throw new Error('MCP ended before reply. ' + stderr);
        const msg = JSON.parse(line.value);
        if (msg.method && !Object.hasOwn(msg, 'id')) continue;
        assert.equal(msg.id, id);
        if (msg.error) throw new Error(msg.error.message);
        return msg.result;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  async function call(name, args) {
    const result = await rpc('tools/call', { name, arguments: args });
    if (result.isError) throw new Error(result.content[0].text);
    return result.structuredContent;
  }
  try {
    const protocolVersion = '2025-11-25';
    const hello = await rpc('initialize', {
      protocolVersion, capabilities: {}, clientInfo: { name: 'glow-register', version: '1.0.0' }
    });
    assert.equal(hello.protocolVersion, protocolVersion);
    assert.equal(hello.serverInfo.version, '0.2.4');
    await rpc('notifications/initialized', {}, true);
    const { results: [verified] } = await call('knolo_verify', { imageId: 'glow' });
    assert.equal(verified.valid, true);
    assert.equal(verified.byteSha256, pin.sha256);
    assert.equal(verified.stateRoot, pin.stateRoot);
    return await fn(call, { ...hello, verified });
  } finally {
    proc.stdin.end();
    const stop = setTimeout(() => proc.kill(), 3000);
    await closed;
    clearTimeout(stop);
  }
}

export async function lookup(call, code) {
  const query = questions[code];
  assert.ok(query);
  const { hits, receipts } = await call('knolo_search', { query, imageIds: ['glow'], limit: 1 });
  assert.equal(hits.length, 1, query);
  const { imageId, stateRoot, objectId, match, receiptId } = hits[0];
  assert.equal(match, 'all');
  assert.equal(imageId, 'glow');
  assert.equal(stateRoot, pin.stateRoot);
  assert.equal(receipts[0].receiptId, receiptId);
  assert.match(receiptId, /^qr_[a-f0-9]+$/);
  const doc = await call('knolo_get', { imageId, objectId, stateRoot });
  assert.equal(doc.objectId, objectId);
  assert.equal(doc.stateRoot, pin.stateRoot);
  const source = ruleName(code);
  const text = readFileSync(join(root, source), 'utf8').trim();
  assert.ok(doc.content.startsWith('source: ' + source + '\n'), query + ' → ' + doc.content.slice(0, 60));
  assert.equal(doc.content.slice(doc.content.indexOf('\n\n') + 2).trim(), text);
  return { code, query, source, objectId, match, receiptId, text };
}
