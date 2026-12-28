// Worker do POMBO.GG.
// 1. /api/steam-verify: confere com a Steam se o retorno do login é verdadeiro.
// 2. /api/d/*: repassa as consultas para a Deadlock API e guarda as respostas no cache do Cloudflare,
//    para que só o primeiro visitante espere; os outros recebem na hora.
// 3. /api/font/*: entrega a fonte dos números (a wiki bloqueia o uso direto por outros sites).
// 4. Páginas com endereço próprio (/herois/lash, /tracker, /en/herois...): entrega o site com
//    título, descrição e prévia de link próprios, para o Google e para links no Discord/WhatsApp.
// 5. /sitemap.xml: lista as páginas para o Google.
const STEAM = 'https://steamcommunity.com/openid/login';
const API = 'https://api.deadlock-api.com';
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function verify(request) {
  const params = new URLSearchParams(await request.text());
  const claimed = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(params.get('openid.claimed_id') || '');
  if (!claimed || params.get('openid.identity') !== params.get('openid.claimed_id')) return json({ ok: false, error: 'id' }, 400);
  if (params.get('openid.op_endpoint') !== STEAM) return json({ ok: false, error: 'endpoint' }, 400);
  const origin = new URL(request.url).origin;
  let returnTo;
  try { returnTo = new URL(params.get('openid.return_to') || ''); } catch { return json({ ok: false, error: 'return_to' }, 400); }
  if (returnTo.origin !== origin) return json({ ok: false, error: 'origin' }, 400);
  params.set('openid.mode', 'check_authentication');
  const check = await fetch(STEAM, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: params.toString() });
  const text = await check.text();
  if (!/is_valid\s*:\s*true/.test(text)) return json({ ok: false, error: 'invalid' }, 401);
  return json({ ok: true, steamId64: claimed[1] });
}

// ---------- cache da Deadlock API ----------
// "fresh": por quanto tempo a resposta é servida sem consultar a API de novo.
// Depois disso ela ainda é servida na hora (até 1 dia) enquanto a cópia nova é buscada por trás.
function freshFor(path) {
  if (/^\/v\d\/(assets|patches)/.test(path)) return 6 * 3600;
  if (/^\/v1\/matches\/\d+\/metadata/.test(path)) return 7 * 86400;      // partida terminada não muda
  if (/^\/v1\/analytics\//.test(path)) return 15 * 60;
  if (/^\/v1\/(leaderboard|builds)/.test(path)) return 10 * 60;
  if (/^\/v1\/players\//.test(path)) return 90;
  return 120;
}
const STALE_MAX = 86400;

async function upstream(target, ttl) {
  const response = await fetch(target, { headers: { accept: 'application/json', 'user-agent': 'pombo.gg (+https://pombo-gg-site.bryanoites.workers.dev)' },
    signal: AbortSignal.timeout(60000) });
  const body = await response.arrayBuffer();
  const headers = new Headers({ 'content-type': response.headers.get('content-type') || 'application/json',
    'cache-control': 'public, max-age=' + Math.min(ttl, 300), 'x-pombo-fetched': String(Date.now()) });
  return new Response(body, { status: response.status, headers });
}

async function proxyApi(request, url, ctx) {
  if (request.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
  const path = url.pathname.slice('/api/d'.length);
  if (!/^\/v\d\/[\w\-/.]+$/.test(path)) return json({ ok: false, error: 'path' }, 400);
  const target = API + path + url.search;
  const ttl = freshFor(path);
  const cache = caches.default;
  const key = new Request(url.origin + '/api/d' + path + url.search, { method: 'GET' });
  const store = response => {
    if (!response.ok) return;
    const copy = new Response(response.clone().body, response);
    copy.headers.set('cache-control', 'public, max-age=' + STALE_MAX);
    return cache.put(key, copy);
  };
  const hit = await cache.match(key);
  if (hit) {
    const age = (Date.now() - Number(hit.headers.get('x-pombo-fetched') || 0)) / 1000;
    const out = new Response(hit.body, hit);
    out.headers.set('cache-control', 'public, max-age=' + Math.min(ttl, 300));
    out.headers.set('x-pombo-cache', age < ttl ? 'hit' : 'stale');
    if (age >= ttl) ctx.waitUntil(upstream(target, ttl).then(store).catch(() => {}));
    return out;
  }
  try {
    const fresh = await upstream(target, ttl);
    if (fresh.ok) ctx.waitUntil(store(fresh.clone()));
    fresh.headers.set('x-pombo-cache', 'miss');
    return fresh;
  } catch {
    return json({ ok: false, error: 'upstream' }, 504);
  }
}

// ---------- fonte ----------
const FONTS = { 'retaildemo-bold.woff2': 'https://cdn.deadlock.wiki/Retaildemo-bold.woff2' };
async function font(url, ctx) {
  const source = FONTS[url.pathname.slice('/api/font/'.length)];
  if (!source) return new Response('not found', { status: 404 });
  const cache = caches.default;
  const key = new Request(url.origin + url.pathname);
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await fetch(source, { headers: { origin: 'https://deadlock.wiki', referer: 'https://deadlock.wiki/' } });
  if (!response.ok) return new Response('font unavailable', { status: 502 });
  const out = new Response(response.body, { headers: { 'content-type': 'font/woff2', 'cache-control': 'public, max-age=2592000, immutable',
    'access-control-allow-origin': '*' } });
  ctx.waitUntil(cache.put(key, out.clone()));
  return out;
}

// ---------- páginas com endereço próprio ----------
const slugify = name => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

async function heroList(origin, ctx) {
  const response = await proxyApi(new Request(origin + '/api/d/v1/assets/heroes'), new URL(origin + '/api/d/v1/assets/heroes'), ctx);
  if (!response.ok) return [];
  const heroes = await response.json();
  return heroes.filter(hero => hero && hero.player_selectable !== false && !hero.disabled && !hero.in_development && hero.name);
}

const COPY = {
  pt: {
    site: 'POMBO.GG',
    home: ['POMBO.GG | Estatísticas, builds e tier list de Deadlock', 'Tier list de Deadlock atualizada, builds com maior win rate, counters de cada herói e análise do seu perfil. Grátis e em português.'],
    herois: ['Tier list de Deadlock: melhores heróis do patch | POMBO.GG', 'Win rate, pick rate e ban rate de todos os heróis de Deadlock no patch atual, por elo. Veja quem está forte agora.'],
    hero: name => [name + ': build, counters e win rate | POMBO.GG', 'Melhores builds de ' + name + ' em Deadlock, itens com maior win rate, contra quem ' + name + ' é forte ou fraco e ordem de habilidades.'],
    tracker: ['Tracker de Deadlock: veja seu perfil e partidas | POMBO.GG', 'Busque seu perfil Steam e veja histórico de partidas, elo, heróis mais jogados e como você se compara com jogadores do mesmo elo.'],
    perfil: ['Perfil de jogador de Deadlock | POMBO.GG', 'Histórico de partidas, elo, heróis e desempenho deste jogador em Deadlock.'],
    partida: ['Partida de Deadlock | POMBO.GG', 'Placar, itens, dano e linha do tempo desta partida de Deadlock.'],
    leaderboards: ['Ranking de Deadlock: melhores jogadores por região | POMBO.GG', 'Os melhores jogadores de Deadlock da América do Sul, América do Norte, Europa e Ásia, e o ranking por herói.'],
    mapa: ['Mapa interativo de Deadlock | POMBO.GG', 'Mapa de Deadlock com rotas, buffs, Sinner\'s Sacrifice, urna, lojas e objetivos.'],
    metodologia: ['Metodologia e fonte dos dados | POMBO.GG', 'Como o POMBO.GG calcula win rate, tier list e builds de Deadlock.'],
  },
  en: {
    site: 'POMBO.GG',
    home: ['POMBO.GG | Deadlock stats, builds and tier list', 'Up-to-date Deadlock tier list, highest win rate builds, counters for every hero and a breakdown of your profile. Free.'],
    herois: ['Deadlock tier list: best heroes this patch | POMBO.GG', 'Win rate, pick rate and ban rate for every Deadlock hero this patch, by rank. See who is strong right now.'],
    hero: name => [name + ' build, counters and win rate | POMBO.GG', 'Best ' + name + ' builds in Deadlock, highest win rate items, who ' + name + ' beats and loses to, and ability order.'],
    tracker: ['Deadlock tracker: your profile and matches | POMBO.GG', 'Look up your Steam profile and see match history, rank, most played heroes and how you compare with players at your rank.'],
    perfil: ['Deadlock player profile | POMBO.GG', 'Match history, rank, heroes and performance of this Deadlock player.'],
    partida: ['Deadlock match | POMBO.GG', 'Scoreboard, items, damage and timeline of this Deadlock match.'],
    leaderboards: ['Deadlock leaderboards: top players by region | POMBO.GG', 'The best Deadlock players in South America, North America, Europe and Asia, plus per-hero rankings.'],
    mapa: ['Deadlock interactive map | POMBO.GG', 'Deadlock map with routes, buffs, Sinner\'s Sacrifice, urn, shops and objectives.'],
    metodologia: ['Methodology and data source | POMBO.GG', 'How POMBO.GG calculates Deadlock win rates, tier list and builds.'],
  },
  es: {
    site: 'POMBO.GG',
    home: ['POMBO.GG | Estadísticas, builds y tier list de Deadlock', 'Tier list de Deadlock actualizada, builds con mayor win rate, counters de cada héroe y análisis de tu perfil. Gratis y en español.'],
    herois: ['Tier list de Deadlock: mejores héroes del parche | POMBO.GG', 'Win rate, pick rate y ban rate de todos los héroes de Deadlock en el parche actual, por rango. Mira quién está fuerte ahora.'],
    hero: name => [name + ': build, counters y win rate | POMBO.GG', 'Mejores builds de ' + name + ' en Deadlock, objetos con mayor win rate, contra quién ' + name + ' es fuerte o débil y orden de habilidades.'],
    tracker: ['Tracker de Deadlock: tu perfil y partidas | POMBO.GG', 'Busca tu perfil de Steam y mira historial de partidas, rango, héroes más jugados y cómo te comparas con jugadores de tu rango.'],
    perfil: ['Perfil de jugador de Deadlock | POMBO.GG', 'Historial de partidas, rango, héroes y rendimiento de este jugador en Deadlock.'],
    partida: ['Partida de Deadlock | POMBO.GG', 'Marcador, objetos, daño y línea de tiempo de esta partida de Deadlock.'],
    leaderboards: ['Ranking de Deadlock: mejores jugadores por región | POMBO.GG', 'Los mejores jugadores de Deadlock de Sudamérica, Norteamérica, Europa y Asia, y el ranking por héroe.'],
    mapa: ['Mapa interactivo de Deadlock | POMBO.GG', 'Mapa de Deadlock con rutas, buffs, Sinner\'s Sacrifice, urna, tiendas y objetivos.'],
    metodologia: ['Metodología y fuente de datos | POMBO.GG', 'Cómo POMBO.GG calcula el win rate, la tier list y las builds de Deadlock.'],
  },
};
const LOCALES = { pt: 'pt_BR', en: 'en_US', es: 'es_ES' };
const HTML_LANG = { pt: 'pt-BR', en: 'en', es: 'es' };

// devolve {lang, rest, page, name?, image?} ou null quando o endereço não é uma página do site
async function resolvePage(url, ctx) {
  let path = url.pathname.replace(/\/+$/, '') || '/';
  let lang = 'pt';
  const prefix = /^\/(en|es)(\/.*)?$/.exec(path);
  if (prefix) { lang = prefix[1]; path = prefix[2] || '/'; }
  if (path === '/') return { lang, rest: '/', page: 'home' };
  const simple = { '/herois': 'herois', '/tracker': 'tracker', '/leaderboards': 'leaderboards', '/mapa': 'mapa', '/metodologia': 'metodologia' }[path];
  if (simple) return { lang, rest: path, page: simple };
  if (/^\/tracker\/\d{1,10}$/.test(path)) return { lang, rest: path, page: 'perfil' };
  if (/^\/partida\/\d{1,12}$/.test(path)) return { lang, rest: path, page: 'partida' };
  const hero = /^\/herois\/([a-z0-9-]{1,40})$/.exec(path);
  if (hero) {
    const found = (await heroList(url.origin, ctx)).find(h => slugify(h.name) === hero[1] || String(h.id) === hero[1]);
    if (!found) return null;
    const image = found.images && (found.images.icon_hero_card || found.images.top_bar_vertical_image || found.images.icon_image_small);
    return { lang, rest: path, page: 'hero', name: found.name, image };
  }
  return null;
}

const escapeAttr = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

async function page(request, env, url, ctx) {
  const info = await resolvePage(url, ctx);
  const asset = await env.ASSETS.fetch(new Request(url.origin + '/'));
  if (!info) {
    const notFound = new Response(asset.body, { status: 404, headers: asset.headers });
    return notFound;
  }
  const copy = COPY[info.lang];
  const [title, description] = info.page === 'hero' ? copy.hero(info.name) : copy[info.page];
  const canonical = url.origin + (info.lang === 'pt' ? '' : '/' + info.lang) + (info.rest === '/' ? '/' : info.rest);
  const image = info.image || url.origin + '/og.png';
  const alternates = ['pt', 'en', 'es'].map(l => `<link rel="alternate" hreflang="${HTML_LANG[l]}" href="${escapeAttr(url.origin + (l === 'pt' ? '' : '/' + l) + (info.rest === '/' ? '/' : info.rest))}">`).join('') +
    `<link rel="alternate" hreflang="x-default" href="${escapeAttr(url.origin + (info.rest === '/' ? '/' : info.rest))}">`;
  const noindex = info.page === 'perfil' || info.page === 'partida';
  const head = `<link rel="canonical" href="${escapeAttr(canonical)}">${alternates}` +
    `<meta property="og:title" content="${escapeAttr(title)}"><meta property="og:description" content="${escapeAttr(description)}">` +
    `<meta property="og:url" content="${escapeAttr(canonical)}"><meta property="og:image" content="${escapeAttr(image)}">` +
    `<meta property="og:type" content="website"><meta property="og:site_name" content="POMBO.GG"><meta property="og:locale" content="${LOCALES[info.lang]}">` +
    `<meta name="twitter:card" content="${info.image ? 'summary' : 'summary_large_image'}"><meta name="twitter:title" content="${escapeAttr(title)}">` +
    `<meta name="twitter:description" content="${escapeAttr(description)}"><meta name="twitter:image" content="${escapeAttr(image)}">` +
    (noindex ? '<meta name="robots" content="noindex">' : '');
  const rewritten = new HTMLRewriter()
    .on('html', { element(el) { el.setAttribute('lang', HTML_LANG[info.lang]); } })
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute('content', description); } })
    .on('[data-seo]', { element(el) { el.remove(); } })
    .on('head', { element(el) { el.append(head, { html: true }); } })
    .transform(asset);
  const headers = new Headers(rewritten.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'public, max-age=300');
  return new Response(rewritten.body, { status: 200, headers });
}

async function sitemap(url, ctx) {
  const heroes = await heroList(url.origin, ctx);
  const paths = ['/', '/herois', '/tracker', '/leaderboards', '/mapa', '/metodologia', ...heroes.map(h => '/herois/' + slugify(h.name))];
  const today = new Date().toISOString().slice(0, 10);
  const loc = (lang, path) => url.origin + (lang === 'pt' ? '' : '/' + lang) + path;
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    paths.flatMap(path => ['pt', 'en', 'es'].map(lang => `<url><loc>${escapeAttr(loc(lang, path))}</loc><lastmod>${today}</lastmod>` +
      ['pt', 'en', 'es'].map(l => `<xhtml:link rel="alternate" hreflang="${HTML_LANG[l]}" href="${escapeAttr(loc(l, path))}"/>`).join('') +
      `<changefreq>${path.startsWith('/herois') ? 'daily' : 'weekly'}</changefreq></url>`)).join('\n') + '\n</urlset>\n';
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/steam-verify') {
      return request.method === 'POST' ? verify(request) : json({ ok: false, error: 'method' }, 405);
    }
    if (url.pathname.startsWith('/api/d/')) return proxyApi(request, url, ctx);
    if (url.pathname.startsWith('/api/font/')) return font(url, ctx);
    if (url.pathname === '/sitemap.xml') return sitemap(url, ctx);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + url.origin + '/sitemap.xml\n', { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
    if (request.method === 'GET' && !url.pathname.startsWith('/api/') && !/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return page(request, env, url, ctx);
    return env.ASSETS.fetch(request);
  }
};
