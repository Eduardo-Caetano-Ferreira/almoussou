/* Service Worker — Pausa do Almoço
 *
 * 1) Cache do app shell (funciona offline).
 * 2) NOTIFICAÇÃO FIXA com o estado do timer e botões de ação (Iniciar / Pausar / Retomar /
 *    Resetar / Parar alarme). O SW guarda uma cópia do estado (Cache API) e trata os cliques,
 *    então os botões funcionam com o app em segundo plano ou fechado.
 * 3) Fim do timer: setTimeout no SW (melhor esforço — o SO pode matar o SW). Ao acordar, ele
 *    reconcilia pelo horário gravado e avisa se já passou.
 * 4) Web Push (opcional, requer servidor com VAPID).
 */
const CACHE = 'almoco-v2';
const STATE_CACHE = 'almoco-state';
const STATE_URL = '/__state.json';
const TAG = 'almoco-status';
const ICON = '/icons/icon-192.png';

// ---------- Cache do app shell ----------
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE && k !== STATE_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === STATE_URL) return;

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

// ---------- Estado espelhado ----------
let mem = null; // última cópia do estado do timer
let endTimer = null;

const fmtTime = (ts) =>
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtClock = (ms) => {
  const t = Math.ceil(ms / 1000);
  const p = (n) => String(n).padStart(2, '0');
  return Math.floor(t / 60) + ':' + p(t % 60);
};

// Mesma regra da página: ao passar do endTime vira "finished" com updatedAt = endTime.
function reconcile(s) {
  if (s && s.status === 'running' && s.endTime != null && Date.now() >= s.endTime) {
    return { ...s, status: 'finished', remainingMs: 0, updatedAt: s.endTime };
  }
  return s;
}

async function readStored() {
  try {
    const c = await caches.open(STATE_CACHE);
    const r = await c.match(STATE_URL);
    return r ? await r.json() : null;
  } catch (_) {
    return null;
  }
}

async function persist(s) {
  const c = await caches.open(STATE_CACHE);
  await c.put(
    STATE_URL,
    new Response(JSON.stringify(s), { headers: { 'Content-Type': 'application/json' } }),
  );
}

async function loadState() {
  if (!mem) mem = await readStored();
  const r = reconcile(mem);
  if (r !== mem) {
    mem = r;
    await persist(r);
    await render(r);
    await broadcast(r);
  }
  return mem;
}

async function anyVisibleClient() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return list.some((c) => c.visibilityState === 'visible');
}

async function broadcast(s) {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  list.forEach((c) => c.postMessage({ type: 'STATE_CHANGED', state: s }));
}

function scheduleEnd(s) {
  if (endTimer) clearTimeout(endTimer);
  endTimer = null;
  if (s && s.status === 'running' && s.endTime) {
    endTimer = setTimeout(
      async () => {
        const r = reconcile(mem);
        if (r !== mem) {
          mem = r;
          await persist(r);
          await render(r);
          await broadcast(r);
        }
      },
      Math.max(0, s.endTime - Date.now()) + 50,
    );
  }
}

// Aplica um novo estado: guarda, reagenda o fim e redesenha a notificação.
async function apply(s, shouldBroadcast, force) {
  mem = s;
  await persist(s);
  scheduleEnd(s);
  await render(s, force);
  if (shouldBroadcast) await broadcast(s);
}

// ---------- Notificação fixa ----------
async function render(s) {
  if (!s || Notification.permission !== 'granted') return;
  const mins = Math.round(s.durationMs / 60000);
  const visible = await anyVisibleClient();
  let title, body, actions;
  let silent = true;
  let vibrate;

  switch (s.status) {
    case 'running':
      title = '⏳ Intervalo em andamento';
      body = 'Voltar às ' + fmtTime(s.endTime);
      actions = [
        { action: 'pause', title: '⏸ Pausar' },
        { action: 'reset', title: '↺ Resetar' },
      ];
      break;
    case 'paused':
      title = '⏸ Timer pausado';
      body = 'Restam ' + fmtClock(s.remainingMs);
      actions = [
        { action: 'resume', title: '▶ Retomar' },
        { action: 'reset', title: '↺ Resetar' },
      ];
      break;
    case 'finished':
      title = '⏰ Hora de voltar!';
      body = 'Seu intervalo acabou. Registre o ponto.';
      actions = [{ action: 'stop', title: '✅ Parar alarme' }];
      silent = visible; // com o app na tela, é ele que toca o alarme
      vibrate = [400, 200, 400, 200, 400, 200, 400];
      break;
    default:
      title = '🍽 Pausa do almoço';
      body = 'Toque em Iniciar para contar ' + mins + ' min';
      actions = [{ action: 'start', title: '▶ Iniciar ' + mins + ' min' }];
  }

  await self.registration.showNotification(title, {
    body,
    tag: TAG,
    icon: ICON,
    badge: ICON,
    actions,
    silent,
    vibrate,
    renotify: s.status === 'finished', // renotify exige tag; só apita no fim
    requireInteraction: true, // não some sozinha
    data: { url: '/' },
  });
}

// Executa um botão da notificação.
async function doAction(action) {
  const s = await loadState();
  if (!s) return;
  const now = Date.now();
  let n = null;
  if (action === 'start' && (s.status === 'idle' || s.status === 'finished')) {
    n = { ...s, status: 'running', endTime: now + s.durationMs, remainingMs: s.durationMs };
  } else if (action === 'pause' && s.status === 'running') {
    n = { ...s, status: 'paused', endTime: null, remainingMs: Math.max(0, s.endTime - now) };
  } else if (action === 'resume' && s.status === 'paused') {
    n = { ...s, status: 'running', endTime: now + s.remainingMs };
  } else if (action === 'reset' || action === 'stop') {
    n = { ...s, status: 'idle', endTime: null, remainingMs: s.durationMs };
  }
  if (n) {
    n.updatedAt = now;
    await apply(n, true);
  } else {
    await render(s); // ação obsoleta: só redesenha o estado atual
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action;
  event.waitUntil(
    (async () => {
      if (action) return doAction(action); // clique num botão: não abre o app
      // clique no corpo: abre/foca o app e redesenha a notificação (foi fechada pelo clique)
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (list.length && 'focus' in list[0]) await list[0].focus();
      else await self.clients.openWindow('/');
      await render(await loadState());
    })(),
  );
});

// Se o usuário dispensar a notificação durante a contagem, ela volta ("sempre visível").
// Em idle/finished respeitamos a dispensa.
self.addEventListener('notificationclose', (event) => {
  if (event.notification.tag !== TAG) return;
  event.waitUntil(
    loadState().then((s) => {
      if (s && (s.status === 'running' || s.status === 'paused')) return render(s);
    }),
  );
});

// ---------- Mensagens da página ----------
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'STATE') {
    event.waitUntil(
      (async () => {
        const cur = await loadState();
        const inc = msg.state;
        if (cur && inc.updatedAt < cur.updatedAt) {
          // Página desatualizada (ex.: botão tocado com o app em segundo plano): corrige.
          if (event.source) event.source.postMessage({ type: 'STATE_CHANGED', state: cur });
          return;
        }
        const same = cur && JSON.stringify(cur) === JSON.stringify(inc);
        if (same && !msg.force) return;
        await apply(inc, false, msg.force);
      })(),
    );
  } else if (msg.type === 'GET_STATE') {
    event.waitUntil(
      loadState().then((cur) => {
        if (cur && event.source) event.source.postMessage({ type: 'STATE_CHANGED', state: cur });
      }),
    );
  }
});

// Ao acordar o SW: reagenda o fim ou avisa se o horário já passou.
(async () => {
  const raw = await readStored();
  if (!raw) return;
  mem = raw;
  const r = reconcile(raw);
  if (r !== raw) {
    mem = r;
    await persist(r);
    await render(r);
    await broadcast(r);
  } else scheduleEnd(raw);
})();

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
      tag: 'almoco-push',
      requireInteraction: true,
      vibrate: [400, 200, 400],
      icon: ICON,
      data: { url: data.url || '/' },
    }),
  );
});
