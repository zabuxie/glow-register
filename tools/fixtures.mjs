import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

// Three poses of a tiny harbor signal. The paint is deliberately identical.
// The brief is written separately from the lamp stamping operation below.
const artwork = [
  '..d......d..',
  '.dtd....dtd.',
  'dttttttttttd',
  'dcddddddddcd',
  'dtdooddoodtd',
  'dtdooddoodtd',
  'dcddddddddcd',
  '.dtttwwtttd.',
  '..dddddddd..',
  '..dd....dd..'
];
const palette = {
  '.': [0, 0, 0, 0], d: [30, 37, 52, 255], t: [70, 152, 162, 255],
  c: [132, 207, 196, 255], w: [229, 160, 98, 255], o: [83, 71, 89, 255]
};
const ids = ['port', 'both', 'starboard'];
const cues = [['port', 80], ['both', 120], ['starboard', 100]];
const probes = [
  ['port', 5, 7, 240, 255], ['port', 10, 7, 0, 8],
  ['both', 5, 7, 240, 255], ['both', 10, 7, 240, 255],
  ['starboard', 5, 7, 0, 8], ['starboard', 10, 7, 240, 255]
];

function sheet() {
  return {
    frames: ids.map((id, i) => ({
      id, rect: [1 + i * 14, 1, 12, 10], trim: [2, 3], pivot: [6, 9]
    })),
    clip: structuredClone(cues)
  };
}

function draw(type, order) {
  const png = new PNG({ width: 42, height: 12 });
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      // Draw inside and border in a single pass from the unpadded source glyph.
      const col = Math.min(Math.max(x % 14 - 1, 0), 11);
      const row = Math.min(Math.max(y - 1, 0), 9);
      const symbol = artwork[row][col];
      const lamp = order[Math.floor(x / 14)];
      const lit = symbol === 'o' && (lamp === 'both' || lamp === (col < 6 ? 'port' : 'starboard'));
      const mask = lit ? [255, 179, 69, 255] : [0, 0, 0, 0];
      png.data.set(type === 'glow' ? mask : palette[symbol], 4 * (y * png.width + x));
    }
  }
  return png;
}

export const cases = ['swapped', 'layout', 'drift', 'ink', 'fixed'];

export function make(name) {
  if (!cases.includes(name)) throw new Error('Unknown fixture');
  const manifest = {
    format: 'glow-register/1', canvas: [16, 16], anchor: [8, 12], border: 1,
    cues, probes, paint: sheet(), glow: sheet()
  };
  const shuffled = ['starboard', 'both', 'port'];
  const paint = draw('paint', ids);
  const glow = draw('glow', ['swapped', 'drift'].includes(name) ? shuffled : ids);
  const { paint: p, glow: g } = manifest;
  switch (name) {
    case 'layout':
      p.frames[1].rect[0] = 12; // 1 × 10 intersection with port
      p.frames[2].rect[0] = 31; // one column outside
      g.frames[0].rect[0] = 2; // only one pixel of space between crops
      break;
    case 'drift':
      g.frames[0].rect[0] = 29;
      g.frames[2].rect[0] = 1;
      g.frames[1].pivot = [7, 9];
      g.clip = [['port', 100], ['both', 100], ['starboard', 100]];
      break;
    case 'ink':
      glow.data.set([255, 179, 69, 96], (2 * 42 + 20) * 4);
      paint.data.set([231, 69, 54, 255], (11 * 42 + 41) * 4);
      break;
  }
  return { manifest: structuredClone(manifest), paint, glow };
}

export function generate(folder) {
  for (const name of cases) {
    const dir = join(folder, name);
    mkdirSync(dir, { recursive: true });
    const { manifest, paint, glow } = make(name);
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    writeFileSync(join(dir, 'paint.png'), PNG.sync.write(paint));
    writeFileSync(join(dir, 'glow.png'), PNG.sync.write(glow));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  generate(resolve(import.meta.dirname, '../fixtures'));
}
