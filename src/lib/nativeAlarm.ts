// Ponte com o plugin Android "NativeAlarm" (android/.../AlarmPlugin.java).
// Só existe dentro do APK (Capacitor). No navegador/PWA todas as funções são no-op.

import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeAlarmPlugin {
  schedule(o: { endTime: number }): Promise<void>;
  cancel(): Promise<void>;
  stopRinging(): Promise<void>;
}

export const isNativeApp = () => Capacitor.isNativePlatform();

const plugin = registerPlugin<NativeAlarmPlugin>('NativeAlarm');

const safe = (p: Promise<void>) => p.catch((e) => console.warn('NativeAlarm', e));

/** Agenda o alarme exato (AlarmManager) para `endTime`. */
export const nativeSchedule = (endTime: number) => {
  if (isNativeApp()) void safe(plugin.schedule({ endTime }));
};
/** Cancela o agendamento e para qualquer toque em andamento. */
export const nativeCancel = () => {
  if (!isNativeApp()) return;
  void safe(plugin.cancel());
  void safe(plugin.stopRinging());
};
/** Para o som/vibração (alarme já está tocando). */
export const nativeStopRinging = () => {
  if (isNativeApp()) void safe(plugin.stopRinging());
};
