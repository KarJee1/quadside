// Quadmere front end. Plain JavaScript, no build step.
// Listings: data/<campus>/*.json (or window.QUADSIDE_DATA when inlined).
// Roommates and subleases: Supabase when config.js has keys (live site); the Claude artifact database in the preview.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const ymd = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd); };
const today = new Date();
const ageDays = d => Math.round((today - ymd(d)) / 864e5);
const ageText = a => a <= 0 ? 'today' : a + (a === 1 ? ' day ago' : ' days ago');
const STALE = 45;
const store = { get(k, f) { try { const v = localStorage.getItem('qs.' + k); return v ? JSON.parse(v) : f; } catch (e) { return f; } },
                set(k, v) { try { localStorage.setItem('qs.' + k, JSON.stringify(v)); } catch (e) {} } };
const miles = (a, b) => { const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r,
  x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 3958.8 * 2 * Math.asin(Math.sqrt(x)); };
const tog = (arr, v) => arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v];
const chipHTML = (arr, sel, attr) => arr.map(([v, l]) => `<button type="button" class="chip" data-${attr}="${esc(v)}" aria-pressed="${sel(v)}">${esc(l)}</button>`).join('');
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;

new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } })
  .observe(document, { childList: true, subtree: true });

/* ---------- Custom dropdowns ----------
   Every <select> keeps its value and change events; a styled button and listbox stand in for the system menu. */
const menus = [];
function closeAllMenus(except) { for (const m of menus) if (m !== except) m.close(); }
function dropdown(sel) {
  const wrap = document.createElement('div'); wrap.className = 'dd'; sel.before(wrap); wrap.append(sel);
  const btn = document.createElement('button'), list = document.createElement('div'), id = 'dd-' + (sel.id || menus.length);
  btn.type = 'button'; btn.className = 'dd-btn'; btn.setAttribute('role', 'combobox'); btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', id);
  const name = sel.getAttribute('aria-label') || sel.closest('label')?.firstChild?.textContent?.trim() || ''; 
  btn.innerHTML = '<span class="dd-val"></span><svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  list.className = 'dd-list'; list.id = id; list.hidden = true; list.setAttribute('role', 'listbox'); if (name) list.setAttribute('aria-label', name);
  wrap.prepend(btn, list); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
  let act = -1, typed = '', typedAt = 0;
  const opts = () => [...sel.options].filter(o => !o.disabled);
  const mark = i => { act = i; [...list.children].forEach((c, k) => c.classList.toggle('act', k === i)); const c = list.children[i]; if (c) { btn.setAttribute('aria-activedescendant', c.id); c.scrollIntoView({ block: 'nearest' }); } };
  const m = {
    sync() { const t = sel.options[sel.selectedIndex]?.textContent || ''; if (btn.firstChild.textContent !== t) btn.firstChild.textContent = t; if (name) btn.setAttribute('aria-label', name + ': ' + t); },
    open() { closeAllMenus(m); closePop();
      list.innerHTML = opts().map((o, i) => `<div class="dd-opt" role="option" id="${id}-${i}" data-i="${i}" aria-selected="${o.selected}">${esc(o.textContent)}</div>`).join('');
      list.hidden = false; btn.setAttribute('aria-expanded', 'true');
      list.classList.remove('up', 'right'); list.style.maxHeight = '';
      const r = list.getBoundingClientRect(), below = innerHeight - r.top - 12, above = btn.getBoundingClientRect().top - 20;
      if (below < Math.min(200, r.height) && above > below) list.classList.add('up'); else if (r.height > below) list.style.maxHeight = Math.max(160, below) + 'px';
      if (r.right > innerWidth - 8) list.classList.add('right');
      mark(opts().findIndex(o => o.selected)); },
    close() { if (list.hidden) return; list.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); }
  };
  const pick = i => { const o = opts()[i]; m.close(); if (!o || o.selected) return; sel.value = o.value; m.sync(); sel.dispatchEvent(new Event('change', { bubbles: true })); };
  btn.addEventListener('click', e => { e.stopPropagation(); list.hidden ? m.open() : m.close(); });
  btn.addEventListener('keydown', e => {
    const n = opts().length, closed = list.hidden;
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) { e.preventDefault(); if (closed) return m.open(); mark(e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, act + (e.key === 'ArrowDown' ? 1 : -1)))); }
    else if ((e.key === 'Enter' || e.key === ' ') && !closed) { e.preventDefault(); pick(act); }
    else if (e.key === 'Escape' && !closed) { e.stopPropagation(); m.close(); }
    else if (e.key === 'Tab') m.close();
    else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey) { if (closed) m.open(); const now = Date.now(); typed = now - typedAt > 700 ? e.key : typed + e.key; typedAt = now; const i = opts().findIndex(o => o.textContent.toLowerCase().startsWith(typed.toLowerCase())); if (i >= 0) mark(i); }
  });
  list.addEventListener('mousemove', e => { const o = e.target.closest('.dd-opt'); if (o && +o.dataset.i !== act) mark(+o.dataset.i); });
  // preventDefault keeps an enclosing <label> from re-opening the menu
  list.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const o = e.target.closest('.dd-opt'); if (o) pick(+o.dataset.i); });
  menus.push(m); m.sync();
}
const syncMenus = () => menus.forEach(m => m.sync());
document.addEventListener('click', () => closeAllMenus());

const PLANS = [['studio', 'Studio', 1], ['br1', '1BR', 1], ['br2', '2BR', 2], ['br3', '3BR', 3], ['br4plus', '4BR+', 4]];
const BEDS = Object.fromEntries(PLANS.map(p => [p[0], p[2]]));
const AMEN = [['furnished', 'Furnished'], ['pets', 'Pets allowed'], ['inUnitLaundry', 'In-unit laundry'], ['utilitiesIncluded', 'Utilities included'],
  ['parking', 'Parking'], ['gym', 'Gym'], ['pool', 'Pool'], ['privateBath', 'Private bath per bedroom']];
const DEF = { q: '', types: [], price: 3000, dist: 5, hoods: [], lease: '', f27: false, amen: [], dealOnly: false, savedOnly: false, unk: false, car: false, pet: false, util: false, sort: 'dist' };
const HUES = [18, 205, 265, 160, 330, 45, 120, 230, 290, 0];

let CAMPUSES = [], campus, BUS = null, P = [], DEALS = [], SRC = {}, F = Object.assign({}, DEF), saved = new Set(store.get('saved', [])), shown = [], hot = null, selected = null;
/* The point distances are measured from: the campus center unless the visitor moves it. Kept in this browser only. */
let origin = null, PLACES = [], picking = false;
const from = () => origin || campus.center, fromName = () => origin ? origin.label : centerName();
const centerName = () => (campus.center.bare ? '' : 'the ') + campus.center.label;
/* Addresses look like /uf, /uf/deals and /uf/apartments#social28. scripts/stamp.mjs writes a real file for each page.
   The one-page preview has no paths, so there the same places are #deals and #apartments/social28. */
const VIEWS = ['home', 'apartments', 'compare', 'deals', 'roommates', 'subleases', 'about', 'terms', 'privacy', 'removal'];
const BOARDS = ['roommates', 'subleases'], section = v => $(BOARDS.includes(v) ? 'v-board' : 'v-' + v);   // both boards are one section
const inline = window.QUADSIDE_DATA;
const link = (to, id = campus?.id || here().c || store.get('campus', 'uiuc')) => { if (inline) return '#' + to; const [v, listing] = to.split('/'); return '/' + (id || '') + (v === 'home' ? '' : '/' + v) + (listing ? '#' + listing : ''); };
// Where the address bar points: campus id, view and listing. Old addresses (?c=uf#apartments/social28) still count.
function here() {
  const hash = location.hash.slice(1).split('/'), old = VIEWS.includes(hash[0]);
  if (inline) return { v: old ? hash[0] : 'home', listing: hash[1] || '' };
  const [c, v, l] = location.pathname.toLowerCase().replace(/(index)?\.html$/, '').split('/').filter(Boolean);
  return { c: c || new URLSearchParams(location.search).get('c'), old, v: old ? hash[0] : VIEWS.includes(v) ? v : 'home', listing: old ? hash[1] || '' : v === 'apartments' ? hash[0] || l || '' : '' };
}
function go(to) { const url = link(to); if (inline) { location.hash = to; return; } if (location.pathname + location.hash !== url) history.pushState(null, '', url); route(); }
let view = { lat: 0, lng: 0, r: 0.9 };

const perPerson = (p, k) => p.prices[k] == null ? null : (p.priceBasis === 'perUnit' && k !== 'anyPlan' ? p.prices[k] / (k === 'br4plus' && p.bigBeds || BEDS[k]) : p.prices[k]);
/* Monthly costs on top of rent. In the data, fees.carMo and petMo are per car and pet, and utilMo is per person
   (one number, or one per floor plan). Only published amounts are added; "missing" names what the listing does not say. */
const COSTS = [['car', 'I have a car', 'parking'], ['pet', 'I have a pet', 'pet rent'], ['util', 'Add required utility fees', 'utility fee']];
const costsOn = () => F.car || F.pet || F.util;
function extras(p, k) {
  const f = p.fees || {}, util = typeof f.utilMo === 'object' ? f.utilMo?.[k] : f.utilMo, parts = [], missing = [], no = p.amenitiesNo || [];
  if (F.car) f.carMo != null ? parts.push(['Parking', f.carMo]) : missing.push(no.includes('parking') ? 'no parking on site' : 'parking price not listed');
  if (F.pet) f.petMo != null ? parts.push(['Pet rent', f.petMo]) : missing.push(p.amenities.includes('pets') ? 'pet rent not listed' : 'pet policy not listed');
  if (F.util) { if (util != null) parts.push(['Required utility fee', util]); else if (!p.amenities.includes('utilitiesIncluded')) missing.push('utility costs not listed'); }
  return { parts, missing, sum: parts.reduce((a, x) => a + x[1], 0) };
}
function bestPP(p) {
  const ks = F.types.length ? F.types : Object.keys(p.prices); let best = null;
  for (const k of ks) { const v = perPerson(p, k); if (v == null) continue; const t = v + extras(p, k).sum; if (best == null || t < best.v) best = { v: t, rent: v, k, unk: false }; }
  if (best == null && F.types.length && p.prices.anyPlan != null) return { v: p.prices.anyPlan + extras(p, 'anyPlan').sum, rent: p.prices.anyPlan, k: 'anyPlan', unk: true };
  return best;
}
function match(p) {
  if (F.q) { const s = [p.name, p.address, p.manager, p.neighborhood].join(' ').toLowerCase(); if (!F.q.toLowerCase().split(/\s+/).every(w => s.includes(w))) return false; }
  if (F.dist < 5 && p.d > F.dist) return false;
  if (F.hoods.length && !F.hoods.includes(p.neighborhood)) return false;
  if (F.lease && p.priceBasis !== F.lease) return false;
  if (F.f27 && p.leaseStart !== '2027-08') return false;
  if (F.dealOnly && !p.deals.length) return false;
  if (F.savedOnly && !saved.has(p.id)) return false;
  if (F.pet && (p.amenitiesNo || []).includes('pets')) return false;
  const b = bestPP(p); if (b == null || (b.unk && !F.unk) || (F.price < 3000 && b.v > F.price)) return false;
  for (const a of F.amen) if ((p.amenitiesNo || []).includes(a) || (!p.amenities.includes(a) && !F.unk)) return false;
  return true;
}
const seed = id => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// A small drawn building in ink: towers for by-the-bed student buildings, low-rise for whole-unit rentals. Shapes vary by listing.
function thumb(p, size = 64) {
  const r = seed(p.id), tall = p.priceBasis === 'perPerson', bg = 'var(--soft)', fg = 'var(--ink)';
  const win = (x, y, w, hh, cols, rows) => { let s = ''; for (let i = 0; i < rows; i++) for (let c = 0; c < cols; c++) s += `<rect x="${x + 3 + c * ((w - 6) / cols)}" y="${y + 4 + i * ((hh - 8) / rows)}" width="${(w - 6) / cols - 2.5}" height="${(hh - 8) / rows - 2.5}" fill="${bg}"/>`; return s; };
  let body;
  if (tall) { const h1 = 34 + r % 14, h2 = 18 + (r >> 4) % 14, h3 = 14 + (r >> 8) % 16;
    body = `<rect x="22" y="${56 - h1}" width="22" height="${h1}" fill="${fg}"/>${win(22, 56 - h1, 22, h1, 2, Math.round(h1 / 7))}<rect x="9" y="${56 - h2}" width="12" height="${h2}" fill="${fg}" opacity=".55"/><rect x="45" y="${56 - h3}" width="11" height="${h3}" fill="${fg}" opacity=".55"/>`; }
  else { const roof = 14 + r % 8, w = 34 + (r >> 3) % 10, x = 32 - w / 2;
    body = `<path d="M${x} 34 32 ${34 - roof}l${w / 2} ${roof}v22H${x}z" fill="${fg}"/>${win(x + 2, 36, w - 4, 18, 3, 2)}`; }
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${body}<rect x="0" y="56" width="64" height="8" fill="${fg}" opacity=".08"/></svg>`;
}

/* ---------- Building pictures ----------
   Best available, in order: a photo we have permission to use (p.photo), Google Street View when config.js has a key,
   the public-domain aerial of the block, then the drawn icon. A picture that fails to load steps down to the next. */
const asset = path => inline ? inline.files?.[path] || '' : '/' + path;
// Buildings without their own aerial get their block cut from the bundled satellite image of campus.
const CROP_M = 330; let cropImg = null;
const satImg = () => campus.map?.satellite?.images?.find(x => x.z >= 16);
function cropOf(p) {
  const g = satImg(); if (!g) return null;
  const x = (p.lng - g.w) / (g.e - g.w), y = (g.n - p.lat) / (g.n - g.s), w = CROP_M / ((g.e - g.w) * 111320 * Math.cos(p.lat * Math.PI / 180));
  return x > w / 2 && x < 1 - w / 2 && y > w / 2 && y < 1 - w / 2 ? { g, x, y, w } : null;
}
function paintCrops() {
  watchStreet();
  document.querySelectorAll('canvas[data-tiles]:not([data-seen])').forEach(c => { c.dataset.seen = 1; tileWatch.observe(c); });
  const todo = [...document.querySelectorAll('canvas[data-crop]')]; if (!todo.length) return;
  if (!cropImg) { cropImg = new Image(); cropImg.onload = paintCrops; cropImg.src = asset(satImg().src); return; }
  if (!cropImg.complete || !cropImg.naturalWidth) return;
  for (const c of todo) { const p = P.find(q => q.id === c.dataset.crop), o = p && cropOf(p); delete c.dataset.crop; if (!o) continue;
    const W = cropImg.naturalWidth, H = cropImg.naturalHeight, w = o.w * W, h = w * c.height / c.width; c.getContext('2d').drawImage(cropImg, o.x * W - w / 2, o.y * H - h / 2, w, h, 0, 0, c.width, c.height); }
}
// Everywhere else the block comes from live USGS tiles, fetched only when the picture scrolls into view.
const canTile = () => !inline && !!campus.map?.satellite?.tiles, tilePics = new Map();
const tilePic = src => { let q = tilePics.get(src); if (!q) { q = new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; }); tilePics.set(src, q); if (tilePics.size > 300) tilePics.delete(tilePics.keys().next().value); } return q; };
async function paintTiles(c) {
  const p = P.find(q => q.id === c.dataset.tiles); if (!p) return;
  const { tiles, maxZoom: z } = campus.map.satellite, N = 2 ** z, a = p.lat * Math.PI / 180, x = (p.lng + 180) / 360 * N, y = (1 - Math.asinh(Math.tan(a)) / Math.PI) / 2 * N;
  const w = CROP_M / (40075017 * Math.cos(a) / N), h = w * c.height / c.width, k = c.width / w, x0 = x - w / 2, y0 = y - h / 2, jobs = [];
  for (let i = Math.floor(x0); i <= x0 + w; i++) for (let j = Math.floor(y0); j <= y0 + h; j++) jobs.push(tilePic(tiles.replace('{z}', z).replace('{x}', i).replace('{y}', j)).then(t => [t, i, j]));
  const got = await Promise.all(jobs); if (got.some(g => !g[0])) { setPic(c.parentElement, thumb(p)); return; }
  const g = c.getContext('2d'); for (const [t, i, j] of got) g.drawImage(t, (i - x0) * k, (j - y0) * k, k + 1, k + 1);
}
const tileWatch = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { tileWatch.unobserve(e.target); paintTiles(e.target); } }, { rootMargin: '300px' });
function pictures(p) {
  const out = [];
  // Openly licensed photos, or ones the owner gave permission for. The credit and license links are required.
  for (const f of p.photos || []) if (!inline) out.push({ src: f.url, plan: f.plan, alt: f.plan ? `Floor plan of ${p.name}: ${f.plan}` : p.name, credit: `${f.plan ? f.plan + ' · Floor plan' : 'Photo'}: ${f.by}${f.year ? ', ' + f.year : ''}`, link: f.link, license: f.license });
  if (p.aerial && asset(p.aerial)) out.push({ src: asset(p.aerial), alt: `Aerial view of the block around ${p.name}`, credit: 'Aerial of the block, 2019 · USDA, USGS', pin: true });
  else if (!p.noAerial && cropOf(p)) out.push({ crop: true, alt: `Satellite view of the block around ${p.name}`, credit: 'View of the block, 2019 · USGS', pin: true });
  else if (!p.noAerial && canTile()) out.push({ tiles: true, alt: `Satellite view of the block around ${p.name}`, credit: 'View of the block · USGS', pin: true });
  return out;
}
// Swap the picture in a box and keep its save button.
function setPic(box, pic) { if (!box) return; box.querySelectorAll(':scope > :not(button)').forEach(x => x.remove()); typeof pic === 'string' ? box.insertAdjacentHTML('afterbegin', pic) : box.prepend(pic); }
function picHTML(p, i = 0) {
  const x = pictures(p)[i]; if (!x) return thumb(p);
  if (x.crop || x.tiles) return `<canvas data-${x.crop ? 'crop' : 'tiles'}="${esc(p.id)}" width="400" height="260" role="img" aria-label="${esc(x.alt)}"></canvas><i class="spot" aria-hidden="true"></i><span class="credit">${esc(x.credit)}</span>`;
  return `<img${x.plan ? ' class="plan"' : ''} src="${esc(x.src)}" alt="${esc(x.alt)}" loading="lazy" draggable="false" data-pic="${esc(p.id)}" data-i="${i}">${x.pin ? '<i class="spot" aria-hidden="true"></i>' : ''}${creditHTML(x)}`;
}
const LICENSE = { 'CC BY-SA 4.0': 'by-sa/4.0', 'CC BY-SA 3.0': 'by-sa/3.0', 'CC BY 3.0': 'by/3.0' };
const creditHTML = x => `<span class="credit"${x.street ? ' translate="no"' : ''}>${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.credit)}</a>` : esc(x.credit)}${LICENSE[x.license] ? ` · <a href="https://creativecommons.org/licenses/${LICENSE[x.license]}/" target="_blank" rel="noopener">${esc(x.license)}</a>` : ''}</span>`;
// The open listing shows a Street View you can look around in, turned to face the building. Google does not charge for this one.
// Google's own street pictures come first: the nearest one can be a visitor's, taken inside or from the air, so look a few steps around it too.
async function findPano(p, key) {
  const at = (n, e) => fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?source=outdoor&radius=80&location=${p.lat + n / 111e3},${p.lng + e / (111e3 * Math.cos(p.lat * Math.PI / 180))}&key=${encodeURIComponent(key)}`).then(r => r.json()).catch(() => ({}));
  const near = await at(0, 0), own = m => m.status === 'OK' && /Google/.test(m.copyright || ''), far = m => Math.hypot(m.location.lat - p.lat, (m.location.lng - p.lng) * Math.cos(p.lat * Math.PI / 180));
  if (near.status !== 'OK' || own(near)) return near;
  const best = async (pts, ok) => (await Promise.all(pts.map(a => at(...a)))).filter(m => own(m) && ok(m)).sort((a, b) => far(a) - far(b))[0];
  return await best([[35, 0], [-35, 0], [0, 35], [0, -35]], () => true)
    || await best([[70, 0], [-70, 0], [0, 70], [0, -70], [70, 70], [70, -70], [-70, 70], [-70, -70]], m => far(m) * 111e3 < 80 && m.date >= '2020') || near;
}
const facing = (from, to) => { const r = Math.PI / 180, dl = (to.lng - from.lng) * r, a = from.lat * r, b = to.lat * r; return Math.round(Math.atan2(Math.sin(dl) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dl)) / r + 360) % 360; };
// Street views in the list. Google bills these above a monthly allowance and refuses them past our daily limit, so load one only when its row
// stays on screen, keep it for this visit (Google does not allow storing them), and leave the satellite picture in place when there is none.
const streetPics = new Map(), streetWait = new Map(); let streetOff = false;
async function streetPic(p, w, h) {
  const key = window.QUADSIDE_CONFIG.googleMapsKey, m = await findPano(p, key); if (m.status !== 'OK' || streetOff) return null;
  const k = Math.min(1.5, 640 / Math.max(w, h)), res = await fetch(`https://maps.googleapis.com/maps/api/streetview?size=${Math.round(w * k)}x${Math.round(h * k)}&return_error_code=true&pano=${encodeURIComponent(m.pano_id)}&heading=${facing(m.location, p)}&pitch=8&fov=80&key=${encodeURIComponent(key)}`);
  if (!res.ok) { if (res.status === 403 || res.status === 429) streetOff = true; return null; }
  const i = new Image(); i.alt = `Street view of ${p.address}`; i.draggable = false; i.src = URL.createObjectURL(await res.blob()); await i.decode(); return i;
}
const streetWatch = new IntersectionObserver(es => { for (const { target: t, isIntersecting } of es) {
  clearTimeout(streetWait.get(t)); streetWait.delete(t); if (!isIntersecting) continue;
  streetWait.set(t, setTimeout(() => {
    streetWait.delete(t); streetWatch.unobserve(t); if (selected && t.closest('.row')) { delete t.dataset.on; return; }   // the list is behind an open listing
    const p = P.find(q => q.id === t.dataset.street); if (!p) return;
    const w = t.clientWidth, h = t.clientHeight, id = `${p.id} ${w}x${h}`; if (!w) return;
    if (!streetPics.has(id)) { if (streetOff) return; streetPics.set(id, streetPic(p, w, h).catch(() => null)); }
    streetPics.get(id).then(i => { if (i && t.isConnected) setPic(t, i.cloneNode()); });
  }, 500));
} }, { threshold: 0.5 });
function watchStreet() {
  const c = window.QUADSIDE_CONFIG || {}; if (!c.googleMapsKey || !c.streetThumbs || inline || streetOff) return;
  document.querySelectorAll('.thumb[data-street]:not([data-on])').forEach(t => { t.dataset.on = 1; streetWatch.observe(t); });
}
async function lookAround(p) {
  const key = (window.QUADSIDE_CONFIG || {}).googleMapsKey, box = $('dpic'); if (!key || inline || !box || p.photos?.length) return;
  try {
    const m = await findPano(p, key);
    if (m.status !== 'OK' || selected !== p.id || !box.isConnected) return;
    box.innerHTML = `<iframe title="Street View of ${esc(p.address)}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(key)}&pano=${encodeURIComponent(m.pano_id)}&heading=${facing(m.location, p)}&pitch=8&fov=80"></iframe>`;
    drawMini(p);   // the layout widens for the street view
  } catch (e) {}   // the still picture stays
}
// Other pictures of the open listing, as a strip under the first one.
const stripHTML = p => { const n = pictures(p).length; return n < 2 || !p.photos?.length || inline ? '' : `<div class="strip" role="group" aria-label="More pictures">${pictures(p).map((x, i) => `<button type="button" data-show="${i}" aria-label="Picture ${i + 1} of ${n}" aria-pressed="${!i}">${x.plan ? `<span class="planbtn">Plan<br>${esc(x.plan)}</span>` : picHTML(p, i)}</button>`).join('')}</div>`; };
document.addEventListener('error', e => { const t = e.target; if (t.tagName !== 'IMG' || !t.dataset.pic) return; const p = P.find(x => x.id === t.dataset.pic); if (p) { setPic(t.parentElement, picHTML(p, +t.dataset.i + 1)); paintCrops(); } }, true);

/* ---------- Filters (pills + popover) ---------- */
const PILLS = [
  ['types', () => F.types.length ? PLANS.filter(p => F.types.includes(p[0])).map(p => p[1]).join(' · ') : 'Floor plan', () => F.types.length],
  ['price', () => (F.price < 3000 ? 'Under ' + money(F.price) : 'Price') + (costsOn() ? ' with fees' : ''), () => F.price < 3000 || costsOn()],
  ['dist', () => F.dist < 5 ? `Within ${F.dist} mi` : 'Distance', () => F.dist < 5],
  ['hoods', () => F.hoods.length ? F.hoods[0] + (F.hoods.length > 1 ? ' +' + (F.hoods.length - 1) : '') : 'Neighborhood', () => F.hoods.length],
  ['lease', () => [F.lease === 'perPerson' ? 'By the bed' : F.lease === 'perUnit' ? 'Whole unit' : '', F.f27 ? 'Fall 2027' : ''].filter(Boolean).join(' · ') || 'Lease', () => F.lease || F.f27],
  ['amen', () => F.amen.length ? `Amenities · ${F.amen.length}` : 'Amenities', () => F.amen.length],
  ['more', () => F.unk ? 'More · 1' : 'More', () => F.unk]
];
function drawPills() {
  const any = JSON.stringify({ ...F, sort: 'dist' }) !== JSON.stringify({ ...DEF });
  $('pills').innerHTML = PILLS.map(([k, label, on]) => `<button type="button" class="pill${on() ? ' on' : ''}" data-pop="${k}" aria-haspopup="dialog">${esc(label())} <svg class="car" width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('')
    + '<span class="vsep"></span>'
    + `<button type="button" class="pill${F.dealOnly ? ' on' : ''}" data-flag="dealOnly" aria-pressed="${F.dealOnly}">Deals</button>`
    + `<button type="button" class="pill${F.savedOnly ? ' on' : ''}" data-flag="savedOnly" aria-pressed="${F.savedOnly}">♡ Saved${savedHere() ? ' · ' + savedHere() : ''}</button>`
    + (savedHere() > 1 ? '<button type="button" class="pill" data-compare>Compare saved</button>' : '')
    + (any ? '<button type="button" class="pill clear" id="clearAll">Clear all</button>' : '');
}
const savedHere = () => P.filter(p => saved.has(p.id)).length;   // saves on other campuses are kept but not counted
let popKey = null;
function popBody(k) {
  const foot = `<div class="foot"><button type="button" class="btn link" data-reset="${k}">Clear</button><button type="button" class="btn" data-close>Done</button></div>`;
  if (k === 'types') return `<h3>Floor plan</h3><div class="chips">${chipHTML(PLANS, v => F.types.includes(v), 't')}</div><p class="hint">Prices on each listing highlight the plans you pick.</p>${foot}`;
  if (k === 'price') return `<h3>Max rent per person</h3><div class="rangeout"><b id="pOut"></b><span class="hint" style="margin:0">a month</span></div><input type="range" id="price" min="400" max="3000" step="25" value="${F.price}" aria-label="Max rent per person"><p class="hint">Whole-unit rent is split evenly by bedrooms so every listing compares fairly.</p><h3 style="margin-top:16px">Monthly cost with fees</h3>${costTicks()}<p class="hint">Adds published fees to every price here and on the map, and says so when a listing doesn't give the amount. With a pet, places that don't allow pets are hidden.</p>${foot}`;
  if (k === 'dist') return `<h3>Distance from ${esc(fromName())}</h3><div class="rangeout"><b id="dOut"></b><span class="hint" id="dWalk" style="margin:0"></span></div><input type="range" id="dist" min="0.25" max="5" step="0.25" value="${F.dist}" aria-label="Max distance"><p class="hint">Straight-line distance. <button type="button" class="tlink" data-from>Measure from somewhere else</button></p>${foot}`;
  if (k === 'from') return fromBody();
  if (k === 'hoods') return `<h3>Neighborhood</h3><div class="chips">${chipHTML(campus.neighborhoods.map(h => [h, h]), v => F.hoods.includes(v), 'h')}</div>${foot}`;
  if (k === 'lease') return `<h3>Lease</h3><div class="chips">${chipHTML([['perPerson', 'By the bed'], ['perUnit', 'Whole unit']], v => F.lease === v, 'l')}</div><p class="hint">By the bed: your own lease and rent, roommates assigned or chosen. Whole unit: one lease for the group.</p><label class="ck" style="margin-top:8px"><input type="checkbox" data-c="f27" ${F.f27 ? 'checked' : ''}> Confirmed leasing for Fall 2027</label>${foot}`;
  if (k === 'amen') return `<h3>Must have</h3>${AMEN.map(([a, l]) => `<label class="ck"><input type="checkbox" data-a="${a}" ${F.amen.includes(a) ? 'checked' : ''}> ${l}</label>`).join('')}${foot}`;
  if (k === 'more') return `<h3>More options</h3><label class="ck"><input type="checkbox" data-c="unk" ${F.unk ? 'checked' : ''}> Include unknowns</label><p class="hint">Sources often skip amenities or give one price for every plan. Turn this on to keep those listings instead of hiding them.</p>${foot}`;
}
const costTicks = () => COSTS.map(([k, l]) => `<label class="ck"><input type="checkbox" data-c="${k}" ${F[k] ? 'checked' : ''}> ${l}</label>`).join('');
function syncOuts() {
  if ($('pOut')) $('pOut').textContent = F.price >= 3000 ? 'Any price' : money(F.price);
  if ($('dOut')) { $('dOut').textContent = F.dist >= 5 ? 'Any distance' : F.dist + ' mi'; $('dWalk').textContent = F.dist >= 5 ? '' : `about ${Math.round(F.dist * 25)} min walk`; }
}
function openPop(k, btn) {
  closeAllMenus();
  if (popKey === k) return closePop();
  popKey = k; const pop = $('pop'); pop.innerHTML = popBody(k); pop.hidden = false; syncOuts();
  const r = btn.getBoundingClientRect(); pop.style.top = (r.bottom + 8) + 'px'; pop.style.left = Math.max(12, Math.min(r.left, innerWidth - pop.offsetWidth - 12)) + 'px';
}
function closePop() { popKey = null; $('pop').hidden = true; }
function apply() { store.set('filters', F); drawPills(); render(); }
$('pills').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'clearAll') { F = Object.assign({}, DEF, { sort: F.sort }); $('q').value = $('q2').value = ''; closePop(); return apply(); }
  if (b.dataset.compare != null) { go('compare'); return; }
  if (b.dataset.flag) { F[b.dataset.flag] = !F[b.dataset.flag]; return apply(); }
  if (b.dataset.pop) { e.stopPropagation(); openPop(b.dataset.pop, b); }
});
$('pop').addEventListener('click', e => {
  e.stopPropagation(); const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.close != null) return closePop();
  if (b.dataset.from != null) { const at = $('pop').getBoundingClientRect(); popKey = null; return openPop('from', { getBoundingClientRect: () => ({ bottom: at.top - 8, left: at.left }) }); }
  if (b.dataset.open) { closePop(); if (matchMedia('(max-width:860px)').matches) toggleMap(false); return openDetail(b.dataset.open); }
  if (popKey === 'from') return fromClick(b);
  if (b.dataset.reset) { const k = b.dataset.reset; if (k === 'lease') { F.lease = ''; F.f27 = false; } else if (k === 'more') F.unk = false; else if (k === 'price') { F.price = DEF.price; F.car = F.pet = F.util = false; } else F[k] = Array.isArray(DEF[k]) ? [] : DEF[k]; }
  else if (b.dataset.t) F.types = tog(F.types, b.dataset.t); else if (b.dataset.h) F.hoods = tog(F.hoods, b.dataset.h); else if (b.dataset.l) F.lease = F.lease === b.dataset.l ? '' : b.dataset.l; else return;
  $('pop').innerHTML = popBody(popKey); syncOuts(); apply();
});
$('pop').addEventListener('input', e => { const t = e.target; if (t.id === 'price') F.price = +t.value; else if (t.id === 'dist') F.dist = +t.value; else return; syncOuts(); apply(); });
$('pop').addEventListener('change', e => { const t = e.target; if (t.dataset.a) F.amen = tog(F.amen, t.dataset.a); else if (t.dataset.c) F[t.dataset.c] = t.checked; else return; apply(); });
document.addEventListener('click', () => { if (popKey) closePop(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (picking) setPicking(false); else if (popKey) closePop(); else if (selected) closeDetail(); } });

/* ---------- Distance point ---------- */
const measure = () => { for (const p of P) { p.d = miles(from(), p); p.walk = Math.round(p.d * 25); p.bike = Math.max(1, Math.round(p.d * 7.5)); } };
function setOrigin(o) {
  origin = o; store.set('origin.' + campus.id, o); measure(); showFrom(); render(); drawDeals();
  if (selected) { const top = $('detail').scrollTop; openDetail(selected); $('detail').scrollTop = top; }
}
function showFrom() { $('fromBtn').innerHTML = `Distances from <b>${esc(fromName())}</b>`; if (campus) noteMap(); }
// Bring the point into view, without moving the map when it is already visible.
function showPoint() { const W = msvg.clientWidth, H = msvg.clientHeight; if (!W || !H) return; const { X, Y } = proj(W, H, view), x = X(from().lng), y = Y(from().lat); if (x < 60 || y < 60 || x > W - 60 || y > H - 60) { view.lat = from().lat; view.lng = from().lng; unpress(); drawMap(); } }
function setPicking(on) { picking = on; mapEl.classList.toggle('picking', on); $('pickbar').hidden = !on; }
const canLookUp = !inline;
function fromList(q) {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = t => w.every(x => t.toLowerCase().includes(x));
  const a = PLACES.filter(x => hit(x.name + ' ' + (x.aka || ''))).map(x => [x.name, x.aka || 'Campus', x]);
  const b = w.length ? P.filter(p => hit(p.name + ' ' + p.address)).map(p => [p.name, p.address, p]) : [];
  const all = [...a, ...b].slice(0, w.length ? 12 : 40); fromHits = all;
  return all.map(([n, sub], i) => `<button type="button" class="fopt" data-hit="${i}"><b>${esc(n)}</b><small>${esc(sub)}</small></button>`).join('')
    || `<p class="hint">${canLookUp ? 'No match by name. Press Enter to look it up as an address.' : 'No match by name. Address lookup only works on the hosted site, so in this preview pick the spot on the map.'}</p>`;
}
let fromHits = [];
function fromBody() {
  return `<h3>Measure distances from</h3><form id="fromForm" class="ffind"><input type="search" id="fromQ" autocomplete="off" placeholder="${canLookUp ? 'Building, apartment or address' : 'Building or apartment'}" aria-label="Find a place to measure from">${canLookUp ? '<button type="submit" class="btn sm">Find</button>' : ''}</form>
   <div class="flist" id="fromHits">${fromList('')}</div>
   <p class="hint" id="fromMsg" role="status">${canLookUp ? 'Addresses are looked up with OpenStreetMap. Your point is only saved in this browser.' : 'Your point is only saved in this browser.'}</p>
   <div class="foot"><button type="button" class="btn link" data-home ${origin ? '' : 'disabled'}>Back to ${esc(centerName())}</button><button type="button" class="btn" data-pick>Pick on map</button></div>`;
}
function fromClick(b) {
  if (b.dataset.home != null) { closePop(); setOrigin(null); return showPoint(); }
  if (b.dataset.pick != null) { closePop(); if ($('split').classList.contains('nomap')) setMapHidden(false); if (matchMedia('(max-width:860px)').matches) toggleMap(true); return setPicking(true); }
  if (b.dataset.hit) { const [n, , o] = fromHits[+b.dataset.hit]; closePop(); setOrigin({ lat: o.lat, lng: o.lng, label: n }); showPoint(); }
}
$('fromBtn').addEventListener('click', e => { e.stopPropagation(); openPop('from', e.currentTarget); });
$('pickbar').addEventListener('click', e => { if (e.target.closest('button')) setPicking(false); });
$('pop').addEventListener('input', e => { if (e.target.id === 'fromQ') $('fromHits').innerHTML = fromList(e.target.value); });
$('pop').addEventListener('submit', async e => {
  e.preventDefault(); const q = $('fromQ').value.trim(), msg = $('fromMsg'); if (!q) return;
  if (fromHits.length === 1 || !canLookUp) { if (fromHits.length) $('fromHits').querySelector('button').click(); return; }
  msg.textContent = 'Looking that up…';
  try {
    const c = campus.center, dy = .15, dx = .2;
    const j = await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&bounded=1&viewbox=' + [c.lng - dx, c.lat + dy, c.lng + dx, c.lat - dy].join(',') + '&q=' + encodeURIComponent(q))).json();
    if (!$('fromQ')) return;
    const seen = new Set(); fromHits = j.map(x => { const a = x.display_name.split(', '), n = /^\d+$/.test(a[0]) ? a[0] + ' ' + a[1] : a[0]; return [n, a.slice(/^\d+$/.test(a[0]) ? 2 : 1, 5).join(', '), { lat: +x.lat, lng: +x.lon }]; }).filter(h => { const k = h[0] + h[1]; return !seen.has(k) && seen.add(k); });
    if (!fromHits.length) { msg.textContent = 'Nothing found near campus. Try adding the city, or pick the spot on the map.'; return; }
    msg.textContent = 'Choose the right one. Results © OpenStreetMap contributors.';
    $('fromHits').innerHTML = fromHits.map(([n, sub], i) => `<button type="button" class="fopt" data-hit="${i}"><b>${esc(n)}</b><small>${esc(sub)}</small></button>`).join('');
  } catch (err) { if ($('fromMsg')) msg.textContent = 'Address lookup is not responding. Pick the spot on the map instead.'; }
});

/* ---------- List ---------- */
function rungs(p) {
  const sel = new Set(F.types);
  const r = PLANS.filter(([k]) => p.prices[k] != null).map(([k, l]) => `<span class="rung${sel.has(k) ? ' sel' : ''}">${l} <b>${money(p.prices[k])}</b></span>`);
  if (p.prices.anyPlan != null) r.push(`<span class="rung">Any plan from <b>${money(p.prices.anyPlan)}</b></span>`);
  return r.join('');
}
function costLine(p, b) {
  if (!costsOn() || !b) return ''; const x = extras(p, b.k), l = PLANS.find(q => q[0] === b.k)?.[1];
  return `<div class="costl">${x.parts.length ? `<b>${money(b.v)}</b> a month per person${l ? ` in a ${l === 'Studio' ? 'studio' : l}` : ''}, with ${x.parts.map(q => q[0].toLowerCase()).join(' and ')}` : ''}${x.missing.length ? `<span>${x.parts.length ? ' · ' : ''}${x.missing.join(', ')}</span>` : ''}${!x.parts.length && !x.missing.length ? 'Utilities included in rent' : ''}</div>`;
}
function setSaved(id) {
  saved.has(id) ? saved.delete(id) : saved.add(id); store.set('saved', [...saved]); const on = saved.has(id);
  document.querySelectorAll(`[data-save="${CSS.escape(id)}"]`).forEach(b => { b.textContent = on ? '♥' : '♡'; b.setAttribute('aria-pressed', on); });
  drawPills(); if (F.savedOnly) render();
}
function rowHTML(p) {
  const age = ageDays(p.seen), real = p.deals.find(d => d.kind !== 'flag'), b = bestPP(p);
  const badges = [real ? `<span class="badge deal">${esc(real.text)}</span>` : p.deals.length ? '<span class="badge deal">Special advertised</span>' : '',
    `<span class="badge">${p.priceBasis === 'perPerson' ? 'By the bed' : 'Whole unit'}</span>`,
    ...AMEN.filter(([k]) => p.amenities.includes(k)).slice(0, 3).map(a => `<span class="badge">${a[1]}</span>`),
    p.bus?.[0] && p.quadWalk > 12 ? `<span class="badge">Bus ${p.bus[0].ride} min</span>` : '',
    age > STALE ? `<span class="badge stale">Price seen ${age} days ago</span>` : ''].join('');
  return `<article class="row${hot === p.id ? ' hot' : ''}" data-id="${esc(p.id)}" tabindex="0" aria-label="${esc(p.name)}">
   <div class="thumb"${p.photos?.length ? '' : ` data-street="${esc(p.id)}"`}>${picHTML(p)}<button type="button" class="rheart" data-save="${esc(p.id)}" aria-pressed="${saved.has(p.id)}" aria-label="Save ${esc(p.name)}">${saved.has(p.id) ? '♥' : '♡'}</button></div>
   <div><h3>${esc(p.name)}<span>${p.d.toFixed(1)} mi · ${p.walk} min walk</span></h3>
   <div class="where">${esc(p.neighborhood)}${p.manager ? ' · ' + esc(p.manager) : ''}${b && p.priceBasis === 'perUnit' && F.types.some(t => BEDS[t] > 1) ? ` · from ${money(b.v)}/person split` : ''}</div>
   <div class="ladder">${rungs(p)}</div>${costLine(p, b)}<div class="badges">${badges}</div></div></article>`;
}
function render() {
  shown = P.filter(match);
  const real = p => p.deals.some(d => d.kind !== 'flag');
  const key = { dist: (a, b) => a.d - b.d, price: (a, b) => (bestPP(a)?.v ?? 1e9) - (bestPP(b)?.v ?? 1e9),
    deal: (a, b) => real(b) - real(a) || b.deals.length - a.deals.length || a.d - b.d, name: (a, b) => a.name.localeCompare(b.name) }[F.sort];
  shown.sort(key);
  $('sort').value = F.sort; syncMenus();
  $('count').textContent = shown.length === P.length ? `${P.length} places near ${campus.short}` : `${shown.length} of ${P.length} places`;
  const prices = shown.map(p => bestPP(p)?.v).filter(v => v != null);
  $('countSub').textContent = prices.length ? `From ${money(Math.min(...prices))} a month per person${costsOn() ? ', with the fees you picked' : ' · prices by floor plan'}` : '';
  $('list').innerHTML = shown.length ? shown.map(rowHTML).join('')
    : `<div class="empty"><b>Nothing matches all of that.</b><br>Try a higher price, a wider distance, or turn on "Include unknowns" under More.<br><br><button class="btn" type="button" id="reset2">Clear filters</button></div>`;
  paintCrops(); drawMap();
}
$('list').addEventListener('click', e => {
  const h = e.target.closest('[data-save]'); if (h) return setSaved(h.dataset.save);
  if (e.target.id === 'reset2') { F = Object.assign({}, DEF); $('q').value = $('q2').value = ''; return apply(); }
  const r = e.target.closest('.row'); if (r) openDetail(r.dataset.id);
});
$('list').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('button')) { const r = e.target.closest('.row'); if (r) openDetail(r.dataset.id); } });
$('list').addEventListener('mouseover', e => { const id = e.target.closest('.row')?.dataset.id || null; if (id !== hot) { hot = id; drawMap(); } });
$('list').addEventListener('mouseleave', () => { hot = null; drawMap(); });
$('sort').addEventListener('change', e => { F.sort = e.target.value; apply(); });
for (const id of ['q', 'q2']) $(id).addEventListener('input', e => { F.q = e.target.value; $(id === 'q' ? 'q2' : 'q').value = F.q; if (here().v !== 'apartments' && id === 'q') go('apartments'); apply(); });

/* ---------- Bus to campus ----------
   Direct weekday buses from stops within an 8 minute walk, from the transit district's published schedule. */
function busFor(p) {
  if (!BUS) return []; const best = {};
  for (const s of BUS.stops) { const walk = Math.max(1, Math.round(miles(p, s) * 25)); if (walk > 8) continue;
    for (const [n, name, ride, trips] of s.routes) { const x = { n, name, stop: s.name, walk, ride: Math.max(1, ride), every: Math.max(5, Math.round(720 / trips / 5) * 5) }; x.t = walk + x.ride + x.every / 2; if (!best[n] || x.t < best[n].t) best[n] = x; } }
  return Object.values(best).sort((a, b) => a.t - b.t).slice(0, 3);
}
function busHTML(p) {
  if (!BUS) return '';
  const rows = p.bus.map(b => `<li><b class="route">${esc(b.n)}</b><div><b>${esc(b.name)}</b> from ${esc(b.stop)}<small>${b.walk} min walk to the stop, ${b.ride} min ride, about every ${b.every} min</small></div></li>`).join('');
  return `<h3 class="dh">Bus to ${esc(centerName())}</h3>${rows ? `<ul class="bus">${rows}</ul>` : '<p class="quiet">No direct weekday bus found from a stop within an 8 minute walk.</p>'}<p class="quiet">${p.quadWalk <= 12 ? `Walking takes about ${p.quadWalk} min, so you may not need the bus. ` : ''}${esc(BUS.schedule)}; check <a href="${esc(BUS.url)}" target="_blank" rel="noopener">${esc(new URL(BUS.url).host)}</a> for the current one. ${esc(BUS.credit)}.</p>`;
}
function costHTML(p) {
  const b = bestPP(p); if (!b) return ''; const x = extras(p, b.k), f = p.fees || {}, l = PLANS.find(q => q[0] === b.k)?.[1] || 'Any plan';
  const row = (a, v) => `<tr><td>${a}</td><td class="n">${v}</td></tr>`;
  return `<h3 class="dh">Your monthly cost</h3><div class="ticks" id="dCosts">${costTicks()}</div><table class="ptable"><tbody>${row(`${l} rent, per person`, money(b.rent))}${x.parts.map(q => row(q[0], q[1] ? money(q[1]) : 'Included')).join('')}${x.missing.map(m => row(m[0].toUpperCase() + m.slice(1), 'Ask')).join('')}${costsOn() ? row('<b>Total a month</b>', money(b.v) + (x.missing.length ? '+' : '')) : ''}</tbody></table>${F.pet && f.petOnce ? `<p class="quiet">Plus a one-time pet fee of ${money(f.petOnce)}.</p>` : ''}${F.pet && (p.amenitiesNo || []).includes('pets') ? '<p class="quiet">This place does not allow pets.</p>' : ''}`;
}
/* ---------- Report wrong info ---------- */
const REPORT = [['price', 'Price'], ['amenities', 'Amenities or fees'], ['location', 'Location'], ['deal', 'Deal'], ['closed', 'Not available'], ['other', 'Something else']];
let rField = 'price';
const reportHTML = () => `<form class="report" id="reportForm"><b>What is wrong?</b><div class="chips" id="repChips">${chipHTML(REPORT, v => v === rField, 'r')}</div><label class="vh" for="repText">Details</label><textarea id="repText" rows="3" minlength="3" maxlength="600" required placeholder="What should it say? A link helps. Please leave out personal details."></textarea><div class="inline"><button type="submit" class="btn sm">Send report</button><span class="note" id="repMsg" role="status"></span></div></form>`;
async function sendReport() {
  const cfg = window.QUADSIDE_CONFIG || {}, msg = $('repMsg'), details = $('repText').value.trim(); if (details.length < 3) { msg.textContent = 'Add a few words first.'; return; }
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) { msg.textContent = 'Reports can only be sent from the live site, not this preview.'; return; }
  msg.textContent = 'Sending…';
  try {
    const res = await fetch(cfg.supabaseUrl + '/rest/v1/listing_reports', { method: 'POST', headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ campus: campus.id, listing: selected, field: rField, details }) });
    if (!res.ok) throw new Error(res.status);
    $('reportBox').innerHTML = '<p class="quiet" role="status">Thank you. We will check it against the leasing office.</p>';
  } catch (err) { if ($('repMsg')) msg.textContent = 'That did not send. Your text is still here, so try again in a minute.'; }
}
// Listing corrections and takedowns from owners, stored with the other reports.
$('removalForm').addEventListener('submit', async e => {
  e.preventDefault(); const cfg = window.QUADSIDE_CONFIG || {}, msg = $('rmvMsg'), v = id => $(id).value.trim();
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) { msg.textContent = 'Requests can only be sent from the live site, not this preview.'; return; }
  const details = `REMOVAL OR CORRECTION\nProperty: ${v('rmvWhat')}\nFrom: ${v('rmvWho')}\n${v('rmvText')}`.slice(0, 600); msg.textContent = 'Sending…';
  try {
    const res = await fetch(cfg.supabaseUrl + '/rest/v1/listing_reports', { method: 'POST', headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ campus: campus.id, listing: 'removal-request', field: 'other', details }) });
    if (!res.ok) throw new Error(res.status); e.target.reset(); msg.textContent = 'Sent. We will act on it and reply to the contact you gave.';
  } catch (err) { msg.textContent = 'That did not send. Your text is still here, so try again in a minute.'; }
});
async function shareListing(btn) {
  if (inline) { btn.textContent = 'Works on the live site'; return; }
  const url = location.origin + link('apartments/' + encodeURIComponent(selected));
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: document.title, url }); await navigator.clipboard.writeText(url); btn.textContent = 'Link copied'; }
  catch (e) { if (e.name !== 'AbortError') btn.textContent = 'Copy it from the address bar'; }
}

/* ---------- Detail panel ---------- */
const NOT = { furnished: 'Unfurnished', pets: 'No pets', inUnitLaundry: 'No in-unit laundry', utilitiesIncluded: 'Utilities not included', parking: 'No on-site parking', gym: 'No gym', pool: 'No pool', privateBath: 'Shared bathrooms' };
function amenHTML(p) {
  const no = p.amenitiesNo || [], info = p.amenityInfo || {}, quiet = [];
  const rows = AMEN.map(([k, l]) => {
    const st = p.amenities.includes(k) ? 'y' : no.includes(k) ? 'x' : info[k] ? 'q' : null;
    if (!st) { quiet.push(l.toLowerCase()); return ''; }
    return `<li class="${st}">${st === 'q' ? '<span class="vh">Unclear: </span>' : ''}<b>${st === 'x' ? NOT[k] : l}</b>${info[k] ? `<small>${esc(info[k])}</small>` : ''}</li>`;
  }).join('');
  return `${rows ? `<ul class="amen">${rows}</ul>` : ''}${quiet.length ? `<p class="quiet">Not mentioned by the listing: ${quiet.join(', ')}.</p>` : ''}`;
}
// The address bar follows the open listing: opening adds a step for the Back button, switching listings replaces it.
function setURL(id) {
  const at = here(); if (at.v !== 'apartments' || safeDecode(at.listing) === (id || '')) return;
  try { history[id && !at.listing ? 'pushState' : 'replaceState'](null, '', link('apartments' + (id ? '/' + encodeURIComponent(id) : ''))); } catch (e) {}
}
function openDetail(id) {
  const p = P.find(x => x.id === id); if (!p) return; selected = id; setURL(id);
  const s = SRC[p.source] || { name: 'Source', url: '#' }, age = ageDays(p.seen);
  const rows = PLANS.filter(([k]) => p.prices[k] != null).map(([k, l]) => {
    const pp = perPerson(p, k);
    return `<tr><td>${l}</td><td class="n">${money(p.prices[k])}</td><td class="s">${p.priceBasis === 'perPerson' ? (BEDS[k] > 1 ? 'per person' : 'a month') : (BEDS[k] > 1 ? `≈${money(pp)} per person` : 'a month')}</td></tr>`;
  }).join('') + (p.prices.anyPlan != null ? `<tr><td>Any plan</td><td class="n">${money(p.prices.anyPlan)}</td><td class="s">${p.priceBasis === 'perPerson' ? 'per person' : 'a month'}</td></tr>` : '');
  const d = $('detail');
  d.innerHTML = `<div class="dtop"><button type="button" class="btn ghost" id="dBack">← Back to list</button><span class="inline"><button type="button" class="btn ghost" id="dShare">Copy link</button><button type="button" class="heart" data-save="${esc(p.id)}" aria-pressed="${saved.has(p.id)}" aria-label="Save">${saved.has(p.id) ? '♥' : '♡'}</button></span></div>
   <div class="heroes"><div class="hero pic" id="dpic">${picHTML(p)}</div><div class="hero"><svg id="mini" width="100%" height="100%" role="img" aria-label="Location of ${esc(p.name)}"></svg></div></div>
   ${stripHTML(p)}<div class="looks">${p.listingUrl ? `<a class="btn ghost" href="${esc(p.listingUrl)}" target="_blank" rel="noopener">See the landlord's page ↗</a>` : ''}<a class="btn ghost" href="https://www.google.com/maps/@?api=1&amp;map_action=pano&amp;viewpoint=${p.lat},${p.lng}" target="_blank" rel="noopener">Look around on Street View ↗</a></div>
   <h2>${esc(p.name)}</h2><div class="where" style="font-size:15px;margin-top:4px">${esc(p.address)}${p.manager ? ' · ' + esc(p.manager) : ''}</div>
   <div class="facts"><span><b>${p.d.toFixed(1)} mi</b> from ${esc(fromName())}</span><span><b>${p.walk} min</b> walk</span><span><b>${p.bike} min</b> bike</span><span>${p.priceBasis === 'perPerson' ? 'Leases by the bed' : 'Leases the whole unit'}</span>${p.leaseStart === '2027-08' ? '<span>Leasing for Fall 2027</span>' : ''}<span>${esc(p.neighborhood)}</span></div>
   ${p.deals.map(x => `<div class="dealbox">${esc(x.text)}</div>`).join('')}
   <table class="ptable"><thead><tr><th>Floor plan</th><th style="text-align:right">From</th><th style="text-align:right">Basis</th></tr></thead><tbody>${rows}</tbody></table>
   ${costHTML(p)}
   <h3 class="dh">Amenities</h3>${amenHTML(p)}
   ${busHTML(p)}
   ${p.note ? `<p style="margin:0 0 18px">${esc(p.note)}</p>` : ''}
   <div class="srcbox">Prices from <a href="${esc(s.url || p.listingUrl)}" target="_blank" rel="noopener">${s.url ? esc(s.name) : `${esc(p.name)}'s own website`}</a>, seen ${ageText(age)}${age > STALE ? ' <b style="color:var(--warn)">(may be out of date)</b>' : ''}. ${p.listingUrl && s.url && p.listingUrl !== s.url ? `Amenities from <a href="${esc(p.listingUrl)}" target="_blank" rel="noopener">this listing page</a>, looked up in December 2026. ` : ''}Confirm prices and policies with the leasing office.</div><div class="srcbox" style="border:0;padding-top:4px">Quadmere is not affiliated with this property, its owner or ${esc(campus.name)}.</div><div id="reportBox"><button type="button" class="tlink" id="dReport">Report wrong info</button></div>`;
  d.hidden = false; d.scrollTop = 0;
  drawMini(p); paintCrops(); drawMap(); lookAround(p);
}
function closeDetail() { const id = selected; selected = null; setURL(null); $('detail').hidden = true; drawMap();  watchStreet(); if (id) document.querySelector(`.row[data-id="${CSS.escape(id)}"]`)?.focus(); }
$('detail').addEventListener('click', e => {
  if (e.target.closest('#dBack')) return closeDetail();
  const h = e.target.closest('[data-save]'); if (h) return setSaved(h.dataset.save);
  const sw = e.target.closest('[data-show]'); if (sw) { const p = P.find(q => q.id === selected); $('dpic').innerHTML = picHTML(p, +sw.dataset.show); paintCrops(); document.querySelectorAll('.strip button').forEach(b => b.setAttribute('aria-pressed', b === sw)); return; }
  const sh = e.target.closest('#dShare'); if (sh) return shareListing(sh);
  if (e.target.closest('#dReport')) { rField = 'price'; $('reportBox').innerHTML = reportHTML(); $('repText').focus({ preventScroll: true }); $('reportBox').scrollIntoView({ block: 'nearest' }); return; }
  const c = e.target.closest('[data-r]'); if (c) { rField = c.dataset.r; $('repChips').innerHTML = chipHTML(REPORT, v => v === rField, 'r'); }
});

$('detail').addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'reportForm') sendReport(); });
$('detail').addEventListener('change', e => { const k = e.target.dataset.c; if (!k) return; F[k] = e.target.checked; const top = $('detail').scrollTop; apply(); openDetail(selected); $('detail').scrollTop = top; document.querySelector(`#dCosts [data-c="${k}"]`)?.focus({ preventScroll: true }); });

/* ---------- Map ---------- */
const msvg = $('msvg'), mapEl = $('map');
function proj(W, H, v) { const ppm = Math.min(W, H) / 2 / v.r, kx = Math.cos(v.lat * Math.PI / 180) * 69.17;
  return { ppm, X: lng => W / 2 + (lng - v.lng) * kx * ppm, Y: lat => H / 2 - (lat - v.lat) * 69 * ppm, inv: (x, y) => ({ lng: v.lng + (x - W / 2) / (kx * ppm), lat: v.lat - (y - H / 2) / (69 * ppm) }) }; }
let STREETS = null, basemap = store.get('basemap', 'map');
// Real street lines from the US Census. Each street is {n, k, pts:[[lat,lng],…], box}.
function setStreets(j) {
  STREETS = []; if (!j) return;
  for (const [k, w] of [['local', 0], ['art', 1], ['major', 2]]) for (const [n, lines] of j[k] || []) for (const pts of lines) {
    const la = pts.map(p => p[0]), ln = pts.map(p => p[1]);
    STREETS.push({ n: n.replace(/^[NSEW] /, ''), k: w, pts, box: [Math.min(...la), Math.min(...ln), Math.max(...la), Math.max(...ln)] });
  }
}
function baseLayer(W, H, v, labels = true, sat = false) {
  const { ppm, X, Y, inv } = proj(W, H, v), m = campus.map || {}, C = from(), Q = campus.center; let s = sat ? '' : `<rect width="${W}" height="${H}" fill="var(--land)"/>`;
  const halo = sat ? 'fill="#fff" paint-order="stroke" stroke="#000" stroke-opacity=".7" stroke-width="3.5"' : 'fill="var(--mute)" paint-order="stroke" stroke="var(--land)" stroke-width="3"';
  if (!sat) for (const a of m.areas || []) s += `<rect x="${X(a.lng[0])}" y="${Y(a.lat[1])}" width="${X(a.lng[1]) - X(a.lng[0])}" height="${Y(a.lat[0]) - Y(a.lat[1])}" rx="${Math.min(14, ppm * 0.03)}" fill="var(--${a.kind})"/>`;
  const nw = inv(0, 0), se = inv(W, H), vis = (STREETS || []).filter(r => (r.k || v.r < 1.4) && r.box[0] < nw.lat && r.box[2] > se.lat && r.box[1] < se.lng && r.box[3] > nw.lng);
  const wid = [3.5, 5, 7].map(w => w * Math.max(0.55, Math.min(1.5, 1.15 / Math.sqrt(v.r))));
  if (!sat) {
    const d = ['', '', '']; for (const r of vis) d[r.k] += 'M' + r.pts.map(p => X(p[1]).toFixed(1) + ' ' + Y(p[0]).toFixed(1)).join('L');
    const line = (k, c, w) => d[k] ? `<path d="${d[k]}" fill="none" stroke="var(--${c})" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>` : '';
    s += [0, 1, 2].map(k => line(k, 'roadline', wid[k] + 2)).join('') + [0, 1, 2].map(k => line(k, 'road', wid[k])).join('');
  }
  const ink = sat ? '#fff' : 'var(--acc)';
  for (const rr of [0.5, 1, 2, 3, 5]) { if (rr * ppm < 30 || rr > v.r * 2.2) continue; s += `<circle cx="${X(C.lng)}" cy="${Y(C.lat)}" r="${rr * ppm}" fill="none" stroke="${ink}" stroke-opacity="${sat ? .7 : .35}" stroke-width="1.2" stroke-dasharray="3 5"/><text x="${X(C.lng) + rr * ppm * 0.707 + 4}" y="${Y(C.lat) - rr * ppm * 0.707 - 4}" font-size="11" font-weight="700" ${sat ? halo : 'fill="var(--acc)" opacity=".8"'}>${rr} mi</text>`; }
  if (labels) {
    // One label per street name, on its longest visible straight piece, skipping any that would overlap.
    const best = {}, boxes = [];
    for (const r of vis) { if (!r.n || (!r.k && v.r > 0.55) || (r.k === 1 && v.r > 2.6)) continue;
      for (let i = 1; i < r.pts.length; i++) {
        let x1 = X(r.pts[i - 1][1]), y1 = Y(r.pts[i - 1][0]), x2 = X(r.pts[i][1]), y2 = Y(r.pts[i][0]);
        const cl = (x, a, b) => Math.max(a, Math.min(b, x)); if (Math.max(x1, x2) < 20 || Math.min(x1, x2) > W - 20 || Math.max(y1, y2) < 20 || Math.min(y1, y2) > H - 20) continue;
        const t = Math.abs(x2 - x1) > Math.abs(y2 - y1) ? [cl(x1, 20, W - 20), cl(x2, 20, W - 20)].map(x => (x - x1) / (x2 - x1)) : [cl(y1, 20, H - 20), cl(y2, 20, H - 20)].map(y => (y - y1) / (y2 - y1));
        const q = t.map(u => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u]), len = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
        if (!best[r.n] || len > best[r.n].len) best[r.n] = { len, k: r.k, x: (q[0][0] + q[1][0]) / 2, y: (q[0][1] + q[1][1]) / 2, a: Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI };
      } }
    for (const [n, b] of Object.entries(best).sort((p, q) => q[1].k - p[1].k || q[1].len - p[1].len)) {
      const w = n.length * 6.2, a = b.a > 90 ? b.a - 180 : b.a < -90 ? b.a + 180 : b.a; if (b.len < Math.min(w * .6, 45) || b.x < 14 || b.x > W - 14 || b.y < 14 || b.y > H - 14) continue;
      const c = Math.abs(Math.cos(a * Math.PI / 180)), z = Math.abs(Math.sin(a * Math.PI / 180)), hw = (w * c + 12 * z) / 2 + 6, hh = (w * z + 12 * c) / 2 + 6, bx = [b.x - hw, b.y - hh, b.x + hw, b.y + hh];
      if (boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue; boxes.push(bx);
      s += `<text x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" dy=".35em" text-anchor="middle" font-size="11" font-weight="600" ${halo} transform="rotate(${a.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)})">${esc(n)}</text>`;
    }
    for (const t of m.places || []) { if (t.minR && v.r < t.minR) continue; const x = X(t.lng), y = Y(t.lat); if (x > 30 && x < W - 30 && y > 20 && y < H - 20) s += `<text x="${x}" y="${y}" text-anchor="middle" font-size="${t.big ? 15 : 12}" font-weight="800" letter-spacing=".12em" ${sat ? halo : 'fill="var(--mute)" opacity=".55"'}>${esc(t.label)}</text>`; }
  }
  // The campus center: a dot when distances start there, just its name once the point has moved.
  const qx = X(Q.lng), qy = Y(Q.lat), qr = sat ? 6 : Math.max(6, ppm * 0.03), qt = origin ? 4 : qr + 15;
  if (!origin) s += `<circle cx="${qx}" cy="${qy}" r="${qr}" fill="${sat ? '#fff' : 'var(--quad)'}" stroke="${sat ? '#000' : 'var(--bg)'}" stroke-width="2"/>`;
  if (labels) s += `<text x="${qx}" y="${qy + qt}" text-anchor="middle" font-size="12" font-weight="800" ${sat ? halo : 'fill="var(--ink)" paint-order="stroke" stroke="var(--land)" stroke-width="4"'}>${esc(Q.label)}</text>`;
  return { s, X, Y, ppm };
}
/* Satellite: bundled USGS images under the pins, plus sharper live tiles from USGS outside the campus image when zoomed in. */
const satEl = $('sat'), satCache = new Map(), sat = () => basemap === 'sat' && !!campus.map?.satellite;
function satPic(key, src) { let i = satCache.get(key); if (!i) { i = new Image(); i.alt = ''; i.draggable = false; i.onerror = () => { i.style.visibility = 'hidden'; }; i.src = src; satCache.set(key, i); satEl.append(i); } return i; }
function drawSat(W, H, v) {
  satEl.hidden = !sat(); if (satEl.hidden) return;
  const c = campus.map.satellite, { X, Y, inv } = proj(W, H, v), keep = new Set();
  const put = (key, src, n, w, s, e, z) => { const i = satPic(key, src), x = X(w), y = Y(n); keep.add(key); i.hidden = false; i.style.cssText += `;left:${x}px;top:${y}px;width:${X(e) - x + .6}px;height:${Y(s) - y + .6}px;z-index:${z}`; };
  for (const g of c.images || []) if (g.z < 15 || v.r < 3) put(g.src, asset(g.src), g.n, g.w, g.s, g.e, g.z);
  const own = !!c.images?.length;
  if (c.tiles && !inline && (v.r < 1.7 || !own)) {
    const z = own || v.r < 1.7 ? c.maxZoom : v.r < 3.4 ? c.maxZoom - 1 : c.maxZoom - 2, N = 2 ** z, tx = l => (l + 180) / 360 * N, ty = a => (1 - Math.asinh(Math.tan(a * Math.PI / 180)) / Math.PI) / 2 * N, ln = x => x / N * 360 - 180, la = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI;
    const a = inv(0, 0), b = inv(W, H), hi = own && c.images.find(g => g.z >= z);
    for (let x = Math.floor(tx(a.lng)); x <= tx(b.lng); x++) for (let y = Math.floor(ty(a.lat)); y <= ty(b.lat); y++) {
      const n = la(y), s = la(y + 1), w = ln(x), e = ln(x + 1); if (hi && n <= hi.n && s >= hi.s && w >= hi.w && e <= hi.e) continue;
      put(`${z}/${x}/${y}`, c.tiles.replace('{z}', z).replace('{x}', x).replace('{y}', y), n, w, s, e, 15);
    }
  }
  for (const [k, i] of satCache) if (!keep.has(k)) { i.hidden = true; if (satCache.size > 250 && k.includes('/') && !k.includes('.')) { i.remove(); satCache.delete(k); } }
}
function setBasemap(b) { basemap = b; store.set('basemap', b); document.querySelectorAll('[data-base]').forEach(x => x.setAttribute('aria-pressed', x.dataset.base === b)); mapEl.classList.toggle('sat', sat()); noteMap(); drawMap(); }
const noteMap = () => { $('mapnote').textContent = (sat() ? campus.map.satellite.credit : campus.streetCredit || 'Streets: US Census') + ' · drag the target to measure from anywhere'; };
document.querySelectorAll('[data-base]').forEach(b => b.addEventListener('click', () => setBasemap(b.dataset.base)));
// Dragging and zooming redraw at most once per frame.
let frame = 0; const queueMap = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; drawMap(); }); };
let pinGroups = [];
// Clicking a shared pin zooms until its places separate; places on the same spot are listed instead.
function openGroup(ids, x, y) {
  const ps = ids.map(i => P.find(p => p.id === i)).filter(Boolean), la = ps.map(p => p.lat), ln = ps.map(p => p.lng), lo = Math.min, hi = Math.max;
  const spread = hi((hi(...la) - lo(...la)) * 69, (hi(...ln) - lo(...ln)) * 53);
  if (spread > .03 && view.r > .2) { view = { lat: (hi(...la) + lo(...la)) / 2, lng: (hi(...ln) + lo(...ln)) / 2, r: clampR(hi(.16, lo(view.r * .6, spread * .75))) }; unpress(); return drawMap(); }
  closeAllMenus(); popKey = 'group'; const pop = $('pop');
  pop.innerHTML = `<h3>${ps.length} places here</h3><div class="flist">${ps.map(p => `<button type="button" class="fopt" data-open="${esc(p.id)}"><b>${esc(p.name)}</b><small>${bestPP(p) ? 'From ' + money(bestPP(p).v) + ' per person · ' : ''}${esc(p.address)}</small></button>`).join('')}</div>`;
  pop.hidden = false; pop.style.left = hi(12, lo(x - 60, innerWidth - pop.offsetWidth - 12)) + 'px'; pop.style.top = hi(12, lo(y + 10, innerHeight - pop.offsetHeight - 12)) + 'px';
}
function drawMap() {
  if (!campus) return;
  const W = msvg.clientWidth, H = msvg.clientHeight; if (!W || !H) return;
  drawSat(W, H, view); const { s: base, X, Y } = baseLayer(W, H, view, true, sat()); let s = base;
  const on = new Set(shown.map(p => p.id)), tags = view.r <= 1.6;
  for (const p of P) if (!on.has(p.id)) { const x = X(p.lng), y = Y(p.lat); if (x > -5 && y > -5 && x < W + 5 && y < H + 5) s += `<circle cx="${x}" cy="${y}" r="3.5" fill="var(--mute)" opacity=".35"/>`; }
  const pri = p => (p.id === selected || p.id === hot ? -2 : 0) + (p.deals.some(d => d.kind !== 'flag') ? -1 : 0);
  const order = shown.slice().sort((a, b) => pri(a) - pri(b) || (bestPP(a)?.v ?? 1e9) - (bestPP(b)?.v ?? 1e9));
  const groups = [], dots = [], pins = [], hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const tag = (x, y, txt, dark, act, attr, title) => { const w = txt.length * 7.4 + 18;
    pins.push(`<g class="tagpin" ${attr}><title>${esc(title)}</title><path d="M${x - w / 2 + 13} ${y - 31}h${w - 26}a13 13 0 0 1 0 26h${-((w - 26) / 2 - 5)}l-5 5-5-5h${-((w - 26) / 2 - 5)}a13 13 0 0 1 0-26z" fill="${dark ? 'var(--ink)' : 'var(--card)'}" stroke="${act ? 'var(--bg)' : dark ? 'var(--ink)' : 'var(--line)'}" stroke-width="${act ? 3 : 1}" style="filter:drop-shadow(0 ${act ? 6 : 1}px ${act ? 10 : 2}px rgba(0,0,0,${act ? .35 : .15}))"/><text x="${x}" y="${y - 13.5}" text-anchor="middle" font-size="12.5" font-weight="800" fill="${dark ? 'var(--bg)' : 'var(--ink)'}">${txt}</text></g>`); };
  for (const p of order) {
    const x = X(p.lng), y = Y(p.lat); if (x < -40 || y < -20 || x > W + 40 || y > H + 20) continue;
    const act = p.id === selected || p.id === hot, deal = p.deals.length > 0;
    if (!tags) { dots.push(`<circle class="tagpin" data-id="${esc(p.id)}" cx="${x}" cy="${y}" r="${act ? 8 : 6}" fill="${act || deal ? 'var(--ink)' : 'var(--card)'}" stroke="${act || deal ? 'var(--bg)' : 'var(--ink)'}" stroke-width="2"><title>${esc(p.name)}</title></circle>`); continue; }
    // Overlapping places share one pin. The open or hovered place always keeps its own.
    const box = [x - 41, y - 32, x + 41, y - 3], g = !act && groups.find(q => hit(box, q.box));
    if (g) g.ps.push(p); else if (!act) groups.push({ x, y, box, ps: [p] });
  }
  pinGroups = groups.map(g => g.ps.map(p => p.id));
  groups.forEach((g, i) => { const p = g.ps[0], b = bestPP(p);
    if (g.ps.length === 1) tag(g.x, g.y, b ? money(b.v) : '?', p.deals.length > 0, false, `data-id="${esc(p.id)}"`, p.name);
    else tag(g.x, g.y, g.ps.length + ' places', false, false, `data-group="${i}"`, g.ps.length + ' places here. Click to see them.'); });
  for (const p of tags ? order : []) if (p.id === selected || p.id === hot) { const b = bestPP(p); tag(X(p.lng), Y(p.lat), b ? money(b.v) : '?', true, true, `data-id="${esc(p.id)}"`, p.name); }
  s += dots.join('') + pins.join('');
  // Drawn last so it can always be grabbed.
  const ox = X(from().lng), oy = Y(from().lat);
  s += `<g class="origin"><title>Distances are measured from ${esc(fromName())}. Drag to move.</title><circle cx="${ox}" cy="${oy}" r="22" fill="transparent"/><circle cx="${ox}" cy="${oy}" r="12" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.5"/><circle cx="${ox}" cy="${oy}" r="5" fill="var(--ink)"/>${origin ? `<text x="${ox}" y="${oy + 29}" text-anchor="middle" font-size="12" font-weight="800" fill="var(--ink)" paint-order="stroke" stroke="var(--bg)" stroke-width="4">${esc(origin.label === 'your point' ? 'Your point' : origin.label)}</text>` : ''}</g>`;
  msvg.innerHTML = s;
}
function drawMini(p) {
  const el = $('mini'); const W = el.clientWidth || 400, H = el.clientHeight || 150, C = from();
  const v = { lat: (p.lat + C.lat) / 2, lng: (p.lng + C.lng) / 2, r: Math.max(0.35, p.d * 0.75) };
  const { s, X, Y } = baseLayer(W, H, v, true);
  el.innerHTML = s + (origin ? `<circle cx="${X(C.lng)}" cy="${Y(C.lat)}" r="6" fill="var(--bg)" stroke="var(--acc)" stroke-width="3"/>` : '') + `<line x1="${X(C.lng)}" y1="${Y(C.lat)}" x2="${X(p.lng)}" y2="${Y(p.lat)}" stroke="var(--acc)" stroke-width="2.5" stroke-dasharray="6 5"/><circle cx="${X(p.lng)}" cy="${Y(p.lat)}" r="9" fill="var(--acc)" stroke="var(--bg)" stroke-width="3"/>`;
}
const mapRO = new ResizeObserver(drawMap); mapRO.observe(msvg);
const unpress = () => document.querySelectorAll('[data-z]').forEach(b => b.setAttribute('aria-pressed', false));
const setZoom = name => { view = { lat: campus.center.lat, lng: campus.center.lng, r: name === 'all' ? 5.3 : 0.9 }; document.querySelectorAll('[data-z]').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === name)); drawMap(); };
document.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => setZoom(b.dataset.z)));
const clampR = r => Math.max(0.12, Math.min(7, r));
const zoomBy = f => { view.r = clampR(view.r * f); unpress(); drawMap(); };
// Zoom about a point on screen so the spot under the cursor (or fingers) stays put.
function zoomAt(cx, cy, f) {
  const b = msvg.getBoundingClientRect(), x = cx - b.left, y = cy - b.top, before = proj(b.width, b.height, view).inv(x, y);
  view.r = clampR(view.r * f); const after = proj(b.width, b.height, view).inv(x, y);
  view.lat += before.lat - after.lat; view.lng += before.lng - after.lng; unpress(); queueMap();
}
$('zin').addEventListener('click', () => zoomBy(1 / 1.5)); $('zout').addEventListener('click', () => zoomBy(1.5));
// Trackpad scrolls send many small steps, pinches smaller ones still (with ctrlKey set), mouse wheels a few big ones.
mapEl.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
  zoomAt(e.clientX, e.clientY, Math.exp(Math.max(-90, Math.min(90, d * (e.ctrlKey ? 3 : 1))) * 0.005)); }, { passive: false });
let drag = null, pinch = 0; const fingers = new Map();
const span = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
// Stop the browser from starting a text or image selection while the map is dragged.
mapEl.addEventListener('mousedown', e => { if (e.target.closest('button')) return; e.preventDefault(); const a = document.activeElement; if (a && a !== document.body) a.blur(); });
mapEl.addEventListener('selectstart', e => e.preventDefault()); mapEl.addEventListener('dragstart', e => e.preventDefault());
mapEl.addEventListener('pointerdown', e => { if (e.target.closest('button') || e.button > 0) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); mapEl.setPointerCapture(e.pointerId);
  if (fingers.size === 2) { if (drag?.point && drag.moved) setOrigin(origin); drag = null; pinch = span().d; return; }
  drag = { x: e.clientX, y: e.clientY, lat: view.lat, lng: view.lng, moved: false, id: e.target.closest('.tagpin')?.dataset.id, group: e.target.closest('[data-group]')?.dataset.group, point: !!e.target.closest('.origin'), at: from() }; });
mapEl.addEventListener('pointermove', e => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2) { const s = span(); zoomAt(s.x, s.y, pinch / s.d); pinch = s.d; return; }
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; mapEl.classList.add('drag'); }
  if (!drag.moved) return;
  if (drag.point) { const b = proj(msvg.clientWidth, msvg.clientHeight, view); origin = { ...b.inv(b.X(drag.at.lng) + dx, b.Y(drag.at.lat) + dy), label: 'your point' }; return queueMap(); }
  const { ppm } = proj(msvg.clientWidth, msvg.clientHeight, view), kx = Math.cos(view.lat * Math.PI / 180) * 69.17;
  view.lng = drag.lng - dx / (kx * ppm); view.lat = drag.lat + dy / (69 * ppm); unpress(); queueMap(); });
mapEl.addEventListener('pointerup', e => { fingers.delete(e.pointerId);
  if (drag && drag.point && drag.moved) setOrigin(origin);
  else if (drag && !drag.moved && picking) { const b = msvg.getBoundingClientRect(); setPicking(false); setOrigin({ ...proj(b.width, b.height, view).inv(e.clientX - b.left, e.clientY - b.top), label: 'your point' }); drag = null; }
  if (drag && !drag.moved && drag.group != null) { const ids = pinGroups[drag.group]; if (ids) setTimeout(() => openGroup(ids, e.clientX, e.clientY), 20); }
  if (drag && !drag.moved && drag.id) { const id = drag.id; if (matchMedia('(max-width:860px)').matches) toggleMap(false); openDetail(id); document.querySelector(`.row[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }); }
  drag = null; mapEl.classList.remove('drag'); });
mapEl.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); if (drag?.point && drag.moved) setOrigin(drag.at === campus.center ? null : drag.at); drag = null; mapEl.classList.remove('drag'); });
mapEl.addEventListener('mousemove', e => { if (drag) return; const id = e.target.closest('.tagpin')?.dataset.id || null; if (id !== hot) { hot = id; drawMap();
  document.querySelectorAll('.row.hot').forEach(r => r.classList.remove('hot')); if (id) document.querySelector(`.row[data-id="${CSS.escape(id)}"]`)?.classList.add('hot'); } });
function toggleMap(force) { const sp = $('split'), on = force ?? !sp.classList.contains('showmap'); sp.classList.toggle('showmap', on); $('mobtog').textContent = on ? 'Show list' : 'Show map'; if (on) requestAnimationFrame(drawMap); }
$('mobtog').addEventListener('click', () => toggleMap());

/* ---------- Deals ---------- */
let dealKind = 'all';
const KINDS = [['all', 'All'], ['price', 'Price drops'], ['free', 'Free rent'], ['fee', 'Waived fees'], ['flag', 'Advertised, no details']];
function drawDeals() {
  $('dealKind').innerHTML = chipHTML(KINDS, v => v === dealKind, 'k');
  const groups = {};
  for (const d of DEALS.filter(d => dealKind === 'all' || d.kind === dealKind)) { const p = P.find(x => x.id === d.listing); if (!p) continue; const g = p.manager || 'Independent or not listed'; (groups[g] = groups[g] || []).push([d, p]); }
  const names = Object.keys(groups).sort((a, b) => a.startsWith('Independent') - b.startsWith('Independent') || groups[b].length - groups[a].length || a.localeCompare(b));
  $('dealList').innerHTML = names.length ? names.map(g => `<div class="dgroup"><h3>${esc(g)}</h3><div class="cnt">${groups[g].length} ${groups[g].length === 1 ? 'deal' : 'deals'}</div>${groups[g].sort((a, b) => (a[0].kind === 'flag') - (b[0].kind === 'flag')).map(([d, p]) => {
    const age = ageDays(d.seen);
    return `<button type="button" class="ditem" data-go="${esc(p.id)}"><b>${esc(p.name)}</b><span class="meta">${p.d.toFixed(1)} mi from ${esc(fromName())} · ${esc(p.neighborhood)} · seen ${ageText(age)}${age > STALE ? ' (check)' : ''}</span><br><span class="dt${d.kind === 'flag' ? ' flag' : ''}">${esc(d.text)}</span></button>`; }).join('')}</div>`).join('')
    : '<div class="empty">No deals of this kind right now.</div>';
}
$('dealKind').addEventListener('click', e => { const k = e.target.dataset.k; if (k) { dealKind = k; drawDeals(); } });
const goListing = id => { go('apartments/' + encodeURIComponent(id)); };
$('dealList').addEventListener('click', e => { const id = e.target.closest('[data-go]')?.dataset.go; if (id) goListing(id); });

/* ---------- Compare ---------- */
let cmp = [];
function drawCompare() {
  const have = [...saved].filter(id => P.some(p => p.id === id)); cmp = cmp.filter(id => P.some(p => p.id === id)).slice(0, 4); if (!cmp.length) cmp = have.slice(0, 4);
  const pick = [...new Set([...cmp, ...have])], ps = cmp.map(id => P.find(p => p.id === id));
  $('cmpPick').innerHTML = pick.length ? chipHTML(pick.map(id => [id, P.find(p => p.id === id).name]), v => cmp.includes(v), 'cmp') : '';
  $('cmpCosts').innerHTML = ps.length ? costTicks() : '';
  if (ps.length < 2) { $('cmpTable').innerHTML = `<div class="empty">${pick.length > 1 ? 'Pick at least two places above.' : 'Save two or more places with the heart, then compare them here.'}<br><br><a class="btn" href="#apartments">Browse apartments</a></div>`; return; }
  const low = f => { const v = ps.map(f).filter(x => x != null); return v.length > 1 && Math.min(...v) !== Math.max(...v) ? Math.min(...v) : null; };
  const num = (label, f, show) => { const m = low(f); return [label, ps.map(p => { const v = f(p); return v == null ? '<span class="na">–</span>' : v === m ? `<b class="best">${show(v, p)}</b>` : show(v, p); })]; };
  const rows = [
    ...PLANS.filter(([k]) => ps.some(p => p.prices[k] != null)).map(([k, l]) => num(l + ', per person', p => perPerson(p, k), v => money(v))),
    ...(ps.some(p => p.prices.anyPlan != null) ? [['Any plan', ps.map(p => p.prices.anyPlan != null ? money(p.prices.anyPlan) : '<span class="na">–</span>')]] : []),
    ...(costsOn() ? [num('Cheapest plan with fees', p => bestPP(p)?.v, (v, p) => { const x = extras(p, bestPP(p).k); return money(v) + (x.missing.length ? `<small>${x.missing.join(', ')}</small>` : ''); })] : []),
    num('Distance from ' + esc(fromName()), p => +p.d.toFixed(1), (v, p) => `${v.toFixed(1)} mi<small>${p.walk} min walk</small>`),
    ...(BUS ? [['Best bus to campus', ps.map(p => p.bus[0] ? `${esc(p.bus[0].n)} ${esc(p.bus[0].name)}<small>${p.bus[0].ride} min ride, about every ${p.bus[0].every} min</small>` : 'None within 8 min walk')]] : []),
    ['Lease', ps.map(p => (p.priceBasis === 'perPerson' ? 'By the bed' : 'Whole unit') + (p.leaseStart === '2027-08' ? '<small>Leasing for Fall 2027</small>' : ''))],
    ...AMEN.map(([k, l]) => [l, ps.map(p => { const i = (p.amenityInfo || {})[k]; return (p.amenities.includes(k) ? 'Yes' : (p.amenitiesNo || []).includes(k) ? 'No' : '<span class="na">Not listed</span>') + (i ? `<small>${esc(i)}</small>` : ''); })]),
    ['Deal', ps.map(p => p.deals.length ? esc(p.deals[0].text) : '<span class="na">None listed</span>')],
    ['Price seen', ps.map(p => { const a = ageDays(p.seen); return ageText(a) + (a > STALE ? '<small>May be out of date</small>' : ''); })]];
  $('cmpTable').innerHTML = `<div class="cmpwrap"><table class="cmp" style="--n:${ps.length}"><thead><tr><td></td>${ps.map(p => `<th scope="col"><div class="thumb">${picHTML(p)}</div><a href="#apartments/${encodeURIComponent(p.id)}">${esc(p.name)}</a><small>${esc(p.neighborhood)}</small></th>`).join('')}</tr></thead><tbody>${rows.map(([l, c]) => `<tr><th scope="row">${l}</th>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  paintCrops();
}
$('cmpPick').addEventListener('click', e => { const id = e.target.dataset.cmp; if (!id) return; if (cmp.includes(id)) { if (cmp.length > 1) cmp = cmp.filter(x => x !== id); } else { if (cmp.length === 4) cmp = cmp.slice(1); cmp = [...cmp, id]; } drawCompare(); });
$('cmpCosts').addEventListener('change', e => { const k = e.target.dataset.c; if (k) { F[k] = e.target.checked; apply(); drawCompare(); } });

/* ---------- Home ---------- */
$('hsearch').addEventListener('submit', e => {
  e.preventDefault(); const t = $('hType').value, n = $('hHood').value, before = JSON.stringify(F);
  F = Object.assign({}, DEF, { types: t ? [t] : [], price: +$('hPrice').value, dist: +$('hDist').value, hoods: n ? [n] : [] });
  $('q').value = $('q2').value = ''; closeAllMenus(); setMapHidden(false); if (JSON.stringify(F) !== before) apply();   // the list is already drawn otherwise
  if (selected) { selected = null; $('detail').hidden = true; watchStreet(); }
  go('apartments');
});
/* Campus row and typical rents. The numbers come from data/summary.json, which scripts/stamp.mjs works out from the
   listings, so the row can show every campus without loading each one's data. The row scrolls once it is full. */
let SUMMARY = {};
function drawCampuses() {
  const S = SUMMARY[campus.id], row = $('hCamps'); if (!S) { row.hidden = $('hRent').hidden = true; return; }
  if (!row.children.length) row.innerHTML = CAMPUSES.filter(c => SUMMARY[c.id]).map(c => `<a href="${esc(link('home', c.id))}" data-campus="${esc(c.id)}" title="${esc(c.name)}"><b>${esc(c.short)}</b><span>${SUMMARY[c.id].places} places</span><span>from ${money(SUMMARY[c.id].from)}</span></a>`).join('');
  for (const a of row.children) { const on = a.dataset.campus === campus.id; if (on) { a.setAttribute('aria-current', 'true'); row.scrollTo({ left: a.offsetLeft - (row.clientWidth - a.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' }); } else a.removeAttribute('aria-current'); }
  $('hRent').innerHTML = `<div class="rent-h"><h2>What rent looks like at ${esc(campus.short)}</h2><p>Middle price per person each month, from ${S.places} places</p></div><div class="rent-g">${PLANS.map(([k]) => {
    const r = S.rent[k], name = { studio: 'Studio', br1: '1 bed', br2: '2 bed', br3: '3 bed', br4plus: '4+ bed' }[k];
    return r ? `<button type="button" data-plan="${k}" aria-label="${name}: middle price ${money(r.middle)}, from ${money(r.from)}. Search this floor plan"><span>${name}</span><b>${money(r.middle)}</b><small>from ${money(r.from)}</small></button>` : `<div><span>${name}</span><b>–</b><small>too few</small></div>`; }).join('')}</div>`;
}
$('hCamps').addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault(); $('hCampus').value = a.dataset.campus; $('hCampus').dispatchEvent(new Event('change'));
});
$('hRent').addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (!b) return; $('hType').value = b.dataset.plan; syncMenus(); $('hsearch').requestSubmit(); });
function buildHome() {
  $('hHood').innerHTML = '<option value="">All</option>' + campus.neighborhoods.filter(n => P.some(p => p.neighborhood === n)).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
}

/* ---------- Hide map ---------- */
function setMapHidden(on) { $('split').classList.toggle('nomap', on); $('mapTog').textContent = on ? 'Show map' : 'Hide map'; $('mapTog').setAttribute('aria-pressed', on); store.set('nomap', on); if (!on) setTimeout(drawMap, 460); }
$('mapTog').addEventListener('click', () => setMapHidden(!$('split').classList.contains('nomap')));
setMapHidden(store.get('nomap', false));

/* ---------- Roommates ---------- */
const RTAGS = ['Early riser', 'Night owl', 'Very tidy', 'Relaxed about mess', 'Quiet', 'Social', 'Has a pet', 'Wants a pet-free place', 'Non-smoker', 'Works from home', 'Gym regular', 'Cooks a lot'];
const KL = { have: 'Has a place', need: 'Needs a place', group: 'Forming a group' };
let rSel = { areas: [], tags: [] }, posts = [], me = null, backend = null;
function drawRChips() { $('rAreas').innerHTML = chipHTML(campus.areas.map(a => [a, a]), v => rSel.areas.includes(v), 'ra'); $('rTags').innerHTML = chipHTML(RTAGS.map(a => [a, a]), v => rSel.tags.includes(v), 'rt'); }
function score(o) {
  const my = { budget: +$('rBudget').value || 0, move: $('rMove').value, areas: rSel.areas, tags: rSel.tags }; let s = 0;
  s += Math.max(0, 30 - Math.abs((+o.budget || 0) - my.budget) / 10);
  s += o.move === my.move ? 20 : ((o.move || '').slice(0, 4) === (my.move || '').slice(0, 4) ? 10 : 0);
  const ao = (o.areas || []).filter(a => my.areas.includes(a) || a === 'Farther out is fine').length; s += my.areas.length ? Math.min(25, ao * 12.5) : 12;
  const clash = [['Early riser', 'Night owl'], ['Very tidy', 'Relaxed about mess'], ['Has a pet', 'Wants a pet-free place'], ['Quiet', 'Social']], ot = o.tags || [];
  let ts = ot.filter(x => my.tags.includes(x)).length * 6; for (const [a, b] of clash) if ((ot.includes(a) && my.tags.includes(b)) || (ot.includes(b) && my.tags.includes(a))) ts -= 10;
  s += Math.max(0, Math.min(25, 12 + ts)); return Math.round(s);
}
function drawPosts() {
  const f = $('rmFilter').value, list = posts.filter(p => p.user_id !== me && (!f || p.kind === f)).map(p => ({ ...p, m: score(p) })).sort((a, b) => b.m - a.m);
  const mine = posts.find(p => p.user_id === me), card = (p, own) => `<div class="mate${own ? ' own' : ''}"><div class="top"><b style="font-size:17px">${esc(p.name)} <span class="note" style="display:inline">· ${esc(p.year)}</span></b><span class="match">${own ? 'Your post' : p.m + '% match'}</span></div>
   <div class="note">${esc(KL[p.kind] || '')} · up to ${money(+p.budget || 0)}/person · moving ${esc(monthName(p.move))}</div>${p.about ? `<div>${esc(p.about)}</div>` : ''}
   <div class="badges">${[...(p.areas || []), ...(p.tags || [])].map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div><div class="note">Reach out: <b style="color:var(--ink)">${esc(p.contact)}</b></div></div>`;
  $('rmCount').textContent = `${list.length} ${mine ? 'other ' : ''}${list.length === 1 ? 'post' : 'posts'}`;
  // Your own post stays on top as others see it, whatever the filter.
  $('rmList').innerHTML = (mine ? card(mine, true) : '') + (list.length ? list.map(p => card(p)).join('')
    : `<div class="empty">${f && posts.some(p => p.user_id !== me) ? 'No posts of this kind yet.' : 'No other posts yet. Share the site with classmates so they can add theirs.'}</div>`);
}
const monthName = ym => { const [y, m] = (ym || '').split('-').map(Number); return y && m ? new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'any time'; };
function addMonth(ym) { $('rMove').add(new Option(monthName(ym), ym)); }
function fillForm(p) {
  if (!p) return; $('rName').value = p.name || ''; $('rYear').value = p.year || 'Junior'; $('rBudget').value = p.budget || 900; if (p.move && ![...$('rMove').options].some(o => o.value === p.move)) addMonth(p.move); if (p.move) $('rMove').value = p.move;
  $('rKind').value = p.kind || 'need'; $('rAbout').value = p.about || ''; $('rContact').value = p.contact || ''; rSel = { areas: p.areas || [], tags: p.tags || [] };
  drawRChips(); syncMenus(); $('rDel').hidden = false; $('rmFormTitle').textContent = 'Your post (saved)';
}
// The campus an email address belongs to. The database applies the same rule to every read and write.
const homeOf = email => CAMPUSES.find(c => c.emailDomains.includes(email.toLowerCase().split('@').pop()));
const boardLink = (c, v) => !c.board ? 'That board is not open yet.' : `<a href="${esc(link(v, c.id))}">Go to the ${esc(c.short)} board</a>`;
const boardNow = () => BOARDS.includes(here().v) ? here().v : 'roommates';
const statusOut = 'Only verified students can see and post. Sign in with your university email to get started.';
const statusReady = { roommates: 'Post what you are looking for, then browse everyone else sorted by how well they match you.', subleases: 'Offer your room for a summer or a semester, or find one below. Students write these posts, and Quadmere does not check them.' };
function setStatus(html) { $('rmStatus').innerHTML = html('roommates'); $('sbStatus').innerHTML = html('subleases'); }
// Bot check (Cloudflare Turnstile). Supabase refuses to send a code without a fresh token once CAPTCHA is on there.
// A token works once, so the widget is reset after every try.
const bot = { id: null, token: '', wait: null };
function loadBotCheck(key) {
  if (!key || bot.loading) return; bot.loading = true;
  const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
  s.onload = () => { $('botCheck').hidden = false; bot.id = window.turnstile.render('#botCheck', { sitekey: key, action: 'signin', size: 'flexible', appearance: 'interaction-only', theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    callback: t => { bot.token = t; bot.wait?.(t); bot.wait = null; }, 'expired-callback': () => { bot.token = ''; }, 'error-callback': () => { bot.token = ''; bot.wait?.(''); bot.wait = null; } }); };
  s.onerror = () => { bot.failed = true; bot.wait?.(''); bot.wait = null; }; document.head.append(s);
}
function botToken() {
  if (bot.token || bot.failed) return Promise.resolve(bot.token);
  return new Promise(done => { const t = setTimeout(() => { bot.wait = null; done(''); }, 60000); bot.wait = v => { clearTimeout(t); done(v); }; });
}
function resetBot() { bot.token = ''; if (bot.id != null) window.turnstile.reset(bot.id); }
// Supabase backend (live site)
function supabaseBackend(cfg) {
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const load = async () => { const { data, error } = await sb.from('roommate_posts').select('*').eq('campus', campus.id).order('updated_at', { ascending: false }).limit(500);
    if (error) { $('rmStatus').textContent = 'Could not load posts: ' + error.message; return; } posts = data || []; const mine = posts.find(p => p.user_id === me); if (mine) fillForm(mine); drawPosts(); };
  // Subleases that are over stay visible to their owner only, so they can be updated or removed.
  const loadSubs = async () => { const { data, error } = await sb.from('sublease_posts').select('*').eq('campus', campus.id).or(`ends.gte.${isoToday()},user_id.eq.${me}`).order('updated_at', { ascending: false }).limit(500);
    if (error) { $('sbStatus').textContent = 'Could not load subleases: ' + error.message; return; } subs = data || []; fillSub(subs.find(s => s.user_id === me)); drawSubs(); };
  const onSession = async session => { const u = session?.user || null, home = u && homeOf(u.email || ''), ok = home?.id === campus.id;
    $('signedOut').hidden = !!home; $('signedIn').hidden = !home; $('rmArea').hidden = $('sbArea').hidden = !ok; me = ok ? u.id : null;
    if (u && !home) { $('authMsg').textContent = 'That account is not a university email. Sign in with your @' + campus.emailDomains[0] + ' address.'; await sb.auth.signOut(); return; }
    if (!u) { posts = []; subs = []; setStatus(() => statusOut); return; } $('whoami').textContent = u.email;
    if (ok) { setStatus(v => statusReady[v]); load(); loadSubs(); }
    else setStatus(v => `You are signed in as a ${esc(home.short)} student. Each board is only for students of that campus. ${boardLink(home, v)}`); };
  // The emailed link returns here with ?signin=1. Read any error, then tidy the address and show the board.
  const back = new URLSearchParams(location.search).has('signin'), fail = new URLSearchParams(location.hash.slice(1)).get('error_description');
  sb.auth.getSession().then(({ data }) => { onSession(data.session); if (!back) return; history.replaceState(null, '', link('roommates')); route(); if (fail && !data.session) $('authMsg').textContent = 'That link did not work (' + fail.replace(/\+/g, ' ') + '). Ask for a new one below.'; });
  sb.auth.onAuthStateChange((_e, session) => { if ((session?.user?.id || null) !== me) onSession(session); });
  return {
    async refresh() { $('authMsg').textContent = ''; $('codeForm').hidden = true; const { data } = await sb.auth.getSession(); onSession(data.session); },
    async signIn(email) {
      let captchaToken; if (cfg.turnstileKey) { captchaToken = await botToken(); if (!captchaToken) return 'the bot check did not finish. Turn off any ad blocker for this site, refresh and try again'; }
      const { error } = await sb.auth.signInWithOtp({ email, options: { captchaToken, emailRedirectTo: location.origin + '/?c=' + encodeURIComponent(campus.id) + '&signin=1' } });
      if (captchaToken) resetBot(); return error?.message;
    },
    async verify(email, token) { const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' }); return error?.message; },
    async signOut() { await sb.auth.signOut(); onSession(null); },
    async save(p) { const { error } = await sb.from('roommate_posts').upsert({ ...p, user_id: me, campus: campus.id }); if (!error) await load(); return error?.message; },
    async remove() { const { error } = await sb.from('roommate_posts').delete().eq('user_id', me); if (!error) load(); return error?.message; },
    async saveSub(s) { const { error } = await sb.from('sublease_posts').upsert({ ...s, user_id: me, campus: campus.id }); if (!error) await loadSubs(); return error?.message; },
    async removeSub() { const { error } = await sb.from('sublease_posts').delete().eq('user_id', me); if (!error) await loadSubs(); return error?.message; }
  };
}
// Claude artifact database backend (preview only; no email check there)
async function artifactBackend() {
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) throw new Error('unavailable');
  me = await user.id(); let all = [];
  $('authBox').hidden = true; $('rmArea').hidden = false;
  $('rmStatus').textContent = 'Preview: anyone who can open this page can post here. The live site requires a verified @' + campus.emailDomains[0] + ' email.';
  $('sbStatus').textContent = 'Subleases only work on the live site, not in this preview.';
  $('rPrivacy').textContent = 'Anyone who can open this preview can read your post. Share a school email or social handle rather than a phone number.';
  db.collection('roommates').onSnapshot(snap => { all = snap.docs.map(x => ({ user_id: x.id, ...x.data() })); show(); },
    () => { $('rmStatus').textContent = 'The roommate board could not load here.'; });
  function show() { posts = all.filter(p => (p.campus || 'uiuc') === campus.id); const mine = posts.find(p => p.user_id === me); if (mine) fillForm(mine); drawPosts(); }
  return { refresh: show, async save(p) { try { await db.doc('roommates/' + me).set({ ...p, campus: campus.id }); } catch (e) { return 'you may need edit access to this page'; } },
           async remove() { try { await db.doc('roommates/' + me).delete(); } catch (e) { return 'try again'; } } };
}
async function initRoommates() {
  $('authEmail').placeholder = campus.emailHint; rSel.areas = rSel.areas.filter(a => campus.areas.includes(a)); drawRChips(); drawPosts(); drawSubs();
  if (!inline && !campus.board) { $('authBox').hidden = true; setStatus(v => `The ${esc(campus.short)} ${v === 'roommates' ? 'roommate' : 'sublease'} board is not open yet. Apartment search already works.`); return; }
  if (backend) return backend.refresh?.();
  const cfg = window.QUADSIDE_CONFIG || {};
  if (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) { backend = supabaseBackend(cfg); if ($('v-board').classList.contains('on')) loadBotCheck(cfg.turnstileKey); return; }
  $('authBox').hidden = true;
  if (window.claude?.use) { try { backend = await artifactBackend(); return; } catch (e) {} }
  setStatus(() => 'The board could not load. Refresh the page to try again.');
}
$('authForm').addEventListener('submit', async e => {
  e.preventDefault(); const email = $('authEmail').value.trim();
  const home = homeOf(email); if (home && home.id !== campus.id) { $('authMsg').innerHTML = `That is a ${esc(home.short)} address, and this is the ${esc(campus.short)} board. ${boardLink(home, boardNow())}`; return; }
  if (!home) { $('authMsg').textContent = 'Use your @' + campus.emailDomains[0] + ' address so we can confirm you are a student.'; return; }
  $('authMsg').textContent = 'Sending…'; const err = await backend.signIn(email);
  $('authMsg').textContent = err ? 'Could not send the code: ' + err : 'Check ' + email + ' for your code, then type it here. It may take a minute, so check spam too.';
  $('codeForm').hidden = !!err; if (!err) $('authCode').focus();
});
$('codeForm').addEventListener('submit', async e => { e.preventDefault(); $('authMsg').textContent = 'Checking…'; const err = await backend.verify($('authEmail').value.trim(), $('authCode').value.replace(/\s/g, '')); $('authMsg').textContent = err ? 'That code did not work: ' + err : ''; });
$('signOut').addEventListener('click', () => backend?.signOut?.());
$('rAreas').addEventListener('click', e => { const v = e.target.dataset.ra; if (v) { rSel.areas = tog(rSel.areas, v); drawRChips(); drawPosts(); } });
$('rTags').addEventListener('click', e => { const v = e.target.dataset.rt; if (v) { rSel.tags = tog(rSel.tags, v); drawRChips(); drawPosts(); } });
$('rmFilter').addEventListener('change', drawPosts);
['rBudget', 'rMove'].forEach(k => $(k).addEventListener('input', drawPosts));
$('rmForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!backend || !me) return;
  const p = { name: $('rName').value.trim().slice(0, 40), year: $('rYear').value, budget: +$('rBudget').value, move: $('rMove').value || null, kind: $('rKind').value,
    areas: rSel.areas, tags: rSel.tags, about: $('rAbout').value.trim().slice(0, 400), contact: $('rContact').value.trim().slice(0, 80), updated_at: new Date().toISOString() };
  $('rMsg').textContent = 'Saving…'; const err = await backend.save(p);
  $('rMsg').textContent = err ? 'Could not save: ' + err + '. Your text is still in the form.' : 'Posted. Your post is at the top of the list.';
  if (!err) { $('rDel').hidden = false; $('rmFormTitle').textContent = 'Your post (saved)'; document.querySelector('.mate.own')?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); }
});
$('rDel').addEventListener('click', async () => {
  const err = await backend.remove(); $('rMsg').textContent = err ? 'Could not remove the post: ' + err : 'Your post was removed.';
  if (!err) { $('rDel').hidden = true; $('rmFormTitle').textContent = 'Your post'; }
});

/* ---------- Subleases ---------- */
const SEXTRAS = ['Furnished', 'Utilities included', 'Parking included', 'Private bathroom', 'In-unit laundry', 'Pets allowed', 'Price negotiable'];
const SROOM = { private: 'Private bedroom', shared: 'Shared bedroom', whole: 'Whole place' }, SPLAN = { studio: 'studio', br1: '1 bedroom', br2: '2 bedroom', br3: '3 bedroom', br4plus: '4+ bedroom' };
const SOK = { yes: 'Says the landlord agreed in writing', asked: 'Waiting on the landlord', no: 'Landlord not asked yet' };
let subs = [], sExtras = [], sListing = null;
const pad = n => String(n).padStart(2, '0'), isoToday = () => `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const dayText = (d, year = true) => ymd(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) });
const shortMonth = ym => ymd(ym + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const drawSChips = () => { $('sExtras').innerHTML = chipHTML(SEXTRAS.map(a => [a, a]), v => sExtras.includes(v), 'se'); };
function setDays(m, d) {   // as many days as the chosen month has
  const [y, mo] = $(m).value.split('-').map(Number), n = y ? new Date(y, mo, 0).getDate() : 31, was = +$(d).value || 0;
  $(d).innerHTML = '<option value="">Day</option>' + Array.from({ length: n }, (_, i) => `<option>${i + 1}</option>`).join(''); $(d).value = was ? Math.min(was, n) : ''; syncMenus();
}
const readDate = (m, d) => $(m).value && $(d).value ? `${$(m).value}-${pad($(d).value)}` : '';
function writeDate(m, d, v) { const ym = v.slice(0, 7); if (![...$(m).options].some(o => o.value === ym)) $(m).add(new Option(shortMonth(ym), ym), 1); $(m).value = ym; setDays(m, d); $(d).value = String(+v.slice(8)); }
function setPlace(p) { sListing = p?.id || null; $('sPlaceNote').textContent = p ? `${p.address}. Your post will show its distance and link to its page.` : 'Pick a building from the list to show its distance and page. Leave out your unit number.'; }
function fillSub(s) {
  if (!s) return; $('sPlace').value = s.place; setPlace(P.find(p => p.id === s.listing)); $('sRoom').value = s.room; $('sPlan').value = s.plan; $('sRent').value = s.rent;
  writeDate('sFromM', 'sFromD', s.starts); writeDate('sToM', 'sToD', s.ends); sExtras = s.extras || []; $('sOk').value = s.landlord_ok; $('sAbout').value = s.about || ''; $('sName').value = s.name; $('sContact').value = s.contact;
  drawSChips(); syncMenus(); $('sDel').hidden = false; $('sbFormTitle').textContent = 'Your sublease (saved)';
}
function subHTML(s, own) {
  const p = P.find(x => x.id === s.listing), list = p && perPerson(p, s.plan), over = s.ends < isoToday();
  return `<div class="mate${own ? ' own' : ''}"><div class="top"><b style="font-size:17px">${esc(s.place)}</b><span class="match">${money(s.rent)}/mo</span></div>
   <div>${s.room === 'whole' ? `Whole ${SPLAN[s.plan]} place` : `${SROOM[s.room]} in a ${SPLAN[s.plan]}${s.plan === 'studio' ? '' : ' place'}`}, ${dayText(s.starts, s.starts.slice(0, 4) !== s.ends.slice(0, 4))} to ${dayText(s.ends)}</div>
   ${p ? `<div class="note">${miles(campus.center, p).toFixed(1)} miles from ${esc(centerName())}${list && s.room === 'private' ? `. The landlord lists this floor plan at ${money(list)} per person` : ''}. <a href="${esc(link('apartments/' + p.id))}">See the building</a></div>` : ''}
   ${s.about ? `<div>${esc(s.about)}</div>` : ''}<div class="badges">${[SOK[s.landlord_ok], ...(s.extras || [])].map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>
   <div class="note">${esc(s.name)}: <b style="color:var(--ink)">${esc(s.contact)}</b></div>
   ${own ? `<div class="note">${over ? 'Your post. Its end date has passed, so only you can see it.' : 'Your post, as others see it.'}</div>` : `<div class="note" data-rep="${esc(s.user_id)}"><button type="button" class="tlink">Report this post</button></div>`}</div>`;
}
function drawSubs() {
  const m = $('sbMonth').value, r = $('sbRoom').value, by = $('sbSort').value, mine = subs.find(s => s.user_id === me), others = subs.filter(s => s.user_id !== me);
  // A month matches when any part of it falls inside the sublease.
  const list = others.filter(s => (!r || s.room === r) && (!m || s.starts.slice(0, 7) <= m && s.ends.slice(0, 7) >= m))
    .sort((a, b) => by === 'price' ? a.rent - b.rent : by === 'new' ? b.updated_at.localeCompare(a.updated_at) : a.starts.localeCompare(b.starts));
  $('sbCount').textContent = `${list.length} ${mine ? 'other ' : ''}${list.length === 1 ? 'sublease' : 'subleases'}`;
  $('sbList').innerHTML = (mine ? subHTML(mine, true) : '') + (list.length ? list.map(s => subHTML(s)).join('')
    : `<div class="empty">${others.length ? 'Nothing matches those choices yet.' : `No ${mine ? 'other ' : ''}subleases yet. Know someone leaving for the summer? Send them this page.`}</div>`);
}
$('sPlace').addEventListener('input', () => {
  const q = $('sPlace').value.trim().toLowerCase(), hits = q.length < 2 ? [] : P.filter(p => (p.name + ' ' + p.address).toLowerCase().includes(q)).slice(0, 6); setPlace(null);
  $('sHits').hidden = !hits.length; $('sHits').innerHTML = hits.map(p => `<button type="button" class="fopt" data-place="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.address)}</small></button>`).join('');
});
$('sHits').addEventListener('click', e => { const p = P.find(x => x.id === e.target.closest('[data-place]')?.dataset.place); if (!p) return; $('sPlace').value = p.name.slice(0, 80); setPlace(p); $('sHits').hidden = true; });
$('sbForm').addEventListener('focusout', e => { if (e.target.closest('.sfind') && !e.relatedTarget?.closest('.sfind')) setTimeout(() => { $('sHits').hidden = true; }, 200); });
$('sExtras').addEventListener('click', e => { const v = e.target.dataset.se; if (v) { sExtras = tog(sExtras, v); drawSChips(); } });
[['sFromM', 'sFromD'], ['sToM', 'sToD']].forEach(([m, d]) => $(m).addEventListener('change', () => setDays(m, d)));
['sbMonth', 'sbRoom', 'sbSort'].forEach(k => $(k).addEventListener('change', drawSubs));
$('sbForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!backend?.saveSub || !me) return;
  const v = id => $(id).value.trim(), starts = readDate('sFromM', 'sFromD'), ends = readDate('sToM', 'sToD');
  const wrong = !v('sPlan') ? 'Choose the floor plan first.' : !starts || !ends ? 'Choose the start and end dates first.' : ends <= starts ? 'The end date has to be after the start date.' : ends < isoToday() ? 'That end date has already passed.' : ends > `${+starts.slice(0, 4) + 2}${starts.slice(4)}` ? 'A sublease can be at most two years long.' : '';
  if (wrong) { $('sMsg').textContent = wrong; return; }
  const s = { place: v('sPlace'), listing: sListing, room: v('sRoom'), plan: v('sPlan'), rent: Math.round(+v('sRent')), starts, ends, extras: sExtras, landlord_ok: v('sOk'), about: v('sAbout'), name: v('sName'), contact: v('sContact') };
  $('sMsg').textContent = 'Saving…'; const err = await backend.saveSub(s);
  $('sMsg').textContent = err ? 'Could not save: ' + err + '. Your text is still in the form.' : 'Posted. Your sublease is at the top of the list.';
  if (!err) $('sbList').querySelector('.own')?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
});
$('sbJump').addEventListener('click', () => $('sbForm').scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }));
$('sDel').addEventListener('click', async () => {
  const err = await backend.removeSub(); $('sMsg').textContent = err ? 'Could not remove the post: ' + err : 'Your post was removed.';
  if (!err) { $('sDel').hidden = true; $('sbFormTitle').textContent = 'Post your sublease'; }
});
// Reports land with the listing reports, under "sub-" and the id of the account that posted.
$('sbList').addEventListener('click', e => { const b = e.target.closest('[data-rep] button.tlink'); if (b) { b.parentNode.innerHTML = '<form class="report"><label class="vh" for="srText">What is wrong with this post?</label><textarea id="srText" rows="2" minlength="3" maxlength="500" required placeholder="What is wrong with this post?"></textarea><div class="inline"><button type="submit" class="btn sm">Send report</button><span class="note" role="status"></span></div></form>'; $('srText').focus(); } });
$('sbList').addEventListener('submit', async e => {
  e.preventDefault(); const cfg = window.QUADSIDE_CONFIG || {}, box = e.target.closest('[data-rep]'), msg = box.querySelector('[role=status]'); msg.textContent = 'Sending…';
  try {
    const res = await fetch(cfg.supabaseUrl + '/rest/v1/listing_reports', { method: 'POST', headers: { apikey: cfg.supabaseAnonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ campus: campus.id, listing: 'sub-' + box.dataset.rep, field: 'other', details: 'SUBLEASE POST\n' + box.querySelector('textarea').value.trim() }) });
    if (!res.ok) throw new Error(res.status); box.textContent = 'Thank you. We will look at this post.';
  } catch (err) { msg.textContent = 'That did not send. Try again in a minute.'; }
});

/* ---------- Routing ---------- */
const safeDecode = s => { try { return decodeURIComponent(s); } catch { return null; } };   // a mangled link opens the list
/* Moving between pages. Leaving home, the search box shrinks into the header and the map and list slide in; going home
   plays the same in reverse; other pages only fade. The styles read html[data-nav]. The page is usable throughout, a new
   move replaces one still playing, and browsers without view transitions get the plain entrance animations. */
let onView = null, navTurn = 0;
function route(e) {
  const v = here().v, was = onView; onView = v;
  if (!was || was === v || reduced) return showView();
  const root = document.documentElement, turn = ++navTurn, done = () => { if (turn === navTurn) delete root.dataset.nav; };
  root.dataset.nav = v === 'home' ? 'close' : was === 'home' ? 'open' : 'page';
  if (e?.hasUAVisualTransition) { delete root.dataset.nav; return showView(); }   // the browser's own swipe-back already animates
  if (!document.startViewTransition) { showView(); setTimeout(done, 700); return; }
  const t = document.startViewTransition(showView); t.ready.catch(() => {}); t.finished.then(done, done);
}
function showView() {
  const at = here(), v = at.v, id = at.listing ? safeDecode(at.listing) : null;
  VIEWS.forEach(x => section(x).classList.remove('on')); section(v).classList.add('on'); if (BOARDS.includes(v)) $('v-board').dataset.board = v;
  document.querySelector('.page').hidden = v === 'apartments' || v === 'home'; $('foot').hidden = v === 'apartments';
  document.querySelectorAll('nav a').forEach(a => a.dataset.v === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  closePop(); document.body.classList.toggle('at-home', v === 'home'); if (v === 'compare' && P.length) drawCompare(); if (BOARDS.includes(v) && backend && !inline) loadBotCheck((window.QUADSIDE_CONFIG || {}).turnstileKey);
  if (v === 'apartments') { if (id && id !== selected) openDetail(id); else if (!id && selected) closeDetail(); requestAnimationFrame(drawMap); } else scrollTo(0, 0);
}
for (let i = 0; i < 18; i++) { const d = new Date(today.getFullYear(), today.getMonth() + i, 1); addMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
$('rMove').value = '2027-08'; if (!$('rMove').value) $('rMove').selectedIndex = 0;
['sFromM', 'sToM'].forEach(k => { $(k).innerHTML = '<option value="">Month</option>' + [...$('rMove').options].map(o => `<option value="${o.value}">${shortMonth(o.value)}</option>`).join(''); });
$('sbMonth').insertAdjacentHTML('beforeend', [...$('rMove').options].slice(0, 12).map(o => `<option value="${o.value}">${o.textContent}</option>`).join('')); drawSChips();
document.querySelectorAll('select').forEach(dropdown); setDays('sFromM', 'sFromD'); setDays('sToM', 'sToD');
// Links to the site's own pages change the view without reloading. Opening one in a new tab uses its real address.
document.querySelectorAll('a[href^="#"]').forEach(a => { a.dataset.v = a.getAttribute('href').slice(1); });
document.addEventListener('click', e => { const a = e.target.closest?.('a[data-v]'); if (!a || inline || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); go(a.dataset.v); });
window.addEventListener(inline ? 'hashchange' : 'popstate', e => { const c = here().c; if (!inline && campus && c && c !== campus.id && CAMPUSES.some(x => x.id === c)) location.reload(); else route(e); });
route();

/* ---------- Data ---------- */
const getJSON = path => inline ? Promise.resolve(path.replace(/^data\//, '').replace(/\.json$/, '').split('/').reduce((o, k) => o?.[k], inline))
  : fetch('/' + path, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); });
async function loadCampus(id) {
  const [L, D, S, streets, places, transit] = await Promise.all(['listings', 'deals', 'sources', 'streets', 'places', 'transit'].map(f => getJSON(`data/${id}/${f}.json`).catch(e => { if (['streets', 'places', 'transit'].includes(f)) return null; throw e; })));
  if (id !== campus.id) return;   // another campus was picked while this one was loading
  setStreets(streets); PLACES = places || [];
  const o = store.get('origin.' + id, null); origin = o && Number.isFinite(o.lat) && Number.isFinite(o.lng) && o.label ? o : null; setPicking(false);
  SRC = S; DEALS = D; BUS = transit;
  P = L.filter(p => miles(campus.center, p) <= (campus.radiusMiles || 5)).map(p => ({ ...p, deals: D.filter(x => x.listing === p.id) }));
  for (const p of P) { p.quadWalk = Math.round(miles(campus.center, p) * 25); p.bus = busFor(p); }
  measure(); showFrom();
  $('srcRows').innerHTML = Object.entries(SRC).map(([k, s]) => [k, s, P.filter(p => p.source === k).length]).filter(r => r[2]).map(([k, s, n]) => `<tr><td>${s.url ? `<a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.name)}</a>` : esc(s.name)}</td><td style="white-space:nowrap">${ymd(s.seen).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${n}</td></tr>`).join('');
  $('heroLede').textContent = `Apartments within five miles of ${campus.short}, priced by floor plan.`;
  $('msvg').setAttribute('aria-label', `Map of listings around ${centerName()}`);
  const put = { campus: campus.name, short: campus.short, center: centerName(), n: P.length, coverage: campus.coverage || '', all: CAMPUSES.map(c => c.name).join(', ').replace(/, ([^,]*)$/, ' and $1') };
  document.querySelectorAll('[data-put]').forEach(e => { e.textContent = put[e.dataset.put]; });
  F = Object.assign({}, DEF, store.get('filters', {})); F.dist = Math.min(5, F.dist); F.hoods = F.hoods.filter(h => campus.neighborhoods.includes(h)); $('q').value = $('q2').value = F.q;
  setZoom('campus'); setBasemap(basemap); drawPills(); drawDeals(); render(); if (origin) showPoint(); buildHome(); syncMenus(); initRoommates(); route();
}
Promise.all([getJSON('data/campuses.json'), getJSON('data/summary.json').catch(() => null)]).then(([list, summary]) => {
  // Schools are listed A to Z by the short name people see, with UIUC, the first campus, on top.
  list.sort((a, b) => (b.id === 'uiuc') - (a.id === 'uiuc') || a.short.localeCompare(b.short, 'en', { sensitivity: 'base' }));
  CAMPUSES = list; SUMMARY = summary || {}; const opts = list.map(c => `<option value="${esc(c.id)}">${esc(c.short)} · ${esc(c.city)}</option>`).join('');
  $('campus').innerHTML = $('hCampus').innerHTML = opts;
  // The campus in the address wins. Links shared before there were other campuses name a listing without one and mean the first.
  const at = here(), asked = list.some(c => c.id === at.c) ? at.c : null, first = !asked && at.old && at.listing;
  const pick = (id, start) => { campus = list.find(c => c.id === id) || list[0]; store.set('campus', campus.id); $('campus').value = $('hCampus').value = campus.id;
    if (selected) { selected = null; $('detail').hidden = true; watchStreet(); }
    drawCampuses();
    if (!inline) {
      document.querySelectorAll('a[data-v]').forEach(a => { a.href = link(a.dataset.v); });
      if (start && (at.c || at.v !== 'home') && !new URLSearchParams(location.search).has('signin')) history.replaceState(null, '', link(at.v + (at.listing ? '/' + at.listing : '')));
    }
    return loadCampus(campus.id); };
  // The home page switches in place. Other pages reload so the sign-in state and board start clean, except in the one-page preview.
  const change = e => { const id = e.target.value; if (id === campus.id) return; const v = here().v; store.set('campus', id);
    if (inline) { location.hash = v; pick(id); } else if (v === 'home') { history.replaceState(null, '', link(v, id)); pick(id).catch(() => { location.href = link(v, id); }); } else location.href = link(v, id); };
  $('campus').addEventListener('change', change); $('hCampus').addEventListener('change', change);
  return pick(asked || (first ? list[0].id : store.get('campus', list[0].id)), true);
}).catch(err => { $('count').textContent = 'Could not load listings. Refresh to try again.'; console.error(err); });
})();
