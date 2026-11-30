// 鳥：物種來自生態系（eco.birds），行為依類型（kind）從它做得到的動作裡隨機挑，再依地圖找得到的位置過濾。
// 例：蒼鷺可能在淺水邊涉水、或站著等一下突然啄魚；海鷗可能在天上盤旋、站在沙灘、或浮在海上。
// 動作都在 LOOP 裡跑整數圈；橫越畫面的滑翔用 S.period（有天空時 60 秒），循環一樣沒有接縫。
import { hex, shade } from '../../core/color.js';
import { LOOP } from '../../core/config.js';
import { TAU, phase } from '../../core/math.js';
import { heading, project, planRounds, pickW, live, rounds, cueAt } from './motion.js';

// 圖例：m 主色、s 次色（多半是腹部）、a 點綴色、k 眼睛、b 喙、l 腳；. 透明。全部面向右，錨點在最後一列的中間
const F = {
  perch: ['...mm.', '..mmkb', 'mmmss.', '.mss..', '..l...'],
  peck: ['......', '......', 'mmmmm.', '.mssmk', '..l..b'],
  crow: ['.....mm.', '....mmkb', 'mmmmmmm.', '.mmmmm..', '..mmm...', '...l....'],
  crowPeck: ['........', '........', 'mmmmmm..', '.mmmmmmk', '..mmm..b', '...l....'],
  heron: ['...ak...', '...mmbbb', '...s....', '...s....', '..ss....', '.mmmm...', 'mmmmmm..', '.mmmmm..', '..l.l...', '..l.l...', '..l.l...'],
  heronHunch: ['........', '........', '...ak...', '...mmbbb', '..ss....', '.mmmm...', 'mmmmmm..', '.mmmmm..', '..l.l...', '..l.l...', '..l.l...'], // 縮頸、蓄勢
  heronGulp: ['....b...', '...ab...', '...mk...', '...s....', '..ss....', '.mmmm...', 'mmmmmm..', '.mmmmm..', '..l.l...', '..l.l...', '..l.l...'], // 仰頭吞下
  heronStep: ['...ak...', '...mmbbb', '...s....', '...s....', '..ss....', '.mmmm...', 'mmmmmm..', '.mmmmm..', '..l..l..', '.l...l..', '.l....l.'], // 抬腳跨一步
  heronStrike: ['........', '........', '........', '.....mk.', '....s..bb', '.mmms....', 'mmmmmm...', '.mmmmm...', '..l.l....', '..l.l....', '..l.l....'],
  kingfisher: ['..mm...', '.mmkbb.', '.ss....', '.ss....', '..l....'],
  kingDive: ['.m.', 'mm.', 'mm.', '.b.'],
  wingUp: ['a.....a', '.m...m.', '..msb..'],
  wingDown: ['..msb..', '.m...m.', 'a.....a'],
  bigGlide: ['aa.......aa', '.mmm.s.mmm.', '...mmmmmb..', '.....m.....'],
  bigFlap: ['....msb....', '.mmm.m.mmm.', 'aa.......aa'],
  tinyUp: ['m...m', '.msb.'],
  tinyDown: ['.msb.', 'm...m'],
  gullStand: ['...sk.', '...ssb', 'ammms.', '..mss.', '...l..'],
  gullFloat: ['...sk.', '...ssb', 'ammmss'],
  // 鸕鷀浮在水上：S 形的脖子、淡色的喉頰（a）、細長的喙；身體壓得很低，尾巴貼著水面
  cormorant: ['.....mm.', '....mkbb', '....ma..', '...mm...', 'm.mmmm..', '.mmssmm.'],
  pelican: ['....mm....', '....mkbbbb', '....m.bbb.', '.mmmmm....', 'mmmmmmm...'],
  shorebird: ['..mk.', '..mmb', 'mmms.', '.ss..', '.l...'],
  shoreRun: ['..mk.', '..mmb', 'mmms.', '.ss..', 'l..l.'],
  penguin: ['.mm.', '.mkb', 'mms.', 'mms.', 'mms.', '.ll.'],
  penguinStep: ['.mm.', '.mkb', 'mms.', 'mms.', 'mms.', 'l..l'],
};

// 每種類型：喙、腳的顏色，與做得到的行為
const ARCH = {
  sparrow: { b: [70, 56, 44], l: [176, 130, 96], acts: ['hop', 'peck'] },
  crow: { b: [24, 24, 28], l: [30, 30, 34], acts: ['hop', 'peck', 'glide'] },
  heron: { b: [214, 180, 60], l: [44, 44, 48], acts: ['wade', 'strike', 'glide'] },
  kingfisher: { b: [30, 30, 30], l: [214, 100, 70], acts: ['perch', 'dive'] },
  swallow: { b: [20, 20, 20], l: [20, 20, 20], acts: ['skim'] },
  raptor: { b: [70, 70, 70], l: [214, 190, 80], acts: ['soar'] },
  gull: { b: [226, 196, 70], l: [214, 150, 110], acts: ['soar', 'stand', 'float'] },
  cormorant: { b: [200, 170, 110], l: [30, 30, 30], acts: ['float', 'dive'] },
  pelican: { b: null, l: [120, 110, 100], acts: ['float', 'glide'] },
  shorebird: { b: [24, 24, 24], l: [30, 30, 30], acts: ['run'] },
  penguin: { b: [30, 30, 30], l: [216, 130, 130], acts: ['waddle'] },
};

export function buildBirds(G) {
  const { cfg, eco, W, H, s, R, hz, GH, water, distW, distL, depth, isFarWater, pickWater, wIdx, habitat } = G;
  const birds = [], n = Math.round((cfg.birds ?? 1) * (2 + R() * 2));
  if (!eco.birds.length || !n) return { birds };
  const landSpot = (lo, hi) => { for (let k = 0; k < 200; k++) { const x = 8 + ((R() * (W - 16)) | 0), y = (hz + 4 + R() * (GH - 6)) | 0, i = y * W + x; if (!water[i] && distL[i] >= lo && distL[i] <= hi) return [x, y]; } return null; };
  const shallow = () => { const i = pickWater(i => distW[i] >= 1.5 && distW[i] <= 4 * s && !isFarWater(i) && (i / W | 0) > hz + 3); return i < 0 ? null : [i % W, (i / W) | 0]; };
  const open = () => { const i = pickWater(i => depth[i] >= 6 * s && (i / W | 0) > hz + GH * 0.1); return i < 0 ? null : [i % W, (i / W) | 0]; };
  const sky = () => [W * (0.15 + R() * 0.7), hz >= 16 ? hz * (0.25 + R() * 0.45) : H * (0.1 + R() * 0.3)];
  const sandEdge = () => { // 海岸：每欄的水線就是沙灘的起點
    if (habitat !== 'coast') return null;
    for (let k = 0; k < 60; k++) { const x = 6 + ((R() * (W - 12)) | 0); let y = hz + 1; while (y < H && water[y * W + x]) y++; if (y < H - 6) return [x, y]; }
    return null;
  };
  const SPOT = {
    hop: () => landSpot(4 * s, 1e9), peck: () => landSpot(4 * s, 1e9), waddle: () => landSpot(2 * s, 10 * s),
    wade: shallow, strike: shallow, float: open, dive: open,
    perch: () => landSpot(1, 3 * s), stand: () => habitat === 'coast' ? landSpot(3 * s, 12 * s) : null,
    run: sandEdge, soar: sky, glide: sky, skim: () => (wIdx.length > W * 4 ? open() : null),
  };
  const pick = a => a[(R() * a.length) | 0];
  for (let k = 0, tries = 0; k < n && tries < n * 6; tries++) {
    const sp = pick(eco.birds), type = sp.kind.split(':')[1], A = ARCH[type];
    if (!A) continue;
    let act = pick(A.acts);
    if (habitat === 'ocean' && !['soar', 'float', 'dive', 'glide'].includes(act)) continue;
    const at = type === 'kingfisher' ? SPOT.perch() : SPOT[act]();
    if (!at) continue;
    const col = (sp.color || ['#6a6a6a', '#d0d0d0', '#303030']).map(hex);
    birds.push({ species: sp.id, type, act, x: Math.round(at[0]), y: Math.round(at[1]), ph: R() * TAU, dir: R() < 0.5 ? 1 : -1,
      range: Math.round((6 + R() * 10) * s), cycles: 1 + ((R() * 2) | 0), slot: R(),
      P: { m: col[0], s: col[1], a: col[2], k: [20, 20, 22], b: A.b || col[2], l: A.l } });
    const b = birds[birds.length - 1];
    b.ang = moveAngle(b, R, G); // 走路、涉水、浮水的方向：可以斜著往遠近走，但整段路線要合理（地上走的不下水、涉水的留在淺水）
    b.plan = planBird(b, G);
    k++;
  }
  return { birds };
}

// 每一輪的變化（照現實的頻率）：蒼鷺多半站著慢慢走、偶爾出手啄魚；翠鳥多半停著看、有時俯衝；鸕鷀浮著或潛水；
// 麻雀、烏鴉跳一跳或停下來啄；方向左右、遠近可以鏡像，走多遠也不一定（0.6–1.3 倍）；鳴叫也是有一陣沒一陣。
// 換了之後路線仍要合理（fits）：地上走的不下水、涉水的留在淺水、翠鳥要衝進水裡
const SWAP = { heron: { wade: 3, strike: 2 }, kingfisher: { perch: 3, dive: 2 }, cormorant: { float: 2, dive: 2 }, sparrow: { hop: 1, peck: 1 }, crow: { hop: 1, peck: 1 } };
const STILL = ['soar', 'glide', 'skim', 'run', 'stand', 'perch'];
function planBird(b, G) {
  const { W, s, water } = G, swap = SWAP[b.type] && b.act in SWAP[b.type] ? SWAP[b.type] : null;
  return planRounds(G, b.x * 7919 + b.y * 31 + 5, (r, h) => {
    const v = { quiet: h(1) < 0.35, act: swap ? pickW(h(2), swap) : b.act };
    if (b.type === 'kingfisher') return { ...v, dir: h(3) < 0.5 ? 1 : -1 }; // 翠鳥：往左或往右衝
    if (STILL.includes(v.act)) return v;
    return { ...v, dir: h(3) < 0.5 ? 1 : -1, ang: h(4) < 0.5 ? b.ang : -b.ang, k: (b.k ?? 1) * (0.6 + h(5) * 0.7) };
  }, v => {
    if (b.type === 'kingfisher') { if (v.act !== 'dive') return true; const x = Math.round(b.x + v.dir * 10 * s), y = Math.round(b.y + 4 * s); return x >= 0 && x < W && !!water[y * W + x]; }
    if (v.ang === undefined) return true;
    if (v.act === 'strike') { // 啄魚要面向水：走兩步之後，喙前方那一點在水裡
      const [dx, dy] = project(v.dir * 2 * 1.2 * s * v.k, 0, v.ang), c = Math.cos(v.ang) * v.dir, f = Math.abs(c) < 0.05 ? v.dir : c > 0 ? 1 : -1;
      const X = Math.round(b.x + dx + f * 6 * s), Y = Math.round(b.y + dy);
      if (X < 0 || X >= W || !water[Y * W + X]) return false;
    }
    return fits(b, v.ang, reachOf(v.act, b.range * v.k, s * v.k), v.act, G);
  });
}

// 方向（地面上的角度，離水平最多 60°）：路線終點要符合這個動作的地方，不行就反過來、再不行就水平
const WALK = ['hop', 'peck', 'waddle'], WADE = ['wade', 'strike'], SWIM = ['float', 'dive'];
const reachOf = (act, range, s) => (WALK.includes(act) ? range : WADE.includes(act) ? 3 * s : SWIM.includes(act) ? 6 * s : 0);
// 沿 a 方向往前、往後各走 reach，兩端都要是這個動作該在的地方
function fits(b, a, reach, act, { W, H, s, water, distW, depth }) {
  return [-1, 1].every(q => {
    const [dx, dy] = project(reach * q, 0, a), X = Math.round(b.x + dx), Y = Math.round(b.y + dy), i = Y * W + X;
    if (X < 0 || Y < 0 || X >= W || Y >= H) return false;
    return WALK.includes(act) ? !water[i] : WADE.includes(act) ? water[i] && distW[i] <= 4 * s : water[i] && depth[i] >= 3 * s;
  });
}
function moveAngle(b, R, G) {
  const ang = heading(R, 60), reach = reachOf(b.act, b.range, G.s);
  if (!reach) return 0;
  for (let k = 1; k > 0.2; k *= 0.7) { // 哪個方向都放不下就走短一點（k 縮小步幅）
    const a = [ang, ang + Math.PI, 0].find(a => fits(b, a, reach * k, b.act, G));
    if (a !== undefined) { if (k < 1) b.k = k; return a; }
  }
  b.k = 0; // 真的沒地方走：站在原地
  return 0;
}
const along = (b, d) => project(d, 0, b.ang || 0); // 沿 b 的方向走 d px 的畫面位移
const faceAlong = (b, sign) => { const c = Math.cos(b.ang || 0) * sign; return Math.abs(c) < 0.05 ? b.dir : c > 0 ? 1 : -1; };

// ---------- 每幀 ----------
const tri = u => 1 - Math.abs(((u % 1) + 1) % 1 * 2 - 1); // 0 → 1 → 0
const inWin = (u, a, b) => u >= a && u < b;

// 回傳這一幀：位置、朝向、圖、要不要畫，以及要在水面留下的漣漪
function poseAt(S, b, t, time) {
  const u = ((t / LOOP) * b.cycles + b.ph / TAU) % 1, { s, W, hz, H } = S;
  let x = b.x, y = b.y, face = b.dir, frame = 'perch', ring = null, hide = false;
  switch (b.act) {
    case 'hop': case 'peck': case 'waddle': { // 跳 3 下、停下來啄、再跳回來
      const N = 6, h = Math.floor(u * N), f = u * N - h, st = k => (k <= N / 2 ? k : N - k), step = b.range * (b.k ?? 1) / (N / 2);
      const k0 = st(h), k1 = st(h + 1), mv = Math.min(1, f / 0.35), [dx, dy] = along(b, b.dir * step * (k0 + (k1 - k0) * mv));
      x = b.x + dx; y = b.y + dy; // 沿方向跳過去再跳回來（可以斜著往遠近跳）
      face = faceAlong(b, (k1 - k0 || 1) * b.dir);
      const walk = b.act === 'waddle';
      if (!walk) y -= f < 0.35 ? Math.round(2 * Math.sin(Math.PI * f / 0.35)) : 0;
      const pecking = !walk && (inWin(f, 0.5, 0.65) || (b.act === 'peck' && inWin(f, 0.75, 0.9)));
      frame = walk ? (f < 0.35 && Math.floor(f * 8) % 2 ? 'penguinStep' : 'penguin') : b.type === 'crow' ? (pecking ? 'crowPeck' : 'crow') : pecking ? 'peck' : 'perch';
      break;
    }
    case 'wade': case 'strike': { // 蒼鷺：大部分時間一動不動地站著盯水面；慢慢跨幾步（一步一停）；strike 看到魚就縮頸、閃電般啄下去、仰頭吞
      const steps = b.act === 'wade' ? [[0.1, 0.18], [0.3, 0.38], [0.6, 0.68], [0.8, 0.88]] : [[0.3, 0.38], [0.42, 0.5], [0.88, 0.94], [0.94, 1]];
      const out = 2, stride = (b.act === 'wade' ? 1.6 : 1.2) * s * (b.k ?? 1);
      let k = 0, f = 0;
      for (const [a0, a1] of steps) { if (u >= a1) k++; else if (u >= a0) { f = (u - a0) / (a1 - a0); break; } }
      const n = Math.min(k, out) - Math.max(0, k - out) + (k < out ? f : -f), back = k > out || (k === out && f > 0); // 先往前 out 步、再走回來（開始往回走才轉身）
      const [dx, dy] = along(b, b.dir * n * stride);
      x = b.x + Math.round(dx); y = b.y + Math.round(dy);
      face = faceAlong(b, back ? -b.dir : b.dir);
      frame = f > 0 && f < 0.7 ? 'heronStep' : 'heron';
      if (f > 0 && f < 0.3) ring = { x, y, r: 1 + f * 6 * s }; // 腳放進水裡
      if (b.act === 'strike') {
        if (inWin(u, 0.52, 0.62)) frame = 'heronHunch';
        else if (inWin(u, 0.62, 0.66)) frame = 'heronStrike';
        else if (inWin(u, 0.66, 0.76)) frame = 'heronGulp';
        if (inWin(u, 0.62, 0.8)) ring = { x: x + face * 5, y, r: 1 + (u - 0.62) * 22 * s };
      }
      break;
    }
    case 'perch': frame = 'kingfisher'; face = inWin(u, 0.4, 0.7) ? -b.dir : b.dir; break; // 停著東張西望
    case 'dive': {
      if (b.type === 'kingfisher') break; // 翠鳥的俯衝在下面
      // 鸕鷀潛水：一段時間不見，再從旁邊冒出來
      const gone = inWin(u, 0.35, 0.7);
      hide = gone; if (u >= 0.7) { const back = u < 0.8 ? 1 : (1 + Math.cos(Math.PI * (u - 0.8) / 0.2)) / 2, [dx, dy] = along(b, b.dir * 6 * s * (b.k ?? 1) * back); x = b.x + dx; y = b.y + dy; } // 從潛下去的地方往前一段才冒出來，再慢慢划回原處（循環接得起來）
      frame = 'cormorant';
      if (inWin(u, 0.35, 0.45)) ring = { x: b.x, y, r: 1 + (u - 0.35) * 30 * s };
      if (inWin(u, 0.7, 0.8)) ring = { x, y, r: 1 + (u - 0.7) * 30 * s };
      break;
    }
    case 'float': {
      const [dx, dy] = along(b, Math.sin(TAU * u) * 4 * s); // 隨意漂浮划水，方向可以斜
      x = b.x + Math.round(dx); face = faceAlong(b, Math.cos(TAU * u) >= 0 ? 1 : -1);
      y = b.y + Math.round(dy) + (Math.sin(phase(t, 3) + b.ph) > 0.5 ? 1 : 0);
      frame = b.type === 'pelican' ? 'pelican' : b.type === 'gull' ? 'gullFloat' : 'cormorant';
      break;
    }
    case 'stand': frame = 'gullStand'; face = inWin(u, 0.5, 0.8) ? -b.dir : b.dir; break;
    case 'run': { // 追著浪跑：浪打上來就往後跑，退下去又跟著往前
      const w = (t / LOOP * 2) % 1, reach = w < 0.55 ? 0 : 6 * s * Math.sin(Math.PI * (w - 0.55) / 0.45);
      const off = Math.max(2 * s, reach + 2 * s);
      y = b.y + Math.round(off); x = b.x + Math.round(Math.sin(TAU * u) * 2 * s);
      frame = reach > 0.5 && Math.floor(t * 10) % 2 ? 'shoreRun' : 'shorebird'; face = b.dir;
      break;
    }
    case 'soar': { // 繞大圈，偶爾拍幾下翅膀
      const big = b.type === 'raptor';
      const a = phase(t, 1) * b.dir + b.ph, r = (big ? 26 : 18) * s;
      x = b.x + Math.cos(a) * r; y = b.y + Math.sin(a) * r * 0.35; face = -Math.sin(a) * b.dir >= 0 ? 1 : -1;
      const flap = Math.sin(phase(t, 4) + b.ph) > 0.6 && Math.floor(t * 8) % 2;
      frame = big ? (flap ? 'bigFlap' : 'bigGlide') : flap ? 'wingDown' : 'wingUp';
      break;
    }
    case 'glide': { // 橫越畫面：有天空時一分鐘飛過一次
      const P = S.period, tt = ((time * S.cfg.speed % P) + P) % P, v = (tt / P + b.slot) % 1;
      x = b.dir > 0 ? -20 + v * (W + 40) : W + 20 - v * (W + 40); y = b.y + (v - 0.5) * (b.slot - 0.5) * 16 * s + Math.sin(TAU * v * 3) * 2 * s; face = b.dir; // 斜斜地飛過（有的往上、有的往下）
      const flap = Math.floor(tt * 3) % 3 === 0;
      frame = b.type === 'crow' ? (flap ? 'wingDown' : 'wingUp') : flap ? 'bigFlap' : 'bigGlide';
      break;
    }
    case 'skim': { // 燕子貼著水面飛 8 字，翅膀快速開合
      const a = phase(t, 2) * b.dir + b.ph, ax = Math.min(W * 0.3, 40 * s), ay = 6 * s;
      x = b.x + Math.sin(a) * ax; y = b.y - 4 * s + Math.sin(2 * a) * ay; face = Math.cos(a) * b.dir >= 0 ? 1 : -1;
      frame = Math.floor(t * 12) % 2 ? 'tinyUp' : 'tinyDown';
      if (Math.sin(2 * a) > 0.97) ring = { x, y: y + 1, r: s };
      break;
    }
  }
  if (b.type === 'kingfisher' && b.act === 'dive') { // 翠鳥：從岸邊衝進水裡，濺起水花，再飛回來
    const tx = b.x + b.dir * 10 * s, ty = b.y + 4 * s;
    if (inWin(u, 0.5, 0.6)) { const q = (u - 0.5) / 0.1; x = b.x + (tx - b.x) * q; y = b.y + (ty - b.y) * q * q; frame = 'kingDive'; }
    else if (inWin(u, 0.6, 0.7)) { hide = true; ring = { x: tx, y: ty, r: 1 + (u - 0.6) * 30 * s }; }
    else if (inWin(u, 0.7, 0.8)) { const q = (u - 0.7) / 0.1; x = tx + (b.x - tx) * q; y = ty + (b.y - ty) * q; frame = 'tinyUp'; face = -b.dir; }
    else { frame = 'kingfisher'; face = b.dir; }
  }
  return { x: Math.round(x), y: Math.round(y), face, frame, ring, hide, inSky: y < hz || y > H };
}

// 色號階段：水面漣漪（涉水、潛水、啄魚、燕子點水）
export function toneBirds(S, { t, T, time, put }) {
  if (!S.birds) return;
  for (const b of S.birds) {
    const { ring } = poseAt(S, live(b, S, T, b.ph / TAU * LOOP / b.cycles), t, time);
    if (!ring) continue;
    for (let a = 0; a < TAU; a += 0.35) put(Math.round(ring.x + Math.cos(a) * ring.r), Math.round(ring.y + Math.sin(a) * ring.r * 0.4), 5);
  }
}

export function paintBirds(S, out, { t, T, time, pset }) {
  if (!S.birds) return;
  for (const b0 of S.birds) {
    const b = live(b0, S, T, b0.ph / TAU * LOOP / b0.cycles), p = poseAt(S, b, t, time);
    if (p.hide) continue;
    const rows = F[p.frame], h = rows.length, cx = (rows[0].length / 2) | 0;
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      const col = b.P[ch];
      if (!col) return;
      pset(p.x + p.face * (c - cx), p.y - (h - 1) + r, shade(col, 1.06 - r * 0.02).map(Math.round));
    }));
  }
}

// 聲音：跟 poseAt 用同一個 u。每種鳥照現實：麻雀啾啾、烏鴉嘎、鷗「喵——」、猛禽高空長鳴、鴴細細的嗶嗶；
// 蒼鷺本來就很安靜，只有啄進水裡的水花與腳步；鸕鷀、翠鳥入水撲通
const BIRD_CALLS = {
  sparrow: [[0.05, 'chirp', 0.3], [0.09, 'chirp', 0.25], [0.55, 'chirp', 0.3]],
  crow: [[0.3, 'caw', 0.45], [0.36, 'caw', 0.4]],
  gull: [[0.4, 'gull', 0.4]],
  raptor: [[0.5, 'hawk', 0.3]],
  shorebird: [[0.2, 'peep', 0.3], [0.24, 'peep', 0.3], [0.7, 'peep', 0.25]],
};
export function birdSounds(S) {
  const out = [];
  for (const b0 of S.birds || []) for (let r = 0; r < rounds(S); r++) for (let n = 0; n < b0.cycles; n++) { // 每一輪照這輪抽到的行為；一輪裡同樣的動作做 cycles 次
    const b = { ...b0, ...b0.plan?.[r] }, every = LOOP / b.cycles, off = b0.ph / TAU * every;
    const cue = (u, kind, vol) => out.push({ ...cueAt(S, r, (n + u) * every, off), kind, vol, x: b.x, y: b.y });
    if (b.act === 'glide' || b.act === 'skim') continue; // 飛越畫面、貼水飛的不出聲
    if (!b.quiet) for (const c of BIRD_CALLS[b.type] || []) cue(...c);
    if (b.act === 'strike') cue(0.62, 'splash', 0.3);
    if (b.act === 'wade' || b.act === 'strike') for (const u of b.act === 'wade' ? [0.1, 0.3, 0.6, 0.8] : [0.3, 0.42, 0.88, 0.94]) cue(u, 'step', 0.12); // 腳放進水裡
    if (b.act === 'dive' && b.type === 'kingfisher') cue(0.6, 'plop', 0.4);
    else if (b.act === 'dive') { cue(0.35, 'plop', 0.3); cue(0.7, 'plip', 0.2); }
  }
  return out;
}
