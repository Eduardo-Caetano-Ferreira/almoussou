// Alarme sonoro sintetizado (Web Audio API) + vibração.
//
// Navegadores móveis bloqueiam áudio até haver um gesto do usuário. Por isso:
//  - unlockAudio() é chamado em QUALQUER toque (listener global em main.tsx) e em "Iniciar".
//  - startAlarm() liga um loop; a cada ciclo ele só toca se o AudioContext já estiver "running".
//    Ou seja: se o alarme disparar antes do desbloqueio, o primeiro toque na tela já o faz soar.

type AC = typeof AudioContext;
let ctx: AudioContext | null = null;
let loop: number | undefined;

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor: AC | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

/** Chamar dentro de um gesto do usuário (toque/clique). */
export function unlockAudio() {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  // toca 1 frame de silêncio (necessário no iOS Safari)
  const buf = c.createBuffer(1, 1, 22050);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  src.start(0);
}

export const isAudioReady = () => ctx?.state === 'running';

function beep(c: AudioContext, at: number, freq: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.5, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  osc.connect(gain).connect(c.destination);
  osc.start(at);
  osc.stop(at + 0.18);
}

function cycle() {
  // padrão "bip-bip-bip-biiip" a cada 1,2 s
  const c = ctx;
  if (c && c.state === 'running') {
    const t = c.currentTime;
    beep(c, t, 880);
    beep(c, t + 0.22, 880);
    beep(c, t + 0.44, 880);
    beep(c, t + 0.7, 1175);
  }
  try {
    navigator.vibrate?.([300, 120, 300, 120, 300]);
  } catch {
    /* sem suporte (iOS) */
  }
}

export function startAlarm() {
  if (loop !== undefined) return;
  cycle();
  loop = window.setInterval(cycle, 1200);
}

export function stopAlarm() {
  if (loop !== undefined) {
    clearInterval(loop);
    loop = undefined;
  }
  try {
    navigator.vibrate?.(0);
  } catch {
    /* noop */
  }
}
