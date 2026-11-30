// 🔈 聲音：用 Web Audio 即時產生（雜訊 + 濾波器 + 振盪器，不用音檔）。
//   第一階段：環境底音（水、海浪、風、雨）。第二階段：事件音效（鯨魚噴氣、拍尾、鴨叫、蛙鳴、鳥叫、水花、煙火…），
//   場景每個圖層自己宣告「循環裡第幾秒、在哪裡、什麼聲音」（sceneSounds），這裡往前看 0.3 秒排進音訊時鐘。
//   預設靜音（瀏覽器規定要使用者先點一下才能出聲）；開關與音量記在這台裝置，不寫進網址。
//   第三階段：錄影帶聲音。混音的總和多接一路到 MediaStreamDestination（stream()），喇叭靜音時也錄得到；
//   錄影面板透過 app.recordAudio() 拿音軌，不直接 import 這裡。
//   面板「聲音」區：主音量 + 四組分開調（環境、動物、鳥、節日與營火），每組是一條混音匯流排（GainNode）。
//   換場景時各層音量慢慢滑到新的值；分頁看不見時暫停（省電）；桌布模式不出聲。
//   海浪的一推一退對準畫面上的浪（同一個時鐘：performance.now）。
import { soundscape, placeSounds, CRASH, upcoming, placeOf, PREROLL } from '../audio/soundscape.js';
import { play } from '../audio/voices.js';
import { sceneSounds } from '../index.js';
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

export const GROUPS = ['ambient', 'animals', 'birds', 'theme'];
export const MIX = { volume: 0.7, ambient: 1, animals: 1, birds: 1, theme: 1 }; // 預設音量（0–1）

export class Soundscape { // ctx 可換成 OfflineAudioContext（離線算出聲音來檢查）
  constructor(ctx = new AudioContext()) {
    this.ctx = ctx;
    this.master = new GainNode(ctx, { gain: 0 });
    this.master.connect(ctx.destination);
    const brown = noise(ctx, true), white = noise(ctx, false);
    this.noise = { brown, white };
    this.mix = { ...MIX };
    this.bus = {}; // 每組一條：環境底音與事件音效都接到自己那組，再接到主音量
    this.sum = new GainNode(ctx, { gain: 1 }); // 全部聲音加總：→ 主音量 → 喇叭；錄影時另外 → 錄音音量 → 音軌
    this.sum.connect(this.master);
    for (const g of GROUPS) (this.bus[g] = new GainNode(ctx, { gain: 1 })).connect(this.sum);
    const src = buf => { const s = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true }); s.start(); return s; };
    const lfo = (hz, depth, param) => { const o = new OscillatorNode(ctx, { frequency: hz }), g = new GainNode(ctx, { gain: depth }); o.connect(g).connect(param); o.start(); return o; };
    const layer = (source, ...nodes) => { const level = new GainNode(ctx, { gain: 0 }); [source, ...nodes, level].reduce((a, b) => a.connect(b)); level.connect(this.bus.ambient); return level; };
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
    // 蟲鳴（蟋蟀）：約 4.5 kHz 的正弦，被 30 Hz 的方波切成一顆顆脈衝，再被 2–3 Hz 的方波分成一聲聲「唧唧」；
    // 兩隻的頻率、節奏稍微不同，此起彼落
    { const level = new GainNode(ctx, { gain: 0 });
      level.connect(this.bus.ambient);
      for (const [hz, rate, chirp] of [[4500, 30, 2.6], [4850, 34, 1.9]]) {
        const carrier = new OscillatorNode(ctx, { frequency: hz }), pulse = new GainNode(ctx, { gain: 0.5 }), gate = new GainNode(ctx, { gain: 0.5 });
        const sq = f => { const o = new OscillatorNode(ctx, { type: 'square', frequency: f }), g = new GainNode(ctx, { gain: 0.5 }); o.connect(g); o.start(); return g; };
        sq(rate).connect(pulse.gain); sq(chirp).connect(gate.gain);
        carrier.connect(pulse).connect(gate).connect(new GainNode(ctx, { gain: 0.12 })).connect(level);
        carrier.start();
      }
      this.levels.crickets = level; }
    // 蟬：寬頻的嘶嘶聲（6 kHz 附近）被腹部的鳴膜以 ~140 Hz 快速振動，一大群的音量慢慢起伏（約 12 秒一波）
    { const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 6000, Q: 3 }), am = new GainNode(ctx, { gain: 0.5 }), m = new GainNode(ctx, { gain: 0.6 });
      lfo(140, 0.5, am.gain); lfo(0.08, 0.35, m.gain); this.levels.cicadas = layer(src(white), f, am, m); }
    // 蛙群（溫帶）：低沉的鋸齒波經過鼻音的共振，被 20 Hz 切成顆粒、再被 0.6–0.9 Hz 分成一聲聲「呱」，三隻此起彼落
    // 樹蛙（熱帶）：高音的正弦短促「唧」，很多隻、節奏各自不同
    const chorus = (key, voices, type, filt) => {
      const level = new GainNode(ctx, { gain: 0 });
      level.connect(this.bus.ambient);
      for (const [hz, rate, call, amp] of voices) {
        const o = new OscillatorNode(ctx, { type, frequency: hz }), pulse = new GainNode(ctx, { gain: 0.5 }), gate = new GainNode(ctx, { gain: 0.5 });
        const sq = f => { const s = new OscillatorNode(ctx, { type: 'square', frequency: f }), g = new GainNode(ctx, { gain: 0.5 }); s.connect(g); s.start(); return g; };
        sq(rate).connect(pulse.gain); sq(call).connect(gate.gain);
        o.connect(filt()).connect(pulse).connect(gate).connect(new GainNode(ctx, { gain: amp })).connect(level);
        o.start();
      }
      this.levels[key] = level;
    };
    chorus('frogs', [[110, 20, 0.6, 0.35], [140, 24, 0.85, 0.25], [95, 18, 0.45, 0.3]], 'sawtooth', () => new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 700, Q: 2 }));
    chorus('peepers', [[2800, 40, 1.7, 0.08], [3100, 46, 2.3, 0.07], [2500, 36, 1.3, 0.07], [3400, 50, 2.9, 0.05]], 'sine', () => new BiquadFilterNode(ctx, { type: 'highpass', frequency: 1500 }));
  }

  // 音量：mix = { volume, ambient, animals, birds, theme }（0–1）
  setMix(mix) {
    Object.assign(this.mix, mix);
    const now = this.ctx.currentTime;
    for (const g of GROUPS) this.bus[g].gain.setTargetAtTime(this.mix[g], now, 0.1);
    if (this.playing) this.master.gain.setTargetAtTime(this.mix.volume, now, 0.1);
    this.rec?.gain.setTargetAtTime(this.mix.volume, now, 0.1);
  }

  // 錄影用的音軌（只建一次）：跟喇叭分開，所以關掉聲音也錄得到；音量照主音量
  stream() {
    if (!this.dest) { this.rec = new GainNode(this.ctx, { gain: this.mix.volume }); this.dest = new MediaStreamAudioDestinationNode(this.ctx); this.sum.connect(this.rec).connect(this.dest); }
    return this.dest.stream;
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
    if (resync) { this.surf.period = 0; this.done = null; }
    this.scene = scene; this.events = [...sceneSounds(scene), ...placeSounds(scene)];
    const L = soundscape(scene), now = this.ctx.currentTime;
    for (const k in this.levels) this.levels[k].gain.setTargetAtTime(L[k] || 0, now, 0.8);
    this.#syncSurf(L.surf);
  }

  // 事件排程：場景時間 = performance.now 秒 × 速度（和 Stage 畫格用的同一個時鐘）。
  // 每次往前看 0.3 秒，把這段時間裡的事件換算成音訊時鐘排好；done 記到哪裡為止，同一聲不會排兩次
  tick() {
    const S = this.scene;
    if (!S || !this.events?.length || this.ctx.state !== 'running') return;
    const speed = S.cfg?.speed || 1, wall = performance.now() / 1000, off = wall - this.ctx.currentTime, now = wall * speed;
    const from = Math.max(this.done ?? now, now), to = now + 0.3 * speed;
    for (const { e, s } of upcoming(this.events, from, to)) {
      const { pan, gain } = placeOf(e, S.W, S.H);
      play(this.ctx, this.bus[e.group] || this.bus.ambient, this.noise, e.kind, Math.max(this.ctx.currentTime, s / speed - off), gain, pan, e.dur);
    }
    this.done = to;
  }

  set on(v) { this.playing = v; this.master.gain.setTargetAtTime(v ? this.mix.volume : 0, this.ctx.currentTime, 0.3); if (v) this.ctx.resume(); }
}

// 讀這台裝置存的音量（壞掉的 JSON 當沒有），只留認得的鍵、夾在 0–1
export function loadMix(raw) {
  let m = {};
  try { m = JSON.parse(raw) || {}; } catch { /* 用預設 */ }
  return Object.fromEntries(Object.entries(MIX).map(([k, v]) => [k, Number.isFinite(+m[k]) ? Math.min(1, Math.max(0, +m[k])) : v]));
}

export function mountAudio(app) {
  if (app.wallpaper || !window.AudioContext) { const sec = document.getElementById('soundSection'); if (sec) sec.hidden = true; return; } // 桌布不出聲；太舊的瀏覽器沒有 Web Audio
  const btn = document.createElement('button');
  btn.id = 'sound'; btn.className = 'sound';
  document.querySelector('main').append(btn);
  const box = document.getElementById('soundOn'), sliders = [...document.querySelectorAll('[data-mix]')];
  let on = local.get('sound') === '1', S = null, mix = loadMix(local.get('soundMix')); // 上次開著：等使用者點一下頁面再出聲（瀏覽器規定）
  const label = () => { btn.textContent = on ? '🔊' : '🔈'; btn.title = t(on ? '關閉聲音' : '開啟環境音'); btn.setAttribute('aria-pressed', on); box.checked = on; };
  const show = () => { for (const el of sliders) { el.value = mix[el.dataset.mix]; document.querySelector(`[data-mixout="${el.dataset.mix}"]`).textContent = Math.round(mix[el.dataset.mix] * 100) + '%'; } };
  const start = () => {
    if (!S) { S = new Soundscape(); S.setMix(mix); setInterval(() => (on || S.recording) && S.tick(), 100); }
    S.apply(app.stage.scene); S.on = on && !document.hidden;
  };
  // 錄影：回傳 { track, stop }。聲音本來沒在跑（事件沒排、底音沒淡入）就先跑 PREROLL 秒；要在按鈕的 click 裡同步呼叫（瀏覽器才讓聲音啟動）
  app.recordAudio = async () => {
    const fresh = !S || !(on || S.recording);
    start(); S.recording = true; S.ctx.resume();
    const track = S.stream().getAudioTracks()[0];
    if (fresh) await new Promise(r => setTimeout(r, PREROLL * 1000));
    return { track, stop: () => { S.recording = false; } };
  };
  const toggle = v => { on = v; local.set('sound', on ? '1' : '0'); label(); start(); };
  btn.onclick = () => toggle(!on);
  box.onchange = () => toggle(box.checked);
  for (const el of sliders) el.oninput = () => {
    mix[el.dataset.mix] = +el.value; local.set('soundMix', JSON.stringify(mix)); show();
    S?.setMix(mix);
    if (!on && el.dataset.mix === 'volume' && +el.value > 0) toggle(true); // 拉音量 = 想聽
  };
  if (on) addEventListener('pointerdown', () => { if (on) start(); }, { once: true });
  app.addEventListener('scene', () => S?.apply(app.stage.scene));
  document.addEventListener('visibilitychange', () => { if (!S) return; if (document.hidden) S.ctx.suspend(); else if (on) { S.on = true; S.apply(app.stage.scene, true); } });
  addEventListener('langchange', label);
  label(); show();
}
