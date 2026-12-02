import { useCallback, useEffect, useRef, useState } from 'react';
import {
  STATE_KEY,
  clampMinutes,
  idleState,
  loadMinutes,
  loadState,
  parseState,
  reconcile,
  remainingOf,
  saveMinutes,
  saveState,
  type TimerState,
} from '../lib/timer';
import { startAlarm, stopAlarm, unlockAudio } from '../lib/alarm';
import { cancelEndNotification, scheduleEndNotification } from '../lib/notify';

export function useTimer() {
  const [minutes, setMinutesState] = useState(loadMinutes);
  const [state, setState] = useState<TimerState>(() =>
    reconcile(loadState(loadMinutes()), Date.now()),
  );
  const [now, setNow] = useState(() => Date.now());
  const wakeLock = useRef<WakeLockSentinel | null>(null);

  // Persiste sempre que o estado muda.
  useEffect(() => saveState(state), [state]);

  // Relógio de renderização. A precisão vem do endTime, não deste intervalo.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const onVis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Sincroniza entre abas/janelas do mesmo navegador.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STATE_KEY) setState(parseState(e.newValue, loadMinutes()));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Detecta o fim.
  useEffect(() => {
    const next = reconcile(state, now);
    if (next !== state) setState(next);
  }, [now, state]);

  // Alarme liga/desliga conforme o status.
  useEffect(() => {
    if (state.status === 'finished') {
      startAlarm();
      cancelEndNotification();
    } else {
      stopAlarm();
    }
    return stopAlarm;
  }, [state.status]);

  // Mantém a tela acesa enquanto conta (ajuda muito no iOS/Android).
  useEffect(() => {
    const want = state.status === 'running';
    const acquire = async () => {
      try {
        if (want && document.visibilityState === 'visible' && !wakeLock.current) {
          wakeLock.current = (await navigator.wakeLock?.request('screen')) ?? null;
          wakeLock.current?.addEventListener('release', () => (wakeLock.current = null));
        }
      } catch {
        /* sem suporte ou negado */
      }
    };
    if (want) void acquire();
    else {
      void wakeLock.current?.release();
      wakeLock.current = null;
    }
    const onVis = () => void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [state.status]);

  const setMinutes = useCallback((m: number) => {
    const v = clampMinutes(m);
    setMinutesState(v);
    saveMinutes(v);
    setState((s) => (s.status === 'idle' ? idleState(v) : s));
  }, []);

  const start = useCallback(
    (min?: number) => {
      unlockAudio();
      const m = min !== undefined ? clampMinutes(min) : minutes;
      if (min !== undefined) {
        setMinutesState(m);
        saveMinutes(m);
      }
      const dur = m * 60_000;
      const end = Date.now() + dur;
      setState({ status: 'running', durationMs: dur, endTime: end, remainingMs: dur });
      scheduleEndNotification(end);
    },
    [minutes],
  );

  const pause = useCallback(() => {
    cancelEndNotification();
    setState((s) =>
      s.status === 'running'
        ? { ...s, status: 'paused', remainingMs: remainingOf(s, Date.now()), endTime: null }
        : s,
    );
  }, []);

  const resume = useCallback(() => {
    unlockAudio();
    const s = state;
    if (s.status !== 'paused') return;
    const end = Date.now() + s.remainingMs;
    setState({ ...s, status: 'running', endTime: end });
    scheduleEndNotification(end);
  }, [state]);

  /** Reset e "Já bati o ponto / Parar alarme" voltam ao estado inicial. */
  const reset = useCallback(() => {
    cancelEndNotification();
    stopAlarm();
    setState(idleState(minutes));
  }, [minutes]);

  const remaining = remainingOf(state, now);
  const returnAt =
    state.status === 'running' || state.status === 'finished'
      ? (state.endTime ?? now)
      : now + remaining; // idle: "se iniciar agora"; paused: "se retomar agora"

  return { state, minutes, remaining, returnAt, setMinutes, start, pause, resume, reset };
}
