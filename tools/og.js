// node tools/og.js — 產生連結預覽圖 og.png（1200×630）：LINE、FB 等貼上網址時顯示的卡片圖。
// 爬蟲看不到網址 hash 裡的設定，所以這張是固定的代表圖；改了畫風再跑一次即可。
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { DEFAULTS, buildScene, renderFrame } from '../src/index.js';

const W = 200, H = 105, K = 6; // 200×105 放大 6 倍 = 1200×630
const S = buildScene({ ...DEFAULTS, birds: 2, fauna: 1.5 }, W, H), px = new Uint8ClampedArray(W * H * 4);
renderFrame(S, px, 1.2);

const raw = Buffer.alloc((W * K * 3 + 1) * H * K);
for (let y = 0, o = 0; y < H * K; y++) {
  raw[o++] = 0; // 每行的濾波類型：無
  for (let x = 0; x < W * K; x++) { const p = (((y / K) | 0) * W + ((x / K) | 0)) * 4; raw[o++] = px[p]; raw[o++] = px[p + 1]; raw[o++] = px[p + 2]; }
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W * K, 0); ihdr.writeUInt32BE(H * K, 4); ihdr[8] = 8; ihdr[9] = 2; // 8 bit RGB
writeFileSync('og.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
console.log('og.png', W * K, '×', H * K);
