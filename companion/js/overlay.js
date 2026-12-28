/* Painel Alt+P: você, quem está forte do outro lado e o que comprar contra ele. */
'use strict';
const P = main();
const bodyEl = document.getElementById('body');
let heroes = new Map(), catalog = new Map(), byClass = new Map(), enNames = new Map();
const liftCache = new Map();   // "meu herói:herói inimigo" -> Map(item -> lift)
let liftPending = new Set();

const hero = id => heroes.get(Number(id));
const heroName = p => hero(p.hero_id)?.name ?? (p.hero_name ? p.hero_name.charAt(0) + p.hero_name.slice(1).toLowerCase() : '');
async function loadLift(mine, enemy) {
  const key = mine + ':' + enemy;
  if (liftCache.has(key) || liftPending.has(key)) return;
  liftPending.add(key);
  try {
    const base = '/analytics/item-stats?hero_id=' + mine;
    const [vs, all] = await Promise.all([apiJson(base + '&enemy_hero_ids=' + enemy, { ttl: 6 * 3600e3 }), apiJson(base, { ttl: 6 * 3600e3 })]);
    liftCache.set(key, liftsFrom(vs, all));
  } catch { liftCache.set(key, new Map()); }
  liftPending.delete(key);
  render();
}
function ownedIds(me) {
  const out = new Set();
  for (const it of P.itemsOf(me)) { const c = byClass.get(it.class_name); if (c) out.add(c.id); }
  return out;
}
function section(title) { const s = el('section'); s.append(el('h2', '', title)); return s; }
function statLine(p) {
  const line = el('div', 'stats');
  line.append(el('b', 'num', `${p.kills ?? 0}/${p.deaths ?? 0}/${p.assist ?? p.assists ?? 0}`), el('b', 'num souls', fmt(Number(p.souls) || 0)));
  return line;
}
function render() {
  const s = P.state, S = getSettings();
  document.getElementById('clock').textContent = s.inMatch && s.clock ? s.clock : '';
  const me = P.localPlayer();
  if (!s.inMatch || !me) {
    const box = el('div', 'empty');
    box.append(el('strong', '', L3('Esperando a partida', 'Waiting for the match', 'Esperando la partida')));
    if (s.gep === 'down') box.append(el('p', 'warn', L3('Eventos do jogo fora do ar', 'Game events are down', 'Eventos del juego caídos')));
    bodyEl.replaceChildren(box);
    return;
  }
  const frag = document.createDocumentFragment();
  const you = el('div', 'me');
  you.append(heroBadge(hero(me.hero_id), me.hero_name));
  const info = el('div'); info.append(el('strong', '', heroName(me)), statLine(me));
  you.append(info);
  frag.append(you);

  const enemies = P.players().filter(p => p.team_name && p.team_name !== me.team_name && Number(p.hero_id));
  if (S.buildAssistant && enemies.length) {
    const ranked = rankThreats(enemies);
    const threats = ranked.slice(0, 2).filter((t, i) => i === 0 || t.score >= 0.95)
      .map(t => ({ p: t.p, key: String(t.p.steam_id ?? t.p.player_name), heroId: Number(t.p.hero_id), w: Math.max(0.2, t.score) }));
    const profiles = new Map(threats.map(t => [t.key, enemyProfile(P.itemsOf(t.p), byClass, enNames)]));
    const mine = Number(me.hero_id);
    for (const t of threats) loadLift(mine, t.heroId);
    // ameaças
    const thr = section(L3('Mais forte do outro lado', 'Biggest threat', 'Mayor amenaza'));
    for (const t of threats) {
      const prof = profiles.get(t.key);
      const row = el('div', 'threat');
      row.append(heroBadge(hero(t.p.hero_id), t.p.hero_name));
      const mid = el('div', 'threat-mid');
      mid.append(el('strong', '', heroName(t.p)), statLine(t.p));
      const tags = el('div', 'tags');
      const dmg = prof.spent > 1 ? (prof.weapon >= prof.spirit ? 'weapon' : 'spirit') : null;
      for (const k of [dmg, prof.tank > 0.4 && 'tank', prof.heal >= 0.5 && 'heal', prof.cc >= 0.5 && 'cc'].filter(Boolean)) tags.append(el('span', 'tag', TAG[k]()));
      row.append(mid, tags);
      thr.append(row);
    }
    frag.append(thr);
    // recomendações
    const rec = section(L3('Compre', 'Buy', 'Compra'));
    const lifts = new Map(threats.map(t => [t.heroId, liftCache.get(mine + ':' + t.heroId) ?? new Map()]));
    const list = recommend({ threats, profiles, lifts, catalog, enNames, owned: ownedIds(me), heroName }).slice(0, 4);
    if (!list.length) rec.append(el('p', 'muted', liftPending.size ? L3('Calculando…', 'Working it out…', 'Calculando…') : L3('Nada urgente agora', 'Nothing urgent right now', 'Nada urgente ahora')));
    const box = el('div', 'items');
    for (const r of list) {
      const row = el('div', 'item-row');
      const icon = el('span', 'item-icon'); icon.dataset.slot = r.item.item_slot_type ?? '';
      icon.append(img(itemArt(r.item), ''));
      const name = el('div', 'name');
      name.append(el('strong', '', r.item.name), el('span', '', r.why));
      row.append(icon, name, el('span', 'cost num', r.item.cost ? fmt(r.item.cost) : ''));
      box.append(row);
    }
    rec.append(box);
    frag.append(rec);
  }
  bodyEl.replaceChildren(frag);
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
const placeBtn = document.getElementById('btn-place');
const setPlaceLabel = () => { placeBtn.textContent = P.editMode ? L3('Concluir', 'Done', 'Terminar') : L3('Mover timers e alertas', 'Move timers & alerts', 'Mover timers y alertas'); placeBtn.dataset.on = String(!!P.editMode); };
placeBtn.addEventListener('click', () => { P.setEditMode(!P.editMode); setPlaceLabel(); });
const settingsBtn = document.getElementById('btn-settings');
settingsBtn.textContent = L3('Opções', 'Options', 'Opciones');
settingsBtn.addEventListener('click', () => P.openDesktop());
setPlaceLabel();
onSettings(render);
let raf = 0;
subscribe((type, payload) => {
  if (type === 'match-saved') toast(payload);
  if (type === 'edit') setPlaceLabel();
  if (type === 'clock') { document.getElementById('clock').textContent = P.state.clock ?? ''; return; }
  cancelAnimationFrame(raf); raf = requestAnimationFrame(render);
});
const english = POMBO_API_LANG === 'english' ? null : apiJson('/assets/items/by-type/upgrade?language=english').catch(() => []);
Promise.all([heroCatalog().catch(() => new Map()), itemCatalog().catch(() => new Map()), english]).then(([h, i, en]) => {
  heroes = h;
  catalog = new Map([...i].filter(([, x]) => x.shopable !== false && !x.disabled && Number(x.cost) > 0));
  byClass = new Map([...i.values()].map(x => [x.class_name, x]));
  enNames = new Map((en ?? [...i.values()]).map(x => [x.id, x.name]));
  render();
});
render();
