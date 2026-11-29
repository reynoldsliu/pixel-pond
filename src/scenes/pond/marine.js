// 海洋生態（海岸與海洋）：每個場景一種主角 —— 一群海豚、一兩隻鯊魚，或（只在海洋）一頭鯨魚。
// 每隻沿一個扁橢圓游，5 秒一圈，影片頭尾接得起來：
//   海豚：水下剪影 → 浮上水面露出背鰭 → 躍出水面（出水、入水濺起水花）
//   鯊魚：水下剪影；有一段時間背鰭和尾鰭尖劃開水面、身後拖一道白色水痕
//   鯨魚：游得慢；浮上來露出背脊、噴出水柱 → 背脊往前滾 → 尾鰭慢慢舉出水面（水從尾鰭邊緣滴下）→ 用力拍下 → 大水花、一圈白色浪花散開
//   低機率事件（cfg.rare %）：一隻海豚停在原地頂球 —— 球一直在海面上方：沒頂的時候浮在水面，頂起來時照拋物線落下
// 用自己的亂數，不換掉整張畫。
import { LOOP } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { rng, shade } from '../../core/color.js';
import { envK } from '../../sprites/library.js';

// 側面（面向右），每格一個像素
const DOLPHIN = ['......dd......', '.....ddd......', 't..ddddddddd..', 'ttddddddddddbb', 't..llllllll...'];
const DOLPHIN_C = { d: [86, 98, 112], l: [190, 198, 206], b: [70, 80, 92], t: [76, 88, 100] };
const BALL = [[230, 60, 60], [250, 250, 245], [70, 130, 230], [250, 210, 60]];
const WHALE = [64, 72, 84], SHARK = [70, 78, 88], SPRAY = [236, 246, 250];
// 鯨魚尾鰭的節奏（u）：舉起 → 停在空中滴水 → 拍下 → 水花
const FLUKE = { rise: 0.62, top: 0.72, fall: 0.8, slap: 0.84 };

export function buildMarine(S) {
  const { cfg, W, hz, GH, s, wIdx, depth, water, distW, sea, habitat } = S;
  if (!sea || !wIdx.length) return { marine: [] };
  const R = rng(cfg.seed * 23 + 11), roll = R();
  const kind = habitat === 'ocean' && roll < 0.3 ? 'whale' : roll < 0.65 ? 'dolphin' : 'shark';
  const n = kind === 'whale' ? 1 : kind === 'dolphin' ? 2 + ((R() * 2) | 0) : 1 + ((R() * 2) | 0);
  const ballAt = kind === 'dolphin' && R() * 100 < cfg.rare ? 0 : -1; // 低機率：第一隻海豚頂球
  const offshore = (kind === 'whale' ? 24 : 16) * s; // 海洋動物待在外海：整圈路線都離岸這麼遠（不游到沙灘邊）
  const ok = (x, y) => { const i = Math.round(y) * W + Math.round(x); return x >= 0 && x < W && water[i] && distW[i] >= offshore; };
  const list = [], z = Math.max(1, Math.round(s));
  for (let k = 0; k < n; k++) for (let tries = 0; tries < 300; tries++) {
    const i = wIdx[(R() * wIdx.length) | 0], x = i % W, y = (i / W) | 0;
    if (y < hz + GH * (kind === 'whale' ? 0.2 : 0.15) || y > hz + GH * 0.8 || depth[i] < 6 * s) continue;
    const len = Math.round({ dolphin: 14, shark: 20, whale: 42 }[kind] * s), ax = (kind === 'whale' ? 10 + R() * 6 : 14 + R() * 14) * s, ay = ax * 0.14;
    if (![...Array(16).keys()].every(q => ok(x + Math.cos(q * TAU / 16) * (ax + len * 0.6), y + Math.sin(q * TAU / 16) * ay))) continue;
    if (list.some(m => Math.abs(m.y - y) < 6 * s && Math.abs(m.x - x) < m.ax + ax + len)) continue;
    // 同一群的時間只錯開一點點，看起來是一起游
    list.push({ x, y, ax, ay, dir: R() < 0.5 ? 1 : -1, off: kind === 'dolphin' ? k * 0.35 + R() * 0.2 : R() * LOOP, kind, ball: k === ballAt, z, len });
    break;
  }
  return { marine: list };
}

// u：這隻在自己 5 秒循環裡的位置（0–1）。海豚 u = 0.775 時剛好在橢圓最下緣、橫著游（躍出的那一刻）
const uOf = (m, t) => (((t + m.off) % LOOP) + LOOP) % LOOP / LOOP;
const at = (m, t) => {
  const u = uOf(m, t);
  if (m.ball) return { u, x: m.x, y: m.y, face: m.dir }; // 頂球的海豚停在原地
  const a = TAU * (u - 0.775) + Math.PI / 2;
  return { u, x: Math.round(m.x + Math.cos(a) * m.ax * m.dir), y: Math.round(m.y + Math.sin(a) * m.ay), face: -Math.sin(a) * m.dir >= 0 ? 1 : -1 };
};
// 頂球的節奏：0–0.15 在球下方的水裡；0.15–0.25 浮上來把球頂起；0.25–0.75 立在水面上頂球（球跳 4 次）；
// 0.75–0.85 慢慢沉下去、球落回水面；之後球浮在水面上輕輕晃
const BALL_UP = 0.15, BALL_TOP = 0.25, BALL_DOWN = 0.75, BALL_GONE = 0.85, HOPS = 4;
function ballPose(m, u) {
  const z = m.z, full = DOLPHIN[0].length - 4; // 立起來時露出水面的高度（格）
  const rise = u < BALL_UP || u >= BALL_GONE ? 0 : u < BALL_TOP ? (u - BALL_UP) / (BALL_TOP - BALL_UP) : u < BALL_DOWN ? 1 : 1 - (u - BALL_DOWN) / (BALL_GONE - BALL_DOWN);
  const nose = Math.round(rise * full) * z; // 吻部離水面多高（px）
  let hop = 0;
  if (u >= BALL_TOP && u < BALL_DOWN) { // 拋物線：每跳一次 τ 從 0 到 1，高度 4H·τ(1−τ)，落下剛好碰到吻部
    const tau = ((u - BALL_TOP) / (BALL_DOWN - BALL_TOP) * HOPS) % 1;
    hop = Math.round(4 * 4 * z * tau * (1 - tau));
  }
  const bob = !nose && Math.sin(u * TAU * 2) > 0.3 ? -1 : 0; // 浮在水面上時被浪輕輕抬起，只往上、不沉下去
  return { rise, nose, ballY: m.y - Math.max(nose, 0) - hop - 2 * z + bob }; // 球心永遠在水面上方（球底 ≥ 水面）
}

// 色號階段：水下剪影（壓暗兩階）、貼著水面游時的白色水痕
export function toneMarine(S, { t, idx, put }) {
  const { W, H, water } = S;
  const darken = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] && idx[y * W + x] <= 6) idx[y * W + x] = Math.max(0, idx[y * W + x] - 2); };
  for (const m of S.marine) {
    const { u, x, y, face } = at(m, t);
    if (m.ball && ballPose(m, u).rise > 0) continue; // 立在水面上
    if (m.kind === 'dolphin' && !m.ball && u >= 0.7 && u < 0.85) continue; // 在空中
    const L = m.len, th = Math.max(1, Math.round(L / (m.kind === 'whale' ? 6 : 7)));
    for (let k = 0; k < L; k++) { // 身體：中間粗、頭尾細；尾巴分岔
      const w = Math.round(th * Math.sin(Math.PI * (k + 1) / (L + 1))) || (k > L - 3 ? 1 : 0);
      for (let d = -w; d <= w; d++) darken(x - face * k + (L >> 1) * face, y + d);
    }
    for (const d of [-1, 1]) darken(x - face * (L >> 1) - face, y + d * (th + 1));
    const surf = m.kind === 'shark' ? u >= 0.25 && u < 0.75 : m.kind === 'whale' ? u >= 0.3 && u < 0.6 : !m.ball && u >= 0.55 && u < 0.7;
    if (surf) for (let k = 2; k < L; k += 2) put(x - face * (k + (L >> 2)), y - 1 + (k % 4 ? 1 : 0), 9);
    if (m.kind === 'whale' && u >= FLUKE.slap) { // 尾鰭拍下之後：一圈白色浪花往外散開
      const v = (u - FLUKE.slap) / (1 - FLUKE.slap), r = 2 + v * 12 * m.z, tx = x - face * ((L >> 1) - 2);
      for (let a = 0; a < 28; a++) if ((a + Math.floor(v * 6)) % 3) put(Math.round(tx + Math.cos(a / 28 * TAU) * r), Math.round(y + Math.sin(a / 28 * TAU) * r * 0.3), 9);
    }
  }
}

// 顏色階段：露出水面的部分
export { ballPose, uOf };
export function paintMarine(S, out, { t, pset }) {
  const k = envK(S.C);
  const block = (x, y, z, c) => { for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) pset(x + a, y + b, c); };
  const splash = (x, y, v, z, size = 1) => { // v：0 → 1 水花散開落下（不低於水面）；size：大小倍數
    const n = 3 * size;
    for (let j = -n; j <= n; j++) pset(x + j * z * (1 + v), y - Math.round((1 - (2 * v - 1) ** 2) * 4 * size * z * (1 - Math.abs(j) / (n + 1))), SPRAY);
  };
  for (const m of S.marine) {
    const { u, x, y, face } = at(m, t), z = m.z;
    const fin = (fx, h, col) => { for (let r = 0; r < h; r++) for (let c = 0; c <= r; c++) pset(fx - face * c, y - h + r, shade(col, k)); };

    if (m.ball) {
      const { rise, nose, ballY } = ballPose(m, u), cols = DOLPHIN[0].length;
      if (rise > 0) { // 直立：只畫水面以上那段（吻部朝上），尾巴在水裡拍出水花
        for (let c = 0; c < cols; c++) for (let r = 0; r < DOLPHIN.length; r++) {
          const ch = DOLPHIN[r][c], hy = y - nose + (cols - 1 - c) * z; // 吻部（最後一欄）在水面上 nose px，往下是身體
          if (ch === '.' || hy > y - z) continue;
          block(x + (r - 2) * z, hy, z, shade(DOLPHIN_C[ch], k));
        }
        splash(x, y, (u * 8) % 1, z);
      }
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) block(x + z + a * z, ballY + b * z, z, BALL[(a + 1 + (b + 1) * 2 + Math.floor(u * 24)) & 3]);
      continue;
    }
    if (m.kind === 'shark') { // 背鰭（高）＋ 尾鰭尖（矮），一起劃開水面
      if (u >= 0.25 && u < 0.75) { fin(x, 3 * z + 1, SHARK); fin(x - face * Math.round(m.len * 0.55), z + 1, SHARK); }
      continue;
    }
    if (m.kind === 'whale') {
      const L = m.len;
      if (u >= 0.3 && u < 0.6) { // 背脊：從頭往尾慢慢滾出水面（露出的那段往後移）
        const v = (u - 0.3) / 0.3, from = Math.round(L * (0.1 + v * 0.5)), span = Math.round(L * 0.35);
        for (let c = 0; c < span; c++) {
          const px = x + face * ((L >> 1) - from - c), h = Math.round(Math.sin(Math.PI * c / span) * 2 * z);
          for (let r = 0; r <= h; r++) pset(px, y - r, shade(r === h ? mix3(WHALE, 1.25) : WHALE, k));
        }
        if (u < 0.42) { // 噴氣：水柱往上、散成兩朵
          const w = (u - 0.3) / 0.12, hx = x + face * ((L >> 1) - Math.round(L * 0.15)), top = Math.round(w * 9 * z);
          for (let r = 0; r < top; r++) pset(hx + (r > top * 0.6 ? (r % 2 ? 1 : -1) * Math.round((r - top * 0.6) / 2) : 0), y - 1 - r, SPRAY);
        }
      } else if (u >= FLUKE.rise && u < FLUKE.slap) { // 尾鰭：慢慢舉起 → 停在空中 → 很快拍下
        const ease = v => v * v * (3 - 2 * v);
        const lift = u < FLUKE.top ? ease((u - FLUKE.rise) / (FLUKE.top - FLUKE.rise)) : u < FLUKE.fall ? 1 : 1 - ((u - FLUKE.fall) / (FLUKE.slap - FLUKE.fall)) ** 2;
        const h = Math.round(lift * 9 * z), tx = x - face * ((L >> 1) - 2), top = y - h, span = 7 * z;
        for (let r = 0; r < h; r++) { const w = Math.max(1, Math.round(z * (1.8 - 0.9 * r / Math.max(1, h)))); for (let c = -w; c <= w; c++) pset(tx + c, y - r, shade(c * face > 0 ? mix3(WHALE, 1.25) : WHALE, k)); } // 尾柄：粗、往上變細，受光面亮
        for (let c = -span; c <= span; c++) { // 兩片尾葉：尖端往上翹、中間有缺刻；底面（朝觀眾）比較淺
          const a = Math.abs(c) / span, ly = top - Math.round(a * a * 2.5 * z) + (c === 0 ? 1 : 0);
          for (let d = 0; d <= Math.max(1, Math.round(z * (2.6 - 1.9 * a))); d++) if (ly + d < y) pset(tx + c, ly + d, shade(d ? mix3(WHALE, 1.7) : WHALE, k));
        }
        if (h > 2 * z) for (const tip of [-span, span]) for (let j = 0; j < 2; j++) { // 水從尾葉尖端滴下
          const f = (u * 23 + j * 0.5 + (tip > 0 ? 0.25 : 0)) % 1, ty = top - Math.round(2.5 * z) + 1;
          pset(tx + tip, Math.round(ty + f * (y - ty)), SPRAY);
        }
        if (u < FLUKE.rise + 0.03) splash(tx, y, (u - FLUKE.rise) / 0.03, z); // 出水
      } else if (u >= FLUKE.slap && u < FLUKE.slap + 0.1) { // 拍下：大水花
        splash(x - face * ((L >> 1) - 2), y, (u - FLUKE.slap) / 0.1, z, 2);
      }
      continue;
    }
    // 海豚
    if (u >= 0.55 && u < 0.7) { fin(x, 2 * z + 1, DOLPHIN_C.d); continue; } // 浮上水面：露出背鰭
    if (u >= 0.7 && u < 0.85) { // 躍出：拋物線，上升時頭朝上、下降時頭朝下
      const v = (u - 0.7) / 0.15, lift = Math.round(Math.sin(Math.PI * v) * 12 * z), tilt = (v < 0.5 ? -1 : 1) * 0.35 * (1 - Math.sin(Math.PI * v) * 0.5);
      const w = DOLPHIN[0].length;
      for (let r = 0; r < DOLPHIN.length; r++) for (let c = 0; c < w; c++) {
        const ch = DOLPHIN[r][c]; if (ch === '.') continue;
        const py = y - lift - (DOLPHIN.length - r) * z + Math.round((c - w / 2) * tilt) * z;
        if (py < y) block(x + (c - w / 2) * face * z, py, z, shade(DOLPHIN_C[ch], k)); // 水面以下的部分不畫
      }
      if (v < 0.25) splash(x - face * 4 * z, y, v * 4, z); // 出水
      if (v > 0.75) splash(x + face * 4 * z, y, (v - 0.75) * 4, z); // 入水
    }
  }
}
const mix3 = (c, f) => c.map(v => Math.min(255, v * f));
