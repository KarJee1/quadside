// Finishes index.html for publishing. Run after changing index.html, assets/app.js, assets/style.css, config.js or the
// list of campuses. `--check` only reports.
//  1. Gives the page's own scripts and styles a version, so a returning visitor's browser never mixes old and new files.
//  2. Copies the page to every address the site uses (uf/index.html is /uf, uf/deals.html is /uf/deals), because GitHub
//     Pages serves files only. Never edit those copies. 404.html catches mistyped addresses.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = path => new URL('../' + path, import.meta.url), read = path => readFileSync(at(path), 'utf8');
const html = read('index.html').replace(/(href|src)="\/(assets\/style\.css|assets\/app\.js|config\.js)(\?v=\w+)?"/g, (_, attr, file) =>
  `${attr}="/${file}?v=${createHash('sha256').update(readFileSync(at(file))).digest('hex').slice(0, 8)}"`);
const views = ['apartments', 'compare', 'deals', 'roommates', 'about', 'terms', 'privacy', 'removal'];
const pages = ['index.html', '404.html', ...JSON.parse(read('data/campuses.json')).flatMap(c => [`${c.id}/index.html`, ...views.map(v => `${c.id}/${v}.html`)])];
const old = pages.filter(p => !existsSync(at(p)) || read(p) !== html);
if (process.argv.includes('--check')) {
  if (old.length) { console.error(`Out of date: ${old.join(', ')}. Run: node scripts/stamp.mjs`); process.exit(1); }
} else for (const p of old) { mkdirSync(new URL('.', at(p)), { recursive: true }); writeFileSync(at(p), html); }
