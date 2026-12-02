// Gera o som do alarme (WAV 16-bit mono) embutido no APK: android/app/src/main/res/raw/alarm.wav
// Padrão "bip-bip-bip-biiip" estridente, feito para tocar em loop. Uso: node scripts/gen-alarm.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 44100;
const DUR = 2.0; // segundos por ciclo (o MediaPlayer repete)
const N = Math.floor(RATE * DUR);
const pcm = new Int16Array(N);

// [início s, duração s, frequência Hz]
const beeps = [
  [0.0, 0.16, 1760], [0.24, 0.16, 1760], [0.48, 0.16, 1760], [0.78, 0.4, 2349],
  [1.3, 0.16, 1760], [1.54, 0.16, 1760],
];
for (const [t0, d, f] of beeps) {
  const s0 = Math.floor(t0 * RATE), len = Math.floor(d * RATE);
  for (let i = 0; i < len && s0 + i < N; i++) {
    const env = Math.min(1, i / (RATE * 0.005), (len - i) / (RATE * 0.01)); // sem estalos
    const ph = (2 * Math.PI * f * i) / RATE;
    // onda quadrada suavizada + harmônico: bem audível
    const v = Math.sign(Math.sin(ph)) * 0.55 + Math.sin(ph * 2) * 0.15;
    pcm[s0 + i] = Math.round(v * env * 30000);
  }
}

const data = Buffer.from(pcm.buffer);
const h = Buffer.alloc(44);
h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
h.write('data', 36); h.writeUInt32LE(data.length, 40);

const dir = new URL('../android/app/src/main/res/raw/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('alarm.wav', dir), Buffer.concat([h, data]));
console.log('gerado res/raw/alarm.wav', data.length + 44, 'bytes');
