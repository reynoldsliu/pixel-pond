// 🎃 萬聖節主題（cfg.theme = 'halloween'，選了會換成夜晚配色）：
//   南瓜燈：岸邊草地上幾顆，雕了臉的晚上透出燭光（忽明忽暗），旁邊配一兩顆沒雕的南瓜
//   蝙蝠：天上幾隻拍著翅膀繞小 8 字；鬼魂：一隻半透明的小鬼在池子上飄、裙襬飄動；滿月：掛在天上（雲會飄過它前面）
// 用自己的亂數，不換掉整張畫；每樣都在 5 秒循環內走完整數圈，頭尾接得起來。
import { LOOP, THEMES } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { hash, mix, rng, shade } from '../../core/color.js';
import { builder, envK, frames, ramp7, pick7 } from '../../sprites/library.js';
import { placeFrames, behindTree, castShadows } from './objects.js';
import { groundOk, sceneOk } from './rules.js';

const on = cfg => !!THEMES[cfg.theme]?.halloween;
const GLOW = [[255, 214, 110], [255, 178, 70], [240, 140, 44]]; // 燭光：亮 → 暗

// 南瓜（y ≤ 0 往上畫）：一瓣一瓣的弧面（左上受光）、綠褐色的梗；face：雕出的眼睛、鼻子、鋸齒嘴，glow = 燭光顏色（null = 白天沒點）
function pumpkin(k, big, face, glow) {
  const b = builder(), P = ramp7(shade([232, 118, 30], k)), stem = shade([92, 110, 48], k), hole = glow || shade([70, 34, 14], k);
  const rx = big ? 5 : 3.5, ry = big ? 3.6 : 2.6, cy = -ry;
  for (let y = Math.round(cy - ry); y <= 0; y++) for (let x = Math.round(-rx); x <= rx; x++) {
    const nx = x / (rx + 0.5), ny = (y - cy) / (ry + 0.5);
    if (nx * nx + ny * ny > 1) continue;
    const rib = Math.abs(Math.abs(x) - rx * 0.5) < 0.6 ? -0.7 : 0; // 瓣與瓣之間的凹線
    b.set(x, y, pick7(P, -nx * 0.7 - ny * 0.5 + rib));
  }
  const top = Math.round(cy - ry);
  b.set(0, top - 1, stem); b.set(1, top - 2, stem);
  if (face) {
    for (const s of [-1, 1]) { b.set(2 * s, cy - 1, hole); b.set(2 * s, cy - 2, hole); b.set(3 * s, cy - 1, hole); } // 三角眼
    b.set(0, cy, hole); // 鼻子
    for (let x = -3; x <= 3; x++) b.set(x, cy + 2, hole); // 嘴
    for (const x of [-2, 0, 2]) b.set(x, cy + 1, hole); // 牙縫
  }
  return b.done();
}

// 蝙蝠：翅膀上、下兩格；鬼：w 身體、k 眼睛與嘴，裙襬兩格交替
const BAT = [['m.....m', 'mm.m.mm', '.mmmmm.', '...m...'], ['...m...', '.mmmmm.', 'mm.m.mm', 'm.....m']];
const GHOST_TOP = ['..www..', '.wwwww.', 'wwkwkww', 'wwwwwww', 'wwwkwww', 'wwwwwww'];
const GHOST_HEM = [['w.ww.ww', 'w..w..w'], ['ww.ww.w', '.w..w..']];

export function buildHalloween(S) {
  const none = { bats: [], ghost: null, moon: null };
  const { cfg, W, H, hz, s, objs, water, path, distL, cy, ry, cx, rx, C } = S;
  if (!on(cfg) || !water) return none; // 照片場景沒有地形：不放
  const R = rng(cfg.seed * 37 + 13), k = envK(C), night = k < 0.7, z = Math.max(1, Math.round(s)), out = { ...none };
  // 滿月與蝙蝠：要有天空
  if (hz >= 16) {
    out.moon = { x: Math.round(W * (R() < 0.5 ? 0.14 + R() * 0.12 : 0.74 + R() * 0.12)), y: Math.round(hz * (0.3 + R() * 0.15)), r: Math.max(4, Math.round(Math.min(hz * 0.24, W * 0.045))), night };
    for (let n = 0, m = 4 + ((R() * 3) | 0); n < m; n++) {
      const nearMoon = n === 0; // 第一隻在月亮前面飛過
      out.bats.push({ x: nearMoon ? out.moon.x : W * (0.1 + R() * 0.8), y: nearMoon ? out.moon.y : hz * (0.2 + R() * 0.5), ax: (8 + R() * 18) * s, ay: (2 + R() * 4) * s,
        c: 1 + ((R() * 2) | 0), ph: R(), ph2: R(), id: n, z });
    }
  }
  // 鬼魂：在池子上方飄
  if (R() < 0.8) out.ghost = { x: Math.round(cx + (R() * 2 - 1) * rx * 0.5), y: Math.round(cy - ry * 0.2), z, ph: R() };
  // 南瓜：岸邊不遠的地上，彼此分開、不被前面的樹擋住
  if (!sceneOk('pumpkin', S)) return out;
  const taken = [], added = [];
  const spot = () => {
    for (let n = 0; n < 300; n++) {
      const x = (W * (0.08 + R() * 0.84)) | 0, y = (cy - ry * 0.3 + R() * (H - cy + ry * 0.3 - 3)) | 0, i = y * W + x;
      if (y >= H || y < hz || path[i] || distL[i] < 3 * s || distL[i] > 40 * s || !groundOk('pumpkin', S, i) || behindTree(objs, x, y, 6 * z)
        || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 12 * s) || objs.some(o => o.role === 'feature' && Math.hypot(o.cx - x, o.base - y) < 12 * s)) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return null;
  };
  for (let n = 0, m = 3 + ((R() * 3) | 0); n < m; n++) {
    const p = spot();
    if (!p) break;
    const big = R() < 0.6, face = big && R() < 0.85, off = (R() * 1000) | 0;
    const list = frames(face && night ? GLOW.map(g => pumpkin(k, big, true, g)) : [pumpkin(k, big, face, null)]);
    added.push(placeFrames(list, list.length > 1 ? t => Math.floor(hash(off, Math.floor(t * 7), 5) * 3) : null, p, z, { role: 'halloween', item: 'pumpkin' })); // 燭光每 1/7 秒隨機換一階
  }
  castShadows(S, added);
  objs.push(...added);
  objs.sort((a, b) => a.base - b.base);
  return out;
}

// 滿月：圓盤 + 幾個淡淡的坑 + 一圈光暈；白天是淡白色、晚上偏暖黃
export function paintMoon(S, out, { pset }) {
  const M = S.moon;
  if (!M) return;
  const { W } = S, face = M.night ? [252, 226, 160] : [236, 236, 232], halo = M.r + 2;
  for (let y = -halo; y <= halo; y++) for (let x = -halo; x <= halo; x++) {
    const d = Math.hypot(x, y), X = M.x + x, Y = M.y + y;
    if (d > halo || X < 0 || Y < 0 || X >= W) continue;
    const o = (Y * W + X) * 4, sky = [out[o], out[o + 1], out[o + 2]];
    if (d > M.r) { pset(X, Y, mix(sky, face, M.night ? 0.25 : 0.12).map(Math.round)); continue; }
    const crater = hash(Math.floor((x + 40) / 2), Math.floor((y + 40) / 2), 21) < 0.18;
    pset(X, Y, (crater ? shade(face, 0.88) : x + y > M.r * 0.6 ? shade(face, 0.95) : face).map(Math.round));
  }
}

// 蝙蝠：繞小 8 字加上急轉（整數圈，接得起來），每 0.1 秒拍一次翅膀
export function paintBats(S, out, { t, pset }) {
  const col = shade([34, 26, 40], 1), u = t / LOOP;
  for (const b of S.bats) {
    // 蝙蝠不像鳥那樣平順：邊飛邊忽左忽右、忽上忽下地急轉（追蟲子），疊在大 8 字上
    const jx = Math.sin(TAU * (u * b.c * 9 + b.ph)) * 2 * b.z, jy = Math.sin(TAU * (u * b.c * 13 + b.ph2)) * 1.5 * b.z;
    const x = Math.round(b.x + Math.sin(TAU * (u * b.c + b.ph)) * b.ax + jx), y = Math.round(b.y + Math.sin(TAU * (u * b.c * 2 + b.ph2)) * b.ay + jy);
    const rows = BAT[(Math.floor(t * 10) + b.id) & 1], z = b.z;
    rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'm') for (let a = 0; a < z; a++) for (let d = 0; d < z; d++) pset(x + (c - 3) * z + a, y + (r - 2) * z + d, col); }));
  }
}

// 聲音：每隻蝙蝠一輪吱吱幾聲（時間用 hash 決定）；鬼魂浮到最高時「嗚——」一聲
export function halloweenSounds(S) {
  const out = [];
  for (const b of S.bats || []) for (let k = 0; k < 3; k++) out.push({ at: hash(b.id, k, 61) * LOOP, every: LOOP, kind: 'squeak', vol: 0.18, x: b.x, y: b.y });
  const G = S.ghost;
  if (G) out.push({ at: (((0.75 - G.ph) % 1 + 1) % 1) * LOOP / 2, every: LOOP, kind: 'moan', vol: 0.35, x: G.x, y: G.y, dur: 1.6 });
  return out;
}

// 鬼魂：半透明（跟底下的顏色混），左右飄、上下浮，裙襬兩格交替
export function paintGhost(S, out, { t }) {
  const G = S.ghost;
  if (!G) return;
  const { W, H } = S, u = t / LOOP, z = G.z;
  const x0 = Math.round(G.x + Math.sin(TAU * (u + G.ph)) * 10 * z), y0 = Math.round(G.y - 10 * z + Math.sin(TAU * (u * 2 + G.ph)) * 2 * z);
  const alpha = 0.55 + 0.15 * Math.sin(TAU * u * 3); // 一明一暗地透明
  const rows = [...GHOST_TOP, ...GHOST_HEM[Math.floor(t * 4) & 1]];
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    for (let a = 0; a < z; a++) for (let d = 0; d < z; d++) {
      const X = x0 + (c - 3) * z + a, Y = y0 + r * z + d;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const o = (Y * W + X) * 4, to = ch === 'k' ? [26, 22, 38] : [236, 240, 250], f = ch === 'k' ? 0.85 : alpha;
      for (let q = 0; q < 3; q++) out[o + q] = out[o + q] + (to[q] - out[o + q]) * f;
    }
  }));
}
