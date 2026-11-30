// 環境底音（第一階段）：從場景算出每一層聲音要多大聲（0–1），不碰瀏覽器，可以用 node 測。
//   water：池塘、湖、河的水聲（輕輕拍岸）；waves：海岸、海洋的海浪（跟畫面上的浪同步一推一退）
//   wind：風（跟著風力滑桿，下雨時大一點）；rain：雨聲（天氣是雨時）
//   crickets：蟲鳴（夜晚、黃昏的陸地上；下雨、下雪、海洋上沒有）
//   主題：雪地／聖誕主題時整體安靜下來（雪會吸音，水聲、風聲都小一點）
// 實際發聲在 ui/audio.js。
import { LOOP, THEMES } from '../core/config.js';

export const SURF = LOOP / 2; // 畫面上浪打上岸的週期（water.js 的 surfPhase）
export const CRASH = 0.6; // 一個浪週期裡，浪打到最高的那一刻（0–1）

export function soundscape(S) {
  const cfg = S?.cfg || {}, wx = S?.wx || 'clear', pond = S?.type === 'pond', sea = pond && !!S.sea;
  const wind = Math.min(1, Math.max(0, (cfg.wind ?? 1) / 3)), snow = !!THEMES[cfg.theme]?.snow || cfg.palette === 'winter', hush = snow ? 0.6 : 1;
  // 天色：天空越暗越是晚上；紅多藍少是黃昏（即時同步的天色不一定有 palette 名稱，所以看顏色）
  const [r = 200, g = 220, b = 230] = S?.C?.sky || [], lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255, dusk = r - b > 60;
  const bugs = !pond || S.habitat === 'ocean' || snow || wx === 'rain' ? 0 : lum < 0.6 ? 0.45 : dusk ? 0.25 : 0;
  return {
    water: (pond && !sea ? 0.55 : 0) * hush,
    waves: sea ? (S.habitat === 'ocean' ? 0.85 : 0.65) : 0,
    wind: Math.min(1, 0.06 + wind * 0.6 + (wx === 'rain' ? 0.15 : 0)) * (snow ? 0.75 : 1),
    rain: wx === 'rain' ? 0.7 : 0,
    crickets: bugs,
    surf: SURF / (cfg.speed || 1), // 秒：速度滑桿會讓浪變快
  };
}

// ---------- 第三階段：錄影帶聲音 ----------
// 有聲音時先試指定了音訊編碼的格式（Safari：mp4 + AAC；Chrome、Firefox：webm + Opus），都不支援再退回只指定容器的
export const videoTypes = audio => [...(audio ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : []), 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
// 聲音剛啟動時先跑一下再開始錄：底音淡入到位，循環前一刻的事件聲尾巴（拍尾、煙火、鬼叫最長約 2 秒）也排好了，
// 這樣影片開頭聽起來跟播完接回去時一樣
export const PREROLL = 2.5;

// ---------- 第二階段：事件音效的排程（純函式） ----------
// 場景時間 [s0, s1) 之間會發生的事件：每個事件在 at + k·every 發聲。回傳 [{ e, s }]（s = 場景時間），依時間排好
export function upcoming(events, s0, s1) {
  const out = [];
  for (const e of events) for (let s = e.at + Math.ceil((s0 - e.at) / e.every) * e.every; s < s1; s += e.every) out.push({ e, s });
  return out.sort((a, b) => a.s - b.s);
}
// 位置 → 左右聲道（-1 左、1 右，留一點不要完全偏一邊）與遠近音量（畫面越上面越遠、越小聲）
export const placeOf = (e, W, H) => ({
  pan: Math.max(-0.85, Math.min(0.85, (e.x / W) * 2 - 1)),
  gain: (e.vol ?? 0.5) * (0.35 + 0.65 * Math.max(0, Math.min(1, e.y / H))),
});
