{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const KEY = 'sadPlan.v1';
let DB; try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { DB = {}; }
DB.stars = DB.stars || {}; DB.plans = DB.plans || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch {} };

/* ——— Голос ——— */
let voice = null;
function pickVoice() { const v = speechSynthesis.getVoices().filter(v => v.lang && v.lang.startsWith('en-US')); voice = v.find(x => /Premium|Enhanced/.test(x.name)) || v.find(x => /Samantha|Ava|Allison|Susan/.test(x.name)) || v[0] || null; }
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function say(t) { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = .9; speechSynthesis.speak(u); }
const en = t => t ? `<button class="en" data-say="${esc(t)}">${esc(t)}</button>` : '';

/* ——— Состояние ——— */
const S = {view: 'levels', lvl: null, site: null, plan: null, step: null, sel: null, armed: null, time: 2, shade: false, zoom: 1, cx: null, cy: null, res: null, zres: [], tab: 'tree', filt: 'all', spot: null, msg: null, info: null, sandbox: false};
const TIME = ['Посадка', 'Через 5 лет', 'Взрослые'];

/* ——— Участок ——— */
function levelSite(L) { return {W: L.W, H: L.H, house: {...L.house, doors: L.house.doors, wins: L.house.wins, chim: L.house.chim || null}, fix: L.fix || [], kids: L.kids, dog: L.dog, fire: L.fire, acc: L.acc}; }
function sandSite(sb) {
  const lot = LOTS[sb.lot], W = lot.W, H = lot.H, house = placeHouse(sb.tpl, sb.hx, sb.hy, sb.hk), fix = [{t: 'walk', x: 0, y: H, w: W, h: 5}];
  if (sb.power) fix.push({t: 'power', pts: [[0, 1], [W, 1]], poles: [[Math.round(W * .75), 1]]});
  if (sb.sewer) { const r = house.rects.reduce((a, b) => (b.y + b.h > a.y + a.h ? b : a)); const x = Math.round(r.x + r.w / 2); fix.push({t: 'sewer', pts: [[x, r.y + r.h], [x, H]]}); }
  return {W, H, house, fix, kids: sb.kids, dog: sb.dog, fire: sb.fire, acc: 0, sand: 1};
}
function newSand() {
  const sb = {lot: 'M', tpl: 'bung', hk: 0, kids: 0, dog: 0, fire: 0, power: 0, sewer: 0};
  const T = HOUSES[sb.tpl], W = Math.max(...T.rects.map(r => r.x + r.w)), H = Math.max(...T.rects.map(r => r.y + r.h));
  sb.hx = Math.round((LOTS.M.W - W) / 2); sb.hy = LOTS.M.H - H - 20;
  return {sb, objs: [], bubbles: [], nid: 1, step: 'setup'};
}
function freshPlan(L) {
  const plan = {objs: [], bubbles: [], nid: 1, step: L.audit ? 'audit' : 'analysis', seen: [], found: []};
  for (const p of L.pre || []) { const o = {...p, id: plan.nid++}; if (o.t === 'el') o.pre = 1; plan.objs.push(o); }
  return plan;
}
function steps() {
  if (S.sandbox) return [['setup', 'Участок'], ['plan', 'Посадки'], ['done', 'Готово']];
  if (S.lvl.audit) return [['audit', 'Ревизия'], ['plan', 'План'], ['check', 'Проверка']];
  return [['analysis', 'Анализ'], ['zones', 'Зоны'], ['plan', 'План'], ['check', 'Проверка']];
}

function recompute() {
  if (S.sandbox) S.site = sandSite(S.plan.sb);
  S.res = evaluate(S.site, S.plan, {level: S.lvl || {}, sandbox: S.sandbox, freePre: true});
  S.zres = S.sandbox ? [] : evalZones(S.site, S.plan, S.lvl);
}
function persist() { if (S.sandbox) DB.sand = S.plan; else { DB.plans[S.lvl.id] = S.plan; if (S.res.stars > (DB.stars[S.lvl.id] || 0) && S.plan.checked) DB.stars[S.lvl.id] = S.res.stars; } save(); }

/* ——— Открытие ——— */
function openLevel(id) {
  const L = LEVELS.find(l => l.id === id); S.sandbox = false; S.lvl = L; S.site = levelSite(L);
  S.plan = DB.plans[id] || freshPlan(L); S.step = S.plan.step; S.sel = null; S.armed = null; S.zoom = 1; S.spot = null; S.msg = null; S.info = null; S.shade = S.step === 'analysis';
  recompute();
  if (L.audit && !S.plan.auditIds) { S.plan.auditIds = [...new Set(S.res.F.filter(f => f.sev === 'r').flatMap(f => f.ids))]; }
  showPlay();
}
function openSand(fresh) {
  S.sandbox = true; S.lvl = null; S.plan = (!fresh && DB.sand) || newSand(); S.step = S.plan.step || 'setup';
  S.sel = null; S.armed = null; S.zoom = 1; S.msg = null; S.info = null; S.shade = false; recompute(); showPlay();
}
function showPlay() { $('#home').hidden = true; $('#play').hidden = false; document.body.classList.add('playing'); S.tab = S.sandbox && S.step === 'setup' ? 'site' : 'tree'; renderAll(); }
function closePlay() { persist(); $('#play').hidden = true; $('#home').hidden = false; document.body.classList.remove('playing'); S.lvl = null; S.sandbox = false; renderHome(); }

/* ——— Рисование плана ——— */
const NS = 'http://www.w3.org/2000/svg';
const PCOL = {qag:'#557a43',qlo:'#6f8f4f',qen:'#7f9a76',pla:'#8cab5e',jug:'#6f8a4a',umb:'#5f7c50',cer:'#c77aa6',pil:'#4f7444',neg:'#93b062',sal:'#a3b86c',sam:'#8aa36a',wfi:'#86a35a',jac:'#9a85cc',oli:'#a3b296',lag:'#d27fa0',lem:'#7fa64a',apa:'#b8493a',arb:'#6f8f55',cal:'#c4523f',fic:'#4e7a3e',euc:'#9fb0a0',pca:'#5e7f5a',smo:'#93a873',ste:'#6e8f4f',ery:'#d0603f',wro:'#7f9f55',pho:'#6c8f45',sya:'#7aa45a',cyc:'#5a7f45',str:'#e08a3a',sni:'#7a9f6a',bru:'#e6c08f',bou:'#d0459a',toy:'#5f8048',rin:'#6f8c55',mal:'#7a9a5a',cea:'#6f86c8',man:'#8d6f58',bac:'#8aa868',art:'#b9c2a5',sap:'#cfd6cb',sme:'#7f8f6a',scl:'#a596c6',eri:'#d9d2c0',rom:'#eeeae0',rhu:'#d68aa4',ole:'#d987a0',lav:'#9f8fcf',ros:'#7f9a7f',wes:'#a9b6a0',pit:'#7e9c62',pod:'#4f7448',box:'#4d7a42',hyd:'#8aa0d8',ros2:'#d0485a',lan:'#e5a53a',pyr:'#d8723a',phr:'#9a5a4a',aat:'#9fc0a8',aam:'#9ab8b8',alo:'#8fb5b0',opu:'#8aa86a',eut:'#e0663a',sen:'#8fb3c8',dym:'#c5ccc0',muh:'#b7b38a',ley:'#9fb6c0',car:'#8fae6a',esc:'#f0a030',ach:'#e6dfae',epi:'#d9583a',sis:'#7f8fd0',heu:'#a7bd8a',fes:'#9fb7c6',die:'#d9cf7a',thy:'#9a9fc0',cen:'#a8505a'};
const ECOL = {patio_p:'#cdbba0',patio_c:'#d8d5ce',patio_dg:'#dcc38f',deck:'#b98a5a',path_p:'#cdbba0',path_dg:'#dcc38f',path_s:'#d9cdb2',gravel:'#c9c4b8',lawn:'#8fbf5a',playset:'#b5835a',swing:'#b5835a',sandb:'#eedc9a',bed:'#8b5e3c',bed_a:'#8b5e3c',firepit:'#6f4a3a',kitchen:'#a39d93',bench:'#9a7350',fountain:'#7fc6dc',boulder:'#a8a49b',pergola:'#a0764a',shed:'#a58e74',screen:'#6d5a44',binpad:'#b9b3a8',creek:'#b4bcc0',pfence:'#556070'};
const n2 = v => +v.toFixed(2);
function cloud(r, n, amp, rot = 0) {
  let d = ''; for (let i = 0; i <= n; i++) {
    const a = rot + i / n * Math.PI * 2, am = rot + (i - .5) / n * Math.PI * 2;
    const px = n2(Math.cos(a) * r), py = n2(Math.sin(a) * r), cx = n2(Math.cos(am) * r * (1 + amp)), cy = n2(Math.sin(am) * r * (1 + amp));
    d += i === 0 ? `M${px} ${py}` : `Q${cx} ${cy} ${px} ${py}`;
  } return d + 'Z';
}
function star(r, n, rot = 0) { let d = ''; for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; d += `M0 0L${n2(Math.cos(a) * r)} ${n2(Math.sin(a) * r)}`; } return d; }
function palmPath(r, n, rot = 0) { let d = ''; for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2, w = .28; d += `M0 0L${n2(Math.cos(a - w) * r * .55)} ${n2(Math.sin(a - w) * r * .55)}L${n2(Math.cos(a) * r)} ${n2(Math.sin(a) * r)}L${n2(Math.cos(a + w) * r * .55)} ${n2(Math.sin(a + w) * r * .55)}Z`; } return d; }
function drawR(o) {
  const P = PLANT[o.p], R = P.w / 2; if (o.ex) return R;
  if (S.time === 2) return R;
  if (S.time === 0) return Math.min(R, {tree: 1.6, palm: R * .55, shrub: .9, per: .6, gc: .5}[P.k]);
  return Math.max(Math.min(R, 1), R * ({f: .85, m: .6, s: .4})[P.g]);
}
function keyOf(P) { const w = P.lat.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean); return ((w[0] || '')[0] + ((w[1] || '')[0] || '')).toUpperCase(); }
function plantSym(P, r, rot, cls) {
  const c = PCOL[P.id] || '#7f9a63';
  let fill, line;
  if (P.k === 'tree') { const d = cloud(r, Math.max(9, Math.round(r * 1.3)), .12, rot); fill = `<path d="${d}" fill="${c}" fill-opacity=".55" stroke="${shade(c)}"/>`; line = `<path d="${d}"/><path d="${star(r * .55, 6, rot)}" class="thin"/><circle r="${n2(Math.max(.25, r * .05))}" class="dot"/>`; }
  else if (P.k === 'palm') { const d = palmPath(r, 11, rot); fill = `<path d="${d}" fill="${c}" stroke="${shade(c)}"/>`; line = `<path d="${d}"/>`; }
  else if (P.k === 'shrub') { const d = cloud(r, Math.max(7, Math.round(r * 2)), .16, rot); fill = `<path d="${d}" fill="${c}" stroke="${shade(c)}"/>`; line = `<path d="${d}"/><path d="M${-r * .3} 0H${r * .3}M0 ${-r * .3}V${r * .3}" class="thin"/>`; }
  else if (P.k === 'per') { fill = `<circle r="${n2(r)}" fill="${c}" stroke="${shade(c)}"/><path d="${star(r, 12, rot)}" stroke="${shade(c)}" stroke-width="${n2(r * .06)}"/>`; line = `<circle r="${n2(r)}" class="thin"/><path d="${star(r, 12, rot)}"/>`; }
  else { fill = `<circle r="${n2(r)}" fill="${c}" fill-opacity=".85"/>`; line = `<circle r="${n2(r)}" stroke-dasharray="${n2(r * .25)} ${n2(r * .15)}"/>`; }
  return `<g class="cl">${fill}</g><g class="bp ${cls || ''}">${line}</g>`;
}
function shade(hex) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.round(v * .62)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function elSym(o, fs) {
  const E = ELEM[o.k], w = o.w, h = o.h, c = ECOL[o.k];
  let cl = '', bp = `<rect width="${w}" height="${h}"/>`;
  const hatch = {pav: 'hp', con: 'hc', dg: 'hd', wood: o.w >= o.h ? 'hw' : 'hwv', grav: 'hg', turf: 'hl'}[E.mat];
  if (E.mat) { cl = `<rect width="${w}" height="${h}" fill="${c}"/>` + (E.mat === 'pav' ? `<rect width="${w}" height="${h}" fill="url(#cp)"/>` : E.mat === 'turf' ? `<rect width="${w}" height="${h}" fill="url(#cl)"/>` : E.mat === 'wood' ? `<rect width="${w}" height="${h}" fill="url(#${o.w >= o.h ? 'cw' : 'cwv'})"/>` : '');
    if (hatch) bp = `<rect width="${w}" height="${h}" fill="url(#${hatch})"/>` + bp; }
  if (E.mat === 'stone') { const n = Math.floor(Math.max(w, h) / 2.5), along = w >= h; let s = ''; for (let i = 0; i < n; i++) { const t = (i + .5) * Math.max(w, h) / n; s += `<ellipse cx="${along ? n2(t) : n2(w / 2)}" cy="${along ? n2(h / 2) : n2(t)}" rx=".85" ry=".75"/>`; } cl = `<g fill="${c}" stroke="#8d8270">${s}</g>`; bp = s; }
  if (o.k === 'playset' || o.k === 'swing' || o.k === 'sandb') { cl = `<rect width="${w}" height="${h}" fill="${c}" rx=".4"/>`; bp = `<rect width="${w}" height="${h}" rx=".4"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" class="thin"/>`; if (o.k === 'sandb') { cl = `<rect width="${w}" height="${h}" fill="${c}" stroke="#a58a55"/>`; bp = `<rect width="${w}" height="${h}" fill="url(#hd)"/><rect width="${w}" height="${h}"/>`; } }
  if (E.veg) { cl = `<rect width="${w}" height="${h}" fill="#9a6a44"/><rect x=".35" y=".35" width="${n2(w - .7)}" height="${n2(h - .7)}" fill="#5f4330"/>` + rows(w, h, '#7fa64a'); bp = `<rect width="${w}" height="${h}"/><rect x=".35" y=".35" width="${n2(w - .7)}" height="${n2(h - .7)}" class="thin"/>`; }
  if (E.round) { const r = w / 2; const inner = o.k === 'fountain' ? `<circle cx="${r}" cy="${r}" r="${n2(r * .6)}" fill="#bfe6f0"/><circle cx="${r}" cy="${r}" r="${n2(r * .18)}" fill="#e8f6fa"/>` : o.k === 'firepit' ? `<circle cx="${r}" cy="${r}" r="${n2(r * .55)}" fill="#e0763a"/>` : ''; cl = `<circle cx="${r}" cy="${r}" r="${r}" fill="${c}"/>${inner}`; bp = `<circle cx="${r}" cy="${r}" r="${r}"/><circle cx="${r}" cy="${r}" r="${n2(r * .55)}" class="thin"/>`; if (o.k === 'boulder') { const d = cloud(r, 6, .25, .5); cl = `<path transform="translate(${r} ${r})" d="${d}" fill="${c}" stroke="#77736b"/>`; bp = `<path transform="translate(${r} ${r})" d="${d}"/>`; } }
  if (o.k === 'pergola') { let s = ''; const along = w >= h; for (let i = 1; i * 1.5 < (along ? w : h); i++) s += along ? `M${n2(i * 1.5)} 0V${h}` : `M0 ${n2(i * 1.5)}H${w}`; cl = `<path d="${s}" stroke="${c}" stroke-width=".35"/><rect width="${w}" height="${h}" fill="none" stroke="${c}" stroke-width=".5"/>`; bp = `<rect width="${w}" height="${h}" stroke-dasharray=".8 .4"/><path d="${s}" class="thin"/>`; }
  if (o.k === 'shed') { cl = `<rect width="${w}" height="${h}" fill="${c}"/>`; bp = `<rect width="${w}" height="${h}"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" class="thin"/>`; }
  if (o.k === 'screen') { cl = `<rect width="${w}" height="${h}" fill="${c}"/>`; bp = `<rect width="${w}" height="${h}" fill="url(#hc)"/><rect width="${w}" height="${h}"/>`; }
  if (o.k === 'kitchen' || o.k === 'binpad' || o.k === 'bench') { cl = `<rect width="${w}" height="${h}" fill="${c}"/>`; bp = `<rect width="${w}" height="${h}"/>` + (o.k === 'kitchen' ? `<circle cx="${n2(w * .3)}" cy="${n2(h / 2)}" r=".6" class="thin"/><rect x="${n2(w * .55)}" y=".5" width="${n2(w * .3)}" height="${n2(h - 1)}" class="thin"/>` : ''); }
  if (o.k === 'creek') { const d = `M.3 ${n2(h * .2)}C${n2(w * .9)} ${n2(h * .3)} ${n2(w * .1)} ${n2(h * .7)} ${n2(w * .7)} ${n2(h * .95)}`; cl = `<path d="${d}" stroke="${c}" stroke-width="${n2(Math.min(w, h) * .55)}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#8c969b" stroke-width=".25" stroke-dasharray=".4 .5" fill="none"/>`; bp = `<path d="${d}" stroke-dasharray=".5 .4"/>`; }
  if (o.k === 'pfence') { cl = `<rect width="${w}" height="${h}" fill="none" stroke="${c}" stroke-width=".35"/><rect x="${n2(w / 2 - 2)}" y="-.4" width="4" height=".8" fill="#e8b04a"/>`; bp = `<rect width="${w}" height="${h}" stroke-dasharray="1.2 .5"/><path d="M${n2(w / 2 - 2)} 0h4" class="thick"/>`; }
  return `<g class="cl">${cl}</g><g class="bp">${bp}</g>`;
}
function rows(w, h, c) { let s = ''; const along = w >= h; for (let i = 1; i < (along ? h : w) - .5; i += 1) s += along ? `<path d="M.8 ${i}H${n2(w - .8)}" stroke="${c}" stroke-width=".25" stroke-dasharray=".3 .35"/>` : `<path d="M${i} .8V${n2(h - .8)}" stroke="${c}" stroke-width=".25" stroke-dasharray=".3 .35"/>`; return s; }
function defs() {
  const P = (id, w, h, body) => `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${body}</pattern>`;
  return P('g1', 1, 1, '<path d="M1 0H0V1" class="gl"/>') + P('g5', 5, 5, '<path d="M5 0H0V5" class="gl5"/>') +
    P('hp', 2, 1.5, '<path d="M0 0H2M0 0V.75M1 .75V1.5M0 .75H2" class="ln"/>') + P('hc', 1.2, 1.2, '<circle cx=".3" cy=".4" r=".06" class="lnf"/><circle cx=".9" cy=".95" r=".05" class="lnf"/>') +
    P('hd', 1, 1, '<circle cx=".25" cy=".3" r=".08" class="lnf"/><circle cx=".75" cy=".8" r=".06" class="lnf"/><circle cx=".7" cy=".2" r=".04" class="lnf"/>') +
    P('hg', .6, .6, '<circle cx=".2" cy=".2" r=".09" class="lnf"/><circle cx=".5" cy=".45" r=".07" class="lnf"/>') +
    P('hw', 1, .6, '<path d="M0 .6H1" class="ln"/>') + P('hwv', .6, 1, '<path d="M.6 0V1" class="ln"/>') +
    P('hl', 1.4, 1.4, '<path d="M.3 .6l.15-.35l.15.35M.9 1.2l.15-.35l.15.35" class="ln"/>') +
    P('hh', 1.4, 1.4, '<path d="M0 1.4L1.4 0" class="ln"/>') + P('hs', 2, 2, '<path d="M0 2L2 0" class="sh"/>') +
    P('hsl', 3, 3, '<path d="M0 3L3 0" class="ln" stroke-dasharray=".4 .3"/>') +
    P('cp', 2, 1.5, '<path d="M0 0H2M0 0V.75M1 .75V1.5M0 .75H2" stroke="#a8977c" stroke-width=".05"/>') +
    P('cl', 1, 1, '<path d="M0 .5H1" stroke="#7aab4a" stroke-width=".25"/>') +
    P('cw', 1, .6, '<path d="M0 .6H1" stroke="#8a6440" stroke-width=".06"/>') + P('cwv', .6, 1, '<path d="M.6 0V1" stroke="#8a6440" stroke-width=".06"/>') +
    '<marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" class="arf"/></marker>';
}
function vbBase() { const s = S.site, hasWalk = (s.fix || []).some(f => f.t === 'walk'); return {x: -5, y: -6, w: s.W + 10, h: s.H + (hasWalk ? 14 : 10)}; }
function viewBox() {
  const b = vbBase(); if (S.zoom <= 1) return b;
  const w = b.w / S.zoom, h = b.h / S.zoom; let cx = S.cx ?? b.x + b.w / 2, cy = S.cy ?? b.y + b.h / 2;
  cx = Math.max(b.x + w / 2, Math.min(b.x + b.w - w / 2, cx)); cy = Math.max(b.y + h / 2, Math.min(b.y + b.h - h / 2, cy)); S.cx = cx; S.cy = cy;
  return {x: cx - w / 2, y: cy - h / 2, w, h};
}
function txt(x, y, s, fs, cls = '', anchor = 'middle') { return `<text x="${n2(x)}" y="${n2(y)}" font-size="${n2(fs)}" text-anchor="${anchor}" class="${cls}">${esc(s)}</text>`; }

function drawPlan() {
  const svg = $('#plan'), s = S.site, R = S.res, fs = Math.max(.8, Math.min(1.7, Math.max(s.W, s.H) / 46));
  const vb = viewBox(), b = vbBase(); svg.setAttribute('viewBox', `${n2(vb.x)} ${n2(vb.y)} ${n2(vb.w)} ${n2(vb.h)}`);
  svg.style.setProperty('--sw', n2(fs * .09));
  const sand = S.sandbox, bad = id => (R.byObj[id] || []).filter(f => f.sev !== 'g');
  let h = `<defs>${defs()}</defs><rect class="paper" x="${b.x - 50}" y="${b.y - 50}" width="${b.w + 100}" height="${b.h + 100}"/>`;
  h += `<rect class="lotc" x="0" y="0" width="${s.W}" height="${s.H}"/><rect x="0" y="0" width="${s.W}" height="${s.H}" fill="url(#g1)"/><rect x="0" y="0" width="${s.W}" height="${s.H}" fill="url(#g5)"/>`;
  // Фиксированное снизу
  for (const f of s.fix || []) {
    if (f.t === 'walk') h += `<g class="o fx"><g class="cl"><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="#d8d5ce"/></g><g class="bp"><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="url(#hc)"/><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}"/></g>${txt(f.x + f.w / 2, f.y + f.h / 2 + fs * .35, 'тротуар · sidewalk', fs * .8, 'lbl')}${txt(f.x + f.w / 2, f.y + f.h + fs * 1.5, 'УЛИЦА', fs * .85, 'lbl soft')}</g>`;
    if (f.t === 'drive') h += `<g class="o fx"><g class="cl"><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="#d8d5ce"/></g><g class="bp"><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="url(#hc)"/><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}"/></g>${txt(f.x + f.w / 2, f.y + f.h / 2, 'подъезд · driveway', fs * .75, 'lbl', 'middle')}</g>`;
    if (f.t === 'slope') { h += `<g class="o fx"><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" fill="url(#hsl)"/>`; for (let i = 1; i <= 3; i++) { const x = f.x + f.w * i / 4; h += `<path d="M${x} ${f.y + 2}V${f.y + f.h - 3}" class="arrow" marker-end="url(#ar)"/>`; } h += txt(f.x + f.w * .62, f.y + f.h / 2, `склон ${f.pct}% ↓`, fs, 'lbl') + '</g>'; }
    if (f.t === 'pool') h += `<g class="o fx"><g class="cl"><rect x="${f.x - .8}" y="${f.y - .8}" width="${f.w + 1.6}" height="${f.h + 1.6}" rx="1.2" fill="#e5ddcd"/><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx=".8" fill="#5fc0d6"/></g><g class="bp"><rect x="${f.x - .8}" y="${f.y - .8}" width="${f.w + 1.6}" height="${f.h + 1.6}" rx="1.2"/><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx=".8"/></g>${txt(f.x + f.w / 2, f.y + f.h / 2 + fs * .3, 'БАССЕЙН · pool', fs, 'lbl')}</g>`;
    if (f.t === 'sewer') h += `<g class="o fx"><path d="M${f.pts.map(p => p.join(' ')).join('L')}" class="sewer"/>${txt(f.pts[1][0] + fs * .6, (f.pts[0][1] + f.pts[1][1]) / 2, 'канализация · sewer', fs * .7, 'lbl soft', 'start')}</g>`;
  }
  // Оверлеи: пожарные зоны, тень
  h += `<clipPath id="lotclip"><rect x="0" y="0" width="${s.W}" height="${s.H}"/></clipPath>`;
  if (s.fire) { h += '<g clip-path="url(#lotclip)">'; for (const [m, l] of [[5, 'Zone 0 · 0–5 ft'], [30, 'Zone 1 · 5–30 ft']]) { for (const r of s.house.rects) h += `<rect x="${r.x - m}" y="${r.y - m}" width="${r.w + 2 * m}" height="${r.h + 2 * m}" rx="${m}" class="fz"/>`; const r0 = s.house.rects[0]; h += txt(Math.max(1, r0.x - m + 1), Math.min(s.H - 1, r0.y + r0.h + m - .6), l, fs * .75, 'lbl fzl', 'start'); } h += '</g>'; }
  if (S.shade) { const pls = S.plan.objs.filter(o => o.t === 'pl'); let c = ''; for (let x = 0; x < s.W; x += 2) for (let y = 0; y < s.H; y += 2) { const L = lightAt(s, pls, x + 1, y + 1); if (L) c += `<rect x="${x}" y="${y}" width="2" height="2" class="${L === 2 ? 'sh2' : 'sh1'}"/>`; } h += `<g class="shade">${c}</g>`; }
  // Дом
  const H = s.house; h += `<g class="o fx house ${S.sandbox && S.step === 'setup' ? 'mv' : ''}" data-house="1">`;
  for (const r of H.rects) h += `<g class="cl"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#a79d8e"/></g><g class="bp"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="url(#hh)"/></g>`;
  h += `<path d="${H.rects.map(r => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}z`).join('')}" class="wall"/>`;
  for (const w of H.wins) { const v = w.s === 'n' || w.s === 's'; h += `<rect x="${v ? w.x - 1.5 : w.x - .3}" y="${v ? w.y - .3 : w.y - 1.5}" width="${v ? 3 : .6}" height="${v ? .6 : 3}" class="win"/>`; if (w.k === 'kitchen') h += txt(w.x + NRM[w.s][0] * 2.2, w.y + NRM[w.s][1] * 2.2 + (w.s === 's' ? fs * .7 : 0), 'кухня', fs * .7, 'lbl soft'); }
  for (const d of H.doors) {
    let side = 's'; for (const r of H.rects) { if (Math.abs(d.y - r.y) < .1 && d.x > r.x && d.x < r.x + r.w) side = 'n'; else if (Math.abs(d.y - r.y - r.h) < .1 && d.x > r.x && d.x < r.x + r.w) side = 's'; else if (Math.abs(d.x - r.x) < .1 && d.y > r.y && d.y < r.y + r.h) side = 'w'; else if (Math.abs(d.x - r.x - r.w) < .1 && d.y > r.y && d.y < r.y + r.h) side = 'e'; }
    const [nx, ny] = NRM[side], tx = -ny, ty = nx, ax = d.x - tx * 1.5, ay = d.y - ty * 1.5, bx = d.x + tx * 1.5, by = d.y + ty * 1.5;
    h += `<path d="M${ax} ${ay}L${bx} ${by}" class="door"/><path d="M${ax} ${ay}L${ax + nx * 3} ${ay + ny * 3}A3 3 0 0 ${side === 'n' || side === 'e' ? 1 : 0} ${bx} ${by}" class="swing"/>`;
  }
  if (H.chim) h += `<rect x="${H.chim[0] - 1}" y="${H.chim[1] - 1}" width="2" height="2" class="chim"/>`;
  const r0 = H.rects[0]; h += txt(r0.x + r0.w / 2, r0.y + r0.h / 2, 'ДОМ', fs * 1.3, 'lbl big') + txt(r0.x + r0.w / 2, r0.y + r0.h / 2 + fs * 1.4, `${H.hh} ft`, fs * .7, 'lbl soft') + '</g>';
  // Пузыри (под объектами)
  const zoneStep = S.step === 'zones';
  for (const bb of S.plan.bubbles) { const Z = ZONES[bb.z]; h += `<g class="bub ${zoneStep ? 'on' : 'off'}" data-b="${bb.id}"><circle cx="${bb.x}" cy="${bb.y}" r="${bb.r}" fill="${Z.c}" stroke="${Z.c}"/>${txt(bb.x, bb.y + fs * .35, Z.ru, fs * (zoneStep ? 1 : .8), 'lbl bubl')}</g>`; }
  // Элементы
  const ORD = {lawn: 0, gravel: 1, creek: 2}; const els = S.plan.objs.filter(o => o.t === 'el').sort((a, b2) => (ORD[a.k] ?? (ELEM[a.k].patio ? 3 : ELEM[a.k].path ? 4 : ELEM[a.k].frame ? 9 : ELEM[a.k].over ? 8 : 5)) - (ORD[b2.k] ?? (ELEM[b2.k].patio ? 3 : ELEM[b2.k].path ? 4 : ELEM[b2.k].frame ? 9 : ELEM[b2.k].over ? 8 : 5)));
  const movable = S.step === 'plan' || (S.sandbox && S.step === 'plan');
  for (const o of els) {
    const E = ELEM[o.k], ok = !bad(o.id).length;
    h += `<g class="o el ${ok ? 'okc' : ''} ${movable ? 'mv' : ''} ${S.sel === o.id ? 'sel' : ''}" data-id="${o.id}" transform="translate(${o.x} ${o.y})">${elSym(o, fs)}`;
    if (E.play) { const uz = E.swing ? (o.w >= o.h ? [-E.play, -E.swing, o.w + 2 * E.play, o.h + 2 * E.swing] : [-E.swing, -E.play, o.w + 2 * E.swing, o.h + 2 * E.play]) : [-E.play, -E.play, o.w + 2 * E.play, o.h + 2 * E.play]; h += `<rect x="${uz[0]}" y="${uz[1]}" width="${uz[2]}" height="${uz[3]}" class="uz"/>`; }
    if (Math.min(o.w, o.h) >= 4 && !E.round && !E.frame) h += txt(o.w / 2, o.h / 2 + fs * .3, ELEM[o.k].ru.split(' ')[0].replace(/^Ограждение$/, 'ограждение'), fs * .7, 'lbl ell');
    h += '</g>';
  }
  // Растения: от низких к высоким
  const LO = {gc: 0, per: 1, shrub: 2, palm: 3, tree: 3};
  const pls = S.plan.objs.filter(o => o.t === 'pl').sort((a, c) => LO[PLANT[a.p].k] - LO[PLANT[c.p].k] || PLANT[a.p].h - PLANT[c.p].h);
  for (const o of pls) {
    const P = PLANT[o.p], r = drawR(o), ok = !bad(o.id).length, rot = (o.id * 1.7) % 6.28;
    const mv = movable && !(o.ex && o.keep) && !o.ex;
    h += `<g class="o pl ${ok ? 'okc' : ''} ${mv ? 'mv' : ''} ${o.ex ? 'ex' : ''} ${S.sel === o.id ? 'sel' : ''}" data-id="${o.id}" transform="translate(${n2(o.x)} ${n2(o.y)})">${plantSym(P, r, rot)}`;
    if (o.ex) h += `<circle r="${P.w / 2}" class="drip"/>` + txt(0, -P.w / 2 - fs * .4, o.keep ? 'охраняемый дуб · dripline' : 'существующее', fs * .7, 'lbl soft');
    if (S.sel === o.id && r < P.w / 2 - .1) h += `<circle r="${P.w / 2}" class="mature"/>`;
    if (r >= 1.6 || S.sel === o.id) h += txt(0, fs * .3, keyOf(P), fs * Math.min(.85, Math.max(.5, r * .35)), 'lbl key');
    h += '</g>';
  }
  for (const f of s.fix || []) {
    if (f.t === 'power') { h += `<g class="o fx"><path d="M${f.pts.map(p => p.join(' ')).join('L')}" class="pwr"/>${(f.poles || []).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r=".8" class="pole"/>`).join('')}${txt(f.pts[0][0] + 2, f.pts[0][1] - .9, 'ЛЭП · power line', fs * .75, 'lbl', 'start')}</g>`; }
    if (f.t === 'gate') h += `<g class="o fx"><path d="M${f.x} ${f.y - 1.8}V${f.y + 1.8}" class="gate"/>${txt(f.x + (f.x === 0 ? 1 : -1), f.y + 3.4, 'калитка', fs * .7, 'lbl soft', f.x === 0 ? 'start' : 'end')}</g>`;
    if (f.t === 'nwin') h += `<g class="o fx"><path d="M${f.x} ${f.y - 2}V${f.y + 2}" class="nwin"/>${txt(f.x + (f.x === 0 ? .8 : -.8), f.y - 2.6, 'окно соседа', fs * .7, 'lbl soft', f.x === 0 ? 'start' : 'end')}</g>`;
    if (f.t === 'ugly') h += `<g class="o fx"><rect x="${f.x - 1.3}" y="${f.y - 1}" width="2.6" height="2" class="ugly"/>${txt(f.x, f.y + .35, 'AC', fs * .6, 'lbl')}</g>`;
  }
  h += `<rect x="0" y="0" width="${s.W}" height="${s.H}" class="pline"/>`;
  // Значки проблем
  const showBadges = S.step === 'plan' || S.step === 'check' || S.step === 'done' || (S.step === 'audit' && false);
  if (showBadges) for (const o of S.plan.objs) {
    const f = bad(o.id); if (!f.length) continue; const red = f.some(x => x.sev === 'r');
    let bx, by; if (o.t === 'pl') { const r = drawR(o); bx = o.x + r * .72; by = o.y - r * .72; } else { bx = o.x + o.w; by = o.y; }
    h += `<g class="badge ${red ? (sand ? 'or' : 'rd') : 'yl'}" data-id="${o.id}"><circle cx="${n2(bx)}" cy="${n2(by)}" r="${n2(fs * .6)}"/>${txt(bx, by + fs * .3, '!', fs * .85, 'bt')}</g>`;
  }
  if (S.step === 'audit') for (const id of S.plan.found || []) { const o = S.plan.objs.find(x => x.id === id); if (!o) continue; let bx, by; if (o.t === 'pl') { const r = drawR(o); bx = o.x + r * .72; by = o.y - r * .72; } else { bx = o.x + o.w; by = o.y; } h += `<g class="badge rd"><circle cx="${n2(bx)}" cy="${n2(by)}" r="${n2(fs * .6)}"/>${txt(bx, by + fs * .3, '!', fs * .85, 'bt')}</g>`; }
  if (S.step === 'zones') for (const f of S.zres) for (const id of f.ids) { const bb = S.plan.bubbles.find(x => x.id === id); if (bb && f.sev !== 'g') h += `<g class="badge ${f.sev === 'r' ? 'rd' : 'yl'}"><circle cx="${n2(bb.x + bb.r * .7)}" cy="${n2(bb.y - bb.r * .7)}" r="${n2(fs * .6)}"/>${txt(bb.x + bb.r * .7, bb.y - bb.r * .7 + fs * .3, '!', fs * .85, 'bt')}</g>`; }
  // Отметки анализа
  if (S.step === 'analysis') (S.lvl.spots || []).forEach((sp, i) => { const seen = (S.plan.seen || []).includes(i); h += `<g class="spot ${seen ? 'seen' : ''} ${S.spot === i ? 'cur' : ''}" data-s="${i}"><circle cx="${sp.x}" cy="${sp.y}" r="${n2(fs * 1.25)}"/>${txt(sp.x, sp.y + fs * .4, seen ? '✓' : String(i + 1), fs * 1.1, 'st')}</g>`; });
  // Север и масштаб
  h += `<g class="north" transform="translate(${s.W + 2.5} -3)"><path d="M0 -1.6L1 1.4L0 .7L-1 1.4Z" class="arf"/>${txt(0, 3, 'N', fs * .8, 'lbl')}</g>`;
  h += `<g class="scale"><path d="M0 -3h10M0 -3.6v1.2M5 -3.4v.8M10 -3.6v1.2" class="ln2"/>${txt(0, -4.1, '0', fs * .65, 'lbl', 'middle')}${txt(10, -4.1, '10 ft', fs * .65, 'lbl', 'middle')}</g>`;
  svg.innerHTML = h;
  svg.classList.toggle('alive', !!R.alive && S.step !== 'analysis' && S.step !== 'zones' && S.step !== 'audit' && S.step !== 'setup');
  svg.classList.toggle('live', S.step === 'plan' || S.step === 'check' || S.step === 'done');
}

/* ——— Шапка и панель ——— */
function renderAll() { drawHead(); drawPlan(); drawPanel(); }
function drawHead() {
  const st = steps(), idx = st.findIndex(x => x[0] === S.step);
  $('#phead').innerHTML = `<button class="back" data-act="close">‹ ${S.sandbox ? 'Выход' : 'Проекты'}</button>
    <div class="ptitle">${esc(S.sandbox ? 'Песочница' : S.lvl.name)}</div>
    <div class="steps">${st.map((x, i) => `<button class="stp ${x[0] === S.step ? 'on' : ''} ${i < idx ? 'past' : ''}" data-step="${x[0]}"><b>${i + 1}</b> ${x[1]}</button>`).join('')}</div>
    <div class="tools"><div class="seg">${TIME.map((t, i) => `<button class="${S.time === i ? 'on' : ''}" data-time="${i}">${t}</button>`).join('')}</div>
    <button class="tg ${S.shade ? 'on' : ''}" data-act="shade" title="Тень">Тень</button><button class="tg" data-act="zout" aria-label="Отдалить">−</button><button class="tg" data-act="zin" aria-label="Приблизить">+</button></div>`;
}
function sevDot(s) { return `<i class="dot ${S.sandbox && s === 'r' ? 'or' : s}"></i>`; }
function finding(f, i) {
  const obj = f.ids.length ? S.plan.objs.find(o => o.id === f.ids[0]) : null;
  const who = obj ? (obj.t === 'pl' ? PLANT[obj.p].r : ELEM[obj.k].ru) : '';
  return `<div class="fnd ${f.sev}${S.sandbox && f.sev === 'r' ? ' or' : ''}" ${obj ? `data-pick="${obj.id}"` : ''}>${sevDot(f.sev)}<div><b>${esc(f.title)}</b>${who && !f.title.toLowerCase().includes(who.toLowerCase().slice(0, 6)) ? ` <span class="who">· ${esc(who)}</span>` : ''}${f.text ? `<p>${esc(f.text)}</p>` : ''}<div class="fmeta">${en(f.en)}${f.src && NORMS[f.src] ? `<button class="src" data-norm="${f.src}">${esc(NORMS[f.src][0])}</button>` : ''}</div></div></div>`;
}
function meter(label, v, max, okv, txtv) { const p = Math.max(0, Math.min(1, v / max)); return `<div class="meter"><span>${label}</span><div class="bar"><i style="width:${p * 100}%" class="${okv ? 'ok' : 'no'}"></i></div><em>${txtv}</em></div>`; }
function summary() {
  const R = S.res, L = S.lvl || {};
  return `<button class="sum" data-act="list"><span class="c r ${S.sandbox ? 'or' : ''}">${R.r}</span><span class="c y">${R.y}</span><span class="c g">${R.g}</span><span class="sl">${R.alive ? 'Чертёж ожил' : S.sandbox ? 'последствия · можно лучше · удачно' : 'нельзя · можно лучше · удачно'}</span></button>
    ${L.budget ? meter('Бюджет', R.cost, L.budget * 1.3, R.cost <= L.budget, `$${fmt(R.cost)} / ${fmt(L.budget)}`) : `<div class="meter"><span>Смета</span><em>≈ $${fmt(R.cost)}</em></div>`}
    ${meter('Мало воды', R.waterShare, 1, R.waterShare >= .7, Math.round(R.waterShare * 100) + '%')}
    ${L.drama ? meter('Эффектность', R.drama, Math.max(L.drama[1] === 99 ? 25 : L.drama[1] * 1.4, 10), R.drama >= L.drama[0] && R.drama <= L.drama[1], `${R.drama} · нужно ${L.drama[1] === 99 ? L.drama[0] + '+' : L.drama[0] + '–' + L.drama[1]}`) : ''}`;
}
function plantChips(P) {
  const c = [`<span class="ch">${P.h}×${P.w} ft</span>`, `<span class="ch sun">${SUN_RU[P.sun]}</span>`, `<span class="ch w${P.wat}">${P.wat}</span>`];
  if (P.nat) c.push('<span class="ch nat">нативное</span>'); if (P.tox === 2) c.push('<span class="ch bad">очень ядовито</span>'); else if (P.tox === 1) c.push('<span class="ch warn">ядовито</span>');
  if (P.dog) c.push('<span class="ch warn">собакам</span>'); if (P.th === 2) c.push('<span class="ch bad">шипы</span>'); else if (P.th) c.push('<span class="ch warn">колется</span>');
  if (P.fire) c.push('<span class="ch warn">горит</span>'); if (P.ipc) c.push(`<span class="ch bad">инвазивное</span>`); if (P.prot) c.push('<span class="ch">охраняется в LA</span>');
  return c.join('');
}
function icoPlant(P) { return `<svg viewBox="-2.4 -2.4 4.8 4.8" class="ico"><g transform="scale(${2 / 2})">${plantSym(P, 2, .3).replace('<g class="bp ">', '<g class="bp" style="display:none">')}</g></svg>`; }
function icoEl(k) { const o = {k, w: ELEM[k].sizes[0][0], h: ELEM[k].sizes[0][1]}; const m = Math.max(o.w, o.h); return `<svg viewBox="${-m * .1} ${-m * .1} ${m * 1.2} ${m * 1.2}" class="ico"><g transform="translate(${(m - o.w) / 2} ${(m - o.h) / 2})">${elSym(o, 1).replace('<g class="bp">', '<g class="bp" style="display:none">')}</g></svg>`; }
function palette() {
  const tabs = [['tree', 'Деревья'], ['shrub', 'Кусты'], ['low', 'Травы, покровы'], ...ELEM_CATS];
  if (S.sandbox) tabs.unshift(['site', 'Участок']);
  let h = `<div class="tabs">${tabs.map(t => `<button class="${S.tab === t[0] ? 'on' : ''}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div>`;
  if (S.tab === 'site') return h + siteSetup();
  if (['tree', 'shrub', 'low'].includes(S.tab)) {
    h += `<div class="filt">${[['all', 'Все'], ['nat', 'Нативные'], ['dry', 'Мало воды'], ['safe', 'Безопасные'], ['shade', 'Для полутени']].map(f => `<button class="${S.filt === f[0] ? 'on' : ''}" data-filt="${f[0]}">${f[1]}</button>`).join('')}</div>`;
    const kinds = {tree: ['tree', 'palm'], shrub: ['shrub'], low: ['per', 'gc']}[S.tab];
    const list = PLANTS.filter(P => kinds.includes(P.k) && (S.filt === 'all' || (S.filt === 'nat' && P.nat) || (S.filt === 'dry' && ['VL', 'L'].includes(P.wat)) || (S.filt === 'safe' && !P.tox && !P.dog && P.th < 2) || (S.filt === 'shade' && P.sun !== 'F')));
    h += `<div class="items">${list.map(P => `<button class="item ${S.armed && S.armed.p === P.id ? 'armed' : ''}" data-arm-p="${P.id}">${icoPlant(P)}<div><b>${esc(cap(P.r))}</b><small>${esc(P.e)} · <i>${esc(P.lat)}</i></small><div class="chips">${plantChips(P)}</div></div></button>`).join('')}</div>`;
  } else {
    const list = Object.keys(ELEM).filter(k => ELEM[k].cat === S.tab && (k !== 'pfence' || (S.site.fix || []).some(f => f.t === 'pool')));
    h += `<div class="items">${list.map(k => { const E = ELEM[k]; const price = E.one ? `$${fmt(E.one)}` : E.sq ? `$${E.sq}/кв. фут` : `$${E.lf}/пог. фут`; return `<button class="item ${S.armed && S.armed.k === k ? 'armed' : ''}" data-arm-e="${k}">${icoEl(k)}<div><b>${esc(E.ru)}</b><small>${esc(E.en)}</small><div class="chips"><span class="ch">${E.sizes[0][0]}×${E.sizes[0][1]} ft</span><span class="ch">${price}</span>${E.comb ? '<span class="ch warn">горючее</span>' : ''}${E.perm === 'yes' ? '<span class="ch nat">пропускает воду</span>' : ''}</div></div></button>`; }).join('')}</div>`;
  }
  return h;
}
function siteSetup() {
  const sb = S.plan.sb, tg = (k, l) => `<button class="tgl ${sb[k] ? 'on' : ''}" data-sb="${k}">${l}</button>`;
  return `<div class="card"><h4>Размер участка</h4><div class="row">${Object.entries(LOTS).map(([k, v]) => `<button class="chipb ${sb.lot === k ? 'on' : ''}" data-lot="${k}">${v.ru} ft</button>`).join('')}</div>
    <h4>Дом</h4><div class="row">${Object.entries(HOUSES).map(([k, v]) => `<button class="chipb ${sb.tpl === k ? 'on' : ''}" data-tpl="${k}">${v.ru}</button>`).join('')}</div>
    <div class="row"><button class="btn2" data-act="rot-house">Повернуть дом ↻</button></div><p class="hint">Дом можно двигать пальцем. Север всегда сверху: что к северу от дома — в тени.</p>
    <h4>Условия</h4><div class="row">${tg('kids', 'Маленькие дети')}${tg('dog', 'Собака')}${tg('fire', 'Пожарная зона')}${tg('power', 'Провода сзади')}${tg('sewer', 'Канализация к улице')}</div>
    <h4>Уже растёт</h4><div class="row"><button class="btn2 ${S.armed && S.armed.ex ? 'armed' : ''}" data-act="arm-oak">+ Старый дуб (охраняемый)</button></div>
    <div class="row"><button class="btn2 danger" data-act="sand-reset">Очистить всё</button></div></div>`;
}
function selCard() {
  const o = S.plan.objs.find(x => x.id === S.sel); if (!o) return '';
  const fs = (S.res.byObj[o.id] || []);
  if (o.t === 'pl') {
    const P = PLANT[o.p];
    return `<div class="card selc"><div class="selh">${icoPlant(P)}<div><b>${esc(cap(P.r))}</b><small>${en(P.e)} · <i>${esc(P.lat)}</i></small></div></div>
      <div class="chips">${plantChips(P)}<span class="ch">${KIND_RU[P.k]}</span><span class="ch">рост: ${{f: 'быстрый', m: 'средний', s: 'медленный'}[P.g]}</span><span class="ch">$${P.cost}</span></div><p class="note">${esc(P.n)}</p>
      ${fs.map(finding).join('')}
      ${o.ex && o.keep ? '<p class="hint">Существующее охраняемое дерево — его нельзя двигать.</p>' : `<div class="row"><button class="btn2" data-act="dup">Ещё такое же</button><button class="btn2 danger" data-act="del">${o.ex ? 'Удалить растение' : 'Убрать'}</button></div>`}</div>`;
  }
  const E = ELEM[o.k];
  return `<div class="card selc"><div class="selh">${icoEl(o.k)}<div><b>${esc(E.ru)}</b><small>${en(E.en)} · ${o.w}×${o.h} ft</small></div></div>
    ${fs.map(finding).join('')}
    <div class="row">${E.sizes.length > 1 ? `<label class="selsz">Размер <select data-size="1">${E.sizes.map(z => `<option value="${z.join('x')}" ${(z[0] === o.w && z[1] === o.h) || (z[1] === o.w && z[0] === o.h) ? 'selected' : ''}>${z[0]}×${z[1]} ft</option>`).join('')}</select></label>` : ''}${o.w !== o.h ? '<button class="btn2" data-act="rot">Повернуть ↻</button>' : ''}<button class="btn2" data-act="dup">Копия</button><button class="btn2 danger" data-act="del">Убрать</button></div></div>`;
}
function drawPanel() {
  const p = $('#panel'), R = S.res, L = S.lvl; let h = '';
  if (S.info) { p.innerHTML = S.info; p.scrollTop = 0; return; }
  if (S.step === 'analysis') {
    const seen = S.plan.seen || [], sp = S.spot != null ? L.spots[S.spot] : null;
    h += brief(L);
    h += `<div class="card"><h4>Шаг 1. Анализ участка <span class="en0">site analysis</span></h4><p>Дизайнер сначала изучает участок, а не рисует. Нажми на все ${L.spots.length} отметки на плане. Штриховка — тень от дома и деревьев.</p><div class="prog"><i style="width:${seen.length / L.spots.length * 100}%"></i></div></div>`;
    if (sp) h += `<div class="card spotc"><b>${esc(sp.t)}</b> ${en(sp.en)}<p>${esc(sp.why)}</p></div>`;
    h += `<button class="btn" data-step="zones" ${seen.length < L.spots.length ? 'disabled' : ''}>Дальше: зоны →</button>`;
    if (seen.length < L.spots.length) h += `<button class="lnk" data-step="zones">пропустить</button>`;
  } else if (S.step === 'zones') {
    const placed = new Set(S.plan.bubbles.map(b => b.z + b.r));
    h += `<div class="card"><h4>Шаг 2. Пузырьковая схема <span class="en0">bubble diagram</span></h4><p>Ещё без форм и материалов: только где какая зона. Выбери зону и нажми на план, потом двигай. Важно, что рядом с дверью, что видно из кухни, что в солнце.</p>
      <div class="row">${L.zones.map(([z, r], i) => { const on = S.plan.bubbles.some(b => b.zi === i); return `<button class="zchip ${on ? 'done' : ''} ${S.armed && S.armed.zi === i ? 'armed' : ''}" data-zone="${i}" ${on ? 'disabled' : ''} style="--zc:${ZONES[z].c}">${esc(ZONES[z].ru)}</button>`; }).join('')}</div></div>`;
    if (S.zres.length) h += `<div class="card">${S.zres.map(finding).join('')}</div>`;
    if (S.sel && S.plan.bubbles.some(b => b.id === S.sel)) h += `<div class="row"><button class="btn2 danger" data-act="delb">Убрать зону</button></div>`;
    h += `<button class="btn" data-step="plan">Дальше: план →</button>`;
  } else if (S.step === 'audit') {
    const ids = S.plan.auditIds || [], found = S.plan.found || [];
    h += brief(L) + `<div class="card"><h4>Ревизия <span class="en0">design review</span></h4><p>Найди опасные и грубые ошибки: нажимай на объекты, которые так ставить нельзя. Найдено ${found.length} из ${ids.length}.</p><div class="prog"><i style="width:${ids.length ? found.length / ids.length * 100 : 0}%"></i></div></div>`;
    if (S.msg) h += S.msg;
    h += `<button class="btn" data-step="plan" ${found.length < ids.length ? 'disabled' : ''}>Исправить план →</button>${found.length < ids.length ? '<button class="lnk" data-act="reveal">показать все ошибки</button>' : ''}`;
  } else if (S.step === 'plan' || (S.sandbox && S.step === 'plan')) {
    h += `<div class="sumw">${summary()}</div>`;
    if (S.sel) h += selCard();
    else if (S.armed) h += `<div class="card armedc">Нажми на план, чтобы поставить: <b>${esc(S.armed.p ? cap(PLANT[S.armed.p].r) : S.armed.k ? ELEM[S.armed.k].ru : 'дуб')}</b>. Можно ставить несколько подряд. <button class="lnk" data-act="disarm">готово</button></div>`;
    h += palette();
    h += S.sandbox ? `<button class="btn" data-step="done">Готово: что будет? →</button>` : `<button class="btn" data-step="check">Проверить проект →</button>`;
  } else if (S.step === 'setup') {
    h += `<div class="card"><h4>Песочница</h4><p>Собери свой участок: размер, дом, условия. Потом сажай — подсказки будут те же, но без оценок. Кнопка «Готово» покажет последствия.</p></div>` + siteSetup() + `<button class="btn" data-step="plan">Дальше: посадки →</button>`;
  } else if (S.step === 'check') {
    S.plan.checked = 1; persist();
    const st = S.res.stars, best = DB.stars[L.id] || 0;
    h += `<div class="card verdict"><div class="stars">${[1, 2, 3].map(i => `<span class="${i <= st ? 'on' : ''}">★</span>`).join('')}</div><p>${esc(reaction(st))}</p>${best > st ? `<small>Лучший результат: ${'★'.repeat(best)}</small>` : ''}</div>`;
    h += `<div class="card"><h4>Пожелания клиента</h4>${R.needs.map(n => `<div class="need ${n.ok ? 'ok' : 'no'}">${n.ok ? '✓' : '✗'} ${esc(n.ru)}</div>`).join('')}</div><div class="sumw">${summary()}</div>`;
    h += group('r', 'Нарушения', R) + group('y', 'Можно лучше', R) + group('g', 'Принципы и удачи', R);
    const i = LEVELS.findIndex(l => l.id === L.id);
    h += `<button class="btn" data-step="plan">← Вернуться к плану</button>${st && LEVELS[i + 1] ? `<button class="btn2 wide" data-open="${LEVELS[i + 1].id}">Следующий проект: ${esc(LEVELS[i + 1].name)}</button>` : ''}`;
  } else if (S.step === 'done') {
    h += `<div class="card verdict"><h4>Что будет с этим садом</h4><p>${R.alive ? 'Всё сложилось: чертёж ожил.' : `Серьёзных последствий: ${R.r}, неудобств: ${R.y}. Это не оценка — просто прогноз.`}</p></div><div class="sumw">${summary()}</div>`;
    h += group('r', 'Серьёзные последствия', R) + group('y', 'Со временем и в быту', R) + group('g', 'Что получилось', R);
    h += `<button class="btn" data-step="plan">← Продолжить</button>`;
  }
  p.innerHTML = h;
}
function group(sev, title, R) { const f = R.F.filter(x => x.sev === sev); return f.length ? `<div class="card grp"><h4>${sevDot(sev)} ${title} · ${f.length}</h4>${f.map(finding).join('')}</div>` : ''; }
function brief(L) {
  const tags = [L.size + ' участок', `$${fmt(L.budget)}`, STYLE_RU[L.style] + ' стиль', L.kids && 'дети', L.dog && 'собака', L.fire && 'пожарная зона', L.acc && 'кресло-коляска'].filter(Boolean);
  return `<div class="card brief"><h4>Бриф ${en('client brief')}</h4><p>${esc(L.client)}</p><ul>${L.wants.map(w => `<li>${esc(w)}</li>`).join('')}</ul><div class="chips">${tags.map(t => `<span class="ch">${esc(t)}</span>`).join('')}</div></div>`;
}
function reaction(st) { return ['Клиент не готов подписать: есть нарушения или не выполнены пожелания. Посмотри красные пункты.', 'Клиент доволен: всё безопасно и по брифу. Но можно лучше: глянь жёлтые пункты.', 'Клиент в восторге и готов к смете. Осталось довести детали.', 'Блестяще: чертёж ожил. Клиент подписывает!'][st]; }

/* ——— Ввод на плане ——— */
const svg = $('#plan');
function svgPt(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
const snap = v => Math.round(v * 2) / 2;
let drag = null;
svg.addEventListener('pointerdown', e => {
  const P = svgPt(e), t = e.target;
  const g = t.closest('[data-id]'), bub = t.closest('[data-b]'), spot = t.closest('[data-s]'), house = t.closest('[data-house]');
  if (spot && S.step === 'analysis') { const i = +spot.dataset.s; S.spot = i; S.plan.seen = [...new Set([...(S.plan.seen || []), i])]; persist(); drawPlan(); drawPanel(); return; }
  if (S.step === 'audit') { if (g) auditTap(+g.dataset.id); return; }
  if (S.step === 'zones') {
    if (S.armed && S.armed.zi != null) { const [z, r] = S.lvl.zones[S.armed.zi]; const b = {id: S.plan.nid++, z, r, zi: S.armed.zi, x: snap(P.x), y: snap(P.y)}; S.plan.bubbles.push(b); S.armed = null; S.sel = b.id; afterChange(); return; }
    if (bub) { const b = S.plan.bubbles.find(x => x.id === +bub.dataset.b); S.sel = b.id; drag = {b, dx: P.x - b.x, dy: P.y - b.y, moved: false, el: bub}; svg.setPointerCapture(e.pointerId); drawPanel(); return; }
  }
  if (S.sandbox && S.step === 'setup' && house) { const sb = S.plan.sb; drag = {house: 1, dx: P.x - sb.hx, dy: P.y - sb.hy, moved: false, el: house}; svg.setPointerCapture(e.pointerId); return; }
  if (S.armed && (S.step === 'plan' || S.step === 'setup')) { placeArmed(P); return; }
  if (g && (S.step === 'plan' || S.step === 'check' || S.step === 'done')) {
    const o = S.plan.objs.find(x => x.id === +g.dataset.id); if (!o) return;
    if (S.step !== 'plan') { S.step = 'plan'; S.plan.step = 'plan'; S.sel = o.id; renderAll(); return; }
    S.sel = o.id;
    if (!o.ex) { drag = {o, dx: P.x - o.x, dy: P.y - o.y, moved: false, el: g}; svg.setPointerCapture(e.pointerId); }
    drawPlan(); drawPanel(); return;
  }
  // пустое место: снять выделение или двигать вид
  if (S.zoom > 1) { drag = {pan: 1, sx: e.clientX, sy: e.clientY, cx: S.cx, cy: S.cy, moved: false}; svg.setPointerCapture(e.pointerId); }
  if (S.sel) { S.sel = null; drawPlan(); drawPanel(); }
});
svg.addEventListener('pointermove', e => {
  if (!drag) return;
  if (drag.pan) { const k = viewBox().w / svg.getBoundingClientRect().width; S.cx = drag.cx - (e.clientX - drag.sx) * k; S.cy = drag.cy - (e.clientY - drag.sy) * k; const vb = viewBox(); svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); return; }
  const P = svgPt(e);
  if (drag.house) { const sb = S.plan.sb; const nx = snap(P.x - drag.dx), ny = snap(P.y - drag.dy); if (nx !== sb.hx || ny !== sb.hy) { drag.moved = true; drag.el.setAttribute('transform', `translate(${nx - sb.hx} ${ny - sb.hy})`); drag.nx = nx; drag.ny = ny; } return; }
  const o = drag.o || drag.b, nx = snap(P.x - drag.dx), ny = snap(P.y - drag.dy);
  if (Math.abs(nx - o.x) + Math.abs(ny - o.y) > 0 || drag.moved) {
    drag.moved = true; drag.nx = nx; drag.ny = ny;
    if (drag.b) { drag.el.setAttribute('transform', `translate(${nx - o.x} ${ny - o.y})`); }
    else drag.el.setAttribute('transform', `translate(${nx} ${ny})`);
  }
});
function endDrag() {
  if (!drag) return; const d = drag; drag = null;
  if (d.pan || !d.moved) return;
  if (d.house) { S.plan.sb.hx = d.nx; S.plan.sb.hy = d.ny; afterChange(); return; }
  const o = d.o || d.b; o.x = d.nx; o.y = d.ny; afterChange();
}
svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
function placeArmed(P) {
  const a = S.armed;
  if (a.p) { const o = {id: S.plan.nid++, t: 'pl', p: a.p, x: snap(P.x), y: snap(P.y)}; if (a.ex) { o.ex = 1; o.keep = 1; } S.plan.objs.push(o); if (a.ex) { S.armed = null; } S.sel = null; }
  else if (a.k) { const [w, h] = ELEM[a.k].sizes[0]; const o = {id: S.plan.nid++, t: 'el', k: a.k, w, h, x: snap(P.x - w / 2), y: snap(P.y - h / 2)}; S.plan.objs.push(o); S.armed = null; S.sel = o.id; }
  afterChange();
}
function afterChange() { const was = S.res && S.res.alive; recompute(); persist(); drawPlan(); drawPanel(); if (!was && S.res.alive && (S.step === 'plan')) toast('Чертёж ожил: всё по правилам и гармонично'); }
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function auditTap(id) {
  const o = S.plan.objs.find(x => x.id === id), f = (S.res.byObj[id] || []).filter(x => x.sev !== 'g'), name = o.t === 'pl' ? cap(PLANT[o.p].r) : ELEM[o.k].ru;
  if ((S.plan.auditIds || []).includes(id)) { S.plan.found = [...new Set([...(S.plan.found || []), id])]; S.msg = `<div class="card"><b>${esc(name)}</b> — найдено!${f.map(finding).join('')}</div>`; }
  else S.msg = `<div class="card"><b>${esc(name)}</b>: здесь всё в порядке.</div>`;
  persist(); drawPlan(); drawPanel();
}

/* ——— Кнопки ——— */
document.addEventListener('click', e => {
  const b = e.target.closest('button, [data-pick]'); if (!b) return;
  const d = b.dataset;
  if (d.say) { say(d.say); e.stopPropagation(); return; }
  if (d.norm) { const N = NORMS[d.norm]; S.info = `<div class="card"><h4>${esc(N[0])}</h4><p>${esc(N[3])}</p><p class="srcl"><a href="${esc(N[2])}" target="_blank" rel="noopener">${esc(N[1])}</a></p></div><button class="btn" data-act="noinfo">← Назад</button>`; if (S.view === 'norms' && $('#play').hidden) return; drawPanel(); return; }
  if (d.act === 'noinfo') { S.info = null; drawPanel(); return; }
  if (d.open) { if (S.lvl || S.sandbox) persist(); openLevel(d.open); return; }
  if (d.view) { S.view = d.view; renderHome(); return; }
  if (d.act === 'sand') { openSand(false); return; } if (d.act === 'sand-new') { if (!DB.sand || confirm('Начать новую песочницу? Текущая будет стёрта.')) openSand(true); return; }
  if (d.act === 'reset-level') { if (confirm('Начать этот проект заново?')) { delete DB.plans[d.id]; save(); renderHome(); } return; }
  if ($('#play').hidden) return;
  if (d.act === 'close') { closePlay(); return; }
  if (d.step) { if (b.disabled) return; S.step = d.step; S.plan.step = d.step; S.armed = null; S.msg = null; if (d.step === 'analysis') S.shade = true; else if (d.step !== 'zones') S.shade = false; if (S.sandbox && d.step === 'setup') S.tab = 'site'; else if (S.tab === 'site') S.tab = 'tree'; persist(); renderAll(); $('#panel').scrollTop = 0; return; }
  if (d.time) { S.time = +d.time; drawHead(); drawPlan(); return; }
  if (d.act === 'shade') { S.shade = !S.shade; drawHead(); drawPlan(); return; }
  if (d.act === 'zin' || d.act === 'zout') { S.zoom = Math.max(1, Math.min(3, S.zoom * (d.act === 'zin' ? 1.5 : 1 / 1.5))); if (S.zoom < 1.05) { S.zoom = 1; S.cx = S.cy = null; } drawPlan(); return; }
  if (d.tab) { S.tab = d.tab; drawPanel(); return; }
  if (d.filt) { S.filt = d.filt; drawPanel(); return; }
  if (d.armP) { S.armed = S.armed && S.armed.p === d.armP ? null : {p: d.armP}; S.sel = null; drawPanel(); drawPlan(); return; }
  if (d.armE) { S.armed = S.armed && S.armed.k === d.armE ? null : {k: d.armE}; S.sel = null; drawPanel(); return; }
  if (d.zone != null && d.zone !== undefined && b.classList.contains('zchip')) { S.armed = {zi: +d.zone}; drawPanel(); return; }
  if (d.act === 'disarm') { S.armed = null; drawPanel(); return; }
  if (d.act === 'arm-oak') { S.armed = {p: 'qag', ex: 1}; drawPanel(); return; }
  if (d.pick) { S.sel = +d.pick; if (S.step !== 'plan' && S.step !== 'audit') { S.step = 'plan'; S.plan.step = 'plan'; } renderAll(); $('#panel').scrollTop = 0; return; }
  if (d.act === 'list') { S.info = `<div class="card"><h4>Все замечания</h4>${['r', 'y', 'g'].map(s => S.res.F.filter(f => f.sev === s).map(finding).join('')).join('')}</div><button class="btn" data-act="noinfo">← Назад</button>`; drawPanel(); return; }
  const o = S.plan.objs.find(x => x.id === S.sel);
  if (d.act === 'del' && o) { S.plan.objs = S.plan.objs.filter(x => x !== o); S.sel = null; afterChange(); return; }
  if (d.act === 'delb') { S.plan.bubbles = S.plan.bubbles.filter(x => x.id !== S.sel); S.sel = null; afterChange(); return; }
  if (d.act === 'dup' && o) { const c = {...o, id: S.plan.nid++, ex: 0, keep: 0, pre: 0}; if (c.t === 'pl') { c.x += PLANT[o.p].w * .8 + .5; } else { c.x += 1; c.y += 1; } delete c.ex; delete c.keep; delete c.pre; S.plan.objs.push(c); S.sel = c.id; afterChange(); return; }
  if (d.act === 'rot' && o) { const cx = o.x + o.w / 2, cy = o.y + o.h / 2; [o.w, o.h] = [o.h, o.w]; o.x = snap(cx - o.w / 2); o.y = snap(cy - o.h / 2); afterChange(); return; }
  if (d.act === 'reveal') { S.plan.found = [...(S.plan.auditIds || [])]; S.msg = `<div class="card">Все ошибки отмечены на плане. Нажми «Исправить план».</div>`; persist(); drawPlan(); drawPanel(); return; }
  const sb = S.plan.sb;
  if (sb) {
    if (d.lot) { sb.lot = d.lot; const T = placeHouse(sb.tpl, 0, 0, sb.hk), L = LOTS[sb.lot]; sb.hx = Math.max(0, Math.round((L.W - T.W) / 2)); sb.hy = Math.max(0, L.H - T.H - 20); afterChange(); return; }
    if (d.tpl) { sb.tpl = d.tpl; const T = placeHouse(sb.tpl, 0, 0, sb.hk), L = LOTS[sb.lot]; sb.hx = Math.max(0, Math.min(sb.hx, L.W - T.W)); sb.hy = Math.max(0, Math.min(sb.hy, L.H - T.H)); afterChange(); return; }
    if (d.act === 'rot-house') { const T0 = placeHouse(sb.tpl, 0, 0, sb.hk); sb.hk = (sb.hk + 1) % 4; const T1 = placeHouse(sb.tpl, 0, 0, sb.hk); sb.hx = snap(sb.hx + (T0.W - T1.W) / 2); sb.hy = snap(sb.hy + (T0.H - T1.H) / 2); afterChange(); return; }
    if (d.sb) { sb[d.sb] = sb[d.sb] ? 0 : 1; afterChange(); return; }
    if (d.act === 'sand-reset') { if (confirm('Убрать все посадки и объекты?')) { S.plan.objs = []; S.sel = null; afterChange(); } return; }
  }
});
document.addEventListener('change', e => {
  if (e.target.dataset.size) { const o = S.plan.objs.find(x => x.id === S.sel); if (!o) return; const [w, h] = e.target.value.split('x').map(Number); const cx = o.x + o.w / 2, cy = o.y + o.h / 2; const rotd = o.w < o.h && ELEM[o.k].sizes[0][0] >= ELEM[o.k].sizes[0][1]; [o.w, o.h] = rotd ? [h, w] : [w, h]; o.x = snap(cx - o.w / 2); o.y = snap(cy - o.h / 2); afterChange(); }
});

/* ——— Главные экраны ——— */
function renderHome() {
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
  const v = $('#view'); let h = '';
  if (S.view === 'levels') {
    h = `<header class="hhead"><h1>План сада</h1><p>Учимся методу ландшафтного дизайнера: анализ → зоны → план → проверка. Когда всё по правилам и гармонично, чертёж оживает в цвете.</p></header><div class="cards">`;
    for (const L of LEVELS) {
      const st = DB.stars[L.id] || 0, started = !!DB.plans[L.id];
      const tags = [L.size, `$${fmt(L.budget)}`, STYLE_RU[L.style], L.drama[0] >= 12 ? 'эффектно' : L.drama[1] <= 10 ? 'спокойно' : 'умеренно', L.kids && 'дети', L.dog && 'собака', L.fire && 'пожар', L.acc && 'доступность', L.id === 'oak' && 'старый дуб', L.id === 'pool' && 'бассейн', L.audit && 'найди ошибки'].filter(Boolean);
      h += `<div class="lcard"><button class="lmain" data-open="${L.id}"><svg viewBox="${-3} ${-3} ${L.W + 6} ${L.H + 6}" class="thumb">${thumb(L)}</svg><div><div class="lh"><b>${esc(L.name)}</b><span class="stars s">${[1, 2, 3].map(i => `<i class="${i <= st ? 'on' : ''}">★</i>`).join('')}</span></div><small>${esc(L.en)} · сложность ${'●'.repeat(L.diff)}${'○'.repeat(3 - L.diff)}</small><p>${esc(L.client)}</p><div class="chips">${tags.map(t => `<span class="ch">${esc(t)}</span>`).join('')}</div></div></button>${started ? `<button class="lnk" data-act="reset-level" data-id="${L.id}">начать заново</button>` : ''}</div>`;
    }
    h += '</div>';
  } else if (S.view === 'sand') {
    h = `<header class="hhead"><h1>Песочница</h1><p>Свой участок: выбери размер и дом, поверни его, включи условия (дети, собака, пожарная зона, провода) и сажай что хочешь. Подсветка та же, но без «нельзя». «Готово» покажет последствия.</p></header>
      <div class="cards"><button class="btn" data-act="sand">${DB.sand ? 'Продолжить песочницу' : 'Открыть песочницу'}</button>${DB.sand ? '<button class="btn2 wide" data-act="sand-new">Начать новую</button>' : ''}</div>`;
  } else if (S.view === 'method') {
    h = `<header class="hhead"><h1>Метод</h1><p>Так работают ландшафтные дизайнеры: от анализа к деталям. Английские термины можно послушать.</p></header>
      <section class="sec"><h2>Шаги проекта</h2>${METHOD.map((m, i) => `<div class="mrow"><span class="num">${i + 1}</span><div><b>${esc(m[0])}</b> ${en(m[1])}<p>${esc(m[2])}</p></div></div>`).join('')}</section>
      <section class="sec"><h2>Принципы композиции</h2><p class="hint">Те же, что в живописи: единство, баланс, ритм, акцент. Только «холст» живой и через 10 лет станет втрое больше.</p>${PRINCIPLES.map(m => `<div class="mrow"><span class="num">◆</span><div><b>${esc(m[0])}</b> ${en(m[1])}<p>${esc(m[2])}</p></div></div>`).join('')}</section>
      <section class="sec"><h2>Чтение плана</h2><div class="legend"><svg viewBox="-3 -3 66 16" class="leg">${legend()}</svg></div><p class="hint">Круг растения — его ширина во взрослом виде. Буквы — ключ из латинского названия, как в настоящих планах посадок. Переключатель «Посадка / 5 лет / Взрослые» показывает, как сад вырастет.</p></section>
      <section class="sec"><h2>Словарь</h2><div class="gloss">${GLOSS.map(g => `<div>${en(g[0])}<span>${esc(g[1])}</span></div>`).join('')}</div></section>`;
  } else if (S.view === 'plants') {
    const f = S.filt;
    h = `<header class="hhead"><h1>Растения</h1><p>${PLANTS.length} растений для юга Калифорнии. Размеры — типичные для взрослого растения; полив — WUCOLS (UC), регион South Coastal.</p></header><div class="filt">${[['all', 'Все'], ['nat', 'Нативные'], ['dry', 'Мало воды'], ['safe', 'Безопасные'], ['shade', 'Для полутени']].map(x => `<button class="${f === x[0] ? 'on' : ''}" data-filt="${x[0]}" data-hf="1">${x[1]}</button>`).join('')}</div><div class="plist">`;
    for (const P of PLANTS.filter(P => f === 'all' || (f === 'nat' && P.nat) || (f === 'dry' && ['VL', 'L'].includes(P.wat)) || (f === 'safe' && !P.tox && !P.dog && P.th < 2) || (f === 'shade' && P.sun !== 'F')))
      h += `<div class="pcard">${icoPlant(P)}<div><b>${esc(cap(P.r))}</b> <span class="kind">${KIND_RU[P.k]}</span><small>${en(P.e)} · <i>${esc(P.lat)}</i></small><div class="chips">${plantChips(P)}${P.st.map(s => `<span class="ch">${STYLE_RU[s]}</span>`).join('')}</div><p>${esc(P.n)}</p></div></div>`;
    h += '</div>';
  } else if (S.view === 'norms') {
    h = `<header class="hhead"><h1>Нормы и источники</h1><p>На них опираются подсказки. Правила городов отличаются: в реальном проекте сверяйся с местным кодексом.</p></header><div class="cards">${Object.values(NORMS).map(N => `<div class="card"><h4>${esc(N[0])}</h4><p>${esc(N[3])}</p><p class="srcl"><a href="${esc(N[2])}" target="_blank" rel="noopener">${esc(N[1])}</a></p></div>`).join('')}
      <div class="card"><h4>Цены</h4><p>Цены в игре — грубый ориентир для Лос-Анджелеса с установкой, чтобы тренировать решения по бюджету. Настоящая смета зависит от подрядчика, доступа и грунта.</p></div>
      <div class="card"><h4>Ядовитость</h4><p>«Собакам» — по списку ASPCA (он не исчерпывающий). «Очень ядовито» — растения с известными тяжёлыми отравлениями: олеандр, бругмансия, саговник, молочай тирукалли (едкий сок).</p></div></div>`;
  }
  v.innerHTML = h; v.scrollTop = 0;
}
function thumb(L) {
  let h = `<rect x="0" y="0" width="${L.W}" height="${L.H}" class="t-lot"/>`;
  for (const r of L.house.rects) h += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" class="t-house"/>`;
  for (const f of L.fix || []) { if (f.t === 'pool') h += `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="1" class="t-pool"/>`; if (f.t === 'drive') h += `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" class="t-drive"/>`; if (f.t === 'slope') h += `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" class="t-slope"/>`; }
  for (const p of L.pre || []) { if (p.t === 'pl') h += `<circle cx="${p.x}" cy="${p.y}" r="${PLANT[p.p].w / 2}" class="t-tree"/>`; else h += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" class="t-el"/>`; }
  return h;
}
function legend() {
  const items = [['qag', 4, 'дерево'], ['toy', 14, 'куст'], ['muh', 24, 'злак'], ['dym', 33, 'покров']];
  let h = ''; for (const [id, x, l] of items) h += `<g transform="translate(${x} 4)">${plantSym(PLANT[id], id === 'qag' ? 3.5 : id === 'toy' ? 3 : 2.2, .4)}</g>${txt(x, 11.5, l, 1.5, 'lbl')}`;
  h += `<rect x="40" y="1" width="7" height="6" fill="url(#hp)" class="lgr"/><rect x="40" y="1" width="7" height="6" class="lgr"/>${txt(43.5, 11.5, 'плитка', 1.5, 'lbl')}<rect x="50" y="1" width="7" height="6" fill="url(#hl)" class="lgr"/><rect x="50" y="1" width="7" height="6" class="lgr"/>${txt(53.5, 11.5, 'газон', 1.5, 'lbl')}`;
  return `<defs>${defs()}</defs>` + h;
}
document.querySelector('.tabbar').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { S.view = b.dataset.view; S.filt = 'all'; renderHome(); } });
$('#view').addEventListener('click', e => { const b = e.target.closest('[data-hf]'); if (b) { S.filt = b.dataset.filt; renderHome(); e.stopPropagation(); } }, true);

renderHome();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
window.__S = S; window.__re = afterChange;
}
