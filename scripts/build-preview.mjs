// Builds one self-contained HTML file (styles, script and data inlined) for sharing a preview
// where only a single page can be hosted. Usage: node scripts/build-preview.mjs > preview.html
import { existsSync, readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const campuses = JSON.parse(read('data/campuses.json')), data = { campuses, summary: JSON.parse(read('data/summary.json')) };
for (const c of campuses) data[c.id] = Object.fromEntries(['listings', 'deals', 'sources', 'streets', 'places', 'transit'].map(f => [f, existsSync(new URL(`data/${c.id}/${f}.json`, root)) ? JSON.parse(read(`data/${c.id}/${f}.json`)) : null]));
const files = [...campuses.flatMap(c => (c.map?.satellite?.images || []).map(i => i.src)), ...campuses.flatMap(c => data[c.id].listings.map(p => p.aerial).filter(Boolean))];
data.files = Object.fromEntries(files.map(f => [f, 'data:image/jpeg;base64,' + readFileSync(new URL(f, root)).toString('base64')]));
const safe = s => s.replace(/<\/script/gi, '<\\/script');
let html = read('index.html')
  .replace(/(style\.css|app\.js|config\.js)\?v=\w+/g, '$1')
  .replace('<link rel="stylesheet" href="/assets/style.css">', () => `<style>\n${read('assets/style.css')}</style>`)
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '')
  .replace(/<script src="\/assets\/vendor\/[^>]*><\/script>\n?/, '')
  .replace('<script src="/config.js"></script>', () => `<script>window.QUADSIDE_DATA=${JSON.stringify(data).replace(/</g, '\\u003c')};</script>`)
  .replace('<script src="/assets/app.js"></script>', () => `<script>\n${safe(read('assets/app.js'))}</script>`)
  .replace(/<(link rel="(icon|apple-touch-icon)"|meta (property="og:|name="twitter:))[^>]*>\n?/g, '')
  .replace('<meta name="description"', '<meta name="claude:search"');
process.stdout.write(html);
