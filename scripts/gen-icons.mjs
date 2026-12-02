// Gera TODOS os ícones (sem dependências): PWA (public/icons) e Android (mipmaps).
// Desenho: despertador branco sobre fundo laranja. Uso: npm run icons
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const PWA = new URL('public/icons/', ROOT);
const RES = new URL('android/app/src/main/res/', ROOT);
mkdirSync(PWA, { recursive: true });

// ---------- encoder PNG (RGBA 8 bits) ----------
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const encodePng = (size, rgba) => {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

// ---------- desenho (coordenadas 0..1) ----------
const BG = [234, 88, 12]; // laranja
const WHITE = [255, 255, 255];
const DARK = [124, 45, 18];

const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) <= r;
const seg = (x, y, ax, ay, bx, by, w) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= w / 2;
};

/** Cor do despertador em (x,y), ou null = transparente (sem fundo). */
function clock(x, y) {
  // sineiras (com contorno da cor do fundo para separar do corpo)
  if (circle(x, y, 0.28, 0.27, 0.115) || circle(x, y, 0.72, 0.27, 0.115)) {
    if (circle(x, y, 0.28, 0.27, 0.095) || circle(x, y, 0.72, 0.27, 0.095)) return WHITE;
    return BG;
  }
  // pernas
  if (seg(x, y, 0.36, 0.78, 0.27, 0.9, 0.05) || seg(x, y, 0.64, 0.78, 0.73, 0.9, 0.05)) return WHITE;
  // corpo
  if (circle(x, y, 0.5, 0.54, 0.3)) {
    if (circle(x, y, 0.5, 0.54, 0.285)) {
      // marcas e ponteiros
      for (const [mx, my] of [[0.5, 0.35], [0.69, 0.54], [0.5, 0.73], [0.31, 0.54]])
        if (circle(x, y, mx, my, 0.014)) return DARK;
      if (seg(x, y, 0.5, 0.54, 0.5, 0.4, 0.032)) return DARK;
      if (seg(x, y, 0.5, 0.54, 0.6, 0.6, 0.032)) return DARK;
      if (circle(x, y, 0.5, 0.54, 0.026)) return BG;
      return WHITE;
    }
    return BG;
  }
  return null;
}

/**
 * mode: 'full'  fundo laranja em quadrado total
 *       'round' fundo laranja com cantos arredondados (PWA "any")
 *       'circle' recorte circular (ic_launcher_round)
 *       'fg'    só o desenho, fundo transparente (camada do ícone adaptativo)
 * scale: tamanho relativo do desenho (zona segura)
 */
function render(size, mode, scale) {
  const out = Buffer.alloc(size * size * 4);
  const SS = 3; // supersampling 3x3 (bordas suaves)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (px + (sx + 0.5) / SS) / size;
          const v = (py + (sy + 0.5) / SS) / size;
          let inside = true;
          if (mode === 'round') {
            const k = 0.21;
            const cx = Math.min(Math.max(u, k), 1 - k), cy = Math.min(Math.max(v, k), 1 - k);
            inside = Math.hypot(u - cx, v - cy) <= k;
          } else if (mode === 'circle') {
            inside = Math.hypot(u - 0.5, v - 0.5) <= 0.5;
          }
          if (!inside) continue;
          const x = (u - 0.5) / scale + 0.5, y = (v - 0.5) / scale + 0.5;
          let c = clock(x, y);
          if (!c) {
            if (mode === 'fg') continue;
            c = BG;
          }
          r += c[0]; g += c[1]; b += c[2]; a += 255;
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      if (a > 0) {
        const cov = a / 255;
        out[i] = Math.round(r / cov);
        out[i + 1] = Math.round(g / cov);
        out[i + 2] = Math.round(b / cov);
        out[i + 3] = Math.round(a / n);
      }
    }
  }
  return encodePng(size, out);
}

const save = (url, buf) => {
  writeFileSync(url, buf);
  console.log('gerado', url.pathname.split('/').slice(-3).join('/'));
};

// PWA
save(new URL('icon-192.png', PWA), render(192, 'round', 1));
save(new URL('icon-512.png', PWA), render(512, 'round', 1));
save(new URL('icon-maskable-512.png', PWA), render(512, 'full', 0.78));
save(new URL('apple-touch-icon.png', PWA), render(180, 'full', 1));

// Android: legado (48dp) e camada adaptativa (108dp)
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, k] of Object.entries(dens)) {
  const dir = new URL(`mipmap-${name}/`, RES);
  mkdirSync(dir, { recursive: true });
  save(new URL('ic_launcher.png', dir), render(Math.round(48 * k), 'round', 1));
  save(new URL('ic_launcher_round.png', dir), render(Math.round(48 * k), 'circle', 0.86));
  save(new URL('ic_launcher_foreground.png', dir), render(Math.round(108 * k), 'fg', 0.62));
}
