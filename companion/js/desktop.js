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
  const s = P.state, S = getSettings();
  const out = [];
  const hero = el('section', 'hero');
  const title = s.gameRunning ? (s.inMatch ? L3('Partida em andamento', 'Match in progress', 'Partida en curso') : L3('Deadlock aberto', 'Deadlock is open', 'Deadlock abierto')) : L3('Abra o Deadlock para começar', 'Open Deadlock to get started', 'Abre Deadlock para empezar');
  hero.append(el('h1', '', title));
  hero.append(el('p', '', s.gameRunning
    ? L3('Aperte Alt+P no jogo para abrir o seu guia e os itens contra o time inimigo.', 'Press Alt+P in game to open your guide and the items against the enemy team.', 'Pulsa Alt+P en el juego para abrir tu guía y los objetos contra el equipo enemigo.')
    : L3('O Companion abre sozinho junto com o jogo. Os timers e os alertas aparecem quando a partida começa.', 'The Companion opens with the game. Timers and alerts show up when the match starts.', 'El Companion se abre con el juego. Los timers y las alertas aparecen cuando empieza la partida.')));
  const chips = el('div', 'chips');
  chips.append(chip(s.gameRunning, false, s.gameRunning ? L3('Deadlock aberto', 'Deadlock open', 'Deadlock abierto') : L3('Deadlock fechado', 'Deadlock closed', 'Deadlock cerrado')));
  if (s.gameRunning) chips.append(chip(s.gep === 'ok', s.gep === 'down', s.gep === 'ok' ? L3('Eventos do jogo ok', 'Game events ok', 'Eventos del juego ok') : s.gep === 'down' ? L3('Eventos fora do ar', 'Game events down', 'Eventos caídos') : L3('Conectando…', 'Connecting…', 'Conectando…')));
  const st = P.sync.status;
  chips.append(chip(st.state === 'ok', st.state === 'error' || st.state === 'nosteam', st.state === 'ok' ? L3(`${fmt(st.sent || 0)} partidas enviadas`, `${fmt(st.sent || 0)} matches sent`, `${fmt(st.sent || 0)} partidas enviadas`) : L3('Envio das partidas', 'Match upload', 'Envío de partidas')));
  hero.append(chips);
  out.push(hero);

  const grid = el('div', 'grid-2');
  // o que está ligado durante a partida
  const live = card(L3('Durante a partida', 'During the match', 'Durante la partida'), L3('Ligue só o que você quer ver. Os detalhes de cada um ficam nas outras abas.', 'Turn on only what you want to see. Details for each live in the other tabs.', 'Activa solo lo que quieres ver. Los detalles están en las otras pestañas.'));
  live.append(
    switchRow(L3('Timers na tela', 'On-screen timers', 'Timers en pantalla'), (TIMER_POSITIONS[S.timersPos]?.label() ?? L3('Posição personalizada', 'Custom position', 'Posición personalizada')), 'timers', { onChange: rerender }),
    switchRow(L3('Avisos de voz', 'Voice alerts', 'Avisos de voz'), L3('Os nascimentos do mapa, falados', 'Map spawns, spoken', 'Apariciones del mapa, habladas'), 'voice'),
    switchRow(L3('Compras dos inimigos', 'Enemy purchases', 'Compras enemigas'), L3('Aviso na tela quando compram um item que muda a luta', 'On-screen alert when they buy a fight-changing item', 'Aviso en pantalla cuando compran un objeto clave'), 'alerts'),
    switchRow('Build Assistant', L3('O próximo item do seu guia no painel Alt+P', 'Your guide\'s next item in the Alt+P panel', 'El siguiente objeto de tu guía en el panel Alt+P'), 'buildAssistant'));
  // conta
  const acc = card(L3('Sua conta', 'Your account', 'Tu cuenta'));
  accountInto(acc);
  grid.append(live, acc);
  out.push(grid);
  const last = s.saved[0];
  if (last) { const c = card(L3('Última partida', 'Last match', 'Última partida')); c.append(matchRow(last)); out.push(c); }
  return out;
}
async function loadProfile(accountId) {
  try {
    const list = await apiJson('/players/steam?account_ids=' + accountId, { ttl: 24 * 3600e3 });
    profile = Array.isArray(list) ? list[0] ?? null : null;
    if (profile) rerender();
  } catch { /* sem perfil: mostramos só o número */ }
}
function accountInto(c) {
  const accountId = accountIdFromSteam64(P.state.steamId);
  if (!accountId) { c.append(el('p', 'muted', L3('Abra o Deadlock uma vez para o Companion reconhecer a sua conta Steam.', 'Open Deadlock once so the Companion can recognize your Steam account.', 'Abre Deadlock una vez para que el Companion reconozca tu cuenta de Steam.'))); return; }
  if (profile === null) { profile = false; loadProfile(accountId); }
  const head = el('div', 'account');
  head.append(img([profile?.avatarfull, profile?.avatarmedium, profile?.avatar], 'avatar'));
  const who = el('div');
  who.append(el('strong', '', profile?.personaname || 'Steam ' + accountId), el('span', '', 'ID ' + accountId));
  head.append(who);
  const actions = el('div', 'actions');
  actions.append(button(L3('Abrir meu Tracker', 'Open my Tracker', 'Abrir mi Tracker'), 'primary', () => openExternal(POMBO.SITE + '/#tracker/' + accountId)),
    button('POMBO.GG', 'ghost', () => openExternal(POMBO.SITE + '/')));
  c.append(head, actions);
}

/* ---------- Timers e voz ---------- */
function pageTimers() {
  const S = getSettings();
  const out = [];
  const screen = card(L3('Timers na tela', 'On-screen timers', 'Timers en pantalla'), L3('Os próximos nascimentos do mapa, contados pelo relógio da partida. Não aparecem no Street Brawl.', 'The next map spawns, counted from the match clock. Hidden in Street Brawl.', 'Las próximas apariciones del mapa, según el reloj de la partida. No aparecen en Street Brawl.'));
  screen.append(switchRow(L3('Mostrar timers', 'Show timers', 'Mostrar timers'), null, 'timers', { onChange: rerender }));
  const opts = Object.entries(TIMER_POSITIONS).map(([k, v]) => [k, v.label()]);
  if (S.timersPos === 'custom') opts.push(['custom', L3('Personalizado', 'Custom', 'Personalizado')]);
  screen.append(el('p', 'label', L3('Posição', 'Position', 'Posición')), segmented(opts, S.timersPos, v => { setSettings({ timersPos: v }); rerender(); }, L3('Posição dos timers', 'Timer position', 'Posición de los timers')));
  screen.append(placeHint());
  out.push(screen);

  const voice = card(L3('Avisos de voz', 'Voice alerts', 'Avisos de voz'), L3('Escolha o que tocar e quando. Os áudios estão em português e inglês; em espanhol, e para a urna, usamos a voz do sistema.', 'Pick what plays and when. Clips are in Portuguese and English; Spanish and the urn use the system voice.', 'Elige qué suena y cuándo. Los audios están en portugués e inglés; en español, y para la urna, se usa la voz del sistema.'));
  voice.append(switchRow(L3('Avisos de voz ligados', 'Voice alerts on', 'Avisos de voz activados'), null, 'voice', { onChange: rerender }));
  const table = el('table', 'cues');
  const head = el('tr');
  head.append(el('th', '', L3('Timer', 'Timer', 'Timer')), el('th', '', L3('Nasce', 'Spawns', 'Aparece')), ...['30 s', '10 s', L3('Na hora', 'On spawn', 'Al aparecer')].map(x => el('th', 'c', x)));
  const thead = el('thead'); thead.append(head);
  const tbody = el('tbody');
  for (const tm of MAP_TIMERS) {
    const tr = el('tr');
    const when = fmtClock(tm.first) + (tm.every ? L3(', a cada ', ', every ', ', cada ') + fmtClock(tm.every) : '') + (tm.approx ? ' ~' : '');
    tr.append(el('td', 'name', tm.name()), el('td', 'when num', when));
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
  const test = button(L3('Ouvir um exemplo', 'Play a sample', 'Escuchar un ejemplo'), 'ghost', () => P.testVoice());
  const row = el('div', 'row-end'); row.append(vol, test);
  voice.append(table, row);
  voice.append(el('p', 'note', L3('O relógio vem do jogo. Acampamentos e caixas renascem a partir de quando alguém os limpa, e o jogo não informa isso; por isso só os primeiros nascimentos e os eventos de intervalo fixo são contados.', 'The clock comes from the game. Camps and crates respawn from when someone clears them, which the game doesn\'t report, so only first spawns and fixed-interval events are counted.', 'El reloj viene del juego. Los campamentos y cajas reaparecen desde que alguien los limpia, y el juego no lo informa; por eso solo se cuentan las primeras apariciones y los eventos de intervalo fijo.')));
  out.push(voice);
  return out;
}
function placeHint() {
  const box = el('div', 'place');
  const on = P.state.gameRunning;
  box.append(el('p', '', on
    ? L3('Para colocar em outro lugar, ligue o modo posicionar e arraste os timers e os alertas na tela do jogo. Também dá para fazer isso pelo painel Alt+P.', 'To move them elsewhere, turn on positioning and drag the timers and alerts on the game screen. You can also do this from the Alt+P panel.', 'Para moverlos, activa el modo posicionar y arrastra los timers y alertas en la pantalla del juego. También desde el panel Alt+P.')
    : L3('Com o Deadlock aberto, dá para arrastar os timers e os alertas para qualquer lugar da tela.', 'With Deadlock open, you can drag timers and alerts anywhere on screen.', 'Con Deadlock abierto, puedes arrastrar los timers y alertas a cualquier lugar.')));
  if (on) box.append(button(P.editMode ? L3('Concluir posição', 'Done', 'Terminar') : L3('Posicionar na tela do jogo', 'Position on game screen', 'Posicionar en el juego'), P.editMode ? 'primary' : 'ghost', () => { P.setEditMode(!P.editMode); rerender(); }));
  return box;
}

/* ---------- Itens ---------- */
function pageItems() {
  const S = getSettings();
  const out = [];
  const panel = card(L3('Painel Alt+P', 'Alt+P panel', 'Panel Alt+P'), L3('Abre por cima do jogo e mostra o seu herói, o seu guia e o time inimigo.', 'Opens over the game with your hero, your guide and the enemy team.', 'Se abre sobre el juego con tu héroe, tu guía y el equipo enemigo.'));
  panel.append(
    switchRow('Build Assistant', L3('Descobre o guia que você está seguindo pelos itens que comprou e mostra o próximo. Dá para trocar, fixar ou colar o ID do guia no próprio painel.', 'Detects the guide you\'re following from your buys and shows the next item. You can switch, pin or paste a guide ID in the panel.', 'Detecta la guía que sigues por tus compras y muestra el siguiente objeto. Puedes cambiar, fijar o pegar el ID en el panel.'), 'buildAssistant'),
    switchRow(L3('Itens contra esse time', 'Items against this team', 'Objetos contra este equipo'), L3('Os itens que mais aumentam a vitória do seu herói contra os heróis do outro time (últimos 30 dias).', 'Items that raise your hero\'s win rate the most against the other team\'s heroes (last 30 days).', 'Los objetos que más suben la victoria de tu héroe contra el otro equipo (últimos 30 días).'), 'counterItems'),
    switchRow(L3('Abrir o painel no início da partida', 'Open the panel when the match starts', 'Abrir el panel al empezar la partida'), L3('Desligado, ele só abre com Alt+P.', 'When off, it only opens with Alt+P.', 'Desactivado, solo se abre con Alt+P.'), 'autoPanel'));
  const pins = Object.keys(localStorage).filter(k => k.startsWith('pombo.guide.'));
  if (pins.length) {
    panel.append(el('p', 'label', L3('Guias fixados', 'Pinned guides', 'Guías fijadas')));
    const list = el('div', 'pins');
    for (const k of pins) {
      const heroId = Number(k.slice('pombo.guide.'.length));
      const row = el('div', 'pin');
      row.append(heroBadge(heroes.get(heroId), ''), el('strong', '', heroes.get(heroId)?.name ?? '#' + heroId), el('span', 'num', '#' + localStorage.getItem(k)));
      row.append(button(L3('Soltar', 'Unpin', 'Soltar'), 'ghost small', () => { localStorage.removeItem(k); rerender(); }));
      list.append(row);
    }
    panel.append(list);
  }
  out.push(panel);

  const alerts = card(L3('Compras dos inimigos', 'Enemy purchases', 'Compras enemigas'), L3('Um aviso aparece por 12 segundos quando alguém do outro time compra um destes itens. São informações que o placar do jogo já mostra.', 'An alert shows for 12 seconds when someone on the other team buys one of these items. The in-game scoreboard already shows this.', 'Aparece un aviso por 12 segundos cuando alguien del otro equipo compra uno de estos objetos. El marcador del juego ya lo muestra.'));
  alerts.append(switchRow(L3('Mostrar alertas', 'Show alerts', 'Mostrar alertas'), null, 'alerts', { onChange: rerender }));
  const opts = Object.entries(ALERT_POSITIONS).map(([k, v]) => [k, v.label()]);
  if (S.alertsPos === 'custom') opts.push(['custom', L3('Personalizado', 'Custom', 'Personalizado')]);
  alerts.append(el('p', 'label', L3('Posição', 'Position', 'Posición')), segmented(opts, S.alertsPos, v => { setSettings({ alertsPos: v }); rerender(); }, L3('Posição dos alertas', 'Alert position', 'Posición de las alertas')));
  alerts.append(el('p', 'label', L3('Avisar quando comprarem', 'Alert when they buy', 'Avisar cuando compren')));
  const grid = el('div', 'item-checks');
  const off = S.alertItems ?? {};
  for (const r of ALERT_ITEMS) {
    const row = el('label', 'item-check');
    const cb = el('input', 'check'); cb.type = 'checkbox'; cb.checked = off[r.id] !== false; cb.disabled = !S.alerts;
    cb.addEventListener('change', () => setSettings({ alertItems: { ...(getSettings().alertItems ?? {}), [r.id]: cb.checked } }));
    const txt = el('span'); txt.append(el('strong', '', r.name), el('span', '', r.tip()));
    row.append(cb, txt);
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
  who.append(el('strong', '', h?.name ?? m.hero_name ?? '—'), el('span', '', [modeLabel(m.mode), when, m.duration_s ? fmtClock(m.duration_s) : ''].filter(Boolean).join(' · ')));
  const kda = el('div', 'kda');
  if (m.kills != null) { kda.append(el('b', 'num', `${m.kills} / ${m.deaths} / ${m.assists}`), el('span', '', 'KDA')); }
  const res = el('div', 'res');
  res.append(el('strong', m.result === 'win' ? 'result-win' : m.result === 'loss' ? 'result-loss' : 'muted', m.result === 'win' ? t('win') : m.result === 'loss' ? t('loss') : t('unknownResult')));
  if (m.match_id) {
    const accountId = accountIdFromSteam64(P.state.steamId);
    const a = el('button', 'link', L3('Ver no POMBO.GG', 'View on POMBO.GG', 'Ver en POMBO.GG')); a.type = 'button';
    a.addEventListener('click', () => openExternal(POMBO.SITE + '/#partida/' + m.match_id + (accountId ? '?de=' + accountId : '')));
    res.append(a);
  }
  row.append(who, kda, res);
  return row;
}
function pageMatches() {
  const out = [];
  const st = P.sync.status, S = getSettings();
  const up = card(L3('Envio das partidas', 'Match upload', 'Envío de partidas'), L3('Manda as suas partidas para a Deadlock API, para elas aparecerem no POMBO.GG. O Companion lê só o cache de downloads do Steam; não lê a memória do jogo e não usa a sua sessão Steam.', 'Sends your matches to the Deadlock API so they show up on POMBO.GG. The Companion only reads Steam\'s download cache; it never reads game memory or uses your Steam session.', 'Envía tus partidas a la Deadlock API para que aparezcan en POMBO.GG. El Companion solo lee la caché de descargas de Steam; no lee la memoria del juego ni usa tu sesión de Steam.'));
  const label = {
    idle: L3('Esperando a primeira leitura', 'Waiting for the first scan', 'Esperando la primera lectura'),
    scanning: L3('Lendo o cache do Steam…', 'Reading the Steam cache…', 'Leyendo la caché de Steam…'),
    ok: L3(`${fmt(st.sent || 0)} partidas enviadas`, `${fmt(st.sent || 0)} matches sent`, `${fmt(st.sent || 0)} partidas enviadas`),
    nosteam: L3('Não achamos a pasta do Steam. Informe abaixo.', 'Couldn\'t find the Steam folder. Set it below.', 'No encontramos la carpeta de Steam. Indícala abajo.'),
    error: L3('A Deadlock API não respondeu. Tentamos de novo em 30 minutos.', 'The Deadlock API didn\'t respond. We\'ll retry in 30 minutes.', 'La Deadlock API no respondió. Reintentamos en 30 minutos.'),
  }[st.state] ?? '';
  const status = el('div', 'sync-status');
  status.append(chip(st.state === 'ok', st.state === 'error' || st.state === 'nosteam', label));
  if (st.lastRun) status.append(el('span', 'muted', L3('Última leitura ', 'Last scan ', 'Última lectura ') + new Date(st.lastRun).toLocaleString(POMBO_LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + (st.state === 'ok' && st.lastNew != null ? ' · ' + L3(`${st.lastNew} novas`, `${st.lastNew} new`, `${st.lastNew} nuevas`) : '')));
  const now = button(L3('Enviar agora', 'Upload now', 'Enviar ahora'), 'primary', () => P.runSync()); now.disabled = st.state === 'scanning';
  status.append(now);
  up.append(status, switchRow(L3('Enviar sozinho', 'Upload automatically', 'Enviar automáticamente'), L3('Ao abrir o app, depois de cada partida e a cada 30 minutos.', 'On app start, after each match and every 30 minutes.', 'Al abrir la app, después de cada partida y cada 30 minutos.'), 'sync'));
  out.push(up);
  const list = card(L3('Partidas salvas', 'Saved matches', 'Partidas guardadas'), L3('Guardadas neste computador quando a partida termina.', 'Saved on this computer when a match ends.', 'Guardadas en este equipo cuando termina la partida.'));
  const saved = P.state.saved;
  if (!saved.length) list.append(el('p', 'empty', L3('Suas partidas aparecem aqui assim que terminarem.', 'Your matches show up here as soon as they end.', 'Tus partidas aparecen aquí en cuanto terminan.')));
  else { const box = el('div', 'matches'); box.append(...saved.slice(0, 40).map(matchRow)); list.append(box); }
  out.push(list);
  return out;
}

/* ---------- Configurações ---------- */
function pageSettings() {
  const S = getSettings(), st = P.sync.status;
  const out = [];
  const general = card(L3('Geral', 'General', 'General'));
  const lang = el('select'); lang.setAttribute('aria-label', L3('Idioma', 'Language', 'Idioma'));
  for (const [v, n] of [['pt', 'Português (Brasil)'], ['en', 'English'], ['es', 'Español']]) { const o = el('option', '', n); o.value = v; lang.append(o); }
  lang.value = POMBO_LANG;
  lang.addEventListener('change', () => { localStorage.setItem('pombo.lang', lang.value); location.reload(); });
  general.append(fieldRow(L3('Idioma', 'Language', 'Idioma'), L3('Também muda a voz dos avisos.', 'Also changes the alert voice.', 'También cambia la voz de los avisos.'), lang));
  const kbd = el('kbd', '', hotkeyText);
  general.append(fieldRow(L3('Abrir e fechar o painel no jogo', 'Open and close the in-game panel', 'Abrir y cerrar el panel en el juego'), L3('Dá para trocar em Overwolf → Configurações → Atalhos.', 'Change it in Overwolf → Settings → Hotkeys.', 'Cámbialo en Overwolf → Configuración → Atajos.'), kbd));
  const path = el('input', 'text'); path.type = 'text'; path.value = S.steamPath || st.steamPath || ''; path.placeholder = 'C:/Program Files (x86)/Steam';
  path.addEventListener('change', () => setSettings({ steamPath: path.value.trim() }));
  general.append(fieldRow(L3('Pasta do Steam', 'Steam folder', 'Carpeta de Steam'), L3('Só precisa mudar se o envio das partidas não achar o Steam.', 'Only change this if match upload can\'t find Steam.', 'Solo cámbiala si el envío no encuentra Steam.'), path));
  out.push(general);
  const about = card(L3('Sobre', 'About', 'Acerca de'));
  about.append(el('p', 'note', L3('O Companion usa só os eventos oficiais do Overwolf, dados públicos da Deadlock API e o cache de downloads do Steam. Não lê a memória do jogo, não abre o processo do Deadlock, não usa a sua sessão Steam e não altera arquivos.', 'The Companion only uses official Overwolf game events, public Deadlock API data and Steam\'s download cache. It never reads game memory, opens the Deadlock process, uses your Steam session or changes files.', 'El Companion solo usa los eventos oficiales de Overwolf, datos públicos de la Deadlock API y la caché de descargas de Steam. No lee la memoria del juego, no abre el proceso de Deadlock, no usa tu sesión de Steam ni modifica archivos.')));
  const row = el('div', 'actions');
  row.append(button(L3('Abrir o POMBO.GG', 'Open POMBO.GG', 'Abrir POMBO.GG'), 'ghost', () => openExternal(POMBO.SITE + '/')));
  about.append(row, el('p', 'version num', 'v' + appVersion));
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
