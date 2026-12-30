import { validate } from './input.mjs';
import { questions } from './questions.mjs';

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const size = png => [png.width, png.height];
const inside = ([x, y, w, h], png) =>
  x >= 0 && y >= 0 && x + w <= png.width && y + h <= png.height;
const expand = ([x, y, w, h], n) => [x - n, y - n, w + n * 2, h + n * 2];
const rgba = (png, x, y) => 4 * (y * png.width + x);
const alpha = (png, x, y) => png.data[rgba(png, x, y) + 3];

export function intersection([ax, ay, aw, ah], [bx, by, bw, bh]) {
  const x = Math.max(ax, bx), y = Math.max(ay, by);
  const w = Math.min(ax + aw, bx + bw) - x;
  const h = Math.min(ay + ah, by + bh) - y;
  return w > 0 && h > 0 ? [x, y, w, h] : null;
}

// Walk just the border, including diagonal samples. Interiors are skipped.
function borderDiff(png, [x, y, w, h], n) {
  let first, count = 0;
  for (let j = y - n; j < y + h + n; j++) {
    for (let i = x - n; i < x + w + n; i++) {
      if (j >= y && j < y + h && i === x) {
        i += w - 1;
        continue;
      }
      const u = Math.max(x, Math.min(x + w - 1, i));
      const v = Math.max(y, Math.min(y + h - 1, j));
      const from = rgba(png, u, v), to = rgba(png, i, j);
      if (png.data.readUInt32BE(from) !== png.data.readUInt32BE(to)) {
        first ??= { at: [i, j], copyFrom: [u, v],
          actual: [...png.data.subarray(to, to + 4)], expected: [...png.data.subarray(from, from + 4)] };
        count++;
      }
    }
  }
  return { count, first };
}

const total = steps => steps.reduce((sum, [, ms]) => sum + ms, 0);

function timing(target, actual) {
  let time = 0;
  for (let i = 0; i < Math.max(target.length, actual.length); i++) {
    if (!target[i] || !actual[i] || !same(target[i], actual[i])) {
      return { step: i, startMs: time, expected: target[i] ?? null, actual: actual[i] ?? null,
        expectedTotalMs: total(target), actualTotalMs: total(actual) };
    }
    time += target[i][1];
  }
}

function inspectSheet(m, layer, png, report, skip) {
  const { clip, frames } = m[layer];
  const clock = timing(m.cues, clip);
  if (clock) report('CLOCK', { layer, ...clock });
  const blocked = new Set(), noBorder = new Set();
  for (const { id, rect, trim, pivot } of frames) {
    const actual = pivot.map((v, i) => v + trim[i]);
    if (!same(actual, m.anchor)) report('ORIGIN', { layer, id, expected: m.anchor, actual });
    if (!inside(rect, png)) {
      report('WINDOW', { layer, id, rect, sheet: size(png) });
      blocked.add(id);
    } else if (!inside(expand(rect, m.border), png)) {
      report('GUTTER', { layer, id, border: m.border, issue: 'sheet margin' });
      noBorder.add(id);
    }
  }
  for (let i = 0; i < frames.length; i++) {
    const a = frames[i];
    for (const b of frames.slice(i + 1)) {
      if (!inside(a.rect, png) || !inside(b.rect, png)) continue;
      const overlap = intersection(a.rect, b.rect);
      const ids = [a.id, b.id];
      if (overlap) {
        blocked.add(a.id).add(b.id);
        report('COLLISION', { layer, ids, overlap, pixels: overlap[2] * overlap[3] });
      } else {
        const conflict = intersection(expand(a.rect, m.border), expand(b.rect, m.border));
        if (conflict) {
          noBorder.add(a.id).add(b.id);
          report('GUTTER', { layer, ids, border: m.border, conflict });
        }
      }
    }
  }
  if (m.border) {
    for (const { id, rect } of frames) {
      if (blocked.has(id) || noBorder.has(id)) {
        skip('EXTRUDE', { layer, id, reason: 'unusable crop or border' });
        continue;
      }
      const diff = borderDiff(png, rect, m.border);
      if (diff.count) report('EXTRUDE', { layer, id, ...diff });
    }
  }
  return blocked;
}

export function inspect(input) {
  const { manifest: m, paint, glow } = input;
  validate(m);
  const findings = [], skipped = [];
  const report = (code, data) => findings.push({ code, ...data });
  const skip = (code, data) => skipped.push({ code, ...data });
  const badPaint = inspectSheet(m, 'paint', paint, report, skip);
  const badGlow = inspectSheet(m, 'glow', glow, report, skip);
  const equalSheets = same(size(paint), size(glow));
  if (!equalSheets) report('REGISTRATION', { paintSize: size(paint), glowSize: size(glow) });
  const counts = { pairedPixels: 0, probesRead: 0, probesOutside: 0 };
  for (const frame of m.paint.frames) {
    const { id, rect, trim } = frame;
    const mask = m.glow.frames.find(f => f.id === id);
    const aligned = same(rect, mask.rect) && same(trim, mask.trim);
    if (!aligned) report('REGISTRATION', { id, paintRect: rect, glowRect: mask.rect,
      paintTrim: trim, glowTrim: mask.trim });
    if (!aligned || !equalSheets || badPaint.has(id) || badGlow.has(id)) {
      for (const code of ['COVERAGE', 'PROBE']) skip(code, { id, reason: 'unsafe pairing' });
      continue;
    }
    const [x, y, w, h] = rect;
    let count = 0, first;
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const ink = alpha(paint, i, j), light = alpha(glow, i, j);
        counts.pairedPixels++;
        if (light > ink) {
          count++;
          first ??= { at: [i, j], paint: ink, glow: light };
        }
      }
    }
    if (count) report('COVERAGE', { id, count, first });
    for (const [pose, sx, sy, lo, hi] of m.probes) {
      if (pose !== id) continue;
      const u = sx - trim[0], v = sy - trim[1];
      const expected = [lo, hi];
      if (u < 0 || v < 0 || u >= w || v >= h) {
        counts.probesOutside++;
        report('PROBE', { id, source: [sx, sy], expected, issue: 'outside crop' });
        continue;
      }
      counts.probesRead++;
      const actual = alpha(glow, x + u, y + v);
      if (actual < lo || actual > hi) {
        report('PROBE', { id, source: [sx, sy], at: [x + u, y + v], expected, actual });
      }
    }
  }
  const codes = [...new Set(findings.map(f => f.code))];
  return { ok: findings.length === 0 && skipped.length === 0, counts, findings, skipped,
    lookups: codes.map(code => ({ code, query: questions[code] })) };
}
