// Генератор PNG-иконок PWA без внешних зависимостей.
// Запуск: node tools/generate-icons.js
// Рисует тот же логотип, что и в index.html: зелёный квадрат, белая ломаная и светлая точка.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BG = [0x05, 0x96, 0x69];
const LINE = [0xff, 0xff, 0xff];
const DOT = [0xa7, 0xf3, 0xd0];

const LOGO_LINE = [[8.5, 23.5], [14.5, 17], [19, 21.5], [27, 12.5]];
const LOGO_DOT = { x: 27, y: 12.5, r: 2.3 };
const LOGO_STROKE = 3;

function distToSegment(px, py, [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function insideRoundedRect(px, py, size, radius) {
  const r = radius;
  if (px >= r && px <= size - r) return true;
  if (py >= r && py <= size - r) return true;
  const cx = px < r ? r : size - r;
  const cy = py < r ? r : size - r;
  return Math.hypot(px - cx, py - cy) <= r;
}

function renderIcon(size, { rounded = true, logoScale = 1 } = {}) {
  const radius = rounded ? size * 0.28 : 0;
  const scale = (size / 36) * logoScale;
  const offset = (size - 36 * scale) / 2;
  const toCanvas = (x, y) => [offset + x * scale, offset + y * scale];
  const halfStroke = (LOGO_STROKE * scale) / 2;
  const dot = { x: offset + LOGO_DOT.x * scale, y: offset + LOGO_DOT.y * scale, r: LOGO_DOT.r * scale };

  const raw = Buffer.alloc(size * (size * 4 + 1));
  let p = 0;
  for (let y = 0; y < size; y++) {
    raw[p++] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const inBg = rounded ? insideRoundedRect(px, py, size, radius) : true;
      if (!inBg) {
        raw[p++] = 0; raw[p++] = 0; raw[p++] = 0; raw[p++] = 0;
        continue;
      }
      let color = BG;
      const [lx, ly] = [px, py];
      let onLine = false;
      for (let i = 0; i < LOGO_LINE.length - 1 && !onLine; i++) {
        const a = toCanvas(...LOGO_LINE[i]);
        const b = toCanvas(...LOGO_LINE[i + 1]);
        if (distToSegment(lx, ly, a, b) <= halfStroke) onLine = true;
      }
      if (onLine) color = LINE;
      else if (Math.hypot(px - dot.x, py - dot.y) <= dot.r) color = DOT;
      raw[p++] = color[0]; raw[p++] = color[1]; raw[p++] = color[2]; raw[p++] = 0xff;
    }
  }
  return encodePng(size, size, raw);
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, raw) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const outDir = path.resolve(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });

const targets = [
  ['icon-192.png', 192, { rounded: true }],
  ['icon-512.png', 512, { rounded: true }],
  ['icon-maskable-512.png', 512, { rounded: false, logoScale: 0.62 }],
  ['apple-touch-icon-180.png', 180, { rounded: false, logoScale: 0.78 }]
];

for (const [name, size, opts] of targets) {
  const png = renderIcon(size, opts);
  fs.writeFileSync(path.join(outDir, name), png);
  console.log(`${name}: ${png.length} bytes`);
}
