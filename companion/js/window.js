/* Controles de janela sem moldura: arrastar, minimizar, fechar. */
'use strict';
const ICONS = {
  min: '<svg viewBox="0 0 14 14"><path d="M2 7h10" stroke="currentColor" stroke-width="1.6"/></svg>',
  close: '<svg viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.6"/></svg>',
};
let currentWindowId = null;
function main() { return window.overwolf ? overwolf.windows.getMainWindow().pombo : window.__mockPombo; }
function setupWindowChrome({ onClose } = {}) {
  for (const b of document.querySelectorAll('[data-icon]')) b.innerHTML = ICONS[b.dataset.icon];
  if (!window.overwolf) return;
  overwolf.windows.getCurrentWindow(r => { currentWindowId = r.window.id; });
  for (const d of document.querySelectorAll('.drag, .titlebar .brand')) {
    d.parentElement.addEventListener('mousedown', e => {
      if (e.button !== 0 || e.target.closest('button, a, select, input')) return;
      if (currentWindowId) overwolf.windows.dragMove(currentWindowId);
    });
  }
  document.querySelector('[data-action="minimize"]')?.addEventListener('click', () => overwolf.windows.minimize(currentWindowId));
  document.querySelector('[data-action="close"]')?.addEventListener('click', () => (onClose ? onClose() : overwolf.windows.close(currentWindowId)));
}
// assina o estado da janela de fundo e cancela ao fechar (evita chamar uma janela morta)
function subscribe(fn) {
  const off = main().on(fn);
  window.addEventListener('beforeunload', off);
  return off;
}
