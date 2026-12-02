// ==UserScript==
// @name         Almoço: iniciar timer ao registrar ponto
// @namespace    pausa-almoco
// @version      1.0
// @description  Ao clicar em "Registrar ponto", abre o PWA de timer já iniciado.
// @match        https://SEU-SISTEMA-DE-PONTO.example.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  // >>> AJUSTE ESTES TRÊS VALORES <<<
  const APP = 'https://SEU-APP.vercel.app';
  const MIN = 15;
  const RX = /registrar|bater ponto|marcar ponto/i; // texto do botão de ponto

  document.addEventListener(
    'click',
    (e) => {
      const el = e.target.closest?.('button,a,[role=button],input[type=button],input[type=submit]');
      if (!el) return;
      const txt = el.innerText || el.value || el.getAttribute('aria-label') || '';
      if (!RX.test(txt)) return;
      const w = window.open(`${APP}/?autostart=true&minutes=${MIN}`, 'almoco_timer');
      try { w?.postMessage({ type: 'ALMOCO_START', minutes: MIN }, APP); } catch (_) {}
    },
    true,
  );
})();
