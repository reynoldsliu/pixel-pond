// 逐格看動畫（不用瀏覽器）：把場景某一塊在幾個時間點的畫面放大、排成一張 PNG，用來檢查動作、比例、時機。
// 改了任何會動的東西，都先用這個看過再交差。
//
//   node tools/frames.js out.png '<JSON>'
//
// JSON 欄位：
//   cfg    場景設定（蓋在 DEFAULTS 上），例 {"habitat":"ocean"}；seed 不給就從 seed0（預設 1）往上找
//   find   JS 運算式（參數 S = 場景），回傳要看的東西 { x, y, ... }；找不到（falsy）就換下一個 seed
//          例 "S.marine.find(m => m.kind === 'whale' && !m.lobtail)"
//   times  秒數陣列，或 JS 運算式（參數 T = find 找到的東西），例 "[0.2,0.5,0.8].map(u => ((u*5 - T.off) % 5 + 5) % 5)"
//   W, H   場景大小（預設 480×270）；half 取景半徑（px）；Z 放大倍數；cols 每列幾格；dx, dy 取景中心偏移
// 例：
//   node tools/frames.js /tmp/whale.png '{"cfg":{"habitat":"ocean"},"find":"S.marine.find(m=>m.kind===\"whale\")","times":"[0.25,0.5,0.6,0.7,0.78,0.86].map(u=>((u*5-T.off)%5+5)%5)","half":36,"Z":3,"dx":14,"dy":-8}'
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { DEFAULTS, buildScene, renderFrame } from '../src/index.js';

const [, , file, specJson] = process.argv;
if (!file || !specJson) { console.error('usage: node tools/frames.js out.png \'{"cfg":{...},"find":"...","times":[...]}\''); process.exit(1); }
const spec = JSON.parse(specJson), W = spec.W || 480, H = spec.H || 270, Z = spec.Z || 4, half = spec.half || 30, cols = spec.cols || 6;
let S, target;
for (let seed = spec.seed0 || 1; seed < 200; seed++) {
  S = buildScene({ ...DEFAULTS, seed, ...spec.cfg }, W, H);
  target = new Function('S', 'return ' + (spec.find || `({ x: ${W / 2}, y: ${H / 2} })`))(S);
  if (target) { console.log('seed', S.cfg.seed, JSON.stringify(target).slice(0, 160)); break; }
  if (spec.cfg?.seed !== undefined) break;
}
if (!target) { console.error('find matched nothing'); process.exit(1); }
const times = typeof spec.times === 'string' ? new Function('T', 'return ' + spec.times)(target) : spec.times;
const tw = half * 2 * Z, OW = cols * tw, OH = Math.ceil(times.length / cols) * tw;
const img = Buffer.alloc(OW * OH * 3, 30), buf = new Uint8ClampedArray(W * H * 4);
times.forEach((t, k) => {
  renderFrame(S, buf, t);
  const ox = (k % cols) * tw, oy = Math.floor(k / cols) * tw, cx = Math.round(target.x + (spec.dx || 0)), cy = Math.round(target.y + (spec.dy || 0));
  for (let y = 0; y < half * 2; y++) for (let x = 0; x < half * 2; x++) {
    const sx = cx - half + x, sy = cy - half + y;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
    const s = (sy * W + sx) * 4;
    for (let a = 0; a < Z; a++) for (let b = 0; b < Z; b++) { const d = ((oy + y * Z + b) * OW + ox + x * Z + a) * 3; img[d] = buf[s]; img[d + 1] = buf[s + 1]; img[d + 2] = buf[s + 2]; }
  }
  for (let i = 0; i < tw; i++) { img.fill(0, (oy * OW + ox + i) * 3, (oy * OW + ox + i) * 3 + 3); img.fill(0, ((oy + i) * OW + ox) * 3, ((oy + i) * OW + ox) * 3 + 3); } // 格線
});
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let x = 0xffffffff; for (const v of b) x = table[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.alloc((OW * 3 + 1) * OH);
for (let y = 0; y < OH; y++) img.copy(raw, y * (OW * 3 + 1) + 1, y * OW * 3, (y + 1) * OW * 3);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(OW, 0); ihdr.writeUInt32BE(OH, 4); ihdr[8] = 8; ihdr[9] = 2;
writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('times', times.map(t => t.toFixed(2)).join(' '), '→', file);
