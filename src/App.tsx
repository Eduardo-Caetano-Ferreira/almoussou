import { useEffect, useRef, useState } from 'react';
import { useTimer } from './hooks/useTimer';
import { formatClock, formatTime } from './lib/timer';
import { notificationPermission, requestNotifications, syncState } from './lib/notify';
import { isAndroid } from './lib/native';
import { isNativeApp, nativeSchedule } from './lib/nativeAlarm';
import InstallGuide from './components/InstallGuide';
import AutomationPanel from './components/AutomationPanel';

const PRESETS = [15, 30, 60];
const WARN_MS = 2 * 60_000; // amarelo nos últimos 2 minutos

export default function App() {
  const t = useTimer();
  const { state, remaining } = t;
  const [custom, setCustom] = useState('');
  const [showAuto, setShowAuto] = useState(false);
  const [perm, setPerm] = useState(notificationPermission());
  const booted = useRef(false);

  // ---- Gatilhos de início automático ----
  useEffect(() => {
    // 1) URL: /?autostart=true&minutes=15
    if (!booted.current) {
      booted.current = true;
      const p = new URLSearchParams(window.location.search);
      if (p.get('autostart') === 'true') {
        const m = Number(p.get('minutes'));
        // Não reinicia se já estiver contando (evita reset ao reabrir o link).
        // sem gesto do usuário: o Chrome bloqueia o intent do relógio nativo
        if (state.status !== 'running') t.start(m > 0 ? m : undefined, false);
      }
      if (p.has('autostart') || p.has('minutes')) {
        window.history.replaceState({}, '', window.location.pathname); // evita re-disparo no reload
      }
    }
    // 2) postMessage (bookmarklet/userscript): { type:'ALMOCO_START', minutes }
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; minutes?: number } | null;
      if (d?.type === 'ALMOCO_START') t.start(d.minutes && d.minutes > 0 ? d.minutes : undefined, false);
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.start]);

  const phase =
    state.status === 'finished' ? 'alarm' : state.status === 'running' && remaining <= WARN_MS ? 'warn' : 'ok';

  // Cor da barra de status do sistema acompanha a fase.
  useEffect(() => {
    const c = { ok: '#0f172a', warn: '#facc15', alarm: '#b91c1c' }[phase];
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c);
  }, [phase]);

  const bg =
    phase === 'alarm'
      ? 'alarm-flash text-white'
      : phase === 'warn'
        ? 'bg-yellow-400 text-slate-900'
        : 'bg-slate-900 text-white';

  const idle = state.status === 'idle';
  const editable = idle || state.status === 'finished';

  const returnLabel =
    state.status === 'running' || state.status === 'finished'
      ? 'Voltar às'
      : state.status === 'paused'
        ? 'Se retomar agora, voltar às'
        : 'Se iniciar agora, voltar às';

  const big = 'w-full rounded-3xl py-5 text-2xl font-extrabold active:scale-[0.98] transition-transform';

  return (
    <div className={`flex min-h-full flex-col transition-colors duration-500 ${bg}`}>
      <InstallGuide />

      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-5 py-6">
        <p className="text-lg font-semibold opacity-80">
          {state.status === 'finished'
            ? '⏰ Acabou o intervalo!'
            : state.status === 'paused'
              ? '⏸ Pausado'
              : state.status === 'running'
                ? 'Intervalo em andamento'
                : 'Pausa do almoço'}
        </p>

        <div
          className="tabular select-none text-center font-black leading-none"
          style={{ fontSize: 'min(26vw, 9rem)' }}
          role="timer"
          aria-live="off"
        >
          {formatClock(remaining)}
        </div>

        <div className="rounded-2xl bg-black/15 px-6 py-3 text-center">
          <div className="text-sm opacity-80">{returnLabel}</div>
          <div className="tabular text-4xl font-extrabold">{formatTime(t.returnAt)}</div>
        </div>

        {/* Duração */}
        {editable && (
          <div className="flex w-full max-w-sm flex-wrap items-center justify-center gap-2">
            {PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => t.setMinutes(m)}
                className={`rounded-full px-4 py-2 font-bold ${
                  t.minutes === m ? 'bg-emerald-500 text-slate-900' : 'bg-white/15'
                }`}
              >
                {m === 60 ? '1h' : `${m}m`}
              </button>
            ))}
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="min"
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 3))}
              onBlur={() => {
                if (custom) t.setMinutes(Number(custom));
                setCustom('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              className="w-20 rounded-full bg-white/15 px-3 py-2 text-center font-bold text-inherit placeholder:text-inherit placeholder:opacity-50"
              aria-label="Minutos personalizados"
            />
          </div>
        )}
      </main>

      {/* Botões */}
      <div className="mx-auto w-full max-w-md space-y-3 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {state.status === 'finished' && (
          <button onClick={t.reset} className={`${big} bg-white text-red-700`}>
            ✅ Já bati o ponto / Parar alarme
          </button>
        )}

        {idle && (
          <button onClick={() => t.start()} className={`${big} bg-emerald-500 text-slate-900`}>
            ▶ Iniciar ({t.minutes} min)
          </button>
        )}

        {state.status === 'running' && (
          <button onClick={t.pause} className={`${big} bg-black/25`}>
            ⏸ Pausar
          </button>
        )}

        {state.status === 'paused' && (
          <button onClick={t.resume} className={`${big} bg-emerald-500 text-slate-900`}>
            ▶ Retomar
          </button>
        )}

        {(state.status === 'running' || state.status === 'paused') && (
          <button onClick={t.reset} className="w-full rounded-2xl bg-black/15 py-3 text-lg font-bold">
            ↺ Resetar
          </button>
        )}

        {isNativeApp() && (
          <button
            onClick={() => nativeSchedule(Date.now() + 10_000)}
            className="w-full rounded-2xl bg-black/15 py-3 text-base font-bold"
          >
            🔔 Testar alarme (10 s) — bloqueie a tela
          </button>
        )}

        {isAndroid() && (
          <label className="flex items-start gap-2 rounded-2xl bg-black/15 p-3 text-sm">
            <input
              type="checkbox"
              checked={t.nativeOn}
              onChange={(e) => t.setNativeOn(e.target.checked)}
              className="mt-1 h-5 w-5"
            />
            <span>
              <b>Alarme do relógio do Android</b> — toca até desligar, mesmo com a tela apagada ou o app
              fechado. Criado ao tocar em Iniciar/Retomar.
            </span>
          </label>
        )}

        <div className="flex justify-center gap-4 pt-1 text-sm font-semibold opacity-80">
          {perm !== 'granted' && perm !== 'unsupported' && perm !== 'denied' && (
            <button
              onClick={async () => {
                const p = await requestNotifications();
                setPerm(p);
                if (p === 'granted') syncState(t.state, true); // desenha a notificação fixa
              }}
              className="underline"
            >
              🔔 Ativar notificações
            </button>
          )}
          {perm === 'denied' && <span>🔕 Notificações bloqueadas no navegador</span>}
          <button onClick={() => setShowAuto(true)} className="underline">
            ⚡ Início automático
          </button>
        </div>
      </div>

      {showAuto && <AutomationPanel minutes={t.minutes} onClose={() => setShowAuto(false)} />}
    </div>
  );
}
