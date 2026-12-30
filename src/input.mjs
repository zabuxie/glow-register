import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';

const id = value => typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(value);
const int = (v, lo = 0, hi = 8192) => Number.isInteger(v) && v >= lo && v <= hi;
const tuple = (v, length) => Array.isArray(v) && v.length === length;
const list = (v, cap) => Array.isArray(v) && v.length > 0 && v.length <= cap;

function requireValue(ok, message) {
  if (!ok) throw new Error('Invalid input — ' + message);
}

function fields(obj, names, where) {
  requireValue(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === names.length && names.every(key => Object.hasOwn(obj, key)),
    where + ' expects exactly ' + names.join(', '));
}

function timeline(clip, label) {
  requireValue(list(clip, 2048) && clip.every(step => tuple(step, 2)
    && id(step[0]) && int(step[1], 1, 3600000)), label + ' expects [pose, positive ms] steps');
}

export function validate(m) {
  fields(m, ['format', 'canvas', 'anchor', 'border', 'cues', 'probes', 'paint', 'glow'], 'manifest');
  requireValue(m.format === 'glow-register/1', 'unknown format');
  requireValue(tuple(m.canvas, 2) && m.canvas.every(v => int(v, 1)), 'source canvas');
  requireValue(tuple(m.anchor, 2) && m.anchor.every(v => int(v, -8192)), 'anchor');
  requireValue(int(m.border, 0, 16), 'border must be 0 through 16');
  timeline(m.cues, 'cues');
  const ids = new Set(m.cues.map(([name]) => name));
  requireValue(ids.size <= 256, 'too many poses');
  requireValue(list(m.probes, 4096), 'probes missing or too many');
  const sampled = new Set();
  for (const row of m.probes) {
    requireValue(tuple(row, 5), 'expected [pose, x, y, min, max] probe');
    const [name, x, y, min, max] = row;
    requireValue(ids.has(name) && int(x, 0, m.canvas[0] - 1) && int(y, 0, m.canvas[1] - 1)
      && int(min, 0, 255) && int(max, min, 255), 'probe target or alpha range');
    sampled.add(name);
  }
  requireValue(sampled.size === ids.size, 'each pose needs an authored probe');
  for (const layer of ['paint', 'glow']) {
    const sheet = m[layer];
    fields(sheet, ['frames', 'clip'], layer);
    timeline(sheet.clip, layer + '.clip');
    requireValue(sheet.clip.every(([name]) => ids.has(name)), layer + ' clip uses undefined pose');
    requireValue(tuple(sheet.frames, ids.size), layer + ' needs one crop per distinct pose');
    const seen = new Set();
    for (const frame of sheet.frames) {
      fields(frame, ['id', 'rect', 'trim', 'pivot'], layer + ' frame');
      const { id: name, rect, trim, pivot } = frame;
      requireValue(ids.has(name) && !seen.has(name), layer + ' duplicate or unknown pose');
      seen.add(name);
      requireValue(tuple(rect, 4) && rect.every((v, i) => int(v, i < 2 ? -8192 : 1)),
        name + ' expects [x, y, positive width, positive height]');
      requireValue(tuple(trim, 2) && trim.every((v, i) => int(v) && v + rect[i + 2] <= m.canvas[i]),
        name + ' trim and size must fit the source canvas');
      requireValue(tuple(pivot, 2) && pivot.every(v => int(v, -16384, 16384)), name + ' pivot');
    }
  }
}

function read(file, limit) {
  const stat = statSync(file);
  requireValue(stat.isFile() && stat.size <= limit, 'file size or type');
  return readFileSync(file);
}

export function decode(bytes) {
  requireValue(bytes.length >= 33 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    && bytes.readUInt32BE(8) === 13 && bytes.toString('latin1', 12, 16) === 'IHDR'
    && int(bytes.readUInt32BE(16), 1, 2048) && int(bytes.readUInt32BE(20), 1, 2048)
    && bytes.subarray(24, 29).toString('hex') === '0806000000',
  'expected a noninterlaced RGBA8 PNG up to 2048 × 2048');
  // No animation frames, color-key transparency or additional headers.
  let end = false;
  for (let i = 33; i < bytes.length;) {
    requireValue(i + 12 <= bytes.length && !end, 'PNG chunk boundary');
    const size = bytes.readUInt32BE(i);
    const kind = bytes.toString('latin1', i + 4, i + 8);
    requireValue(!['acTL', 'fcTL', 'fdAT', 'IHDR', 'tRNS'].includes(kind), 'unsupported PNG chunk');
    end = kind === 'IEND';
    i += size + 12;
    requireValue(i <= bytes.length, 'truncated PNG');
  }
  requireValue(end, 'PNG end marker missing');
  return PNG.sync.read(bytes, { checkCRC: true });
}

export function load(dir) {
  const manifest = JSON.parse(read(join(dir, 'manifest.json'), 1024 * 1024).toString('utf8'));
  validate(manifest);
  const png = name => decode(read(join(dir, name + '.png'), 20 * 1024 * 1024));
  return { manifest, paint: png('paint'), glow: png('glow') };
}
