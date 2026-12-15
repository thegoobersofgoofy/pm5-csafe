// Build: copy src → dist, stamp version, rasterize PNG icons, generate the SW precache list.
import { readdirSync, statSync, mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { renderIcon } from './tools/png.mjs';

const SRC = 'src', OUT = 'dist';
rmSync(OUT, { recursive: true, force: true });

const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(SRC);
for (const f of files) {
  const dest = join(OUT, relative(SRC, f));
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(f, dest);
}

writeFileSync(join(OUT, 'icon-192.png'), renderIcon(192));
writeFileSync(join(OUT, 'icon-512.png'), renderIcon(512));
writeFileSync(join(OUT, 'icon-maskable-512.png'), renderIcon(512, { maskable: true }));

// version = hash of everything except sw.js and version.js
const assets = walk(OUT).map((f) => relative(OUT, f).split('\\').join('/')).filter((f) => f !== 'sw.js').sort();
const hash = createHash('sha256');
for (const a of assets) if (a !== 'js/version.js') hash.update(a).update(readFileSync(join(OUT, a)));
const version = hash.digest('hex').slice(0, 10);
writeFileSync(join(OUT, 'js/version.js'), `export const VERSION = '${version}';\n`);

const precache = ['./', ...assets.map((a) => `./${a}`)];
const sw = readFileSync(join(SRC, 'sw.js'), 'utf8')
  .replace("'__VERSION__'", JSON.stringify(version))
  .replace('__ASSETS__', JSON.stringify(precache, null, 2));
writeFileSync(join(OUT, 'sw.js'), sw);

const total = walk(OUT).reduce((n, f) => n + statSync(f).size, 0);
console.log(`Built ${OUT}/ — version ${version}, ${precache.length} precached URLs, ${(total / 1024).toFixed(1)} KiB`);
