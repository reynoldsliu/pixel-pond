// 本機記住：「我的作品」（設定 + 縮圖 + 用到的照片）與「最近的照片」。全部只存在這台裝置的瀏覽器裡。
import { decodeConfig, encodeConfig, renderFrame } from '../../index.js';
import { $, fileToPixels, flash } from '../dom.js';
import { t } from '../i18n.js';
import * as store from '../store.js';

const MAX_PHOTOS = 12;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 畫布 → 小縮圖（長邊 192 px，維持像素感）
function thumbOf(src, w, h) {
  const k = 192 / Math.max(w, h), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// 目前的場景直接畫一格 → 縮圖（不從畫面複製：場景重建時畫面會被清空一瞬間，剛好按下就會存到全黑）
function sceneThumb(S) {
  const c = document.createElement('canvas'), img = new ImageData(S.W, S.H);
  c.width = S.W; c.height = S.H;
  renderFrame(S, img.data, performance.now() / 1000);
  c.getContext('2d').putImageData(img, 0, 0);
  return thumbOf(c, S.W, S.H);
}

// 照片像素 → JPEG（已縮到長邊 2048 以內，一張約幾百 KB）
function photoBlob({ width, height, data }) {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  return new Promise(ok => c.toBlob(b => ok({ blob: b, thumb: thumbOf(c, width, height) }), 'image/jpeg', 0.9));
}

export function mountLibrary(app) {
  const note = text => { $('libInfo').textContent = text; };
  const fail = () => note(t('這個瀏覽器不能在本機儲存（可能是無痕模式或 App 內建瀏覽器）。'));
  const date = ms => new Date(ms).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });

  // 換上新照片（不是從清單點回來的）→ 記到「最近的照片」，超過上限刪最舊的
  let saving = null;
  app.addEventListener('photo', () => {
    const p = app.photo;
    if (!p || p.id) return;
    saving = (async () => {
      const { blob, thumb } = await photoBlob(p.pixels);
      p.id = await store.put('photos', { name: p.name, blob, thumb, w: p.pixels.width, h: p.pixels.height });
      const list = await store.all('photos');
      for (const old of list.slice(MAX_PHOTOS)) await store.del('photos', old.id);
      store.persist();
      await renderPhotos();
    })().catch(fail);
  });

  async function usePhoto(id) {
    const rec = await store.get('photos', id);
    if (!rec) return false;
    app.setPhoto(await fileToPixels(rec.blob), rec.name, id);
    $('phSection').open = true;
    return true;
  }

  async function renderPhotos() {
    const list = await store.all('photos');
    $('recentPhotos').hidden = !list.length;
    $('photoList').innerHTML = list.map(p => `<li><button class="thumb" data-use="${p.id}" title="${esc(p.name)}"><img src="${p.thumb}" alt="${esc(p.name)}"></button><button class="x" data-del="${p.id}" aria-label="${esc(t('刪除'))}">✕</button></li>`).join('');
  }
  $('photoList').onclick = async e => {
    const use = e.target.closest('[data-use]'), rm = e.target.closest('[data-del]');
    try {
      if (use) await usePhoto(+use.dataset.use);
      if (rm) { await store.del('photos', +rm.dataset.del); await renderPhotos(); }
    } catch { fail(); }
  };

  async function renderWorks() {
    const list = await store.all('works');
    $('workList').innerHTML = list.map(w => `<li><button class="thumb" data-load="${w.id}"><img src="${w.thumb}" alt=""><span>${esc(w.name)}<small>${date(w.at)}${w.photoId ? ' · 📷' : ''}</small></span></button><button class="x" data-del="${w.id}" aria-label="${esc(t('刪除'))}">✕</button></li>`).join('');
    note(list.length ? '' : t('還沒有作品。調出喜歡的畫面後按「存成作品」，下次打開還在。'));
  }

  $('saveWork').onclick = async e => {
    try {
      await saving; // 照片還在存的話先等它，作品才拿得到照片編號
      const cfg = app.cfg;
      const name = (cfg.prompt || cfg.place || t('作品')).slice(0, 24);
      await store.put('works', { name, query: encodeConfig(cfg), photoId: app.photo?.id || null, thumb: sceneThumb(app.stage.scene) });
      store.persist();
      await renderWorks();
      flash(e.target, t('已存 ✓'));
    } catch { fail(); }
  };

  // 載入作品：直接換設定（不重新整理頁面），有照片就把照片一起換上
  $('workList').onclick = async e => {
    const load = e.target.closest('[data-load]'), rm = e.target.closest('[data-del]');
    try {
      if (rm) { await store.del('works', +rm.dataset.del); return renderWorks(); }
      if (!load) return;
      const w = await store.get('works', +load.dataset.load);
      if (!w) return renderWorks();
      app.cfg = decodeConfig(w.query);
      app.weather = null; // 上一個地點的天氣不能沿用
      app.sync();
      $('prompt').value = app.cfg.prompt;
      app.apply();
      if (!w.photoId) app.setPhoto(null);
      else if (!(await usePhoto(w.photoId))) { app.setPhoto(null); note(t('這個作品用的照片已經刪掉了，只載入了設定。')); }
      app.stage.view.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch { fail(); }
  };

  Promise.all([renderWorks(), renderPhotos()]).catch(fail);
}
