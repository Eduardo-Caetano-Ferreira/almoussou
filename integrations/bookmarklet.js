/*
 * BOOKMARKLET (versão legível). O app gera a versão compacta pronta para colar:
 * abra o app › "⚡ Início automático" › aba "Site do ponto".
 *
 * Como usar: crie um favorito, cole o código minificado como URL, e toque nele
 * UMA VEZ na página do sistema de ponto. A partir daí, clicar em "Registrar ponto"
 * abre/reutiliza a aba do timer já iniciando a contagem.
 *
 * AJUSTE: troque APP pela URL do seu deploy e RX pelo texto REAL do botão de ponto
 * (use "Inspecionar" no site para ver o texto/seletor exato).
 */
(function () {
  var APP = 'https://SEU-APP.vercel.app';
  var MIN = 15;
  var RX = /registrar|bater ponto|marcar ponto/i;

  if (window.__almocoHook) { alert('Monitor de ponto já está ativo.'); return; }
  window.__almocoHook = true;

  // capture=true: roda antes de handlers do site que possam parar a propagação.
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest &&
      e.target.closest('button,a,[role=button],input[type=button],input[type=submit]');
    if (!el) return;
    var txt = el.innerText || el.value || el.getAttribute('aria-label') || '';
    if (!RX.test(txt)) return;

    // window.open dentro do clique não é bloqueado como pop-up.
    var w = window.open(APP + '/?autostart=true&minutes=' + MIN, 'almoco_timer');
    // Alternativa sem recarregar: o app também escuta postMessage.
    try { w && w.postMessage({ type: 'ALMOCO_START', minutes: MIN }, APP); } catch (_) {}
  }, true);

  alert('Monitor de ponto ativo nesta página.');
})();
