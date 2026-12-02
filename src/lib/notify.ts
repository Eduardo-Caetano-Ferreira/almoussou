// Notificação permanente na barra de notificações, controlada pelo Service Worker.
//
// A página só ESPELHA o estado do timer para o SW; é o SW que desenha a notificação
// (com botões Iniciar / Pausar / Retomar / Resetar / Parar) e trata os cliques,
// inclusive com o app em segundo plano. Mudanças feitas pela notificação voltam
// para a página via mensagem "STATE_CHANGED".
//
// iOS: Notification só existe com o app instalado (16.4+) e o Safari NÃO suporta botões
// de ação nem notificação fixa — lá aparece só o aviso comum.

import { Capacitor } from '@capacitor/core';
import type { TimerState } from './timer';

export const notificationsSupported = () =>
  'Notification' in window && 'serviceWorker' in navigator && !Capacitor.isNativePlatform();

export const notificationPermission = (): NotificationPermission | 'unsupported' =>
  notificationsSupported() ? Notification.permission : 'unsupported';

export async function requestNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.requestPermission(); // precisa vir de um gesto do usuário
}

async function post(msg: unknown) {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  (reg?.active ?? navigator.serviceWorker.controller)?.postMessage(msg);
}

/** Espelha o estado no SW (que redesenha a notificação). `force` redesenha mesmo sem mudança. */
export function syncState(state: TimerState, force = false) {
  void post({ type: 'STATE', state, force });
}

/** Pergunta ao SW se ele tem um estado mais novo (ex.: botão tocado com o app fechado). */
export function requestStateFromSW() {
  void post({ type: 'GET_STATE' });
}

/** Escuta mudanças originadas na notificação. */
export function onSWState(cb: (s: TimerState) => void): () => void {
  if (!('serviceWorker' in navigator)) return () => {};
  const h = (e: MessageEvent) => {
    if (e.data?.type === 'STATE_CHANGED') cb(e.data.state as TimerState);
  };
  navigator.serviceWorker.addEventListener('message', h);
  return () => navigator.serviceWorker.removeEventListener('message', h);
}

export function registerServiceWorker() {
  // No APK o alarme é nativo; o SW só serve ao PWA no navegador.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || Capacitor.isNativePlatform()) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW falhou', e));
  });
}
