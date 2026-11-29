// 進入點：組裝 App（狀態 + 事件），再把各面板掛上去。面板之間不互相引用，只透過 app 溝通。
// 所有設定都在網址 hash 裡，所以「分享」和「設成桌布」都只是一條 URL。
import { DEFAULTS, sanitize, encodeConfig, decodeConfig, buildScene, buildPhotoScene } from './index.js';
import { $ } from './ui/dom.js';
import { ArtLibrary, loadFolder } from './ui/art-library.js';
import { Stage } from './ui/stage.js';
import { mountControls } from './ui/panels/controls.js';
import { mountArt } from './ui/panels/art.js';
import { mountPhoto } from './ui/panels/photo.js';
import { mountPixelate } from './ui/panels/pixelate.js';
import { mountExport } from './ui/panels/export.js';
import { mountLibrary } from './ui/panels/library.js';
import { mountRegion } from './ui/panels/region.js';
import { deriveConfig, fetchWeather } from './ui/realworld.js';
import { lang, setLang, t, translateDom } from './ui/i18n.js';
import { mountTour } from './ui/tour.js';
import { VERSION, DATE } from './version.js';

// VIP 在這台裝置上調的機率（低機率事件、尼斯湖水怪）
const vipPrefs = () => { try { const p = JSON.parse(localStorage.getItem('vipPrefs')) || {}; return { rare: p.rare ?? DEFAULTS.rare, nessie: p.nessie ?? DEFAULTS.nessie }; } catch { return { rare: DEFAULTS.rare, nessie: DEFAULTS.nessie }; } };

// 事件：config（設定變了）、scene（場景重建了）、photo（照片換了）
class App extends EventTarget {
  cfg = decodeConfig(location.hash.slice(1));
  art = new ArtLibrary();
  photo = null; // { pixels, name }：只在這個分頁
  photoOptions = () => ({});
  portrait = false; // 手機桌布模式（9:16）：只在這個分頁，不寫進網址
  weather = null; // 最近一次的即時天氣（Open-Meteo），只在記憶體裡
  wallpaper = new URLSearchParams(location.hash.slice(1)).has('wp');
  stage = new Stage($('view'), () => this.cfg.fps);
  vip = false; // VIP 彩蛋：Firestore users/{uid}.vip（管理者在主控台設定），登入時由 library 面板告訴我們

  setVip(on) {
    if (this.vip === on) return;
    this.vip = on;
    try { localStorage.setItem('vip', on ? '1' : '0'); } catch { /* 無痕模式 */ } // 桌布模式沒有登入面板，靠這個記得
    this.cfg.gold = on ? 1 : 0;
    Object.assign(this.cfg, on ? vipPrefs() : { rare: DEFAULTS.rare, nessie: DEFAULTS.nessie }); // 機率是 VIP 自己的偏好，不在網址裡
    if (!on && this.cfg.theme === 'fireworks') this.cfg.theme = '';
    if (!on) this.cfg.props = this.cfg.props.replace(/[wam]/g, ''); // VIP 地標
    this.#emit('vip');
    this.apply();
  }

  #seen = null; // 上次 apply 的設定物件：換成新物件（載入作品、重設）時要補回 VIP 的值
  apply() {
    if (this.vip) { if (this.cfg !== this.#seen) Object.assign(this.cfg, vipPrefs()); this.cfg.gold = 1; }
    this.#seen = this.cfg;
    sanitize(this.cfg);
    if (this.vip) try { localStorage.setItem('vipPrefs', JSON.stringify({ rare: this.cfg.rare, nessie: this.cfg.nessie })); } catch { /* 無痕模式 */ }
    if (!this.wallpaper) history.replaceState(null, '', '#' + encodeConfig(this.cfg));
    this.#emit('config');
    this.rebuild();
  }

  rebuild() {
    const { wallpaper, portrait } = this;
    // 手機桌布：180×320 放大 6 倍 = 1080×1920；天空至少 3 成給鎖定畫面的時鐘；雲不動，影片 5 秒一循環
    const cfg = portrait ? { ...this.cfg, horizon: Math.max(this.cfg.horizon, 0.3), phone: 1 } : this.cfg;
    const W = portrait ? 180 : cfg.width, H = portrait ? 320 : Math.round(W * (wallpaper ? innerHeight / innerWidth : 9 / 16));
    const scene = this.photo ? buildPhotoScene(this.photo.pixels, W, H, cfg, this.photoOptions())
      : buildScene(deriveConfig(cfg, this.weather), W, H, cfg.art && !this.art.isEmpty ? this.art.current : null);
    this.stage.show(scene, portrait ? 6 : Math.ceil((wallpaper ? innerWidth * devicePixelRatio : 1920) / W)); // 整數倍放大
    this.#emit('scene');
  }

  setPhoto(pixels, name = '', id = null) { // id：本機「最近的照片」裡的編號（新照片由 library 面板存好後補上）
    this.photo = pixels ? { pixels, name, id } : null;
    this.#emit('photo');
    this.rebuild();
  }

  wallpaperUrl() {
    return location.href.split('#')[0] + '#' + [encodeConfig(this.cfg), 'wp=1'].filter(Boolean).join('&');
  }

  // 即時同步：每 10 分鐘重抓天氣、重算太陽高度與季節（桌布模式也會跑）
  async sync() {
    const { cfg } = this;
    if (cfg.lat === '' || !cfg.live) return;
    try { this.weather = await fetchWeather(cfg.lat, cfg.lon); } catch { /* 離線就沿用上一次 */ }
    this.rebuild();
  }

  // 換語言：面板的動態文字（地點摘要、物種清單、素材狀態…）都在這些事件裡重畫
  refreshText() { this.#emit('config'); this.#emit('scene'); this.#emit('photo'); }

  #emit(type) { this.dispatchEvent(new Event(type)); }
}

const app = new App();
globalThis.pixelPond = app; // 方便在主控台除錯
document.body.classList.toggle('wp', app.wallpaper);
addEventListener('hashchange', () => location.reload()); // 手動改網址時重讀設定（replaceState 不會觸發）

if (app.wallpaper) {
  addEventListener('resize', () => app.rebuild());
  try { if (localStorage.getItem('vip') === '1') app.setVip(true); } catch { /* 無痕模式 */ } // 桌布：沿用這台裝置上次登入的 VIP 彩蛋
}
else {
  translateDom();
  const langBtn = () => { $('lang').textContent = lang === 'en' ? '中文' : 'English'; $('ver').textContent = `v${VERSION} · ${t('作者首頁')} ↗`; };
  $('ver').title += ` · ${DATE}`;
  langBtn();
  $('lang').onclick = () => setLang(lang === 'en' ? 'zh' : 'en');
  addEventListener('langchange', () => { langBtn(); app.refreshText(); });
  [mountControls, mountRegion, mountArt, mountPhoto, mountPixelate, mountExport, mountLibrary].forEach(mount => mount(app));
  mountTour();
  // LINE／FB／IG 內建瀏覽器：提示改用外部瀏覽器（LINE 認得 openExternalBrowser=1，其他的請使用者從選單開）
  const ua = navigator.userAgent;
  if (/ Line\/|FBAN|FBAV|Instagram/i.test(ua)) {
    const u = new URL(location.href);
    u.searchParams.set('openExternalBrowser', '1');
    $('inAppBar').hidden = false;
    $('inAppOpen').href = / Line\//i.test(ua) ? u.href : '#';
    if (!/ Line\//i.test(ua)) $('inAppOpen').onclick = e => { e.preventDefault(); alert(t('請點右上角選單 →「在瀏覽器中開啟」')); };
  }
}

// 部署後，瀏覽器可能拿新的 index.html 配上快取裡的舊程式檔（GitHub Pages 快取 10 分鐘），新設定會被舊程式丟掉。
// 開頁時繞過快取讀線上版號；跟目前載入的不同，就把這頁用過的同源檔案強制重抓，再重新整理一次（每個版號最多一次）。
fetch('src/version.js', { cache: 'no-store' }).then(r => r.text()).then(async text => {
  const live = text.match(/VERSION = '([^']+)'/)?.[1];
  if (!live || live === VERSION || sessionStorage.getItem('refreshedFor') === live) return;
  sessionStorage.setItem('refreshedFor', live);
  const urls = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin));
  await Promise.all([...urls, location.href.split('#')[0]].map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  location.reload();
}).catch(() => { /* 離線、無痕模式不能用 sessionStorage：維持現狀 */ });

app.apply();
app.stage.start();
app.sync();
setInterval(() => app.sync(), 10 * 60e3);
app.art.addEventListener('change', () => app.rebuild());
loadFolder().then(a => app.art.setFolder(a));
