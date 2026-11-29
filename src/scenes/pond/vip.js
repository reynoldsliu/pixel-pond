// VIP 彩蛋地標（props 裡的字母）：w 摩天輪、a 翻跟斗的小人、m 十個蘑菇排成的愛心（順時針轉）。
// 用自己的亂數，不換掉整張畫；每個動作在 5 秒循環內走完整數圈，影片頭尾接得起來。
import { LOOP, VIP_PROPS } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { rng, shade } from '../../core/color.js';
import { builder, envK, frames } from '../../sprites/library.js';
import { placeFrames, behindTree, castShadows } from './objects.js';
import { sceneOk, groundOk } from './rules.js';
import { heading, project, faceOf, linePts, pathOk } from './motion.js';

// 摩天輪（2 倍大）：A 字支架站在地上，輪框、16 根輻條跟著轉，8 個車廂（紅黃交錯）永遠朝下掛著。
// 紅黃交錯 → 轉 90° 畫面就一樣，所以 12 格畫 90°，每循環轉 90°。
// 晚上（地面暗）：輪框一圈彩色燈泡輪流亮（跑馬燈）、輻條亮暖白、車廂窗戶透出黃光；燈不跟著環境壓暗
const WHEEL_R = 26, HUB = -36, BULBS = [[255, 80, 80], [255, 220, 90], [110, 200, 255]];
function wheel(k, a, step, night) {
  const b = builder(), steel = shade([226, 228, 236], k), spoke = night ? [255, 236, 190] : shade([170, 176, 190], k), leg = shade([120, 128, 144], k);
  const cabin = [shade([224, 64, 60], k), shade([246, 200, 70], k)], glass = night ? [255, 226, 130] : shade([180, 220, 240], k);
  for (let i = 0; i <= 40; i++) { const u = i / 40; for (const sx of [-1, 1]) { b.set(sx * 18 * u, HUB + (0 - HUB) * u, leg); b.set(sx * (18 * u + 1), HUB + (0 - HUB) * u, leg); } }
  for (let x = -22; x <= 22; x++) { b.set(x, 0, leg); b.set(x, -1, shade(leg, 0.85)); }
  for (let i = 0; i < 220; i++) { const t = i / 220 * TAU; b.set(Math.cos(t) * WHEEL_R, HUB + Math.sin(t) * WHEEL_R, steel); }
  for (let n = 0; n < 16; n++) {
    const t = a + n / 16 * TAU, c = Math.cos(t), s = Math.sin(t);
    for (let r = 3; r < WHEEL_R; r++) b.set(c * r, HUB + s * r, spoke);
  }
  if (night) for (let j = 0; j < 32; j++) { // 跑馬燈：燈泡跟著輪子轉，顏色每格往前跳一顆
    const t = a + j / 32 * TAU;
    b.set(Math.cos(t) * WHEEL_R, HUB + Math.sin(t) * WHEEL_R, BULBS[(j + step) % 3]);
  }
  for (let n = 0; n < 8; n++) { // 車廂：5×5 吊在輪框上，中間一排窗戶
    const t = a + n / 8 * TAU, x = Math.round(Math.cos(t) * WHEEL_R), y = Math.round(HUB + Math.sin(t) * WHEEL_R);
    b.set(x, y + 1, spoke);
    for (let dx = -2; dx <= 2; dx++) for (let dy = 2; dy <= 6; dy++)
      b.set(x + dx, y + dy, dy === 2 ? shade(cabin[n & 1], 0.75) : dy === 4 && Math.abs(dx) <= 1 ? glass : cabin[n & 1]);
  }
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (dx * dx + dy * dy <= 5) b.set(dx, HUB + dy, night ? [255, 220, 120] : spoke);
  return b.done();
}

// 翻跟斗的小人：站著 → 蹲下 → 跳起來翻一圈（縮成一團轉 4 格）→ 落地蹲 → 舉手歡呼。每 2.5 秒一次
const KID = {
  stand: ['.KKK.', '.hhh.', 'SSSSS', 'hSSSh', '.SSS.', '.PPP.', '.P.P.', '.P.P.', 'BB.BB'],
  crouch: ['.KKK.', '.hhh.', 'SSSSS', 'hSSSh', '.PPP.', 'PP.PP', 'BB.BB'],
  cheer: ['h...h', 'SKKKS', '.hhh.', '.SSS.', '.SSS.', '.PPP.', '.P.P.', '.P.P.', 'BB.BB'],
};
const rot = g => [...g[0]].map((_, c) => g.map(row => row[c]).reverse().join('')); // 順時針轉 90°
const SHIRTS = [[80, 150, 230], [230, 80, 80], [250, 200, 60], [110, 200, 120], [200, 110, 220], [250, 150, 70]];
const HAIR = [[60, 40, 30], [30, 26, 24], [150, 100, 50], [220, 180, 90]];
function kid(k, grid, lift, shirt, hair) {
  const b = builder(), col = { K: hair, h: [240, 196, 160], S: shirt, P: [52, 60, 90], B: [40, 34, 34] };
  const x0 = -(grid[0].length >> 1); // 以 x = 0 為中心，轉成橫的也不會左右跳；最下一列永遠是地面（跳起來時是空的）
  grid.forEach((row, r) => [...row].forEach((ch, c) => { if (col[ch]) b.set(x0 + c, r - grid.length + 1 - lift, shade(col[ch], k)); }));
  return b.done();
}
const KID_STEPS = [ // [到幾秒為止, 姿勢, 離地幾格]（半個循環 2.5 秒）
  [0.9, 'stand', 0], [1.1, 'crouch', 0], [1.2, 'r1', 4], [1.3, 'r2', 7], [1.4, 'r3', 7], [1.5, 'r0', 4], [1.65, 'crouch', 0], [2.5, 'cheer', 0]];
const ROLL = [1.1, 1.5]; // 在空中翻的那段（秒）：只有這時候往前移

// 蘑菇（小）：紅傘中間一點白、白柄；排愛心時才分得開
function mushroom(b, x, y, k) {
  const red = shade([214, 52, 48], k), dot = shade([250, 246, 236], k), stem = shade([236, 226, 206], k);
  b.set(x, y, stem);
  for (let dx = -1; dx <= 1; dx++) b.set(x + dx, y - 1, dx ? red : dot);
  b.set(x, y - 2, red);
}
// 十個蘑菇排成愛心，平躺在草地上（遠近壓扁成 0.6）。愛心形狀不動，蘑菇沿著輪廓順時針一個接一個往前走、互換位置：
// 每 0.5 秒走一格，5 秒剛好繞一圈回到原位；走路時一上一下地跳
const HEART_N = 10, HEART_F = 40, HEART_K = 0.9, FLAT = 0.6;
function heart(k, i) {
  const b = builder(), pts = [];
  for (let n = 0; n < HEART_N; n++) {
    const t = (n + i / HEART_F * HEART_N) / HEART_N * TAU, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([Math.round(x * HEART_K), Math.round(-y * HEART_K * FLAT) - 12 - ((i + n) & 1)]);
  }
  for (const [x, y] of pts.sort((p, q) => p[1] - q[1])) mushroom(b, x, y, k); // 後面的先畫
  return b.done(); // 最下一列固定是 y = 0（地面），x = 0 是愛心中心：每格對得齊
}

export function buildVip(S) {
  const { cfg, W, H, objs, s, cy, ry, water, path, distL, C } = S;
  const ITEM = { w: 'wheel', a: 'kid', m: 'heart' };
  const want = [...VIP_PROPS].filter(L => String(cfg.props).includes(L) && sceneOk(ITEM[L], S)); // 不合場景（例如海洋、沙漠裡的蘑菇）就不放
  if (!want.length || !water) return {};
  const R = rng(cfg.seed * 13 + 5), k = envK(C), zoom = Math.max(1, Math.round(s));
  const taken = objs.filter(o => o.role === 'feature' || o.role === 'xmas' || o.role === 'halloween').map(o => [o.cx, o.base]);
  const land = (x, y) => x >= 0 && x < W && y >= 0 && y < H && !water[y * W + x] && !path[y * W + x];
  const spot = (gap, fits = () => true, item) => {
    for (let n = 0; n < 600; n++) { // 先找池子近側與左右、離岸不遠的草地；大湖時近側沒地，就放寬到任何看得到的地面
      const near = n < 300, top = near ? cy - ry * 0.3 : S.hz + 14 * s;
      const x = (W * (0.08 + R() * 0.84)) | 0, y = (top + R() * (H - 3 - top)) | 0, i = y * W + x;
      const loose = n >= 450; // 最後再放寬：靠岸、靠近別的地標也行，只要在地上
      if (y >= H || water[i] || path[i] || distL[i] < (loose ? 1 : 4 * s) || (near && distL[i] > 50 * s) || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < gap * s * (loose ? 0.5 : 1))) continue;
      if (!fits(x, y) || !groundOk(item, S, i)) continue;
      if (n < 450 && behindTree(objs, x, y, 12 * zoom)) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return null;
  };
  const added = [], put = (list, frame, p, item, shadow = true) => {
    if (!p) return;
    added.push(placeFrames(list, frame, p, zoom, { role: 'vip', item, shadow: shadow && item !== 'kid' })); // 小人會走動：影子在畫的時候跟著畫
  };
  if (want.includes('w')) {
    const night = k < 0.7, f = frames(Array.from({ length: 12 }, (_, i) => wheel(k, i / 12 * TAU / 4, i, night)));
    const tall = f[0].h * zoom + 2; // 整座摩天輪要在畫面裡（頂端不被切掉）
    const fits = (x, y) => y - tall >= 0 && land(x, y) && groundOk('wheel', S, y * W + x) && land(x - 18 * zoom, y) && land(x + 18 * zoom, y) && !taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 30 * s);
    const where = () => { // 2 倍大：先放對岸（池子後面、襯著天空），再放左右兩側，都不擋住水面中間；都放不下才放近側
      for (let n = 0; n < 600; n++) {
        const side = n >= 300, x = side ? (W * (R() < 0.5 ? 0.04 + R() * 0.14 : 0.82 + R() * 0.14)) | 0 : (W * (0.1 + R() * 0.8)) | 0;
        const y = side ? (tall + R() * (H - 2 - tall)) | 0 : (S.hz + 4 * s + R() * (cy - ry - S.hz - 4 * s)) | 0;
        if (y <= S.hz || !fits(x, y)) continue;
        taken.push([x, y]);
        return [x, y];
      }
      return spot(44, undefined, 'wheel');
    };
    put(f, t => Math.floor(t / LOOP * 12) % 12, where(), 'wheel');
  }
  if (want.includes('a')) {
    const g = { ...KID }, c = KID.crouch;
    g.r0 = c; g.r1 = rot(c); g.r2 = rot(g.r1); g.r3 = rot(g.r2);
    for (let n = 0; n < cfg.kids; n++) { // 最多 10 個小人：衣服、髮色不同，翻的時間錯開
      const shirt = SHIRTS[(R() * SHIRTS.length) | 0], hair = HAIR[(R() * HAIR.length) | 0], off = R() * LOOP / 2;
      const f = frames(KID_STEPS.map(([, pose, lift]) => kid(k, g[pose], lift, shirt, hair)));
      // 翻跟斗會往前滾：前半個循環往 ang 翻過去、後半個循環轉身翻回來；站著、蹲下、歡呼時不動。整條路都要在草地上
      const ang = heading(R, 40), len = 9 * zoom, p = spot(n ? 9 : 18, (x, y) => pathOk(linePts(x, y, ang, len, 4), land), 'kid');
      put(f, t => { const u = (t + off) % (LOOP / 2); return KID_STEPS.findIndex(([end]) => u < end); }, p, 'kid');
      if (p) added.at(-1).move = t => {
        const T = (t + off) % LOOP, back = T >= LOOP / 2, u = T % (LOOP / 2), q = Math.min(1, Math.max(0, (u - ROLL[0]) / (ROLL[1] - ROLL[0])));
        const [dx, dy] = project(len * (back ? 1 - q : q), 0, ang);
        return { dx, dy, flip: faceOf(ang, back) < 0 }; // 畫格是往右翻的
      };
    }
  }
  if (want.includes('m')) {
    const f = frames(Array.from({ length: HEART_F }, (_, i) => heart(k, i)));
    const z = zoom, onLand = (x, y) => [[0, -12], [-17, -12], [17, -12], [0, -24], [0, -2], [-10, -20], [10, -20], [-10, -5], [10, -5]].every(([dx, dy]) => { const X = x + dx * z, Y = y + dy * z; return land(X, Y) && groundOk('heart', S, Y * W + X); }); // 整顆愛心都在草地上
    put(f, t => Math.floor(t / LOOP * HEART_F) % HEART_F, spot(26, onLand, 'heart'), 'heart', false);
  }
  castShadows(S, added.filter(o => o.shadow));
  objs.push(...added);
  objs.sort((a, b) => a.base - b.base);
  return {};
}
