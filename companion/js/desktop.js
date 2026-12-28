/* Janela do desktop: Visão geral, Timers e voz, Alertas e Configurações, com espaço para anúncio à direita. */
'use strict';
const P = main();
let heroes = new Map(), profile = null, page = localStorage.getItem('pombo.page') || 'home';
let hotkeyText = 'Alt+P', appVersion = '';

const ICON = {
  home: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  timers: '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 2M10 3h4"/>',
  voice: '<path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2"/>',
  alerts: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  build: '<path d="M5 8l7-4 7 4v8l-7 4-7-4z"/><path d="M5 8l7 4 7-4M12 12v8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6 2.1-2.1"/>',
  ext: '<path d="M14 5h5v5M19 5l-8 8M10 5H5v14h14v-5"/>',
  arrow: '<path d="M9 6l6 6-6 6"/>',
};
const svg = (name, cls = 'ico') => { const s = el('span', cls); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`; return s; };
const PAGES = [
  { id: 'home', icon: 'home', label: () => L3('Visão geral', 'Overview', 'Resumen') },
  { id: 'timers', icon: 'timers', label: () => L3('Timers e voz', 'Timers & voice', 'Timers y voz') },
  { id: 'alerts', icon: 'alerts', label: () => L3('Alertas', 'Alerts', 'Alertas') },
  { id: 'settings', icon: 'settings', label: () => L3('Configurações', 'Settings', 'Configuración') },
];
const rerender = () => renderPage();
function go(id) { page = id; localStorage.setItem('pombo.page', id); renderNav(); renderPage(true); }

/* ---------- peças ---------- */
function section(title, extra) {
  const c = el('section', 'block');
  if (title) { const h = el('div', 'block-head'); h.append(el('h2', '', title)); if (extra) h.append(extra); c.append(h); }
  return c;
}
function toggleInput(key, onChange, label) {
  const input = el('input', 'switch'); input.type = 'checkbox'; input.checked = !!getSettings()[key];
  input.setAttribute('role', 'switch'); input.setAttribute('aria-label', label);
  input.addEventListener('click', e => e.stopPropagation());
  input.addEventListener('change', () => { setSettings({ [key]: input.checked }); onChange?.(input.checked); rerender(); });
  return input;
}
function row(title, control, sub) {
  const r = el('div', 'row');
  const t = el('div', 'row-text'); t.append(el('strong', '', title)); if (sub) t.append(el('span', '', sub));
  r.append(t, control);
  return r;
}
function button(text, cls, onClick) { const b = el('button', 'btn ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', onClick); return b; }

// escolha de posição com uma miniatura da tela do jogo
function positionPicker(table, current, onPick, kind) {
  const wrap = el('div', 'pos-grid'); wrap.setAttribute('role', 'radiogroup');
  const entries = Object.entries(table).map(([k, v]) => [k, v.label()]);
  if (current === 'custom') entries.push(['custom', L3('Arrastado', 'Dragged', 'Arrastrado')]);
  for (const [k, label] of entries) {
    const b = el('button', 'pos'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === current));
    const screen = el('span', 'mini-screen');
    screen.append(el('i', 'm-score'), el('i', 'm-map'), el('i', 'm-spot ' + kind + '-' + k));
    b.append(screen, el('span', 'pos-label', label));
    b.addEventListener('click', () => onPick(k));
    wrap.append(b);
  }
  return wrap;
}

/* ---------- Visão geral: os quatro recursos em blocos ---------- */
function tile(icon, title, status, key, target) {
  const on = !!getSettings()[key];
  const t = el('div', 'tile'); t.dataset.on = String(on);
  if (target) { t.tabIndex = 0; t.setAttribute('role', 'button'); t.addEventListener('click', () => go(target)); t.addEventListener('keydown', e => { if (e.key === 'Enter') go(target); }); }
  const top = el('div', 'tile-top');
  top.append(svg(icon, 'tile-ico'), toggleInput(key, null, title));
  t.append(top, el('strong', '', title), el('span', '', on ? status : L3('Desligado', 'Off', 'Apagado')));
  return t;
}
function pageHome() {
  const S = getSettings();
  const voiced = MAP_TIMERS.filter(tm => TIMER_CUES.some(c => cueEnabled(tm.id, c.kind))).length;
  const watched = ALERT_ITEMS.filter(a => (S.alertItems ?? {})[a.id] !== false).length;
  const grid = el('div', 'tiles');
  grid.append(
    tile('timers', 'Timers', TIMER_POSITIONS[S.timersPos]?.label() ?? L3('Posição arrastada', 'Dragged position', 'Posición arrastrada'), 'timers', 'timers'),
    tile('voice', L3('Voz', 'Voice', 'Voz'), L3(`${voiced} timers com aviso`, `${voiced} timers announced`, `${voiced} timers con aviso`), 'voice', 'timers'),
    tile('alerts', L3('Compras inimigas', 'Enemy buys', 'Compras enemigas'), L3(`${watched} itens vigiados`, `${watched} items watched`, `${watched} objetos vigilados`), 'alerts', 'alerts'),
    tile('build', 'Build Assistant', L3('Itens contra a maior ameaça', 'Items vs the biggest threat', 'Objetos contra la mayor amenaza'), 'buildAssistant', null));
  const s = P.state;
  const status = el('div', 'status');
  const dot = el('i'); dot.dataset.on = String(s.gameRunning && s.gep !== 'down');
  status.append(dot, el('span', '', s.gameRunning ? (s.gep === 'down' ? L3('Eventos do jogo fora do ar', 'Game events are down', 'Eventos del juego caídos') : L3('Conectado ao Deadlock', 'Connected to Deadlock', 'Conectado a Deadlock')) : L3('Esperando o Deadlock', 'Waiting for Deadlock', 'Esperando Deadlock')));
  const key = el('span', 'key'); key.append(L3('Painel no jogo ', 'In-game panel ', 'Panel en el juego '), el('kbd', '', hotkeyText));
  const foot = el('div', 'home-foot'); foot.append(status, key);
  return [grid, foot];
}

/* ---------- Timers e voz ---------- */
function pageTimers() {
  const S = getSettings();
  const screen = section(L3('Timers na tela', 'On-screen timers', 'Timers en pantalla'), toggleInput('timers', null, L3('Mostrar timers', 'Show timers', 'Mostrar timers')));
  screen.dataset.off = String(!S.timers);
  screen.append(positionPicker(TIMER_POSITIONS, S.timersPos, v => { setSettings({ timersPos: v }); rerender(); }, 't'));
  screen.append(row(L3('Buffs das pontes no minimapa', 'Bridge buffs on the minimap', 'Buffs de los puentes en el minimapa'), toggleInput('mapTimers', null, L3('Buffs das pontes no minimapa', 'Bridge buffs on the minimap', 'Buffs de los puentes en el minimapa')), L3('Tempo em cima de cada ponte', 'Countdown on each bridge', 'Tiempo sobre cada puente')));
  if (P.state.gameRunning) screen.append(row(L3('Ajustar arrastando', 'Fine-tune by dragging', 'Ajustar arrastrando'), button(P.editMode ? L3('Concluir', 'Done', 'Terminar') : L3('Mover no jogo', 'Move in game', 'Mover en el juego'), P.editMode ? 'primary' : '', () => { P.setEditMode(!P.editMode); rerender(); })));

  const voice = section(L3('Avisos de voz', 'Voice alerts', 'Avisos de voz'), toggleInput('voice', null, L3('Avisos de voz', 'Voice alerts', 'Avisos de voz')));
  voice.dataset.off = String(!S.voice);
  const table = el('div', 'cue-table');
  const head = el('div', 'cue-row head');
  head.append(el('span'), ...['30s', '10s', L3('Na hora', 'Spawn', 'Aparece')].map(x => el('span', 'c', x)));
  table.append(head);
  for (const tm of MAP_TIMERS) {
    const r = el('div', 'cue-row');
    const name = el('span', 'name'); name.append(el('i', 'dot-' + tm.id), tm.name());
    r.append(name);
    for (const cue of TIMER_CUES) {
      const b = el('button', 'cue'); b.type = 'button';
      const on = cueEnabled(tm.id, cue.kind);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', tm.name() + ' ' + cue.kind);
      b.disabled = !S.voice;
      b.addEventListener('click', () => { setCue(tm.id, cue.kind, !on); rerender(); });
      r.append(b);
    }
    table.append(r);
  }
  const vol = el('label', 'range');
  const r = el('input'); r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.05; r.value = S.volume; r.disabled = !S.voice;
  r.addEventListener('change', () => setSettings({ volume: Number(r.value) }));
  vol.append(svg('voice'), r);
  const foot = el('div', 'vol-row'); foot.append(vol, button(L3('Ouvir', 'Play', 'Escuchar'), '', () => P.testVoice()));
  voice.append(table, foot);
  return [screen, voice];
}

/* ---------- Alertas ---------- */
function pageAlerts() {
  const S = getSettings();
  const pos = section(L3('Compras inimigas', 'Enemy buys', 'Compras enemigas'), toggleInput('alerts', null, L3('Mostrar alertas', 'Show alerts', 'Mostrar alertas')));
  pos.dataset.off = String(!S.alerts);
  pos.append(positionPicker(ALERT_POSITIONS, S.alertsPos, v => { setSettings({ alertsPos: v }); rerender(); }, 'a'));
  const list = section(L3('Avisar quando comprarem', 'Alert when they buy', 'Avisar cuando compren'));
  list.dataset.off = String(!S.alerts);
  const chips = el('div', 'chips');
  const off = S.alertItems ?? {};
  for (const a of ALERT_ITEMS) {
    const b = el('button', 'item-chip', a.name); b.type = 'button';
    b.title = a.tip();
    b.setAttribute('aria-pressed', String(off[a.id] !== false));
    b.disabled = !S.alerts;
    b.addEventListener('click', () => { setSettings({ alertItems: { ...(getSettings().alertItems ?? {}), [a.id]: off[a.id] === false } }); rerender(); });
    chips.append(b);
  }
  list.append(chips);
  return [pos, list];
}

/* ---------- Configurações ---------- */
function pageSettings() {
  const block = section(null);
  const lang = el('select'); lang.setAttribute('aria-label', L3('Idioma', 'Language', 'Idioma'));
  for (const [v, n] of [['pt', 'Português (Brasil)'], ['en', 'English'], ['es', 'Español']]) { const o = el('option', '', n); o.value = v; lang.append(o); }
  lang.value = POMBO_LANG;
  lang.addEventListener('change', () => { localStorage.setItem('pombo.lang', lang.value); location.reload(); });
  block.append(row(L3('Idioma', 'Language', 'Idioma'), lang),
    row(L3('Atalho do painel', 'Panel hotkey', 'Atajo del panel'), el('kbd', '', hotkeyText), L3('Mude em Overwolf → Atalhos', 'Change in Overwolf → Hotkeys', 'Cámbialo en Overwolf → Atajos')),
    row(L3('Abrir o painel no início da partida', 'Open the panel when a match starts', 'Abrir el panel al empezar'), toggleInput('autoPanel', null, L3('Abrir o painel no início da partida', 'Open the panel when a match starts', 'Abrir el panel al empezar'))));
  const about = el('p', 'about', L3('Usa só os eventos oficiais do Overwolf. Não lê a memória do jogo.', 'Only uses official Overwolf events. Never reads game memory.', 'Solo usa eventos oficiales de Overwolf. No lee la memoria del juego.') + (appVersion ? '  ·  v' + appVersion : ''));
  return [block, about];
}

/* ---------- conta (no rodapé do menu) ---------- */
async function loadProfile(accountId) {
  try {
    const list = await apiJson('/players/steam?account_ids=' + accountId, { ttl: 24 * 3600e3 });
    profile = Array.isArray(list) ? list[0] ?? null : null;
    if (profile) renderMe();
  } catch { /* sem perfil */ }
}
function renderMe() {
  const box = document.getElementById('me');
  const accountId = accountIdFromSteam64(P.state.steamId);
  if (!accountId) { box.replaceChildren(); return; }
  if (profile === null) { profile = false; loadProfile(accountId); }
  const b = el('button', 'me-btn'); b.type = 'button'; b.title = L3('Abrir meu Tracker no POMBO.GG', 'Open my Tracker on POMBO.GG', 'Abrir mi Tracker en POMBO.GG');
  b.append(img([profile?.avatarmedium, profile?.avatar], 'avatar'));
  const who = el('span', 'who'); who.append(el('strong', '', profile?.personaname || 'Steam'), el('span', '', 'Tracker'));
  b.append(who, svg('ext'));
  b.addEventListener('click', () => openExternal(POMBO.SITE + '/#tracker/' + accountId));
  box.replaceChildren(b);
}

/* ---------- navegação ---------- */
function renderNav() {
  document.getElementById('nav').replaceChildren(...PAGES.map(p => {
    const b = el('button', 'nav-item'); b.type = 'button';
    if (p.id === page) b.setAttribute('aria-current', 'page');
    b.append(svg(p.icon), el('span', '', p.label()));
    b.addEventListener('click', () => go(p.id));
    return b;
  }));
}
function renderPage(focus) {
  if (!PAGES.some(p => p.id === page)) page = 'home';
  const main = document.getElementById('page');
  const keep = main.scrollTop;
  const p = PAGES.find(x => x.id === page);
  const head = el('h1', 'page-title', p.label());
  main.replaceChildren(head, ...{ home: pageHome, timers: pageTimers, alerts: pageAlerts, settings: pageSettings }[p.id]());
  if (focus) { main.scrollTop = 0; main.focus({ preventScroll: true }); } else main.scrollTop = keep;
}

applyCopy();
setupWindowChrome({ onClose: () => (P.state.gameRunning ? overwolf.windows.close(currentWindowId) : P.quitApp()) });
if (window.overwolf) {
  overwolf.settings.hotkeys.get(r => {
    const hk = r?.games?.[POMBO.GAME_ID]?.find(h => h.name === 'pombo_toggle') ?? r?.globals?.find(h => h.name === 'pombo_toggle');
    if (hk?.binding) { hotkeyText = hk.binding; renderPage(); }
  });
  overwolf.extensions.current.getManifest(m => { appVersion = m?.meta?.version ?? ''; if (page === 'settings') renderPage(); });
}
let pending = 0;
subscribe(type => {
  if (type === 'clock' || type === 'timer' || type === 'sync') return;
  if (document.activeElement?.matches?.('select')) return;
  clearTimeout(pending); pending = setTimeout(() => { renderPage(); renderMe(); }, 150);
});
heroCatalog().then(h => { heroes = h; }).catch(() => {});
renderNav();
renderPage();
renderMe();
