// Minimal PNG encoder + icon rasterizer (no dependencies).
import { deflateSync } from 'node:zlib';

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

export function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const hexRGB = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

/** Rasterize the app icon (same design as icon.svg, 64-unit viewbox) with 4x4 supersampling. */
export function renderIcon(size, { maskable = false } = {}) {
  const BG = hexRGB('#0f1419'), FG = hexRGB('#4fd1c5');
  const scale = maskable ? 0.72 : 1;          // keep artwork inside the maskable safe zone
  const off = (64 - 64 * scale) / 2;
  const pts = [[15, 34], [22, 34], [26, 22], [31, 38], [35, 27], [39, 34], [49, 34]];
  const segDist = (px, py, [ax, ay], [bx, by]) => {
    const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  };
  const inRoundRect = (x, y, x0, y0, w, h, r) => {
    if (x < x0 || y < y0 || x > x0 + w || y > y0 + h) return false;
    const cx = Math.max(x0 + r, Math.min(x, x0 + w - r)), cy = Math.max(y0 + r, Math.min(y, y0 + h - r));
    return Math.hypot(x - cx, y - cy) <= r;
  };
  const sample = (X, Y) => {
    // X,Y in 64-unit icon space
    const bg = maskable ? true : inRoundRect(X, Y, 0, 0, 64, 64, 14);
    if (!bg) return null;
    const x = (X - off) / scale, y = (Y - off) / scale;
    const lw = 1.5;
    const outer = inRoundRect(x, y, 10 - lw, 12 - lw, 44 + 2 * lw, 30 + 2 * lw, 4 + lw);
    const inner = inRoundRect(x, y, 10 + lw, 12 + lw, 44 - 2 * lw, 30 - 2 * lw, Math.max(0, 4 - lw));
    let fg = outer && !inner;
    for (let i = 0; i + 1 < pts.length && !fg; i++) if (segDist(x, y, pts[i], pts[i + 1]) <= 1.5) fg = true;
    if (inRoundRect(x, y, 26, 46, 12, 6, 2)) fg = true;
    return fg ? FG : BG;
  };
  const buf = Buffer.alloc(size * size * 4);
  const ss = 4;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const c = sample(((px + (sx + 0.5) / ss) / size) * 64, ((py + (sy + 0.5) / ss) / size) * 64);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const i = (py * size + px) * 4;
    if (a) { buf[i] = r / a; buf[i + 1] = g / a; buf[i + 2] = b / a; buf[i + 3] = (255 * a) / (ss * ss); }
  }
  return encodePNG(size, size, buf);
}
