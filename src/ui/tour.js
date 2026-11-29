// 新手導覽：左下角一顆小按鈕（第一次來會輕輕閃），點了才開始逐步介紹，最多 9 步。
// 每步框出一個區塊；有「▶ 示範」的步驟只在使用者按下時才動場景（用真的控制項觸發，不碰 app 內部）。
import { $ } from './dom.js';
import { t } from './i18n.js';

const SEEN = 'tourSeen';
const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
const type = async (el, text) => { el.value = ''; for (const ch of text) { el.value += ch; await new Promise(r => setTimeout(r, 60)); } };

// [框住的元素, 標題, 說明, 示範按鈕文字?, 示範動作?]
const STEPS = [
  ['view', '歡迎來到像素池塘', '這是一張會動的像素桌布：水會晃、魚會游、鳥會飛。接下來 8 步帶你玩一圈。'],
  ['prompt', '用一句話描述', '寫下你想要的畫面，例如季節、時間、天氣，按「套用描述」就會照著變。', '▶ 示範：秋天黃昏', async () => {
    await type($('prompt'), t('起風的秋天黃昏，荷葉很多的大池塘')); $('applyPrompt').click();
  }],
  ['dice', '換一個場景', '設定不變、地形與擺設重新隨機。看到喜歡的就留下來。', '▶ 擲一次', () => $('dice').click()],
  ['habitat', '換個水域', '池塘、大湖、海岸、海洋，出現的動物也會跟著換。', '▶ 換成海岸', () => { $('habitat').value = 'coast'; fire($('habitat'), 'input'); }],
  ['geoPreset', '選一個地區（重點！）', '物種、季節、天色都照當地真實的生態與時間來。來去南非開普敦的海岸，看看會不會遇到企鵝 🐧', '▶ 飛去開普敦', async () => {
    $('habitat').value = 'coast'; fire($('habitat'), 'input');
    const sel = $('geoPreset'), i = [...sel.options].findIndex(o => o.text === t('開普敦'));
    sel.value = i - 1; fire(sel, 'change'); // 第 0 個選項是「常用地區…」
    for (let k = 0; k < 50 && !location.hash.includes('lat=-33.9'); k++) await new Promise(r => setTimeout(r, 200)); // 等天氣與氣候抓完
    // ponytail: 企鵝是隨機出現的鳥，擲到有為止（最多 30 次）
    for (let k = 0; k < 30 && !$('speciesList').textContent.includes(t('非洲企鵝')); k++) $('dice').click();
  }],
  ['speciesList', '畫面裡有誰？', '每隻出現的動植物都列在這：中文名、學名、為什麼會出現在這裡。現在是當地幾點，畫面就是幾點。'],
  ['geoQ', '搜尋任何城市', '輸入英文城市名（例：Kyoto、Reykjavik），也可以按「📍 用我的位置」把你家窗外搬進來。'],
  ['phSection', '風景照轉像素', '丟一張風景照進來，會自動減色並找出水面，讓它晃起來。也可以直接把照片拖到畫面上。'],
  ['copy', '設成 Mac 動態桌布', '複製網址貼到 Plash 就是桌布；也能存 PNG 或錄成循環影片。導覽結束，玩得開心！'],
];

export function mountTour() {
  const btn = Object.assign(document.createElement('button'), { id: 'tourBtn', textContent: t('✨ 新手導覽') });
  const box = Object.assign(document.createElement('div'), { id: 'tourBox' });
  const tip = Object.assign(document.createElement('div'), { id: 'tourTip' });
  tip.setAttribute('role', 'dialog');
  box.hidden = tip.hidden = true;
  $('corner').prepend(btn);
  document.body.append(box, tip);
  try { if (!localStorage.getItem(SEEN)) btn.classList.add('new'); } catch { /* 無痕模式 */ }

  let i = -1, raf = 0;
  const target = () => $(STEPS[i][0]);

  function place() { // 每格跟著目標走（面板捲動、視窗縮放都不用另外聽）
    raf = requestAnimationFrame(place);
    const r = target().getBoundingClientRect(), pad = 6, tw = tip.offsetWidth, th = tip.offsetHeight;
    Object.assign(box.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    const big = r.width > innerWidth / 2; // 畫布那種大目標：提示放在框內左下
    let x = big ? r.left + 16 : r.left - tw - 16, y = big ? r.bottom - th - 16 : r.top;
    if (!big && x < 8) { x = r.left; y = r.bottom + 12; } // 左邊放不下（手機版）→ 放下面
    tip.style.left = Math.max(8, Math.min(x, innerWidth - tw - 8)) + 'px';
    tip.style.top = Math.max(8, Math.min(y, innerHeight - th - 8)) + 'px';
  }

  function show(n) {
    i = n;
    const [, title, body, demoLabel, demo] = STEPS[i], el = target();
    el.closest('details')?.setAttribute('open', '');
    const top = $('view').parentElement, sticky = getComputedStyle(top).position === 'sticky'; // 手機：畫面黏在上方，目標要捲到它下面
    el.style.scrollMarginTop = sticky ? top.offsetHeight + 12 + 'px' : '';
    el.scrollIntoView({ block: sticky ? 'start' : 'center', behavior: 'smooth' });
    tip.innerHTML = `<b>${t(title)}</b><span class="n">${i + 1} / ${STEPS.length}</span><p>${t(body)}</p><div class="row"></div>`;
    const row = tip.querySelector('.row'), add = (label, fn, cls) => {
      const b = Object.assign(document.createElement('button'), { textContent: t(label), onclick: fn });
      if (cls) b.className = cls;
      row.append(b);
    };
    add('略過', close);
    if (i) add('上一步', () => show(i - 1));
    if (demo) add(demoLabel, async e => { e.target.disabled = true; await demo(); e.target.disabled = false; });
    add(i < STEPS.length - 1 ? '下一步' : '完成', () => (i < STEPS.length - 1 ? show(i + 1) : close()), 'primary');
  }

  function open() {
    box.hidden = tip.hidden = false;
    btn.classList.remove('new');
    try { localStorage.setItem(SEEN, '1'); } catch { /* 無痕模式 */ }
    show(0);
    place();
  }
  function close() { cancelAnimationFrame(raf); i = -1; box.hidden = tip.hidden = true; }

  btn.onclick = () => (i < 0 ? open() : close());
  addEventListener('keydown', e => { if (e.key === 'Escape' && i >= 0) close(); });
  addEventListener('langchange', () => { btn.textContent = t('✨ 新手導覽'); if (i >= 0) show(i); });
}
