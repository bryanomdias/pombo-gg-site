/* Janela no jogo: você, o time inimigo e os itens que mais ganham contra ele. */
'use strict';
const P = main();
const bodyEl = document.getElementById('body');
let heroes = new Map(), items = new Map(), itemsByClass = new Map();
let counterKey = '', counterRows = null, counterState = 'idle', counterTimer = null;

function hero(id) { return heroes.get(Number(id)); }
function heroName(p) { return hero(p.hero_id)?.name ?? p.hero_name ?? ''; }

// "o que ganha contra esses heróis": compara a vitória com o item contra esse time com a vitória geral com o item
async function loadCounters(myHero, enemyIds) {
  const key = myHero + ':' + enemyIds.join(',');
  if (key === counterKey && counterState !== 'error') return;
  counterKey = key; counterState = 'loading'; counterRows = null; render();
  try {
    const base = '/analytics/item-stats?hero_id=' + myHero;
    const [vs, all] = await Promise.all([apiJson(base + '&enemy_hero_ids=' + enemyIds.join(','), { ttl: 3 * 3600e3 }), apiJson(base, { ttl: 6 * 3600e3 })]);
    if (key !== counterKey) return;
    const overall = new Map(all.map(r => [r.item_id, r]));
    counterRows = vs.map(r => {
      const o = overall.get(r.item_id);
      const item = items.get(r.item_id);
      if (!item || !o || r.matches < 40 || o.matches < 80) return null;
      const lift = r.wins / r.matches - o.wins / o.matches;
      return { item, lift, score: lift * (r.matches / (r.matches + 250)), buy: r.avg_buy_time_s, n: r.matches };
    }).filter(r => r && r.lift > 0.005).sort((a, b) => b.score - a.score).slice(0, 7);
    counterState = 'ok';
  } catch (e) {
    console.warn(e);
    if (key !== counterKey) return;
    counterState = 'error';
    clearTimeout(counterTimer);
    counterTimer = setTimeout(() => { counterKey = ''; render(); }, 60e3);
  }
  render();
}

/* ---------- Build Assistant: segue o guia que você está usando ----------
 * O jogo não conta qual guia está aberto, então descobrimos pelos itens que você já comprou:
 * o guia popular do herói que mais bate com as suas compras. Dá para trocar, fixar ou colar o ID. */
const guide = { hero: null, state: 'idle', builds: [], idx: 0, mode: 'popular', extra: null };
const pinKey = hero => 'pombo.guide.' + hero;
function normBuild(b) {
  const hb = b?.hero_build ?? b;
  const cats = (hb?.details?.mod_categories ?? []).map(c => ({ name: c.name, ids: (c.mods ?? []).map(m => Number(m.ability_id)).filter(Boolean) })).filter(c => c.ids.length);
  return { id: Number(hb?.hero_build_id), name: hb?.name || ('#' + hb?.hero_build_id), fav: b?.num_weekly_favorites ?? b?.num_favorites ?? 0, cats, items: [...new Set(cats.flatMap(c => c.ids))] };
}
async function fetchBuildById(id) {
  const list = await apiJson('/builds?build_id=' + id + '&only_latest=true', { ttl: 6 * 3600e3 });
  const b = Array.isArray(list) && list[0] ? normBuild(list[0]) : null;
  return b?.items.length ? b : null;
}
async function loadGuides(heroId) {
  if (guide.hero === heroId && guide.state !== 'error') return;
  Object.assign(guide, { hero: heroId, state: 'loading', builds: [], idx: 0, mode: 'popular', extra: null });
  render();
  try {
    const list = await apiJson('/builds?hero_id=' + heroId + '&sort_by=weekly_favorites&only_latest=true&limit=40', { ttl: 12 * 3600e3 });
    if (guide.hero !== heroId) return;
    guide.builds = (Array.isArray(list) ? list : []).map(normBuild).filter(b => b.items.length);
    const pin = Number(localStorage.getItem(pinKey(heroId)));
    if (pin) {
      const found = guide.builds.find(b => b.id === pin) ?? await fetchBuildById(pin).catch(() => null);
      if (found) { guide.extra = guide.builds.includes(found) ? null : found; guide.mode = 'pinned'; }
    }
    guide.state = 'ok';
  } catch (e) { console.warn(e); guide.state = 'error'; }
  render();
}
function ownedIds(me) {
  const out = new Set();
  for (const it of P.itemsOf(me)) {
    const c = itemsByClass.get(it.class_name);
    if (c) out.add(c.id); else if (it.id) out.add(Number(it.id));
  }
  return out;
}
// ordem dos candidatos: os que mais batem com as compras primeiro, depois os mais favoritados
function rankedBuilds(owned) {
  return guide.builds.map(b => ({ b, hit: b.items.filter(id => owned.has(id)).length })).sort((x, y) => y.hit - x.hit || y.b.fav - x.b.fav);
}
function currentGuide(owned) {
  if (guide.mode === 'pinned') {
    const pin = Number(localStorage.getItem(pinKey(guide.hero)));
    const b = guide.extra?.id === pin ? guide.extra : guide.builds.find(x => x.id === pin);
    if (b) return { b, how: 'pinned' };
  }
  const ranked = rankedBuilds(owned);
  if (!ranked.length) return null;
  const pick = ranked[guide.idx % ranked.length];
  if (guide.idx) return { b: pick.b, how: 'manual' };
  return { b: pick.b, how: pick.hit >= 2 ? 'detected' : 'popular' };
}
function guideSection(me) {
  const sec = section(L3('Seu guia', 'Your guide', 'Tu guía'));
  if (guide.state === 'loading' || guide.state === 'idle') { sec.append(el('p', 'muted', L3('Buscando os guias do herói…', 'Looking up hero guides…', 'Buscando las guías del héroe…'))); return sec; }
  if (guide.state === 'error') { sec.append(el('p', 'warn', t('itemsError'))); return sec; }
  const owned = ownedIds(me);
  const cur = currentGuide(owned);
  if (!cur) { sec.append(el('p', 'muted', L3('Esse herói ainda não tem guias publicados.', 'This hero has no published guides yet.', 'Este héroe aún no tiene guías publicadas.'))); return sec; }
  const { b, how } = cur;
  const head = el('div', 'guide-head');
  const title = el('div', 'guide-title');
  title.append(el('strong', '', b.name));
  const tag = el('span', 'guide-tag', { detected: L3('detectado pelas suas compras', 'detected from your buys', 'detectada por tus compras'), pinned: L3('fixado', 'pinned', 'fijada'), manual: L3('escolhido', 'chosen', 'elegida'), popular: L3('o mais usado da semana', 'most used this week', 'la más usada de la semana') }[how]);
  tag.dataset.how = how;
  title.append(tag);
  const actions = el('div', 'guide-actions');
  const swap = el('button', 'mini', L3('Trocar', 'Switch', 'Cambiar')); swap.type = 'button';
  swap.addEventListener('click', () => { if (guide.mode === 'pinned') { guide.mode = 'popular'; } guide.idx += 1; render(); });
  const pin = el('button', 'mini', how === 'pinned' ? L3('Soltar', 'Unpin', 'Soltar') : L3('Fixar', 'Pin', 'Fijar')); pin.type = 'button';
  pin.addEventListener('click', () => {
    if (how === 'pinned') { localStorage.removeItem(pinKey(guide.hero)); guide.mode = 'popular'; guide.idx = 0; }
    else { localStorage.setItem(pinKey(guide.hero), String(b.id)); guide.mode = 'pinned'; }
    render();
  });
  actions.append(swap, pin);
  head.append(title, actions);
  sec.append(head);
  // próximas compras na ordem do guia
  const next = [];
  for (const c of b.cats) for (const id of c.ids) if (!owned.has(id) && items.get(id) && !next.some(n => n.id === id)) next.push({ id, cat: c.name });
  const have = b.items.filter(id => owned.has(id)).length;
  sec.append(el('p', 'guide-progress', L3(`${have} de ${b.items.length} itens do guia`, `${have} of ${b.items.length} guide items`, `${have} de ${b.items.length} objetos de la guía`)));
  if (!next.length) sec.append(el('p', 'muted', L3('Você já tem todos os itens do guia.', 'You already have every guide item.', 'Ya tienes todos los objetos de la guía.')));
  const list = el('div', 'items');
  for (const n of next.slice(0, 4)) {
    const it = items.get(n.id);
    const row = el('div', 'item-row');
    if (n === next[0]) row.dataset.next = 'true';
    const icon = el('span', 'item-icon'); icon.dataset.slot = it.item_slot_type ?? '';
    icon.append(img(itemArt(it), ''));
    const name = el('div', 'name');
    name.append(el('strong', '', it.name), el('span', '', [it.cost ? fmt(it.cost) : '', n.cat].filter(Boolean).join(' · ')));
    row.append(icon, name);
    if (n === next[0]) row.append(el('span', 'lift', L3('próximo', 'next', 'siguiente')));
    list.append(row);
  }
  sec.append(list);
  // colar o ID do guia (aparece no navegador de builds do jogo)
  const form = el('form', 'guide-id');
  const input = el('input'); input.type = 'text'; input.inputMode = 'numeric'; input.placeholder = L3('ID do guia', 'Guide ID', 'ID de la guía');
  input.setAttribute('aria-label', input.placeholder);
  const ok = el('button', 'mini', 'OK'); ok.type = 'submit';
  form.append(input, ok);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const id = Number(input.value.replace(/\D/g, ''));
    if (!id) return;
    ok.disabled = true;
    const found = await fetchBuildById(id).catch(() => null);
    ok.disabled = false;
    if (!found) { input.value = ''; input.placeholder = L3('Guia não encontrado', 'Guide not found', 'Guía no encontrada'); return; }
    localStorage.setItem(pinKey(guide.hero), String(found.id));
    guide.extra = guide.builds.some(x => x.id === found.id) ? null : found;
    guide.mode = 'pinned';
    render();
  });
  sec.append(form);
  return sec;
}
function alertsSection() {
  const list = (P.state.alerts ?? []).slice(0, 4);
  if (!list.length) return null;
  const box = el('div', 'alerts');
  for (const a of list) {
    const it = itemsByClass.get(a.item.class_name);
    const row = el('div', 'alert-row');
    row.append(heroBadge(hero(a.hero_id), a.hero));
    const txt = el('div');
    txt.append(el('strong', '', `${a.hero} → ${it?.name ?? a.item.name}`), el('span', '', a.tip + (a.clock ? ' · ' + a.clock : '')));
    row.append(txt);
    box.append(row);
  }
  return box;
}

function section(title) { const s = el('section'); s.append(el('h2', '', title)); return s; }
function render() {
  const s = P.state;
  document.getElementById('clock').textContent = s.inMatch && s.clock ? s.clock : '';
  const frag = document.createDocumentFragment();
  if (s.gep === 'down') frag.append(el('p', 'warn', t('eventsDown')));
  const me = P.localPlayer();
  if (!s.inMatch || !me) {
    const box = el('div', 'empty');
    box.append(el('strong', '', t('waitingMatch')), el('p', '', t('waitingMatchHint')));
    frag.append(box);
    const last = s.saved[0];
    if (last) frag.append(lastMatch(last));
    bodyEl.replaceChildren(frag);
    return;
  }
  // você
  const you = el('div', 'me');
  you.append(heroBadge(hero(me.hero_id), me.hero_name));
  const info = el('div');
  info.append(el('strong', '', heroName(me)));
  const stats = el('div', 'stats');
  const kda = el('span'); kda.innerHTML = '<b></b>'; kda.firstChild.textContent = `${me.kills ?? 0} / ${me.deaths ?? 0} / ${me.assist ?? me.assists ?? 0}`;
  const souls = el('span'); souls.append(el('b', '', fmt(Number(me.souls) || 0)), t('souls'));
  stats.append(kda, souls);
  info.append(stats);
  you.append(info);
  const youSec = section(t('you')); youSec.append(you); frag.append(youSec);
  const S = getSettings();
  if (S.buildAssistant && Number(me.hero_id)) { loadGuides(Number(me.hero_id)); frag.append(guideSection(me)); }

  // time inimigo (o que o placar do jogo já mostra)
  const enemies = P.players().filter(p => p.team_name && p.team_name !== me.team_name && Number(p.hero_id));
  if (enemies.length) {
    const sec = section(t('enemies'));
    const row = el('div', 'enemies');
    for (const p of enemies) row.append(heroBadge(hero(p.hero_id), p.hero_name));
    sec.append(row);
    const al = alertsSection();
    if (al) sec.append(al);
    frag.append(sec);
  }

  // itens contra esse time
  if (!S.counterItems) { bodyEl.replaceChildren(frag); return; }
  const sec = section(t('counterItems'));
  const enemyIds = [...new Set(enemies.map(p => Number(p.hero_id)))].sort((a, b) => a - b);
  if (Number(me.hero_id) && enemyIds.length) loadCounters(Number(me.hero_id), enemyIds);
  if (counterState === 'loading' || counterState === 'idle') sec.append(el('p', 'muted', t('loadingItems')));
  else if (counterState === 'error') sec.append(el('p', 'warn', t('itemsError')));
  else if (!counterRows?.length) sec.append(el('p', 'muted', t('noItems')));
  else {
    const owned = new Set(P.itemsOf(me).map(i => i.class_name));
    const list = el('div', 'items');
    for (const r of counterRows) {
      const row = el('div', 'item-row');
      row.dataset.owned = String(owned.has(r.item.class_name));
      const icon = el('span', 'item-icon'); icon.dataset.slot = r.item.item_slot_type ?? '';
      icon.append(img(itemArt(r.item), ''));
      const name = el('div', 'name');
      name.append(el('strong', '', r.item.name));
      name.append(el('span', '', (r.item.cost ? fmt(r.item.cost) + ' · ' : '') + (r.buy ? t('around') + ' ' + fmtClock(r.buy) : '')));
      if (row.dataset.owned === 'true') name.lastChild.textContent = t('owned');
      row.append(icon, name, el('span', 'lift', '+' + fmt(r.lift * 100, 1) + '%'));
      list.append(row);
    }
    sec.append(list);
  }
  sec.append(el('p', 'hint', t('counterHint')));
  frag.append(sec);
  bodyEl.replaceChildren(frag);
}
function lastMatch(m) {
  const sec = section(t('savedMatches'));
  const row = el('div', 'me');
  row.append(heroBadge(hero(m.hero_id), m.hero_name));
  const info = el('div');
  info.append(el('strong', m.result === 'win' ? 'result-win' : m.result === 'loss' ? 'result-loss' : '', m.result === 'win' ? t('win') : m.result === 'loss' ? t('loss') : t('unknownResult')));
  const stats = el('div', 'stats');
  stats.append(el('span', '', (hero(m.hero_id)?.name ?? m.hero_name ?? '') + (m.kills != null ? ` · ${m.kills}/${m.deaths}/${m.assists}` : '')));
  info.append(stats);
  row.append(info);
  sec.append(row);
  return sec;
}
let toastTimer;
function toast(record) {
  document.getElementById('toast-text').textContent = [hero(record.hero_id)?.name ?? record.hero_name, record.result === 'win' ? t('win') : record.result === 'loss' ? t('loss') : ''].filter(Boolean).join(' · ');
  const box = document.getElementById('toast');
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 6000);
}

applyCopy();
setupWindowChrome({ onClose: () => P.hideOverlay() });
// posicionar timers e alertas: com este painel aberto o mouse está livre no jogo
const placeBtn = document.getElementById('btn-place');
const setPlaceLabel = () => { placeBtn.textContent = P.editMode ? L3('Concluir posição', 'Done positioning', 'Terminar posición') : L3('Posicionar timers e alertas', 'Position timers and alerts', 'Posicionar timers y alertas'); placeBtn.dataset.on = String(!!P.editMode); };
placeBtn.addEventListener('click', () => { P.setEditMode(!P.editMode); setPlaceLabel(); });
const settingsBtn = document.getElementById('btn-settings');
settingsBtn.textContent = L3('Configurações', 'Settings', 'Configuración');
settingsBtn.addEventListener('click', () => P.openDesktop());
setPlaceLabel();
onSettings(() => { counterKey = ''; render(); });
let raf = 0;
subscribe((type, payload) => {
  if (type === 'match-start') { counterKey = ''; counterRows = null; counterState = 'idle'; }
  if (type === 'edit') setPlaceLabel();
  if (type === 'match-saved') toast(payload);
  if (type === 'clock') { document.getElementById('clock').textContent = P.state.clock ?? ''; return; }
  if (document.activeElement?.matches?.('.guide-id input')) return;   // não apaga o que a pessoa está digitando
  cancelAnimationFrame(raf); raf = requestAnimationFrame(render);
});
Promise.all([heroCatalog().catch(() => new Map()), itemCatalog().catch(() => new Map())]).then(([h, i]) => { heroes = h; items = i; itemsByClass = new Map([...i.values()].map(x => [x.class_name, x])); render(); });
render();
