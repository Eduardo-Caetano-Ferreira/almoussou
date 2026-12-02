import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
}

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS
const isAndroid = () => /android/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

const DISMISS_KEY = 'almoco.install.dismissed';

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 font-bold text-slate-900">
        {n}
      </span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

/** Banner + modal com o passo a passo de instalação, conforme o sistema detectado. */
export default function InstallGuide() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [bip, setBip] = useState<BIPEvent | null>(null);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setBip(e as BIPEvent);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  if (isStandalone() || hidden || Capacitor.isNativePlatform()) return null;

  const ios = isIOS();
  const android = isAndroid();

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* noop */
    }
  };

  const install = async () => {
    if (bip) {
      await bip.prompt(); // Android/Chrome: instala com 1 toque
      setBip(null);
    } else setOpen(true);
  };

  return (
    <>
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-sm backdrop-blur">
        <span className="text-2xl">📲</span>
        <div className="flex-1">
          <b>Instale o app</b> para receber alertas e abrir em tela cheia.
        </div>
        <button onClick={install} className="rounded-xl bg-emerald-500 px-3 py-2 font-bold text-slate-900">
          {bip ? 'Instalar' : 'Como?'}
        </button>
        <button onClick={dismiss} aria-label="Dispensar" className="px-1 text-xl opacity-70">
          ✕
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-slate-800 p-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-3 text-xl font-bold">Instalar no {ios ? 'iPhone / iPad' : android ? 'Android' : 'dispositivo'}</h2>

            {ios && (
              <ol className="space-y-3">
                <Step n={1}>
                  Abra esta página no <b>Safari</b> (não funciona em outros navegadores no iOS).
                </Step>
                <Step n={2}>
                  Toque no botão <b>Compartilhar</b> <span className="text-xl">⬆️</span> (barra inferior).
                </Step>
                <Step n={3}>
                  Role e toque em <b>“Adicionar à Tela de Início”</b> ➕.
                </Step>
                <Step n={4}>
                  Toque em <b>Adicionar</b>. Abra o app pelo novo ícone — só assim as notificações funcionam
                  (iOS 16.4+).
                </Step>
              </ol>
            )}

            {android && (
              <ol className="space-y-3">
                <Step n={1}>
                  Abra esta página no <b>Chrome</b>.
                </Step>
                <Step n={2}>
                  Toque no menu <b>⋮</b> (canto superior direito).
                </Step>
                <Step n={3}>
                  Toque em <b>“Instalar app”</b> (ou “Adicionar à tela inicial”).
                </Step>
                <Step n={4}>
                  Confirme. Depois permita <b>Notificações</b> quando o app pedir.
                </Step>
              </ol>
            )}

            {!ios && !android && (
              <ol className="space-y-3">
                <Step n={1}>No Chrome/Edge, clique no ícone de instalar ⊕ na barra de endereço.</Step>
                <Step n={2}>
                  No celular: <b>iOS</b> → Safari › Compartilhar › Adicionar à Tela de Início. <b>Android</b> →
                  Chrome › ⋮ › Instalar app.
                </Step>
              </ol>
            )}

            <button
              onClick={() => setOpen(false)}
              className="mt-5 w-full rounded-2xl bg-white/15 py-3 font-semibold"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
