// 節日主題：雪地配色、飄雪、樹上的燈飾與聖誕襪、地上的麋鹿與禮物，
// 再加一個隨機事件（二選一）：天上飛過的麋鹿雪橇掉下一個禮物，或站在地上的聖誕老人。
// 用自己的亂數（不吃共用的 R），開關主題不會換掉整張畫。每樣會動的東西都在一個循環內走完，影片頭尾接得起來。
import { LOOP, THEMES } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { hash, hex, mix, rng, shade } from '../../core/color.js';
import { builder, envK } from '../../sprites/library.js';
import { swayDx, placeSprite, castShadows } from './objects.js';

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
function reindeer(k, rudolph) {
  const b = builder(), fur = shade([142, 94, 58], k), dark = shade([96, 60, 38], k), tan = shade([214, 182, 130], k);
  for (const x of [1, 2, 7, 8]) for (let y = 0; y >= -3; y--) b.set(x, y, y === 0 ? shade(BOOT, k) : dark);
  for (let x = 1; x <= 8; x++) b.set(x, -4, dark);
  for (let y = -5; y >= -6; y--) for (let x = 0; x <= 9; x++) b.set(x, y, fur);
  for (let x = 1; x <= 8; x++) b.set(x, -7, mix(fur, tan, 0.3));
  b.set(10, -7, shade(WHITE, k));
  for (const [x, y] of [[0, -8], [1, -8], [0, -9], [-1, -9], [-3, -10], [-2, -10], [-1, -10], [0, -10], [-3, -11], [-2, -11], [-1, -11], [0, -11], [-1, -12], [0, -12]]) b.set(x, y, fur);
  b.outline(0.75);
  for (const [x, y] of [[-1, -13], [-1, -14], [-2, -15], [-3, -16], [-1, -15], [-1, -16], [0, -14], [1, -15], [1, -16], [2, -16]]) b.set(x, y, tan);
  b.set(-2, -11, shade(BOOT, k));
  b.set(-4, -10, rudolph ? [255, 60, 50] : shade(BOOT, k));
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

function santa(k) {
  const b = builder(), red = shade(RED, k), white = shade(WHITE, k), boot = shade(BOOT, k), sack = shade([150, 104, 60], k);
  const fill = (x0, x1, y0, y1, c) => { for (let y = y0; y >= y1; y--) for (let x = x0; x <= x1; x++) b.set(x, y, c); };
  fill(-3, -1, 0, -1, boot); fill(1, 3, 0, -1, boot);
  fill(-3, -1, -2, -4, red); fill(1, 3, -2, -4, red);
  fill(-4, 4, -5, -10, red); fill(-5, -5, -7, -10, red); fill(5, 5, -7, -10, red);
  fill(6, 10, 0, -5, sack); fill(7, 9, -6, -7, sack);
  b.outline(0.72);
  fill(-4, 4, -5, -5, white); fill(0, 0, -6, -10, white);
  fill(-4, 4, -7, -7, boot); b.set(0, -7, shade(GOLD, k));
  b.set(-5, -6, boot); b.set(5, -6, boot); b.set(8, -6, shade(GOLD, k));
  fill(-2, 2, -10, -12, white); fill(-1, 1, -9, -9, white);
  fill(-2, 2, -13, -13, shade(SKIN, k)); b.set(-1, -13, boot); b.set(1, -13, boot);
  fill(-3, 3, -14, -14, white); fill(-2, 2, -15, -15, red); fill(-1, 1, -16, -16, red); fill(1, 2, -17, -17, red); b.set(3, -17, white);
  return b.done();
}

// 雪橇（往左飛）：兩隻麋鹿（領頭的紅鼻子）→ 韁繩 → 紅色雪橇、聖誕老人與禮物袋。sack：禮物袋在圖中的 x
function sleigh(k) {
  const b = builder(), fur = shade([142, 94, 58], k), tan = shade([214, 182, 130], k), red = shade(RED, k), gold = shade(GOLD, k);
  const deer = (ox, nose) => {
    for (let x = 0; x <= 5; x++) { b.set(ox + x, -2, fur); b.set(ox + x, -3, fur); }
    for (const [x, y] of [[-1, -4], [-2, -4], [-1, -5], [-2, -5], [-1, -1], [-2, 0], [5, -1], [6, 0]]) b.set(ox + x, y, fur);
    for (const [x, y] of [[-1, -6], [-2, -7], [0, -7]]) b.set(ox + x, y, tan);
    b.set(ox - 3, -4, nose ? [255, 60, 50] : fur);
  };
  deer(2, true); deer(11, false);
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
  for (let y = -5; y >= -7; y--) for (let x = 29; x <= 31; x++) b.set(x, y, shade([150, 104, 60], k));
  return b.done();
}

// 一隻聖誕襪（3×5，掛在 (0,0)，往下長）
const STOCKING = [[0, 0, 'w'], [1, 0, 'w'], [2, 0, 'w'], [0, 1, 'r'], [1, 1, 'r'], [0, 2, 'r'], [1, 2, 'r'], [0, 3, 'r'], [1, 3, 'r'], [2, 3, 'r'], [1, 4, 'r'], [2, 4, 'r']];

export function buildHoliday(S) {
  const { cfg, W, H, objs } = S, th = THEMES[cfg.theme];
  const out = { snow: [], lights: [], stockings: [], sleigh: null };
  if (!th) return out;
  const R = rng(cfg.seed * 31 + 7);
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
  const spot = (x0 = 0.06, x1 = 0.94) => {
    for (let n = 0; n < 300; n++) {
      const x = (W * (x0 + R() * (x1 - x0))) | 0, y = (cy - ry * 0.3 + R() * (H - cy + ry * 0.3 - 3)) | 0, i = y * W + x;
      if (y >= H || water[i] || path[i] || distL[i] < 4 * s || distL[i] > 45 * s || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 16 * s)) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return null;
  };
  const added = [], put = (sprite, p) => { if (p) added.push(Object.assign(placeSprite(sprite, p[0], p[1], zoom), { role: 'xmas', sway: 0, ph: 0, anim: null })); };
  for (let n = 0, m = 1 + (R() < 0.5); n < m; n++) put(reindeer(k, n === 0 && R() < 0.5), spot());
  // 禮物堆在樹根旁（樹幹左右、根部那一兩列，在樹前面）；只有 1 成機率單獨落在空地上
  const roots = trees.filter(o => o.h >= 18 && o.base < H - 1);
  const atRoot = () => {
    for (let n = 0; n < 60 && roots.length; n++) {
      const o = roots[(R() * roots.length) | 0], x = Math.round(o.cx + (R() < 0.5 ? -1 : 1) * (2 + R() * o.w * 0.25) * zoom), y = o.base + ((R() * 3) | 0), i = y * W + x;
      if (x < 2 || x >= W - 2 || y >= H || water[i] || path[i] || taken.some(p => Math.hypot(p[0] - x, p[1] - y) < 5 * zoom)) continue;
      taken.push([x, y]);
      return [x, y];
    }
    return spot();
  };
  for (let n = 0, m = 2 + ((R() * 3) | 0); n < m; n++) put(gift(k, R), R() < 0.1 ? spot() : atRoot());
  // 隨機事件，二選一：有天空才有雪橇
  if (S.hz > 10 && R() < 0.5) {
    const land = spot(0.35, 0.85);
    if (land) out.sleigh = { zoom, sprite: placeSprite(sleigh(k), 0, 0, zoom), gift: placeSprite(gift(k, R), 0, 0, zoom), land, y: Math.round(S.hz * (0.25 + R() * 0.25)) };
  }
  if (!out.sleigh) put(santa(k), spot(0.15, 0.85));
  castShadows(S, added);
  objs.push(...added);
  objs.sort((a, b) => a.base - b.base);
  return out;
}

// 每 0.5 秒換一次亮暗（5 秒 = 10 格，剛好一個循環）；聖誕襪跟著樹擺
export function paintLights(S, out, { t, pset }) {
  const f = Math.floor(t * 2) % 10, wind = S.cfg.wind;
  for (const L of S.lights) if (hash(L.id, f, 5) < 0.7) pset(L.o.x1 + L.c + swayDx(L.o, L.r, t, wind), L.o.y1 + L.r, L.color);
  const k = envK(S.C);
  for (const { o, c, r } of S.stockings) {
    const x = o.x1 + c + swayDx(o, r, t, wind), y = o.y1 + r;
    for (const [dx, dy, col] of STOCKING) pset(x + dx, y + dy, shade(col === 'w' ? WHITE : RED, k));
  }
}

// 雪橇：每個循環開頭從右往左飛過天空（最多 6 秒），禮物袋飛到落點正上方時掉下一個禮物，落地後留到循環結束
export function paintSleigh(S, out, { t, time, pset }) {
  const G = S.sleigh;
  if (!G) return;
  const P = S.period, tt = P === LOOP ? t : ((time * S.cfg.speed) % P + P) % P, D = Math.min(P, 6), { sprite: sp, gift: g, land } = G;
  const startX = S.W + 4, span = S.W + sp.w + 8, sack = 30 * G.zoom - sp.x1; // 禮物袋在圖裡的欄（畫雪橇時 x = 30）
  const xAt = u => startX - span * u / D;
  const drop = (startX + sack - land[0]) / span * D, fall = 1.2; // 禮物袋飛到落點正上方的時刻
  const blit = (o, x0, y0) => {
    for (let r = 0; r < o.h; r++) for (let c = 0; c < o.w; c++) {
      const p = (r * o.w + c) * 4;
      if (o.px[p + 3]) pset(x0 + c, y0 + r, [o.px[p], o.px[p + 1], o.px[p + 2]]);
    }
  };
  if (tt < D) blit(sp, Math.round(xAt(tt)), G.y - sp.h + 1 + Math.round(Math.sin(tt * TAU * 1.5)));
  if (tt >= drop) {
    const u = Math.min(1, (tt - drop) / fall), y = G.y + (land[1] - G.y) * u * u;
    blit(g, Math.round(land[0] - g.w / 2), Math.round(y) - g.h + 1);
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
