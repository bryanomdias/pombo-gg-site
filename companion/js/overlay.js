/* Janela no jogo: você, o time inimigo e os itens que mais ganham contra ele. */
'use strict';
const P = main();
const bodyEl = document.getElementById('body');
let heroes = new Map(), items = new Map();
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
  const souls = el('span'); souls.append(el('b', '', fmt(Number(me.souls) || 0)), ' ' + t('souls'));
  stats.append(kda, souls);
  info.append(stats);
  you.append(info);
  const youSec = section(t('you')); youSec.append(you); frag.append(youSec);

  // time inimigo (o que o placar do jogo já mostra)
  const enemies = P.players().filter(p => p.team_name && p.team_name !== me.team_name && Number(p.hero_id));
  if (enemies.length) {
    const sec = section(t('enemies'));
    const row = el('div', 'enemies');
    for (const p of enemies) row.append(heroBadge(hero(p.hero_id), p.hero_name));
    sec.append(row);
    frag.append(sec);
  }

  // itens contra esse time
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
let raf = 0;
subscribe((type, payload) => {
  if (type === 'match-start') { counterKey = ''; counterRows = null; counterState = 'idle'; }
  if (type === 'match-saved') toast(payload);
  if (type === 'clock') { document.getElementById('clock').textContent = P.state.clock ?? ''; return; }
  cancelAnimationFrame(raf); raf = requestAnimationFrame(render);
});
Promise.all([heroCatalog().catch(() => new Map()), itemCatalog().catch(() => new Map())]).then(([h, i]) => { heroes = h; items = i; render(); });
render();
