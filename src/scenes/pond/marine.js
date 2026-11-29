// 海洋生態（海岸與海洋）：每個場景一種主角 —— 一群海豚、一兩隻鯊魚，或（只在海洋）一頭鯨魚。
// 每隻沿一個扁橢圓游，5 秒一圈，影片頭尾接得起來：
//   海豚：水下剪影 → 浮上水面露出背鰭 → 躍出水面（出水、入水濺起水花）
//   鯊魚：水下剪影；有一段時間背鰭和尾鰭尖劃開水面、身後拖一道白色水痕
//   鯨魚：游得慢；浮上來露出背脊、噴出水柱 → 背脊往前滾 → 停下來（拍尾時不前進）：尾巴（側面看）像槓桿一樣舉出水面、
//         水從尾鰭滴下 → 往後用力拍下 → 大水花、一圈白色浪花散開 → 再繼續游
//   游的方向：任何方向的扁橢圓（離水平最多 30°，因為身體是側面畫的）；水下剪影順著前進方向
//   低機率事件（cfg.rare %）：一隻海豚停在原地頂球 —— 球一直在海面上方：沒頂的時候浮在水面，頂起來時照拋物線落下
// 用自己的亂數，不換掉整張畫。
import { LOOP } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { rng, shade } from '../../core/color.js';
import { envK } from '../../sprites/library.js';
import { heading, project, travel, orbitPts, pathOk } from './motion.js';

// 側面（面向右），每格一個像素
const DOLPHIN = ['......dd......', '.....ddd......', 't..ddddddddd..', 'ttddddddddddbb', 't..llllllll...'];
const DOLPHIN_C = { d: [86, 98, 112], l: [190, 198, 206], b: [70, 80, 92], t: [76, 88, 100] };
const BALL = [[230, 60, 60], [250, 250, 245], [70, 130, 230], [250, 210, 60]];
const WHALE = [64, 72, 84], SHARK = [70, 78, 88], SPRAY = [236, 246, 250];
// 鯨魚尾鰭的節奏（u）：舉起 → 停在空中滴水 → 拍下 → 水花
const FLUKE = { rise: 0.62, top: 0.72, fall: 0.8, slap: 0.84 };
const STOPS = { whale: [[FLUKE.rise, FLUKE.slap + 0.1]] }; // 拍尾那段停在原地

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
    const len = Math.round({ dolphin: 14, shark: 20, whale: 42 }[kind] * s), ax = (kind === 'whale' ? 10 + R() * 6 : 14 + R() * 14) * s, ay = ax * 0.28, ang = heading(R, 30);
    if (!pathOk(orbitPts(x, y, ang, ax + len * 0.6, ay + len * 0.2), ok)) continue;
    if (list.some(m => Math.abs(m.y - y) < 6 * s && Math.abs(m.x - x) < m.ax + ax + len)) continue;
    // 同一群的時間只錯開一點點，看起來是一起游
    list.push({ x, y, ax, ay, ang, dir: R() < 0.5 ? 1 : -1, off: kind === 'dolphin' ? k * 0.35 + R() * 0.2 : R() * LOOP, kind, ball: k === ballAt, z, len });
    break;
  }
  return { marine: list };
}

// u：這隻在自己 5 秒循環裡的位置（0–1）。海豚 u = 0.775 時剛好在橢圓最下緣、橫著游（躍出的那一刻）
const uOf = (m, t) => (((t + m.off) % LOOP) + LOOP) % LOOP / LOOP;
const at = (m, t) => {
  const u = uOf(m, t);
  if (m.ball) return { u, x: m.x, y: m.y, face: m.dir, ux: m.dir, uy: 0 }; // 頂球的海豚停在原地
  const a = TAU * (travel(u, STOPS[m.kind]) - 0.775) + Math.PI / 2; // 停下來做事的時段不前進
  const [dx, dy] = project(Math.cos(a) * m.ax * m.dir, Math.sin(a) * m.ay, m.ang), [vx, vy] = project(-Math.sin(a) * m.ax * m.dir, Math.cos(a) * m.ay, m.ang), n = Math.hypot(vx, vy) || 1;
  return { u, x: Math.round(m.x + dx), y: Math.round(m.y + dy), face: vx >= 0 ? 1 : -1, ux: vx / n, uy: vy / n };
};
// 鯨魚尾巴（側面）：從尾柄根部像槓桿一樣舉起，角度 0 = 平躺在水面往後、90° = 直立
function flukeAngle(u) {
  const ease = v => v * v * (3 - 2 * v);
  if (u < FLUKE.rise || u >= FLUKE.slap) return 0;
  if (u < FLUKE.top) return 90 * ease((u - FLUKE.rise) / (FLUKE.top - FLUKE.rise));
  if (u < FLUKE.fall) return 90 + 6 * Math.sin((u - FLUKE.top) / (FLUKE.fall - FLUKE.top) * Math.PI); // 停在空中，微微往前傾
  return 90 * (1 - ((u - FLUKE.fall) / (FLUKE.slap - FLUKE.fall)) ** 2); // 往後加速拍下
}
const tailBase = (m, p) => ({ bx: Math.round(p.x - p.ux * ((m.len >> 1) - 2)), by: Math.round(p.y - p.uy * ((m.len >> 1) - 2)) });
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
    const p = at(m, t), { u, x, y, face, ux, uy } = p;
    if (m.ball && ballPose(m, u).rise > 0) continue; // 立在水面上
    if (m.kind === 'dolphin' && !m.ball && u >= 0.7 && u < 0.85) continue; // 在空中
    const L = m.len, th = Math.max(1, Math.round(L / (m.kind === 'whale' ? 6 : 7)));
    for (let k = 0; k < L; k++) { // 身體：中間粗、頭尾細；尾巴分岔
      const w = Math.round(th * Math.sin(Math.PI * (k + 1) / (L + 1))) || (k > L - 3 ? 1 : 0);
      for (let d = -w; d <= w; d++) darken(Math.round(x + ux * ((L >> 1) - k)), Math.round(y + uy * ((L >> 1) - k) + d)); // 順著前進方向
    }
    for (const d of [-1, 1]) darken(Math.round(x - ux * ((L >> 1) + 1)), Math.round(y - uy * ((L >> 1) + 1) + d * (th + 1)));
    const surf = m.kind === 'shark' ? u >= 0.25 && u < 0.75 : m.kind === 'whale' ? u >= 0.3 && u < 0.6 : !m.ball && u >= 0.55 && u < 0.7;
    if (surf) for (let k = 2; k < L; k += 2) put(Math.round(x - ux * (k + (L >> 2))), Math.round(y - uy * (k + (L >> 2))) - 1 + (k % 4 ? 1 : 0), 9);
    if (m.kind === 'whale' && u >= FLUKE.slap) { // 尾巴拍下之後：在尾尖打到水的地方，一圈白色浪花往外散開
      const v = (u - FLUKE.slap) / (1 - FLUKE.slap), r = 2 + v * 12 * m.z, { bx, by } = tailBase(m, p), tx = bx - face * 11 * m.z;
      for (let a = 0; a < 28; a++) if ((a + Math.floor(v * 6)) % 3) put(Math.round(tx + Math.cos(a / 28 * TAU) * r), Math.round(by + Math.sin(a / 28 * TAU) * r * 0.3), 9);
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
    const P = at(m, t), { u, x, y, face } = P, z = m.z;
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
      } else if (u >= FLUKE.rise && u < FLUKE.slap + 0.1) { // 尾巴（側面）：舉起 → 停在空中滴水 → 往後拍下 → 大水花
        const { bx, by } = tailBase(m, P), back = -face, Lt = 11 * z, al = flukeAngle(u) * Math.PI / 180;
        const dx = back * Math.cos(al), dy = -Math.sin(al), px = Math.sin(al) * back, py = Math.cos(al); // 尾柄方向、垂直於尾柄（往後那側）
        const dot = (X, Y, c) => { if (Y < by) pset(X, Y, shade(c, k)); }; // 水面以下不畫
        if (al > 0.05) {
          for (let r = 0; r <= Lt; r++) { // 尾柄：根部粗、往尾尖變細，朝光那側亮
            const w = Math.max(1, Math.round(z * (2.4 - 1.4 * r / Lt))), cx = bx + dx * r, cy = by + dy * r;
            for (let q = -w; q <= w; q++) dot(Math.round(cx + px * q * 0.5), Math.round(cy + py * q * 0.5), q < 0 ? mix3(WHALE, 1.25) : WHALE);
          }
          const tx = bx + dx * Lt, ty = by + dy * Lt; // 尾鰭從側面看是一片薄薄的板子：往前短、往後長，尖端稍微往尾柄彎
          for (let q = -3 * z; q <= 6 * z; q++) {
            const curl = q > 4 * z ? (q - 4 * z) * 0.6 : 0, th = q > 4 * z || q < -2 * z ? 0 : 1;
            for (let d = 0; d <= th; d++) dot(Math.round(tx + px * q - dx * (curl + d)), Math.round(ty + py * q - dy * (curl + d)), d ? mix3(WHALE, 1.5) : WHALE);
          }
          if (u >= FLUKE.top - 0.03 && u < FLUKE.fall) for (const q of [-3 * z, 6 * z]) for (let j = 0; j < 2; j++) { // 水從尾鰭兩端滴下
            const ex = Math.round(tx + px * q), ey = Math.round(ty + py * q), f = (u * 23 + j * 0.5 + (q > 0 ? 0.25 : 0)) % 1;
            if (ey < by) pset(ex, Math.round(ey + f * (by - ey)), SPRAY);
          }
        }
        if (u < FLUKE.rise + 0.03) splash(bx, by, (u - FLUKE.rise) / 0.03, z); // 尾巴出水
        if (u >= FLUKE.slap) splash(bx + back * Lt, by, (u - FLUKE.slap) / 0.1, z, 2); // 拍下：尾尖打到水的地方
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
