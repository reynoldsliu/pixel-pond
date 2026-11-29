// VIP 彩蛋地標（props 裡的字母）：w 摩天輪、a 翻跟斗的小人、m 十個蘑菇排成的愛心（順時針轉）。
// 用自己的亂數，不換掉整張畫；每個動作在 5 秒循環內走完整數圈，影片頭尾接得起來。
import { LOOP } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { rng, shade } from '../../core/color.js';
import { builder, envK } from '../../sprites/library.js';
import { placeSprite, castShadows } from './objects.js';
import { frames } from './holiday.js';

// 摩天輪：A 字支架站在地上，輪框、8 根輻條跟著轉，8 個車廂（紅黃交錯）永遠朝下掛著。
// 紅黃交錯 → 轉 90° 畫面就一樣，所以 12 格畫 90°，每循環轉 90°
const WHEEL_R = 13, HUB = -18;
function wheel(k, a) {
  const b = builder(), steel = shade([226, 228, 236], k), spoke = shade([170, 176, 190], k), leg = shade([120, 128, 144], k);
  const cabin = [shade([224, 64, 60], k), shade([246, 200, 70], k)];
  for (let i = 0; i <= 18; i++) { const u = i / 18; b.set(-9 * u, HUB + (0 - HUB) * u, leg); b.set(9 * u, HUB + (0 - HUB) * u, leg); }
  for (let x = -11; x <= 11; x++) b.set(x, 0, leg);
  for (let i = 0; i < 96; i++) { const t = i / 96 * TAU; b.set(Math.cos(t) * WHEEL_R, HUB + Math.sin(t) * WHEEL_R, steel); }
  for (let n = 0; n < 8; n++) {
    const t = a + n / 8 * TAU, c = Math.cos(t), s = Math.sin(t);
    for (let r = 2; r < WHEEL_R; r++) b.set(c * r, HUB + s * r, spoke);
  }
  for (let n = 0; n < 8; n++) { // 車廂：3×3 吊在輪框上
    const t = a + n / 8 * TAU, x = Math.round(Math.cos(t) * WHEEL_R), y = Math.round(HUB + Math.sin(t) * WHEEL_R);
    for (let dx = -1; dx <= 1; dx++) for (let dy = 1; dy <= 3; dy++) b.set(x + dx, y + dy, dy === 1 ? shade(cabin[n & 1], 0.8) : cabin[n & 1]);
  }
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) b.set(dx, HUB + dy, spoke);
  return b.done();
}

// 翻跟斗的小人：站著 → 蹲下 → 跳起來翻一圈（縮成一團轉 4 格）→ 落地蹲 → 舉手歡呼。每 2.5 秒一次
const KID = {
  stand: ['.KKK.', '.hhh.', 'SSSSS', 'hSSSh', '.SSS.', '.PPP.', '.P.P.', '.P.P.', 'BB.BB'],
  crouch: ['.KKK.', '.hhh.', 'SSSSS', 'hSSSh', '.PPP.', 'PP.PP', 'BB.BB'],
  cheer: ['h...h', 'SKKKS', '.hhh.', '.SSS.', '.SSS.', '.PPP.', '.P.P.', '.P.P.', 'BB.BB'],
};
const rot = g => [...g[0]].map((_, c) => g.map(row => row[c]).reverse().join('')); // 順時針轉 90°
function kid(k, grid, lift = 0) {
  const b = builder(), col = { K: [60, 40, 30], h: [240, 196, 160], S: [80, 150, 230], P: [52, 60, 90], B: [40, 34, 34] };
  const x0 = -(grid[0].length >> 1); // 以 x = 0 為中心，轉成橫的也不會左右跳；最下一列永遠是地面（跳起來時是空的）
  grid.forEach((row, r) => [...row].forEach((ch, c) => { if (col[ch]) b.set(x0 + c, r - grid.length + 1 - lift, shade(col[ch], k)); }));
  return b.done();
}
const KID_STEPS = [ // [到幾秒為止, 姿勢, 離地幾格]（半個循環 2.5 秒）
  [0.9, 'stand', 0], [1.1, 'crouch', 0], [1.2, 'r1', 4], [1.3, 'r2', 7], [1.4, 'r3', 7], [1.5, 'r0', 4], [1.65, 'crouch', 0], [2.5, 'cheer', 0]];

// 蘑菇（小）：紅傘中間一點白、白柄；排愛心時才分得開
function mushroom(b, x, y, k) {
  const red = shade([214, 52, 48], k), dot = shade([250, 246, 236], k), stem = shade([236, 226, 206], k);
  b.set(x, y, stem);
  for (let dx = -1; dx <= 1; dx++) b.set(x + dx, y - 1, dx ? red : dot);
  b.set(x, y - 2, red);
}
// 十個蘑菇排成愛心，平躺在草地上（遠近壓扁成 0.6），從上面看順時針轉：每循環一圈、40 格
const HEART_N = 10, HEART_F = 40, HEART_K = 0.9, FLAT = 0.6;
function heart(k, a) {
  const b = builder(), pts = [];
  for (let n = 0; n < HEART_N; n++) {
    const t = n / HEART_N * TAU, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const c = Math.cos(a), s = Math.sin(a), X = (x * c + y * s) * HEART_K, Y = (-x * s + y * c) * HEART_K;
    pts.push([Math.round(X), Math.round(-Y * FLAT) - 12]);
  }
  for (const [x, y] of pts.sort((p, q) => p[1] - q[1])) mushroom(b, x, y, k); // 後面的先畫
  return b.done(); // 最下一列固定是 y = 0（地面），x = 0 是愛心中心：每格對得齊
}

export function buildVip(S) {
  const { cfg, W, H, objs, s, cy, ry, water, path, distL, C } = S;
  const want = [...'wam'].filter(L => String(cfg.props).includes(L));
  if (!want.length || !water) return {};
  const R = rng(cfg.seed * 13 + 5), k = envK(C), zoom = Math.max(1, Math.round(s));
  const taken = objs.filter(o => o.role === 'feature' || o.role === 'xmas').map(o => [o.cx, o.base]);
  const land = (x, y) => x >= 0 && x < W && y >= 0 && y < H && !water[y * W + x] && !path[y * W + x];
  const spot = (gap, fits = () => true) => {
    for (let n = 0; n < 600; n++) { // 先找池子近側與左右、離岸不遠的草地；大湖時近側沒地，就放寬到任何看得到的地面
      const near = n < 300, top = near ? cy - ry * 0.3 : S.hz + 14 * s;
      const x = (W * (0.08 + R() * 0.84)) | 0, y = (top + R() * (H - 3 - top)) | 0, i = y * W + x;
      const loose = n >= 450; // 最後再放寬：靠岸、靠近別的地標也行，只要在地上
      if (y >= H || water[i] || path[i] || distL[i] < (loose ? 1 : 4 * s) || (near && distL[i] > 50 * s) || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < gap * s * (loose ? 0.5 : 1))) continue;
      if (!fits(x, y)) continue;
      const hidden = objs.some(o => o.sway && o.base > y && o.y1 < y && o.x1 < x + 12 * zoom && o.x1 + o.w > x - 12 * zoom); // 前面有樹會擋住
      if (hidden && n < 450) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return null;
  };
  const added = [], put = (list, frame, p, item, shadow = true) => {
    if (!p) return;
    const placed = list.map(f => placeSprite(f, p[0], p[1], zoom));
    added.push(Object.assign(placed[0], { role: 'vip', item, sway: 0, ph: 0, anim: null, frames: placed.map(f => f.px), frame, shadow }));
  };
  if (want.includes('w')) {
    const f = frames(Array.from({ length: 12 }, (_, i) => wheel(k, i / 12 * TAU / 4)));
    put(f, t => Math.floor(t / LOOP * 12) % 12, spot(30), 'wheel');
  }
  if (want.includes('a')) {
    const g = { ...KID }, c = KID.crouch;
    g.r0 = c; g.r1 = rot(c); g.r2 = rot(g.r1); g.r3 = rot(g.r2);
    const f = frames(KID_STEPS.map(([, pose, lift]) => kid(k, g[pose], lift)));
    put(f, t => { const u = t % (LOOP / 2); return KID_STEPS.findIndex(([end]) => u < end); }, spot(18), 'kid');
  }
  if (want.includes('m')) {
    const f = frames(Array.from({ length: HEART_F }, (_, i) => heart(k, i / HEART_F * TAU)));
    const z = zoom, onLand = (x, y) => [[0, -12], [-17, -12], [17, -12], [0, -24], [0, -2], [-10, -20], [10, -20], [-10, -5], [10, -5]].every(([dx, dy]) => land(x + dx * z, y + dy * z)); // 整顆愛心都在草地上
    put(f, t => Math.floor(t / LOOP * HEART_F) % HEART_F, spot(26, onLand), 'heart', false);
  }
  castShadows(S, added.filter(o => o.shadow));
  objs.push(...added);
  objs.sort((a, b) => a.base - b.base);
  return {};
}
