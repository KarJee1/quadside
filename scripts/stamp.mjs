// Finishes index.html for publishing. Run after changing index.html, assets/app.js, assets/style.css, config.js or the
// list of campuses or any listing. `--check` only reports.
//  1. Gives the page's own scripts and styles a version, so a returning visitor's browser never mixes old and new files.
//  2. Works out data/summary.json (places, lowest price and middle rent per campus) for the home page. So run this
//     after changing any listing too.
//  3. Copies the page to every address the site uses (uf/index.html is /uf, uf/deals.html is /uf/deals), because GitHub
//     Pages serves files only. Never edit those copies. 404.html catches mistyped addresses.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const at = path => new URL('../' + path, import.meta.url), read = path => readFileSync(at(path), 'utf8');
const html = read('index.html').replace(/(href|src)="\/(assets\/style\.css|assets\/app\.js|config\.js)(\?v=\w+)?"/g, (_, attr, file) =>
  `${attr}="/${file}?v=${createHash('sha256').update(readFileSync(at(file))).digest('hex').slice(0, 8)}"`);
const views = ['apartments', 'compare', 'deals', 'roommates', 'subleases', 'about', 'terms', 'privacy', 'removal'];
const pages = ['index.html', '404.html', ...JSON.parse(read('data/campuses.json')).flatMap(c => [`${c.id}/index.html`, ...views.map(v => `${c.id}/${v}.html`)])];
// Rent per person by floor plan, worked out the way perPerson() does in assets/app.js.
const BEDS = { studio: 1, br1: 1, br2: 2, br3: 3, br4plus: 4 }, rad = Math.PI / 180;
const miles = (a, b) => 3958.8 * 2 * Math.asin(Math.sqrt(Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2));
const summary = Object.fromEntries(JSON.parse(read('data/campuses.json')).map(c => {
  const near = JSON.parse(read(`data/${c.id}/listings.json`)).filter(p => miles(c.center, p) <= (c.radiusMiles || 5)), all = [], rent = {};
  for (const k in BEDS) {
    const v = near.filter(p => p.prices[k] != null).map(p => p.priceBasis === 'perUnit' ? p.prices[k] / (k === 'br4plus' && p.bigBeds || BEDS[k]) : p.prices[k]).sort((a, b) => a - b), m = v.length >> 1;
    all.push(...v); if (v.length > 2) rent[k] = { middle: Math.round(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2), from: Math.round(v[0]) };
  }
  return [c.id, { places: near.length, from: Math.round(Math.min(...all)), rent }];
}));
const want = { ...Object.fromEntries(pages.map(p => [p, html])), 'data/summary.json': JSON.stringify(summary, null, 1) + '\n' };
const old = Object.keys(want).filter(p => !existsSync(at(p)) || read(p) !== want[p]);
if (process.argv.includes('--check')) {
  if (old.length) { console.error(`Out of date: ${old.join(', ')}. Run: node scripts/stamp.mjs`); process.exit(1); }
} else for (const p of old) { mkdirSync(new URL('.', at(p)), { recursive: true }); writeFileSync(at(p), want[p]); }
