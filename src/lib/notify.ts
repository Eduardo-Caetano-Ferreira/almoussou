// Notificações via Service Worker.
// No iOS, Notification/Push só existem com o app INSTALADO na tela de início (iOS 16.4+).

export const notificationsSupported = () => 'Notification' in window && 'serviceWorker' in navigator;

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

/** Pede ao SW para avisar no instante `endTime`. */
export function scheduleEndNotification(endTime: number) {
  if (notificationPermission() !== 'granted') return;
  void post({
    type: 'SCHEDULE',
    endTime,
    body: 'Seu intervalo acabou. Volte e registre o ponto.',
  });
}

export function cancelEndNotification() {
  void post({ type: 'CANCEL' });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW falhou', e));
  });
}
