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
import {
  isNativeApp,
  nativeCancel,
  nativeConsumePending,
  nativePaused,
  nativeRing,
  nativeSchedule,
} from '../lib/nativeAlarm';
import {
  dismissNativeTimer,
  loadNativePref,
  saveNativePref,
  startNativeTimer,
} from '../lib/native';
import {
  notificationPermission,
  onSWState,
  requestNotifications,
  requestStateFromSW,
  syncState,
} from '../lib/notify';

export function useTimer() {
  const [minutes, setMinutesState] = useState(loadMinutes);
  const [state, setState] = useState<TimerState>(() =>
    reconcile(loadState(loadMinutes()), Date.now()),
  );
  const [now, setNow] = useState(() => Date.now());
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Persiste e espelha no Service Worker (que mantém a notificação fixa).
  useEffect(() => {
    saveState(state);
    syncState(state);
  }, [state]);

  // Relógio de renderização. A precisão vem do endTime, não deste intervalo.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    const onVis = () => {
      setNow(Date.now());
      if (document.visibilityState === 'visible') requestStateFromSW();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Estado alterado pela notificação (botões) enquanto o app estava em segundo plano:
  // adota se for mais novo. Também pergunta ao SW ao abrir.
  useEffect(() => {
    const off = onSWState((s) => setState((cur) => (s.updatedAt > cur.updatedAt ? s : cur)));
    requestStateFromSW();
    return off;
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

  // Alarme liga/desliga conforme o status. No APK quem toca é o serviço nativo.
  useEffect(() => {
    if (state.status === 'finished' && !isNativeApp()) startAlarm();
    else stopAlarm();
    return stopAlarm;
  }, [state.status]);

  // APK: alarme exato (AlarmManager) + notificação fixa com contagem ao vivo.
  const prevStatus = useRef(state.status);
  useEffect(() => {
    if (!isNativeApp()) return;
    const prev = prevStatus.current;
    prevStatus.current = state.status;
    if (state.status === 'running' && state.endTime) nativeSchedule(state.endTime);
    else if (state.status === 'paused') nativePaused(state.remainingMs);
    else if (state.status === 'finished') {
      // Fim visto com o app aberto: garante o toque (o serviço ignora disparo duplicado).
      if (prev === 'running') nativeRing();
      // Se abriu o app com o tempo já esgotado, o alarme nativo já tocou/foi parado: não repete.
    } else nativeCancel(); // idle: remove notificação e silencia
  }, [state.status, state.endTime, state.remainingMs]);

  // Botões das notificações nativas (Parar alarme / Resetar) usados com o app em segundo plano.
  const minutesRef = useRef(minutes);
  minutesRef.current = minutes;
  useEffect(() => {
    if (!isNativeApp()) return;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const action = await nativeConsumePending();
      if (action) {
        stopAlarm();
        setState(idleState(minutesRef.current));
      }
    };
    void check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);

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

  const [nativeOn, setNativeOnState] = useState(loadNativePref);
  const setNativeOn = useCallback((v: boolean) => {
    setNativeOnState(v);
    saveNativePref(v);
  }, []);
  const nativeRef = useRef(nativeOn);
  nativeRef.current = nativeOn;

  // `gesture` = veio de um toque do usuário (só então dá para acionar o relógio nativo).
  const start = useCallback(
    (min?: number, gesture = true) => {
      unlockAudio();
      // 1º gesto do usuário: pede permissão para a notificação fixa.
      if (notificationPermission() === 'default') {
        void requestNotifications().then((p) => {
          if (p === 'granted') syncState(stateRef.current, true);
        });
      }
      const m = min !== undefined ? clampMinutes(min) : minutes;
      if (min !== undefined) {
        setMinutesState(m);
        saveMinutes(m);
      }
      const at = Date.now();
      const dur = m * 60_000;
      setState({ status: 'running', durationMs: dur, endTime: at + dur, remainingMs: dur, updatedAt: at });
      if (gesture && nativeRef.current) startNativeTimer(dur);
    },
    [minutes],
  );

  const pause = useCallback(() => {
    dismissNativeTimer();
    const at = Date.now();
    setState((s) =>
      s.status === 'running'
        ? { ...s, status: 'paused', remainingMs: remainingOf(s, at), endTime: null, updatedAt: at }
        : s,
    );
  }, []);

  const resume = useCallback(() => {
    unlockAudio();
    const at = Date.now();
    const cur = stateRef.current;
    if (cur.status === 'paused' && nativeRef.current) startNativeTimer(cur.remainingMs);
    setState((s) =>
      s.status === 'paused'
        ? { ...s, status: 'running', endTime: at + s.remainingMs, updatedAt: at }
        : s,
    );
  }, []);

  /** Reset e "Já bati o ponto / Parar alarme" voltam ao estado inicial. */
  const reset = useCallback(() => {
    dismissNativeTimer();
    stopAlarm();
    setState(idleState(minutes));
  }, [minutes]);

  const remaining = remainingOf(state, now);
  const returnAt =
    state.status === 'running' || state.status === 'finished'
      ? (state.endTime ?? now)
      : now + remaining; // idle: "se iniciar agora"; paused: "se retomar agora"

  return {
    state, minutes, remaining, returnAt, setMinutes, start, pause, resume, reset,
    nativeOn, setNativeOn,
  };
}
