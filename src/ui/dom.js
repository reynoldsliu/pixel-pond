// DOM 小工具：只有 UI 用得到
export const $ = id => document.getElementById(id);

// localStorage：無痕模式、App 內建瀏覽器可能整個不能用 → 讀不到就當沒有、寫不進就算了
export const local = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* 無痕模式 */ } },
};

// 手機（觸控）優先開分享面板 → 可直接「儲存到照片／檔案」；LINE 等內建瀏覽器常擋 blob 下載，分享面板較能過。
// 分享需要「剛點過」：等太久（例如錄影結束）會被拒，就退回一般下載。
export async function download(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function flash(btn, text) {
  const old = btn.textContent; btn.textContent = text;
  setTimeout(() => { btn.textContent = old; }, 1500);
}

// 圖 → ImageData（file:// 開啟時會因跨來源被擋 → 丟錯）
// 長邊上限 2048：手機照片動輒 12–48MP，iOS 畫布超過約 1600 萬像素會直接畫不出來（後續都會再縮小，這裡縮不影響畫質）
export function toPixels(img, max = 2048) {
  const k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, w, h);
  return x.getImageData(0, 0, w, h);
}
// createImageBitmap：Safari 15 以前沒有 → 用 <img> 讀
export async function fileToPixels(file) {
  if (window.createImageBitmap) return toPixels(await createImageBitmap(file));
  const url = URL.createObjectURL(file);
  try { return toPixels(await loadImg(url)); } finally { URL.revokeObjectURL(url); }
}
export const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export function pixelsToBlob({ width, height, data }) {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  return new Promise(ok => c.toBlob(ok));
}

// 檔案輸入選完就清空，同一個檔案才能再選一次
export function onFiles(input, handler) {
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    if (files.length) await handler(files);
  });
}
