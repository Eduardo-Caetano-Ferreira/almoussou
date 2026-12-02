// Gera os ícones PNG (sem dependências) em public/icons.
// Uso: npm run icons
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('../public/icons/', import.meta.url);
mkdirSync(OUT, { recursive: true });

// --- encoder PNG mínimo (RGBA 8 bits) ---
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
const png = (size, pixel) => {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x / size, y / size);
      raw.set([r, g, b, a], y * (size * 4 + 1) + 1 + x * 4);
    }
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

// --- desenho: fundo + relógio ---
const BG = [15, 23, 42, 255];
const GREEN = [34, 197, 94, 255];
const WHITE = [255, 255, 255, 255];

const distSeg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

// scale < 1 deixa o desenho dentro da "safe zone" do ícone maskable.
const draw = (scale, rounded) => (u, v) => {
  if (rounded) {
    // cantos arredondados transparentes
    const r = 0.21;
    const cx = Math.min(Math.max(u, r), 1 - r), cy = Math.min(Math.max(v, r), 1 - r);
    if (Math.hypot(u - cx, v - cy) > r) return [0, 0, 0, 0];
  }
  const x = (u - 0.5) / scale + 0.5, y = (v - 0.5) / scale + 0.5;
  const d = Math.hypot(x - 0.5, y - 0.52);
  if (Math.abs(d - 0.29) < 0.027) return GREEN;
  if (x > 0.46 && x < 0.54 && y > 0.14 && y < 0.21) return GREEN;
  if (distSeg(x, y, 0.5, 0.52, 0.5, 0.35) < 0.026) return WHITE;
  if (distSeg(x, y, 0.5, 0.52, 0.62, 0.585) < 0.026) return WHITE;
  return BG;
};

const files = {
  'icon-192.png': png(192, draw(1, true)),
  'icon-512.png': png(512, draw(1, true)),
  'icon-maskable-512.png': png(512, draw(0.72, false)),
  'apple-touch-icon.png': png(180, draw(1, false)), // iOS aplica o próprio arredondamento
};
for (const [name, buf] of Object.entries(files)) {
  writeFileSync(new URL(name, OUT), buf);
  console.log('gerado', name);
}
