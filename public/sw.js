/* Service Worker — Pausa do Almoço
 *
 * 1) Cache do app shell (funciona offline).
 * 2) Notificação de fim do timer quando o app está minimizado.
 *    - Se o navegador suporta TimestampTrigger (Chrome Android, experimental), agenda de verdade.
 *    - Senão usa setTimeout (funciona enquanto o SW estiver vivo; o SO pode matá-lo).
 *    - Para confiabilidade total com app fechado, use Web Push (evento "push" abaixo + servidor).
 * 3) Clique na notificação foca/abre o app.
 */
const CACHE = 'almoco-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
const NOTIF_TAG = 'almoco-fim';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.startsWith('/api/')) return; // nunca cachear a API

  // Navegação: rede primeiro, cai para o index em cache (ignora ?autostart=...).
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // Estáticos: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    }),
  );
});

// ---------- Agendamento de notificação ----------
let pendingTimeout = null;

async function anyVisibleClient() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return list.some((c) => c.visibilityState === 'visible');
}

async function fireNotification(body) {
  // Se o app está na tela, ele mesmo toca o alarme; não duplica.
  if (await anyVisibleClient()) return;
  await self.registration.showNotification('⏰ Hora de voltar!', {
    body: body || 'Seu intervalo acabou. Registre o ponto.',
    tag: NOTIF_TAG,
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 200, 400, 200, 400, 200, 400],
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: '/' },
  });
}

async function cancelAll() {
  if (pendingTimeout) clearTimeout(pendingTimeout);
  pendingTimeout = null;
  const old = await self.registration.getNotifications({ tag: NOTIF_TAG, includeTriggered: true });
  old.forEach((n) => n.close());
}

self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'SCHEDULE') {
    event.waitUntil(
      (async () => {
        await cancelAll();
        const delay = msg.endTime - Date.now();
        if (delay <= 0) return fireNotification(msg.body);

        // Caminho 1: gatilho nativo por timestamp (quando disponível).
        if (typeof TimestampTrigger !== 'undefined') {
          try {
            await self.registration.showNotification('⏰ Hora de voltar!', {
              body: msg.body,
              tag: NOTIF_TAG,
              requireInteraction: true,
              vibrate: [400, 200, 400, 200, 400],
              icon: '/icons/icon-192.png',
              data: { url: '/' },
              showTrigger: new TimestampTrigger(msg.endTime),
            });
            return;
          } catch (_) {
            /* cai para o setTimeout */
          }
        }
        // Caminho 2: setTimeout (melhor esforço).
        pendingTimeout = setTimeout(() => fireNotification(msg.body), delay);
      })(),
    );
  } else if (msg.type === 'CANCEL') {
    event.waitUntil(cancelAll());
  }
});

// ---------- Web Push (opcional, requer servidor com VAPID) ----------
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    /* payload não-JSON */
  }
  event.waitUntil(
    self.registration.showNotification(data.title || '⏰ Pausa do Almoço', {
      body: data.body || 'Toque para abrir.',
      tag: NOTIF_TAG,
      requireInteraction: true,
      vibrate: [400, 200, 400],
      icon: '/icons/icon-192.png',
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) return c.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
