// 環境底音（第一階段）：從場景算出每一層聲音要多大聲（0–1），不碰瀏覽器，可以用 node 測。
//   water：池塘、湖、河的水聲（輕輕拍岸）；waves：海岸、海洋的海浪（跟畫面上的浪同步一推一退）
//   wind：風（跟著風力滑桿，下雨時大一點）；rain：雨聲（天氣是雨時）
// 實際發聲在 ui/audio.js。
import { LOOP } from '../core/config.js';

export const SURF = LOOP / 2; // 畫面上浪打上岸的週期（water.js 的 surfPhase）
export const CRASH = 0.6; // 一個浪週期裡，浪打到最高的那一刻（0–1）

export function soundscape(S) {
  const cfg = S?.cfg || {}, wx = S?.wx || 'clear', pond = S?.type === 'pond', sea = pond && !!S.sea;
  const wind = Math.min(1, Math.max(0, (cfg.wind ?? 1) / 3));
  return {
    water: pond && !sea ? 0.55 : 0,
    waves: sea ? (S.habitat === 'ocean' ? 0.85 : 0.65) : 0,
    wind: Math.min(1, 0.06 + wind * 0.6 + (wx === 'rain' ? 0.15 : 0)),
    rain: wx === 'rain' ? 0.7 : 0,
    surf: SURF / (cfg.speed || 1), // 秒：速度滑桿會讓浪變快
  };
}
