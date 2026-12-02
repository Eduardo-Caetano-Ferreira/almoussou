// Vercel Serverless Function — /api/start
//
// Endpoint para automações externas (Zapier / Make / n8n / e-mail de comprovante).
// Chamada:  GET|POST /api/start?minutes=15&token=SEU_TOKEN
//
// O que faz: valida o token e responde 302 para  /?autostart=true&minutes=N
// (ou JSON com a URL se ?format=json). Útil como "link mágico" que uma automação
// envia por push/SMS/Telegram para você tocar.
//
// LIMITE HONESTO: uma função serverless não consegue "empurrar" o início para um
// celular com o app fechado sem Web Push. Para isso é preciso: (1) gerar chaves VAPID,
// (2) salvar a PushSubscription do aparelho (Vercel KV/Supabase) e (3) enviar o push
// daqui com a lib `web-push`. O Service Worker (public/sw.js) já trata o evento "push".
//
// Configure no painel da Vercel: Settings › Environment Variables › START_TOKEN

export default function handler(req, res) {
  const expected = process.env.START_TOKEN;
  const given = req.query.token || req.headers['x-token'];

  if (!expected) {
    return res.status(500).json({ error: 'Defina a variável de ambiente START_TOKEN.' });
  }
  if (given !== expected) {
    return res.status(401).json({ error: 'Token inválido.' });
  }

  const minutes = Math.min(600, Math.max(1, parseInt(req.query.minutes, 10) || 15));
  const target = `/?autostart=true&minutes=${minutes}`;

  if (req.query.format === 'json') {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    return res.status(200).json({ url: `https://${host}${target}`, minutes });
  }
  res.setHeader('Location', target);
  return res.status(302).end();
}
