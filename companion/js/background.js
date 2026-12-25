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
  if ('game_mode' in gi) state.mode = parse(gi.game_mode);
  if ('steam_id' in gi && gi.steam_id) { state.steamId = String(gi.steam_id); localStorage.setItem(STORE_STEAM, state.steamId); }
  if ('match_history' in gi) { const h = parse(gi.match_history); if (Array.isArray(h)) state.history = h; }

  const mi = info.match_info ?? {};
  for (const [key, raw] of Object.entries(mi)) {
    const value = parse(raw);
    if (key.startsWith('roster')) {
      if (value && typeof value === 'object' && Object.keys(value).length) state.roster[key] = value;
      else delete state.roster[key];
    } else if (key.startsWith('items')) {
      if (value && typeof value === 'object') state.items[String(value.steam_id && value.steam_id !== '0' ? value.steam_id : value.player_name)] = Array.isArray(value.items) ? value.items : [];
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
      case 'match_clock': state.clock = ev.data; emit('clock'); continue;
      case 'match_outcome': state.outcome = parse(ev.data)?.winning_team ?? state.outcome; break;
      default: break;
    }
    emit('event', ev);
  }
}
function startMatch() {
  state.inMatch = true;
  state.roster = {}; state.items = {}; state.outcome = null; state.clock = null;
  state.startedAt = Date.now();
  state.finished = false;
  emit('match-start');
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
    emit('state');
  }, 2500);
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
    if (!r.success) return resolve(null);
    if (action === 'show') overwolf.windows.restore(r.window.id, () => resolve(r.window));
    else if (action === 'hide') overwolf.windows.hide(r.window.id, () => resolve(r.window));
    else if (action === 'close') overwolf.windows.close(r.window.id, () => resolve(r.window));
    else resolve(r.window);
  }));
}
async function toggleOverlay() {
  const w = await windowCall('overlay');
  if (!w) return;
  overwolf.windows.getWindowState(w.id, s => {
    if (s.window_state_ex === 'normal' || s.window_state === 'normal') windowCall('overlay', 'hide');
    else windowCall('overlay', 'show');
  });
}
function openDesktop() { return windowCall('desktop', 'show'); }
function quitApp() { windowCall('overlay', 'close'); windowCall('desktop', 'close'); overwolf.windows.getCurrentWindow(r => overwolf.windows.close(r.window.id)); }

/* ---------- detecção do jogo ---------- */
const isDeadlock = info => info && Math.floor(Number(info.id) / 10) === POMBO.GAME_ID;
function onGame(info) {
  const running = !!(isDeadlock(info) && info.isRunning);
  if (running === state.gameRunning) return;
  state.gameRunning = running;
  if (running) { setFeatures(); windowCall('overlay', 'show'); }
  else { state.gep = 'idle'; state.inMatch = false; windowCall('overlay', 'close'); }
  emit('state');
}
overwolf.games.onGameInfoUpdated.addListener(e => {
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
};
