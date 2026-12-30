import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { load } from '../src/input.mjs';
import { inspect } from '../src/check.mjs';
import { cases } from './fixtures.mjs';
import { root, write } from './mcp.mjs';

const results = cases.map(name => [name, inspect(load(join(root, 'fixtures', name)))]);
write(join(root, 'evidence/measurements.json'), Object.fromEntries(results));
const witness = execFileSync(process.execPath, [join(root, 'tools/witness.mjs')]);
write(join(root, 'evidence/witness.json'), JSON.parse(witness));
