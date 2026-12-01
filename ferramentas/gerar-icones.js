// Gera os ícones do app (PNG e ICO) sem bibliotecas externas.
// Uso: node ferramentas/gerar-icones.js
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const OUT = path.join(__dirname, "..", "icones");
fs.mkdirSync(OUT, { recursive: true });

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const BG1 = hex("#1E1640"), BG2 = hex("#0B0A14"), VIOLET = hex("#7C5CFF"), BLUE = hex("#5E8BE8"), GREEN = hex("#22D38A");

// Formas no sistema de 48x48 do logo, desenhado dentro de 512 com margem
function inRoundRect(x, y, rx, ry, w, h, r) {
  if (x < rx || y < ry || x > rx + w || y > ry + h) return false;
  const cx = Math.min(Math.max(x, rx + r), rx + w - r), cy = Math.min(Math.max(y, ry + r), ry + h - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function onPolyline(x, y, pts, half) { for (let i = 0; i < pts.length - 1; i++) if (distSeg(x, y, ...pts[i], ...pts[i + 1]) <= half) return true; return false; }
const ARROW = [[5, 22], [18, 13], [26, 17], [41, 6]], HEAD = [[35, 5], [42, 5], [42, 12]];

function sample(u, v) { // u,v em 0..1 do ícone; devolve [r,g,b,a]
  const X = u * 512, Y = v * 512;
  if (!inRoundRect(X, Y, 0, 0, 512, 512, 112)) return null;
  const lx = (X - 64) / 8, ly = (Y - 64) / 8; // coordenadas do logo
  if (onPolyline(lx, ly, HEAD, 1.75)) return GREEN;
  if (onPolyline(lx, ly, ARROW, 1.75)) { const t = Math.max(0, Math.min(1, (lx - 5) / 36)); return mix(VIOLET, GREEN, t); }
  if (inRoundRect(lx, ly, 30, 12, 8, 30, 3)) return GREEN;
  if (inRoundRect(lx, ly, 18, 20, 8, 22, 3)) return BLUE;
  if (inRoundRect(lx, ly, 6, 28, 8, 14, 3)) return VIOLET;
  return mix(BG1, BG2, v);
}
function render(size) {
  const ss = size <= 64 ? 6 : 3, buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const c = sample((x + (sx + .5) / ss) / size, (y + (sy + .5) / ss) / size);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const i = (y * size + x) * 4, n = ss * ss;
    if (a) { buf[i] = Math.round(r / a); buf[i + 1] = Math.round(g / a); buf[i + 2] = Math.round(b / a); }
    buf[i + 3] = Math.round(255 * a / n);
  }
  return buf;
}
function crc32(b) { let c, crc = 0xffffffff; for (let n = 0; n < b.length; n++) { c = (crc ^ b[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(size) {
  const rgba = render(size), raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const pngs = {};
for (const s of [16, 32, 48, 192, 256, 512]) { pngs[s] = png(s); }
fs.writeFileSync(path.join(OUT, "icone-192.png"), pngs[192]);
fs.writeFileSync(path.join(OUT, "icone-512.png"), pngs[512]);
// ICO com PNGs dentro (aceito pelo Windows Vista em diante)
const sizes = [16, 32, 48, 256], head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => { const e = 6 + i * 16, d = pngs[s]; head[e] = s >= 256 ? 0 : s; head[e + 1] = s >= 256 ? 0 : s; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(d.length, e + 8); head.writeUInt32LE(off, e + 12); off += d.length; });
fs.writeFileSync(path.join(OUT, "icone.ico"), Buffer.concat([head, ...sizes.map(s => pngs[s])]));
// Ícone grande para o Android (usado pelo @capacitor/assets)
const ASSETS = path.join(__dirname, "..", "assets");
fs.mkdirSync(ASSETS, { recursive: true });
fs.writeFileSync(path.join(ASSETS, "icon-only.png"), png(1024));
console.log("Ícones criados em", OUT, "e", ASSETS);
