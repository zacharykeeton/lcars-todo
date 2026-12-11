// `npm run check`: every script parses, then the tests. No browser needed.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = ['dev.mjs', ...['app', 'tools', 'test'].flatMap(d => fs.readdirSync(path.join(ROOT, d), { recursive: true }).filter(f => /\.m?js$/.test(f)).map(f => path.join(d, f)))];
let bad = 0;
for (const f of files) { const r = spawnSync(process.execPath, ['--check', path.join(ROOT, f)], { encoding: 'utf8' }); if (r.status) { bad++; console.error(`${f}\n${r.stderr}`); } }
console.log(`${files.length} files parsed${bad ? `, ${bad} with errors` : ''}`);
if (bad) process.exit(1);
process.exit(spawnSync(process.execPath, ['--test', '--test-reporter=dot'], { cwd: ROOT, stdio: 'inherit' }).status ?? 1);
