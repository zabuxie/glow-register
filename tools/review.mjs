import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './mcp.mjs';

const template = readFileSync(join(root, 'tools/review.html.in'), 'utf8');
const png = path => 'data:image/png;base64,' + readFileSync(join(root, 'fixtures', path)).toString('base64');
const data = {
  paint: png('fixed/paint.png'),
  before: png('swapped/glow.png'),
  after: png('fixed/glow.png')
};
writeFileSync(join(root, 'review.html'), template.replace('/*PNG_DATA*/', JSON.stringify(data)));
