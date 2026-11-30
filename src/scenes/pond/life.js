// 水上的生命：荷葉與睡蓮、魚影與錦鯉、綠頭鴨、青蛙。都在 5 秒循環裡跑整數圈。
import { hash, hex, mix, rng, shade } from '../../core/color.js';
import { heading, project, travel, planRounds, live, rounds, cueAt } from './motion.js';
import { TAU, phase } from '../../core/math.js';
import { LOOP } from '../../core/config.js';
import { ramp7 } from '../../sprites/library.js';
import { speciesById } from '../../core/ecology.js';

// 荷葉（寫實）：每片色相略不同（偶有泛黃），放射狀葉脈、左上受光、邊緣微捲（上緣亮、下緣暗），沒有深色外框；
// 有的開睡蓮：白或粉紅的花瓣分亮暗兩面、黃色花心
function buildLilies({ cfg, eco, W, s, R, C, rx, ry, persp, depth, pickWater }) {
  const P7 = c => ramp7(c).map(v => v.map(Math.round));
  const lilies = [];
  const n = eco.lilies.length && !eco.saltwater ? cfg.lilies : 0; // 這裡、這季沒有睡蓮就不放
  for (let k = 0; k < n; k++) {
    const i = pickWater(i => depth[i] >= 5 * s);
    if (i < 0) break;
    const P = P7(mix(mix(C.grass, [60, 140, 70], 0.5), [170, 160, 70], R() < 0.2 ? 0.45 : R() * 0.15));
    const r = (3 + R() * 2.2) * s * persp(i / W), pry = r * 0.6 * (ry / rx * 1.3), rot = R() * TAU, nv = 7 + ((R() * 4) | 0), pts = [];
    for (let yy = -Math.ceil(pry); yy <= Math.ceil(pry); yy++) for (let xx = -Math.ceil(r); xx <= Math.ceil(r); xx++) {
      const nx = xx / r, ny = yy / pry, d = Math.hypot(nx, ny);
      if (d > 1 + (hash(xx, yy, k) - 0.5) * 0.15) continue;
      const a = Math.atan2(ny, nx), da = ((a - rot) % TAU + 3 * Math.PI) % TAU - Math.PI; // 缺口
      if (Math.abs(da) < 0.35 + 0.1 * (1 - d)) continue;
      let l = -(nx * 0.5 + ny * 0.8) * 0.35 + (hash(xx, yy, k + 40) - 0.5) * 0.3;
      if (d > 0.3 && Math.abs(((da * nv / TAU) % 1 + 1) % 1 - 0.5) > 0.42) l -= 0.3; // 葉脈
      if (d > 0.8) l += ny < 0 ? 0.4 : -0.35; // 捲起的葉緣
      pts.push([xx, yy, P[Math.max(0, Math.min(6, Math.round(3.5 + l * 3)))]]);
    }
    const sp = eco.lilies[(R() * eco.lilies.length) | 0];
    if (R() < 0.3) { // 開花：花色依物種（白睡蓮、藍睡蓮、粉紅的蓮）
      const pc = hex(sp.color || '#ffffff'), Pe = [pc, shade(pc, 0.84)];
      for (const [dx, dy, t] of [[-1, -1, 1], [1, -1, 0], [0, -2, 0], [-1, -2, 1], [1, -2, 0], [0, -3, 0], [-2, -1, 1], [2, -1, 1]]) pts.push([dx, dy, Pe[t]]);
      pts.push([0, -1, [238, 196, 72]]);
    }
    const keys = new Set(pts.map(([xx, yy]) => xx + ',' + yy));
    lilies.push({ species: sp.id, x: i % W, y: (i / W) | 0, cycles: 1, ph: 1.7 * k, pts, shadow: pts.filter(([xx, yy]) => !keys.has(xx + ',' + (yy + 1))) });
  }
  return lilies;
}

// 水生動物（fauna）：魚（水下暗影，四成是錦鯉）沿小橢圓游、鴨子來回划水帶 V 形水痕、青蛙蹲在荷葉上
export function buildLife(G) {
  const { cfg, eco, W, H, s, R, rx, ry, persp, jitter, depth, pickWater } = G;
  const pick = list => list[(R() * list.length) | 0];
  const wild = eco.fish.filter(f => f.kind === 'fish'), koi = eco.fish.find(f => f.kind === 'fish:koi');
  const lilies = buildLilies(G);
  const loopOk = (x, y, ax, ay) => {
    for (let a = 0; a < TAU; a += TAU / 16) {
      const xx = Math.round(x + Math.cos(a) * ax), yy = Math.round(y + Math.sin(a) * ay);
      if (xx < 0 || yy < 0 || xx >= W || yy >= H || depth[yy * W + xx] < 3 * s) return false;
    }
    return true;
  };
  const lineOk = (x, y, ax, ang) => [-1, -0.5, 0, 0.5, 1].every(q => { const [dx, dy] = project(q * (ax + 4 * s), 0, ang); return loopOk(x + dx, y + dy, 0, 0); }); // 鴨子來回划的整條路線都在夠深的水裡
  let pool = null;
  const swimmers = (n, a0, a1, flat, from, koiSp = null) => {
    pool = from;
    if (!from.length) return [];
    const list = [];
    for (let k = 0; k < n; k++) for (let tries = 0; tries < 40; tries++) {
      const i = pickWater(i => depth[i] >= 4 * s);
      if (i < 0) break;
      const x = i % W, y = (i / W) | 0, ax = jitter(a0, a1) * s, ay = flat ? 1 : ax * Math.min(0.8, ry / rx * 1.2);
      const ang = flat ? heading(R, 40) : 0; // 鴨子：來回划水的方向可以斜（離水平最多 40°，身體是側面畫的）
      if (flat ? !lineOk(x, y, ax, ang) : !loopOk(x, y, ax + 4 * s, ay)) continue;
      list.push({ x, y, ax, ay, ang, dir: R() < 0.5 ? 1 : -1, ph: R() * TAU, koi: R() < 0.4, hen: R() < 0.45, len: Math.max(5, Math.round(7 * persp(y))) });
      const f = list[list.length - 1]; // 錦鯉只出現在東亞的公園池塘；其他都是當地原生魚的水下暗影
      const native = pool.filter(p => p.kind !== 'fish:koi');
      f.koi = !!koiSp && (f.koi || !native.length);
      f.species = f.koi ? koiSp.id : pick(native).id;
      break;
    }
    return list;
  };
  const fish = swimmers(Math.round(3 * cfg.fauna), 5, 13, false, koi ? [...wild, koi] : wild, koi);
  if (cfg.gold) { // VIP 彩蛋：一隻金色錦鯉，比一般魚大一點。用自己的亂數，不會換掉整張畫
    const r = rng(cfg.seed * 17 + 3), { wIdx } = G;
    for (let n = 0; n < 800 && wIdx.length; n++) { // 先找離岸遠的深水（不被岸邊的香蒲、石頭擋住），找不到再放寬
      const i = wIdx[(r() * wIdx.length) | 0], x = i % W, y = (i / W) | 0, ax = (8 + r() * 5) * s, ay = ax * Math.min(0.8, ry / rx * 1.2), far = n < 400 ? 2 : 1;
      if (depth[i] < 4 * far * s || !loopOk(x, y, ax + 4 * far * s, ay + 2 * far * s)) continue;
      fish.push({ x, y, ax, ay, dir: r() < 0.5 ? 1 : -1, ph: r() * TAU, koi: true, gold: true, len: Math.max(11, Math.round(13 * persp(y))) });
      break;
    }
  }
  const ducks = swimmers(Math.round(0.8 * cfg.fauna), 5, 10, true, eco.ducks);
  for (const d of ducks) {
    d.look = speciesById(d.species)?.color || 'mallard';
    const canDabble = d.look !== 'eider'; // 絨鴨是潛水鴨，不倒栽蔥
    d.dabble = canDabble && hash(d.x, d.y, 41) < 0.6;
    d.calls = d.look === 'mallard' || d.look === 'spotbill' ? 2 : 0; // 綠頭鴨、花嘴鴨會叫；其他種類很少出聲
    // 每一輪：這輪要不要倒栽蔥（覓食一陣一陣的）、叫不叫、叫幾聲；往左或往右、往遠或往近划（鏡像）、划多遠（0.6–1.2 倍）
    d.plan = planRounds(G, d.x * 7919 + d.y * 31 + 3, (r, h) => ({
      dabble: canDabble && h(1) < 0.6, calls: d.calls && h(2) < 0.6 ? 1 + (h(3) < 0.5) : 0,
      dir: h(4) < 0.5 ? 1 : -1, ang: h(5) < 0.5 ? d.ang : -d.ang, ax: d.ax * (0.6 + h(6) * 0.6),
    }), v => lineOk(d.x, d.y, v.ax, v.ang));
  }
  // 青蛙：每一輪有的叫、有的安靜（雄蛙一陣一陣地叫，中間會停很久）；一輪從叫聲間隔的中間開始，不會叫到一半被切掉
  const frogs = eco.frogs.length ? lilies.filter(() => R() < 0.35 * cfg.fauna).slice(0, Math.ceil(cfg.fauna)).map(l => ({ l, ph: R() * TAU, species: pick(eco.frogs).id })) : [];
  for (const f of frogs) { f.calls = true; f.off = -((((1.5 * Math.PI - 2 * f.ph) / (4 * Math.PI)) * LOOP % (LOOP / 2)) + LOOP / 2) % (LOOP / 2); f.plan = planRounds(G, f.l.x * 7919 + f.l.y, (r, h) => ({ calls: h(1) < 0.65 })); }
  return { lilies, fish, ducks, frogs };
}

// ---------- 每幀 ----------
// 魚（錦鯉等鯉科）：擺幾下尾巴加速、再滑行一段（速度一快一慢）；擺尾時整條身體從頭到尾一道 S 形波（越往尾巴擺越大），滑行時身體打直
function fishAt(f, t) {
  const burst = Math.sin(phase(t, 3) + f.ph), a = (phase(t, 1) + 0.22 * Math.sin(phase(t, 3) + f.ph)) * f.dir + f.ph; // 速度隨 burst 一快一慢（整數圈，接得起來）
  const x = f.x + Math.cos(a) * f.ax, y = f.y + Math.sin(a) * f.ay;
  let vx = -Math.sin(a) * f.ax * f.dir, vy = Math.cos(a) * f.ay * f.dir; const n = Math.hypot(vx, vy) || 1;
  vx /= n; vy /= n;
  const amp = burst > -0.2 ? 1.3 : 0.25, pts = []; // 加速時用力擺，滑行時幾乎不動
  const wig = Math.sin(phase(t, 15) + f.ph) > 0 ? 1 : -1;
  for (let k = 0; k <= f.len; k++) {
    const q = k / f.len, sw = Math.round(amp * q * q * Math.sin(phase(t, 15) + f.ph - q * 4) * 1.6); // 身體波：往尾巴傳、越後面越大
    pts.push([x - vx * k - vy * sw, y - vy * k + vx * sw, k]);
    if (k > 0 && k < f.len - 2) pts.push([x - vx * k + vy, y - vy * k - vx, k]); // 身體 2 px 寬
    if (k === f.len) pts.push([x - vx * k + vy * wig, y - vy * k - vx * wig, k]); // 尾鰭分岔
  }
  return pts;
}
// 鴨子：沿 d.ang 方向來回划（可以斜著往遠近划）。浮水型的鴨子（綠頭鴨等）覓食時停下來「倒栽蔥」：
// 頭鑽進水裡、屁股和尾巴翹起來，腳在水下划著維持平衡，水面一圈圈漣漪；之後翻回來繼續划
const UPEND = [0.42, 0.6];
function duckAt(d, t) {
  const u = ((t / LOOP + d.ph / TAU) % 1 + 1) % 1, stop = d.dabble ? [UPEND] : [];
  const a = TAU * travel(u, stop), c = Math.cos(a) * d.dir, [dx, dy] = project(Math.sin(a) * d.ax * d.dir, 0, d.ang || 0);
  const up = d.dabble && u >= UPEND[0] && u < UPEND[1];
  return { x: Math.round(d.x + dx), y: Math.round(d.y + dy), face: c * Math.cos(d.ang || 0) >= 0 ? 1 : -1, fast: !up && Math.abs(c) > 0.35, up, uu: up ? (u - UPEND[0]) / (UPEND[1] - UPEND[0]) : 0 };
}
const lilyDy = (S, l, t) => (S.st[6] && Math.sin(phase(t, 1) + l.ph) > 0.4 ? 1 : 0); // 步驟 6 時上下只動一個像素，彼此錯開

// 色號階段：荷葉的 1 px 陰影、魚的水下暗影、鴨子的影子與 V 形水痕
export function toneLife(S, { t, T, idx, put }) {
  const { W, H, water } = S;
  if (S.st[6]) for (const l of S.lilies) {
    const dy = Math.sin(phase(t, 1) + l.ph) > 0.4 ? 1 : 0;
    for (const [xx, yy] of l.shadow) put(l.x + xx, l.y + yy + dy + 1, 0);
  }
  const darken = (x, y) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] && idx[y * W + x] <= 6) idx[y * W + x] = Math.max(0, idx[y * W + x] - 2); };
  for (const f of S.fish) if (!f.koi) for (const [x, y] of fishAt(f, t)) darken(x, y);
  for (const d0 of S.ducks) {
    const d = live(d0, S, T, d0.ph / TAU * LOOP), { x, y, face, fast, up, uu } = duckAt(d, t);
    if (up) { // 倒栽蔥：身體一圈小小的漣漪往外擴
      for (const r0 of [0, 0.5]) { const r = 2 + ((uu * 2 + r0) % 1) * 7; for (let a = 0; a < TAU; a += 0.4) put(Math.round(x + face * -2 + Math.cos(a) * r), Math.round(y + 1 + Math.sin(a) * r * 0.4), 5); }
      continue;
    }
    for (let k = -5; k <= 4; k++) darken(x + face * k, y + 1); // 鴨子在水上的影子
    if (fast) for (let k = 6; k <= 13; k++) if ((k + Math.floor(t * 8)) % 2) { put(x - face * k, y - Math.round(k * 0.35), 5); put(x - face * k, y + 1 + Math.round(k * 0.35), 5); }
  }
}

// 綠頭鴨（寫實）：公鴨綠頭帶金屬光澤、白頸環、栗色胸、灰色身體有細紋、藍紫色翼鏡、黑尾；母鴨褐色斑駁。
// 逐像素再依上亮下暗做形體明暗，吃水線那一排壓暗
const DUCK = ['........hG..', '.......hGGYy', '.......GoGy.', '.......WCc..', '..TBBBBBCC..', '.TbSSbBBBCc.', '..dddddddd..'];
// 倒栽蔥：只剩屁股、翹起的尾巴露出水面（頭在水下）；DUCK_TIP 是正在翻下去／翻回來
const DUCK_UP = ['......T.....', '.....TW.....', '.....BBb....', '....bBBBb...', '...dddddd...'];
const DUCK_TIP = ['............', '........TT..', '...hGBBBBW..', '..GGBBBBBb..', '..dddddddd..'];
const DRAKE = { h: [96, 170, 120], G: [34, 88, 64], o: [16, 22, 18], Y: [228, 196, 80], y: [176, 140, 56], W: [240, 236, 226], C: [128, 72, 50], c: [96, 54, 40], B: [186, 182, 168], b: [138, 134, 124], S: [74, 82, 170], T: [34, 34, 38], d: [100, 104, 104] };
const HEN = { h: [176, 140, 98], G: [136, 100, 66], o: [24, 18, 14], Y: [214, 140, 60], y: [160, 96, 44], W: [150, 114, 76], C: [150, 112, 74], c: [118, 86, 56], B: [160, 124, 84], b: [118, 88, 60], S: [74, 82, 170], T: [92, 68, 46], d: [96, 80, 62] };

// 其他鴨種：[公, 母]（雌雄同色的種類兩個一樣）
const SPOTBILL = { ...HEN, h: [120, 92, 64], G: [70, 56, 44], W: [196, 176, 140], Y: [40, 40, 40], y: [226, 190, 60], S: [60, 110, 140] };
const MUSCOVY = { ...DRAKE, h: [236, 232, 228], G: [190, 50, 40], W: [236, 232, 228], C: [40, 44, 40], c: [28, 32, 30], B: [52, 60, 54], b: [36, 42, 38], S: [60, 120, 90], T: [30, 32, 30], d: [40, 44, 40], Y: [70, 60, 60], y: [50, 44, 44] };
const WHISTLING = { ...HEN, h: [240, 236, 228], G: [30, 28, 26], W: [140, 70, 40], C: [130, 64, 36], c: [96, 50, 30], B: [120, 100, 80], b: [80, 64, 50], T: [30, 28, 26], Y: [40, 40, 40], y: [30, 30, 30] };
const EIDER = { ...DRAKE, h: [236, 236, 230], G: [30, 32, 30], o: [20, 20, 20], W: [240, 240, 236], C: [230, 214, 190], c: [200, 180, 150], B: [236, 236, 230], b: [30, 30, 32], S: [30, 30, 32], T: [30, 30, 32], d: [30, 30, 32], Y: [150, 160, 120], y: [120, 130, 100] };
const EIDER_HEN = { ...HEN, h: [140, 96, 60], G: [120, 82, 50], W: [140, 96, 60], B: [130, 90, 56], b: [90, 60, 38] };
const DUCK_LOOKS = { mallard: [DRAKE, HEN], spotbill: [SPOTBILL, SPOTBILL], muscovy: [MUSCOVY, MUSCOVY], whistling: [WHISTLING, WHISTLING], eider: [EIDER, EIDER_HEN] };

// 顏色階段：錦鯉（水面下，和水混三成）、荷葉、青蛙、鴨子
export function paintLife(S, out, { t, T, idx, pset }) {
  const { W, H, water, RAMP } = S;
  for (const f of S.fish) if (f.koi) for (const [x, y, k] of fishAt(f, t)) {
    const X = Math.round(x), Y = Math.round(y);
    if (X < 0 || Y < 0 || X >= W || Y >= H || !water[Y * W + X]) continue;
    if (f.gold) { // 金色錦鯉：一道亮光從頭掃到尾（每循環 10 次，接得起來），比較不被水色蓋掉
      const glint = (k - Math.floor(t * 8)) % 4 === 0;
      const base = glint ? [255, 250, 205] : k === f.len ? [240, 170, 40] : k < 2 ? [255, 226, 120] : [250, 196, 52];
      const c = mix(base, RAMP[idx[Y * W + X]], 0.12).map(Math.round);
      pset(X, Y, c);
      if (k > 1 && k < f.len - 2 && Y + 1 < H && water[(Y + 1) * W + X]) pset(X, Y + 1, c); // 身體 3 px 寬，一眼看得到
      continue;
    }
    const base = k === f.len ? [236, 150, 90] : (k + (f.ph * 3 | 0)) % 3 === 1 ? [244, 238, 226] : [232, 112, 46];
    pset(X, Y, mix(base, RAMP[idx[Y * W + X]], 0.3).map(Math.round));
  }
  for (const l of S.lilies) for (const [xx, yy, c] of l.pts) pset(l.x + xx, l.y + yy + lilyDy(S, l, t), c);
  // 青蛙：蹲在荷葉中間，偶爾眨眼、鼓起喉嚨
  for (const f of S.frogs) {
    const { l, ph, calls } = live(f, S, T, f.off), x = l.x, y = l.y + lilyDy(S, l, t), blink = Math.sin(phase(t, 2) + ph) > 0.95;
    // 叫的時候喉下的鳴囊一下一下鼓成一顆泡泡（一段一段地叫，每段鼓好幾下）
    const bout = calls && Math.sin(phase(t, 2) + ph * 2) > 0.35, puff = bout ? Math.max(0, Math.sin(phase(t, 20) + ph)) : 0, croak = puff > 0.3;
    const G = [104, 156, 62], g = [70, 112, 44], E = blink ? g : [30, 40, 26];
    pset(x - 1, y - 2, G); pset(x + 1, y - 2, G); pset(x - 1, y - 3, E); pset(x + 1, y - 3, E);
    pset(x, y - 2, croak ? [236, 226, 160] : G); pset(x - 1, y - 1, G); pset(x, y - 1, [150, 190, 90]); pset(x + 1, y - 1, G);
    pset(x - 2, y - 1, g); pset(x + 2, y - 1, g); pset(x - 2, y, g); pset(x + 2, y, g);
    if (puff > 0.75) { const sac = [238, 232, 190]; pset(x - 1, y - 1, sac); pset(x, y - 1, sac); pset(x + 1, y - 1, sac); pset(x, y, shade(sac, 0.85)); } // 鼓滿：比頭還寬
  }
  // 鴨子：隨波上下 1 px，朝前進方向
  for (const d0 of S.ducks) {
    const d = live(d0, S, T, d0.ph / TAU * LOOP), { x, y, face, up, uu } = duckAt(d, t), bob = Math.sin(phase(t, 3) + d.ph) > 0.5 ? 1 : 0, L = DUCK_LOOKS[d.look] || DUCK_LOOKS.mallard, P = d.hen ? L[1] : L[0];
    const rows = up ? (uu < 0.12 || uu > 0.88 ? DUCK_TIP : DUCK_UP) : DUCK, top = y - rows.length + 1 + (up ? Math.round(Math.sin(uu * TAU * 6) * 0.5) : bob); // 倒栽蔥時腳在水下划、屁股一點一點地晃
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (!P[ch]) return;
      let col = P[ch];
      if ('BbCc'.includes(ch)) { const h = hash(c, r, d.hen ? 3 : 4); col = shade(col, d.hen ? (h < 0.35 ? 0.78 : h > 0.8 ? 1.12 : 1) : (h < 0.25 ? 0.9 : 1)); } // 羽毛斑紋 / 細紋
      col = shade(col, 1.08 - r * 0.035); // 上亮下暗
      pset(x + face * (c - 6), top + r, col.map(Math.round));
    }));
  }
}

// 聲音：母綠頭鴨大聲「嘎、嘎」、公鴨比較小聲沙啞；倒栽蔥鑽進水裡「撲通」一小聲；青蛙每次鳴囊鼓滿叫一聲（跟畫面上鼓起的那一刻對齊）
export function lifeSounds(S) {
  const out = [];
  for (let r = 0; r < rounds(S); r++) { // 每一輪照這輪抽到的行為出聲
    for (const d0 of S.ducks) {
      const d = { ...d0, ...d0.plan?.[r] }, off = d0.ph / TAU * LOOP, cue = (u, kind, vol) => out.push({ ...cueAt(S, r, u * LOOP, off), kind, vol, x: d.x, y: d.y });
      for (let k = 0; k < d.calls; k++) cue(0.12 + k * 0.03, d.hen ? 'quack' : 'rasp', (d.hen ? 0.5 : 0.3) * (1 - k * 0.2));
      if (d.dabble) cue(UPEND[0], 'plop', 0.35);
    }
    for (const f of S.frogs) { // 鳴囊在 sin(phase(t,20)+ph) 的最高點鼓滿
      if (!{ ...f, ...f.plan?.[r] }.calls) continue;
      for (let k = 0; k < 20; k++) {
        const t = ((Math.PI / 2 - f.ph) / TAU + k) / 20 * LOOP;
        if (Math.sin(phase(t, 2) + f.ph * 2) > 0.35) out.push({ ...cueAt(S, r, (((t + f.off) % LOOP) + LOOP) % LOOP, f.off), kind: 'croak', vol: 0.45, x: f.l.x, y: f.l.y });
      }
    }
  }
  return out;
}
