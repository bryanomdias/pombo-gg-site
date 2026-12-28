/* Janela do desktop: menu lateral com Início, Timers e voz, Itens, Partidas e Configurações. */
'use strict';
const P = main();
let heroes = new Map(), profile = null, page = localStorage.getItem('pombo.page') || 'home';

const ICON = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  timers: '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 2M10 3h4"/>',
  items: '<path d="M5 8l7-4 7 4v8l-7 4-7-4z"/><path d="M5 8l7 4 7-4M12 12v8"/>',
  matches: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6 2.1-2.1"/>',
  ext: '<path d="M14 5h5v5M19 5l-8 8M10 5H5v14h14v-5"/>',
};
const svg = (name, cls = 'ico') => { const s = el('span', cls); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`; return s; };
const PAGES = [
  { id: 'home', icon: 'home', label: () => L3('Início', 'Home', 'Inicio') },
  { id: 'timers', icon: 'timers', label: () => L3('Timers e voz', 'Timers & voice', 'Timers y voz') },
  { id: 'items', icon: 'items', label: () => L3('Itens', 'Items', 'Objetos') },
  { id: 'matches', icon: 'matches', label: () => L3('Partidas', 'Matches', 'Partidas') },
  { id: 'settings', icon: 'settings', label: () => L3('Configurações', 'Settings', 'Configuración') },
];

/* ---------- peças reutilizáveis ---------- */
function card(title, desc) {
  const c = el('section', 'card');
  if (title) { const h = el('div', 'card-head'); h.append(el('h2', '', title)); if (desc) h.append(el('p', '', desc)); c.append(h); }
  return c;
}
// linha de opção: título, explicação e um interruptor
function switchRow(title, desc, key, { onChange, disabled } = {}) {
  const row = el('label', 'opt');
  const text = el('span', 'opt-text');
  text.append(el('strong', '', title));
  if (desc) text.append(el('span', '', desc));
  const input = el('input', 'switch'); input.type = 'checkbox'; input.checked = !!getSettings()[key]; input.disabled = !!disabled;
  input.setAttribute('role', 'switch');
  input.addEventListener('change', () => { setSettings({ [key]: input.checked }); onChange?.(input.checked); });
  row.append(text, input);
  return row;
}
// escolha entre poucas opções, em botões lado a lado
function segmented(options, value, onPick, label) {
  const g = el('div', 'seg'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', label);
  for (const [v, text] of options) {
    const b = el('button', '', text); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(v === value));
    b.addEventListener('click', () => onPick(v));
    g.append(b);
  }
  return g;
}
function button(text, cls, onClick) { const b = el('button', 'btn ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', onClick); return b; }
function chip(on, warn, text) { const c = el('span', 'chip'); c.dataset.on = String(!!on); c.dataset.warn = String(!!warn); c.append(el('i'), text); return c; }
function rerender() { renderPage(); }

/* ---------- Início ---------- */
function pageHome() {
  const s = P.state;
  const out = [];
  const hero = el('section', 'hero');
  hero.append(el('h1', '', s.gameRunning ? (s.inMatch ? L3('Em partida', 'In a match', 'En partida') : L3('Pronto', 'Ready', 'Listo')) : L3('Abra o Deadlock', 'Open Deadlock', 'Abre Deadlock')));
  const chips = el('div', 'chips');
  chips.append(chip(s.gameRunning, false, 'Deadlock'));
  if (s.gameRunning) chips.append(chip(s.gep === 'ok', s.gep === 'down', L3('Eventos do jogo', 'Game events', 'Eventos del juego')));
  const st = P.sync.status;
  chips.append(chip(st.state === 'ok', st.state === 'error' || st.state === 'nosteam', L3(`${fmt(st.sent || 0)} partidas enviadas`, `${fmt(st.sent || 0)} matches sent`, `${fmt(st.sent || 0)} partidas enviadas`)));
  hero.append(chips);
  out.push(hero);
  const grid = el('div', 'grid-2');
  const live = card(L3('Na partida', 'In match', 'En partida'));
  live.append(
    switchRow(L3('Timers', 'Timers', 'Timers'), null, 'timers'),
    switchRow(L3('Voz', 'Voice', 'Voz'), null, 'voice'),
    switchRow(L3('Compras dos inimigos', 'Enemy purchases', 'Compras enemigas'), null, 'alerts'),
    switchRow('Build Assistant', null, 'buildAssistant'));
  const acc = card(L3('Conta', 'Account', 'Cuenta'));
  accountInto(acc);
  grid.append(live, acc);
  out.push(grid);
  const last = s.saved[0];
  if (last) { const c = card(L3('Última partida', 'Last match', 'Última partida')); c.append(matchRow(last)); out.push(c); }
  out.push(el('p', 'hint', L3('No jogo: Alt+P abre o painel.', 'In game: Alt+P opens the panel.', 'En el juego: Alt+P abre el panel.')));
  return out;
}
async function loadProfile(accountId) {
  try {
    const list = await apiJson('/players/steam?account_ids=' + accountId, { ttl: 24 * 3600e3 });
    profile = Array.isArray(list) ? list[0] ?? null : null;
    if (profile) rerender();
  } catch { /* sem perfil */ }
}
function accountInto(c) {
  const accountId = accountIdFromSteam64(P.state.steamId);
  if (!accountId) { c.append(el('p', 'muted', L3('Abra o Deadlock uma vez.', 'Open Deadlock once.', 'Abre Deadlock una vez.'))); return; }
  if (profile === null) { profile = false; loadProfile(accountId); }
  const head = el('div', 'account');
  head.append(img([profile?.avatarfull, profile?.avatarmedium, profile?.avatar], 'avatar'));
  const who = el('div');
  who.append(el('strong', '', profile?.personaname || 'Steam ' + accountId), el('span', '', 'ID ' + accountId));
  head.append(who);
  const actions = el('div', 'actions');
  actions.append(button(L3('Meu Tracker', 'My Tracker', 'Mi Tracker'), 'primary', () => openExternal(POMBO.SITE + '/#tracker/' + accountId)));
  c.append(head, actions);
}

/* ---------- Timers e voz ---------- */
function pageTimers() {
  const S = getSettings();
  const out = [];
  const screen = card(L3('Na tela', 'On screen', 'En pantalla'));
  screen.append(switchRow(L3('Mostrar timers', 'Show timers', 'Mostrar timers'), null, 'timers', { onChange: rerender }));
  const opts = Object.entries(TIMER_POSITIONS).map(([k, v]) => [k, v.label()]);
  if (S.timersPos === 'custom') opts.push(['custom', L3('Personalizado', 'Custom', 'Personalizado')]);
  screen.append(fieldRow(L3('Posição', 'Position', 'Posición'), null, segmented(opts, S.timersPos, v => { setSettings({ timersPos: v }); rerender(); }, L3('Posição dos timers', 'Timer position', 'Posición de los timers'))));
  if (P.state.gameRunning) screen.append(fieldRow(L3('Arrastar no jogo', 'Drag in game', 'Arrastrar en el juego'), null, button(P.editMode ? L3('Concluir', 'Done', 'Terminar') : L3('Mover', 'Move', 'Mover'), P.editMode ? 'primary' : 'ghost', () => { P.setEditMode(!P.editMode); rerender(); })));
  out.push(screen);

  const voice = card(L3('Voz', 'Voice', 'Voz'));
  voice.append(switchRow(L3('Avisos de voz', 'Voice alerts', 'Avisos de voz'), null, 'voice', { onChange: rerender }));
  const table = el('table', 'cues');
  const head = el('tr');
  head.append(el('th', '', ''), ...['30 s', '10 s', L3('Na hora', 'On spawn', 'Al aparecer')].map(x => el('th', 'c', x)));
  const thead = el('thead'); thead.append(head);
  const tbody = el('tbody');
  for (const tm of MAP_TIMERS) {
    const tr = el('tr');
    const name = el('td', 'name', tm.name());
    name.title = fmtClock(tm.first) + (tm.every ? ' · ' + fmtClock(tm.every) : '');
    tr.append(name);
    for (const cue of TIMER_CUES) {
      const td = el('td', 'c');
      const cb = el('input', 'check'); cb.type = 'checkbox'; cb.checked = cueEnabled(tm.id, cue.kind);
      cb.setAttribute('aria-label', tm.name() + ' · ' + ({ '30': '30 s', '10': '10 s', now: L3('na hora', 'on spawn', 'al aparecer') })[cue.kind]);
      cb.disabled = !S.voice;
      cb.addEventListener('change', () => setCue(tm.id, cue.kind, cb.checked));
      td.append(cb); tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  const vol = el('label', 'range');
  const r = el('input'); r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.05; r.value = S.volume; r.disabled = !S.voice;
  r.addEventListener('change', () => setSettings({ volume: Number(r.value) }));
  vol.append(el('span', '', L3('Volume', 'Volume', 'Volumen')), r);
  const row = el('div', 'row-end'); row.append(vol, button(L3('Ouvir', 'Play', 'Escuchar'), 'ghost', () => P.testVoice()));
  voice.append(table, row);
  out.push(voice);
  return out;
}

/* ---------- Itens ---------- */
function pageItems() {
  const S = getSettings();
  const out = [];
  const panel = card(L3('Painel Alt+P', 'Alt+P panel', 'Panel Alt+P'));
  panel.append(
    switchRow('Build Assistant', L3('Itens contra quem está forte do outro lado', 'Items against the biggest enemy threat', 'Objetos contra la mayor amenaza'), 'buildAssistant'),
    switchRow(L3('Abrir no início da partida', 'Open when the match starts', 'Abrir al empezar la partida'), null, 'autoPanel'));
  out.push(panel);

  const alerts = card(L3('Compras dos inimigos', 'Enemy purchases', 'Compras enemigas'));
  alerts.append(switchRow(L3('Mostrar alertas', 'Show alerts', 'Mostrar alertas'), null, 'alerts', { onChange: rerender }));
  const opts = Object.entries(ALERT_POSITIONS).map(([k, v]) => [k, v.label()]);
  if (S.alertsPos === 'custom') opts.push(['custom', L3('Personalizado', 'Custom', 'Personalizado')]);
  alerts.append(fieldRow(L3('Posição', 'Position', 'Posición'), null, segmented(opts, S.alertsPos, v => { setSettings({ alertsPos: v }); rerender(); }, L3('Posição dos alertas', 'Alert position', 'Posición de las alertas'))));
  const grid = el('div', 'item-checks');
  const off = S.alertItems ?? {};
  for (const r of ALERT_ITEMS) {
    const row = el('label', 'item-check');
    row.title = r.tip();
    const cb = el('input', 'check'); cb.type = 'checkbox'; cb.checked = off[r.id] !== false; cb.disabled = !S.alerts;
    cb.addEventListener('change', () => setSettings({ alertItems: { ...(getSettings().alertItems ?? {}), [r.id]: cb.checked } }));
    row.append(cb, el('span', '', r.name));
    grid.append(row);
  }
  alerts.append(grid);
  out.push(alerts);
  return out;
}

/* ---------- Partidas ---------- */
function matchRow(m) {
  const row = el('div', 'match');
  if (m.result) row.dataset.res = m.result;
  const h = heroes.get(Number(m.hero_id));
  row.append(heroBadge(h, m.hero_name));
  const who = el('div', 'who');
  const when = new Date(m.ended_at).toLocaleString(POMBO_LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  who.append(el('strong', '', h?.name ?? m.hero_name ?? '—'), el('span', '', [modeLabel(m.mode), when].filter(Boolean).join(' · ')));
  const kda = el('div', 'kda');
  if (m.kills != null) kda.append(el('b', 'num', `${m.kills} / ${m.deaths} / ${m.assists}`));
  const res = el('div', 'res');
  res.append(el('strong', m.result === 'win' ? 'result-win' : m.result === 'loss' ? 'result-loss' : 'muted', m.result === 'win' ? t('win') : m.result === 'loss' ? t('loss') : '—'));
  if (m.match_id) {
    const accountId = accountIdFromSteam64(P.state.steamId);
    const a = el('button', 'link', L3('Detalhes', 'Details', 'Detalles')); a.type = 'button';
    a.addEventListener('click', () => openExternal(POMBO.SITE + '/#partida/' + m.match_id + (accountId ? '?de=' + accountId : '')));
    res.append(a);
  }
  row.append(who, kda, res);
  return row;
}
function pageMatches() {
  const out = [];
  const st = P.sync.status;
  const up = card(L3('Envio para o POMBO.GG', 'Upload to POMBO.GG', 'Envío a POMBO.GG'));
  const label = {
    idle: L3('Aguardando', 'Waiting', 'Esperando'),
    scanning: L3('Enviando…', 'Uploading…', 'Enviando…'),
    ok: L3(`${fmt(st.sent || 0)} enviadas`, `${fmt(st.sent || 0)} sent`, `${fmt(st.sent || 0)} enviadas`),
    nosteam: L3('Steam não encontrado', 'Steam not found', 'Steam no encontrado'),
    error: L3('Sem resposta, tentamos de novo', 'No response, retrying', 'Sin respuesta, reintentamos'),
  }[st.state] ?? '';
  const status = el('div', 'sync-status');
  status.append(chip(st.state === 'ok', st.state === 'error' || st.state === 'nosteam', label));
  const now = button(L3('Enviar agora', 'Upload now', 'Enviar ahora'), 'primary', () => P.runSync()); now.disabled = st.state === 'scanning';
  status.append(now);
  up.append(status, switchRow(L3('Automático', 'Automatic', 'Automático'), null, 'sync'));
  out.push(up);
  const list = card(L3('Histórico', 'History', 'Historial'));
  const saved = P.state.saved;
  if (!saved.length) list.append(el('p', 'empty', L3('Nenhuma partida ainda.', 'No matches yet.', 'Aún no hay partidas.')));
  else { const box = el('div', 'matches'); box.append(...saved.slice(0, 40).map(matchRow)); list.append(box); }
  out.push(list);
  return out;
}

/* ---------- Configurações ---------- */
function pageSettings() {
  const S = getSettings(), st = P.sync.status;
  const out = [];
  const general = card(null);
  const lang = el('select'); lang.setAttribute('aria-label', L3('Idioma', 'Language', 'Idioma'));
  for (const [v, n] of [['pt', 'Português (Brasil)'], ['en', 'English'], ['es', 'Español']]) { const o = el('option', '', n); o.value = v; lang.append(o); }
  lang.value = POMBO_LANG;
  lang.addEventListener('change', () => { localStorage.setItem('pombo.lang', lang.value); location.reload(); });
  general.append(fieldRow(L3('Idioma', 'Language', 'Idioma'), null, lang));
  general.append(fieldRow(L3('Atalho do painel', 'Panel hotkey', 'Atajo del panel'), L3('Troque em Overwolf → Atalhos', 'Change in Overwolf → Hotkeys', 'Cámbialo en Overwolf → Atajos'), el('kbd', '', hotkeyText)));
  const path = el('input', 'text'); path.type = 'text'; path.value = S.steamPath || st.steamPath || ''; path.placeholder = 'C:/Program Files (x86)/Steam';
  path.addEventListener('change', () => setSettings({ steamPath: path.value.trim() }));
  general.append(fieldRow(L3('Pasta do Steam', 'Steam folder', 'Carpeta de Steam'), null, path));
  out.push(general);
  const about = el('p', 'hint', L3('Usa só os eventos oficiais do Overwolf. Não lê a memória do jogo.', 'Only uses official Overwolf events. Never reads game memory.', 'Solo usa los eventos oficiales de Overwolf. No lee la memoria del juego.') + (appVersion ? ' · v' + appVersion : ''));
  out.push(about);
  return out;
}
function fieldRow(title, desc, control) {
  const row = el('div', 'opt');
  const text = el('span', 'opt-text'); text.append(el('strong', '', title)); if (desc) text.append(el('span', '', desc));
  row.append(text, control);
  return row;
}

/* ---------- navegação ---------- */
let hotkeyText = 'Alt+P', appVersion = '';
function renderNav() {
  const nav = document.getElementById('nav');
  nav.replaceChildren(...PAGES.map(p => {
    const b = el('button', 'nav-item'); b.type = 'button';
    if (p.id === page) b.setAttribute('aria-current', 'page');
    b.append(svg(p.icon), el('span', '', p.label()));
    b.addEventListener('click', () => { page = p.id; localStorage.setItem('pombo.page', page); renderNav(); renderPage(true); });
    return b;
  }));
  const foot = el('div', 'nav-foot');
  const site = el('button', 'nav-item small'); site.type = 'button'; site.append(svg('ext'), el('span', '', 'POMBO.GG'));
  site.addEventListener('click', () => openExternal(POMBO.SITE + '/'));
  foot.append(site);
  nav.append(foot);
}
function renderPage(focus) {
  const main = document.getElementById('page');
  const keep = main.scrollTop;
  const p = PAGES.find(x => x.id === page) ?? PAGES[0];
  const head = el('header', 'page-head'); head.append(el('h1', '', p.label()));
  const body = { home: pageHome, timers: pageTimers, items: pageItems, matches: pageMatches, settings: pageSettings }[p.id]();
  if (p.id === 'home') main.replaceChildren(...body); else main.replaceChildren(head, ...body);
  if (focus) { main.scrollTop = 0; main.focus({ preventScroll: true }); } else main.scrollTop = keep;
}

applyCopy();
setupWindowChrome({ onClose: () => (P.state.gameRunning ? overwolf.windows.close(currentWindowId) : P.quitApp()) });
if (window.overwolf) {
  overwolf.settings.hotkeys.get(r => {
    const hk = r?.games?.[POMBO.GAME_ID]?.find(h => h.name === 'pombo_toggle') ?? r?.globals?.find(h => h.name === 'pombo_toggle');
    if (hk?.binding) { hotkeyText = hk.binding; if (page === 'settings') renderPage(); }
  });
  overwolf.extensions.current.getManifest(m => { appVersion = m?.meta?.version ?? ''; });
}
// não redesenha enquanto a pessoa digita, nem a cada segundo do relógio
let pending = 0;
subscribe(type => {
  if (type === 'clock' || type === 'timer') return;
  if (document.activeElement?.matches?.('input[type="text"], select')) return;
  clearTimeout(pending); pending = setTimeout(() => renderPage(), 120);
});
heroCatalog().then(h => { heroes = h; renderPage(); }).catch(() => {});
renderNav();
renderPage();
