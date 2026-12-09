// Quadside front end. Plain JavaScript, no build step.
// Data lives in /data/<campus>/*.json; roommate accounts and posts live in Supabase (see supabase/schema.sql).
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

// Label table cells on phones
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } })
  .observe(document, { childList: true, subtree: true });

const PLANS = [['studio', 'Studio', 1], ['br1', '1BR', 1], ['br2', '2BR', 2], ['br3', '3BR', 3], ['br4plus', '4BR+', 4]];
const BEDS = Object.fromEntries(PLANS.map(p => [p[0], p[2]]));
const AMEN = [['furnished', 'Furnished'], ['pets', 'Pets allowed'], ['inUnitLaundry', 'In-unit laundry'], ['utilitiesIncluded', 'Utilities included'],
  ['parking', 'Parking'], ['gym', 'Gym'], ['pool', 'Pool'], ['privateBath', 'Private bath per bedroom']];
const DEF = { q: '', types: [], price: 3000, dist: 5.5, hoods: [], lease: '', f27: false, amen: [], dealOnly: false, savedOnly: false, unk: false, sort: 'dist' };

let campus, P = [], DEALS = [], SRC = {}, F, saved = new Set(store.get('saved', [])), zoom = 1.6, shown = [];

const perPerson = (p, k) => p.prices[k] == null ? null : (p.priceBasis === 'perUnit' && k !== 'anyPlan' ? p.prices[k] / BEDS[k] : p.prices[k]);
function bestPP(p) {
  const ks = F.types.length ? F.types : Object.keys(p.prices); let best = null;
  for (const k of ks) { const v = perPerson(p, k); if (v != null && (best == null || v < best)) best = v; }
  if (best == null && F.types.length && p.prices.anyPlan != null) return { v: p.prices.anyPlan, unk: true };
  return best == null ? null : { v: best, unk: false };
}
function match(p) {
  if (F.q) { const s = [p.name, p.address, p.manager, p.neighborhood].join(' ').toLowerCase(); if (!F.q.toLowerCase().split(/\s+/).every(w => s.includes(w))) return false; }
  if (p.d > F.dist) return false;
  if (F.hoods.length && !F.hoods.includes(p.neighborhood)) return false;
  if (F.lease && p.priceBasis !== F.lease) return false;
  if (F.f27 && p.leaseStart !== '2027-08') return false;
  if (F.dealOnly && !p.deals.length) return false;
  if (F.savedOnly && !saved.has(p.id)) return false;
  const b = bestPP(p); if (b == null || (b.unk && !F.unk) || b.v > F.price) return false;
  for (const a of F.amen) if (!p.amenities.includes(a) && !F.unk) return false;
  return true;
}
function drawFilters() {
  $('fType').innerHTML = chipHTML(PLANS, v => F.types.includes(v), 't');
  $('fHood').innerHTML = chipHTML(campus.neighborhoods.map(h => [h, h]), v => F.hoods.includes(v), 'h');
  $('fLease').innerHTML = chipHTML([['perPerson', 'By the bed'], ['perUnit', 'Whole unit']], v => F.lease === v, 'l');
  $('fAmen').innerHTML = AMEN.map(([k, l]) => `<label class="ck"><input type="checkbox" data-a="${k}" ${F.amen.includes(k) ? 'checked' : ''}> ${l}</label>`).join('');
  $('q').value = F.q; $('price').value = F.price; $('dist').value = F.dist;
  for (const k of ['f27', 'dealOnly', 'savedOnly', 'unk']) $(k).checked = F[k];
  $('sort').value = F.sort;
}
function card(p) {
  const sel = new Set(F.types);
  const rungs = PLANS.filter(([k]) => p.prices[k] != null).map(([k, l]) => {
    const pp = perPerson(p, k);
    const sub = p.priceBasis === 'perPerson' ? (BEDS[k] === 1 ? '/mo' : '/person') : (BEDS[k] > 1 ? `≈${money(pp)}/person` : '/mo');
    return `<div class="rung${sel.has(k) ? ' sel' : ''}">${l} from<b>${money(p.prices[k])}</b><small>${sub}</small></div>`;
  }).join('') + (p.prices.anyPlan != null ? `<div class="rung">Any plan from<b>${money(p.prices.anyPlan)}</b><small>${p.priceBasis === 'perPerson' ? '/person' : '/mo'}</small></div>` : '');
  const s = SRC[p.source] || { name: 'Source', url: '#' }, age = ageDays(p.seen);
  const tags = [p.neighborhood, p.priceBasis === 'perPerson' ? 'By the bed' : 'Whole unit', ...AMEN.filter(([k]) => p.amenities.includes(k)).map(a => a[1]), p.leaseStart === '2027-08' ? 'Fall 2027' : ''].filter(Boolean);
  return `<article class="card" id="c-${esc(p.id)}"><div class="ch"><div><h3>${esc(p.name)}</h3><div class="meta">${esc(p.address)}${p.manager ? ' · ' + esc(p.manager) : ''}</div></div>
  <button class="heart" type="button" data-s="${esc(p.id)}" aria-pressed="${saved.has(p.id)}" aria-label="Save ${esc(p.name)}">${saved.has(p.id) ? '♥' : '♡'}</button></div>
  <div class="meta"><b style="color:var(--ink)">${p.d.toFixed(1)} mi</b> to the ${esc(campus.center.label)} · ≈${p.walk} min walk · ≈${p.bike} min bike</div>
  <div class="ladder">${rungs}</div>${p.deals.map(d => `<div class="deal">${esc(d.text)}</div>`).join('')}
  <div class="tags">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
  ${p.note ? `<div class="meta">${esc(p.note)}</div>` : ''}
  <div class="src"><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.name)}</a><span class="age${age > STALE ? ' stale' : ''}">${age > STALE ? 'Check price, seen ' : 'Seen '}${ageText(age)}</span></div></article>`;
}
function render() {
  store.set('filters', F);
  $('pOut').textContent = F.price >= 3000 ? 'Any' : money(F.price);
  $('dOut').textContent = F.dist >= 5.5 ? 'Within 5+ mi' : `Within ${F.dist} mi (≈${Math.round(F.dist * 25)} min walk)`;
  shown = P.filter(match);
  const real = p => p.deals.some(d => d.kind !== 'flag');
  const key = { dist: (a, b) => a.d - b.d, price: (a, b) => (bestPP(a)?.v ?? 1e9) - (bestPP(b)?.v ?? 1e9),
    deal: (a, b) => real(b) - real(a) || b.deals.length - a.deals.length || a.d - b.d, name: (a, b) => a.name.localeCompare(b.name) }[F.sort];
  shown.sort(key);
  $('count').textContent = `${shown.length} of ${P.length} places`;
  $('cards').innerHTML = shown.length ? shown.map(card).join('') : `<div class="empty">Nothing matches every filter. Try a wider distance, a higher rent, or include listings with unknown details.<br><br><button class="btn" type="button" id="reset2">Reset filters</button></div>`;
  drawMap();
}
const msvg = $('msvg');
function drawMap() {
  if (!campus) return;
  const W = msvg.clientWidth, Hh = msvg.clientHeight; if (!W || !Hh) return;
  const C = campus.center, ppm = Math.min(W, Hh) / 2 / zoom, cx = W / 2, cy = Hh / 2, kx = Math.cos(C.lat * Math.PI / 180) * 69.17;
  const X = lng => cx + (lng - C.lng) * kx * ppm, Y = lat => cy - (lat - C.lat) * 69 * ppm;
  const on = new Set(shown.map(p => p.id)), t = (x, y, txt, a = 'start', w = 400) => `<text x="${x}" y="${y}" font-size="12" font-weight="${w}" text-anchor="${a}" fill="var(--mute)">${esc(txt)}</text>`;
  let s = '';
  for (const r of [0.5, 1, 2, 3, 5]) { if (r > zoom * 1.6) continue; s += `<circle cx="${cx}" cy="${cy}" r="${r * ppm}" fill="none" stroke="var(--line)" stroke-width="1.5"/>` + t(cx + r * ppm * 0.71 + 4, cy - r * ppm * 0.71 - 4, r + ' mi'); }
  for (const l of campus.mapLines || []) {
    if (l.campusOnly && zoom >= 3) continue;
    if (l.type === 'v') { const x = X(l.lng); s += `<line x1="${x}" y1="0" x2="${x}" y2="${Hh}" stroke="var(--mute)" stroke-dasharray="4 5" opacity=".5"/>` + t(x + 5, 16, l.label) + (l.left ? t(x - 8, Hh - 10, l.left, 'end') : '') + (l.right ? t(x + 8, Hh - 10, l.right) : ''); }
    else { const y = Y(l.lat); s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="var(--mute)" stroke-dasharray="2 6" opacity=".4"/>` + t(6, y - 5, l.label); }
  }
  const q = Math.max(4, ppm * 0.06);
  s += `<rect x="${cx - q}" y="${cy - q * 3}" width="${q * 2}" height="${q * 6}" rx="3" fill="var(--ok)" opacity=".85"/><text x="${cx}" y="${cy + q * 3 + 16}" font-size="13" font-weight="600" text-anchor="middle" fill="var(--ink)">${esc(C.label)}</text>`;
  for (const p of P.slice().sort((a, b) => on.has(a.id) - on.has(b.id))) {
    const x = X(p.lng), y = Y(p.lat); if (x < -6 || y < -6 || x > W + 6 || y > Hh + 6) continue; const m = on.has(p.id);
    s += `<circle class="dot" data-id="${esc(p.id)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${m ? 7 : 4}" fill="${m ? (p.deals.length ? 'var(--tom)' : 'var(--blue)') : 'var(--line)'}" stroke="var(--bg)" stroke-width="2"><title>${esc(p.name)}</title></circle>`;
  }
  const off = shown.filter(p => { const x = X(p.lng), y = Y(p.lat); return x < 0 || y < 0 || x > W || y > Hh; }).length;
  if (off) s += t(W - 8, 18, off + ' more outside view', 'end');
  s += `<g font-size="12" fill="var(--ink)"><circle cx="14" cy="${Hh - 30}" r="6" fill="var(--blue)"/><text x="26" y="${Hh - 26}">Matches</text><circle cx="14" cy="${Hh - 12}" r="6" fill="var(--tom)"/><text x="26" y="${Hh - 8}">Has a deal</text></g>`;
  msvg.innerHTML = s;
}
const mapRO = new ResizeObserver(drawMap); mapRO.observe(msvg);

// Deals
let dealKind = 'all';
const KINDS = [['all', 'All'], ['price', 'Price drops'], ['free', 'Free rent'], ['fee', 'Waived fees & deposits'], ['flag', 'Advertised, details on listing']];
function drawDeals() {
  $('dealKind').innerHTML = chipHTML(KINDS, v => v === dealKind, 'k');
  const groups = {};
  for (const d of DEALS.filter(d => dealKind === 'all' || d.kind === dealKind)) { const p = P.find(x => x.id === d.listing); if (!p) continue; const g = p.manager || 'Independent or not listed'; (groups[g] = groups[g] || []).push([d, p]); }
  const names = Object.keys(groups).sort((a, b) => a.startsWith('Independent') - b.startsWith('Independent') || a.localeCompare(b));
  $('dealList').innerHTML = names.length ? names.map(g => `<div class="dgroup"><h3>${esc(g)}</h3><ul class="dlist">${groups[g].sort((a, b) => (a[0].kind === 'flag') - (b[0].kind === 'flag')).map(([d, p]) => {
    const s = SRC[d.source] || {}, age = ageDays(d.seen);
    return `<li><div><b>${esc(p.name)}</b> · <span class="meta">${p.d.toFixed(1)} mi · ${esc(p.neighborhood)}</span><div class="${d.kind === 'flag' ? 'meta' : 'deal'}" style="margin-top:4px;display:inline-block">${esc(d.text)}</div></div>
    <div class="note" style="text-align:right"><a href="${esc(s.url || '#')}" rel="noopener" target="_blank">Source</a><br><span class="age${age > STALE ? ' stale' : ''}">Seen ${ageText(age)}</span></div></li>`; }).join('')}</ul></div>`).join('')
    : '<div class="empty">No deals of this kind right now.</div>';
}

// Roommates (Supabase)
const AREAS = ['Campustown', 'Urbana near campus', 'Downtown Champaign', 'Farther out is fine'];
const RTAGS = ['Early riser', 'Night owl', 'Very tidy', 'Relaxed about mess', 'Quiet', 'Social', 'Has a pet', 'Wants a pet-free place', 'Non-smoker', 'Works from home', 'Gym regular', 'Cooks a lot'];
const KL = { have: 'Has a place', need: 'Needs a place', group: 'Forming a group' };
let rSel = { areas: [], tags: [] }, posts = [], sb = null, me = null, mine = null;
function drawRChips() { $('rAreas').innerHTML = chipHTML(AREAS.map(a => [a, a]), v => rSel.areas.includes(v), 'ra'); $('rTags').innerHTML = chipHTML(RTAGS.map(a => [a, a]), v => rSel.tags.includes(v), 'rt'); }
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
  const f = $('rmFilter').value, list = posts.filter(p => p.user_id !== me?.id && (!f || p.kind === f)).map(p => ({ ...p, m: score(p) })).sort((a, b) => b.m - a.m);
  $('rmCount').textContent = `${list.length} ${list.length === 1 ? 'post' : 'posts'}`;
  $('rmList').innerHTML = list.length ? list.map(p => `<div class="mate"><div class="ch"><b style="font-size:17px">${esc(p.name)} · <span class="meta">${esc(p.year)}</span></b><span class="match">${p.m}% match</span></div>
   <div class="meta">${esc(KL[p.kind] || '')} · up to ${money(+p.budget || 0)}/person · moving ${esc(p.move || 'flexible')}</div>${p.about ? `<div>${esc(p.about)}</div>` : ''}
   <div class="tags">${[...(p.areas || []), ...(p.tags || [])].map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div><div class="meta">Reach out: <b style="color:var(--ink)">${esc(p.contact)}</b> · verified student</div></div>`).join('')
    : '<div class="empty">No other posts yet. Share the site with classmates so they can add theirs.</div>';
}
function fillForm(p) {
  if (!p) return; $('rName').value = p.name || ''; $('rYear').value = p.year || 'Junior'; $('rBudget').value = p.budget || 900; $('rMove').value = p.move || '';
  $('rKind').value = p.kind || 'need'; $('rAbout').value = p.about || ''; $('rContact').value = p.contact || ''; rSel = { areas: p.areas || [], tags: p.tags || [] };
  drawRChips(); $('rDel').hidden = false; $('rmFormTitle').textContent = 'Your post (saved)';
}
const allowed = email => (campus.emailDomains || []).some(d => email.toLowerCase().endsWith('@' + d));
async function loadPosts() {
  const { data, error } = await sb.from('roommate_posts').select('*').eq('campus', campus.id).order('updated_at', { ascending: false }).limit(500);
  if (error) { $('rmStatus').textContent = 'Could not load posts: ' + error.message; return; }
  posts = data || []; mine = posts.find(p => p.user_id === me.id) || null; if (mine) fillForm(mine); drawPosts();
}
async function onSession(session) {
  me = session?.user || null;
  const ok = me && allowed(me.email || '');
  $('signedOut').hidden = !!ok; $('signedIn').hidden = !ok; $('rmArea').hidden = !ok;
  if (me && !ok) { $('authMsg').textContent = 'That account is not a university email. Sign in with your @' + campus.emailDomains[0] + ' address.'; await sb.auth.signOut(); return; }
  if (ok) { $('whoami').textContent = me.email; $('rmStatus').textContent = 'Post what you are looking for, then browse everyone else sorted by how well they match you.'; loadPosts(); }
}
function initRoommates() {
  drawRChips();
  const cfg = window.QUADSIDE_CONFIG || {};
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !window.supabase) { $('authBox').hidden = true; $('rmStatus').textContent = 'The roommate board is not connected yet. Add Supabase keys to config.js to turn it on.'; return; }
  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  sb.auth.getSession().then(({ data }) => onSession(data.session));
  sb.auth.onAuthStateChange((_e, session) => { if ((session?.user?.id || null) !== (me?.id || null)) onSession(session); });
}
$('authForm').addEventListener('submit', async e => {
  e.preventDefault(); const email = $('authEmail').value.trim();
  if (!allowed(email)) { $('authMsg').textContent = 'Use your @' + campus.emailDomains[0] + ' address so we can confirm you are a student.'; return; }
  $('authMsg').textContent = 'Sending…';
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname + '#roommates' } });
  $('authMsg').textContent = error ? 'Could not send the link: ' + error.message : 'Check ' + email + ' for a sign-in link. It may take a minute.';
});
$('signOut').addEventListener('click', async () => { await sb.auth.signOut(); onSession(null); });
$('rAreas').addEventListener('click', e => { const v = e.target.dataset.ra; if (v) { rSel.areas = tog(rSel.areas, v); drawRChips(); drawPosts(); } });
$('rTags').addEventListener('click', e => { const v = e.target.dataset.rt; if (v) { rSel.tags = tog(rSel.tags, v); drawRChips(); drawPosts(); } });
$('rmFilter').addEventListener('change', drawPosts);
['rBudget', 'rMove'].forEach(k => $(k).addEventListener('input', drawPosts));
$('rmForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!sb || !me) return;
  const p = { user_id: me.id, campus: campus.id, name: $('rName').value.trim().slice(0, 40), year: $('rYear').value, budget: +$('rBudget').value, move: $('rMove').value || null,
    kind: $('rKind').value, areas: rSel.areas, tags: rSel.tags, about: $('rAbout').value.trim().slice(0, 400), contact: $('rContact').value.trim().slice(0, 80), updated_at: new Date().toISOString() };
  $('rMsg').textContent = 'Saving…';
  const { error } = await sb.from('roommate_posts').upsert(p);
  $('rMsg').textContent = error ? 'Could not save: ' + error.message : 'Posted. Verified students can see it now.';
  if (!error) { mine = p; $('rDel').hidden = false; $('rmFormTitle').textContent = 'Your post (saved)'; loadPosts(); }
});
$('rDel').addEventListener('click', async () => {
  const { error } = await sb.from('roommate_posts').delete().eq('user_id', me.id);
  $('rMsg').textContent = error ? 'Could not remove the post: ' + error.message : 'Your post was removed.';
  if (!error) { mine = null; $('rDel').hidden = true; $('rmFormTitle').textContent = 'Your post'; loadPosts(); }
});

// Listing events
const PRESETS = [['Under $900 near campus', { price: 900, dist: 1 }], ['Studios & 1BRs', { types: ['studio', 'br1'] }], ['Pet friendly', { amen: ['pets'] }],
  ['Furnished, by the bed', { amen: ['furnished'], lease: 'perPerson' }], ['Has a deal', { dealOnly: true, sort: 'deal' }],
  ['Whole units for groups', { lease: 'perUnit', types: ['br2', 'br3', 'br4plus'] }], ['Utilities included', { amen: ['utilitiesIncluded'] }]];
$('presets').innerHTML = PRESETS.map(([l], i) => `<button type="button" class="chip" data-p="${i}">${l}</button>`).join('');
$('presets').addEventListener('click', e => { const i = e.target.dataset.p; if (i == null) return; F = Object.assign({}, DEF, PRESETS[i][1]); drawFilters(); render(); });
$('filters').addEventListener('click', e => { const b = e.target.closest('button.chip'); if (!b) return;
  if (b.dataset.t) F.types = tog(F.types, b.dataset.t); else if (b.dataset.h) F.hoods = tog(F.hoods, b.dataset.h); else if (b.dataset.l) F.lease = F.lease === b.dataset.l ? '' : b.dataset.l; else return;
  drawFilters(); render(); });
$('filters').addEventListener('change', e => { const a = e.target.dataset.a; if (a) { F.amen = tog(F.amen, a); render(); } });
$('q').addEventListener('input', e => { F.q = e.target.value; render(); });
$('price').addEventListener('input', e => { F.price = +e.target.value; render(); });
$('dist').addEventListener('input', e => { F.dist = +e.target.value; render(); });
for (const k of ['f27', 'dealOnly', 'savedOnly', 'unk']) $(k).addEventListener('change', e => { F[k] = e.target.checked; render(); });
$('sort').addEventListener('change', e => { F.sort = e.target.value; render(); });
const doReset = () => { F = Object.assign({}, DEF); drawFilters(); render(); };
$('reset').addEventListener('click', doReset);
$('cards').addEventListener('click', e => { if (e.target.id === 'reset2') return doReset(); const h = e.target.closest('.heart'); if (!h) return;
  const id = h.dataset.s; saved.has(id) ? saved.delete(id) : saved.add(id); store.set('saved', [...saved]); render(); });
$('openF').addEventListener('click', () => $('filters').classList.add('open'));
$('closeF').addEventListener('click', () => $('filters').classList.remove('open'));
msvg.addEventListener('click', e => { const id = e.target.closest('.dot')?.dataset.id; if (!id) return; let c = $('c-' + id); if (!c) { doReset(); c = $('c-' + id); }
  c.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }); c.classList.add('hl'); setTimeout(() => c.classList.remove('hl'), 1800); });
document.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => { zoom = +b.dataset.z; document.querySelectorAll('[data-z]').forEach(x => x.setAttribute('aria-pressed', x === b)); drawMap(); }));
$('dealKind').addEventListener('click', e => { const k = e.target.dataset.k; if (k) { dealKind = k; drawDeals(); } });

// Routing
const VIEWS = ['apartments', 'deals', 'roommates', 'about'];
function route() {
  const h = location.hash.slice(1), v = VIEWS.includes(h) ? h : 'apartments';
  VIEWS.forEach(x => $('v-' + x).classList.toggle('on', x === v));
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (v === 'apartments') drawMap();
}
window.addEventListener('hashchange', route);
route();

// Load data
async function loadCampus(id) {
  const get = f => fetch(`data/${id}/${f}.json`).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
  const [L, D, S] = await Promise.all([get('listings'), get('deals'), get('sources')]);
  SRC = S; DEALS = D;
  P = L.map(p => { const d = miles(campus.center, p); return { ...p, d, walk: Math.round(d * 25), bike: Math.max(1, Math.round(d * 7.5)), deals: D.filter(x => x.listing === p.id) }; })
       .filter(p => p.d <= (campus.radiusMiles || 5) + 0.5);
  $('srcRows').innerHTML = Object.entries(SRC).map(([k, s]) => `<tr><td><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.name)}</a></td><td style="white-space:nowrap">${ymd(s.seen).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${P.filter(p => p.source === k).length}</td></tr>`).join('');
  F = Object.assign({}, DEF, store.get('filters', {}));
  drawFilters(); drawDeals(); render(); initRoommates();
}
fetch('data/campuses.json').then(r => r.json()).then(list => {
  $('campus').innerHTML = list.map(c => `<option value="${esc(c.id)}">${esc(c.short)} (${esc(c.city || c.name)})</option>`).join('') + '<option disabled>More campuses coming</option>';
  const pick = id => { campus = list.find(c => c.id === id) || list[0]; $('campus').value = campus.id; store.set('campus', campus.id); return loadCampus(campus.id); };
  $('campus').addEventListener('change', e => pick(e.target.value));
  return pick(store.get('campus', list[0].id));
}).catch(err => { $('count').textContent = 'Could not load listings. Refresh to try again.'; console.error(err); });
})();
