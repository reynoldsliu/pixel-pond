// 色系（cfg.tone）：整張畫最後一道調色，獨立於場景主題（配色）。參數在 core/config.js 的 TONES。
// 每像素：飽和度 → 冷暖 → 暗部／亮部分別染色（split toning）→ 提亮 → 對比；retro 則照亮度換成固定的幾個顏色。
import { TONES } from '../core/config.js';

export function applyTone(out, key) {
  const T = TONES[key];
  if (!T || !key) return;
  const n = out.length;
  if (T.map) { // 限色：依亮度分段，用 2×2 交錯讓段與段之間不是硬切
    const M = T.map, k = M.length;
    for (let p = 0; p < n; p += 4) {
      const y = (out[p] * 0.299 + out[p + 1] * 0.587 + out[p + 2] * 0.114) / 256 * k, c = M[Math.min(k - 1, Math.floor(y))];
      out[p] = c[0]; out[p + 1] = c[1]; out[p + 2] = c[2];
    }
    return;
  }
  const { sat = 1, temp = 0, sh = null, hi = null, split = 0, lift = 0, con = 1 } = T;
  for (let p = 0; p < n; p += 4) {
    let r = out[p], g = out[p + 1], b = out[p + 2];
    const y = r * 0.299 + g * 0.587 + b * 0.114, u = y / 255;
    r = y + (r - y) * sat + temp; g = y + (g - y) * sat; b = y + (b - y) * sat - temp;
    if (split) {
      const a = (1 - u) * split, c = u * split;
      if (sh) { r += (sh[0] - r) * a; g += (sh[1] - g) * a; b += (sh[2] - b) * a; }
      if (hi) { r += (hi[0] - r) * c; g += (hi[1] - g) * c; b += (hi[2] - b) * c; }
    }
    if (lift) { r += (255 - r) * lift; g += (255 - g) * lift; b += (255 - b) * lift; }
    if (con !== 1) { r = (r - 128) * con + 128; g = (g - 128) * con + 128; b = (b - 128) * con + 128; }
    out[p] = r; out[p + 1] = g; out[p + 2] = b; // Uint8ClampedArray 自己夾在 0–255
  }
}
