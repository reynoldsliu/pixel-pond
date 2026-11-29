// 共用的移動：會動的東西都能往任何方向走（上下左右、斜向），而且可以在某些時段停下來做自己的事。
// 畫面是斜俯視：地面（或水面）上的「往遠／往近」在畫面上是上下，距離要壓扁（PERSP）。
// 所有函式吃 0–1 的循環進度、回傳位移，p = 0 與 p = 1 在同一點，影片頭尾接得起來。
import { TAU } from '../../core/math.js';

export const PERSP = 0.5; // 地面上往遠近走 1 px，畫面上只移動 0.5 px

// 隨機方向（地面上的角度）。lim：離水平最多幾度（側面畫的動物不要正對鏡頭走），省略 = 任何方向
export const heading = (R, lim = 180) => (R() * 2 - 1) * lim * Math.PI / 180 + (lim < 90 && R() < 0.5 ? Math.PI : 0);
// 地面上的位移 (gx, gy) 轉成畫面位移
export const project = (gx, gy, ang) => [gx * Math.cos(ang) - gy * Math.sin(ang), (gx * Math.sin(ang) + gy * Math.cos(ang)) * PERSP];

// 停下來做事：stops = [[u0, u1], ...] 這些時段停在原地（例如鯨魚拍尾、鳥低頭啄），其他時段平均分配移動
export function travel(u, stops = []) {
  const still = stops.reduce((n, [a, b]) => n + b - a, 0), move = 1 - still;
  if (!stops.length || move <= 0) return move <= 0 ? 0 : u;
  let p = 0, last = 0;
  for (const [a, b] of stops) {
    if (u < a) return (p + u - last) / move;
    p += a - last;
    if (u < b) return p / move;
    last = b;
  }
  return (p + u - last) / move;
}

// 繞一圈（地面上的橢圓：長軸 a 沿 ang 方向、短軸 b）。回傳畫面位移與速度方向
export function orbit(p, ang, a, b, dir = 1) {
  const th = TAU * p * dir, [x, y] = project(Math.cos(th) * a, Math.sin(th) * b, ang);
  const [vx, vy] = project(-Math.sin(th) * a * dir, Math.cos(th) * b * dir, ang), n = Math.hypot(vx, vy) || 1;
  return { x, y, vx: vx / n, vy: vy / n };
}

// 來回走：沿 ang 方向走 len 再走回來（兩端減速轉身）。回傳畫面位移與目前前進的方向（+1 去程、−1 回程）
export function pingpong(p, ang, len) {
  const q = p < 0.5 ? p * 2 : 2 - p * 2, e = (1 - Math.cos(Math.PI * q)) / 2, [x, y] = project(e * len, 0, ang);
  return { x, y, back: p >= 0.5 };
}
// 往畫面的哪一邊（面向）：依地面方向的水平分量，正對鏡頭走時沿用 fallback
export const faceOf = (ang, back, fallback = 1) => { const c = Math.cos(ang) * (back ? -1 : 1); return Math.abs(c) < 0.05 ? fallback : c > 0 ? 1 : -1; };

// 路線上取樣幾點，全部都要符合 ok(x, y)（例如都在水裡、都在地上）
export const pathOk = (pts, ok) => pts.every(([x, y]) => ok(Math.round(x), Math.round(y)));
export const orbitPts = (x0, y0, ang, a, b, n = 16) => Array.from({ length: n }, (_, k) => { const o = orbit(k / n, ang, a, b); return [x0 + o.x, y0 + o.y]; });
export const linePts = (x0, y0, ang, len, n = 6) => Array.from({ length: n + 1 }, (_, k) => { const [x, y] = project(len * k / n, 0, ang); return [x0 + x, y0 + y]; });
