// 特殊物件的出現條件（一個地方管全部）：每種站在地上的物件能出現在哪些水域、哪種地面、哪些氣候。
// 場景條件不合 → 整個不出現；位置的地面不合 → 換一個位置。新增物件時在這裡加一列。
//   habitats：水域（pond 池塘、lake 大型湖泊、coast 海岸、ocean 海洋）
//   ground：地面（grass 草地、dirt 泥土、sand 沙灘、snow 雪地）
//   noClimate：不出現的柯本氣候大類（B 乾燥、E 寒帶）；noSnow：雪地場景不出現
import { THEMES } from '../../core/config.js';

const LAND = ['pond', 'lake', 'coast'];
export const RULES = {
  wheel: { habitats: LAND, ground: ['grass', 'dirt', 'sand', 'snow'] },
  kid: { habitats: LAND, ground: ['grass', 'dirt', 'sand', 'snow'] },
  heart: { habitats: ['pond', 'lake'], ground: ['grass'], noClimate: ['B', 'E'], noSnow: true }, // 蘑菇只長在潮濕的草地上：不在沙灘、雪地、沙漠
  reindeer: { habitats: LAND, ground: ['grass', 'dirt', 'snow'] },
  santa: { habitats: LAND, ground: ['grass', 'dirt', 'snow'] },
  gift: { habitats: LAND, ground: ['grass', 'dirt', 'snow'] },
  gingerbread: { habitats: LAND, ground: ['grass', 'dirt', 'snow'] },
  pumpkin: { habitats: LAND, ground: ['grass', 'dirt', 'sand', 'snow'] },
  feature: { habitats: LAND, ground: ['grass', 'dirt', 'sand', 'snow'] }, // 遺跡、火堆、遺落工具：不在海上
  plant: { habitats: [...LAND, 'ocean'], ground: ['grass', 'dirt', 'sand', 'snow'] }, // 樹、花草：根一定在地上（不在水面、天空）
};

const snowy = S => !!(THEMES[S.cfg.theme]?.snow || S.eco?.snow);
// 這個像素是哪種地面（天空、水面回傳 null）
export function groundAt(S, i) {
  if (!S.kind || S.water[i] || !S.kind[i]) return null;
  if (snowy(S)) return 'snow';
  return S.kind[i] === 2 ? 'grass' : S.sea ? 'sand' : 'dirt';
}
export function sceneOk(item, S) {
  const r = RULES[item];
  return !r || (r.habitats.includes(S.habitat) && !(r.noClimate || []).includes(S.eco?.group) && !(r.noSnow && snowy(S)));
}
export const groundOk = (item, S, i) => !RULES[item] || RULES[item].ground.includes(groundAt(S, i));
