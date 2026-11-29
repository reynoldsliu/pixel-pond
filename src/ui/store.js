// 本機儲存：瀏覽器內建的 IndexedDB，只存在這台裝置、這個瀏覽器（不上傳）。
//   works：我的作品 { id, name, query（網址裡的設定）, photoId, thumb, at, cloudId?, owner?（同步過的雲端編號與帳號）, hasPhoto? }
//   photos：用過的風景照 { id, name, blob, thumb, w, h, at }
// 無痕模式、部分 App 內建瀏覽器可能不能用 → 所有呼叫都會丟錯，由呼叫端顯示提示。
const open = () => new Promise((ok, no) => {
  const req = indexedDB.open('pixel-pond', 1);
  req.onupgradeneeded = () => { for (const name of ['works', 'photos']) req.result.createObjectStore(name, { keyPath: 'id', autoIncrement: true }); };
  req.onsuccess = () => ok(req.result);
  req.onerror = () => no(req.error);
});
let db = null;
const tx = async (store, mode, fn) => {
  db ||= await open();
  return new Promise((ok, no) => {
    const t = db.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};

export const all = async store => ((await tx(store, 'readonly', s => s.getAll())) || []).sort((a, b) => b.at - a.at);
export const get = (store, id) => tx(store, 'readonly', s => s.get(id));
export const put = (store, item) => tx(store, 'readwrite', s => s.put({ at: Date.now(), ...item })); // 沒給 at 就是現在（雲端下載的保留原本時間）
export const del = (store, id) => tx(store, 'readwrite', s => s.delete(id));

// 請瀏覽器不要在空間不足時自動清掉（不保證；iOS Safari 7 天沒開網站仍可能清除）
export const persist = () => navigator.storage?.persist?.().catch(() => {});
