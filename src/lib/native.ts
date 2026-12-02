// Ponte com o TEMPORIZADOR NATIVO do Android (app Relógio).
//
// Um PWA não consegue tocar alarme contínuo com a tela apagada / app fechado.
// O app Relógio do sistema consegue: toca até você desligar, mesmo bloqueado.
// Usamos intents do Android via "intent:" URL do Chrome:
//   SET_TIMER      -> cria o timer (sem abrir a UI, quando o app de relógio permite)
//   DISMISS_TIMER  -> tenta cancelar (Android 9+, melhor esforço)
//
// Só funciona dentro de um toque do usuário (Chrome bloqueia intent sem gesto) e só no Android.
// Depende do app Relógio instalado (Google Relógio, Samsung etc.); não testado em todos.

import { Capacitor } from '@capacitor/core';

const KEY = 'almoco.native.v1';
const ARMED = 'almoco.native.armed';

// Dentro do APK (Capacitor) o alarme é nativo de verdade; a ponte por intent não é usada.
export const isAndroid = () => /android/i.test(navigator.userAgent) && !Capacitor.isNativePlatform();

export function loadNativePref(): boolean {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? isAndroid() : v === '1'; // ligado por padrão no Android
  } catch {
    return isAndroid();
  }
}
export function saveNativePref(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* noop */
  }
}

const setArmed = (v: boolean) => {
  try {
    localStorage.setItem(ARMED, v ? '1' : '0');
  } catch {
    /* noop */
  }
};
const isArmed = () => {
  try {
    return localStorage.getItem(ARMED) === '1';
  } catch {
    return false;
  }
};

/** Cria um timer nativo de `ms` milissegundos. Chamar SÓ dentro de um clique/toque. */
export function startNativeTimer(ms: number) {
  if (!isAndroid()) return;
  const sec = Math.max(1, Math.round(ms / 1000));
  const msg = encodeURIComponent('Fim do intervalo - registre o ponto');
  window.location.href =
    'intent:#Intent;action=android.intent.action.SET_TIMER;' +
    `i.android.intent.extra.alarm.LENGTH=${sec};` +
    `S.android.intent.extra.alarm.MESSAGE=${msg};` +
    'B.android.intent.extra.alarm.SKIP_UI=true;end';
  setArmed(true);
}

/** Tenta cancelar o timer nativo criado antes (ao pausar/resetar). */
export function dismissNativeTimer() {
  if (!isAndroid() || !isArmed()) return;
  setArmed(false);
  window.location.href = 'intent:#Intent;action=android.intent.action.DISMISS_TIMER;end';
}
