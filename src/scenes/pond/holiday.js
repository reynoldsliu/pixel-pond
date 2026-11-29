// 節日主題：雪地配色、飄雪、樹上的燈飾。用自己的亂數（不吃共用的 R），開關主題不會換掉整張畫。
// 每樣東西都在 LOOP 秒內走完整數圈，所以影片頭尾一樣接得起來。
import { LOOP, THEMES } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { hash, hex, mix, rng } from '../../core/color.js';
import { swayDx } from './objects.js';

const toHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const LIGHTS = [[255, 74, 60], [255, 212, 84], [126, 226, 120], [110, 172, 255]];

// 雪地：地面是被天空照亮的雪（白天偏白、黃昏偏暖、夜晚偏藍暗），岸泥半埋在雪裡，樹葉蒙一層霜
export function snowColors(cfg) {
  if (!THEMES[cfg.theme]?.snow) return cfg;
  const sky = hex(cfg.sky), grass = mix(sky, [255, 255, 255], 0.4);
  return { ...cfg, grass: toHex(grass), dirt: toHex(mix(grass, hex(cfg.dirt), 0.55)), foliage: toHex(mix(hex(cfg.foliage), grass, 0.15)), leaf: '#ffffff' };
}

export function buildHoliday({ cfg, W, H, objs }) {
  const th = THEMES[cfg.theme];
  if (!th) return { snow: [], lights: [] };
  const R = rng(cfg.seed * 31 + 7), snow = [], lights = [];
  // 雪花：遠的 1 px、慢；近的 2 px、快。每個循環落下 1 或 2 個畫面高，左右飄 1–2 圈
  if (th.snow) for (let k = 0, n = Math.round(W * H / 320); k < n; k++) {
    const near = R() < 0.3;
    snow.push({ x: R() * W, y: R() * H, fall: near ? 2 : 1, sway: 1 + (R() < 0.5), ph: R() * TAU, amp: (near ? 1.5 : 1) * (0.6 + R()), near });
  }
  // 燈飾：掛在會擺動的樹與灌木上（樹幹那一段不掛），跟著樹一起搖
  if (th.lights) for (const o of objs) {
    if (!o.sway || o.h < 10) continue;
    for (let k = 0, n = Math.min(30, Math.max(3, Math.round(o.w * o.h / 70))), tries = 0; k < n && tries < n * 20; tries++) {
      const c = (R() * o.w) | 0, r = (R() * o.h * 0.8) | 0;
      if (o.px[(r * o.w + c) * 4 + 3]) { lights.push({ o, c, r, color: LIGHTS[(R() * 4) | 0], id: lights.length }); k++; }
    }
  }
  return { snow, lights };
}

// 每 0.5 秒換一次亮暗（5 秒 = 10 格，剛好一個循環）
export function paintLights(S, out, { t, pset }) {
  const f = Math.floor(t * 2) % 10;
  for (const L of S.lights) if (hash(L.id, f, 5) < 0.7) pset(L.o.x1 + L.c + swayDx(L.o, L.r, t, S.cfg.wind), L.o.y1 + L.r, L.color);
}

export function paintSnow(S, out, { t, pset }) {
  const { W, H, cfg } = S, u = t / LOOP, far = [226, 234, 242], white = [255, 255, 255];
  for (const F of S.snow) {
    const x = ((F.x + Math.sin(u * TAU * F.sway + F.ph) * F.amp * (0.5 + cfg.wind)) % W + W) % W, y = (F.y + u * F.fall * H) % H;
    pset(x, y, F.near ? white : far);
    if (F.near) pset(x + 1, y, white);
  }
}
