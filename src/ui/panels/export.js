// 輸出：桌布網址、PNG、無縫循環影片
import { $, download, flash, local } from '../dom.js';
import { t } from '../i18n.js';
import { videoTypes } from '../../audio/soundscape.js';

// 舊版／內建瀏覽器沒有 clipboard API → 退回 execCommand（呼叫前要先選取文字）
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return !!document.execCommand?.('copy'); }
}

export function mountExport(app) {
  const view = app.stage.view;
  $('copy').onclick = async e => {
    const el = $('wpUrl');
    el.select(); el.setSelectionRange(0, el.value.length); // iOS 只認 setSelectionRange
    flash(e.target, await copy(app.wallpaperUrl()) ? t('已複製 ✓') : t('請長按網址複製'));
  };

  // 分享：手機分享面板（附目前畫面的圖＋編輯用連結）→ 沒有分享面板的手機／LINE 開 LINE 分享頁 → 電腦複製連結
  // 圖用 toDataURL 同步產生：先 await 再呼叫 share，Safari 會認定不是使用者剛按的而拒絕
  $('share').onclick = async e => {
    const url = location.href, text = t('我做了一張會動的像素池塘，點開可以一起玩：');
    const bin = atob(view.toDataURL('image/png').split(',')[1]), bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    const files = [new File([bytes], `pixel-pond-${app.cfg.seed}.png`, { type: 'image/png' })];
    try {
      // 有附圖時把連結寫進文字：有些 App（例如 LINE）收圖時會丟掉 url 欄位
      if (navigator.canShare?.({ files, text })) return await navigator.share({ files, text: `${text}\n${url}` });
      if (navigator.share) return await navigator.share({ title: 'Pixel Pond', text, url });
    } catch (err) { if (err.name === 'AbortError') return; }
    if (/ Line\//i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches) location.href = 'https://line.me/R/share?text=' + encodeURIComponent(`${text}\n${url}`);
    else flash(e.target, await copy(url) ? t('已複製連結 ✓') : t('請長按網址複製'));
  };
  $('openWp').onclick = () => open(app.wallpaperUrl(), '_blank');
  const fileName = ext => `pixel-pond-${app.cfg.seed}${app.portrait ? '-phone' : ''}.${ext}`;
  $('png').onclick = () => view.toBlob(b => download(b, fileName('png')));
  $('phoneWp').onclick = () => {
    app.portrait = !app.portrait;
    $('phoneWp').textContent = t(app.portrait ? '🖥 回到 16:9' : '📱 手機桌布（9:16）');
    $('phoneHint').hidden = !app.portrait;
    if (app.portrait) $('recSec').value = 15;
    app.rebuild();
    view.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // 影片含聲音（第三階段）：聲音模組透過 app.recordAudio 給音軌；沒有 Web Audio 就不顯示這個選項。選擇記在這台裝置
  $('recAudioRow').hidden = !window.AudioContext; // 不看 app.recordAudio：聲音模組比這個面板晚掛上
  $('recAudio').checked = local.get('recAudio') !== '0';
  $('recAudio').onchange = () => local.set('recAudio', $('recAudio').checked ? '1' : '0');
  $('rec').onclick = async e => {
    const btn = e.target, audio = !!app.recordAudio && $('recAudio').checked;
    const type = videoTypes(audio).find(t => window.MediaRecorder?.isTypeSupported(t));
    if (!type || !view.captureStream) return flash(btn, t('瀏覽器不支援'));
    btn.disabled = true;
    let snd = null;
    if (audio) { btn.textContent = t('準備聲音…'); snd = await app.recordAudio(); } // 要在 await 之前就呼叫（還在點擊裡，聲音才能啟動）
    const stream = view.captureStream(app.cfg.fps);
    if (snd?.track) stream.addTrack(snd.track);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6, audioBitsPerSecond: 128e3 }), chunks = [];
    rec.ondataavailable = ev => chunks.push(ev.data);
    // 錄完改成「儲存」按鈕：手機的分享面板要使用者剛點過才能開
    rec.onstop = () => {
      snd?.stop();
      const blob = new Blob(chunks, { type }), name = fileName(type.startsWith('video/mp4') ? 'mp4' : 'webm'), again = btn.onclick;
      btn.disabled = false; btn.textContent = t('💾 儲存影片');
      btn.onclick = () => { download(blob, name); btn.onclick = again; btn.textContent = t('錄影片'); };
    };
    // 錄整數個完整循環，影片頭尾才接得起來
    const period = app.stage.scene.period / app.cfg.speed, want = Math.min(60, Math.max(2, +$('recSec').value || 10));
    const sec = period * Math.max(1, Math.round(want / period));
    rec.start(); btn.textContent = t('錄影中…（{n} 秒）', { n: Math.round(sec) });
    setTimeout(() => rec.stop(), sec * 1000);
  };
  app.addEventListener('config', () => { $('wpUrl').value = app.wallpaperUrl(); });
}
