// 池塘場景：依圖層組裝。
// build：每個圖層讀前面圖層的資料、回傳自己的資料，合併成場景 S。
//   順序固定，因為全部共用同一個種子亂數 R：換順序 = 換一張畫。
// render：先在「色號」階段疊水面效果（idx），一次換成顏色後，再依前後順序疊上不透明的東西。
//   新增效果 = 寫一個 pass 放進 TONE_PASSES 或 PAINT_PASSES，不用改其他圖層。
import { LOOP, SKY_LOOP } from '../../core/config.js';
import { wrap } from '../../core/math.js';
import { buildLayout } from './layout.js';
import { buildTerrain, paintClouds } from './terrain.js';
import { buildObjects, paintObjects, fireSounds } from './objects.js';
import { buildWaterTones, buildWaterDetails, toneBankReflection, toneTreeReflection, toneShore, toneSurfaceLife, paintWaterline, paintLeaves, toneSwell, toneSurf, paintSwash, dripSounds } from './water.js';
import { buildLife, toneLife, paintLife, lifeSounds } from './life.js';
import { buildBirds, toneBirds, paintBirds, birdSounds } from './birds.js';
import { buildVip } from './vip.js';
import { buildMarine, toneMarine, paintMarine, marineSounds } from './marine.js';
import { weatherColors, buildWeather, paintRain, paintFog } from './weather.js';
import { buildNessie, toneNessie, paintNessie } from './nessie.js';
import { buildHalloween, paintMoon, paintBats, paintGhost, halloweenSounds } from './halloween.js';
import { snowColors, buildHoliday, paintLights, paintSleigh, paintSnow, paintFireworks, fireworkSounds, xmasSounds } from './holiday.js';

// art（選填）：{ items: [{ category, role, name, sprite }], ground: { w, h, px } }
export function buildScene(cfg, W, H, art) {
  const S = buildLayout(snowColors(weatherColors(cfg)), W, H); // 天氣與雪地主題：不管配色從哪來（關鍵字、地點的即時天色），天空變灰、地面換成雪
  S.period = S.hz && !cfg.phone ? SKY_LOOP : LOOP; // 一個完整循環的秒數：有天空時要等雲飄回原位（phone：手機桌布，雲不動）；動物每 LOOP 一輪換一種做法（motion.js 的 rounds）
  Object.assign(S, buildTerrain(S, art));
  Object.assign(S, buildWaterTones(S));
  Object.assign(S, buildObjects(S, art));
  Object.assign(S, buildWaterDetails(S));
  Object.assign(S, buildLife(S));
  Object.assign(S, buildBirds(S));
  Object.assign(S, buildMarine(S)); // 海豚、鯊魚或鯨魚（只在海岸、海洋）
  Object.assign(S, buildWeather(S));
  Object.assign(S, buildNessie(S)); // 尼斯湖水怪（大型湖泊、晚上、起霧，極低機率）
  Object.assign(S, buildHoliday(S));
  Object.assign(S, buildHalloween(S)); // 萬聖節：南瓜燈、蝙蝠、鬼魂、滿月
  buildVip(S); // VIP 彩蛋地標（摩天輪、翻跟斗的小人、蘑菇愛心），加進 objs
  S.type = 'pond';
  return S;
}

const TONE_PASSES = [toneBankReflection, toneTreeReflection, toneSwell, toneShore, toneSurf, toneSurfaceLife, toneLife, toneMarine, toneNessie, toneBirds];
const PAINT_PASSES = [paintMoon, paintClouds, paintFireworks, paintBats, paintSleigh, paintWaterline, paintSwash, paintLife, paintMarine, paintNessie, paintObjects, paintLights, paintBirds, paintGhost, paintLeaves, paintSnow, paintRain, paintFog];

// 每幀只依時間決定：同一個 t 永遠同一張圖
export function renderPond(S, out, time) {
  const { W, H, N, water, RAMP, land } = S;
  const t = (Math.round(wrap(time * S.cfg.speed) * 1e6) / 1e6) % LOOP; // 去掉浮點誤差，t 與 t+5 秒才會完全一樣
  const P = S.period, T = (((time * S.cfg.speed) % P) + P) % P; // 一個週期裡的時間：動物這一輪做哪種行為（motion.js 的 roundOf）
  const idx = Uint8Array.from(S.baseIdx);
  const put = (x, y, tone) => { if (x >= 0 && y >= 0 && x < W && y < H && water[y * W + x]) idx[y * W + x] = tone; };
  const pset = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
  };
  const ctx = { t, T, time, idx, put, pset };

  for (const pass of TONE_PASSES) pass(S, ctx);
  // 色號 → 顏色（只有這裡寫水的顏色）
  for (let i = 0, o = 0; i < N; i++, o += 4) {
    const c = water[i] ? RAMP[idx[i]] : land.subarray(i * 3, i * 3 + 3);
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
  }
  for (const pass of PAINT_PASSES) pass(S, out, ctx);
}

// 事件音效（第二階段）：每個會出聲的圖層自己說「循環裡第幾秒、在哪裡、什麼聲音」，時間跟它畫面用的是同一組數字。
// 每筆：{ at, every, kind, vol, x, y, dur?, group }：場景時間 ≡ at (mod every) 時發聲；x, y 用來決定左右聲道與遠近音量；
// group：聲音面板上分開調音量的那一組（ambient 環境、animals 動物、birds 鳥、theme 節日與營火）
const SOUND_PASSES = [[marineSounds, 'animals'], [lifeSounds, 'animals'], [birdSounds, 'birds'], [dripSounds, 'ambient'], [fireSounds, 'theme'], [fireworkSounds, 'theme'], [xmasSounds, 'theme'], [halloweenSounds, 'theme']];
export const pondSounds = S => SOUND_PASSES.flatMap(([f, group]) => f(S).map(e => ({ ...e, group })));
