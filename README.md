# ⏰ Pausa do Almoço — PWA de timer e alarme

Timer de intervalo instalável direto pelo navegador (iOS e Android), com contagem baseada em
timestamp, alarme sonoro sintetizado, vibração, notificações e início automático por link.

## Estrutura

```
├─ index.html                     # meta tags PWA/iOS
├─ public/
│  ├─ manifest.webmanifest        # manifesto (nome, ícones, atalho)
│  ├─ sw.js                       # Service Worker: cache, notificação, push
│  ├─ _redirects                  # (Netlify) fallback SPA
│  └─ icons/                      # PNGs gerados por scripts/gen-icons.mjs
├─ src/
│  ├─ main.tsx                    # boot, desbloqueio de áudio, registro do SW
│  ├─ App.tsx                     # UI + gatilhos (?autostart, postMessage)
│  ├─ index.css                   # Tailwind + animação do alarme
│  ├─ hooks/useTimer.ts           # máquina de estados + persistência + wake lock
│  ├─ lib/timer.ts                # modelo, localStorage, formatação
│  ├─ lib/alarm.ts                # Web Audio + vibração
│  ├─ lib/notify.ts               # permissão e agendamento via SW
│  ├─ lib/bookmarklet.ts          # gera deep link e bookmarklet
│  └─ components/
│     ├─ InstallGuide.tsx         # banner/modal iOS vs Android
│     └─ AutomationPanel.tsx      # tutoriais + links prontos para copiar
├─ integrations/
│  ├─ bookmarklet.js              # versão legível
│  └─ tampermonkey.user.js        # userscript para o site do ponto
├─ api/start.js                   # endpoint serverless (Vercel)
├─ scripts/gen-icons.mjs
└─ vercel.json
```

## Rodar localmente

```powershell
npm install
npm run dev        # http://localhost:5173 (o SW só é registrado no build)
npm run build
npm run preview    # testa o PWA completo localmente
```

## Hospedar grátis (HTTPS obrigatório)

### Vercel (recomendado — também publica `/api/start`)
1. Suba esta pasta para um repositório no GitHub.
2. Em vercel.com › **Add New › Project** › importe o repositório. Framework: **Vite** (detectado).
3. **Deploy**. Você recebe `https://SEU-APP.vercel.app`.
4. (Opcional, para a API) Settings › Environment Variables › `START_TOKEN` = uma senha longa › Redeploy.

Sem GitHub: `npm i -g vercel` e rode `vercel --prod` na pasta.

### Netlify
1. app.netlify.com › **Add new site › Import from Git** (ou arraste a pasta `dist` após `npm run build`).
2. Build command `npm run build`, publish directory `dist`.
   (`/api/start` não funciona no Netlify sem adaptar para Netlify Functions.)

## Instalar no celular
- **iOS (Safari):** Compartilhar ⬆️ › *Adicionar à Tela de Início*. Abra pelo ícone. Notificações exigem iOS 16.4+ **e** app instalado.
- **Android (Chrome):** ⋮ › *Instalar app*.
O próprio app detecta o sistema e mostra esse passo a passo.

## Como o alarme é confiável (e onde ele NÃO é)

| Camada | O que garante |
|---|---|
| `endTime` salvo em `localStorage` | Tempo exato mesmo com app fechado/tela bloqueada. Ao reabrir, se já passou, entra direto em "alarme". |
| Web Audio + vibração | Toca ao zerar com o app aberto. O áudio é desbloqueado no 1º toque (também em **Iniciar**). Se o alarme disparar antes de qualquer toque, o primeiro toque na tela já faz soar. |
| Wake Lock | Mantém a tela acesa enquanto conta, com o app em primeiro plano. |
| Notificação via Service Worker | Avisa com o app minimizado. Usa `TimestampTrigger` quando existe; senão `setTimeout` no SW (melhor esforço). |

### Notificação fixa com botões
Depois de permitir notificações (o app pede no primeiro **Iniciar**), fica sempre na barra de notificações:
- parado: **▶ Iniciar N min** · contando: "Voltar às HH:MM" com **⏸ Pausar / ↺ Resetar** · pausado: **▶ Retomar / ↺ Resetar** · fim: **✅ Parar alarme**.
Os botões são tratados pelo Service Worker (que guarda uma cópia do estado), então funcionam com o app em segundo plano.
A notificação mostra o **horário de retorno**, não uma contagem regressiva ao vivo (um SW não consegue atualizar a cada segundo).
Se você dispensar a notificação durante a contagem, ela reaparece. **iOS:** o Safari não suporta botões nem notificação fixa.

**Limitação real:** sem servidor, nenhum PWA consegue garantir um alerta com o app *totalmente fechado*
— o iOS e o Android matam o Service Worker. Para 100% de confiabilidade em segundo plano é preciso
**Web Push** (servidor com chaves VAPID agendando o envio para o horário de fim). O `sw.js` já trata o
evento `push`; falta só o lado servidor (veja o topo de `api/start.js`). Na prática: deixe o app aberto
com a tela acesa (Wake Lock) ou use também um alarme nativo do relógio como reserva.

## Automação: iniciar o timer ao bater o ponto

Link base (troque pela sua URL e pelos minutos):
```
https://SEU-APP.vercel.app/?autostart=true&minutes=15
```
O app também mostra esse link pronto (com a sua URL real) em **⚡ Início automático**.
Se o timer já está rodando, o link não reinicia.

### 1) Android — MacroDroid (grátis)
1. Nova macro › **Gatilho › Notificação › Notificação recebida** › app *VR Ponto* (filtre pelo texto, ex.: "registrado").
   *Alternativa:* **Aplicativos › Aplicativo fechado/iniciado** › VR Ponto.
2. **Ação › Aplicativos › Abrir site/URL** › cole o link `?autostart=true&minutes=15`.
3. Desative a otimização de bateria para o MacroDroid. Tasker: Perfil › Evento › Notificação › Tarefa › Navegar › Abrir URL.

### 2) iOS — Atalhos
1. App **Atalhos › Automação › ➕ › App** › *VR Ponto* › **Foi aberto** (ou **Foi fechado**).
2. Ação **Abrir URLs** › cole o link.
3. Marque **Executar imediatamente** e desligue "Notificar quando executar".
⚠️ O iOS abre o link no **Safari**, não no app instalado, e o armazenamento do Safari é separado do app da
tela de início. O timer funciona na aba do Safari, mas notificações exigem o app instalado.
*Observação:* o gatilho "recebeu notificação" não existe nos Atalhos; use "app aberto/fechado".

### 3) Navegador (site do ponto)
- **Bookmarklet:** em **⚡ Início automático › Site do ponto**, copie o código, crie um favorito com ele
  como URL e toque nele uma vez na página do ponto. Cada clique em "Registrar ponto" abre o timer iniciado.
- **Tampermonkey:** instale a extensão, crie um script com `integrations/tampermonkey.user.js`
  e ajuste `@match`, `APP`, `MIN` e `RX`. Roda sozinho em todo acesso (desktop; no Android via Firefox/Kiwi).
- **Ajuste obrigatório:** `RX` precisa casar com o texto **real** do botão no sistema de ponto (inspecione o
  elemento). Não tive acesso ao site/app do VR Ponto, então o padrão é só um palpite.

O app aceita ainda `window.postMessage({type:'ALMOCO_START', minutes:15}, origem)`.

### 4) Webhook (avançado)
`GET/POST https://SEU-APP.vercel.app/api/start?minutes=15&token=START_TOKEN` valida o token e redireciona
para o deep link (ou devolve JSON com `?format=json`). Use em Zapier/Make/n8n para enviar um "link mágico"
(push, Telegram, SMS) quando chegar o e-mail do comprovante. Iniciar remotamente com o app fechado exige o
Web Push descrito acima.
