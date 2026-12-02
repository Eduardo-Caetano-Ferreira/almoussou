// Gera o bookmarklet com a URL do próprio app (location.origin).
// O código "de leitura" fica em integrations/bookmarklet.js; este é o equivalente compacto.

export function buildDeepLink(origin: string, minutes: number): string {
  return `${origin}/?autostart=true&minutes=${minutes}`;
}

export function buildBookmarklet(origin: string, minutes: number): string {
  const src = `(function(){
var APP=${JSON.stringify(origin)},MIN=${minutes},RX=/registrar|bater ponto|marcar ponto/i;
if(window.__almocoHook){alert('Monitor de ponto já está ativo.');return}
window.__almocoHook=true;
document.addEventListener('click',function(e){
var el=e.target&&e.target.closest&&e.target.closest('button,a,[role=button],input[type=button],input[type=submit]');
if(!el)return;
var t=(el.innerText||el.value||el.getAttribute('aria-label')||'');
if(!RX.test(t))return;
var url=APP+'/?autostart=true&minutes='+MIN;
var w=window.open(url,'almoco_timer');
try{w&&w.postMessage({type:'ALMOCO_START',minutes:MIN},APP)}catch(_){}
},true);
alert('Monitor de ponto ativo nesta página. Ao clicar em "Registrar ponto" o timer de '+MIN+' min abre sozinho.');
})();`;
  return 'javascript:' + encodeURIComponent(src.replace(/\n/g, ''));
}
