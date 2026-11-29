// 天氣：晴、多雲、霧、雨（雪是節日主題 snow）。cfg.weather 是手動選的；空白 = 跟著地點的即時天氣（cfg.wxLive），沒有就是晴。
//   多雲：天空偏灰、雲變多；雨：更灰、雲更多、雨絲斜斜落下、水面漣漪變多；霧：天空泛白、
//   整個畫面越遠越白（近處淡一點），一條條霧帶慢慢飄過。每樣效果都在 5 秒循環內走完，影片接得起來。
import { LOOP } from '../../core/config.js';
import { TAU } from '../../core/math.js';
import { hex, mix, rng } from '../../core/color.js';

export const wxOf = cfg => cfg.weather || cfg.wxLive || 'clear';
// 雲量：buildSky 的雲門檻（越小雲越多）
export const cloudCut = cfg => ({ cloudy: 0.38, rain: 0.3, fog: 1 }[wxOf(cfg)] ?? 0.52);

const toHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const GREY = [150, 156, 164], FOG = [206, 212, 216];
// 天氣改配色：在 buildScene 一開始套用（和雪地配色一樣，不寫回網址）
export function weatherColors(cfg) {
  const wx = wxOf(cfg);
  if (wx === 'clear') return cfg;
  const tint = (k, c, f) => toHex(mix(hex(cfg[k]), c, f));
  if (wx === 'cloudy') return { ...cfg, sky: tint('sky', GREY, 0.35) };
  if (wx === 'rain') return { ...cfg, sky: tint('sky', GREY, 0.55), grass: tint('grass', [60, 70, 70], 0.12), ripples: Math.max(cfg.ripples, 1.6), sparkles: Math.min(cfg.sparkles, 0.2) };
  return { ...cfg, sky: tint('sky', FOG, 0.5), sparkles: Math.min(cfg.sparkles, 0.2) }; // fog
}

export function buildWeather(S) {
  const { cfg, W, H } = S, wx = wxOf(cfg), out = { wx, rain: [] };
  if (wx !== 'rain') return out;
  const R = rng(cfg.seed * 41 + 3);
  for (let k = 0, n = Math.round(W * H / 260); k < n; k++) out.rain.push({ x: R() * W, y: R() * H, len: 2 + (R() < 0.4), fall: 3 + ((R() * 2) | 0) });
  return out;
}

// 雨絲：每循環落下 3–4 個畫面高（整數 → 接得起來），往左下斜
export function paintRain(S, out, { t, pset }) {
  if (!S.rain?.length) return;
  const { W, H, C } = S, u = t / LOOP, col = mix(C.sky, [235, 240, 245], 0.55).map(Math.round);
  for (const d of S.rain) {
    const y = (d.y + u * d.fall * H) % H, x = ((d.x - y * 0.25) % W + W) % W;
    for (let k = 0; k < d.len; k++) pset(x - k * 0.25, y - k, col);
  }
}

// 霧：最後一個 pass，直接混進輸出的顏色。天空最濃，地面越遠越濃；霧帶每循環往右飄一圈
export function paintFog(S, out, { t }) {
  if (S.wx !== 'fog') return;
  const { W, H, hz, GH, C } = S, fog = mix(C.sky, FOG, 0.35), ph = t / LOOP * TAU;
  for (let y = 0; y < H; y++) {
    const far = y < hz ? 1 : 1 - Math.min(1, (y - hz) / GH), base = y < hz ? 0.55 : 0.12 + 0.5 * far ** 1.4;
    for (let x = 0; x < W; x++) {
      const band = 0.1 * Math.sin(x / W * TAU * 2 - ph + y * 0.21) * Math.sin(y * 0.07 + ph), f = Math.min(0.85, Math.max(0, base + band));
      const o = (y * W + x) * 4;
      out[o] += (fog[0] - out[o]) * f; out[o + 1] += (fog[1] - out[o + 1]) * f; out[o + 2] += (fog[2] - out[o + 2]) * f;
    }
  }
}
