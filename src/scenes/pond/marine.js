// 海洋生態（海岸與海洋）：一群海豚或一兩隻鯊魚。每隻沿一個扁橢圓游，5 秒一圈，影片頭尾接得起來：
//   大部分時間是水下的暗色剪影 → 浮上水面（露出背鰭）→ 海豚躍出水面（濺起水花）、鯊魚背鰭劃開水面。
//   低機率事件（cfg.rare %）：其中一隻海豚改成立在水面上頂球。
// 用自己的亂數，不換掉整張畫。
import { LOOP } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { rng, shade } from '../../core/color.js';
import { envK } from '../../sprites/library.js';

// 側面（面向右），每格一個像素。d 深灰、l 淺灰腹部、b 吻部、t 尾鰭
const DOLPHIN = ['......dd......', '.....ddd......', 't..ddddddddd..', 'ttddddddddddbb', 't..llllllll...'];
const DOLPHIN_C = { d: [86, 98, 112], l: [190, 198, 206], b: [70, 80, 92], t: [76, 88, 100] };
const BALL = [[230, 60, 60], [250, 250, 245], [70, 130, 230], [250, 210, 60]];

export function buildMarine(S) {
  const { cfg, W, hz, GH, s, wIdx, depth, water, sea } = S;
  if (!sea || !wIdx.length) return { marine: [] };
  const R = rng(cfg.seed * 23 + 11), dolphins = R() < 0.5, n = dolphins ? 2 + ((R() * 2) | 0) : 1 + ((R() * 2) | 0), list = [];
  const ballAt = dolphins && R() * 100 < cfg.rare ? 0 : -1; // 低機率：第一隻海豚頂球
  const ok = (x, y) => x >= 0 && x < W && water[Math.round(y) * W + Math.round(x)];
  for (let k = 0; k < n; k++) for (let tries = 0; tries < 200; tries++) {
    const i = wIdx[(R() * wIdx.length) | 0], x = i % W, y = (i / W) | 0;
    if (y < hz + GH * 0.15 || y > hz + GH * 0.8 || depth[i] < 6 * s) continue;
    const ax = (14 + R() * 14) * s, ay = ax * 0.14;
    if (![0, 1, 2, 3].every(q => ok(x + Math.cos(q * TAU / 4) * (ax + 8 * s), y + Math.sin(q * TAU / 4) * ay))) continue;
    if (list.some(m => Math.abs(m.y - y) < 6 * s && Math.abs(m.x - x) < m.ax + ax)) continue;
    // 群體的時間錯開一點點，看起來是一起游
    list.push({ x, y, ax, ay, dir: R() < 0.5 ? 1 : -1, off: dolphins ? k * 0.35 + R() * 0.2 : R() * LOOP, kind: dolphins ? 'dolphin' : 'shark', ball: k === ballAt, z: Math.max(1, Math.round(s)), len: Math.round((dolphins ? 14 : 20) * s) });
    break;
  }
  return { marine: list };
}

// u：這隻在自己 5 秒循環裡的位置（0–1）。0.55–0.7 浮上水面、0.7–0.85 躍出（海豚）。中間 0.775 時剛好在橢圓最下緣、橫著游
const at = (m, t) => {
  const u = (((t + m.off) % LOOP) + LOOP) % LOOP / LOOP, a = TAU * (u - 0.775) + Math.PI / 2;
  const x = m.x + Math.cos(a) * m.ax * m.dir, y = m.y + Math.sin(a) * m.ay, face = -Math.sin(a) * m.dir >= 0 ? 1 : -1;
  return { u, x: Math.round(x), y: Math.round(y), face };
};

// 色號階段：水下剪影（壓暗兩階），浮上水面那段有一條白色水痕
export function toneMarine(S, { t, idx, put }) {
  const { W, H, water } = S;
  const darken = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] && idx[y * W + x] <= 6) idx[y * W + x] = Math.max(0, idx[y * W + x] - 2); };
  for (const m of S.marine) {
    const { u, x, y, face } = at(m, t);
    if (m.ball && u >= 0.55 && u < 0.95) continue;
    if (m.kind === 'dolphin' && u >= 0.7 && u < 0.85) continue; // 在空中
    const L = m.len, th = Math.max(1, Math.round(L / 7));
    for (let k = 0; k < L; k++) { // 身體：中間粗、頭尾細；尾巴分岔
      const w = Math.round(th * Math.sin(Math.PI * (k + 1) / (L + 1))) || (k > L - 3 ? 1 : 0);
      for (let d = -w; d <= w; d++) darken(x - face * k + (L >> 1) * face, y + d);
    }
    darken(x - face * (L >> 1) - face, y - th - 1); darken(x - face * (L >> 1) - face, y + th + 1);
    if (m.kind === 'shark' ? u >= 0.25 && u < 0.75 : u >= 0.55 && u < 0.7) // 貼著水面游：身後拖一道白色水痕
      for (let k = 2; k < L; k += 2) put(x - face * (k + (L >> 2)), y - 1 + (k % 4 ? 1 : 0), 9);
  }
}

// 顏色階段：露出水面的背鰭、躍出水面的海豚與水花、頂球
export function paintMarine(S, out, { t, pset }) {
  const k = envK(S.C);
  const splash = (x, y, v, z) => { // v：0 → 1 水花散開落下
    for (let j = -3; j <= 3; j++) pset(x + j * z * (1 + v), y - Math.round((1 - (2 * v - 1) ** 2) * 4 * z * (1 - Math.abs(j) / 4)), [236, 246, 250]);
  };
  for (const m of S.marine) {
    const { u, x, y, face } = at(m, t), z = m.z;
    const fin = (h, col) => { for (let r = 0; r < h; r++) for (let c = 0; c <= r; c++) pset(x - face * c, y - h + r, shade(col, k)); };
    if (m.ball && u >= 0.55 && u < 0.95) { // 頂球：海豚直立在水面上、尾巴拍水，球在吻部上一跳一跳
      const v = (u - 0.55) / 0.4, rows = DOLPHIN[0].length, hop = Math.round(Math.abs(Math.sin(v * TAU * 3)) * 3 * z);
      for (let c = 0; c < rows; c++) for (let r = 0; r < DOLPHIN.length; r++) {
        const ch = DOLPHIN[r][c]; if (ch === '.' || c < 4) continue;
        for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) pset(x + (r - 2) * z + a, y - (c - 4) * z + b, shade(DOLPHIN_C[ch], k));
      }
      const top = y - (rows - 5) * z - 2 * z - hop, bx = x + z; // 球心：吻部（第 4 列）正上方，彈起時離開、落下時剛好碰到
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let p = 0; p < z; p++) for (let q = 0; q < z; q++) pset(bx + a * z + p, top + b * z + q, BALL[(a + 1 + (b + 1) * 2 + Math.floor(v * 12)) & 3]);
      splash(x, y + 1, (v * 6) % 1, z);
      continue;
    }
    if (m.kind === 'shark') { if (u >= 0.25 && u < 0.75) fin(3 * z + 1, [70, 78, 88]); continue; }
    if (u >= 0.55 && u < 0.7) { fin(2 * z + 1, [86, 98, 112]); continue; } // 浮上水面：露出背鰭
    if (u >= 0.7 && u < 0.85) { // 躍出：拋物線，上升時頭朝上、下降時頭朝下
      const v = (u - 0.7) / 0.15, lift = Math.round(Math.sin(Math.PI * v) * 12 * z), tilt = (v < 0.5 ? -1 : 1) * 0.35 * (1 - Math.sin(Math.PI * v) * 0.5);
      const w = DOLPHIN[0].length;
      for (let r = 0; r < DOLPHIN.length; r++) for (let c = 0; c < w; c++) {
        const ch = DOLPHIN[r][c]; if (ch === '.') continue;
        const cx = (c - w / 2) * face, dy = Math.round((c - w / 2) * tilt);
        for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) pset(x + cx * z + a, y - lift - (DOLPHIN.length - r) * z + dy * z + b, shade(DOLPHIN_C[ch], k));
      }
      if (v < 0.25) splash(x - face * 4 * z, y, v * 4, z); // 出水
      if (v > 0.75) splash(x + face * 4 * z, y, (v - 0.75) * 4, z); // 入水
    }
  }
}
