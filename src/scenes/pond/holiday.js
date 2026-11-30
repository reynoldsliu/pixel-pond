// 節日主題：雪地配色、飄雪、樹上的燈飾與聖誕襪、地上的麋鹿與禮物，
// 再加一個隨機事件（二選一）：天上飛過的麋鹿雪橇沿路灑下禮物與草莓，或站在地上的聖誕老人。
// 用自己的亂數（不吃共用的 R），開關主題不會換掉整張畫。每樣會動的東西都在一個循環內走完，影片頭尾接得起來。
import { LOOP, THEMES } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { hash, hex, mix, rng, shade } from '../../core/color.js';
import { builder, envK, frames } from '../../sprites/library.js';
import { swayDx, placeSprite, placeFrames, behindTree, castShadows } from './objects.js';
import { groundOk } from './rules.js';
import { heading, travel, pingpong, faceOf, linePts, pathOk, planRounds, roundOf } from './motion.js';

const GRAZE = 2.2; // 麋鹿每個循環低頭吃草的秒數（站著不動）

const toHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const LIGHTS = [[255, 74, 60], [255, 212, 84], [126, 226, 120], [110, 172, 255]];
const RED = [204, 40, 44], WHITE = [246, 246, 240], GOLD = [236, 190, 70], SKIN = [240, 196, 160], BOOT = [44, 34, 34];

// 雪地：地面是被天空照亮的雪（白天偏白、黃昏偏暖、夜晚偏藍暗），岸泥半埋在雪裡，樹葉蒙一層霜
export function snowColors(cfg) {
  if (!THEMES[cfg.theme]?.snow) return cfg;
  const sky = hex(cfg.sky), grass = mix(sky, [255, 255, 255], 0.4);
  return { ...cfg, grass: toHex(grass), dirt: toHex(mix(grass, hex(cfg.dirt), 0.55)), foliage: toHex(mix(hex(cfg.foliage), grass, 0.15)), leaf: '#ffffff' };
}

// ---------- 小圖（y ≤ 0 往上畫，最下一列是地面）。k：夜晚壓暗 ----------
// pose：'up' 抬頭、'graze' 低頭吃雪下的草、'flick' 抬頭甩尾巴
function reindeer(k, rudolph, pose = 'up') {
  const b = builder(), fur = shade([142, 94, 58], k), dark = shade([96, 60, 38], k), tan = shade([214, 182, 130], k), down = pose === 'graze';
  for (const x of pose === 'walk' ? [0, 2, 7, 9] : [1, 2, 7, 8]) for (let y = 0; y >= -3; y--) // walk：跨步，前後腳張開 b.set(x, y, y === 0 ? shade(BOOT, k) : dark);
  for (let x = 1; x <= 8; x++) b.set(x, -4, dark);
  for (let y = -5; y >= -6; y--) for (let x = 0; x <= 9; x++) b.set(x, y, fur);
  for (let x = 1; x <= 8; x++) b.set(x, -7, mix(fur, tan, 0.3));
  b.set(10, pose === 'flick' ? -8 : -7, shade(WHITE, k));
  const head = down
    ? [[0, -7], [-1, -6], [-1, -5], [-2, -5], [-4, -3], [-3, -3], [-2, -3], [-1, -3], [-4, -4], [-3, -4], [-2, -4], [-1, -4]]
    : [[0, -8], [1, -8], [0, -9], [-1, -9], [-3, -10], [-2, -10], [-1, -10], [0, -10], [-3, -11], [-2, -11], [-1, -11], [0, -11], [-1, -12], [0, -12]];
  for (const [x, y] of head) b.set(x, y, fur);
  b.outline(0.75);
  const antlers = down ? [[-1, -6], [-2, -7], [-3, -8], [-1, -8], [0, -8], [0, -9], [1, -9]] : [[-1, -13], [-1, -14], [-2, -15], [-3, -16], [-1, -15], [-1, -16], [0, -14], [1, -15], [1, -16], [2, -16]];
  for (const [x, y] of antlers) b.set(x, y, tan);
  b.set(-2, down ? -4 : -11, shade(BOOT, k));
  b.set(-5 + !down, down ? -3 : -10, rudolph ? [255, 60, 50] : shade(BOOT, k));
  return b.done();
}

function gift(k, R) {
  const b = builder(), box = shade([[204, 40, 44], [40, 140, 80], [60, 110, 200], [236, 190, 70], [170, 70, 180]][(R() * 5) | 0], k);
  const rib = shade(box[1] > 150 && box[0] > 200 ? RED : GOLD, k), w = 5 + ((R() * 3) | 0), h = 4 + ((R() * 3) | 0), mid = w >> 1;
  for (let y = 0; y > -h; y--) for (let x = 0; x < w; x++) b.set(x, y, y === 1 - h ? mix(box, [255, 255, 255], 0.2) : box);
  b.outline(0.7);
  for (let y = 0; y > -h; y--) b.set(mid, y, rib);
  for (let x = 0; x < w; x++) b.set(x, 2 - h, rib);
  for (const dx of [-1, 0, 1]) b.set(mid + dx, -h, rib);
  return b.done();
}

// pose：'idle'、'wave1' / 'wave2' 舉起右手揮、'hop' 笑到身體一顛（禮物袋不動）
function santa(k, pose = 'idle') {
  const b = builder(), red = shade(RED, k), white = shade(WHITE, k), boot = shade(BOOT, k), sack = shade([150, 104, 60], k), dy = pose === 'hop' ? -1 : 0;
  const fill = (x0, x1, y0, y1, c, d = dy) => { for (let y = y0; y >= y1; y--) for (let x = x0; x <= x1; x++) b.set(x, y + d, c); };
  const arm = pose === 'wave1' ? [[5, -10], [6, -11], [6, -12], [6, -13]] : pose === 'wave2' ? [[5, -10], [6, -10], [7, -11], [7, -12]] : [[5, -7], [5, -8], [5, -9], [5, -10]];
  fill(-3, -1, 0, -1, boot, 0); fill(1, 3, 0, -1, boot, 0);
  fill(-3, -1, -2, -4, red); fill(1, 3, -2, -4, red);
  fill(-4, 4, -5, -10, red); fill(-5, -5, -7, -10, red);
  for (const [x, y] of arm) fill(x, x, y, y, red);
  fill(6, 10, 0, -5, sack, 0); fill(7, 9, -6, -7, sack, 0);
  b.outline(0.72);
  fill(-4, 4, -5, -5, white); fill(0, 0, -6, -10, white);
  fill(-4, 4, -7, -7, boot); fill(0, 0, -7, -7, shade(GOLD, k));
  fill(-5, -5, -6, -6, boot);
  const [mx, my] = pose === 'wave1' ? [6, -14] : pose === 'wave2' ? [7, -13] : [5, -6];
  fill(mx, mx, my, my, boot); fill(8, 8, -6, -6, shade(GOLD, k), 0);
  fill(-2, 2, -10, -12, white); fill(-1, 1, -9, -9, white);
  fill(-2, 2, -13, -13, shade(SKIN, k)); fill(-1, -1, -13, -13, boot); fill(1, 1, -13, -13, boot);
  if (pose === 'hop') fill(-1, 1, -11, -11, shade([150, 60, 60], k)); // 張嘴大笑
  fill(-3, 3, -14, -14, white); fill(-2, 2, -15, -15, red); fill(-1, 1, -16, -16, red); fill(1, 2, -17, -17, red); fill(3, 3, -17, -17, white);
  return b.done();
}

// 薑餅屋（舊版的 1.5 倍大）：餅乾牆、巧克力屋頂鋪糖霜、糖果裝飾、煙囪；窗戶透出暖光（夜裡也亮）
function gingerbread(k) {
  const b = builder(), wall = shade([182, 112, 58], k), roof = shade([112, 66, 40], k), icing = shade(WHITE, k);
  for (let y = 0; y >= -9; y--) for (let x = 1; x <= 18; x++) b.set(x, y, wall);
  for (let r = 0; r <= 9; r++) for (let x = r; x <= 19 - r; x++) b.set(x, -10 - r, roof);
  for (let y = -14; y >= -18; y--) for (let x = 14; x <= 16; x++) b.set(x, y, roof);
  b.outline(0.72);
  for (let r = 0; r <= 9; r++) { b.set(r, -10 - r, icing); b.set(19 - r, -10 - r, icing); }
  for (let x = 1; x <= 18; x++) b.set(x, x % 2 ? -9 : -8, icing); // 牆頂的糖霜波浪
  for (let x = 14; x <= 16; x++) b.set(x, -19, icing);
  for (let y = 0; y >= -5; y--) for (let x = 8; x <= 11; x++) b.set(x, y, shade(y === -5 ? [120, 66, 34] : [96, 52, 28], k));
  b.set(10, -2, shade(GOLD, k));
  for (const x0 of [3, 14]) for (let x = x0; x <= x0 + 2; x++) for (let y = -4; y >= -6; y--) b.set(x, y, x === x0 + 1 || y === -5 ? [255, 236, 170] : [255, 206, 110]);
  for (const [x, y, c] of [[5, -13, RED], [9, -15, [60, 170, 80]], [12, -12, RED], [8, -18, RED], [3, -11, [60, 170, 80]], [15, -11, [60, 170, 80]], [10, -11, [250, 230, 90]]]) b.set(x, y, shade(c, k));
  for (const x of [1, 18]) for (let y = 0; y >= -7; y--) b.set(x, y, (y & 1) ? shade(RED, k) : icing); // 兩側拐杖糖柱
  return b.done();
}

// 雪橇（往左飛）：兩隻麋鹿（領頭的紅鼻子）→ 韁繩 → 紅色雪橇、聖誕老人與禮物袋（在 x = 30）。
// step：麋鹿奔跑的兩格，前後腳伸直 ↔ 收起；兩隻麋鹿步伐相反，頭跟著一點一點
const SACK_X = 30;
function sleigh(k, step) {
  const b = builder(), fur = shade([142, 94, 58], k), tan = shade([214, 182, 130], k), red = shade(RED, k), gold = shade(GOLD, k);
  const deer = (ox, nose, st) => {
    const hy = st ? 1 : 0; // 收腳時頭低一格
    for (let x = 0; x <= 5; x++) { b.set(ox + x, -2, fur); b.set(ox + x, -3, fur); }
    const legs = st ? [[0, -1], [1, -1], [4, -1], [3, -1]] : [[-1, -1], [-2, 0], [5, -1], [6, 0]];
    for (const [x, y] of [[-1, -4 + hy], [-2, -4 + hy], [-1, -5 + hy], [-2, -5 + hy], ...legs]) b.set(ox + x, y, fur);
    for (const [x, y] of [[-1, -6 + hy], [-2, -7 + hy], [0, -7 + hy]]) b.set(ox + x, y, tan);
    b.set(ox - 3, -4 + hy, nose ? [255, 60, 50] : fur);
  };
  deer(2, true, step); deer(11, false, 1 - step);
  for (let x = 8; x <= 19; x++) b.set(x, -3, gold); // 韁繩
  for (let x = 20; x <= 32; x++) b.set(x, 0, gold);
  b.set(19, -1, gold); b.set(19, -2, gold);
  for (let y = -1; y >= -4; y--) for (let x = 21; x <= 32; x++) b.set(x, y, y === -4 ? gold : red);
  for (let y = -2; y >= -4; y--) b.set(20, y, red);
  for (let y = -5; y >= -8; y--) for (let x = 25; x <= 27; x++) b.set(x, y, red);
  for (const [x, y] of [[24, -7], [24, -8]]) b.set(x, y, shade(SKIN, k));
  for (const [x, y] of [[23, -6], [24, -6], [24, -5], [23, -5]]) b.set(x, y, shade(WHITE, k));
  for (let x = 24; x <= 27; x++) b.set(x, -9, shade(WHITE, k));
  for (const [x, y] of [[25, -10], [26, -10], [27, -10], [28, -11]]) b.set(x, y, red);
  b.set(29, -11, shade(WHITE, k));
  for (let y = -5; y >= -7; y--) for (let x = SACK_X - 1; x <= SACK_X + 1; x++) b.set(x, y, shade([150, 104, 60], k));
  return b.done();
}

// 草莓（3×5）：綠蒂、紅果、黃色小籽
function strawberry(k) {
  const b = builder(), red = shade([222, 44, 60], k), green = shade([70, 160, 70], k), seed = shade([250, 220, 110], k);
  for (const [x, y] of [[0, -3], [1, -3], [2, -3], [0, -2], [1, -2], [2, -2], [0, -1], [1, -1], [2, -1], [1, 0]]) b.set(x, y, red);
  b.set(0, -4, green); b.set(1, -4, green); b.set(2, -4, green); b.set(1, -5, green);
  b.set(0, -2, seed); b.set(2, -1, seed);
  return b.done();
}

const FALL = 1.2; // 禮物從袋子掉到地上的秒數
const GLYPH = { H: ['101', '101', '111', '101', '101'], O: ['111', '101', '101', '101', '111'] };
// 一隻聖誕襪（3×5，掛在 (0,0)，往下長）
const STOCKING = [[0, 0, 'w'], [1, 0, 'w'], [2, 0, 'w'], [0, 1, 'r'], [1, 1, 'r'], [0, 2, 'r'], [1, 2, 'r'], [0, 3, 'r'], [1, 3, 'r'], [2, 3, 'r'], [1, 4, 'r'], [2, 4, 'r']];

export function buildHoliday(S) {
  const { cfg, W, H, objs } = S, th = THEMES[cfg.theme];
  const out = { snow: [], lights: [], stockings: [], sleigh: null, santa: null, fireworks: [] };
  if (!th) return out;
  const R = rng(cfg.seed * 31 + 7);
  if (th.fireworks) out.fireworks = buildFireworks(S, R);
  // 雪花：遠的 1 px、慢；近的 2 px、快。每個循環落下 1 或 2 個畫面高，左右飄 1–2 圈
  if (th.snow) for (let k = 0, n = Math.round(W * H / 320); k < n; k++) {
    const near = R() < 0.3;
    out.snow.push({ x: R() * W, y: R() * H, fall: near ? 2 : 1, sway: 1 + (R() < 0.5), ph: R() * TAU, amp: (near ? 1.5 : 1) * (0.6 + R()), near });
  }
  if (!th.lights || !S.water) return out; // 照片場景沒有地形與樹：只飄雪

  // 燈飾與聖誕襪：掛在會擺動的樹與灌木上（樹幹那一段不掛），跟著樹一起搖
  const trees = objs.filter(o => o.sway && o.h >= 10);
  for (const o of trees) {
    for (let k = 0, n = Math.min(30, Math.max(3, Math.round(o.w * o.h / 70))), tries = 0; k < n && tries < n * 20; tries++) {
      const c = (R() * o.w) | 0, r = (R() * o.h * 0.8) | 0;
      if (o.px[(r * o.w + c) * 4 + 3]) { out.lights.push({ o, c, r, color: LIGHTS[(R() * 4) | 0], id: out.lights.length }); k++; }
    }
    if (o.h >= 18 && R() < 0.45) for (let tries = 0; tries < 30; tries++) {
      const c = (o.w * (0.2 + R() * 0.6)) | 0, r = (o.h * (0.45 + R() * 0.25)) | 0;
      if (o.px[(r * o.w + c) * 4 + 3]) { out.stockings.push({ o, c, r }); break; }
    }
  }

  // 地上的東西：草地上、不在水裡或小徑上、離岸不遠、彼此分開
  const { s, cy, ry, water, path, distL, C } = S, k = envK(C), zoom = Math.max(1, Math.round(s)), taken = [];
  const spot = (x0 = 0.06, x1 = 0.94, item = 'gift') => {
    for (let n = 0; n < 300; n++) {
      const x = (W * (x0 + R() * (x1 - x0))) | 0, y = (cy - ry * 0.3 + R() * (H - cy + ry * 0.3 - 3)) | 0, i = y * W + x;
      if (y >= H || water[i] || path[i] || distL[i] < 4 * s || distL[i] > 45 * s || !groundOk(item, S, i) || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 16 * s)) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return null;
  };
  // anim：[畫格, 依時間挑格的函式]，影子用第一格
  const added = [], put = (sprite, p, item, anim) => {
    if (!p) return null;
    const [list, frame, off] = anim || [[sprite]], o = placeFrames(list, frame, p, zoom, { role: 'xmas', item, off });
    added.push(o);
    return o;
  };
  // 麋鹿：每 5 秒低頭吃一陣子雪下的草、抬頭、甩一下尾巴；每隻的節奏錯開
  const deer = (rudolph, walks) => {
    const f = frames(['up', 'graze', 'flick', 'walk'].map(pose => reindeer(k, rudolph, pose))), off = R() * LOOP;
    return [f, t => { const u = (t + off) % LOOP; return u < GRAZE ? 1 : u > 3.6 && u < 3.9 ? 2 : walks && Math.floor(u * 4) & 1 ? 3 : 0; }, off];
  };
  // 吃草時站著不動；其他時間慢慢走一小段再轉身走回來（腳一步一步交替），整條路都要在地上
  const walker = (rudolph, p) => {
    const ang = heading(R, 35), len = 10 * zoom, onGround = (a, l) => pathOk(linePts(p[0], p[1], a, l, 4), (x, y) => x >= 0 && y >= 0 && x < W && y < S.H && groundOk('reindeer', S, y * W + x) && !path[y * W + x]);
    const o = p && put(null, onGround(ang, len) ? p : null, 'reindeer', deer(rudolph, true));
    if (!o) return o;
    const off = o.off;
    // 每一輪吃完草往不同方向走（左右、遠近鏡像），走的距離 0.6–1.3 倍；整條路都要在地上
    const plan = planRounds(S, p[0] * 7919 + p[1], (r, h) => ({ ang: (h(1) < 0.5 ? ang : Math.PI - ang) * (h(2) < 0.5 ? 1 : -1), len: len * (0.6 + h(3) * 0.7) }), v => onGround(v.ang, v.len), { ang, len });
    o.move = (t, T) => {
      const v = T === undefined ? plan[0] : plan[roundOf(S, T, off)], w = pingpong(travel(((t + off) % LOOP) / LOOP, [[0, GRAZE / LOOP]]), v.ang, v.len);
      return { ...w, dx: w.x, dy: w.y, flip: faceOf(v.ang, w.back) > 0 }; // 畫格的頭朝左
    };
    return o;
  };
  for (let n = 0, m = 1 + (R() < 0.5); n < m; n++) { const r = n === 0 && R() < 0.5; walker(r, spot()); }
  // 禮物堆在樹根旁（樹幹左右、根部那一兩列，在樹前面）；低機率（cfg.rare %，預設 1 成）單獨落在空地上
  const roots = trees.filter(o => o.h >= 18 && o.base < H - 1);
  const atRoot = () => {
    for (let n = 0; n < 60 && roots.length; n++) {
      const o = roots[(R() * roots.length) | 0], x = Math.round(o.cx + (R() < 0.5 ? -1 : 1) * (2 + R() * o.w * 0.25) * zoom), y = o.base + ((R() * 3) | 0), i = y * W + x;
      if (x < 2 || x >= W - 2 || y >= H || !groundOk('gift', S, i) || path[i] || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 5 * zoom)) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return spot();
  };
  for (let n = 0, m = 2 + ((R() * 3) | 0); n < m; n++) put(gift(k, R), R() * 100 < cfg.rare ? spot() : atRoot(), 'gift');
  // 隨機事件，二選一：有天空才有雪橇
  // 雪橇沿路從禮物袋灑下禮物與草莓：每樣都挑好地上的落點（不落水），再回推它在哪一刻掉出袋子。
  // 落地要趕在這一輪結束前，所以只挑雪橇「夠早」飛過的位置
  if (S.hz > 10 && R() < 0.5) {
    const fl = frames([0, 1].map(st => sleigh(k, st))).map(f => placeSprite(f, 0, 0, zoom)), sp = fl[0];
    const D = Math.min(S.period, 6), startX = W + 4, span = W + sp.w + 8, sack = SACK_X * zoom - sp.x1, last = Math.min(D, S.period - FALL) - 0.1;
    const xMin = startX + sack - span * last / D, drops = [];
    for (let n = 0, m = 5 + ((R() * 4) | 0); n < m; n++) for (let tries = 0; tries < 60; tries++) {
      const x = Math.round(Math.max(3, xMin) + R() * (W - 3 - Math.max(3, xMin))), y = Math.round(S.hz + 3 + R() * (H - S.hz - 5)), i = y * W + x;
      if (!groundOk('gift', S, i) || path[i]) continue; // 落在地上：不落水、不落在遠山後露出的天空
      drops.push({ o: placeSprite(n === 0 || R() < 0.5 ? gift(k, R) : strawberry(k), 0, 0, zoom), x, y, tr: (startX + sack - x) / span * D });
      break;
    }
    out.sleigh = { frames: fl, D, startX, span, drops, y: Math.round(S.hz * (0.25 + R() * 0.25)) };
  }
  // 地上的聖誕老人不單獨出現：左邊站一隻麋鹿陪著（紅鼻子），腳邊放一個禮物
  if (!out.sleigh) {
    const ok = (x, y) => x >= 4 && x < W - 4 && y < H && !water[y * W + x] && !path[y * W + x];
    for (let n = 0; n < 40; n++) {
      const p = spot(0.2, 0.8);
      if (!p) break;
      const mate = [p[0] - 14 * zoom, p[1] + zoom], box = [p[0] + 14 * zoom, p[1] + zoom];
      const hidden = behindTree(objs, p[0], p[1], 20 * zoom);
      if (hidden || !ok(...mate) || !ok(...box)) { taken.pop(); continue; }
      // 聖誕老人：先揮手、停一下，再「呵呵」大笑（身體一顛一顛、頭上冒對話框）
      const sf = frames(['idle', 'wave1', 'wave2', 'hop'].map(pose => santa(k, pose)));
      out.santa = put(null, p, 'santa', [sf, t => t < 1.6 ? 1 + (Math.floor(t * 4) & 1) : t >= 2.4 && t < 3.6 ? 3 * (Math.floor(t * 5) & 1) : 0]);
      put(null, mate, 'reindeer', deer(true)); put(gift(k, R), box, 'gift');
      // 一半機率旁邊有一間薑餅屋（站在稍後方，右邊放不下就放左邊）
      if (R() < 0.5) for (const dx of [32, -38]) { const h = [p[0] + dx * zoom, p[1] - 2 * zoom]; if (ok(...h) && ok(h[0] + 11 * zoom, h[1]) && ok(h[0] - 11 * zoom, h[1])) { put(gingerbread(k), h, 'gingerbread'); break; } }
      break;
    }
  }
  castShadows(S, added.filter(o => !o.move)); // 會走的影子在畫的時候跟著畫
  objs.push(...added);
  objs.sort((a, b) => a.base - b.base);
  return out;
}

// 每 0.5 秒換一次亮暗（5 秒 = 10 格，剛好一個循環）；聖誕襪跟著樹擺
export function paintLights(S, out, { t, pset }) {
  const f = Math.floor(t * 2) % 10, wind = S.cfg.wind;
  for (const L of S.lights) if (hash(L.id, f, 5) < 0.7) pset(L.o.x1 + L.c + swayDx(L.o, L.r, t, wind), L.o.y1 + L.r, L.color);
  const k = envK(S.C);
  if (S.santa && t >= 2.4 && t < 3.6) { // 大笑時頭上冒「HO HO」對話框
    const o = S.santa, z = Math.max(1, Math.round(o.w / 16)), x0 = o.x1 + o.w / 2 - 9 * z - 2 * z, y0 = o.y1 - 9 * z;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 18; x++) if (!((x === 0 || x === 17) && (y === 0 || y === 6))) for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) pset(x0 + x * z + a, y0 + y * z + b, shade(WHITE, Math.max(0.8, k)));
    for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) { pset(x0 + 12 * z + a, y0 + 7 * z + b, shade(WHITE, Math.max(0.8, k))); pset(x0 + 13 * z + a, y0 + 8 * z + b, shade(WHITE, Math.max(0.8, k))); } // 對話框的尾巴指向嘴
    let cx = 1;
    for (const ch of 'HO HO') {
      if (ch !== ' ') for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (GLYPH[ch][r][c] === '1') for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) pset(x0 + (cx + c) * z + a, y0 + (1 + r) * z + b, RED);
      cx += ch === ' ' ? 1 : 4;
    }
  }
  for (const { o, c, r } of S.stockings) {
    const x = o.x1 + c + swayDx(o, r, t, wind), y = o.y1 + r;
    for (const [dx, dy, col] of STOCKING) pset(x + dx, y + dy, shade(col === 'w' ? WHITE : RED, k));
  }
}

// 雪橇：每個循環開頭從右往左飛過天空（最多 6 秒），禮物袋飛到落點正上方時掉下一個禮物，落地後留到循環結束
export function paintSleigh(S, out, { t, time, pset }) {
  const G = S.sleigh;
  if (!G) return;
  const P = S.period, tt = P === LOOP ? t : ((time * S.cfg.speed) % P + P) % P;
  const blit = (o, x0, y0) => {
    for (let r = 0; r < o.h; r++) for (let c = 0; c < o.w; c++) {
      const p = (r * o.w + c) * 4;
      if (o.px[p + 3]) pset(x0 + c, y0 + r, [o.px[p], o.px[p + 1], o.px[p + 2]]);
    }
  };
  if (tt < G.D) { // 每 0.125 秒換一步；整隊上下起伏
    const sp = G.frames[Math.floor(tt * 8) & 1];
    blit(sp, Math.round(G.startX - G.span * tt / G.D), G.y - sp.h + 1 + Math.round(Math.sin(tt * TAU * 1.5)));
  }
  for (const d of G.drops) if (tt >= d.tr) { // 掉出袋子後加速落下，落地後留到這一輪結束
    const u = Math.min(1, (tt - d.tr) / FALL), y = G.y - 3 + (d.y - G.y + 3) * u * u;
    blit(d.o, Math.round(d.x - d.o.w / 2), Math.round(y) - d.o.h + 1);
  }
}

// ---------- 🎆 煙火（VIP 彩蛋）：每個循環放 4 發，錯開時間；拖著火花升空 → 炸成兩圈 → 往下墜、閃爍熄滅 ----------
const FIRE = [[255, 90, 80], [255, 210, 90], [120, 230, 140], [120, 180, 255], [255, 130, 220], [255, 255, 255]];
const RISE = 0.7, BURST = 1.6; // 秒；4 發 × 間隔 1.25 秒，每發 2.3 秒，畫面上隨時有一到兩發
function buildFireworks(S, R) {
  const { W, H, hz } = S, top = hz > 12 ? hz : Math.round(H * 0.45), list = [];
  for (let k = 0; k < 4; k++) {
    const c = FIRE[(R() * FIRE.length) | 0];
    list.push({ id: k, t0: k * LOOP / 4 + R() * 0.3, x: W * (0.12 + R() * 0.76), y: top * (0.3 + R() * 0.3), y0: top, c, c2: FIRE[(R() * FIRE.length) | 0], n: 16 + ((R() * 10) | 0), r: Math.min(top * 0.5, W * 0.075) * (0.7 + R() * 0.3), ph: R() * TAU });
  }
  return list;
}
export function paintFireworks(S, out, { t, pset }) {
  for (const F of S.fireworks) {
    const u = ((t - F.t0) % LOOP + LOOP) % LOOP;
    if (u < RISE) { // 升空：越升越慢，尾巴三點漸暗
      const v = u / RISE, y = F.y0 + (F.y - F.y0) * (1 - (1 - v) ** 2), wob = hash(F.id, Math.floor(u * 20), 3) < 0.5 ? 0 : 1;
      for (let k = 0; k < 3; k++) pset(F.x + (k ? wob : 0), y + k * 2, mix(WHITE, F.c, k / 2).map(Math.round));
      continue;
    }
    const e = u - RISE;
    if (e >= BURST) continue;
    const v = e / BURST, rad = F.r * (1 - (1 - v) ** 3), drop = v * v * F.r * 0.4, f = Math.floor(e * 12);
    if (v < 0.08) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) pset(F.x + a, F.y + b, WHITE); // 炸開那一瞬間的白光
    for (let i = 0; i < F.n; i++) {
      const a = F.ph + i / F.n * TAU, cos = Math.cos(a), sin = Math.sin(a);
      for (const [k, col] of [[1, v < 0.15 ? WHITE : F.c], [0.82, F.c], [0.55, F.c2]]) {
        if (v > 0.55 && hash(i * 3 + k * 7, f, F.id) < (v - 0.55) * 2.4) continue; // 快熄的時候一閃一閃
        pset(F.x + cos * rad * k, F.y + sin * rad * k + drop * k, col);
      }
    }
  }
}

export function paintSnow(S, out, { t, pset }) {
  const { W, H, cfg } = S, u = t / LOOP, far = [226, 234, 242], white = [255, 255, 255];
  for (const F of S.snow) {
    const x = ((F.x + Math.sin(u * TAU * F.sway + F.ph) * F.amp * (0.5 + cfg.wind)) % W + W) % W, y = (F.y + u * F.fall * H) % H;
    pset(x, y, F.near ? white : far);
    if (F.near) pset(x + 1, y, white);
  }
}

// 聲音：雪橇飛過時一路叮叮噹噹（聲音跟著雪橇從右往左移）；聖誕老人大笑時「呵、呵、呵」（跟畫面的一顛一顛對齊）
export function xmasSounds(S) {
  const out = [], G = S.sleigh;
  if (G) for (let tt = 0; tt < G.D; tt += 0.2) out.push({ at: tt, every: S.period, kind: 'jingle', vol: 0.22, x: G.startX - G.span * tt / G.D, y: G.y });
  if (S.santa) for (const at of [2.4, 2.8, 3.2]) out.push({ at, every: LOOP, kind: 'ho', vol: 0.45, x: S.santa.cx, y: S.santa.base });
  return out;
}

// 聲音：煙火升空的咻——（跟 RISE 一樣長）、炸開的砰（再拖一串劈哩啪啦）
export const fireworkSounds = S => (S.fireworks || []).flatMap(F => [
  { at: ((F.t0 % LOOP) + LOOP) % LOOP, every: LOOP, kind: 'launch', vol: 0.25, x: F.x, y: F.y, dur: RISE },
  { at: (((F.t0 + RISE) % LOOP) + LOOP) % LOOP, every: LOOP, kind: 'boom', vol: 0.8, x: F.x, y: F.y },
]);
