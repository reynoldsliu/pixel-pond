// node test.js — 檢查關鍵字解析、素材命名、渲染器（不需瀏覽器）
import assert from 'node:assert';
import { DEFAULTS, PALETTES, TONES, LOOP, SKY_LOOP, PHOTO_SKY_LOOP, parsePrompt, parseAssetName, trimSprite, pixelate, segment, buildPhotoScene, buildScene, renderFrame, RANGES, sanitize, encodeConfig, decodeConfig, ecology } from './src/index.js';
import { hash } from './src/core/color.js';
import { createHash } from 'node:crypto';

// 「秋天黃昏」：黃昏的天空 + 秋天的樹；地標會累加
const { patch, matched } = parsePrompt('起風的秋天黃昏，很多荷葉');
assert.deepStrictEqual(matched, ['黃昏', '秋天', '起風', '荷葉']);
assert.strictEqual(patch.sky, PALETTES.sunset.sky);
assert.strictEqual(patch.foliage, PALETTES.autumn.foliage);
assert.strictEqual(patch.wind, 2.5);
assert.strictEqual(parsePrompt('遺跡旁的火堆').patch.props, 'rf');
assert.deepStrictEqual(parsePrompt('hello').matched, []);

// 素材檔名：<分類>-<用途>-<名字>
assert.deepStrictEqual(parseAssetName('flora-back-oak-2.png'), { category: 'flora', role: 'back', name: 'oak-2' });
assert.deepStrictEqual(parseAssetName('x/Prop-Feature-Campfire.PNG'), { category: 'prop', role: 'feature', name: 'campfire' });
for (const bad of ['tree1.png', 'flora-sky-oak.png', 'flora-back-.png', '../flora-back-oak.png.exe']) assert.strictEqual(parseAssetName(bad), null, bad);

const frame = (cfg, t, art) => {
  const S = buildScene(cfg, 320, 180, art), out = new Uint8ClampedArray(320 * 180 * 4);
  renderFrame(S, out, t);
  return { S, out };
};
const diff = (a, b) => a.reduce((n, v, i) => n + (v !== b[i]), 0);
// 水面顏色數（扣掉被物件、荷葉、葉子蓋住的像素）
const waterColors = ({ S, out }) => {
  const covered = new Set();
  for (const o of S.objs) for (let r = 0; r < o.h; r++) for (let c = 0; c < o.w; c++) if (o.px[(r * o.w + c) * 4 + 3]) covered.add((o.y1 + r) * 320 + o.x1 + c);
  return new Set(S.wIdx.filter(i => !covered.has(i)).map(i => out.slice(i * 4, i * 4 + 3).join())).size;
};

const ALL = { ...DEFAULTS, props: 'prft' };
const full = frame(ALL, 1.3);
assert(full.S.wIdx.length > 5000, 'pond has water');
assert(full.S.reflTrees.length > 0, 'trees behind the pond');
for (const role of ['back', 'ground', 'shore', 'feature', 'frame', 'lip']) assert(full.S.objs.some(o => o.role === role), `has ${role} objects`);
assert(full.S.objs.some(o => o.anim === 'fire'), 'campfire placed');
assert(full.S.contact.length > 0, 'contact line around things in water');
assert(diff(full.out, frame(DEFAULTS, 2.1).out) > 100, 'animates over time');
for (const t of [0, 1.3, 3.7]) assert.strictEqual(diff(frame(DEFAULTS, t).out, frame(DEFAULTS, t + SKY_LOOP).out), 0, `seamless sky loop at ${t}`);
const ground = { ...DEFAULTS, horizon: 0 };
for (const t of [0, 1.3, 3.7]) assert.strictEqual(diff(frame(ground, t).out, frame(ground, t + LOOP).out), 0, `seamless water loop at ${t}`);
assert(diff(frame(DEFAULTS, 0).out, frame(DEFAULTS, 20).out) > 0, 'clouds drift');
// 風：只有風會動的情況下，樹也會動；風 0 時物件不動
const still = { ...DEFAULTS, steps: '', wobble: 0, lilies: 0 };
assert(diff(frame(still, 0.6).out, frame(still, 1.9).out) > 0, 'wind sways flora');
assert(diff(frame(still, 0.6).out, frame(still, 0.65).out) >= 0);
const noWind = { ...still, wind: 0, props: '', fauna: 0, birds: 0, horizon: 0 };
assert.strictEqual(diff(frame(noWind, 0.6).out, frame(noWind, 1.9).out), 0, 'no wind, no motion');
// 水面只用 10 色色階（風 0 讓物件位置固定，扣掉物件後計算）
const bare = { ...DEFAULTS, lilies: 0, leaves: 0, wind: 0, props: '', fauna: 0, birds: 0 }; // 火堆火星可能飛過水面，那是物件不是水
for (const t of [0.4, 2.2]) assert(waterColors(frame(bare, t)) <= 10, 'water stays on the 10-tone ramp');
assert(waterColors(frame({ ...bare, steps: '' }, 0)) <= 2, 'all layers off = flat tile');
assert(diff(full.out, frame({ ...DEFAULTS, steps: '' }, 1.3).out) > 5000, 'six steps change the picture');
for (const n of '123456') assert(diff(frame({ ...DEFAULTS, steps: n }, 1.3).out, frame({ ...DEFAULTS, steps: '' }, 1.3).out) > 0, `step ${n} does something`);

// 素材圖：裁透明邊、二值化，並依用途取代程式畫的物件
const raw = { width: 12, height: 24, data: new Uint8ClampedArray(12 * 24 * 4) };
for (let y = 4; y < 22; y++) for (let x = 3; x < 9; x++) raw.data.set(y > 16 ? [90, 60, 30, 255] : [40, 140 + y, 60, 200], (y * 12 + x) * 4);
raw.data[3] = 60; // 半透明雜點 → 應被丟掉
const sprite = trimSprite(raw);
assert.deepStrictEqual([sprite.w, sprite.h], [6, 18], 'trimmed to opaque box');
assert(sprite.px.every((v, i) => i % 4 !== 3 || v === 0 || v === 255), 'alpha is binary');
assert.strictEqual(trimSprite({ width: 2, height: 2, data: new Uint8ClampedArray(16) }), null, 'empty image');
const art = {
  items: [{ category: 'flora', role: 'back', name: 'test', sprite }],
  ground: { w: 2, h: 1, px: new Uint8ClampedArray([200, 0, 0, 255, 0, 0, 200, 255]) },
};
const withArt = frame(DEFAULTS, 1.3, art);
assert(withArt.S.reflTrees.length > 0 && withArt.S.reflTrees.every(T => T.name === 'test' && T.h >= 3 && T.h <= 18 * 2.6), 'back sprites scale with distance and size spread');
assert(withArt.S.objs.some(o => o.role === 'ground' && o.name !== 'test'), 'other roles still drawn by code');
assert(withArt.S.land.some((v, i) => i % 3 === 0 && v > 150 && withArt.S.land[i + 1] < 40), 'ground image used');
assert(full.S.land.some((v, i) => i % 3 === 0 && full.S.kind[i / 3] === 1 && i / 3 < 320 * (full.S.hz + 12) && !full.S.water[i / 3]), "path reaches the horizon");
const big = { w: 6, h: 340, px: new Uint8ClampedArray(6 * 340 * 4).fill(255) };
assert(buildScene(DEFAULTS, 320, 180, { items: [{ category: 'flora', role: 'back', name: 'big', sprite: big }] }).reflTrees.every(T => T.h <= 34 * 2.6), 'huge sprites shrink to the ~34 px pack scale');

// 邊界設定不能爆
for (const extra of [{ trees: 0, leaves: 30 }, { lilies: 16, pond: 0.4 }, { pond: 1, width: 480 }, { ripples: 2, sparkles: 2, decor: 2, wind: 3 }, { decor: 0, props: '' }]) {
  const cfg = { ...DEFAULTS, ...extra }, S = buildScene(cfg, cfg.width, Math.round(cfg.width * 9 / 16));
  for (let t = 0; t < LOOP; t += 0.25) renderFrame(S, new Uint8ClampedArray(S.W * S.H * 4), t);
}
// 透視：同一種東西，畫面下方的平均比上方大
// （用固定 18 px 的素材圖量，程式畫的小草叢太小、取整後看不出差別）
const persp = buildScene({ ...DEFAULTS, decor: 2 }, 320, 180, { items: [{ category: 'flora', role: 'ground', name: 'g', sprite }] });
const grounds = persp.objs.filter(o => o.role === 'ground'), avgH = list => list.reduce((n, o) => n + o.h, 0) / Math.max(1, list.length);
assert(avgH(grounds.filter(o => o.base > 130)) > avgH(grounds.filter(o => o.base < persp.hz + 30)) * 1.3, 'nearer things are bigger');
// 池塘位置依種子變化
assert(new Set([1, 2, 3, 4].map(seed => buildScene({ ...DEFAULTS, seed }, 320, 180).cx.toFixed(1))).size > 1, 'pond position varies');
// 天空與水生動物
assert(full.S.hz > 0 && full.S.kind[0] === 0 && buildScene({ ...DEFAULTS, horizon: 0 }, 320, 180).hz === 0, 'sky band, and none when horizon = 0');
assert(full.S.fish.length > 0 && full.S.ducks.length > 0, 'fish and ducks placed');
const zoo = { ...DEFAULTS, horizon: 0, steps: '', wind: 0, props: '', lilies: 0, fauna: 2 };
assert(diff(frame(zoo, 0.5).out, frame(zoo, 1.7).out) > 0, 'animals move');
assert.strictEqual(diff(frame(zoo, 0.5).out, frame(zoo, 0.5 + LOOP).out), 0, 'animals loop seamlessly');
// 圖片像素化：縮到指定寬、顏色數不超過設定、去背後四角透明、主體保留
{
  const W = 60, H = 40, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set((x - 30) ** 2 + (y - 20) ** 2 < 150 ? [40 + x * 3, 140, 60 + y, 255] : [235, 240, 250, 255], (y * W + x) * 4);
  const r = pixelate({ width: W, height: H, data }, { width: 15, colors: 5, removeBg: 1 });
  assert.deepStrictEqual([r.width, r.height], [15, 10], 'pixelate keeps aspect');
  assert(new Set(Array.from({ length: 150 }, (_, i) => i).filter(i => r.data[i * 4 + 3]).map(i => r.data.slice(i * 4, i * 4 + 3).join())).size <= 5, 'pixelate limits colors');
  assert.strictEqual(r.data[3], 0, 'background removed');
  assert.strictEqual(r.data[(5 * 15 + 7) * 4 + 3], 255, 'subject kept');
  assert(trimSprite(r), 'pixelated image works as a sprite');
}
// 複雜背景去背：雜色方塊背景上的綠色圓形主體，交集/聯集要夠高
{
  const W = 200, H = 150, data = new Uint8ClampedArray(W * H * 4), truth = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, inside = ((x - 100) / 45) ** 2 + ((y - 75) / 40) ** 2 < 1, h = hash(x >> 3, y >> 3, 2);
    truth[i] = inside ? 1 : 0;
    data.set(inside ? [60 + h * 40, 140 + h * 50, 50, 255] : [80 + h * 170, 60 + hash(x >> 3, y >> 3, 3) * 150, 40 + hash(x >> 3, y >> 3, 4) * 200, 255], i * 4);
  }
  const m = segment({ width: W, height: H, data });
  let inter = 0, uni = 0;
  for (let i = 0; i < W * H; i++) { const b = m.mask[Math.floor(((i / W) | 0) * m.height / H) * m.width + Math.floor((i % W) * m.width / W)]; inter += truth[i] && b; uni += truth[i] || b; }
  assert(inter / uni > 0.7, `segment IoU ${(inter / uni).toFixed(2)}`);
}
// 風景照轉換：天空藍在上、綠地在中、藍色水在下 → 只有下方是水；水面會動、5 秒無縫
{
  const W = 400, H = 300, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(y < 90 ? [150, 190, 235, 255] : y < 190 ? [70 + (x % 7) * 4, 120, 50, 255] : [40, 90 + (y % 5) * 6, 130, 255], (y * W + x) * 4);
  const S = buildPhotoScene({ width: W, height: H, data }, 160, 90, DEFAULTS);
  assert(S.wIdx.length > 160 * 25 && S.wIdx.every(i => i / 160 >= 50), 'photo water found only in the lower part');
  const a = new Uint8ClampedArray(160 * 90 * 4), b = new Uint8ClampedArray(160 * 90 * 4), c = new Uint8ClampedArray(160 * 90 * 4);
  renderFrame(S, a, 0.7); renderFrame(S, b, 1.9); renderFrame(S, c, 0.7 + LOOP);
  assert(diff(a, b) > 0 && diff(a, c) === 0, 'photo water animates and loops');
  assert(S.palette.length <= 20, 'photo palette limited');
}
// 照片的雲：藍天上的白雲拆出來飄，PHOTO_SKY_LOOP 秒一圈；地面不受影響
{
  const W = 400, H = 300, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(y < 120 ? ((x - 100) ** 2 / 4 + (y - 50) ** 2 < 900 ? [250, 250, 250, 255] : [110, 160, 230, 255]) : [150, 110, 70, 255], (y * W + x) * 4);
  const S = buildPhotoScene({ width: W, height: H, data }, 160, 90, DEFAULTS), n = 160 * 90 * 4;
  assert(S.cloud && S.period === PHOTO_SKY_LOOP, 'photo clouds found');
  const a = new Uint8ClampedArray(n), b = new Uint8ClampedArray(n), c = new Uint8ClampedArray(n);
  renderFrame(S, a, 3); renderFrame(S, b, 3 + 30); renderFrame(S, c, 3 + PHOTO_SKY_LOOP);
  assert(diff(a.subarray(0, 160 * 30 * 4), b.subarray(0, 160 * 30 * 4)) > 0 && diff(a, c) === 0, 'photo clouds drift and loop');
  assert(diff(a.subarray(160 * 50 * 4), b.subarray(160 * 50 * 4)) === 0, 'ground stays put');
}
// raw：已經是像素畫的圖不再減色，透明保留
{
  const data = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 32 * 32; i++) if (i % 32 > 8) data.set([40 + (i % 7) * 30, 200, 60, 255], i * 4);
  const S = buildPhotoScene({ width: 32, height: 32, data }, 32, 32, DEFAULTS, { raw: true });
  assert(S.base[3] === 0 && S.base[20 * 4 + 3] === 255 && S.base[20 * 4] === data[20 * 4], 'raw keeps pixels and alpha');
}
// 網址是外部輸入：夾範圍、驗格式；編碼只寫和預設不同的值
{
  const c = decodeConfig('trees=999&grass=red&props=zzrf&seed=abc&evil=1');
  assert(c.trees === RANGES.trees[1] && c.grass === DEFAULTS.grass && c.props === 'rf' && c.seed === DEFAULTS.seed && !('evil' in c), 'config sanitized');
  assert.strictEqual(encodeConfig({ ...DEFAULTS, trees: 3 }), 'trees=3');
  assert.deepStrictEqual(decodeConfig(encodeConfig({ ...DEFAULTS, ...PALETTES.night, palette: 'night', wind: 2 })), sanitize({ ...DEFAULTS, ...PALETTES.night, palette: 'night', wind: 2 }));
  // 網址精簡：顏色跟配色一樣不寫、VIP 的條件（機率、金色錦鯉）不寫也不讀
  assert.strictEqual(encodeConfig({ ...DEFAULTS, ...PALETTES.night, palette: 'night', rare: 50, gold: 1 }), 'palette=night');
  assert.strictEqual(decodeConfig('palette=night&grass=%23ff0000').grass, '#ff0000');
  assert.strictEqual(decodeConfig('palette=night').deep, PALETTES.night.deep);
}
// 每種場景都帶 period（錄影要錄整數圈）
assert.strictEqual(buildScene({ ...DEFAULTS, horizon: 0 }, 160, 90).period, LOOP);
assert.strictEqual(buildScene(DEFAULTS, 160, 90).period, SKY_LOOP);
// 畫面快照：同一組設定、同一時間點的像素要和記錄的一樣。重構時用來確認畫面沒被改到；
// 刻意改畫風時，用 UPDATE_SNAPSHOTS=1 node test.js 印出新值再貼回來。
{
  const cases = [
    [{ ...DEFAULTS }, 320],
    [{ ...DEFAULTS, props: 'prft', fauna: 3, lilies: 12, leaves: 14, ripples: 2, wind: 2 }, 320],
    [{ ...DEFAULTS, horizon: 0, seed: 3, ...PALETTES.night, palette: 'night' }, 240],
    [{ ...DEFAULTS, steps: '135', seed: 99 }, 320],
  ];
  const want = ['0e07e6eb2bbd', '77763ff517c3', 'd48c956010c3', '08c6afbb6c8d'];
  const got = cases.map(([cfg, W]) => {
    const H = Math.round(W * 9 / 16), S = buildScene(cfg, W, H), o = new Uint8ClampedArray(W * H * 4), h = createHash('sha1');
    for (const t of [0, 0.37, 1.9, 3.3, 4.7, 17.2, 41]) { renderFrame(S, o, t); h.update(o); }
    return h.digest('hex').slice(0, 12);
  });
  if (process.env.UPDATE_SNAPSHOTS) console.log(JSON.stringify(got));
  else assert.deepStrictEqual(got, want, 'render snapshots changed');
}
// 生態：地理區、氣候、物種出現的地方要合理
{
  const { realmOf, koppen, ecosystem, sunElevation } = ecology;
  assert.deepStrictEqual([[25, 121.5], [21.3, -157.9], [-33.9, 151.2], [-8.4, 115.2], [-3.1, -60], [51.5, -0.1], [40.7, -74], [-1.3, 36.8]].map(p => realmOf(...p)),
    ['IM', 'OC', 'AU', 'IM', 'NT', 'PA', 'NA', 'AT'], 'realms');
  const T = (a, b) => Array.from({ length: 12 }, (_, m) => a + (b - a) * (1 - Math.cos(m / 11 * Math.PI)) / 2);
  assert.strictEqual(koppen(Array(12).fill(27), Array(12).fill(200), 1)[0], 'A', 'tropical');
  assert.strictEqual(koppen(T(13, 35), Array(12).fill(1), 30).slice(0, 2), 'BW', 'desert');
  assert.strictEqual(koppen(Array(12).fill(5), Array(12).fill(60), 70), 'ET', 'tundra');
  const eco = (lat, lon, kp, habitat = 'pond', month = 7) => ecosystem({ ...DEFAULTS, lat, lon, kp, habitat, month });
  const ids = e => e.species.map(s => s.id);
  for (const [lat, lon, kp] of [[51.5, -0.1, 'Cfb'], [40.7, -74, 'Cfa'], [25, 121.5, 'Cfa'], [-33.9, 18.4, 'Csb']])
    for (const h of ['pond', 'lake', 'coast', 'ocean']) {
      const e = eco(lat, lon, kp, h);
      assert(!e.birds.some(b => b.kind === 'bird:penguin') || lat < 0, 'penguins only in the south');
      assert(!e.fish.some(f => f.kind === 'fish:koi') || (h === 'pond' && lon > 100), 'koi only in East Asian ponds');
      if (e.saltwater) assert(!e.lilies.length && !e.frogs.length && !e.reeds.length, 'no lilies, frogs, reeds in salt water');
      assert(!e.trees.some(t => t.id === 'opuntia') || lon < -30, 'cactus only in the Americas');
    }
  assert(ids(eco(-33.9, 18.4, 'Csb', 'coast')).includes('spheniscus-demersus'), 'African penguin at Cape Town');
  assert(eco(46, 7, 'Dfb', 'pond', 1).bare && eco(46, 7, 'Dfb', 'pond', 1).snow, 'winter in the Alps is bare and snowy');
  assert(!eco(1.3, 103.8, 'Af', 'pond', 1).bare, 'no winter in the tropics');
  assert(eco(-33.9, 151.2, 'Cfa', 'pond', 1).season === 'summer', 'January is summer in Sydney');
  const noon = sunElevation(new Date('2026-06-21T04:00:00Z'), 25, 121.5), night = sunElevation(new Date('2026-06-21T16:00:00Z'), 25, 121.5);
  assert(noon > 80 && night < -30, 'sun elevation in Taipei');
  // 鳥：物種來自生態系、行為循環無接縫
  const coast = { ...DEFAULTS, lat: -33.9, lon: 18.4, kp: 'Csb', habitat: 'coast', birds: 3, horizon: 0 };
  const S = buildScene(coast, 320, 180), allowed = new Set(ids(ecosystem(coast)));
  assert(S.birds.length > 0 && S.birds.every(b => allowed.has(b.species)), 'birds come from the local ecosystem');
  for (const t of [0.4, 2.2]) assert.strictEqual(diff(frame(coast, t).out, frame(coast, t + LOOP).out), 0, `seamless coast loop at ${t}`);
}
// 節日主題：關鍵字、網址、雪地、無縫循環、不換掉原本的佈局
{
  assert.deepStrictEqual(parsePrompt('聖誕夜').matched, ['夜晚', '聖誕節']);
  assert.strictEqual(parsePrompt('聖誕夜').patch.palette, 'night', '時段配色優先');
  assert.strictEqual(parsePrompt('聖誕節').patch.theme, 'xmas');
  assert.deepStrictEqual(parsePrompt('雪梨的池塘').matched, [], '雪梨不是雪');
  assert.strictEqual(decodeConfig('theme=xmas').theme, 'xmas');
  assert.strictEqual(decodeConfig('theme=toString').theme, '');
  const xmas = { ...DEFAULTS, theme: 'xmas', horizon: 0 }, plain = buildScene({ ...xmas, theme: '' }, 320, 180), S = buildScene(xmas, 320, 180);
  assert(S.snow.length > 100 && S.lights.length > 20, 'snow and lights');
  assert.deepStrictEqual(S.objs.filter(o => o.role !== 'xmas').map(o => [o.x1, o.y1]), plain.objs.map(o => [o.x1, o.y1]), 'theme keeps the layout');
  // 麋鹿＋禮物一定有；雪橇與地上的聖誕老人二選一（換種子兩種都會出現）
  const events = new Set(), houses = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const X = buildScene({ ...DEFAULTS, theme: 'xmas', seed }, 320, 180), extra = X.objs.filter(o => o.role === 'xmas').length;
    assert(extra >= 3, `reindeer and gifts on the ground (seed ${seed})`);
    const groundSanta = X.objs.some(o => o.item === 'santa');
    assert(!(X.sleigh && groundSanta), `never both sleigh and ground santa (seed ${seed})`);
    if (X.sleigh) {
      const { drops } = X.sleigh;
      assert(drops.length >= 3, `sleigh scatters gifts and strawberries (seed ${seed})`);
      for (const d of drops) assert(d.tr > 0 && d.tr + 1.2 <= X.period && !X.water[d.y * 320 + d.x], `drop lands on land before the loop ends (seed ${seed})`);
    }
    events.add(X.sleigh ? 'sleigh' : 'santa');
    if (groundSanta) houses.add(X.objs.some(o => o.item === 'gingerbread'));
    if (!X.sleigh) assert(extra >= 6, `santa comes with a reindeer and a gift (seed ${seed})`);
    for (const t of [1.5, 4.2]) assert.strictEqual(diff(frame({ ...DEFAULTS, theme: 'xmas', seed }, t).out, frame({ ...DEFAULTS, theme: 'xmas', seed }, t + SKY_LOOP).out), 0, `seamless xmas sky loop (seed ${seed})`);
  }
  assert.deepStrictEqual([...events].sort(), ['santa', 'sleigh']);
  assert.deepStrictEqual([...houses].sort(), [false, true], 'gingerbread house is random');
  assert(S.C.grass[0] > 200, 'snowy ground');
  for (const t of [0.4, 2.2]) assert.strictEqual(diff(frame(xmas, t).out, frame(xmas, t + LOOP).out), 0, `seamless snow loop at ${t}`);
}
// 手機桌布 9:16：雲不動 → 5 秒一循環，有天空也無縫
{
  const phone = { ...DEFAULTS, theme: 'snow', horizon: 0.3, phone: 1 }, S = buildScene(phone, 180, 320);
  assert.strictEqual(S.period, LOOP);
  const a = new Uint8ClampedArray(180 * 320 * 4), b = new Uint8ClampedArray(180 * 320 * 4);
  renderFrame(S, a, 1.1); renderFrame(S, b, 1.1 + LOOP);
  assert.strictEqual(diff(a, b), 0, 'phone wallpaper loops every LOOP seconds');
}
console.log('ok');

// VIP 彩蛋：金色錦鯉不換掉整張畫；煙火會動、循環接得起來；vip 不能從網址以外的地方混進設定
{
  const plain = frame(DEFAULTS, 1.3).S, gold = frame({ ...DEFAULTS, gold: 1 }, 1.3).S;
  assert.strictEqual(gold.fish.filter(f => f.gold).length, 1, 'one golden koi');
  assert.deepStrictEqual(gold.fish.filter(f => !f.gold).map(f => [f.x, f.y]), plain.fish.map(f => [f.x, f.y]), 'golden koi keeps the layout');
  assert.strictEqual(plain.fish.filter(f => f.gold).length, 0, 'no golden koi by default');
  const fw = { ...DEFAULTS, ...PALETTES.night, theme: 'fireworks' };
  assert.strictEqual(frame(fw, 0).S.fireworks.length, 4, 'four fireworks');
  assert(diff(frame(fw, 1.0).out, frame({ ...fw, theme: '' }, 1.0).out) > 20, 'fireworks visible');
  for (const t of [0, 1.3, 3.7]) assert.strictEqual(diff(frame(fw, t).out, frame(fw, t + SKY_LOOP).out), 0, `seamless fireworks at ${t}`);
  assert.strictEqual(decodeConfig('theme=fireworks&gold=1').gold, 0); // 網址不能打開 VIP 彩蛋
  assert.strictEqual(decodeConfig('gold=abc').gold, 0);
}
console.log('vip ok');

// VIP 地標：三個都放得進去、會動、循環接得起來；不開就不在
{
  const base = { ...DEFAULTS, props: 'pwam' }, S = frame(base, 0).S;
  for (const item of ['wheel', 'kid', 'heart']) assert(S.objs.some(o => o.role === 'vip' && o.item === item), `vip ${item} placed`);
  assert(!frame(DEFAULTS, 0).S.objs.some(o => o.role === 'vip'), 'no vip landmarks by default');
  assert.deepStrictEqual(frame(DEFAULTS, 0).S.fish.map(f => [f.x, f.y]), S.fish.map(f => [f.x, f.y]), 'vip landmarks keep the layout');
  for (const it of ['wheel', 'kid', 'heart']) { const o = S.objs.find(o => o.item === it); assert(new Set([0.3, 1.2, 1.35, 2.2, 3.1].map(o.frame)).size > 1, `${it} animates`); }
  for (const t of [0, 1.3, 3.7]) assert.strictEqual(diff(frame(base, t).out, frame(base, t + SKY_LOOP).out), 0, `seamless vip landmarks at ${t}`);
  assert.strictEqual(decodeConfig('props=pwamx').props, 'pwam');
}
console.log('vip landmarks ok');

// 海洋生態：海豚或鯊魚、會動、循環接得起來；池塘沒有；rare=100 時有海豚就一定有一隻頂球
{
  let dolphin = 0, shark = 0, ball = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const S = frame({ ...DEFAULTS, habitat: 'ocean', seed, rare: 100 }, 0).S;
    assert(S.marine.length > 0, `ocean ${seed} has marine life`);
    if (S.marine[0].kind === 'dolphin') { dolphin++; ball += S.marine.some(m => m.ball); } else shark++;
  }
  assert(dolphin && shark && ball === dolphin, 'dolphins and sharks both occur; rare=100 → ball');
  assert.strictEqual(frame({ ...DEFAULTS, habitat: 'ocean', seed: 3, rare: 0 }, 0).S.marine.filter(m => m.ball).length, 0, 'rare=0 → no ball');
  assert.strictEqual(frame(DEFAULTS, 0).S.marine.length, 0, 'no marine life in a pond');
  const sea = { ...DEFAULTS, habitat: 'ocean', seed: 5 };
  for (const t of [0, 1.3, 3.7]) assert.strictEqual(diff(frame(sea, t).out, frame(sea, t + SKY_LOOP).out), 0, `seamless ocean at ${t}`);
  assert(diff(frame(sea, 0.5).out, frame({ ...sea, habitat: 'ocean' }, 0.5).out) === 0);
  const kids = frame({ ...DEFAULTS, props: 'pa', kids: 10 }, 0).S.objs.filter(o => o.item === 'kid').length;
  assert(kids >= 8, `up to 10 kids (${kids})`);
  assert.strictEqual(decodeConfig('kids=99&rare=-5').kids, 10); assert.strictEqual(decodeConfig('rare=50').rare, DEFAULTS.rare); assert.strictEqual(sanitize({ ...DEFAULTS, rare: -5 }).rare, 0);
}
console.log('ocean ok');

// 海洋：三種主角都會出現（鯨魚只在海洋）；頂球的海豚停在原地，球永遠在海面上方
{
  const { ballPose, uOf } = await import('./src/scenes/pond/marine.js'), { orbitPts } = await import('./src/scenes/pond/motion.js');
  const kinds = new Set();
  for (let seed = 1; seed <= 30; seed++) for (const m of frame({ ...DEFAULTS, habitat: 'ocean', seed }, 0).S.marine) kinds.add(m.kind);
  assert.deepStrictEqual([...kinds].sort(), ['dolphin', 'shark', 'whale'], 'ocean has dolphins, sharks and whales');
  for (let seed = 1; seed <= 30; seed++) assert(!frame({ ...DEFAULTS, habitat: 'coast', seed }, 0).S.marine.some(m => m.kind === 'whale'), 'no whales at the coast');
  let checked = 0;
  for (let seed = 1; seed <= 30 && !checked; seed++) {
    const m = frame({ ...DEFAULTS, habitat: 'ocean', seed, rare: 100 }, 0).S.marine.find(m => m.ball);
    if (!m) continue;
    for (let u = 0; u < 1; u += 0.005) { const { ballY } = ballPose(m, u); assert(ballY + m.z < m.y, `ball stays above the sea (u=${u.toFixed(3)})`); }
    checked++;
  }
  assert(checked, 'found a ball dolphin');
  // 待在外海：整圈路線離岸至少 16 px（鯨魚 24 px），不游到沙灘邊
  for (const habitat of ['coast', 'ocean']) for (let seed = 1; seed <= 20; seed++) {
    const S = frame({ ...DEFAULTS, habitat, seed }, 0).S;
    assert(S.marine.length, `${habitat} ${seed} still has sea life`);
    for (const m of S.marine) for (const [x, y] of orbitPts(m.x, m.y, m.ang, m.ax + m.len * 0.6, m.ay + m.len * 0.2, 60)) { // 斜著游的整圈路線
      const i = Math.round(y) * S.W + Math.round(x);
      assert(S.distW[i] >= (m.kind === 'whale' ? 24 : 16) - 1, `${m.kind} stays offshore (${habitat} seed ${seed})`);
    }
  }
}
console.log('marine ok');

// 天氣：霧、雨、多雲都能無縫循環；雨會下雨滴；手動天氣優先於即時天氣
{
  const { wxOf, cloudCut } = await import('./src/scenes/pond/weather.js');
  assert.strictEqual(wxOf({ weather: '', wxLive: 'rain' }), 'rain');
  assert.strictEqual(wxOf({ weather: 'fog', wxLive: 'rain' }), 'fog');
  assert(cloudCut({ weather: 'cloudy' }) < cloudCut({ weather: 'clear' }), 'cloudy = more clouds');
  for (const weather of ['fog', 'rain', 'cloudy']) {
    const c = { ...DEFAULTS, weather, seed: 4 };
    for (const t of [0, 2.2]) assert.strictEqual(diff(frame(c, t).out, frame(c, t + SKY_LOOP).out), 0, `seamless ${weather} at ${t}`);
    assert(diff(frame(c, 1).out, frame(DEFAULTS, 1).out) > 0, `${weather} changes the picture`);
  }
  assert(frame({ ...DEFAULTS, weather: 'rain' }, 0).S.rain.length > 0, 'rain has drops');
  assert.strictEqual(decodeConfig('weather=snowstorm').weather, '');
}
console.log('weather ok');

// 尼斯湖水怪：只在「大型湖泊 + 晚上 + 霧」；機率 0 不出現；會動、循環接得起來
{
  const night = { ...DEFAULTS, ...PALETTES.night, palette: 'night', habitat: 'lake', weather: 'fog', rare: 100 };
  let seen = 0;
  for (let seed = 1; seed <= 10; seed++) seen += !!frame({ ...night, seed }, 0).S.nessie;
  assert(seen >= 8, `nessie appears when allowed (${seen}/10)`);
  for (const no of [{ habitat: 'pond' }, { habitat: 'ocean' }, { weather: 'clear' }, { weather: 'rain' }, { ...PALETTES.forest, palette: 'forest' }, { rare: 0 }, { rare: 10, seed: 1 }])
    for (let seed = 1; seed <= 5; seed++) assert(!frame({ ...night, ...no, seed }, 0).S.nessie, `no nessie with ${JSON.stringify(no).slice(0, 40)}`);
  const c = { ...night, seed: [1, 2, 3, 4, 5].find(seed => frame({ ...night, seed }, 0).S.nessie) };
  for (const t of [0.3, 2.5, 4.4]) assert.strictEqual(diff(frame(c, t).out, frame(c, t + SKY_LOOP).out), 0, `seamless nessie at ${t}`);
  assert(diff(frame(c, 2).out, frame({ ...c, rare: 0 }, 2).out) > 0, 'nessie is drawn');
  assert(!('nessie' in DEFAULTS), 'nessie shares the hidden-event chance');
}
console.log('nessie ok');

// 物件的根一定站在地上：不在水面、天空（遠山後露出的天空）、畫面上方外面（畫框樹的根可在畫面下緣或左右外；水中石頭、岸邊蘆葦本來就在水裡）
{
  let n = 0;
  for (const habitat of ['pond', 'lake', 'coast', 'ocean']) for (const horizon of [0, 0.45]) for (const [W, H] of [[320, 180], [480, 270], [180, 320]]) for (const theme of ['', 'xmas']) for (let seed = 1; seed <= 3; seed++) {
    const S = buildScene({ ...DEFAULTS, habitat, horizon, theme, seed, props: 'prftkbwam', decor: 2, trees: 24 }, W, H, null);
    for (const o of S.objs) {
      if (o.role === 'water' || o.role === 'shore') continue;
      const x = Math.round(o.cx), b = o.base, where = `${o.item || o.name} ${habitat} h${horizon} ${W}x${H} ${theme} seed ${seed} at ${x},${b}`;
      assert(b >= 0, `${where}: above the frame`);
      if (b >= H || x < 0 || x >= W) { assert.strictEqual(o.role, 'frame', `${where}: off-frame root`); continue; }
      assert(!S.water[b * W + x] && S.kind[b * W + x], `${where}: not on ground`);
      n++;
    }
  }
  assert(n > 1000, `checked ${n} objects`);
  // 聖誕雪橇沿路灑下的禮物、草莓也落在地上
  let drops = 0;
  for (const habitat of ['pond', 'lake', 'coast']) for (const horizon of [0.22, 0.45]) for (let seed = 1; seed <= 10; seed++) {
    const S = buildScene({ ...DEFAULTS, habitat, horizon, theme: 'xmas', seed }, 320, 180, null);
    for (const d of S.sleigh?.drops || []) { drops++; assert(!S.water[d.y * 320 + d.x] && S.kind[d.y * 320 + d.x], `sleigh drop on ground (${habitat} seed ${seed})`); }
  }
  assert(drops > 20, `checked ${drops} sleigh drops`);
}
console.log('placement ok');

// 地標：小帳篷、烤肉組（煙會動、循環接得起來）；網址與描述都認得
{
  assert.strictEqual(decodeConfig('props=kbx').props, 'kb');
  assert.strictEqual(parsePrompt('湖邊露營烤肉').patch.props, 'kb');
  assert(!parsePrompt('my intent is calm').patch.props, 'intent is not a tent');
  const c = { ...DEFAULTS, props: 'kb', seed: 4 }, S = frame(c, 0).S;
  assert.deepStrictEqual(S.objs.filter(o => o.role === 'feature').map(o => o.name).sort(), ['prop-feature-bbq', 'prop-feature-tent']);
  assert(diff(frame(c, 0.3).out, frame(c, 1.4).out) > 0, 'bbq smoke moves');
  for (const t of [0.3, 2.6]) assert.strictEqual(diff(frame(c, t).out, frame(c, t + SKY_LOOP).out), 0, `seamless bbq at ${t}`);
}
console.log('camping ok');

// 鸕鷀（黑色身體 + 直立的脖子）只在池塘、湖泊，不在海域
{
  let n = 0;
  for (const habitat of ['coast', 'ocean']) for (const [lat, lon] of [['', ''], [25, 121], [51, 0], [35, -120], [-33, 151]]) for (let seed = 1; seed <= 15; seed++) {
    const S = buildScene({ ...DEFAULTS, habitat, lat, lon, birds: 3, seed }, 320, 180, null);
    assert(!S.birds.some(b => b.type === 'cormorant'), `no cormorant at sea (${habitat} ${lat},${lon} seed ${seed})`);
    n += S.birds.length;
  }
  assert(n > 100, `checked ${n} sea birds`);
  let pond = 0;
  for (let seed = 1; seed <= 40; seed++) pond += buildScene({ ...DEFAULTS, birds: 3, seed }, 320, 180, null).birds.some(b => b.type === 'cormorant');
  assert(pond > 0, 'cormorants still live on ponds');
}
console.log('cormorant ok');

// 🎃 萬聖節：南瓜燈在地上、晚上燭光會閃、蝙蝠、鬼魂、滿月；循環接得起來；關掉不影響原本的畫
{
  const c = { ...DEFAULTS, ...PALETTES.night, palette: 'night', theme: 'halloween', seed: 3 }, S = frame(c, 0).S;
  const pumpkins = S.objs.filter(o => o.item === 'pumpkin');
  assert(pumpkins.length >= 2, `pumpkins (${pumpkins.length})`);
  for (const o of pumpkins) assert(!S.water[o.base * S.W + Math.round(o.cx)] && S.kind[o.base * S.W + Math.round(o.cx)], 'pumpkin on ground');
  assert(pumpkins.some(o => o.frames), 'lit jack-o-lantern flickers at night');
  assert(S.bats.length >= 4 && S.moon, 'bats and a moon');
  for (const t of [0.4, 2.9]) assert.strictEqual(diff(frame(c, t).out, frame(c, t + SKY_LOOP).out), 0, `seamless halloween at ${t}`);
  assert(diff(frame(c, 1).out, frame(c, 1.3).out) > 0, 'halloween moves');
  assert(!frame({ ...c, habitat: 'ocean' }, 0).S.objs.some(o => o.item === 'pumpkin'), 'no pumpkins at sea');
  assert.strictEqual(frame({ ...c, theme: '' }, 0).S.bats.length, 0, 'no bats without the theme');
  assert.deepStrictEqual(parsePrompt('萬聖節的晚上').patch.theme, 'halloween');
  assert.strictEqual(decodeConfig('theme=halloween').theme, 'halloween');
}
console.log('halloween ok');

// 色系：原色不動；其他色系會改顏色但不改構圖；retro 只用四色；網址驗證
{
  const { applyTone } = await import('./src/scenes/tone.js');
  const base = frame(DEFAULTS, 1).out;
  for (const tone of Object.keys(TONES).filter(Boolean)) {
    const o = frame({ ...DEFAULTS, tone }, 1).out;
    assert(diff(o, base) > 0, `${tone} changes colors`);
  }
  const r = frame({ ...DEFAULTS, tone: 'retro' }, 1).out, cols = new Set();
  for (let p = 0; p < r.length; p += 4) cols.add(r[p] + ',' + r[p + 1] + ',' + r[p + 2]);
  assert.strictEqual(cols.size, 4, 'retro uses 4 colors');
  const px = new Uint8ClampedArray([10, 20, 30, 255]); applyTone(px, ''); assert.deepStrictEqual([...px], [10, 20, 30, 255]);
  assert.strictEqual(decodeConfig('tone=evil').tone, '');
  assert.strictEqual(decodeConfig('tone=film').tone, 'film');
}
console.log('tone ok');

// 會走動的地標（翻跟斗的小人、麋鹿）：整條路都踩在地上，5 秒後回到原位；鯨魚拍尾時停在原地
{
  const { travel } = await import('./src/scenes/pond/motion.js');
  let movers = 0;
  for (let seed = 1; seed <= 15; seed++) for (const cfg of [{ ...DEFAULTS, props: 'pa', kids: 10, seed }, { ...DEFAULTS, theme: 'xmas', seed }]) {
    const S = buildScene(cfg, 320, 180);
    for (const o of S.objs.filter(o => o.move)) {
      movers++;
      for (let t = 0; t < LOOP; t += 0.05) {
        const m = o.move(t), x = Math.round(o.cx + m.dx), y = Math.round(o.base + m.dy);
        assert(!S.water[y * S.W + x] && !S.path[y * S.W + x], `${o.item} walks on land (seed ${seed}, t ${t.toFixed(2)})`);
      }
      const a = o.move(0.3), b = o.move(0.3 + LOOP);
      assert(Math.abs(a.dx - b.dx) < 1e-6 && Math.abs(a.dy - b.dy) < 1e-6 && a.flip === b.flip, `${o.item} loops`);
    }
  }
  assert(movers > 20, `kids and reindeer move (${movers})`);
  assert.strictEqual(travel(0.7, [[0.62, 0.94]]), travel(0.9, [[0.62, 0.94]]), 'stops hold still');
  assert(Math.abs(travel(1, [[0.62, 0.94]]) - 1) < 1e-9, 'travel ends at 1');
}
console.log('movement ok');

// 座頭鯨：舉尾潛水與倒立拍尾兩種都會出現；畫面一個循環後完全接回去（有天空：等雲飄回原位）；拱背、舉尾時停在原地
{
  const { whalePose, SLAMS } = await import('./src/scenes/pond/whale.js');
  const kinds = new Set();
  for (let seed = 1; seed <= 60 && kinds.size < 2; seed++) {
    const cfg = { ...DEFAULTS, habitat: 'ocean', seed }, m = frame(cfg, 0).S.marine.find(m => m.kind === 'whale');
    if (!m || kinds.has(m.lobtail)) continue;
    kinds.add(m.lobtail);
    for (const t of [0.4, 1.7, 3.1, 4.4]) assert.strictEqual(diff(frame(cfg, t).out, frame(cfg, t + SKY_LOOP).out), 0, `seamless whale (seed ${seed}, t ${t})`);
  }
  assert.strictEqual(kinds.size, 2, 'fluke-up dives and lobtailing both happen');
  const m = { len: 60, lobtail: false, id: 1 }, tail = u => whalePose(m, u, 0).pts.at(-1);
  assert(tail(0.78).h > 0 && Math.abs(tail(0.78).b * 180 / Math.PI - 90) < 15, 'flukes stand nearly vertical above the water before the dive');
  assert(tail(0.2).h < 0 && tail(0.95).h < 0, 'tail is under water before surfacing and after the dive');
  const lob = { ...m, lobtail: true };
  for (const u of SLAMS) assert(Math.abs(whalePose(lob, u, 0).pts.at(-1).h) < 0.11 * 60 * 1.5, 'lobtail slaps the flukes onto the surface');
}
console.log('whale ok');

// 環境音：水聲、海浪、風、雨各自跟著場景
{
  const { soundscape, SURF } = await import('./src/audio/soundscape.js');
  const pond = soundscape(buildScene(DEFAULTS, 160, 90)), sea = soundscape(buildScene({ ...DEFAULTS, habitat: 'ocean' }, 160, 90));
  assert(pond.water > 0 && pond.waves === 0, 'ponds lap, no surf');
  assert(sea.waves > 0 && sea.water === 0, 'the sea has surf');
  assert(soundscape(buildScene({ ...DEFAULTS, weather: 'rain' }, 160, 90)).rain > 0 && pond.rain === 0, 'rain only when it rains');
  assert(soundscape(buildScene({ ...DEFAULTS, wind: 3 }, 160, 90)).wind > soundscape(buildScene({ ...DEFAULTS, wind: 0 }, 160, 90)).wind, 'wind follows the slider');
  assert.strictEqual(soundscape(buildScene({ ...DEFAULTS, speed: 2 }, 160, 90)).surf, SURF / 2, 'surf keeps time with the animation speed');
  assert.deepStrictEqual(Object.values(soundscape(null)).slice(0, 4).map(v => v >= 0 && v <= 1), [true, true, true, true]);
}
console.log('sound ok');

// 事件音效：每個聲音都有對應的合成音、時間在循環內；聲音和畫面對得上（同一組數字）；排程不漏、不重複
{
  const { sceneSounds } = await import('./src/index.js'), { KINDS } = await import('./src/audio/voices.js'), { upcoming } = await import('./src/audio/soundscape.js');
  const seen = new Set();
  const check = cfg => {
    const S = buildScene(cfg, 320, 180), ev = sceneSounds(S);
    for (const e of ev) {
      assert(KINDS.includes(e.kind), `voice for ${e.kind}`);
      assert(e.at >= 0 && e.at < e.every && e.every > 0 && Number.isFinite(e.x + e.y), `${e.kind} timing`);
      seen.add(e.kind);
    }
    return { S, ev };
  };
  for (let seed = 1; seed <= 12; seed++) for (const extra of [{ habitat: 'ocean' }, { fauna: 3, birds: 3 }, { habitat: 'coast', birds: 3 }, { props: 'f', theme: 'fireworks', ...PALETTES.night }]) check({ ...DEFAULTS, seed, ...extra });
  for (const k of ['blow', 'splash', 'quack', 'croak', 'chirp', 'crackle', 'boom', 'plip']) assert(seen.has(k), `scenes make ${k} sounds`);
  // 拍尾的聲音 = 畫面上尾鰭打到水面的那一刻
  for (let seed = 1; seed <= 60; seed++) {
    const { S, ev } = check({ ...DEFAULTS, habitat: 'ocean', seed }), m = S.marine.find(m => m.kind === 'whale' && m.lobtail);
    if (!m) continue;
    const { whalePose } = await import('./src/scenes/pond/whale.js');
    for (const e of ev.filter(e => e.kind === 'slam')) { const u = ((e.at + m.off) % LOOP) / LOOP; assert(Math.abs(whalePose(m, u, 0).pts.at(-1).h) < m.len * 0.17, 'slam sound when the flukes hit the water'); }
    break;
  }
  // 蛙鳴 = 鳴囊鼓滿的那一刻
  const { S: F, ev: fe } = check({ ...DEFAULTS, fauna: 3, lilies: 16, seed: 1 });
  for (const e of fe.filter(e => e.kind === 'croak')) { const f = F.frogs.find(f => f.l.x === e.x && f.l.y === e.y); assert(Math.sin(2 * Math.PI * 20 * e.at / LOOP + f.ph) > 0.99, 'croak at full vocal sac'); }
  // 排程：一段一段接起來 = 一次排完；不會重複
  const ev = [{ at: 1, every: 5 }, { at: 0.5, every: 2.5 }], whole = upcoming(ev, 0, 20).map(o => o.s), parts = [0, 3.3, 7.1, 12, 20].slice(1).flatMap((b, i, a) => upcoming(ev, [0, ...a][i], b).map(o => o.s));
  assert.deepStrictEqual(parts, whole); assert.deepStrictEqual(whole, [0.5, 1, 3, 5.5, 6, 8, 10.5, 11, 13, 15.5, 16, 18]);
  assert.deepStrictEqual(sceneSounds(null), []);
}
console.log('sound events ok');

// 每一輪不一樣：第 0 輪是原本的樣子；行為照現實的頻率抽（鯨魚淺潛換氣 > 舉尾深潛 > 拍尾）；方向會鏡像、距離會變，但路線仍合理；
// 一個完整週期後畫面完全接回去；聲音跟著每輪抽到的行為
{
  const { rounds, roundOf, pickW, project } = await import('./src/scenes/pond/motion.js'), { sceneSounds } = await import('./src/index.js'), { SLAMS } = await import('./src/scenes/pond/whale.js');
  assert.strictEqual(pickW(0, { a: 1, b: 3 }), 'a'); assert.strictEqual(pickW(0.5, { a: 1, b: 3 }), 'b'); assert.strictEqual(pickW(0.3, { a: 0, b: 1 }), 'b');
  const count = { breathe: 0, dive: 0, lobtail: 0 };
  for (let seed = 1; seed <= 80; seed++) {
    const S = buildScene({ ...DEFAULTS, habitat: 'ocean', seed }, 320, 180), m = S.marine.find(m => m.kind === 'whale');
    if (!m) continue;
    assert.strictEqual(rounds(S), 12); assert.deepStrictEqual(m.plan[0], {}, 'round 0 is the original behavior');
    for (const v of m.plan.slice(1)) count[v.act || m.act]++;
    const ev = sceneSounds(S), lob = m.plan.filter((v, r) => (v.act || m.act) === 'lobtail').length;
    assert.strictEqual(ev.filter(e => e.kind === 'blow').length, 12, 'one blow every surfacing');
    assert.strictEqual(ev.filter(e => e.kind === 'slam').length, lob * SLAMS.length, 'one slam per lobtailing round');
  }
  assert(count.breathe > count.dive && count.dive > count.lobtail && count.lobtail > 0, 'shallow breaths are most common, lobtailing the rarest: ' + JSON.stringify(count));
  let flips = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const cfg = { ...DEFAULTS, seed, fauna: 3, birds: 3 }, S = buildScene(cfg, 320, 180), { W, water, s } = S;
    const isWater = (x, y) => !!water[Math.round(y) * W + Math.round(x)];
    for (const d of S.ducks) for (const v of d.plan) { // 鴨子每一輪的路線兩端都在水裡
      const ang = v.ang ?? d.ang, ax = v.ax ?? d.ax;
      for (const q of [-1, 1]) { const [dx, dy] = project(q * ax, 0, ang); assert(isWater(d.x + dx, d.y + dy), 'duck stays on the water every round'); }
      if ((v.dir ?? d.dir) !== d.dir) flips++;
    }
    for (const b of S.birds) if (['hop', 'peck'].includes(b.act)) for (const v of b.plan) { // 地上跳的鳥每一輪都不下水
      const ang = v.ang ?? b.ang, reach = b.range * (v.k ?? b.k ?? 1);
      for (const q of [-1, 1]) { const [dx, dy] = project(q * reach, 0, ang); assert(!isWater(b.x + dx, b.y + dy), 'walking birds stay on land every round'); }
    }
    if (seed <= 3) for (const t of [0.3, 2.2, 4.1]) assert.strictEqual(diff(frame(cfg, t).out, frame(cfg, t + SKY_LOOP).out), 0, `seamless over the full period (seed ${seed})`);
  }
  assert(flips > 0, 'ducks sometimes paddle the other way');
  assert.strictEqual(roundOf({ period: SKY_LOOP }, 59.99), 11); assert.strictEqual(roundOf({ period: SKY_LOOP }, 3, 2.5), 1);
}
console.log('rounds ok');

// 主題音效：萬聖節蝙蝠吱吱、鬼魂嗚嗚；聖誕雪橇鈴鐺跟著雪橇移動、聖誕老人呵呵呵；夜裡有蟲鳴，下雪時安靜；每個事件都標了音量分組
{
  const { sceneSounds } = await import('./src/index.js'), { soundscape } = await import('./src/audio/soundscape.js');
  const kinds = cfg => sceneSounds(buildScene(cfg, 320, 180));
  const hw = kinds({ ...DEFAULTS, theme: 'halloween', ...PALETTES.night, horizon: 0.3 });
  assert(hw.some(e => e.kind === 'squeak') && hw.some(e => e.kind === 'moan'), 'Halloween squeaks and moans');
  let sleigh = false, santa = false;
  for (let seed = 1; seed <= 20 && !(sleigh && santa); seed++) {
    const ev = kinds({ ...DEFAULTS, theme: 'xmas', seed, horizon: 0.3 }), j = ev.filter(e => e.kind === 'jingle');
    if (j.length) { sleigh = true; assert(j.every((e, i) => !i || e.x < j[i - 1].x), 'sleigh bells move with the sleigh'); }
    if (ev.some(e => e.kind === 'ho')) santa = true;
  }
  assert(sleigh && santa, 'sleigh bells and Santa');
  for (const e of [...hw, ...kinds({ ...DEFAULTS, fauna: 3, birds: 3 })]) assert(['ambient', 'animals', 'birds', 'theme'].includes(e.group), 'every sound has a mix group');
  const night = soundscape(buildScene({ ...DEFAULTS, ...PALETTES.night, palette: 'night' }, 160, 90)), day = soundscape(buildScene({ ...DEFAULTS, ...PALETTES.day, palette: 'day' }, 160, 90));
  assert(night.crickets > 0 && day.crickets === 0, 'insects sing at night');
  assert(soundscape(buildScene({ ...DEFAULTS, theme: 'snow' }, 160, 90)).water < soundscape(buildScene(DEFAULTS, 160, 90)).water, 'snow hushes the pond');
}
console.log('theme sounds ok');

// 錄影帶聲音（第三階段）：有聲音時先試指定音訊編碼的格式，沒聲音時只列影像格式；先跑一段讓事件聲尾巴排好
{
  const { videoTypes, PREROLL } = await import('./src/audio/soundscape.js');
  assert(videoTypes(true).slice(0, 3).every(t => /mp4a|opus/.test(t)) && !videoTypes(false).some(t => /mp4a|opus/.test(t)), 'audio codecs only when recording sound');
  assert.deepStrictEqual(videoTypes(true).slice(3), videoTypes(false), 'falls back to the video-only formats');
  assert(PREROLL >= 2, 'pre-roll covers the longest sound tail');
}
console.log('video sound ok');

// 依地點換聲音（第四階段）：熱帶白天有蟬、夜晚有樹蛙；溫帶海洋性氣候（夏天不熱）沒有蟬；冬天沒有蟲和蛙；寒帶風大；
// 海岸白天有遠處的海鷗；有樹的溫帶夜晚有貓頭鷹（歐亞灰林鴞、美洲大角鴞叫法不同）
{
  const { soundscape, placeSounds } = await import('./src/audio/soundscape.js'), { KINDS } = await import('./src/audio/voices.js');
  const at = (place, extra = {}) => buildScene({ ...DEFAULTS, ...place, ...extra }, 320, 180);
  const day = { ...PALETTES.day, palette: 'day' }, night = { ...PALETTES.night, palette: 'night' };
  const sg = { lat: 1.3, lon: 103.8, kp: 'Af', elev: 10, month: 7 }, tpe = { lat: 25, lon: 121.5, kp: 'Cfa', elev: 10, month: 7 }, de = { lat: 48, lon: 11, kp: 'Cfb', elev: 500, month: 7 };
  assert(soundscape(at(sg, day)).cicadas > 0 && soundscape(at(sg, night)).peepers > 0 && soundscape(at(sg, night)).frogs === 0, 'tropics: cicadas by day, tree frogs by night');
  assert(soundscape(at(tpe, day)).cicadas > 0 && soundscape(at(de, day)).cicadas === 0, 'cicadas only where summers are hot');
  assert(soundscape(at(de, night)).crickets > 0 && soundscape(at(de, day)).crickets === 0, 'crickets at night');
  const winter = soundscape(at({ ...de, month: 1 }, night));
  assert(winter.crickets === 0 && winter.frogs === 0, 'no insects or frogs in winter');
  assert(soundscape(at({ lat: 70, lon: 25, kp: 'ET', elev: 50, month: 7 }, day)).wind > soundscape(at(de, day)).wind, 'polar wind');
  assert(placeSounds(at(de, { ...day, habitat: 'coast' })).some(e => e.kind === 'gull'), 'gulls along the coast by day');
  assert(!placeSounds(at(de, { ...night, habitat: 'coast' })).some(e => e.kind === 'gull'), 'no gulls at night');
  const owl = place => placeSounds(at(place, night)).filter(e => e.kind === 'hoot').length;
  assert(owl(de) > 0 && owl(de) % 4 === 0 && owl({ lat: 42, lon: -72, kp: 'Dfa', elev: 100, month: 7 }) % 5 === 0, 'tawny owl in Eurasia, great horned owl in the Americas');
  for (const e of placeSounds(at(de, night))) assert(KINDS.includes(e.kind) && e.at >= 0 && e.at < e.every && e.group === 'ambient', 'place sounds are scheduled ambient events');
  assert.deepStrictEqual(placeSounds(null), []);
}
console.log('place sounds ok');
// 有地點時，場景主題（配色）與自己調的顏色要贏過地點推出的配色；沒動過的顏色才跟著地點
{
  const { deriveConfig } = await import('./src/ui/realworld.js');
  const at = { ...DEFAULTS, lat: 25, lon: 121.5, kp: 'Cfa' };
  assert.equal(deriveConfig({ ...at, ...PALETTES.night, palette: 'night' }).sky, PALETTES.night.sky, 'palette ignored with a place');
  assert.equal(deriveConfig({ ...at, grass: '#123456' }).grass, '#123456', 'custom color ignored with a place');
  const eco = ecology.ecoPalette(deriveConfig(at).eco, ecology.sunElevation(new Date(), 25, 121.5));
  assert.equal(deriveConfig(at).deep, eco.deep, 'default colors should follow the place');
  console.log('place palette ok');
}
