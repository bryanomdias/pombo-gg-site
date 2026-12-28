/* POMBO.GG Companion — janela de fundo.
 * Detecta o Deadlock, assina os eventos oficiais do Overwolf (GEP) e guarda o estado da partida.
 * Nada aqui lê a memória do jogo nem toca nos arquivos do Deadlock. */
'use strict';
const FEATURES = ['gep_internal', 'game_info', 'match_info'];
const STORE_MATCHES = 'pombo.matches';
const STORE_STEAM = 'pombo.steamId';

const state = {
  gameRunning: false,
  gep: 'idle',            // idle | connecting | ok | down
  phase: null,
  mode: null,
  steamId: localStorage.getItem(STORE_STEAM) || null,
  matchId: null,
  clock: null,
  inMatch: false,
  roster: {},             // chave roster_N -> jogador
  items: {},              // steam_id ou nome -> itens
  outcome: null,
  history: [],            // match_history do GEP
  alerts: [],             // compras relevantes dos inimigos nesta partida
  clockS: null,
  saved: loadMatches(),
};
const listeners = new Set();
function emit(type, payload) { for (const fn of [...listeners]) { try { fn(type, payload, state); } catch (e) { console.error(e); } } }

function loadMatches() {
  try { return JSON.parse(localStorage.getItem(STORE_MATCHES) || '[]'); } catch { return []; }
}
function storeMatches() {
  state.saved = state.saved.slice(0, 200);
  localStorage.setItem(STORE_MATCHES, JSON.stringify(state.saved));
}
function parse(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}
const truthy = v => v === true || v === 'true' || v === 1 || v === '1';

/* ---------- leitura dos dados do GEP ---------- */
function players() { return Object.values(state.roster).filter(p => p && (p.hero_id || p.player_name)); }
function localPlayer() { return players().find(p => truthy(p.is_local)) ?? players().find(p => state.steamId && String(p.steam_id) === String(state.steamId)) ?? null; }
function itemsOf(player) {
  if (!player) return [];
  return state.items[String(player.steam_id)] ?? state.items[player.player_name] ?? [];
}
function handleInfo(info) {
  const gi = info.game_info ?? {};
  if ('phase' in gi) {
    const before = state.phase;
    state.phase = gi.phase;
    if (gi.phase === 'GameInProgress' && !state.inMatch) startMatch();
    if (gi.phase === 'PostGame' && before !== 'PostGame') finishMatch('phase');
  }
  if ('game_mode' in gi) { state.mode = parse(gi.game_mode); if (state.inMatch) refreshOverlays(); }
  if ('steam_id' in gi && gi.steam_id) { state.steamId = String(gi.steam_id); localStorage.setItem(STORE_STEAM, state.steamId); }
  if ('match_history' in gi) { const h = parse(gi.match_history); if (Array.isArray(h)) state.history = h; }

  const mi = info.match_info ?? {};
  for (const [key, raw] of Object.entries(mi)) {
    const value = parse(raw);
    if (key.startsWith('roster')) {
      if (value && typeof value === 'object' && Object.keys(value).length) state.roster[key] = value;
      else delete state.roster[key];
    } else if (key.startsWith('items')) {
      if (value && typeof value === 'object') {
        const who = String(value.steam_id && value.steam_id !== '0' ? value.steam_id : value.player_name);
        const list = Array.isArray(value.items) ? value.items : [];
        checkEnemyItems(who, value.player_name, state.items[who], list);
        state.items[who] = list;
      }
    } else if (key === 'match_id' && value) {
      state.matchId = String(value);
    } else if (key === 'match_outcome') {
      state.outcome = value?.winning_team ?? null;
    }
  }
  emit('state');
}
function handleEvents(events) {
  for (const ev of events ?? []) {
    switch (ev.name) {
      case 'match_start': startMatch(); break;
      case 'match_end': finishMatch('event'); break;
      case 'match_clock': state.clock = ev.data; state.clockS = parseClock(ev.data); tickTimers(); emit('clock'); continue;
      case 'match_outcome': state.outcome = parse(ev.data)?.winning_team ?? state.outcome; break;
      default: break;
    }
    emit('event', ev);
  }
}
function startMatch() {
  state.inMatch = true;
  state.roster = {}; state.items = {}; state.outcome = null; state.clock = null; state.clockS = null;
  state.alerts = []; firedTimers.clear(); itemsPrimed = false;
  setTimeout(() => { itemsPrimed = true; }, 15000);   // ignora a carga inicial de itens ao entrar no meio da partida
  state.startedAt = Date.now();
  state.finished = false;
  emit('match-start');
  refreshOverlays();
  if (getSettings().autoPanel) windowCall('overlay', 'show');
}
// salva a partida uma vez só, mesmo que o fim chegue por mais de um caminho
function finishMatch(source) {
  if (!state.inMatch || state.finished) return;
  state.finished = true;
  setTimeout(() => {           // espera o match_outcome, que costuma chegar logo depois
    const me = localPlayer();
    const record = {
      match_id: state.matchId,
      hero_id: me ? Number(me.hero_id) || null : null,
      hero_name: me?.hero_name ?? null,
      kills: me ? Number(me.kills) || 0 : null,
      deaths: me ? Number(me.deaths) || 0 : null,
      assists: me ? Number(me.assist ?? me.assists) || 0 : null,
      souls: me ? Number(me.souls) || 0 : null,
      team: me?.team_name ?? null,
      result: state.outcome && me?.team_name ? (String(state.outcome).toUpperCase() === String(me.team_name).toUpperCase() ? 'win' : 'loss') : null,
      mode: state.mode,
      duration_s: state.startedAt ? Math.round((Date.now() - state.startedAt) / 1000) : null,
      ended_at: Date.now(),
      source,
    };
    if (record.match_id || record.hero_id) {
      state.saved = [record, ...state.saved.filter(m => !record.match_id || m.match_id !== record.match_id)];
      storeMatches();
      emit('match-saved', record);
    }
    state.inMatch = false;
    refreshOverlays();
    emit('state');
    setTimeout(() => runSync(accountIdFromSteam64(state.steamId), 'match'), 90e3);
  }, 2500);
}

/* ---------- alertas: itens relevantes dos inimigos ---------- */
let heroNames = new Map();
heroCatalog().then(m => { heroNames = m; }).catch(() => {});
let itemsPrimed = false;
function heroLabel(p) {
  const h = heroNames.get(Number(p?.hero_id));
  if (h?.name) return h.name;
  const n = String(p?.hero_name ?? '');
  return n ? n.charAt(0) + n.slice(1).toLowerCase() : '';
}
function checkEnemyItems(who, playerName, before, after) {
  const me = localPlayer();
  const player = players().find(p => String(p.steam_id) === who || p.player_name === playerName);
  if (!me || !player || !player.team_name || player.team_name === me.team_name) return;
  if (!itemsPrimed || !before) return;            // primeira leitura: só registra
  const had = new Set(before.map(i => i.class_name));
  for (const item of after) {
    if (had.has(item.class_name)) continue;
    const rule = alertFor(item);
    if (!rule) continue;
    const alert = { at: Date.now(), clock: state.clock, hero_id: Number(player.hero_id) || null, hero: heroLabel(player), item, tip: rule.tip() };
    state.alerts = [alert, ...state.alerts].slice(0, 12);
    emit('enemy-item', alert);
  }
}

/* ---------- timers: avisos falados 30 s antes e na hora ---------- */
const firedTimers = new Set();
function tickTimers() {
  const now = state.clockS;
  if (now == null || /street/i.test(state.mode?.game_mode ?? '')) return;
  const s = getSettings();
  // inclui o que acabou de nascer (left 0 a -4) para o aviso "disponível"
  for (const tm of upcomingTimers(Math.max(0, now - 4), TIMER_WARN_S + 6)) {
    if (!tm.voice) continue;
    const left = tm.at - now;
    for (const cue of TIMER_CUES) {
      const key = tm.id + ':' + tm.at + ':' + cue.kind;
      if (firedTimers.has(key) || left > cue.at || left <= cue.at - 5) continue;
      firedTimers.add(key);
      // ao entrar no meio da partida, não dispara avisos que já passaram
      TIMER_CUES.filter(c => c.at > cue.at).forEach(c => firedTimers.add(tm.id + ':' + tm.at + ':' + c.kind));
      if (s.voiceTimers && cueEnabled(tm.id, cue.kind) && !playCue(tm, cue.kind)) {
        const n = tm.name();
        const text = { '30': L3(`${n} em 30 segundos`, `${n} in 30 seconds`, `${n} en 30 segundos`), '10': L3(`${n} em 10 segundos`, `${n} in 10 seconds`, `${n} en 10 segundos`), now: L3(`${n} disponível`, `${n} available`, `${n} disponible`) }[cue.kind];
        if (cue.kind !== '10' || !tm.noClip) speak(text);
      }
      emit('timer', { ...tm, kind: cue.kind });
    }
  }
}

/* ---------- GEP ---------- */
let gepTries = 0;
function setFeatures() {
  state.gep = 'connecting'; emit('state');
  overwolf.games.events.setRequiredFeatures(FEATURES, res => {
    if (res.success) {
      state.gep = 'ok'; gepTries = 0; emit('state');
      overwolf.games.events.getInfo(r => { if (r?.res) handleInfo(r.res); });
      return;
    }
    gepTries += 1;
    if (gepTries < 12 && state.gameRunning) setTimeout(setFeatures, 3000);
    else { state.gep = 'down'; emit('state'); }
  });
}
overwolf.games.events.onInfoUpdates2.addListener(e => { if (e?.info) handleInfo(e.info); });
overwolf.games.events.onNewEvents.addListener(e => handleEvents(e?.events));
overwolf.games.events.onError.addListener(e => console.warn('GEP error', e));

/* ---------- janelas ---------- */
function windowCall(name, action) {
  return new Promise(resolve => overwolf.windows.obtainDeclaredWindow(name, r => {
    if (!r?.success) return resolve(null);
    const done = () => resolve(r.window);
    if (action === 'show') overwolf.windows.restore(r.window.id, done);
    else if (action === 'hide') overwolf.windows.hide(r.window.id, done);
    else if (action === 'close') overwolf.windows.close(r.window.id, done);
    else done();
  }));
}
function windowVisible(name) {
  return new Promise(resolve => overwolf.windows.getWindowState(name, s => resolve(s?.window_state_ex === 'normal' || s?.window_state === 'normal')));
}
async function toggleOverlay() {
  if (await windowVisible('overlay')) windowCall('overlay', 'hide');
  else windowCall('overlay', 'show');
}

/* timers e alertas: janelas transparentes que não recebem cliques, presas a uma posição da tela do jogo.
 * No modo "posicionar" elas passam a receber o mouse e podem ser arrastadas. */
let gameSize = null;
let editMode = false;
const PASS = () => overwolf.windows.enums?.WindowStyle?.InputPassThrough ?? 'InputPassThrough';
function overlaySize(name) {
  const s = getSettings();
  if (name === 'timers') return OVERLAY_SIZES.timers[timersLayout(s)];
  return OVERLAY_SIZES.alerts;
}
function overlaySpot(name, sz) {
  const s = getSettings();
  const W = gameSize?.w, H = gameSize?.h;
  if (!W || !H) return null;
  const custom = name === 'timers' ? s.timersCustom : s.alertsCustom;
  if (custom && (name === 'timers' ? s.timersPos : s.alertsPos) === 'custom') return { left: custom.x * W, top: custom.y * H };
  const table = name === 'timers' ? TIMER_POSITIONS : ALERT_POSITIONS;
  const preset = table[name === 'timers' ? s.timersPos : s.alertsPos] ?? Object.values(table)[0];
  return preset.place(W, H, sz);
}
async function placeOverlay(name) {
  const win = await windowCall(name, 'show');
  if (!win) return;
  if (name === 'minimap') {
    const r = minimapRect();
    if (!r) return;
    overwolf.windows.changeSize({ window_id: win.id, width: Math.round(r.width), height: Math.round(r.height), auto_dpi_resize: false }, () => {});
    overwolf.windows.changePosition(win.id, Math.max(0, Math.round(r.left)), Math.max(0, Math.round(r.top)));
    setPassThrough(win.id, !editMode);
    return;
  }
  const sz = overlaySize(name);
  overwolf.windows.changeSize({ window_id: win.id, width: sz.w, height: sz.h, auto_dpi_resize: false }, () => {});
  const spot = overlaySpot(name, sz);
  if (spot) overwolf.windows.changePosition(win.id, Math.max(0, Math.round(spot.left)), Math.max(0, Math.round(spot.top)));
  setPassThrough(win.id, !editMode);
}
function minimapRect() {
  const W = gameSize?.w, H = gameSize?.h;
  if (!W || !H) return null;
  const r = getSettings().mapRect;
  return r ? { left: r.x * W, top: r.y * H, width: r.w * W, height: r.h * H } : MINIMAP_DEFAULT(W, H);
}
function setPassThrough(id, on) {
  try {
    if (on) overwolf.windows.setWindowStyle(id, PASS(), () => {});
    else overwolf.windows.removeWindowStyle(id, PASS(), () => {});
  } catch (e) { console.warn('window style', e); }
}
function timersLayout(s = getSettings()) {
  return s.timersPos === 'custom' ? (s.timersCustom?.layout ?? 'v') : (TIMER_POSITIONS[s.timersPos]?.layout ?? 'v');
}
const isStreetBrawl = () => /street/i.test(state.mode?.game_mode ?? '');
// mostra ou esconde timers e alertas conforme a partida e as configurações
function refreshOverlays() {
  const s = getSettings();
  const live = state.gameRunning && (state.inMatch || editMode);
  if (live && s.timers && !isStreetBrawl()) placeOverlay('timers'); else windowCall('timers', 'hide');
  if (live && s.alerts) placeOverlay('alerts'); else windowCall('alerts', 'hide');
  if (live && s.mapTimers && !isStreetBrawl()) placeOverlay('minimap'); else windowCall('minimap', 'hide');
}
function setEditMode(on) {
  editMode = !!on;
  emit('edit', editMode);
  refreshOverlays();
}
// a janela arrastada informa onde parou; guardamos em fração da tela
function saveOverlaySpot(name, left, top, width, height) {
  if (!gameSize?.w) return;
  if (name === 'minimap') {
    setSettings({ mapRect: { x: left / gameSize.w, y: top / gameSize.h, w: width / gameSize.w, h: height / gameSize.h } });
    return;
  }
  const pos = { x: Math.max(0, left) / gameSize.w, y: Math.max(0, top) / gameSize.h };
  if (name === 'timers') {
    const s = getSettings();
    const layout = s.timersPos === 'custom' ? (s.timersCustom?.layout ?? 'v') : (TIMER_POSITIONS[s.timersPos]?.layout ?? 'v');
    setSettings({ timersPos: 'custom', timersCustom: { ...pos, layout } });
  } else setSettings({ alertsPos: 'custom', alertsCustom: pos });
  emit('state');
}
function openDesktop() { return windowCall('desktop', 'show'); }
function quitApp() {
  for (const w of ['timers', 'alerts', 'minimap', 'overlay', 'desktop']) windowCall(w, 'close');
  overwolf.windows.getCurrentWindow(r => overwolf.windows.close(r.window.id));
}

/* ---------- detecção do jogo ---------- */
const isDeadlock = info => info && Math.floor(Number(info.id) / 10) === POMBO.GAME_ID;
function onGame(info) {
  if (isDeadlock(info)) {
    rememberGamePath(info);
    const w = info.logicalWidth || info.width, h = info.logicalHeight || info.height;
    if (w && h) gameSize = { w, h };
  }
  const running = !!(isDeadlock(info) && info.isRunning);
  if (running === state.gameRunning) return;
  state.gameRunning = running;
  if (running) { gepTries = 0; setFeatures(); }
  else {
    state.gep = 'idle'; state.inMatch = false; editMode = false;
    for (const w of ['overlay', 'timers', 'alerts', 'minimap']) windowCall(w, 'close');
    setTimeout(() => runSync(accountIdFromSteam64(state.steamId), 'closed'), 30e3);
  }
  emit('state');
}
overwolf.games.onGameInfoUpdated.addListener(e => {
  if (e?.resolutionChanged && isDeadlock(e.gameInfo)) {
    gameSize = { w: e.gameInfo.logicalWidth || e.gameInfo.width, h: e.gameInfo.logicalHeight || e.gameInfo.height };
    refreshOverlays();
  }
  if (e?.gameInfo && (e.runningChanged || e.gameChanged)) onGame(e.gameInfo);
});
overwolf.settings.hotkeys.onPressed.addListener(e => { if (e.name === 'pombo_toggle') toggleOverlay(); });

// Aberto pela pessoa (não pelo jogo): mostra a janela do desktop.
function launchedByGame() { return /gamelaunchevent/i.test(location.search); }
overwolf.extensions.onAppLaunchTriggered.addListener(e => { if (!/gamelaunchevent/i.test(e?.origin ?? '')) openDesktop(); });
overwolf.games.getRunningGameInfo(info => {
  onGame(info);
  if (!launchedByGame() && !state.gameRunning) openDesktop();
});

/* API usada pelas outras janelas via overwolf.windows.getMainWindow() */
window.pombo = {
  state,
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  localPlayer, players, itemsOf,
  toggleOverlay, openDesktop, quitApp,
  hideOverlay: () => windowCall('overlay', 'hide'),
  clearMatches() { state.saved = []; storeMatches(); emit('state'); },
  sync, runSync: () => runSync(accountIdFromSteam64(state.steamId), 'manual'),
  refreshOverlays, setEditMode, saveOverlaySpot, timersLayout,
  get editMode() { return editMode; },
  testVoice() {
    const buffs = MAP_TIMERS.find(x => x.id === 'buffs');
    return playCue(buffs, '30', { force: true }) || speak(L3('Buffs das pontes em 30 segundos', 'Bridge buffs in 30 seconds', 'Buffs de los puentes en 30 segundos'), { force: true });
  },
};
sync.onChange = () => emit('sync');
// qualquer mudança de configuração (feita em outra janela) reposiciona os overlays
onSettings(() => { if (state.gameRunning) refreshOverlays(); emit('settings'); });
// envio das partidas: ao abrir o app e a cada 30 minutos
setTimeout(() => runSync(accountIdFromSteam64(state.steamId), 'start'), 20e3);
setInterval(() => runSync(accountIdFromSteam64(state.steamId), 'interval'), 30 * 60e3);
