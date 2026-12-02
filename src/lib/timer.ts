// Modelo do timer + persistência.
//
// A ideia central: NUNCA contamos "ticks". Guardamos o instante absoluto de término
// (endTime = Date.now() + duração). Em qualquer momento, restante = endTime - Date.now().
// Assim, tela bloqueada / app fechado / aba em background não afetam a precisão.

export type Status = 'idle' | 'running' | 'paused' | 'finished';

export interface TimerState {
  status: Status;
  durationMs: number; // duração configurada
  endTime: number | null; // timestamp absoluto (ms) — só quando running/finished
  remainingMs: number; // usado quando paused
  // Instante da última mudança. Resolve conflitos entre a página e o Service Worker
  // (a notificação pode alterar o estado com o app em segundo plano): vence o mais novo.
  updatedAt: number;
}

export const STATE_KEY = 'almoco.timer.v1';
const PREF_KEY = 'almoco.minutes.v1';
export const DEFAULT_MINUTES = 15;

const safeGet = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* modo privado / quota */
  }
};

export const clampMinutes = (m: number) => Math.min(600, Math.max(1, Math.round(m) || DEFAULT_MINUTES));

export function loadMinutes(): number {
  const n = Number(safeGet(PREF_KEY));
  return n > 0 ? clampMinutes(n) : DEFAULT_MINUTES;
}
export const saveMinutes = (m: number) => safeSet(PREF_KEY, String(m));

export function idleState(minutes: number, at = Date.now()): TimerState {
  const d = minutes * 60_000;
  return { status: 'idle', durationMs: d, endTime: null, remainingMs: d, updatedAt: at };
}

export function parseState(raw: string | null, fallbackMinutes: number): TimerState {
  if (!raw) return idleState(fallbackMinutes);
  try {
    const s = JSON.parse(raw) as TimerState;
    if (!['idle', 'running', 'paused', 'finished'].includes(s.status)) throw 0;
    return { ...s, updatedAt: s.updatedAt ?? 0 };
  } catch {
    return idleState(fallbackMinutes);
  }
}

/** Se o tempo já passou enquanto o app estava fechado, vira "finished". */
export function reconcile(s: TimerState, now: number): TimerState {
  if (s.status === 'running' && s.endTime !== null && now >= s.endTime) {
    // updatedAt = endTime: página e SW chegam exatamente ao mesmo valor (sem "ping-pong").
    return { ...s, status: 'finished', remainingMs: 0, updatedAt: s.endTime };
  }
  return s;
}

export const loadState = (fallbackMinutes: number) =>
  parseState(safeGet(STATE_KEY), fallbackMinutes);
export const saveState = (s: TimerState) => safeSet(STATE_KEY, JSON.stringify(s));

export function remainingOf(s: TimerState, now: number): number {
  switch (s.status) {
    case 'running':
      return Math.max(0, (s.endTime ?? now) - now);
    case 'paused':
      return s.remainingMs;
    case 'finished':
      return 0;
    default:
      return s.durationMs;
  }
}

/** 12:34 ou 1:02:03 */
export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** HH:MM no fuso local */
export const formatTime = (ts: number) =>
  new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
