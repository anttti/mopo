import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const r = (...p) => path.join(root, ...p);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: { app: 'js/boot.js', fonts: 'styles/fonts.css' },
  outdir: 'dist',
  entryNames: 'assets/[name]',
  assetNames: 'assets/[name]-[hash]',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  loader: { '.woff2': 'file' },
  logLevel: 'info',
});

const html = await readFile(r('index.html'), 'utf8');
const replacements = [
  ['<link rel="stylesheet" href="./styles/fonts.css">', '<link rel="stylesheet" href="./assets/fonts.css">'],
  [/\s*<script type="importmap">[\s\S]*?<\/script>/, ''],
  ['<script type="module" src="./js/boot.js"></script>', '<script defer src="./assets/app.js"></script>'],
];
let out = html;
for (const [from, to] of replacements) {
  const found = typeof from === 'string' ? out.includes(from) : from.test(out);
  if (!found) throw new Error(`index.html is missing expected markup: ${from}`);
  out = out.replace(from, to);
}
if (/https?:\/\//.test(out)) throw new Error('dist/index.html still contains external URLs');
await writeFile(path.join(dist, 'index.html'), out);

// Everything the game needs is in dist/. Copy nothing else.
console.log('Built dist/ (offline, no external requests)');
