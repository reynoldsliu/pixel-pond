// 尼斯湖水怪：只在「大型湖泊 + 晚上 + 起霧」時才可能出現，機率跟其他隱藏事件共用 cfg.rare，
// 但取三次方讓它更稀有：rare 10%（預設）→ 0.1%，rare 50% → 12.5%，rare 100% → 一定出現。
// 一個循環：從湖面慢慢浮起（長脖子、小頭、兩個背峰）→ 往前滑行（任何方向，離水平最多 30°）、頭左右張望 → 沉下去；水下時游回原處，所以接得起來。
// 剪影是很暗的灰綠，之後的霧會把牠蓋得朦朦朧朧。用自己的亂數，不換掉整張畫。
import { LOOP } from '../../core/config.js';
import { rng, shade } from '../../core/color.js';
import { envK } from '../../sprites/library.js';
import { wxOf } from './weather.js';
import { heading, project, linePts, pathOk } from './motion.js';

const BODY = [24, 34, 32];
export function buildNessie(S) {
  const { cfg, W, hz, GH, s, wIdx, depth, water, habitat, C } = S;
  if (habitat !== 'lake' || wxOf(cfg) !== 'fog' || envK(C) >= 0.7 || !wIdx.length) return { nessie: null };
  const R = rng(cfg.seed * 59 + 17);
  if (R() >= (cfg.rare / 100) ** 3) return { nessie: null };
  const z = Math.max(1, Math.round(s)), glide = 24 * z;
  for (let n = 0; n < 300; n++) {
    const i = wIdx[(R() * wIdx.length) | 0], x = i % W, y = (i / W) | 0, ang = heading(R, 30), dir = Math.cos(ang) >= 0 ? 1 : -1;
    if (y < hz + GH * 0.15 || y > hz + GH * 0.6 || depth[i] < 6 * s) continue;
    const wet = (X, Y) => X >= 0 && X < W && water[Y * W + X];
    if (![-10, 0, 24, 34].every(d => pathOk(linePts(x - dir * d * z, y, ang, glide), wet))) continue; // 整隻（脖子到尾巴）滑過的路線都在水裡
    return { nessie: { x, y, dir, ang, z, glide } };
  }
  return { nessie: null };
}

// 剪影（面向 dir，x = 脖子根部）：脖子往上彎、頭朝前；後面兩個背峰、一截尾巴
function shape(z, look) {
  const pts = [];
  for (let r = 0; r < 10; r++) { const bend = Math.round((r / 10) ** 2 * 3); pts.push([bend, -r], [bend + 1, -r]); } // 脖子
  for (const [dx, dy] of [[3, -10], [4, -10], [5, -10], [3, -11], [4, -11], [5 + look, -10]]) pts.push([dx, dy]); // 頭（張望時鼻尖伸出去一格）
  for (const [c0, c1, h] of [[6 * 1, 13, 3], [16, 21, 2]]) for (let c = c0; c <= c1; c++) { const hh = Math.round(Math.sin(Math.PI * (c - c0) / (c1 - c0)) * h); for (let r = 0; r <= hh; r++) pts.push([-c, -r]); } // 背峰
  for (let c = 23; c <= 26; c++) pts.push([-c, 0]); // 尾巴
  return pts.flatMap(([x, y]) => { const o = []; for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) o.push([x * z + a, y * z + b]); return o; });
}

export function toneNessie(S, { t, put }) {
  const N = S.nessie;
  if (!N) return;
  const { u, x, y } = pose(N, t);
  if (u >= 0.9) return;
  for (const dx of [-6, -14, -20]) for (let k = 1; k < 5; k++) { put(x + N.dir * (dx * N.z - k * 2), y + 1 + (k >> 1), 9); put(x + N.dir * (dx * N.z - k * 2), y - (k >> 2), 8); } // 水痕
}
function pose(N, t) {
  const u = (t % LOOP) / LOOP, v = Math.min(1, u / 0.8), [dx, dy] = project(N.glide * v, 0, N.ang ?? (N.dir > 0 ? 0 : Math.PI));
  return { u, x: Math.round(N.x + dx), y: Math.round(N.y + dy) };
}
export function paintNessie(S, out, { t, pset }) {
  const N = S.nessie;
  if (!N) return;
  const { u, x, y: wy } = pose(N, t);
  if (u >= 0.9) return;
  const rise = u < 0.12 ? u / 0.12 : u > 0.78 ? Math.max(0, (0.9 - u) / 0.12) : 1, sink = Math.round((1 - rise) * 12 * N.z); // 浮起、沉下：整隻往下藏進水裡
  const look = Math.sin(u * Math.PI * 6) > 0.6 ? 1 : 0, col = shade(BODY, Math.max(0.7, envK(S.C)));
  for (const [dx, dy] of shape(N.z, look)) {
    const y = wy + dy + sink;
    if (y < wy) pset(x + N.dir * dx, y, col); // 水面以下不畫
  }
}
