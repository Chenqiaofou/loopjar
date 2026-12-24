import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './chrome.mjs';
writeFileSync(join(ROOT, 'src/example.js'), '// The goldfish from docs/goldfish.svg, as text: a page opened from a folder may not read files by itself. Made by tools/example.mjs\n(globalThis.Loopjar ||= {}).example = ' + JSON.stringify(readFileSync(join(ROOT, 'docs/goldfish.svg'), 'utf8')) + ';\n');
