// Check every named import in game/src/*.js against the target module's exports.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'src');
const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
const exportsByFile = new Map();
for (const f of files) {
  const src = readFileSync(join(dir, f), 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (name) names.add(name);
    }
  }
  exportsByFile.set(f, names);
}
let problems = 0;
for (const f of files) {
  const src = readFileSync(join(dir, f), 'utf8');
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']*)'/g)) {
    const target = m[2].replace('./', '');
    const exported = exportsByFile.get(target);
    if (!exported) { console.log(`${f}: cannot resolve import from ${m[2]}`); problems += 1; continue; }
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/)[0].trim();
      if (name && !exported.has(name)) {
        console.log(`${f}: '${name}' is NOT exported by ${target}`);
        problems += 1;
      }
    }
  }
}
console.log(problems === 0 ? 'IMPORT CHECK: all named imports resolve' : `IMPORT CHECK: ${problems} problem(s)`);
