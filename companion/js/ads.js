/* Anúncios do Overwolf: um contêiner 400x600 à direita da janela do desktop.
 * Só aparecem depois que o Overwolf libera anúncios para o app; até lá o espaço fica vazio. */
'use strict';
let owAd = null;
function startAds() {
  const slot = document.getElementById('ad-400x600');
  if (!slot || !window.OwAd || owAd) return;
  try {
    owAd = new OwAd(slot, { size: { width: 400, height: 600 }, containerId: 'pombo_companion_400x600_dt_right' });
  } catch (e) { console.warn('ads', e); }
}
if (window.overwolf) {
  const s = document.createElement('script');
  s.src = 'https://content.overwolf.com/libs/ads/latest/owads.min.js';
  s.async = true;
  s.onload = startAds;
  s.onerror = () => document.body.classList.add('no-ads-sdk');
  document.head.append(s);
  // anúncio pausa quando a janela é minimizada e volta quando é restaurada
  overwolf.windows.onStateChanged.addListener(e => {
    if (!owAd || e?.window_name !== 'desktop') return;
    if (e.window_state_ex === 'minimized' || e.window_state === 'minimized') owAd.removeAd?.();
    else if (e.window_previous_state_ex === 'minimized' || e.window_previous_state === 'minimized') owAd.refreshAd?.();
  });
}
