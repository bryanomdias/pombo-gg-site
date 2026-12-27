/* Janela do desktop: status, conta, atalho e partidas salvas. */
'use strict';
const P = main();
let heroes = new Map();
let profile = null;

function statusRow(on, warn, label, sub) {
  const row = el('div', 'status-row');
  const d = el('span', 'dot'); d.dataset.on = String(!!on); d.dataset.warn = String(!!warn);
  row.append(d, el('span', '', label));
  if (sub) row.append(el('span', 'sub', sub));
  return row;
}
function renderStatus() {
  const s = P.state;
  document.getElementById('headline').textContent = s.gameRunning ? t('gameOpen') : t('waitingGame');
  const box = document.getElementById('status');
  const rows = [statusRow(s.gameRunning, false, s.gameRunning ? t('gameOpen') : t('gameClosed'))];
  if (s.gameRunning) rows.push(statusRow(s.gep === 'ok', s.gep !== 'ok', s.gep === 'ok' ? t('eventsOk') : s.gep === 'down' ? t('eventsDown') : t('eventsWait')));
  box.replaceChildren(...rows);
}
async function loadProfile(accountId) {
  try {
    const list = await apiJson('/players/steam?account_ids=' + accountId, { ttl: 24 * 3600e3 });
    profile = Array.isArray(list) ? list[0] : null;
    renderAccount();
  } catch { /* sem perfil: mostramos só o número da conta */ }
}
function renderAccount() {
  const box = document.getElementById('account');
  const accountId = accountIdFromSteam64(P.state.steamId);
  if (!accountId) { box.replaceChildren(el('p', 'muted', t('accountUnknown'))); return; }
  if (!profile || String(profile.account_id) !== accountId) { if (profile !== false) { profile = false; loadProfile(accountId); } }
  const head = el('div', 'account');
  head.append(img([profile?.avatarfull, profile?.avatarmedium, profile?.avatar], 'avatar'));
  const who = el('div');
  who.append(el('strong', '', profile?.personaname || 'Steam ' + accountId), el('span', '', 'ID ' + accountId));
  head.append(who);
  const actions = el('div', 'actions');
  const tracker = el('button', 'btn primary', t('openTracker')); tracker.type = 'button';
  tracker.addEventListener('click', () => openExternal(POMBO.SITE + '/#tracker/' + accountId));
  const site = el('button', 'btn', t('openSite')); site.type = 'button';
  site.addEventListener('click', () => openExternal(POMBO.SITE + '/'));
  actions.append(tracker, site);
  box.replaceChildren(head, actions);
}
function renderMatches() {
  const box = document.getElementById('matches');
  const list = P.state.saved;
  if (!list.length) { box.replaceChildren(el('div', 'empty', t('noMatches'))); return; }
  const accountId = accountIdFromSteam64(P.state.steamId);
  box.replaceChildren(...list.slice(0, 30).map(m => {
    const row = el('div', 'match');
    if (m.result) row.dataset.res = m.result;
    const h = heroes.get(Number(m.hero_id));
    row.append(heroBadge(h, m.hero_name));
    const who = el('div', 'who');
    const when = new Date(m.ended_at).toLocaleString(POMBO_LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    who.append(el('strong', '', h?.name ?? m.hero_name ?? '—'), el('span', '', [modeLabel(m.mode), when, m.duration_s ? fmtClock(m.duration_s) : ''].filter(Boolean).join(' · ')));
    const kda = el('div', 'kda');
    if (m.kills != null) { kda.append(`${m.kills} / ${m.deaths} / ${m.assists}`); kda.append(el('span', '', ' KDA')); }
    const res = el('div', 'res');
    res.append(el('div', m.result === 'win' ? 'result-win' : m.result === 'loss' ? 'result-loss' : 'muted', m.result === 'win' ? t('win') : m.result === 'loss' ? t('loss') : t('unknownResult')));
    if (m.match_id) {
      const a = el('a', '', t('details'));
      a.tabIndex = 0;
      const url = POMBO.SITE + '/#partida/' + m.match_id + (accountId ? '?de=' + accountId : '');
      a.addEventListener('click', () => openExternal(url));
      a.addEventListener('keydown', e => { if (e.key === 'Enter') openExternal(url); });
      res.append(a);
    }
    row.append(who, kda, res);
    return row;
  }));
}
/* ---------- Voice Assistant e timers ---------- */
function toggle(label, key, onChange) {
  const row = el('label', 'toggle');
  const input = el('input'); input.type = 'checkbox'; input.checked = !!getSettings()[key];
  input.addEventListener('change', () => { setSettings({ [key]: input.checked }); onChange?.(input.checked); renderAssist(); });
  row.append(input, el('span', '', label));
  return row;
}
function renderAssist() {
  document.getElementById('assist-title').textContent = 'Voice Assistant';
  const box = document.getElementById('assist');
  const s = getSettings();
  const list = el('div', 'toggles');
  list.append(
    toggle(L3('Avisos falados', 'Spoken alerts', 'Avisos hablados'), 'voice'),
    toggle(L3('Nascimentos do mapa', 'Map spawns', 'Apariciones del mapa'), 'voiceTimers'),
    toggle(L3('Mostrar os timers no jogo', 'Show timers in game', 'Mostrar los timers en el juego'), 'timers', on => P.setTimersVisible(on)));
  const vol = el('label', 'volume');
  const range = el('input'); range.type = 'range'; range.min = 0; range.max = 1; range.step = 0.05; range.value = s.volume;
  range.addEventListener('change', () => setSettings({ volume: Number(range.value) }));
  vol.append(el('span', '', L3('Volume', 'Volume', 'Volumen')), range);
  const off = el('label', 'volume');
  const offIn = el('input'); offIn.type = 'range'; offIn.min = -40; offIn.max = 160; offIn.step = 4; offIn.value = s.timersOffset ?? 0;
  offIn.addEventListener('change', () => P.setTimersOffset(Number(offIn.value)));
  off.append(el('span', '', L3('Distância do placar', 'Gap below scoreboard', 'Distancia del marcador')), offIn);
  const test = el('button', 'btn', L3('Testar voz', 'Test voice', 'Probar voz')); test.type = 'button';
  test.addEventListener('click', () => { if (!P.testVoice()) test.textContent = L3('Sem voz no sistema', 'No system voice', 'Sin voz en el sistema'); });
  // tabela: quais timers tocam, e em que momento
  const table = el('table', 'cues');
  const head = el('tr');
  head.append(el('th', '', L3('Aviso de voz', 'Voice alert', 'Aviso de voz')), ...['30 s', '10 s', L3('Na hora', 'On spawn', 'Al aparecer')].map(x => el('th', '', x)));
  const thead = el('thead'); thead.append(head);
  const tbody = el('tbody');
  for (const tm of MAP_TIMERS) {
    const tr = el('tr');
    tr.append(el('td', '', tm.name()));
    for (const cue of TIMER_CUES) {
      const td = el('td');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = cueEnabled(tm.id, cue.kind);
      cb.setAttribute('aria-label', tm.name() + ' · ' + ({ '30': '30 s', '10': '10 s', now: L3('na hora', 'on spawn', 'al aparecer') })[cue.kind]);
      cb.disabled = !s.voice || !s.voiceTimers;
      cb.addEventListener('change', () => setCue(tm.id, cue.kind, cb.checked));
      td.append(cb); tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  box.replaceChildren(list, table, vol, off, test);
}
/* ---------- envio das partidas ---------- */
function renderSync() {
  document.getElementById('sync-title').textContent = L3('Envio das partidas', 'Match upload', 'Envío de partidas');
  const box = document.getElementById('sync');
  const st = P.sync.status;
  const s = getSettings();
  const line = el('div', 'status-row');
  const d = el('span', 'dot');
  d.dataset.on = String(st.state === 'ok'); d.dataset.warn = String(st.state === 'error' || st.state === 'nosteam');
  const label = {
    idle: L3('Esperando a primeira leitura', 'Waiting for the first scan', 'Esperando la primera lectura'),
    scanning: L3('Lendo o cache do Steam…', 'Reading the Steam cache…', 'Leyendo la caché de Steam…'),
    ok: L3(`${fmt(st.sent || 0)} partidas enviadas`, `${fmt(st.sent || 0)} matches sent`, `${fmt(st.sent || 0)} partidas enviadas`),
    nosteam: L3('Não achei a pasta do Steam. Informe abaixo.', 'Couldn\'t find the Steam folder. Set it below.', 'No encontré la carpeta de Steam. Indícala abajo.'),
    error: L3('A Deadlock API não respondeu. Tentamos de novo em 30 min.', 'The Deadlock API didn\'t respond. We\'ll retry in 30 min.', 'La Deadlock API no respondió. Reintentamos en 30 min.'),
  }[st.state] ?? '';
  line.append(d, el('span', '', label));
  const sub = el('p', 'muted small', [st.lastRun ? L3('Última leitura: ', 'Last scan: ', 'Última lectura: ') + new Date(st.lastRun).toLocaleString(POMBO_LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '', st.state === 'ok' && st.lastNew != null ? L3(`${st.lastNew} novas`, `${st.lastNew} new`, `${st.lastNew} nuevas`) : ''].filter(Boolean).join(' · '));
  const how = el('p', 'safety', L3('O Companion lê só o cache de downloads do Steam (os endereços dos replays que o jogo já baixou) e manda o número de cada partida para a Deadlock API. Não lê a memória do jogo e não usa a sua sessão Steam.',
    'The Companion only reads Steam\'s download cache (the replay addresses the game already downloaded) and sends each match number to the Deadlock API. It never reads game memory or uses your Steam session.',
    'El Companion solo lee la caché de descargas de Steam (las direcciones de los replays que el juego ya descargó) y envía el número de cada partida a la Deadlock API. No lee la memoria del juego ni usa tu sesión de Steam.'));
  const row = el('div', 'actions');
  const now = el('button', 'btn primary', L3('Enviar agora', 'Upload now', 'Enviar ahora')); now.type = 'button';
  now.disabled = st.state === 'scanning';
  now.addEventListener('click', () => P.runSync());
  row.append(now, toggle(L3('Enviar sozinho', 'Upload automatically', 'Enviar automáticamente'), 'sync'));
  const path = el('label', 'path');
  const input = el('input'); input.type = 'text'; input.value = s.steamPath || st.steamPath || ''; input.placeholder = 'C:/Program Files (x86)/Steam';
  input.addEventListener('change', () => setSettings({ steamPath: input.value.trim() }));
  path.append(el('span', '', L3('Pasta do Steam', 'Steam folder', 'Carpeta de Steam')), input);
  box.replaceChildren(line, sub, row, path, how);
}
function renderAll() { renderStatus(); renderAccount(); renderMatches(); renderSync(); }

applyCopy();
setupWindowChrome({
  // sem o jogo aberto, fechar a janela encerra o app; com o jogo aberto, o app continua para a janela no jogo
  onClose: () => (P.state.gameRunning ? overwolf.windows.close(currentWindowId) : P.quitApp()),
});
const langSel = document.getElementById('lang');
langSel.value = POMBO_LANG;
langSel.setAttribute('aria-label', t('language'));
langSel.addEventListener('change', () => { localStorage.setItem('pombo.lang', langSel.value); location.reload(); });
if (window.overwolf) overwolf.settings.hotkeys.get(r => {
  const hk = r?.games?.[POMBO.GAME_ID]?.find(h => h.name === 'pombo_toggle') ?? r?.globals?.find(h => h.name === 'pombo_toggle');
  if (hk?.binding) document.getElementById('hotkey').textContent = hk.binding;
});
subscribe(type => { if (type === 'sync') renderSync(); else if (type !== 'clock') { renderStatus(); renderAccount(); renderMatches(); } });
renderAssist();
heroCatalog().then(h => { heroes = h; renderMatches(); }).catch(() => {});
renderAll();
