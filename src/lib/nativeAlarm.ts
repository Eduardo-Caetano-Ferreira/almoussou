// Ponte com o plugin Android "NativeAlarm" (android/.../AlarmPlugin.java).
// Só existe dentro do APK (Capacitor). No navegador/PWA todas as funções são no-op.

import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeAlarmPlugin {
  schedule(o: { endTime: number }): Promise<void>;
  paused(o: { remainingMs: number }): Promise<void>;
  cancel(): Promise<void>;
  stopRinging(): Promise<void>;
  ring(): Promise<void>;
  consumePending(): Promise<{ action: 'stop' | 'reset' | null }>;
}

export const isNativeApp = () => Capacitor.isNativePlatform();

const plugin = registerPlugin<NativeAlarmPlugin>('NativeAlarm');

const safe = (p: Promise<void>) => p.catch((e) => console.warn('NativeAlarm', e));

/** Agenda o alarme exato (AlarmManager) e mostra a notificação com contagem ao vivo. */
export const nativeSchedule = (endTime: number) => {
  if (isNativeApp()) void safe(plugin.schedule({ endTime }));
};
/** Timer pausado: sem alarme, notificação fixa "pausado". */
export const nativePaused = (remainingMs: number) => {
  if (isNativeApp()) void safe(plugin.paused({ remainingMs }));
};
/** Cancela agendamento, notificação e qualquer toque em andamento. */
export const nativeCancel = () => {
  if (isNativeApp()) void safe(plugin.cancel());
};
/** Toca o alarme agora. */
export const nativeRing = () => {
  if (isNativeApp()) void safe(plugin.ring());
};
/** Ação tomada nos botões da notificação com o app em segundo plano ("stop" | "reset"). */
export async function nativeConsumePending(): Promise<'stop' | 'reset' | null> {
  if (!isNativeApp()) return null;
  try {
    return (await plugin.consumePending()).action ?? null;
  } catch {
    return null;
  }
}
