/* Проверка плана: геометрия, свет, правила, принципы. Всё в футах. */
const G = {
  d: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
  ptRect(px, py, r) { const dx = Math.max(r.x - px, 0, px - (r.x + r.w)), dy = Math.max(r.y - py, 0, py - (r.y + r.h)); return Math.hypot(dx, dy); },
  gap(a, b) { const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), 0), dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0); return Math.hypot(dx, dy); },
  ovl(a, b) { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h : 0; },
  inside(px, py, r, m = 0) { return px > r.x - m && px < r.x + r.w + m && py > r.y - m && py < r.y + r.h + m; },
  contains(a, b) { return b.x >= a.x - .01 && b.y >= a.y - .01 && b.x + b.w <= a.x + a.w + .01 && b.y + b.h <= a.y + a.h + .01; },
  grow(r, m) { return {x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m}; },
  segPt(x1, y1, x2, y2, px, py) { const vx = x2 - x1, vy = y2 - y1, L = vx * vx + vy * vy; let t = L ? ((px - x1) * vx + (py - y1) * vy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(x1 + t * vx - px, y1 + t * vy - py); },
  segRect(x1, y1, x2, y2, r) {
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy], q = [x1 - r.x, r.x + r.w - x1, y1 - r.y, r.y + r.h - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; continue; }
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
    return t1 - t0 > 1e-6;
  },
  polyDist(pts, px, py) { let m = 1e9; for (let i = 1; i < pts.length; i++) m = Math.min(m, G.segPt(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], px, py)); return m; },
};

/* Дом песочницы: поворот шаблона на k×90° по часовой стрелке и сдвиг. */
function placeHouse(tpl, x, y, k) {
  const T = HOUSES[tpl]; let W = Math.max(...T.rects.map(r => r.x + r.w)), H = Math.max(...T.rects.map(r => r.y + r.h));
  let rects = T.rects.map(r => ({...r})), doors = T.doors.map(d => ({...d})), wins = T.wins.map(w => ({...w})), chim = T.chim ? [...T.chim] : null;
  const S = {n:'e', e:'s', s:'w', w:'n'};
  for (let i = 0; i < (k % 4); i++) {
    rects = rects.map(r => ({x: H - r.y - r.h, y: r.x, w: r.h, h: r.w}));
    doors = doors.map(d => ({...d, x: H - d.y, y: d.x}));
    wins = wins.map(w => ({...w, x: H - w.y, y: w.x, s: S[w.s]}));
    if (chim) chim = [H - chim[1], chim[0]];
    [W, H] = [H, W];
  }
  const sh = o => { o.x += x; o.y += y; return o; };
  return {tpl, k, hh: T.hh, W, H, rects: rects.map(sh), doors: doors.map(sh), wins: wins.map(sh), chim: chim ? [chim[0] + x, chim[1] + y] : null};
}

const NRM = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]};
const DENSE = {qag: 1, qen: 1, fic: 1, umb: 1, pil: 1};

function plantR(o) { return PLANT[o.p].w / 2; }
function elRect(o) { return {x: o.x, y: o.y, w: o.w, h: o.h}; }

/* Свет в точке: 0 солнце, 1 полутень, 2 тень. Север — вверху. */
function lightAt(site, plants, x, y, skip) {
  let L = 0; const hh = site.house.hh;
  for (const r of site.house.rects) {
    if (x >= r.x - 1 && x <= r.x + r.w + 1 && y < r.y) { const dd = r.y - y; if (dd < hh * .8) L = Math.max(L, 2); else if (dd < hh * 1.5) L = Math.max(L, 1); }
    if (y >= r.y - 1 && y <= r.y + r.h + 1 && x > r.x + r.w && x - (r.x + r.w) < hh * .6) L = Math.max(L, 1);
    if (G.inside(x, y, r)) L = 2;
  }
  for (const t of plants) {
    if (t === skip) continue; const P = PLANT[t.p]; if (P.k !== 'tree' && P.k !== 'palm' && !(P.k === 'shrub' && P.h >= 15)) continue;
    const R = P.w / 2; if (G.d(t.x, t.y, x, y) < R * .9) L = Math.max(L, DENSE[t.p] ? 2 : 1);
  }
  return L;
}

function fixed(site, t) { return (site.fix || []).filter(f => f.t === t); }
function pointOf(site, key) {
  if (key === 'front' || key === 'back') { const d = site.house.doors.find(d => d.k === key) || site.house.doors[0]; return d && {x: d.x, y: d.y}; }
  if (key === 'gate') { const g = fixed(site, 'gate')[0]; return g && {x: g.x, y: g.y}; }
  return null;
}

/* Связность по твёрдым покрытиям. */
function walkNodes(site, els, minW = 0) {
  const n = els.filter(o => ELEM[o.k].walk && Math.min(o.w, o.h) >= minW).map(o => ({r: elRect(o), o}));
  for (const f of fixed(site, 'drive').concat(fixed(site, 'walk'))) n.push({r: f, f});
  return n;
}
function reach(nodes, from) {
  const seen = new Set(), q = [];
  nodes.forEach((n, i) => { if (from(n.r)) { seen.add(i); q.push(i); } });
  while (q.length) { const i = q.shift(); nodes.forEach((n, j) => { if (!seen.has(j) && G.gap(nodes[i].r, n.r) <= .6) { seen.add(j); q.push(j); } }); }
  return nodes.filter((_, i) => seen.has(i));
}
function connected(site, els, a, b, minW) {
  const nodes = walkNodes(site, els, minW);
  const fromA = a === 'walk' ? (r => fixed(site, 'walk').some(w => G.gap(w, r) <= .6)) : (r => { const p = pointOf(site, a); return p && G.ptRect(p.x, p.y, r) <= 1.6; });
  const got = reach(nodes, fromA);
  if (typeof b === 'string') { const p = pointOf(site, b); return !!p && got.some(n => G.ptRect(p.x, p.y, n.r) <= 1.6); }
  return got.some(n => G.gap(n.r, b) <= 1.6);
}

/* Видимость: отрезок не перекрыт домом, высокими кустами и постройками. */
function blocked(site, plants, els, x1, y1, x2, y2, minH, ignore) {
  for (const r of site.house.rects) if (G.segRect(x1, y1, x2, y2, G.grow(r, -.3))) return 'house';
  for (const p of plants) { if (p === ignore) continue; const P = PLANT[p.p]; if (P.h < minH || P.k === 'palm' || (P.k === 'tree' && minH < 7)) continue; if (G.segPt(x1, y1, x2, y2, p.x, p.y) < P.w / 2 * .8) return p; }
  for (const e of els) { if (e === ignore) continue; if ((ELEM[e.k].tall) && G.segRect(x1, y1, x2, y2, elRect(e))) return e; }
  return null;
}

const OK_OVERLAP = (a, b) => {
  const A = ELEM[a.k], B = ELEM[b.k];
  if (A.frame || B.frame) return true;
  if ((A.over || B.over)) return true;
  if ((A.onPatio && B.patio) || (B.onPatio && A.patio)) return true;
  if ((A.path || A.patio || a.k === 'gravel') && (B.path || B.patio || b.k === 'gravel')) return true;
  if ((A.path && b.k === 'lawn') || (B.path && a.k === 'lawn')) return true;
  if (a.k === 'lawn' && b.k === 'lawn') return true;
  if ((A.kid && b.k === 'lawn') || (B.kid && a.k === 'lawn')) return true;
  return false;
};

/* Главная проверка. ctx: {level, sandbox}. Возвращает находки и статистику. */
function evaluate(site, plan, ctx = {}) {
  const F = [], lvl = ctx.level || {}, sand = !!ctx.sandbox;
  const flags = {kids: site.kids, dog: site.dog, fire: site.fire, acc: site.acc};
  const lot = {x: 0, y: 0, w: site.W, h: site.H};
  const objs = plan.objs, pls = objs.filter(o => o.t === 'pl'), els = objs.filter(o => o.t === 'el');
  const add = (sev, ids, title, text, en, src) => F.push({sev, ids: [].concat(ids || []).map(o => o.id || o), title, text, en, src});
  const H = site.house, hrects = H.rects;
  const pools = fixed(site, 'pool'), drives = fixed(site, 'drive'), walks = fixed(site, 'walk'), slopes = fixed(site, 'slope');
  const power = fixed(site, 'power')[0], sewer = fixed(site, 'sewer')[0];
  const playEls = els.filter(e => ELEM[e.k].kid), hardEls = els.filter(e => ELEM[e.k].walk || ELEM[e.k].patio);
  const lawns = els.filter(e => e.k === 'lawn');
  const oaks = pls.filter(p => p.ex && p.keep);
  const dHouse = (x, y) => Math.min(...hrects.map(r => G.ptRect(x, y, r)));
  const minDist = (x, y, arr) => Math.min(1e9, ...arr.map(r => G.ptRect(x, y, r)));
  const kw = (o) => PLANT[o.p].k;
  const kitchen = H.wins.find(w => w.k === 'kitchen');

  // ——— Растения ———
  for (const o of pls) {
    const P = PLANT[o.p], r = P.w / 2, big = P.k === 'tree' || P.k === 'palm', dh = dHouse(o.x, o.y);
    const ru = P.r;
    if (o.ex && o.keep) continue;
    // Опасность для детей и собак
    if (flags.kids && P.tox === 2) add('r', o, `${cap(ru)}: очень ядовито`, `В саду с маленькими детьми ${ru} — риск тяжёлого отравления. Его не сажают, а старые кусты удаляют.`, 'toxic plant', 'aspca');
    else if (flags.kids && P.tox === 1 && playEls.some(e => G.ptRect(o.x, o.y, elRect(e)) < r + 12)) add('y', o, `${cap(ru)} у игровой зоны`, `Ягоды, листья или сок ${ru} могут вызвать отравление или раздражение. Рядом с местом игр лучше безопасные растения.`, 'toxic plant', 'aspca');
    if (flags.dog && P.dog === 2) add('r', o, `${cap(ru)}: опасно для собаки`, `По ASPCA ${ru} особенно опасен для собак: даже несколько семян вызывают поражение печени.`, 'pet-safe plants', 'aspca');
    else if (flags.dog && P.dog === 1) add('y', o, `${cap(ru)}: токсично для собак`, `ASPCA относит ${ru} к токсичным для собак. Если собака грызёт растения, выбери другое.`, 'pet-safe plants', 'aspca');
    // Пожар
    if (flags.fire) {
      if (dh < 5) add(big ? 'r' : 'y', o, 'Растение в Zone 0', big ? 'В первых 5 ft от дома новые деревья по правилам Zone 0 запрещены: от искр загорается крона у стены.' : 'Zone 0 (0–5 ft) должна быть негорючей: гравий, камень, плитка. Растение у стены — путь для огня к дому.', 'Zone 0', 'fire');
      else if (P.fire === 'hi' && dh < 30) add('y', o, `${cap(ru)} легко горит`, `${cap(ru)} копит сухую массу или эфирные масла. В Zone 1 (5–30 ft) такие растения не сажают.`, 'Zone 1', 'fire');
      if (big && H.chim && G.d(o.x, o.y, H.chim[0], H.chim[1]) - r < 10) add('r', o, 'Крона у дымовой трубы', 'LAFD: ветви не ближе 10 ft к выходу трубы. Искры из трубы поджигают крону.', 'chimney clearance', 'fire');
    }
    if (o.ex) continue; // остальные правила — только для новых посадок
    // Куда посажено
    if (!G.inside(o.x, o.y, lot)) { add('r', o, 'За границей участка', 'Растение стоит за границей участка — на земле соседа или города.', 'property line'); continue; }
    if (hrects.some(rr => G.inside(o.x, o.y, rr))) { add('r', o, 'Внутри дома', 'Растение стоит на доме.', ''); continue; }
    const inEl = els.find(e => !ELEM[e.k].frame && e.k !== 'lawn' && e.k !== 'gravel' && e.k !== 'creek' && G.inside(o.x, o.y, elRect(e)));
    if (inEl) add('r', o, `Посажено в «${ELEM[inEl.k].ru.toLowerCase()}»`, 'Ствол стоит посреди покрытия или объекта.', 'planting area');
    if (pools.some(pp => G.inside(o.x, o.y, pp)) || drives.some(dd => G.inside(o.x, o.y, dd))) add('r', o, 'Посажено в бассейн или на подъезд', 'Ствол стоит на бассейне или на подъездной дорожке.', '');
    // Дом и окна
    if (P.k === 'tree' && P.h >= 25 && dh < Math.max(8, r * .5)) add('r', o, 'Большое дерево у самого дома', `Взрослая крона ${P.w} ft ляжет на крышу, корни уйдут под фундамент, листья забьют водостоки. Крупное дерево ставят не ближе половины ширины кроны (${Math.ceil(r)} ft) от стены.`, 'mature size');
    else if (big && P.k !== 'palm' && dh < r * .85) add('y', o, 'Крона упрётся в стену', `Через несколько лет крона ${P.w} ft упрётся в дом: однобокая обрезка и ветки по крыше. Отодвинь центр примерно на ${Math.ceil(r * .85)} ft.`, 'mature size');
    else if (!big && P.w >= 3 && dh < r * .8) add('y', o, 'Впритык к стене', `Взрослый куст шириной ${P.w} ft упрётся в стену: сырость у дома, вредители, не подойти к окнам. Центр — на половину ширины от стены.`, 'mature size');
    if (!big && P.h >= 3.5) for (const w of H.wins) {
      const nx = NRM[w.s][0], ny = NRM[w.s][1], vx = o.x - w.x, vy = o.y - w.y;
      if (vx * nx + vy * ny > 0 && G.d(o.x, o.y, w.x, w.y) < r + 2) { add('y', o, `Закроет окно (${{kitchen: 'кухни', living: 'гостиной', bed: 'спальни'}[w.k]})`, `Взрослый куст ${P.h} ft встанет перед окном: меньше света и вида, придётся постоянно стричь. Под окнами — растения ниже подоконника (до 3 ft).`, 'mature height'); break; }
    }
    // Свет
    const L = lightAt(site, pls, o.x, o.y, o);
    if (P.sun === 'F' && L === 2) add('y', o, `${cap(ru)}: мало солнца`, `${cap(ru)} любит полное солнце, а здесь тень (к северу от дома или под плотной кроной): вытянется, будет плохо цвести и болеть.`, 'right plant, right place');
    if (P.sun === 'P' && L === 0) add('y', o, `${cap(ru)} обгорит`, `${cap(ru)} в LA нужна тень после обеда. На открытом солнце листья обгорают.`, 'right plant, right place');
    o._light = L;
    // Вода: гидрозоны
    if (P.wat === 'VL' || P.wat === 'L') {
      const nearLawn = lawns.some(l => G.ptRect(o.x, o.y, elRect(l)) < r + 3);
      const nearH = pls.some(q => q !== o && PLANT[q.p].wat === 'H' && G.d(o.x, o.y, q.x, q.y) < r + PLANT[q.p].w / 2 + 2);
      if (nearLawn || nearH) add('y', o, 'Смешаны гидрозоны', `${cap(ru)} — растение «${P.wat}» (мало воды), а рядом ${nearLawn ? 'газон' : 'растение с обильным поливом'}. Его будет заливать: гниль корней. По MWELO растения Low и High не ставят на один полив.`, 'hydrozone', 'mwelo');
    }
    // Охраняемый дуб
    for (const k of oaks) {
      const R = plantR(k), dd = G.d(o.x, o.y, k.x, k.y);
      if (dd < R && (P.wat === 'M' || P.wat === 'H')) add('r', o, 'Полив под дубом', `${cap(ru)} нужен регулярный полив, а под кроной дуба летний полив вызывает корневые гнили (Armillaria, Phytophthora). Здесь только растения VL/L.`, 'dripline', 'oak');
      else if (dd < R && big) add('y', o, 'Дерево под дубом', 'Новое дерево в корневой зоне дуба конкурирует с ним за воду и свет, а посадочная яма режет корни.', 'dripline', 'oak');
      if (dd < 6) add('y', o, 'Слишком близко к стволу дуба', 'Зону около 6 ft вокруг ствола оставляют свободной и сухой — только мульча из листьев самого дуба.', 'root collar', 'oak');
    }
    // Колючки
    const nearUse = hardEls.concat(playEls).some(e => G.ptRect(o.x, o.y, elRect(e)) < r + 2.5) || walks.concat(drives).some(w => G.ptRect(o.x, o.y, w) < r + 2);
    if (P.th === 2 && nearUse) add(flags.kids || flags.acc ? 'r' : 'y', o, `${cap(ru)} у дорожки`, `Острые шипы ${ru} на уровне рук и глаз${flags.kids ? ' ребёнка' : ''}. Колючие растения ставят не ближе их ширины плюс 2–3 ft от дорожек и площадок.`, 'spiny plant');
    else if (P.th === 1 && (flags.kids || flags.acc) && hardEls.concat(playEls).some(e => G.ptRect(o.x, o.y, elRect(e)) < r + 1)) add('y', o, `${cap(ru)} колется`, 'Колючие побеги или листья будут цеплять тех, кто идёт мимо.', 'thorns');
    // Провода и опоры
    if (power) {
      const dl = G.polyDist(power.pts, o.x, o.y);
      if (big && P.h > 25 && dl < r + 10) add('r', o, 'Дерево дорастёт до проводов', `Взрослая высота ${P.h} ft. Энергокомпания будет обрезать крону «коридором» или потребует удалить дерево. Под линиями — деревья до 25 ft.`, 'utility clearance', 'sce');
      else if (P.k === 'palm' && dl < 50) add('y', o, 'Пальма у линии', 'SCE советует не сажать пальмы ближе 50 ft к линии: сухие листья ветер бросает на провода.', 'utility clearance', 'sce');
      if ((power.poles || []).some(pp => G.d(o.x, o.y, pp[0], pp[1]) < 10)) add('r', o, 'У опоры ЛЭП', 'SCE: в 10 ft вокруг опоры ничего не сажают — нужен доступ бригадам.', 'utility pole', 'sce');
    }
    if (sewer && big) {
      const ds = G.polyDist(sewer.pts, o.x, o.y);
      if (P.roots === 'agg' && ds < 15) add('r', o, 'Корни у канализации', `${cap(ru)} с агрессивными корнями рядом с трубой: корни войдут в стыки и забьют её.`, 'sewer lateral');
      else if (ds < 10) add('y', o, 'Дерево над трубой', 'Корни ищут влагу в стыках канализационной трубы. Деревья держат не ближе 10 ft от неё.', 'sewer lateral');
    }
    if (P.roots === 'agg' && (dh < 10 || hardEls.some(e => G.ptRect(o.x, o.y, elRect(e)) < 8) || pools.some(pp => G.ptRect(o.x, o.y, pp) < 10))) add('y', o, 'Корни поднимут покрытие', `У ${ru} сильные поверхностные корни: через годы приподнимут плитку, дорожки и бортик бассейна.`, 'root damage');
    if (P.lit === 2 && pools.some(pp => G.ptRect(o.x, o.y, pp) < r + 3)) add('y', o, 'Сор в бассейн', `${cap(ru)} много сорит (цветы, плоды, листья): фильтр бассейна будет забиваться.`, 'litter');
    else if (P.lit === 2 && els.some(e => ELEM[e.k].patio && G.ptRect(o.x, o.y, elRect(e)) < r)) add('y', o, 'Сор на патио', `${cap(ru)} над патио: опавшие цветы и плоды пачкают и делают плитку скользкой.`, 'litter');
    if (P.ipc === 'High') add('r', o, 'Инвазивный вид', `${cap(ru)}: Cal-IPC High — вытесняет дикую природу Калифорнии.`, 'invasive plant', 'calipc');
    else if (P.ipc === 'Moderate') add('y', o, 'Инвазивный вид', `${cap(ru)}: Cal-IPC Moderate — семена уходят в каньоны и парки. Есть безопасные замены.`, 'invasive plant', 'calipc');
    if (big && (o.x - r < -3 || o.y - r < -3 || o.x + r > site.W + 3 || o.y + r > site.H + 3)) add('y', o, 'Крона к соседям', 'Взрослая крона уйдёт за границу участка: сор у соседей и споры об обрезке.', 'property line');
    if (big && (P.w > .8 * Math.min(site.W, site.H) || P.h > 3.2 * H.hh)) add('y', o, 'Не по масштабу', `${cap(ru)} вырастает до ${P.h}×${P.w} ft — слишком крупно для этого участка и дома.`, 'proportion & scale', 'ext');
    if (P.k === 'shrub' || P.k === 'per') { const pe = els.find(e => (ELEM[e.k].path || ELEM[e.k].patio) && G.ptRect(o.x, o.y, elRect(e)) < r - 1); if (pe && !inEl) add('y', o, 'Вылезет на дорожку', `Взрослое растение шириной ${P.w} ft ляжет на покрытие: придётся всё время стричь. Центр — на половину ширины от края.`, 'spacing'); }
  }
  // Теснота: растения одного яруса
  const layer = o => ({tree: 'up', palm: 'up', shrub: 'mid', per: 'low', gc: 'low'})[kw(o)];
  const crowded = new Set();
  for (let i = 0; i < pls.length; i++) for (let j = i + 1; j < pls.length; j++) {
    const a = pls[i], b = pls[j]; if (layer(a) !== layer(b) || (a.ex && b.ex)) continue;
    if (G.d(a.x, a.y, b.x, b.y) < .55 * (plantR(a) + plantR(b))) { crowded.add(a); crowded.add(b); }
  }
  for (const o of crowded) if (!o.ex) add('y', o, 'Тесно', `${cap(PLANT[o.p].r)} и соседи посажены ближе, чем их взрослая ширина: через 3–5 лет будут душить друг друга. Расстояние ≈ половина суммы ширин.`, 'spacing');

  // ——— Элементы ———
  for (const e of els) {
    const E = ELEM[e.k], R = elRect(e);
    if (!G.contains(lot, R)) add('r', e, 'За границей участка', `«${E.ru}» выходит за границу участка.`, 'property line');
    if (hrects.some(hr => G.ovl(hr, R) > .5)) add('r', e, 'Наезжает на дом', `«${E.ru}» стоит на доме.`, '');
    if (!E.frame && (pools.some(p => G.ovl(p, R) > .5) || drives.some(d => G.ovl(d, R) > .5))) add('r', e, 'Наезжает на бассейн или подъезд', '', '');
    for (const f of els) if (f.id > e.id && G.ovl(R, elRect(f)) > .5 && !OK_OVERLAP(e, f)) add('r', [e, f], 'Наложение', `«${E.ru}» и «${ELEM[f.k].ru}» стоят друг на друге.`, '');
    if (E.onPatio && !E.patio && !els.some(f => ELEM[f.k].patio && G.ovl(R, elRect(f)) > 0) && (e.k === 'bench' || e.k === 'kitchen')) {/* можно и вне патио */}
    // Игровая зона CPSC
    if (E.play) {
      const UZ = E.swing ? (e.w >= e.h ? {x: e.x - E.play, y: e.y - E.swing, w: e.w + 2 * E.play, h: e.h + 2 * E.swing} : {x: e.x - E.swing, y: e.y - E.play, w: e.w + 2 * E.swing, h: e.h + 2 * E.play}) : G.grow(R, E.play);
      e._uz = UZ; const hits = [];
      if (!G.contains(lot, UZ)) hits.push('забор');
      if (hrects.some(hr => G.ovl(hr, UZ) > 0)) hits.push('дом');
      if (pools.some(p => G.ovl(p, UZ) > 0)) hits.push('бассейн');
      for (const f of els) if (f !== e && !['lawn', 'gravel', 'pfence'].includes(f.k) && !ELEM[f.k].path && G.ovl(elRect(f), UZ) > 0) hits.push(ELEM[f.k].ru.toLowerCase());
      for (const p of pls) { const P = PLANT[p.p]; if (P.k === 'gc' || P.k === 'per') continue; if (G.inside(p.x, p.y, UZ) || (P.k === 'shrub' && G.ptRect(p.x, p.y, UZ) < P.w / 2 * .7)) hits.push(P.r); }
      if (hits.length) add('r', e, 'Нарушена зона безопасности', `Вокруг «${E.ru.toLowerCase()}» нужна свободная зона ${E.swing ? '6 ft по бокам и 16 ft спереди и сзади (2 высоты перекладины)' : '6 ft во все стороны'}. Сейчас в неё попадает: ${[...new Set(hits)].join(', ')}. Ребёнок, падая, ударится.`, 'use zone', 'cpsc');
      if (lawns.some(l => G.ovl(elRect(l), R) > 1)) add('y', e, 'Газон под комплексом', 'Трава вытаптывается и не смягчает падение. Под комплексом и в зоне безопасности — 9″ щепы или мульчи.', 'protective surfacing', 'cpsc');
      if (flags.kids && kitchen) {
        const wx = kitchen.x + NRM[kitchen.s][0] * 1.2, wy = kitchen.y + NRM[kitchen.s][1] * 1.2, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
        const bl = blocked(site, pls, els, wx, wy, cx, cy, 4.5, null), far = G.d(wx, wy, cx, cy) > 50;
        if (bl || far) add('y', e, 'Не видно из кухни', far ? 'Площадка слишком далеко от окна кухни: взрослому не уследить.' : `Между окном кухни и площадкой ${bl === 'house' ? 'угол дома' : bl.p ? PLANT[bl.p].r : ELEM[bl.k].ru.toLowerCase()}. Площадку ставят в прямой видимости.`, 'line of sight');
        else add('g', e, 'Площадку видно из кухни', 'Родители видят детей, не выходя из дома.', 'natural surveillance');
      }
      const shaded = pls.some(p => { const P = PLANT[p.p]; return (P.k === 'tree' || P.k === 'palm') && G.ptRect(p.x, p.y, G.grow(R, 2)) < P.w / 2; }) || els.some(f => f.k === 'pergola' && G.ovl(elRect(f), R) > 0) || lightAt(site, pls, e.x + e.w / 2, e.y + e.h / 2) > 0;
      if (shaded) add('g', e, 'Тень на площадке', 'Летом горка и сиденья не раскалятся.', 'shade');
      else add('y', e, 'Площадка на солнце', 'В LA пластик и металл на солнце нагреваются до ожогов (CPSC предупреждает об этом). Посади дерево с юго-западной стороны.', 'hot surfaces', 'cpsc');
    }
    // Патио
    if (E.patio) {
      const dd = Math.min(...H.doors.map(d => G.ptRect(d.x, d.y, R)));
      if (dd <= 2) add('g', e, 'Патио у двери', 'Выход из дома прямо в зону отдыха.', 'outdoor living');
      else if (dd > 12 && !H.doors.some(d => connected(site, els, d.k, R))) add('y', e, 'Патио далеко от дома', 'До патио далеко и нет дорожки: еду и посуду носить неудобно, им будут реже пользоваться.', 'circulation');
      const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
      const sh = pls.some(p => { const P = PLANT[p.p]; if (P.k !== 'tree') return false; return p.x <= cx + 2 && p.y >= e.y - 4 && G.ptRect(p.x, p.y, R) < P.w / 2 + 4; }) || els.some(f => f.k === 'pergola' && G.ovl(elRect(f), R) > 0);
      if (sh) add('g', e, 'Тень после обеда', 'Дерево с запада или юго-запада (или пергола) закрывает патио от жёсткого вечернего солнца.', 'afternoon shade');
      else if (lightAt(site, pls, cx, cy) === 0) add('y', e, 'Патио без тени', 'Летом после обеда патио на солнце раскаляется — им не пользуются. Нужна тень с запада или юго-запада: дерево или пергола.', 'afternoon shade');
      if (flags.fire && E.comb && dHouse(cx, cy) < 30) add('r', e, 'Горючий настил у дома', 'Деревянный настил у дома в пожарной зоне загорается от искр. Нужны плитка, бетон, камень.', 'ignition-resistant materials', 'fire');
      if (slopes.some(s => G.ovl(s, R) > R.w * R.h * .3)) add('y', e, 'Покрытие на склоне', 'На склоне 35% для ровной площадки нужны подпорные стенки и инженер: дорого. Площадки ставят на ровном.', 'retaining wall');
    }
    if (flags.fire && E.comb && !E.patio && dHouse(e.x + e.w / 2, e.y + e.h / 2) < 8) add('r', e, 'Горючее у дома', `«${E.ru}» из дерева в Zone 0 и рядом: по новым правилам постройки и заборы у дома — только негорючие.`, 'Zone 0', 'fire');
    if (E.veg) {
      const L = lightAt(site, pls, e.x + e.w / 2, e.y + e.h / 2);
      if (L > 0) add('y', e, 'Грядка в тени', 'Овощам нужно 6–8 часов прямого солнца. Здесь тень от дома или деревьев.', 'full sun', 'ucveg');
      else add('g', e, 'Грядка на солнце', 'Полное солнце — хороший урожай.', 'full sun', 'ucveg');
      if (flags.acc && !E.acc) add('y', e, 'Низкая грядка', 'С кресла не дотянуться до грядки 12″. Нужна высокая около 30″.', 'raised bed height', 'ada');
    }
    if (E.fire || e.k === 'kitchen') {
      const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
      if (E.fire && dHouse(cx, cy) < 10) add('r', e, 'Огонь у дома', 'Очаг ставят не ближе ~10 ft к дому и постройкам (проверь местные правила).', 'fire pit clearance');
      if (pls.some(p => { const P = PLANT[p.p]; return (P.k === 'tree' || P.k === 'palm') && G.d(p.x, p.y, cx, cy) < P.w / 2; })) add('r', e, 'Огонь под кроной', `${E.fire ? 'Очаг' : 'Гриль'} под ветками: искры и жар поджигают и обжигают крону.`, 'overhead clearance');
      if (E.fire && flags.fire) add('y', e, 'Открытый огонь в пожарной зоне', 'В зонах Very High открытый огонь часто ограничен местными правилами и запрещён в дни red flag.', 'red flag day', 'fire');
    }
    if (e.k === 'lawn') {
      if (slopes.some(s => s.pct > 25 && G.ovl(s, R) > 1)) add('r', e, 'Газон на склоне', 'По MWELO газон не сажают на склонах круче 25%: вода стекает, а стричь опасно.', 'turf on slopes', 'mwelo');
      if (Math.min(e.w, e.h) < 10) add('y', e, 'Узкая полоса газона', 'Полосы уже 10 ft не поливают распылителями (MWELO): вода летит на мощение. Здесь лучше покров или кустарники на капельном поливе.', 'narrow turf area', 'mwelo');
      if (walks.concat(drives).some(w => G.gap(w, R) < 2)) add('y', e, 'Газон у тротуара', 'Распылители ближе 24″ к тротуару или подъезду льют воду на асфальт: сток в ливнёвку и штрафы.', 'overspray', 'mwelo');
      for (const k of oaks) if (G.ptRect(k.x, k.y, R) < plantR(k)) add('r', e, 'Газон под дубом', 'Газону нужен частый летний полив, а дубу — сухое лето. Полив в корневой зоне вызывает гнили.', 'dripline', 'oak');
    }
    for (const k of oaks) {
      const RR = plantR(k);
      if ((E.patio || E.path) && E.perm !== 'yes' && G.ptRect(k.x, k.y, R) < RR) add('r', e, 'Мощение в корневой зоне дуба', 'Основание под плитку или бетон — это срезка грунта, уплотнение и корни без воздуха. Под кроной — только мульча или проницаемое покрытие без выемки грунта (отсев, плиты в мульче).', 'dripline', 'oak');
      if (!E.frame && e.k !== 'lawn' && G.ptRect(k.x, k.y, R) < 6) add('y', e, 'Слишком близко к стволу дуба', 'Вокруг ствола дуба оставляют свободную сухую зону.', 'root collar', 'oak');
    }
    if (E.rain && dHouse(e.x + e.w / 2, e.y + e.h / 2) < 10) add('r', e, 'Вода у фундамента', 'Дождевой сад собирает и впитывает воду. Ближе 10 ft к дому она уйдёт под фундамент: земля у дома должна падать от него на 6″ на первых 10 ft.', 'drainage', 'grade');
    if (flags.acc && E.path) {
      if (Math.min(e.w, e.h) < 5) add('r', e, 'Узкий путь', 'Для кресла-коляски: минимум 36″, а для разворота — 60″ (5 ft).', 'accessible route', 'ada');
      if (E.mat === 'stone' || E.mat === 'grav') add('r', e, 'Неровное покрытие', 'Плиты в мульче и гравий — колёса застревают. Нужна плотная ровная поверхность.', 'firm and stable surface', 'ada');
    }
  }
  // Бассейн
  if (pools.length) {
    const fence = els.find(e => e.k === 'pfence' && pools.every(p => G.contains(elRect(e), p)));
    const doorIn = fence && H.doors.some(d => G.inside(d.x, d.y, elRect(fence), .5));
    if (!fence) add('r', [], 'Бассейн без ограждения', 'Закон CA требует 2 из 7 мер защиты. Главная — ограждение не ниже 60″, отделяющее бассейн от дома, с самозакрывающейся калиткой.', 'pool barrier', 'pool');
    else if (doorIn) add('r', fence, 'Дверь дома внутри ограждения', 'Ограждение должно отделять бассейн от дома: из двери нельзя выйти сразу к воде.', 'pool barrier', 'pool');
    else add('g', fence, 'Бассейн огорожен', 'Ограждение 60″ отделяет бассейн от дома.', 'pool barrier', 'pool');
  }
  // Виды: плохой вид и окно соседа
  const patios = els.filter(e => ELEM[e.k].patio);
  const viewFrom = patios[0] ? {x: patios[0].x + patios[0].w / 2, y: patios[0].y + patios[0].h / 2} : (H.doors[0] || null);
  const screens = {};
  for (const f of fixed(site, 'nwin').concat(fixed(site, 'ugly'))) {
    if (!patios.length) continue;
    const bl = blocked(site, pls, els, viewFrom.x, viewFrom.y, f.x, f.y, f.t === 'nwin' ? 7 : 4, null);
    screens[f.t] = !!bl;
    if (bl && bl !== 'house') add('g', bl.id ? bl : [], f.t === 'nwin' ? 'Окно соседа закрыто' : 'Кондиционер спрятан', f.t === 'nwin' ? 'Высокая зелень или ширма на линии взгляда: на патио уютно.' : 'Хозяйственный угол не виден с места отдыха.', 'screening');
    else if (!bl) add('y', [], f.t === 'nwin' ? 'Окно соседа смотрит на патио' : 'Кондиционер на виду', f.t === 'nwin' ? 'Между окном соседа и патио нет ничего выше 7 ft. Нужно дерево, высокий куст или ширма на этой линии.' : 'С патио виден кондиционер. Закрой его кустами выше 4 ft или ширмой, оставив доступ.', 'screening');
  }
  // Листопадное дерево с юга или запада
  const solar = pls.find(p => !p.ex && PLANT[p.p].dec && PLANT[p.p].k === 'tree' && dHouse(p.x, p.y) < 25 && (hrects.some(r => p.y > r.y + r.h - 1 || p.x < r.x + 1)));
  if (solar) add('g', solar, 'Листопадное с юга или запада', 'Летом крона затеняет дом и патио, зимой пропускает солнце.', 'passive solar shade');

  // ——— Принципы и итоги ———
  const own = pls.filter(p => !p.ex), np = own.length;
  const cnt = {}; own.forEach(p => cnt[p.p] = (cnt[p.p] || 0) + 1);
  const species = Object.keys(cnt).length;
  const lawnArea = lawns.reduce((s, l) => s + l.w * l.h, 0);
  const waterUnits = own.length + lawnArea / 60, lowUnits = own.filter(p => ['VL', 'L'].includes(PLANT[p.p].wat)).length;
  const waterShare = waterUnits ? lowUnits / waterUnits : 0;
  const plantShare = np ? lowUnits / np : 0;
  let cost = 0;
  for (const e of els) { const E = ELEM[e.k]; if (e.pre && ctx.freePre) continue; cost += E.one || (E.sq ? E.sq * e.w * e.h : 0) || (E.lf ? E.lf * 2 * (e.w + e.h) : 0); }
  for (const p of own) cost += PLANT[p.p].cost;
  const focal = els.filter(e => ELEM[e.k].focal).length + own.filter(p => PLANT[p.p].dr === 3).length;
  let drama = Object.keys(cnt).reduce((s, k) => s + PLANT[k].dr, 0) + els.reduce((s, e) => s + (ELEM[e.k].dr || 0), 0);
  const styleCnt = {}; own.forEach(p => PLANT[p.p].st.forEach(s => styleCnt[s] = (styleCnt[s] || 0) + 1));
  const domStyle = Object.entries(styleCnt).sort((a, b) => b[1] - a[1])[0];
  const mats = new Set(els.filter(e => ELEM[e.k].mat && e.k !== 'lawn').map(e => ELEM[e.k].mat));

  if (np >= 4) {
    if (focal >= 1 && focal <= 3) add('g', [], 'Есть акцент', `Акцентов: ${focal}. Взгляд знает, куда смотреть.`, 'focal point', 'ext');
    else if (focal === 0) add('y', [], 'Нет акцента', 'Нет центра внимания. Поставь на главной оси вида дерево-солитер, скульптурное растение, камень или фонтан.', 'focal point', 'ext');
    else if (focal >= 5) add('y', [], 'Слишком много акцентов', `Акцентов ${focal}: они спорят друг с другом. Оставь 1–3.`, 'emphasis', 'ext');
    if (Math.max(...Object.values(cnt)) >= 3) add('g', [], 'Повтор', 'Одно растение повторяется — сад выглядит цельным.', 'repetition', 'ext');
    if (np >= 6 && species / np > .6) add('y', [], 'Винегрет', `${species} видов на ${np} растений: всё по одному, глаз не за что зацепить. Возьми меньше видов и повторяй их группами.`, 'simplicity', 'ext');
    // Группы нечётным числом
    const par = own.map((_, i) => i), fnd = i => par[i] === i ? i : (par[i] = fnd(par[i]));
    for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) if (own[i].p === own[j].p && G.d(own[i].x, own[i].y, own[j].x, own[j].y) < 1.4 * (plantR(own[i]) + plantR(own[j]))) par[fnd(i)] = fnd(j);
    const groups = {}; own.forEach((_, i) => groups[fnd(i)] = (groups[fnd(i)] || 0) + 1);
    if (Object.values(groups).some(n => n === 3 || n === 5 || n === 7)) add('g', [], 'Группы по 3–5', 'Одинаковые растения посажены нечётными группами — выглядит естественно.', 'odd-number groupings', 'ext');
    // Ярусы
    const edge = p => Math.min(p.x, site.W - p.x, p.y, site.H - p.y);
    const tall = own.filter(p => PLANT[p.p].h >= 6 && PLANT[p.p].k !== 'tree'), low = own.filter(p => PLANT[p.p].h <= 2);
    if (tall.length && low.length) {
      const mt = tall.reduce((s, p) => s + edge(p), 0) / tall.length, ml = low.reduce((s, p) => s + edge(p), 0) / low.length;
      if (mt < ml) add('g', [], 'Ярусы', 'Высокое у границ, низкое ближе к центру и дорожкам — глубина и порядок.', 'layering', 'ext');
      else add('y', [], 'Ярусы перепутаны', 'Высокие кусты стоят ближе к центру, чем низкие: они закрывают низкие посадки. Высокое — к забору, низкое — к дорожкам.', 'layering', 'ext');
    }
    // Баланс
    let Lm = 0, Rm = 0; for (const p of pls) { const P = PLANT[p.p]; if (P.k === 'gc') continue; const a = Math.min(P.w, 30) ** 2; if (p.x < site.W / 2) Lm += a; else Rm += a; }
    if (Lm + Rm > 0) { const q = Math.min(Lm, Rm) / Math.max(Lm, Rm); if (q >= .35) add('g', [], 'Баланс', 'Зелёная масса распределена по обе стороны участка.', 'balance', 'ext'); else if (q < .2) add('y', [], 'Перекос', 'Почти вся зелень с одной стороны: участок «кренится». Добавь массу на другой стороне.', 'balance', 'ext'); }
    // Стиль
    const want = lvl.style || (sand && domStyle ? domStyle[0] : null);
    if (want) { const sh = (styleCnt[want] || 0) / np; if (sh >= .6) add('g', [], 'Стиль читается', `${Math.round(sh * 100)}% растений — ${STYLE_RU[want]} стиль.`, 'unity', 'ext'); else if (lvl.style && sh < .35) add('y', [], 'Стиль не читается', `Клиент хотел ${STYLE_RU[want]} стиль, а таких растений ${Math.round(sh * 100)}%.`, 'unity', 'ext'); }
    if (waterShare >= .7) add('g', [], 'Водосберегающий сад', `${Math.round(waterShare * 100)}% посадок — мало воды (VL, L).`, 'water-wise', 'wucols');
    const sunOk = own.filter(p => !((PLANT[p.p].sun === 'F' && p._light === 2) || (PLANT[p.p].sun === 'P' && p._light === 0))).length;
    if (np >= 5 && sunOk / np >= .9) add('g', [], 'Свет подобран', 'Растения стоят там, где им подходит свет.', 'right plant, right place');
    // Покрытие земли
    const open = site.W * site.H - hrects.reduce((s, r) => s + r.w * r.h, 0) - els.filter(e => !ELEM[e.k].frame).reduce((s, e) => s + e.w * e.h, 0) - pools.reduce((s, p) => s + p.w * p.h, 0) - drives.reduce((s, d) => s + Math.min(d.w * d.h, G.ovl(d, lot)), 0);
    const canopy = pls.filter(p => PLANT[p.p].k !== 'tree' && PLANT[p.p].k !== 'palm').reduce((s, p) => s + Math.PI * plantR(p) ** 2, 0);
    if (open > 50) { const c = canopy / open; if (c < .25) add('y', [], 'Много голой земли', 'Взрослые посадки закроют меньше четверти свободной земли: сорняки, пыль и жара. Добавь кусты и почвопокровные.', 'plant coverage'); else if (c >= .5) add('g', [], 'Земля закрыта', 'Во взрослом виде посадки закроют большую часть земли.', 'plant coverage'); }
  }
  if (mats.size >= 4) add('y', [], 'Много материалов', `Покрытий ${mats.size} видов (${[...mats].map(m => MAT_RU[m]).join(', ')}). 2–3 материала выглядят цельнее.`, 'simplicity', 'ext');
  else if (mats.size >= 1 && hardEls.length >= 2) add('g', [], 'Сдержанные материалы', 'Мало видов мощения — спокойно и цельно.', 'simplicity', 'ext');

  // ——— Пожелания клиента ———
  const needs = [];
  if (!sand) for (const n of lvl.needs || []) {
    let ok = false;
    if (n.n === 'patio') ok = patios.some(e => e.w * e.h >= n.min && (!n.noncomb || !ELEM[e.k].comb) && H.doors.some(d => G.ptRect(d.x, d.y, elRect(e)) <= 2 || connected(site, els, d.k, elRect(e))));
    if (n.n === 'has') ok = els.some(e => n.el.includes(e.k));
    if (n.n === 'lawn') ok = lawnArea >= n.min;
    if (n.n === 'nolawn') ok = lawnArea === 0;
    if (n.n === 'plants') ok = np >= n.min;
    if (n.n === 'water') ok = np > 0 && plantShare >= n.share && lawnArea === 0;
    if (n.n === 'screen') ok = !!screens[n.at];
    if (n.n === 'pfence') ok = F.some(f => f.title === 'Бассейн огорожен');
    if (n.n === 'focal') ok = focal >= n.min;
    if (n.n === 'route') { const D = pointOf(site, n.b); ok = !!D && connected(site, els, n.a, n.b, n.w); }
    if (n.n === 'slope') ok = own.filter(p => ['shrub', 'gc', 'per'].includes(PLANT[p.p].k) && slopes.some(s => G.inside(p.x, p.y, s))).length >= n.min;
    if (n.n === 'under') ok = oaks.length && own.filter(p => G.d(p.x, p.y, oaks[0].x, oaks[0].y) < plantR(oaks[0]) && ['VL', 'L'].includes(PLANT[p.p].wat) && G.d(p.x, p.y, oaks[0].x, oaks[0].y) >= 6).length >= n.min;
    if (n.n === 'beds') ok = els.filter(e => ELEM[e.k].veg && (!n.acc || ELEM[e.k].acc)).length >= n.min;
    if (n.n === 'accroute') { const beds = els.filter(e => ELEM[e.k].acc); ok = patios.length > 0 && beds.length > 0 && patios.some(pt => G.ptRect(H.doors[0].x, H.doors[0].y, elRect(pt)) <= 1.6 && Math.min(pt.w, pt.h) >= 5) && beds.every(b => connected(site, els, 'back', elRect(b), 5)); }
    needs.push({...n, ok});
  }
  const unmet = needs.filter(n => !n.ok);
  for (const n of unmet) add('r', [], 'Не выполнено: ' + n.ru, 'Это пожелание клиента из брифа.', 'design program');
  if (!sand && lvl.budget) { if (cost <= lvl.budget) add('g', [], 'В бюджете', `$${fmt(cost)} из $${fmt(lvl.budget)}.`, 'estimate'); else if (cost <= lvl.budget * 1.1) add('y', [], 'Чуть выше бюджета', `$${fmt(cost)} при бюджете $${fmt(lvl.budget)}. Клиент поморщится.`, 'estimate'); else add('r', [], 'Бюджет превышен', `$${fmt(cost)} при бюджете $${fmt(lvl.budget)}. Убери дорогие объекты или замени материалы.`, 'estimate'); }
  if (!sand && lvl.drama && np >= 4) { const [a, b] = lvl.drama; if (drama < a) add('y', [], 'Слишком скромно', `Клиент ждёт вау-эффекта, а эффектность ${drama} из нужных ${a}+. Добавь яркие растения и акценты.`, 'statement planting'); else if (drama > b) add('y', [], 'Слишком вычурно', `Эффектность ${drama} — больше, чем хочет клиент (до ${b}). Убери часть «звёзд».`, 'restraint'); else add('g', [], 'Уровень эффектности по брифу', `Эффектность ${drama}: как хотел клиент.`, 'design intent'); }

  const r = F.filter(f => f.sev === 'r').length, y = F.filter(f => f.sev === 'y').length, g = F.filter(f => f.sev === 'g').length;
  const byObj = {}; for (const f of F) for (const id of f.ids) (byObj[id] = byObj[id] || []).push(f);
  const alive = r === 0 && y <= 3 && g >= 5 && np >= 4;
  let stars = 0; if (!sand && r === 0 && unmet.length === 0) { stars = 1; if (y <= 4 && cost <= (lvl.budget || 1e9)) stars = 2; if (alive) stars = 3; }
  return {F, byObj, r, y, g, needs, cost, waterShare, plantShare, drama, focal, species, np, styleCnt, domStyle: domStyle && domStyle[0], alive, stars, lawnArea};
}

/* Пузырьковая схема. */
function evalZones(site, plan, lvl) {
  const F = [], B = plan.bubbles, H = site.house, add = (sev, b, title, text, en) => F.push({sev, ids: b ? [b.id] : [], title, text, en});
  const pls = plan.objs.filter(o => o.t === 'pl'), oaks = pls.filter(p => p.ex && p.keep);
  const kitchen = H.wins.find(w => w.k === 'kitchen');
  const byZ = z => B.filter(b => b.z === z);
  for (const b of B) {
    const Z = ZONES[b.z];
    if (b.x < 0 || b.y < 0 || b.x > site.W || b.y > site.H) { add('r', b, `«${Z.ru}» за участком`, 'Центр зоны за границей участка.', 'bubble diagram'); continue; }
    if (H.rects.some(r => G.inside(b.x, b.y, r))) { add('r', b, `«${Z.ru}» на доме`, 'Зона стоит на доме.', ''); continue; }
    if ((site.fix || []).some(f => f.t === 'pool' && G.inside(b.x, b.y, f))) add('r', b, `«${Z.ru}» на бассейне`, '', '');
    const dd = Math.min(...H.doors.map(d => G.d(b.x, b.y, d.x, d.y))) - b.r;
    if (b.z === 'rest') { if (dd <= 3) add('g', b, 'Отдых у двери', 'Зона отдыха примыкает к выходу из дома.', 'adjacency'); else add('y', b, 'Отдых далеко от двери', 'Патио проектируют рядом с выходом из кухни или гостиной: так им пользуются каждый день.', 'adjacency'); }
    if (b.z === 'play' && kitchen) {
      const wx = kitchen.x + NRM[kitchen.s][0], wy = kitchen.y + NRM[kitchen.s][1];
      if (blocked(site, [], [], wx, wy, b.x, b.y, 99) || G.d(wx, wy, b.x, b.y) > 45) add('y', b, 'Игры не видно из кухни', 'Детскую зону ставят в прямой видимости из окна кухни.', 'line of sight');
      else add('g', b, 'Игры видно из кухни', '', 'line of sight');
      if (fixedAny(site, 'pool') && (site.fix || []).some(f => f.t === 'pool' && G.ptRect(b.x, b.y, f) < b.r + 4)) add('y', b, 'Игры у бассейна', 'Детская зона вплотную к воде — лишний риск.', '');
    }
    if (b.z === 'veg') { if (lightAt(site, pls, b.x, b.y) > 0) add('y', b, 'Огород в тени', 'Огороду нужно 6–8 часов солнца: к северу от дома и под деревьями мало света.', 'full sun'); else add('g', b, 'Огород на солнце', '', 'full sun'); }
    if (b.z === 'svc') { const rest = byZ('rest')[0]; if (rest && G.d(b.x, b.y, rest.x, rest.y) - b.r - rest.r < 8) add('y', b, 'Хозяйство рядом с отдыхом', 'Баки и сарай не ставят рядом с местом отдыха: запах и вид.', 'separation'); else add('g', b, 'Хозяйство в стороне', '', 'separation'); }
    if (b.z === 'quiet') { const pl = byZ('play')[0]; if (pl && G.d(b.x, b.y, pl.x, pl.y) - b.r - pl.r < 6) add('y', b, 'Тихий уголок у детской', 'Тихую зону отделяют от шумной.', 'separation'); }
    if (b.z === 'fire' && G.d(b.x, b.y, ...nearestDoor(H, b)) < 10 + b.r * 0) add('y', b, 'Очаг у дома', 'Очаг — не ближе ~10 ft к дому.', 'clearance');
    for (const k of oaks) if (['rest', 'lawn', 'play'].includes(b.z) && G.d(b.x, b.y, k.x, k.y) < plantR(k)) add('y', b, `«${Z.ru}» под дубом`, 'Под кроной дуба нельзя мостить и поливать газон. Сюда — тихий уголок с мульчей и местными растениями.', 'dripline');
    if (site.fire && b.z !== 'view' && (site.fix || []).some(f => f.t === 'slope' && G.inside(b.x, b.y, f)) && ['rest', 'lawn', 'play'].includes(b.z)) add('y', b, `«${Z.ru}» на склоне`, 'Ровные зоны ставят на ровном месте: на склоне 35% нужны подпорные стенки.', 'grading');
  }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (G.d(B[i].x, B[i].y, B[j].x, B[j].y) < .7 * (B[i].r + B[j].r)) add('y', B[i], 'Зоны слишком наложены', `«${ZONES[B[i].z].ru}» и «${ZONES[B[j].z].ru}» почти на одном месте.`, '');
  return F;
}
function fixedAny(site, t) { return (site.fix || []).some(f => f.t === t); }
function nearestDoor(H, b) { let m = H.doors[0]; for (const d of H.doors) if (G.d(d.x, d.y, b.x, b.y) < G.d(m.x, m.y, b.x, b.y)) m = d; return [m.x, m.y]; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function fmt(n) { return Math.round(n).toLocaleString('ru-RU'); }
