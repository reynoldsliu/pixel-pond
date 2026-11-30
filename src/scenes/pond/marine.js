// 海洋生態（海岸與海洋）：每個場景一種主角 —— 一群海豚、一兩隻鯊魚，或（只在海洋）一頭鯨魚。
// 每隻沿一個扁橢圓游，5 秒一圈，影片頭尾接得起來：
//   海豚：水下剪影 → 浮上水面露出背鰭 → 躍出水面（出水、入水濺起水花）
//   鯊魚：水下剪影；有一段時間背鰭和尾鰭尖劃開水面、身後拖一道白色水痕
//   鯨魚（座頭鯨）：換氣、拱背、舉尾潛水或倒立拍尾，見 whale.js
//   游的方向：任何方向的扁橢圓（離水平最多 30°，因為身體是側面畫的）；水下剪影順著前進方向
//   低機率事件（cfg.rare %）：一隻海豚停在原地頂球 —— 球一直在海面上方：沒頂的時候浮在水面，頂起來時照拋物線落下
// 用自己的亂數，不換掉整張畫。
import { LOOP } from '../../core/config.js';
import { TAU, phase } from '../../core/math.js';
import { hash, rng, shade } from '../../core/color.js';
import { envK } from '../../sprites/library.js';
import { heading, project, orbitPts, pathOk, planRounds, pickW, live, rounds, cueAt } from './motion.js';
import { toneWhale, paintWhale, whaleSounds } from './whale.js';

const sm = v => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));

// 側面（面向右），每格一個像素
const DOLPHIN = ['......dd......', '.....ddd......', 't..ddddddddd..', 'ttddddddddddbb', 't..llllllll...'];
const DOLPHIN_C = { d: [86, 98, 112], l: [190, 198, 206], b: [70, 80, 92], t: [76, 88, 100] };
const BALL = [[230, 60, 60], [250, 250, 245], [70, 130, 230], [250, 210, 60]];
const WHALE = [64, 72, 84], SHARK = [70, 78, 88], SPRAY = [236, 246, 250];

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
    list.push({ x, y, ax, ay, ang, dir: R() < 0.5 ? 1 : -1, off: kind === 'dolphin' ? k * 0.35 + R() * 0.2 : R() * LOOP, kind, ball: k === ballAt, z, len, id: k + 1 });
    const w = list[list.length - 1]; // 鯨魚：三成會倒立拍尾；尾鰭腹面黑斑的多寡每隻不同（用位置算，不多用亂數）
    w.lobtail = kind === 'whale' && hash(x, y, 31) < 0.3; w.dark = 0.05 + hash(x, y, 32) * 0.4;
    break;
  }
  // 每一輪的變化（行為頻率照現實）：鯨魚淺潛換氣 > 舉尾深潛 > 拍尾，方向左右、遠近都可以鏡像，游的距離 0.7–1.2 倍；
  // 海豚整群一起決定這輪要躍出還是只浮上來換氣；鯊魚有時整輪都待在水下。整條路線都要在外海（ok）
  const pod = list[0]?.x | 0;
  for (const m of list) {
    if (m.ball) continue;
    if (kind === 'whale') {
      m.act = m.lobtail ? 'lobtail' : 'dive';
      m.plan = planRounds(S, m.x * 7919 + m.y, (r, h) => {
        const k = 0.7 + h(1) * 0.5;
        return { act: pickW(h(2), { breathe: 4, dive: 3, lobtail: m.lobtail ? 2.5 : 0.3 }), dir: h(3) < 0.5 ? 1 : -1, ang: h(4) < 0.5 ? m.ang : -m.ang, ax: m.ax * k, ay: m.ay * k };
      }, v => pathOk(orbitPts(m.x, m.y, v.ang, v.ax + m.len * 0.6, v.ay + m.len * 0.2), ok));
      continue;
    }
    // 繞的圈大小換了，但循環起點（u = 0）的位置不變 → 輪與輪之間不會跳
    const a0 = Math.PI / 2 - TAU * 0.775, [ox, oy] = project(Math.cos(a0) * m.ax * m.dir, Math.sin(a0) * m.ay, m.ang);
    m.plan = planRounds(S, kind === 'dolphin' ? pod : m.x * 7919 + m.y, (r, h) => {
      const k = 0.75 + h(1) * 0.4;
      return { act: kind === 'dolphin' ? pickW(h(2), { leap: 3, roll: 2 }) : pickW(h(2), { fin: 3, deep: 1 }), ax: m.ax * k, ay: m.ay * k, x: m.x + (1 - k) * ox, y: m.y + (1 - k) * oy };
    }, v => pathOk(orbitPts(v.x, v.y, m.ang, v.ax + m.len * 0.6, v.ay + m.len * 0.2), ok));
  }
  return { marine: list };
}

// u：這隻在自己 5 秒循環裡的位置（0–1）。海豚 u = 0.775 時剛好在橢圓最下緣、橫著游（躍出的那一刻）
const uOf = (m, t) => (((t + m.off) % LOOP) + LOOP) % LOOP / LOOP;
const at = (m, t) => {
  const u = uOf(m, t);
  if (m.ball) return { u, x: m.x, y: m.y, face: m.dir, ux: m.dir, uy: 0 }; // 頂球的海豚停在原地
  if (m.kind === 'whale') { // 鯨魚：側面直直往前游（浮上來、拱背、潛下去），潛到深處（看不到）時再回到起點
    const hd = m.ang + (m.dir < 0 ? Math.PI : 0), go = u < 0.5 ? sm((u - 0.1) / 0.4) : u < 0.95 ? 1 : 1 - sm((u - 0.95) / 0.05);
    const [dx, dy] = project((go * 2 - 1) * m.ax, 0, hd);
    return { u, x: Math.round(m.x + dx), y: Math.round(m.y + dy), face: Math.cos(hd) >= 0 ? 1 : -1, ux: Math.cos(hd), uy: Math.sin(hd) * 0.5, hd };
  }
  const a = TAU * (u - 0.775) + Math.PI / 2;
  const [dx, dy] = project(Math.cos(a) * m.ax * m.dir, Math.sin(a) * m.ay, m.ang), [vx, vy] = project(-Math.sin(a) * m.ax * m.dir, Math.cos(a) * m.ay, m.ang), n = Math.hypot(vx, vy) || 1;
  const gx = -Math.sin(a) * m.ax * m.dir, gy = Math.cos(a) * m.ay; // 地面上的前進方向（未投影）
  return { u, x: Math.round(m.x + dx), y: Math.round(m.y + dy), face: vx >= 0 ? 1 : -1, ux: vx / n, uy: vy / n, hd: m.ang + Math.atan2(gy, gx) };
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
export function toneMarine(S, { t, T, idx, put }) {
  const { W, H, water } = S;
  const darken = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] && idx[y * W + x] <= 6) idx[y * W + x] = Math.max(0, idx[y * W + x] - 2); };
  for (const m0 of S.marine) {
    const m = live(m0, S, T, m0.off);
    const p = at(m, t), { u, x, y, face, ux, uy } = p;
    if (m.kind === 'whale') { toneWhale(S, m, p, { idx, put }); continue; }
    if (m.ball && ballPose(m, u).rise > 0) continue; // 立在水面上
    if (m.kind === 'dolphin' && !m.ball && m.act !== 'roll' && u >= 0.7 && u < 0.85) continue; // 在空中
    // 身體：中間粗、頭尾細（從上往下斜看，左右寬度壓扁成一半）；游的時候尾巴左右擺，身體後半段跟著一道波（鯊魚、海豚都是靠尾巴擺動前進）
    const L = m.len, th = Math.max(1, Math.round(L / 11)), beat = m.kind === 'shark' ? 6 : 10;
    const sway = q => Math.round(q * q * Math.sin(phase(t, beat) + m.off - q * 3) * th * 0.9);
    for (let k = 0; k < L; k++) {
      const w = Math.round(th * Math.sin(Math.PI * (k + 1) / (L + 1))) || (k > L - 3 ? 1 : 0), sw = sway(k / L);
      for (let d = -w; d <= w; d++) darken(Math.round(x + ux * ((L >> 1) - k)), Math.round(y + uy * ((L >> 1) - k) + d + sw)); // 順著前進方向
    }
    for (const d of [-1, 1]) darken(Math.round(x - ux * ((L >> 1) + 1)), Math.round(y - uy * ((L >> 1) + 1) + d * (th + 1) + sway(1))); // 尾鰭分岔
    const surf = m.kind === 'shark' ? m.act !== 'deep' && u >= 0.25 && u < 0.75 : !m.ball && u >= 0.55 && u < (m.act === 'roll' ? 0.85 : 0.7);
    if (surf) for (let k = 2; k < L; k += 2) put(Math.round(x - ux * (k + (L >> 2))), Math.round(y - uy * (k + (L >> 2))) - 1 + (k % 4 ? 1 : 0), 9);
  }
}

// 顏色階段：露出水面的部分
export { ballPose, uOf };
export function paintMarine(S, out, { t, T, pset }) {
  const k = envK(S.C);
  const block = (x, y, z, c) => { for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) pset(x + a, y + b, c); };
  const splash = (x, y, v, z, size = 1) => { // v：0 → 1 水花散開落下（不低於水面）；size：大小倍數
    const n = 3 * size;
    for (let j = -n; j <= n; j++) pset(x + j * z * (1 + v), y - Math.round((1 - (2 * v - 1) ** 2) * 4 * size * z * (1 - Math.abs(j) / (n + 1))), SPRAY);
  };
  for (const m0 of S.marine) {
    const m = live(m0, S, T, m0.off), P = at(m, t), { u, x, y, face } = P, z = m.z;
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
      if (m.act !== 'deep' && u >= 0.25 && u < 0.75) { // 背鰭穩穩地切開水面（deep：這一輪整輪待在水下，只看得到影子）；後面的尾鰭尖跟著尾巴左右甩（每秒約一下）
        fin(x, 3 * z + 1, SHARK);
        const tx = x - face * Math.round(m.len * 0.55), h = 2 * z + 1, lean = Math.sin(phase(t, 6) + m.off) * 1.5 * z;
        for (let r = 0; r < h; r++) pset(Math.round(tx + lean * (h - r) / h), y - h + r, shade(SHARK, k));
        for (let r = 0; r < h; r++) pset(Math.round(tx + lean * (h - r) / h) - face, y - h + r + 1, shade(SHARK, k * 0.9));
      }
      continue;
    }
    if (m.kind === 'whale') { paintWhale(S, out, m, P, k, t, pset); continue; }
    // 海豚
    if (u >= 0.55 && u < (m.act === 'roll' ? 0.85 : 0.7)) { fin(x, 2 * z + 1, DOLPHIN_C.d); continue; } // 浮上水面：露出背鰭（roll：這一輪只浮上來換氣，不躍出）
    if (u >= 0.7 && u < 0.85) { // 躍出（porpoising）：低而長的弧線，身體一直順著弧線的切線（頭先出水、頭先入水），入水很順、水花小
      const v = (u - 0.7) / 0.15, H = 5 * z, lift = Math.sin(Math.PI * v) * H, run = TAU * m.ax * 0.15;
      const th = Math.atan(Math.max(-0.7, Math.min(0.7, (H * Math.PI * Math.cos(Math.PI * v)) / run))); // 切線角度（往上為正）
      const w = DOLPHIN[0].length, hgt = DOLPHIN.length, cs = Math.cos(th), sn = Math.sin(th), R2 = Math.ceil(w / 2 + 2);
      for (let qy = -R2; qy <= R2; qy++) for (let qx = -R2; qx <= R2; qx++) { // 逐格反轉回原圖取色（旋轉，不變形）
        const fx = qx * face, sc = Math.round(fx * cs - qy * sn + w / 2), sr = Math.round(fx * sn + qy * cs + hgt / 2);
        const ch = DOLPHIN[sr]?.[sc];
        if (!ch || ch === '.') continue;
        const py = Math.round(y - lift - hgt * z / 2 + qy * z);
        if (py < y) block(x + qx * z, py, z, shade(DOLPHIN_C[ch], k)); // 水面以下的部分不畫
      }
      if (v < 0.2) splash(x - face * 4 * z, y, v * 5, z); // 出水
      if (v > 0.85) splash(x + face * 3 * z, y, (v - 0.85) / 0.15, z, 0.67); // 入水：流線型，只濺一點
    }
  }
}

// 聲音：跟畫面用同一個 u（uOf）。海豚浮上來換氣「噗」一聲短促的噴氣、躍出與入水的水花（入水流線型、比較小聲）
export function marineSounds(S) {
  const out = [];
  for (const m0 of S.marine) for (let r = 0; r < rounds(S); r++) { // 每一輪照這輪抽到的行為出聲
    const m = { ...m0, ...m0.plan?.[r] }, cue = (u, kind, vol) => out.push({ ...cueAt(S, r, u * LOOP, m0.off), kind, vol, x: m.x, y: m.y });
    if (m.kind === 'whale') for (const [u, kind, vol] of whaleSounds(m)) cue(u, kind, vol);
    else if (m.kind === 'dolphin' && !m.ball) { cue(0.56, 'puff', 0.5); if (m.act !== 'roll') { cue(0.7, 'splash', 0.45); cue(0.85, 'splash', 0.25); } }
  }
  return out;
}
