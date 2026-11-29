// 本機記住：「我的作品」（設定 + 縮圖 + 用到的照片）與「最近的照片」。全部只存在這台裝置的瀏覽器裡。
import { decodeConfig, encodeConfig, renderFrame } from '../../index.js';
import { $, fileToPixels, flash } from '../dom.js';
import { lang, setLang, t } from '../i18n.js';
import * as store from '../store.js';
import * as cloud from '../cloud.js';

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
    $('photoList').innerHTML = list.map(p => `<li><button class="thumb" data-use="${p.id}" title="${esc(p.name)}"><img src="${esc(p.thumb)}" alt="${esc(p.name)}"></button><button class="x" data-del="${p.id}" aria-label="${esc(t('刪除'))}">✕</button></li>`).join('');
  }
  $('photoList').onclick = async e => {
    const use = e.target.closest('[data-use]'), rm = e.target.closest('[data-del]');
    try {
      if (use) await usePhoto(+use.dataset.use);
      if (rm) { await store.del('photos', +rm.dataset.del); await renderPhotos(); }
    } catch { fail(); }
  };

  async function renderWorks() {
    // 登入時只顯示這個帳號的與還沒同步的；別的帳號同步過的先藏起來（不刪）
    const list = (await store.all('works')).filter(w => !user || !w.owner || w.owner === user.uid);
    $('workList').innerHTML = list.map(w => `<li><button class="thumb" data-load="${w.id}"><img src="${esc(w.thumb)}" alt=""><span>${esc(w.name)}<small>${date(w.at)}${w.photoId || w.hasPhoto ? ' · 📷' : ''}${w.cloudId ? ' · ☁️' : ''}</small></span></button><button class="x" data-del="${w.id}" aria-label="${esc(t('刪除'))}">✕</button></li>`).join('');
    note(list.length ? '' : t('還沒有作品。調出喜歡的畫面後按「存成作品」，下次打開還在。'));
  }

  $('saveWork').onclick = async e => {
    try {
      await saving; // 照片還在存的話先等它，作品才拿得到照片編號
      const cfg = app.cfg;
      const name = (cfg.prompt || cfg.place || t('作品')).slice(0, 24);
      const w = { name, query: encodeConfig(cfg), photoId: app.photo?.id || null, thumb: sceneThumb(app.stage.scene), at: Date.now() };
      w.id = await store.put('works', w);
      store.persist();
      if (user) await upload(w).catch(() => {}); // 離線就先存本機，下次同步再上傳
      await renderWorks();
      flash(e.target, t('已存 ✓'));
    } catch { fail(); }
  };

  // 載入作品：直接換設定（不重新整理頁面），有照片就把照片一起換上
  $('workList').onclick = async e => {
    const load = e.target.closest('[data-load]'), rm = e.target.closest('[data-del]');
    try {
      if (rm) {
        const w = await store.get('works', +rm.dataset.del);
        if (user && w?.cloudId && w.owner === user.uid) await cloud.deleteWork(user.uid, w.cloudId).catch(() => {});
        await store.del('works', +rm.dataset.del);
        return renderWorks();
      }
      if (!load) return;
      const w = await store.get('works', +load.dataset.load);
      if (!w) return renderWorks();
      app.cfg = decodeConfig(w.query);
      app.weather = null; // 上一個地點的天氣不能沿用
      app.sync();
      $('prompt').value = app.cfg.prompt;
      app.apply();
      if (!w.photoId) { app.setPhoto(null); if (w.hasPhoto) note(t('這個作品的照片只存在當初那台裝置上，這裡只載入了設定。')); }
      else if (!(await usePhoto(w.photoId))) { app.setPhoto(null); note(t('這個作品用的照片已經刪掉了，只載入了設定。')); }
      app.stage.view.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch { fail(); }
  };

  // ---------- 第二階段：Google 登入同步（沒設定 Firebase 就整段不出現） ----------
  let user = null;
  const status = text => { $('cloudStatus').textContent = text; };
  const upload = async w => {
    const cloudId = await cloud.putWork(user.uid, w);
    await store.put('works', { ...w, cloudId, owner: user.uid });
  };

  // 雙向合併，以雲端為準：本機沒上傳的 → 上傳；本機有、雲端沒了（別台刪掉）→ 本機刪；雲端有、本機沒有 → 下載
  async function syncWorks() {
    status(t('同步中…'));
    const remote = await cloud.listWorks(user.uid), ids = new Set(remote.map(w => w.cloudId)), have = new Set();
    for (const w of await store.all('works')) {
      if (!w.cloudId) await upload(w);
      else if (w.owner !== user.uid) continue;
      else if (!ids.has(w.cloudId)) await store.del('works', w.id);
      else have.add(w.cloudId);
    }
    for (const r of remote) if (!have.has(r.cloudId)) await store.put('works', { name: r.name, query: r.query, thumb: r.thumb, at: r.at, hasPhoto: r.hasPhoto, photoId: null, cloudId: r.cloudId, owner: user.uid });
    status(t('已登入 {name}，作品已同步', { name: user.name }));
  }

  if (cloud.enabled) {
    $('cloudBar').hidden = false;
    status(t('登入 Google 後，作品會同步到你的其他裝置（照片仍只在本機）。'));
    $('signIn').onclick = async () => {
      if (cloud.inAppBrowser()) return status(t('LINE、FB、IG 的內建瀏覽器不能用 Google 登入，請先點上方的「用瀏覽器開啟」。'));
      try { await cloud.signIn(); } catch (e) {
        if (/popup-closed|cancelled-popup/.test(e.code)) return;
        status(e.code === 'auth/popup-blocked' ? t('登入視窗被瀏覽器擋住了，請允許彈出視窗後再試一次。') : t('登入失敗：{err}', { err: e.code || e.message }));
      }
    };
    $('signOut').onclick = () => cloud.signOut();
    cloud.watch(async u => {
      const was = user;
      user = u;
      $('signIn').hidden = !!u; $('signOut').hidden = !u;
      if (!u) { app.setVip(false); if (was) status(t('已登出。作品仍留在這台裝置上。')); return renderWorks(); }
      try {
        const { lang: saved, vip } = await cloud.getProfile(u.uid);
        if (saved && saved !== lang) setLang(saved); else if (!saved) cloud.setLangPref(u.uid, lang);
        app.setVip(vip === true);
        await syncWorks();
        if (vip === true) status(t('✨ VIP 彩蛋已解鎖：池塘裡的金色錦鯉、節日主題「🎆 煙火」、地標「摩天輪、翻跟斗的小人、蘑菇愛心」，還能調低機率事件與尼斯湖水怪的機率'));
      } catch (e) { status(t('同步失敗：{err}', { err: e.code || e.message })); }
      renderWorks();
    }).catch(e => status(t('連不上登入服務：{err}', { err: e.message })));
    addEventListener('langchange', () => { if (user) cloud.setLangPref(user.uid, lang).catch(() => {}); });
  }

  Promise.all([renderWorks(), renderPhotos()]).catch(fail);
}
