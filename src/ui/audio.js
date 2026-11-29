// 🔈 環境音（第一階段）：用 Web Audio 即時產生（雜訊 + 濾波器，不用音檔）。
//   預設靜音（瀏覽器規定要使用者先點一下才能出聲）；開關記在這台裝置，不寫進網址。
//   換場景時各層音量慢慢滑到新的值；分頁看不見時暫停（省電）；桌布模式不出聲。
//   海浪的一推一退對準畫面上的浪（同一個時鐘：performance.now）。
import { soundscape, CRASH } from '../audio/soundscape.js';
import { local } from './dom.js';
import { t } from './i18n.js';

// 4 秒雜訊，頭尾交叉淡化 → 循環沒有喀一聲。brown：低沉（水、浪）；white：沙沙（風、雨）
function noise(ctx, brown) {
  const sr = ctx.sampleRate, F = sr >> 2, n = sr * 4 + F, d = new Float32Array(n);
  let last = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w; }
  const buf = ctx.createBuffer(1, n - F, sr), out = buf.getChannelData(0);
  for (let i = 0; i < n - F; i++) out[i] = i < F ? d[i] * (i / F) + d[n - F + i] * (1 - i / F) : d[i];
  return buf;
}

export class Soundscape { // ctx 可換成 OfflineAudioContext（離線算出聲音來檢查）
  constructor(ctx = new AudioContext()) {
    this.ctx = ctx;
    this.master = new GainNode(ctx, { gain: 0 });
    this.master.connect(ctx.destination);
    const brown = noise(ctx, true), white = noise(ctx, false);
    const src = buf => { const s = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true }); s.start(); return s; };
    const lfo = (hz, depth, param) => { const o = new OscillatorNode(ctx, { frequency: hz }), g = new GainNode(ctx, { gain: depth }); o.connect(g).connect(param); o.start(); return o; };
    const layer = (source, ...nodes) => { const level = new GainNode(ctx, { gain: 0 }); [source, ...nodes, level].reduce((a, b) => a.connect(b)); level.connect(this.master); return level; };
    this.levels = {};
    // 池塘：低沉的水聲，慢慢一起一伏
    { const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 520 }), m = new GainNode(ctx, { gain: 0.6 });
      lfo(0.17, 0.3, m.gain); this.levels.water = layer(src(brown), f, m); }
    // 風：帶通的沙沙聲，頻率和大小各自慢慢飄（陣風）
    { const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 520, Q: 0.7 }), m = new GainNode(ctx, { gain: 0.55 });
      lfo(0.07, 260, f.frequency); lfo(0.11, 0.35, m.gain); this.levels.wind = layer(src(white), f, m); }
    // 雨：高頻的細碎聲
    { const f = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 2600 }), m = new GainNode(ctx, { gain: 0.35 });
      this.levels.rain = layer(src(white), f, m); }
    // 海浪：低通濾波器和音量跟著浪的週期一起開合（浪打上來時亮、大聲；退下去時悶、小聲）
    this.surf = { f: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 700, Q: 0.5 }), m: new GainNode(ctx, { gain: 0.55 }), osc: null, period: 0 };
    this.levels.waves = layer(src(brown), this.surf.f, this.surf.m);
  }

  // 浪的時鐘：在畫面的浪週期走到 CRASH − 1/4 的那一刻啟動正弦波 → 正弦的最高點剛好是浪打到最高
  #syncSurf(period) {
    const { ctx, surf } = this;
    if (surf.period === period && surf.osc) return;
    surf.osc?.stop();
    surf.period = period;
    const now = performance.now() / 1000, u = (now / period) % 1, wait = (((CRASH - 0.25 - u) % 1) + 1) % 1 * period;
    const o = surf.osc = new OscillatorNode(ctx, { frequency: 1 / period });
    o.connect(new GainNode(ctx, { gain: 0.45 })).connect(surf.m.gain);
    o.connect(new GainNode(ctx, { gain: 550 })).connect(surf.f.frequency);
    o.start(ctx.currentTime + wait);
  }

  apply(scene, resync = false) { // resync：暫停過之後音訊時鐘停了，浪要重新對齊
    if (resync) this.surf.period = 0;
    const L = soundscape(scene), now = this.ctx.currentTime;
    for (const k of ['water', 'waves', 'wind', 'rain']) this.levels[k].gain.setTargetAtTime(L[k], now, 0.8);
    this.#syncSurf(L.surf);
  }

  set on(v) { this.master.gain.setTargetAtTime(v ? 0.7 : 0, this.ctx.currentTime, 0.3); if (v) this.ctx.resume(); }
}

export function mountAudio(app) {
  if (app.wallpaper || !window.AudioContext) return; // 桌布不出聲；太舊的瀏覽器沒有 Web Audio
  const btn = document.createElement('button');
  btn.id = 'sound'; btn.className = 'sound';
  document.querySelector('main').append(btn);
  let on = local.get('sound') === '1', S = null; // 上次開著：等使用者點一下頁面再出聲（瀏覽器規定）
  const label = () => { btn.textContent = on ? '🔊' : '🔈'; btn.title = t(on ? '關閉聲音' : '開啟環境音'); btn.setAttribute('aria-pressed', on); };
  const start = () => { S ??= new Soundscape(); S.apply(app.stage.scene); S.on = on && !document.hidden; };
  btn.onclick = () => { on = !on; local.set('sound', on ? '1' : '0'); label(); start(); };
  if (on) addEventListener('pointerdown', () => { if (on) start(); }, { once: true });
  app.addEventListener('scene', () => S?.apply(app.stage.scene));
  document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) S.ctx.suspend(); else if (on) { S.on = true; S.apply(app.stage.scene, true); } });
  addEventListener('langchange', label);
  label();
}
