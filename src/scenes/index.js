// 場景 = build(輸入) → 純資料；render(scene, out, time) 只依時間畫一格。
// 新增一種場景：寫一對 build/render，在 RENDERERS 登記 type 即可，不用改既有場景（開放封閉）。
import { renderPond, pondSounds } from './pond/index.js';
import { renderPhoto } from './photo.js';
import { applyTone } from './tone.js';

export { buildScene } from './pond/index.js';
export { buildPhotoScene } from './photo.js';

const RENDERERS = { pond: renderPond, photo: renderPhoto };

export function renderFrame(scene, out, time) {
  const render = RENDERERS[scene.type];
  if (!render) throw new Error(`unknown scene type: ${scene.type}`);
  render(scene, out, time);
  applyTone(out, scene.cfg?.tone); // 色系：所有場景共用的最後一道調色
}

// 事件音效：這個場景一個循環裡會發出哪些聲音（照片場景沒有）
const SOUNDS = { pond: pondSounds };
export const sceneSounds = scene => (scene && SOUNDS[scene.type]?.(scene)) || [];
