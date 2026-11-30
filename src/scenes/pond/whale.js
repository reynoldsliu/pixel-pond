// 座頭鯨（依 NOAA Stellwagen 的行為說明、尾鰭辨識照片與形態測量資料還原，保留像素風）：
//   形體：身長 L；身體最粗約 L/4.5、頭扁平；尾柄（背鰭之後）左右扁、上下高；尾鰭展幅約 L/3，
//         前緣往後掠、尖端尖、後緣有鋸齒與中間缺刻；腹面白底黑斑（每隻不同），後緣一圈黑邊；胸鰭極長（約 L/3）、白色
//   一次換氣潛水（fluke-up dive）：從深處浮上來（水下暗影變清楚，白色長胸鰭在水裡透出淡色）→ 頭頂露出、噴出
//         一團「矮胖」的霧狀水柱 → 背脊從頭往後慢慢滾過水面、露出小背鰭 → 背部高高拱起（peduncle arch）→
//         尾柄跟著抬起，尾鰭出水、水從後緣成串流下 → 尾鰭幾乎垂直、露出腹面花紋（停一下）→ 沿著自己直直滑進水裡、
//         幾乎不濺水 → 水面留下一塊平滑的「尾印」（fluke print）慢慢散開 → 潛到深處
//   拍尾（lobtailing，約三成的鯨魚）：頭朝下倒立在水裡，尾柄抬出水面，往腹面那側把尾鰭整片拍在水上，連拍兩下，
//         每下炸開大水花、留一圈白沫
//   每一輪（5 秒）抽一種：淺潛換氣最常見、舉尾深潛其次、拍尾最少（會拍尾的那三成鯨魚比較常拍），見 marine.js
//   拱背與舉尾時鯨魚會順勢轉一點身，讓尾鰭以 3/4 側面朝向觀眾（這也是賞鯨船常看到的角度）
// 做法：把鯨魚當成一條會彎的脊椎 + 每節橢圓截面（3D），依姿勢算出每個點，再用場景同一個斜俯視投影畫到畫面上；
//       水面以上的點（依遠近排序）畫成像素，水面以下的點在水面壓出暗影。
import { TAU } from '../../core/math.js';
import { hash, mix, shade } from '../../core/color.js';
import { project } from './motion.js';

const sm = v => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const DEG = Math.PI / 180, YAW = 58 * DEG;
const SPRAY = [236, 246, 250], BACK = [60, 68, 80], BELLY = [214, 218, 220], EDGE = [28, 30, 36];
const LIGHT = (() => { const v = [-0.45, 0.35, 0.82], n = Math.hypot(...v); return v.map(c => c / n); })(); // 左上前方的光
const VIEW = [0, 0.87, 0.5]; // 看過去的方向（世界座標：x 右、y 往觀眾、z 上）：斜俯視約 30°

// 關鍵姿勢：[u, 最高點（脊椎上）高度 ×身體半徑, 身體俯角°（正 = 頭朝下）, 弓背°, 尾柄上舉°, 沿尾巴方向下滑 ×身長, 轉身 0–1, 最高點在身上哪裡（0 頭 – 1 尾）]
//   最高點從頭往後移 = 背脊「滾」過水面；弓背 = 以最高點為頂、頭尾都往下彎（∩）
const DIVE = [
  [0, -7, 0, 0, 0, 0, 0, 0.3],
  [0.16, -2.4, 0, 0, 0, 0, 0, 0.3],
  [0.25, -0.55, 0, 40, 0, 0, 0, 0.2], // 頭頂破水 → 噴氣
  [0.4, -0.45, 3, 50, 0, 0, 0, 0.45], // 背脊往後滾
  [0.5, -0.35, 8, 70, 0, 0, 0.3, 0.6], // 露出背鰭
  [0.58, 0.5, 20, 160, 0, 0, 1, 0.62], // 高高拱背（頭已經在水下）
  [0.66, -0.3, 40, 60, 30, 0, 1, 0.62], // 尾柄抬起
  [0.72, -1.6, 50, 30, 45, 0, 1, 0.62], // 尾鰭出水
  [0.78, -1.8, 52, 30, 50, 0, 1, 0.62], // 幾乎垂直，停一下
  [0.86, -1.8, 54, 30, 50, 0.45, 1, 0.62], // 直直滑下去
  [0.93, -7, 54, 30, 50, 0.6, 1, 0.62],
  [1, -7, 0, 0, 0, 0, 0, 0.3],
];
const LOBTAIL = [
  [0, -7, 0, 0, 0, 0, 0, 0.3],
  [0.16, -2.4, 0, 0, 0, 0, 0, 0.3],
  [0.25, -0.55, 0, 40, 0, 0, 0, 0.2],
  [0.4, -0.45, 3, 50, 0, 0, 0, 0.45],
  [0.5, -0.6, 25, 70, 0, 0, 0.3, 0.6],
  [0.58, -0.9, 75, 0, 20, 0, 1, 0.62], // 頭朝下倒立，尾柄抬出水
  [0.63, -0.9, 75, 0, 25, 0, 1, 0.62],
  [0.665, -0.9, 75, 0, -62, 0, 1, 0.62], // 啪！（尾鰭腹面整片拍在水上）
  [0.72, -0.9, 75, 0, 25, 0, 1, 0.62],
  [0.755, -0.9, 75, 0, -62, 0, 1, 0.62], // 啪！
  [0.82, -0.9, 75, 0, 15, 0, 1, 0.62],
  [0.92, -7, 60, 0, 0, 0.3, 1, 0.62],
  [1, -7, 0, 0, 0, 0, 0, 0.3],
];
// 淺潛（一般換氣，最常見）：浮上來噴氣、背脊滾過水面、尾柄微微拱起，尾鰭不出水就沉下去。
// 座頭鯨在一次深潛（舉尾）之前，通常會這樣換好幾口氣
const BREATHE = [
  [0, -7, 0, 0, 0, 0, 0, 0.3],
  [0.16, -2.4, 0, 0, 0, 0, 0, 0.3],
  [0.25, -0.55, 0, 40, 0, 0, 0, 0.2],
  [0.4, -0.45, 3, 50, 0, 0, 0, 0.45],
  [0.5, -0.35, 8, 70, 0, 0, 0.15, 0.6],
  [0.6, -0.45, 14, 95, 0, 0, 0.15, 0.68], // 尾柄微拱，尾鰭留在水下
  [0.7, -1.8, 18, 50, 0, 0, 0, 0.72],
  [0.82, -4, 12, 20, 0, 0, 0, 0.5],
  [1, -7, 0, 0, 0, 0, 0, 0.3],
];
const TABLES = { dive: DIVE, lobtail: LOBTAIL, breathe: BREATHE };
// 這一輪做什麼：plan 抽到的 act；沒有就看這隻是不是會拍尾的
export const actOf = m => m.act || (m.lobtail ? 'lobtail' : 'dive');
export const SLAMS = [0.665, 0.755];
export const whaleStops = m => [[0.5, actOf(m) === 'lobtail' ? 0.92 : 0.9]]; // 拱背、舉尾的那段停在原地
const BLOW = [0.25, 0.42], PRINT = 0.84;

function key(list, u) {
  let i = 0;
  while (i < list.length - 2 && u >= list[i + 1][0]) i++;
  const a = list[i], b = list[i + 1], v = sm((u - a[0]) / (b[0] - a[0]));
  return a.map((x, j) => x + (b[j] - x) * v);
}
// 身體半徑（相對最粗處）：頭扁圓、最粗在 1/3、尾柄收細
const radius = s => (s < 0.3 ? 0.55 + 0.45 * Math.sin(s / 0.3 * Math.PI / 2) : s < 0.6 ? 1 : Math.max(0.15, 1 - (s - 0.6) / 0.4 * 0.85));
const flat = s => (s > 0.6 ? 1 - 0.5 * (s - 0.6) / 0.4 : s < 0.2 ? 1.15 : 1); // 左右寬 / 上下高：尾柄左右扁、頭扁寬

// 這一刻的姿勢：脊椎上的點（g 往前、h 往上，單位 px）、方向、截面
export function whalePose(m, u, hd) {
  const [, y0, phi, kap, lift, sink, yaw, sh] = key(TABLES[actOf(m)], u);
  const L = m.len, Rm = 0.11 * L, N = Math.ceil(L * 1.5), ds = L / N, ref = Math.round(sh * N);
  const beta = s => (phi - kap * (s - sh) + lift * sm((s - 0.62) / 0.38)) * DEG; // 頭 → 尾的方向（0 = 往後水平、90° = 朝上）
  const g = new Float64Array(N + 1), h = new Float64Array(N + 1);
  h[ref] = y0 * Rm;
  for (let i = ref + 1; i <= N; i++) { const b = beta((i - 0.5) / N); g[i] = g[i - 1] - Math.cos(b) * ds; h[i] = h[i - 1] + Math.sin(b) * ds; }
  for (let i = ref - 1; i >= 0; i--) { const b = beta((i + 0.5) / N); g[i] = g[i + 1] + Math.cos(b) * ds; h[i] = h[i + 1] - Math.sin(b) * ds; }
  const bt = beta(1), dg = Math.cos(bt) * sink * L, dh = -Math.sin(bt) * sink * L; // 沿尾巴方向往下滑
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, b = beta(s), r = radius(s) * Rm;
    pts.push({ s, g: g[i] + dg, h: h[i] + dh, b, rv: r, rl: r * flat(s) });
  }
  const side = Math.cos(hd) >= 0 ? -1 : 1; // 往哪邊轉身：讓垂直的尾鰭腹面朝觀眾
  return { pts, L, Rm, hd: hd + side * YAW * yaw };
}

// 身體座標 → 畫面
function frameOf(hd) {
  const c = Math.cos(hd), s = Math.sin(hd);
  return {
    scr: (x, y, g, w, h) => { const [dx, dy] = project(g, w, hd); return [x + dx, y + dy - h]; },
    world: (n1, n2, nh) => [n1 * c - n2 * s, n1 * s + n2 * c, nh],
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// 鯨魚的表面點：[g, w, h, 法線(身體座標), 種類]。種類：b 背、v 腹、f 尾鰭
function surface(m, pose, emit) {
  const { pts, L, Rm } = pose;
  for (const p of pts) {
    const Nd = [Math.sin(p.b), Math.cos(p.b)], n = Math.max(8, Math.ceil(TAU * Math.max(p.rv, p.rl) * 1.4));
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, ca = Math.cos(a), sa = Math.sin(a);
      emit(p.g + Nd[0] * p.rv * ca, p.rl * sa, p.h + Nd[1] * p.rv * ca, [Nd[0] * ca, sa, Nd[1] * ca], ca < -0.4 ? 'v' : 'b', p.s);
    }
    if (p.s > 0.55 && p.s < 0.66) { // 小背鰭（長在一個小肉峰上，後緣往後掠）
      const fh = 0.05 * L * (p.s < 0.63 ? (p.s - 0.55) / 0.08 : 1 - (p.s - 0.63) / 0.03);
      for (let f = 0; f <= fh; f += 0.5) emit(p.g + Nd[0] * (p.rv + f), 0, p.h + Nd[1] * (p.rv + f), [Nd[0], 0.3, Nd[1]], 'b', p.s);
    }
  }
  // 尾鰭：接在脊椎末端，展幅 L/3（3D 平面：沿尾巴方向 × 左右）
  const e = pts[pts.length - 1], T = [-Math.cos(e.b), Math.sin(e.b)], Nd = [Math.sin(e.b), Math.cos(e.b)];
  const half = 0.165 * L, c0 = 0.11 * L, lead = w => -0.02 * L + 0.5 * Math.abs(w);
  const kk = (lead(half) - c0) / half;
  for (let w = -half; w <= half; w += 0.45) {
    const notch = 0.025 * L * Math.max(0, 1 - Math.abs(w) / (0.035 * L)), te = c0 + kk * Math.abs(w) - notch - hash(Math.round(w * 2), 7, m.id) * 0.5; // 後緣鋸齒
    for (let q = lead(w); q <= te; q += 0.45) emit(e.g + T[0] * q, w, e.h + T[1] * q, [Nd[0], 0, Nd[1]], te - q < 0.9 ? 'e' : 'f', 1, w / half, q / c0);
  }
}

// 顏色階段：水面以上的部分、噴氣、尾鰭流下的水、水花
export function paintWhale(S, out, m, P, k, t, pset) {
  const { W, H } = S, u = P.u, pose = whalePose(m, u, P.hd), F = frameOf(pose.hd), z = m.z;
  const vb = [Math.sin(pose.hd) * VIEW[1], Math.cos(pose.hd) * VIEW[1], VIEW[2]]; // 視線（身體座標）
  const buf = new Map(), foam = [];
  surface(m, pose, (g, w, h, n, kind, s, fw, fq) => {
    if (h <= 0) return;
    const facing = n[0] * vb[0] + n[1] * vb[1] + n[2] * vb[2];
    if (kind !== 'f' && kind !== 'e' && facing < -0.05) return; // 背面（尾鰭是薄片，兩面都畫）
    const [x, y] = F.scr(P.x, P.y, g, w, h), X = Math.round(x), Y = Math.round(y);
    if (X < 0 || Y < 0 || X >= W || Y >= H) return;
    const depth = g * vb[0] + w * vb[1] + h * vb[2], key = Y * W + X, old = buf.get(key);
    if (old && old.d >= depth) return;
    const nw = F.world(...n), lit = Math.max(0, dot(nw, LIGHT)), q = Math.round((0.6 + 0.55 * lit) * 6) / 6;
    let c;
    if (kind === 'f' || kind === 'e') {
      const under = facing < 0; // 看到的是尾鰭腹面（法線是背面那側）
      if (!under) c = BACK;
      else if (kind === 'e') c = EDGE;
      else c = fq < 0.12 || hash(Math.round(fw * 3 + 3), Math.round(fq * 2), m.id) < m.dark ? EDGE : BELLY; // 腹面：白底、根部黑、幾塊黑斑（每隻不同）
    } else c = kind === 'v' && s < 0.55 ? BELLY : BACK; // 喉腹是白的，尾柄下面是暗的
    c = shade(c, (c === BELLY ? Math.max(q, 0.9) : q) * k); // 白色的腹面在陰影裡也還是亮的
    if (lit > 0.9 && kind === 'b') c = mix(c, [235, 240, 245], 0.3); // 濕亮的反光
    if (h < 0.5 * z && kind !== 'f' && kind !== 'e' && hash(X, Math.floor(t * 12), 5) < 0.35) c = mix(c, SPRAY, 0.7); // 破水處的白水
    buf.set(key, { d: depth, c, h });
    if (kind === 'e') foam.push([x, y, g, w]);
  });
  // 外框：出水的部分描一圈暗邊（貼著水面的下緣不描），在水色上看得清楚
  for (const [key, { h }] of buf) for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
    const n = key + dy * W + dx;
    if (buf.has(n) || (dy > 0 && h < 2 * z)) continue;
    blend(S, out, (n % W + W) % W, Math.floor(n / W), EDGE, 0.55);
  }
  for (const [key, { c }] of buf) pset(key % W, (key / W) | 0, c.map(Math.round));
  // 尾鰭舉起時：水從後緣成串流下（越早越多）
  if (actOf(m) === 'dive' && u > 0.6 && u < 0.84) {
    const heavy = u < 0.72, seen = new Set();
    for (const [x, y, g, w] of foam) { // 後緣每隔幾 px 一串（同一串只畫一次）
      const id = Math.round(w / (1.5 * z));
      if (seen.has(id) || hash(id, 3, m.id) > (heavy ? 0.7 : 0.35)) continue;
      seen.add(id);
      const [, ys] = F.scr(P.x, P.y, g, w, 0), len = ys - y;
      if (len < 2) continue;
      for (let j = 0, n = Math.max(2, Math.round(len / (heavy ? 2 : 4))); j < n; j++) {
        const f = ((j + t * 8 + hash(id, 4, m.id) * n) % n) / n;
        blend(S, out, Math.round(x), Math.round(y + f * len), SPRAY, heavy ? 0.7 : 0.5);
      }
    }
  }
  // 噴氣：矮胖的霧狀水柱（座頭鯨的噴氣寬、像一棵小樹），往上散開、順風飄、慢慢淡掉
  if (u >= BLOW[0] && u < BLOW[1]) {
    const v = (u - BLOW[0]) / (BLOW[1] - BLOW[0]), hole = pose.pts[Math.round(pose.pts.length * 0.18)];
    const [bx, by] = F.scr(P.x, P.y, hole.g, 0, Math.max(0, hole.h + hole.rv)), top = 0.3 * pose.L * Math.min(1, v * 2.5), fade = v < 0.45 ? 0.85 : 0.85 * (1 - (v - 0.45) / 0.55);
    for (let i = 0; i < 160; i++) {
      const hy = hash(i, 1, m.id) ** 0.6 * top, spread = (0.2 + (hy / Math.max(1, top)) ** 1.5 * 1.4) * 0.07 * pose.L * (0.7 + v * 0.6);
      const x = bx + (hash(i, 2, m.id) * 2 - 1) * spread + v * hy * 0.25, y = by - hy - v * 2 * z;
      blend(S, out, Math.round(x), Math.round(y), SPRAY, fade * (1 - hy / Math.max(1, top) * 0.45));
    }
  }
  // 尾鰭出水：水面一圈小水花；拍尾：每一下炸開大水花
  if (actOf(m) === 'lobtail') for (const sl of SLAMS) {
    if (u < sl || u > sl + 0.08) continue;
    const v = (u - sl) / 0.08, e = whalePose(m, sl, P.hd), tip = e.pts[e.pts.length - 1];
    const [sx, sy] = frameOf(e.hd).scr(P.x, P.y, tip.g - 0.05 * e.L, 0, 0);
    burst(S, out, sx, sy, v, z, 3.2, m.id + sl * 100);
  }
}
const blend = ({ W, H }, out, x, y, c, f) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 4;
  for (let q = 0; q < 3; q++) out[o + q] = Math.round(out[o + q] + (c[q] - out[o + q]) * f);
};
// 大水花：水滴往上、往外拋（拋物線），落回水面
function burst(S, out, x, y, v, z, size, id) {
  for (let i = 0; i < 160; i++) { // 每滴：往上拋、往外散，拋物線落回水面；中間的拋得最高
    const a = (hash(i, 1, id) * 2 - 1) * 1.1, sp = (0.4 + hash(i, 2, id)) * size * 3 * z, w = 0.3 + 0.7 * hash(i, 4, id);
    const px = x + Math.sin(a) * sp * 2 * v, py = y - Math.cos(a) * sp * 2.6 * w * 4 * v * (1 - v) * (1.2 - Math.abs(a) * 0.5);
    if (py <= y) blend(S, out, Math.round(px), Math.round(py), SPRAY, 0.95 - v * 0.5);
  }
  for (let j = -size * 3 * z; j <= size * 3 * z; j++) if (hash(j, Math.floor(v * 8), id) < 0.7) blend(S, out, Math.round(x + j * (1 + v)), y, SPRAY, 0.9); // 水面上一圈白
}

// 色號階段：水下暗影（越深越淡）、白色長胸鰭在水裡透出淡色、尾印與白沫
export function toneWhale(S, m, P, { idx, put }) {
  const { W, H, water } = S, u = P.u, pose = whalePose(m, u, P.hd), F = frameOf(pose.hd), { Rm, L } = pose;
  const at = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && water[y * W + x] ? y * W + x : -1; };
  const shift = (x, y, d) => { const i = at(x, y); if (i >= 0 && idx[i] <= 6) idx[i] = Math.max(0, Math.min(6, idx[i] + d)); };
  for (const p of pose.pts) {
    const top = -(p.h + p.rv); // 背離水面多深
    if (top > 4.5 * Rm) continue;
    const d = top < 1.6 * Rm ? -2 : -1;
    for (let w = -p.rl; w <= p.rl; w += 0.5) { const [x, y] = F.scr(P.x, P.y, p.g, w, 0); shift(x, y, d); }
    if (p.s > 0.25 && p.s < 0.265 && top < 2.5 * Rm) for (const side of [-1, 1]) for (let f = 0; f < 0.3 * L; f += 0.5) { // 胸鰭：沿身體往後、稍微往外，根部寬、尖端細
      const wd = 0.06 * L * (1 - f / (0.3 * L));
      for (let q = 0; q <= wd; q += 0.5) { const [x, y] = F.scr(P.x, P.y, p.g - f * 0.92 - q * 0.3, side * (p.rl * 0.8 + f * 0.3 + q * 0.2), 0); shift(x, y, 1); }
    }
  }
  // 尾印：尾巴滑下去的地方留一塊平滑的水（波紋被壓平），慢慢擴大、淡掉；剛入水時邊上一圈白沫
  const act = actOf(m), prints = act === 'lobtail' ? SLAMS.map(s => [s, 0.2]) : act === 'dive' ? [[PRINT, 1 - PRINT]] : [];
  for (const [u0, life] of prints) {
    if (u < u0 || u > u0 + life) continue;
    const v = (u - u0) / life, e = whalePose(m, u0 - 0.04, P.hd), tail = e.pts[e.pts.length - 1];
    const [cx, cy] = frameOf(e.hd).scr(P.x, P.y, tail.g, 0, 0), rx = 0.16 * L * (0.7 + v * 0.8), ry = rx * 0.45;
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x / rx) ** 2 + (y / ry) ** 2;
      if (d > 1) continue;
      const i = at(cx + x, cy + y);
      if (i < 0) continue;
      if (d > 0.75 && v < 0.5 && hash(Math.round(cx + x), Math.round(cy + y), 9) < 0.6 - v) put(Math.round(cx + x), Math.round(cy + y), 6);
      else if (hash(Math.round(x), Math.round(y), 3) > v * 0.9) idx[i] = Math.min(6, S.baseIdx[i] + 1); // 波紋被壓平：一塊平滑、略亮的水面（映著天空）
    }
  }
}

// 聲音（第二階段）：[u, 種類, 音量]。噴氣是「噗——」的一大口氣；舉尾時水從尾鰭嘩啦流下；滑進水裡幾乎沒聲音；拍尾是轟的一聲大水花
export const whaleSounds = m => [[BLOW[0], 'blow', 1], ...({ lobtail: SLAMS.map(u => [u, 'slam', 1]), dive: [[0.64, 'cascade', 0.7], [PRINT - 0.02, 'slip', 0.5]], breathe: [[0.66, 'slip', 0.3]] })[actOf(m)]];
