// 環境底音（第一階段）：從場景算出每一層聲音要多大聲（0–1），不碰瀏覽器，可以用 node 測。
//   water：池塘、湖、河的水聲（輕輕拍岸）；waves：海岸、海洋的海浪（跟畫面上的浪同步一推一退）
//   wind：風（跟著風力滑桿，下雨時大一點）；rain：雨聲（天氣是雨時）
//   主題：雪地／聖誕主題時整體安靜下來（雪會吸音，水聲、風聲都小一點）
// 第四階段：依地點（柯本氣候、生物地理區、季節、水域）與天色換聲音，都是畫面上看不到、但在那裡一定聽得到的：
//   crickets 蟋蟀：溫帶到熱帶陸地的夜晚、黃昏；乾燥氣候少一點；冬天、寒帶、下雨、海上沒有
//   cicadas 蟬：白天、熱帶全年，或溫暖氣候（Cfa、Cwa、Csa…夏季炎熱）的夏天
//   frogs 蛙群（低沉的呱呱合唱）：當地有蛙、不是冬天的池塘湖泊，晚上與黃昏；下雨後叫得更起勁
//   peepers 樹蛙（熱帶夜晚高音的唧唧合唱）
//   wind：寒帶、乾燥氣候的風大一點
//   placeSounds（事件）：海岸白天遠處的海鷗；溫帶、大陸性氣候有樹的夜晚有貓頭鷹（歐亞是灰林鴞的顫音，美洲是大角鴞的一串）
// 實際發聲在 ui/audio.js。
import { LOOP, THEMES } from '../core/config.js';
import { hash } from '../core/color.js';

export const SURF = LOOP / 2; // 畫面上浪打上岸的週期（water.js 的 surfPhase）
export const CRASH = 0.6; // 一個浪週期裡，浪打到最高的那一刻（0–1）

// 地點與天色：天空越暗越是晚上；紅多藍少是黃昏（即時同步的天色不一定有 palette 名稱，所以看顏色）
export function whereOf(S) {
  const cfg = S?.cfg || {}, e = S?.eco || {}, pond = S?.type === 'pond';
  const [r = 200, g = 220, b = 230] = S?.C?.sky || [], lum = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
  const night = lum < 0.6, dusk = !night && r - b > 60, snow = !!THEMES[cfg.theme]?.snow || cfg.palette === 'winter' || !!e.snow;
  const grp = e.group || 'C', kp = e.kp || '', winter = e.season === 'winter' || snow || grp === 'E';
  return { pond, night, dusk, day: !night && !dusk, snow, winter, grp, kp, wet: (S?.wx || 'clear') === 'rain', land: pond && S.habitat !== 'ocean',
    hot: grp === 'A' || (e.season === 'summer' && /^(Cfa|Cwa|Csa|BSh|BWh)/.test(kp)), frogs: !!e.frogs?.length && ['pond', 'lake'].includes(S?.habitat), realm: e.realm, trees: !!e.trees?.length };
}

export function soundscape(S) {
  const cfg = S?.cfg || {}, P = whereOf(S), sea = P.pond && !!S.sea;
  const wind = Math.min(1, Math.max(0, (cfg.wind ?? 1) / 3)), hush = P.snow ? 0.6 : 1, eve = P.night ? 1 : P.dusk ? 0.6 : 0;
  const bugs = P.land && !P.winter && !P.wet ? eve * (P.grp === 'A' ? 0.55 : P.grp === 'B' ? 0.3 : 0.45) : 0;
  const croak = P.land && P.frogs && !P.winter ? eve * 0.4 * (P.wet ? 1.3 : 1) : 0; // 雨後蛙叫得最起勁
  return {
    water: (P.pond && !sea ? 0.55 : 0) * hush,
    waves: sea ? (S.habitat === 'ocean' ? 0.85 : 0.65) : 0,
    wind: Math.min(1, 0.06 + wind * 0.6 + (P.wet ? 0.15 : 0) + (P.grp === 'E' ? 0.15 : P.grp === 'B' ? 0.08 : 0)) * (P.snow ? 0.75 : 1),
    rain: P.wet ? 0.7 : 0,
    crickets: bugs,
    cicadas: P.land && P.day && P.hot && !P.wet && !P.winter ? 0.3 : 0,
    frogs: P.grp === 'A' ? 0 : croak,
    peepers: P.grp === 'A' ? Math.min(1, croak * 1.1 + (P.land && !P.wet ? eve * 0.2 : 0)) : 0,
    surf: SURF / (cfg.speed || 1), // 秒：速度滑桿會讓浪變快
  };
}

// 看不到但聽得到的事件（第四階段）：時間用 hash 決定（每個週期一樣），位置在遠處（畫面上方、聲音小）
const TAWNY = [[0, 0.7], [1.5, 0.12], [1.75, 0.12], [2.0, 0.9]]; // 灰林鴞：「呼——」停一下「呼、呼呼呼——」（顫音）
const HORNED = [[0, 0.3], [0.45, 0.15], [0.65, 0.15], [0.95, 0.45], [1.5, 0.45]]; // 大角鴞：「呼、呼呼、呼——呼——」
export function placeSounds(S) {
  const P = whereOf(S), out = [], every = S?.period || LOOP, far = (S?.hz || (S?.H || 0) * 0.25) + 2;
  if (!S || !P.pond) return out;
  const cue = (at, kind, vol, x, dur) => out.push({ at: ((at % every) + every) % every, every, kind, vol, x, y: far, dur, group: 'ambient' });
  if (S.sea && P.day && !P.wet) for (let k = 0; k < Math.max(2, every / 10); k++) cue(hash(k, 3, 71) * every, 'gull', 0.18, hash(k, 4, 71) * S.W); // 遠處的海鷗
  if (P.land && P.night && P.trees && !P.wet && 'CD'.includes(P.grp)) {
    const call = P.realm === 'PA' ? TAWNY : HORNED, x = hash(1, 5, 71) * S.W;
    for (let k = 0; k < Math.max(1, every / 20); k++) { const t0 = hash(k, 6, 71) * (every - 3); for (const [dt, dur] of call) cue(t0 + dt, 'hoot', 0.3, x, dur); }
  }
  return out;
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
