import { load } from './input.mjs';
import { inspect } from './check.mjs';

const [directory, flag, ...rest] = process.argv.slice(2);
if (!directory || rest.length || (flag && flag !== '--live') || directory === '--help') {
  console.error('Usage: node src/cli.mjs DIRECTORY [--live]');
  process.exitCode = directory === '--help' ? 0 : 2;
} else {
  try {
    const result = inspect(load(directory));
    if (flag === '--live' && result.lookups.length) {
      const { isolated, mount, session, lookup } = await import('../tools/mcp.mjs');
      result.guides = await isolated(dir => session(dir, mount(dir), async call => {
        const docs = [];
        for (const { code } of result.lookups) {
          const { text, source, objectId } = await lookup(call, code);
          docs.push({ code, source, objectId, text });
        }
        return docs;
      }));
    }
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
