// Gives the page's own scripts and styles a version, so a returning visitor's browser never mixes old and new files.
// Run after changing assets/app.js, assets/style.css or config.js. `--check` only reports.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const page = new URL('../index.html', import.meta.url), old = readFileSync(page, 'utf8');
const html = old.replace(/(href|src)="(assets\/style\.css|assets\/app\.js|config\.js)(\?v=\w+)?"/g, (_, attr, file) =>
  `${attr}="${file}?v=${createHash('sha256').update(readFileSync(new URL('../' + file, import.meta.url))).digest('hex').slice(0, 8)}"`);
if (process.argv.includes('--check')) {
  if (html !== old) { console.error('index.html has old file versions. Run: node scripts/stamp.mjs'); process.exit(1); }
} else writeFileSync(page, html);
