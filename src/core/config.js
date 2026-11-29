// 設定：配色、預設值、循環長度。純資料，沒有相依。
export const PALETTES = {
  forest: { sky: '#c4ece2', shallow: '#5d9fa6', deep: '#24505a', grass: '#86a03e', dirt: '#6e4f36', foliage: '#3f6b40', trunk: '#5a4030', leaf: '#c9a645' },
  day:    { sky: '#cfeeff', shallow: '#5fbfc4', deep: '#1d4f7a', grass: '#5c9e45', dirt: '#8b6a43', foliage: '#2e7d3a', trunk: '#5b3b25', leaf: '#7cc357' },
  sunset: { sky: '#ffc48a', shallow: '#c98f78', deep: '#2f3466', grass: '#7a8b3c', dirt: '#7a5038', foliage: '#3e5a2a', trunk: '#4a2e22', leaf: '#e0a050' },
  night:  { sky: '#6f7fc0', shallow: '#2c5c78', deep: '#0a1630', grass: '#26492f', dirt: '#3e3328', foliage: '#163322', trunk: '#2a1d16', leaf: '#4f7a4a' },
  autumn: { sky: '#e9f0f5', shallow: '#6aaab0', deep: '#24506a', grass: '#8f9a48', dirt: '#80603e', foliage: '#c0602a', trunk: '#4e3322', leaf: '#e8a03a' },
  sakura: { sky: '#e6f4ff', shallow: '#76c6cc', deep: '#2a5a86', grass: '#6fae52', dirt: '#8b6a43', foliage: '#e594b2', trunk: '#5b3b25', leaf: '#f7c6d8' },
  winter: { sky: '#d6e2ec', shallow: '#6f9fb0', deep: '#22405a', grass: '#e4ecf2', dirt: '#7d7a78', foliage: '#244a3a', trunk: '#4a3528', leaf: '#ffffff' },
};
// 節日／天氣主題：畫面特效（雪地、下雪、燈飾），配色另由關鍵字或地點決定。theme 存在網址裡，分享與桌布都會帶著。
export const THEMES = { snow: { snow: 1, lights: 0 }, xmas: { snow: 1, lights: 1 }, fireworks: { fireworks: 1, vip: 1, palette: 'night' }, halloween: { halloween: 1, palette: 'night' } }; // palette：選這個主題時順便換的配色；fireworks：VIP 彩蛋（選單只對 VIP 出現，分享的網址大家都看得到）
export const COLOR_KEYS = Object.keys(PALETTES.forest);
// 色系（cfg.tone）：整張畫最後一道調色，跟場景主題（上面的配色）分開調。'' = 原色。
//   sat 飽和度、temp 冷暖（+暖 −冷）、sh/hi + split 暗部／亮部染色、lift 提亮、con 對比；map：照亮度換成這幾個顏色
export const TONES = {
  '': { label: '原色' },
  warm: { label: '☀️ 暖陽', sat: 1.05, temp: 12, sh: [90, 60, 70], hi: [255, 214, 160], split: 0.1 },
  cool: { label: '❄️ 清冷', sat: 0.95, temp: -12, sh: [30, 50, 90], hi: [210, 232, 255], split: 0.12 },
  pastel: { label: '🍬 粉彩', sat: 0.75, lift: 0.18, con: 0.9 },
  muted: { label: '🌫️ 低彩霧灰', sat: 0.55, lift: 0.04, con: 0.92 },
  vivid: { label: '🌈 鮮明', sat: 1.3, con: 1.08 },
  film: { label: '🎞️ 電影感（青橙）', sat: 1.05, sh: [20, 70, 90], hi: [255, 190, 120], split: 0.2, con: 1.05 },
  dusk: { label: '🌆 紫霞', sat: 0.9, sh: [60, 30, 100], hi: [255, 170, 190], split: 0.18 },
  sepia: { label: '📜 復古相片', sat: 0, sh: [60, 40, 25], hi: [250, 225, 180], split: 0.55 },
  retro: { label: '🎮 復古掌機（四色）', map: [[15, 56, 15], [48, 98, 48], [139, 172, 15], [155, 188, 15]] },
};
// 地標（cfg.props 裡的字母）：新增地標只要在這裡加一列（選單、網址、VIP 判斷都從這裡來），再到場景裡畫它。
// 順序 = 網址裡的順序 = 選單順序；vip：只有 VIP 看得到（打開別人分享的網址時也顯示已開的）
export const PROPS = [
  { key: 'p', label: '小徑' }, { key: 'r', label: '遺跡' }, { key: 'f', label: '火堆' }, { key: 't', label: '遺落工具' },
  { key: 'k', label: '小帳篷' }, { key: 'b', label: '烤肉組' },
  { key: 'w', label: '🎡 摩天輪（VIP）', vip: 1 }, { key: 'a', label: '🤸 翻跟斗的小人（VIP）', vip: 1 }, { key: 'm', label: '🍄 蘑菇愛心（VIP）', vip: 1 },
];
export const VIP_PROPS = PROPS.filter(p => p.vip).map(p => p.key).join('');

export const DEFAULTS = Object.assign({
  prompt: '', seed: 7, palette: 'forest', steps: '123456', props: 'p', width: 320, pond: 0.9, trees: 14,
  decor: 1.2, wind: 1, depth: 14, wobble: 1, speed: 1, ripples: 0.5, sparkles: 0.6, leaves: 2, lilies: 5, fps: 24,
  horizon: 0.22, fauna: 1, // horizon：畫面上方天空佔的比例（0 = 全是地面）；fauna：水生動物多寡
  art: 1, artSize: 1, // art=1：有素材圖就用素材圖
  // 生態：habitat 水域類型；birds 鳥的多寡；lat/lon/elev/kp/place 選定的地點與它的氣候（空白 = 預設的溫帶歐亞）；
  // month 0 = 跟著今天；live 1 = 依當地時間與天氣即時換色；exclude = GBIF 附近查無紀錄而排除的物種
  habitat: 'pond', birds: 1, theme: '', lat: '', lon: '', elev: '', kp: '', place: '', month: 0, live: 0, exclude: '',
  tone: '', // 色系：最後一道調色（TONES），跟配色分開
  weather: '', // 手動天氣：'' = 跟著即時天氣（沒有就晴）、clear、cloudy、fog、rain
  kids: 1, rare: 10, // kids：翻跟斗的小人有幾個；rare：隱藏事件的機率 %，VIP 可調（各事件怎麼換算見各自的檔案）
  gold: 0, // VIP 彩蛋：金色錦鯉（VIP 登入時自動打開，寫進網址，桌布與分享也帶著）
}, PALETTES.forest);

export const LOOP = 5; // 秒（水面、動物、風）
export const SKY_LOOP = 60; // 秒：雲飄一整個畫面寬的時間（= 12 個水面循環，所以整段仍可無縫重播）

export const PHOTO_SKY_LOOP = 120; // 秒：照片裡的雲飄過兩個畫面寬（雲圖鏡像接成 2 倍寬）的時間，是 LOOP 的整數倍

// 數值設定的合法範圍（網址是外部輸入，一律夾在範圍內）；面板滑桿也從這裡拿 min/max，只寫一次
export const RANGES = {
  horizon: [0, 0.45], pond: [0.4, 1], trees: [0, 24], decor: [0, 2], fauna: [0, 3], lilies: [0, 16],
  birds: [0, 3], month: [0, 12],
  wind: [0, 3], speed: [0.2, 3], wobble: [0, 3], depth: [4, 30], ripples: [0, 2], sparkles: [0, 2], leaves: [0, 30],
  artSize: [0.4, 2.5], width: [160, 480], fps: [6, 60],
  kids: [1, 10], rare: [0, 100], // VIP：翻跟斗的小人數量、隱藏事件的機率（%）
};

export function sanitize(c) {
  for (const [k, [min, max]] of Object.entries(RANGES)) c[k] = Math.min(max, Math.max(min, Number.isFinite(+c[k]) ? +c[k] : DEFAULTS[k]));
  c.width = Math.round(c.width / 16) * 16;
  for (const k of COLOR_KEYS) if (!/^#[0-9a-f]{6}$/i.test(c[k])) c[k] = DEFAULTS[k];
  c.seed = Number.isFinite(+c.seed) ? Math.floor(+c.seed) : DEFAULTS.seed;
  c.steps = [...'123456'].filter(n => String(c.steps).includes(n)).join('');
  c.props = PROPS.map(p => p.key).filter(n => String(c.props).includes(n)).join('');
  if (!Object.hasOwn(PALETTES, c.palette)) c.palette = DEFAULTS.palette;
  c.prompt = String(c.prompt).slice(0, 200);
  c.art = +c.art ? 1 : 0;
  c.live = +c.live ? 1 : 0;
  c.gold = +c.gold ? 1 : 0;
  c.month = Math.round(c.month);
  c.kids = Math.round(c.kids);
  if (!['pond', 'lake', 'coast', 'ocean'].includes(c.habitat)) c.habitat = DEFAULTS.habitat;
  if (!Object.hasOwn(THEMES, c.theme)) c.theme = '';
  if (!['', 'clear', 'cloudy', 'fog', 'rain'].includes(c.weather)) c.weather = '';
  if (!Object.hasOwn(TONES, c.tone)) c.tone = '';
  // 地點：座標四捨五入到 0.1°（約 11 km），網址不會帶著精確位置
  const la = +c.lat, lo = +c.lon;
  if (c.lat === '' || c.lon === '' || !Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) Object.assign(c, { lat: '', lon: '', elev: '', kp: '', place: '' });
  else { c.lat = Math.round(la * 10) / 10; c.lon = Math.round(lo * 10) / 10; c.elev = Number.isFinite(+c.elev) && c.elev !== '' ? Math.round(+c.elev) : ''; }
  if (!/^([A-E][A-Za-z]{1,2})?$/.test(c.kp)) c.kp = '';
  c.place = String(c.place).slice(0, 60);
  c.exclude = String(c.exclude).split(',').filter(id => /^[a-z-]{3,40}$/.test(id)).slice(0, 60).join(',');
  return c;
}

// 設定 ↔ 網址 query 字串：只寫使用者選的、跟預設不同的值，網址比較短。
//   顏色跟所選配色一樣就不寫（讀回來時由配色補上）；
//   條件類的值不寫、也不讀：隱藏事件的機率（rare）是 VIP 存在本機的偏好，金色錦鯉（gold）看登入的帳號
const NOT_IN_URL = new Set(['rare', 'gold']);
const palOf = c => PALETTES[Object.hasOwn(PALETTES, c.palette) ? c.palette : 'forest'];
export const encodeConfig = c => new URLSearchParams(Object.keys(DEFAULTS)
  .filter(k => !NOT_IN_URL.has(k) && String(c[k]) !== String(COLOR_KEYS.includes(k) ? palOf(c)[k] : DEFAULTS[k]))
  .map(k => [k, c[k]])).toString();
export function decodeConfig(query) {
  const c = { ...DEFAULTS }, given = new Set();
  for (const [k, v] of new URLSearchParams(query)) if (Object.hasOwn(DEFAULTS, k) && !NOT_IN_URL.has(k)) { c[k] = v; given.add(k); }
  for (const k of COLOR_KEYS) if (!given.has(k)) c[k] = palOf(c)[k];
  return sanitize(c);
}
