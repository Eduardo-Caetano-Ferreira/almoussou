import { useState } from 'react';
import { buildBookmarklet, buildDeepLink } from '../lib/bookmarklet';

type Tab = 'link' | 'android' | 'ios' | 'web';

function CopyBox({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="mt-2 rounded-xl bg-black/30 p-2 text-xs">
      <div className="break-all font-mono opacity-90">{text.length > 160 ? text.slice(0, 160) + '…' : text}</div>
      <button
        className="mt-2 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-900"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setOk(true);
            setTimeout(() => setOk(false), 1500);
          } catch {
            /* clipboard indisponível */
          }
        }}
      >
        {ok ? 'Copiado ✓' : 'Copiar'}
      </button>
    </div>
  );
}

/** Painel de automação: gera o deep link, o bookmarklet e os tutoriais. */
export default function AutomationPanel({ minutes, onClose }: { minutes: number; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('link');
  const origin = window.location.origin;
  const link = buildDeepLink(origin, minutes);
  const bookmarklet = buildBookmarklet(origin, minutes);

  const tabs: [Tab, string][] = [
    ['link', 'Link'],
    ['android', 'Android'],
    ['ios', 'iOS'],
    ['web', 'Site do ponto'],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-slate-800 p-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-bold">Início automático</h2>
          <button onClick={onClose} className="text-2xl opacity-70" aria-label="Fechar">
            ✕
          </button>
        </div>

        <div className="mb-4 flex gap-1 rounded-xl bg-black/30 p-1 text-sm">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`flex-1 rounded-lg px-2 py-1.5 font-semibold ${tab === k ? 'bg-emerald-500 text-slate-900' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'link' && (
          <div className="space-y-2 text-sm">
            <p>
              Abrir este link inicia o timer na hora, sem tocar em nada. Troque <code>minutes</code> para mudar a
              duração.
            </p>
            <CopyBox text={link} />
            <p className="opacity-80">
              Parâmetros: <code>autostart=true</code> · <code>minutes=15</code>
            </p>
          </div>
        )}

        {tab === 'android' && (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">MacroDroid (gratuito)</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Nova macro › Gatilho: <b>Notificação recebida</b> › app “VR Ponto” (texto contém “registrado”).</li>
              <li>
                Alternativa de gatilho: <b>Aplicativo fechado</b> › VR Ponto.
              </li>
              <li>
                Ação: <b>Abrir site/URL</b> › cole o link abaixo (escolha o Chrome / o app instalado).
              </li>
              <li>Desative a otimização de bateria do MacroDroid.</li>
            </ol>
            <CopyBox text={link} />
            <p className="opacity-80">Tasker: Perfil › Evento › Notificação › Tarefa › Navegar › Abrir URL.</p>
          </div>
        )}

        {tab === 'ios' && (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">App Atalhos › Automação</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Aba <b>Automação</b> › ➕ › <b>App</b> › escolha “VR Ponto” › marque <b>Foi aberto</b> ou{' '}
                <b>Foi fechado</b>.
              </li>
              <li>
                Ação <b>Abrir URLs</b> › cole o link abaixo.
              </li>
              <li>
                Selecione <b>Executar imediatamente</b> e desligue “Notificar quando executar”.
              </li>
            </ol>
            <CopyBox text={link} />
            <p className="rounded-xl bg-amber-400/20 p-2 text-amber-200">
              ⚠️ No iOS, “Abrir URLs” abre no <b>Safari</b>, não no app instalado — e o armazenamento do Safari é
              separado do app da tela de início. Funciona, mas o timer ficará na aba do Safari.
            </p>
          </div>
        )}

        {tab === 'web' && (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">Bookmarklet</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Copie o código abaixo.</li>
              <li>Crie um favorito qualquer no navegador e cole o código no campo <b>URL</b>.</li>
              <li>
                Na página do ponto, toque nesse favorito <b>uma vez</b>: ele passa a monitorar o botão “Registrar
                ponto”.
              </li>
            </ol>
            <CopyBox text={bookmarklet} />
            <p className="opacity-80">
              Para ativar sozinho em todo acesso, use o userscript do Tampermonkey em{' '}
              <code>integrations/tampermonkey.user.js</code>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
