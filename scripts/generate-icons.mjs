import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../public/icons');
mkdirSync(outDir, { recursive: true });

const BG = [247, 244, 239, 255];
const BORDER = [59, 54, 48, 255];
const GRID = [217, 208, 194, 255];
const COLORS = [
  [243, 205, 189, 255],
  [207, 227, 207, 255],
  [233, 226, 176, 255],
  [201, 220, 239, 255],
  [217, 210, 236, 255],
  [240, 205, 214, 255],
];

const RECTS = [
  [0, 0, 2, 2, 0],
  [2, 0, 3, 2, 1],
  [0, 2, 1, 3, 4],
  [1, 2, 2, 2, 2],
  [3, 2, 2, 3, 3],
  [1, 4, 2, 1, 5],
];

function createCanvas(size) {
  const data = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    data[i * 4] = BG[0];
    data[i * 4 + 1] = BG[1];
    data[i * 4 + 2] = BG[2];
    data[i * 4 + 3] = 255;
  }
  return { size, data };
}

function setPixel(canvas, x, y, color) {
  if (x < 0 || y < 0 || x >= canvas.size || y >= canvas.size) return;
  const offset = (y * canvas.size + x) * 4;
  canvas.data[offset] = color[0];
  canvas.data[offset + 1] = color[1];
  canvas.data[offset + 2] = color[2];
  canvas.data[offset + 3] = color[3] ?? 255;
}

function insideRounded(x, y, rx, ry, w, h, r) {
  const nearestX = Math.max(rx + r, Math.min(x, rx + w - r - 1));
  const nearestY = Math.max(ry + r, Math.min(y, ry + h - r - 1));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy <= r * r;
}

function fillRounded(canvas, rx, ry, w, h, r, color) {
  for (let y = Math.floor(ry); y < Math.ceil(ry + h); y += 1) {
    for (let x = Math.floor(rx); x < Math.ceil(rx + w); x += 1) {
      if (insideRounded(x + 0.5, y + 0.5, rx, ry, w, h, r)) {
        setPixel(canvas, x, y, color);
      }
    }
  }
}

function strokeLine(canvas, x1, y1, x2, y2, width, color) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  for (let step = 0; step <= steps; step += 1) {
    const t = steps === 0 ? 0 : step / steps;
    const cx = x1 + (x2 - x1) * t;
    const cy = y1 + (y2 - y1) * t;
    fillRounded(canvas, cx - width / 2, cy - width / 2, width, width, width / 2, color);
  }
}

function drawIcon(size, { maskable = false } = {}) {
  const canvas = createCanvas(size);
  const margin = maskable ? size * 0.16 : size * 0.09;
  const gridSize = size - margin * 2;
  const cell = gridSize / 5;
  const radius = Math.max(2, size * 0.022);
  const border = Math.max(2, size * 0.014);

  fillRounded(
    canvas,
    margin - border,
    margin - border,
    gridSize + border * 2,
    gridSize + border * 2,
    radius * 1.4,
    [238, 232, 221, 255],
  );

  for (let i = 0; i <= 5; i += 1) {
    const position = margin + i * cell;
    strokeLine(canvas, position, margin, position, margin + gridSize, Math.max(1, size * 0.004), GRID);
    strokeLine(canvas, margin, position, margin + gridSize, position, Math.max(1, size * 0.004), GRID);
  }

  for (const [gx, gy, gw, gh, colorIndex] of RECTS) {
    const x = margin + gx * cell + border;
    const y = margin + gy * cell + border;
    const w = gw * cell - border * 2;
    const h = gh * cell - border * 2;
    fillRounded(canvas, x, y, w, h, radius * 1.6, BORDER);
    fillRounded(
      canvas,
      x + border,
      y + border,
      w - border * 2,
      h - border * 2,
      radius,
      COLORS[colorIndex],
    );
  }

  return canvas;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(canvas) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(canvas.size, 0);
  header.writeUInt32BE(canvas.size, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc(canvas.size * (canvas.size * 4 + 1));
  for (let y = 0; y < canvas.size; y += 1) {
    raw[y * (canvas.size * 4 + 1)] = 0;
    canvas.data.copy(raw, y * (canvas.size * 4 + 1) + 1, y * canvas.size * 4, (y + 1) * canvas.size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const outputs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, false],
];

for (const [name, size, maskable] of outputs) {
  const png = encodePng(drawIcon(size, { maskable }));
  writeFileSync(resolve(outDir, name), png);
  console.log(`${name}: ${png.length} bytes`);
}
