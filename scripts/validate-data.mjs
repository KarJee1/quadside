// Checks every campus data file: required fields, sane prices, distance limit, sources, and stale prices.
// Usage: node scripts/validate-data.mjs [--max-age-days 45]
import { readFileSync, existsSync } from 'node:fs';
const maxAge = Number(process.argv[process.argv.indexOf('--max-age-days') + 1]) || 45;
const read = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
const miles = (a, b) => { const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r,
  x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 3958.8 * 2 * Math.asin(Math.sqrt(x)); };
const PLAN = new Set(['studio', 'br1', 'br2', 'br3', 'br4plus', 'anyPlan']);
const AMEN = new Set(['furnished', 'pets', 'inUnitLaundry', 'utilitiesIncluded', 'parking', 'gym', 'pool', 'privateBath']);
// Listing sites and university housing portals are off limits: prices come only from landlords' own pages.
const BLOCKED = /\/\/([^/]*\.)?(apartments|apartmentfinder|forrent|forrentuniversity|zillow|zumper|padmapper|hotpads|trulia|redfin|homes|rent|apartmentguide|rentalsource|universityliving|amberstudent|uhomes|collegerentals|uloop|offcampuspartners|rentler|apartmentlist|apartmentratings|craigslist)\.(com|org)\b/i;
let errors = 0, stale = 0; const err = m => { errors++; console.error('ERROR', m); };
const today = new Date();
for (const c of read('data/campuses.json')) {
  const L = read(`data/${c.id}/listings.json`), D = read(`data/${c.id}/deals.json`), S = read(`data/${c.id}/sources.json`);
  const ids = new Set();
  for (const x of [...L.map(p => p.listingUrl), ...Object.values(S).map(s => s.url)]) if (x && BLOCKED.test(x)) err(`${c.id}: not a landlord's own page: ${x}`);
  if (!c.emailDomains?.length || !c.areas?.length || !c.state) err(`${c.id}: campus entry needs emailDomains, areas and state`);
  for (const p of L) {
    const at = `${c.id}/${p.id}`;
    for (const f of p.photos || []) if (!f.url || !f.by || !f.license || !f.link) err(`${at}: a photo needs url, by, license and link (who took it and why we may show it)`);
    if (!/^[a-z0-9-]{1,40}$/.test(p.id || '') || ids.has(p.id)) err(`${at}: missing, malformed or duplicate id`); ids.add(p.id);
    for (const k of ['name', 'address', 'neighborhood', 'lat', 'lng', 'priceBasis', 'prices', 'source', 'seen']) if (p[k] == null) err(`${at}: missing ${k}`);
    if (!c.neighborhoods.includes(p.neighborhood)) err(`${at}: unknown neighborhood ${p.neighborhood}`);
    if (!['perPerson', 'perUnit'].includes(p.priceBasis)) err(`${at}: bad priceBasis`);
    if (!S[p.source]) err(`${at}: unknown source ${p.source}`);
    for (const [k, v] of Object.entries(p.prices || {})) { if (!PLAN.has(k)) err(`${at}: unknown plan ${k}`); /* a house with many bedrooms may cost more: $2,400 a bedroom, or the campus's own maxPerBedroom (beachfront Isla Vista) */ const beds = k === 'br4plus' ? p.bigBeds || 4 : k === 'br3' ? 3 : 0; const top = p.priceBasis === 'perUnit' && (c.maxPerBedroom || (k === 'br4plus' && p.bigBeds)) ? Math.max(10000, (c.maxPerBedroom || 2400) * beds) : 10000; if (!(v >= 200 && v <= top)) err(`${at}: implausible price ${k}=${v}`); }
    if (!Object.keys(p.prices || {}).length) err(`${at}: no prices`);
    for (const a of p.amenities || []) if (!AMEN.has(a)) err(`${at}: unknown amenity ${a}`);
    for (const a of p.amenitiesNo || []) { if (!AMEN.has(a)) err(`${at}: unknown amenity ${a}`); if ((p.amenities || []).includes(a)) err(`${at}: ${a} is both yes and no`); }
    for (const a of Object.keys(p.amenityInfo || {})) if (!AMEN.has(a)) err(`${at}: unknown amenityInfo ${a}`);
    for (const [k, n] of Object.entries(p.fees || {})) { if (!['carMo', 'petMo', 'petOnce', 'utilMo'].includes(k)) err(`${at}: unknown fee ${k}`); for (const x of typeof n === 'object' ? Object.values(n) : [n]) if (!(x >= 0 && x <= 600)) err(`${at}: implausible fee ${k}=${n}`); }
    if (p.aerial && !existsSync(new URL('../' + p.aerial, import.meta.url))) err(`${at}: missing ${p.aerial}`);
    const d = miles(c.center, p); if (d > c.radiusMiles) err(`${at}: ${d.toFixed(1)} mi from center, beyond ${c.radiusMiles} mi`);
    const age = Math.round((today - new Date(p.seen + 'T12:00:00')) / 864e5); if (age > maxAge) { stale++; console.warn(`STALE ${at}: price seen ${age} days ago`); }
  }
  for (const d of D) { if (!ids.has(d.listing)) err(`${c.id} deal: unknown listing ${d.listing}`); if (!S[d.source]) err(`${c.id} deal: unknown source ${d.source}`);
    if (!['price', 'free', 'fee', 'flag'].includes(d.kind)) err(`${c.id} deal ${d.listing}: bad kind`); }
  console.log(`${c.id}: ${L.length} listings, ${D.length} deals, ${Object.keys(S).length} sources`);
}
console.log(`${errors} errors, ${stale} stale prices (older than ${maxAge} days)`);
process.exit(errors ? 1 : 0);
