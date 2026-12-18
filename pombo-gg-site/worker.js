// Worker do POMBO.GG: entrega o site e confere com a Steam se o retorno do login é verdadeiro.
// O site manda para cá os parâmetros "openid.*" que a Steam devolveu; aqui perguntamos
// à própria Steam (check_authentication) se a assinatura é válida.
const STEAM = 'https://steamcommunity.com/openid/login';
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function verify(request) {
  const params = new URLSearchParams(await request.text());
  const claimed = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(params.get('openid.claimed_id') || '');
  if (!claimed || params.get('openid.identity') !== params.get('openid.claimed_id')) return json({ ok: false, error: 'id' }, 400);
  if (params.get('openid.op_endpoint') !== STEAM) return json({ ok: false, error: 'endpoint' }, 400);
  // o retorno precisa ter sido para este mesmo site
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


export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/steam-verify') {
      return request.method === 'POST' ? verify(request) : json({ ok: false, error: 'method' }, 405);
    }
    return env.ASSETS.fetch(request);
  }
};
