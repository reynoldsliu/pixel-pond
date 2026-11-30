// 事件音效的聲音：全部用振盪器與雜訊即時合成（沒有音檔、沒有授權問題）。只用 Web Audio，不碰 DOM。
// 每種聲音照真的聲音的「形狀」做：水花 = 一下寬頻雜訊很快衰減；噴氣 = 帶通雜訊由高往低滑；
// 鳥叫 = 音高滑動的短音；蛙鳴 = 低沉的鋸齒波被快速開關（一串脈衝）；煙火 = 低頻轟 + 劈哩啪啦。
// play(ctx, dest, noise, kind, when, gain, pan, dur)：noise = { white, brown } 兩段循環雜訊

const N = (ctx, buf, when, dur) => { const s = new AudioBufferSourceNode(ctx, { buffer: buf }); s.start(when, Math.random() * (buf.duration - dur - 0.1)); s.stop(when + dur); return s; };
const O = (ctx, type, f0, f1, when, dur) => {
  const o = new OscillatorNode(ctx, { type, frequency: f0 });
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, when + dur);
  o.start(when); o.stop(when + dur + 0.05); return o;
};
const F = (ctx, type, frequency, Q = 1) => new BiquadFilterNode(ctx, { type, frequency, Q });
// 包絡：a 秒升到 peak，再 d 秒指數衰減
function env(ctx, when, peak, a, d) {
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + a); g.gain.exponentialRampToValueAtTime(0.0001, when + a + d);
  return g;
}
const chain = (...nodes) => nodes.reduce((a, b) => a.connect(b));

const VOICES = {
  // 水花：中高頻的嘩 + 低沉的撲
  splash(c, out, z, w, g) {
    chain(N(c, z.white, w, 0.5), F(c, 'bandpass', 1800, 0.7), env(c, w, g, 0.004, 0.35), out);
    chain(N(c, z.brown, w, 0.6), F(c, 'lowpass', 400), env(c, w, g * 0.8, 0.01, 0.4), out);
  },
  // 鯨魚拍尾：轟的一聲（低頻）+ 炸開的水 + 水落回來的沙沙
  slam(c, out, z, w, g) {
    chain(N(c, z.brown, w, 1.6), F(c, 'lowpass', 260), env(c, w, g, 0.005, 1.2), out);
    chain(N(c, z.white, w, 1.2), F(c, 'bandpass', 1400, 0.6), env(c, w, g * 0.7, 0.005, 0.7), out);
    chain(N(c, z.white, w + 0.25, 1.6), F(c, 'highpass', 2200), env(c, w + 0.25, g * 0.35, 0.2, 1.1), out);
  },
  // 鯨魚噴氣：一大口「噗——」，帶通雜訊由高往低滑、尾巴拖長
  blow(c, out, z, w, g) {
    const f = F(c, 'bandpass', 1100, 0.6); f.frequency.exponentialRampToValueAtTime(380, w + 1.2);
    chain(N(c, z.white, w, 1.6), f, env(c, w, g, 0.06, 1.2), out);
    chain(N(c, z.brown, w, 0.8), F(c, 'lowpass', 300), env(c, w, g * 0.6, 0.03, 0.5), out);
  },
  // 海豚換氣：短促的「噗」
  puff(c, out, z, w, g) { chain(N(c, z.white, w, 0.3), F(c, 'bandpass', 1500, 0.8), env(c, w, g, 0.005, 0.16), out); },
  // 尾鰭上的水嘩啦流下：細碎的高頻水聲，慢慢收掉
  cascade(c, out, z, w, g) { chain(N(c, z.white, w, 1.9), F(c, 'highpass', 1600), F(c, 'lowpass', 6000), env(c, w, g * 0.5, 0.25, 1.5), out); },
  // 滑進水裡：很輕的一聲悶響
  slip(c, out, z, w, g) { chain(N(c, z.brown, w, 0.7), F(c, 'lowpass', 600), env(c, w, g * 0.6, 0.05, 0.5), out); },
  // 撲通：音高很快往下掉的一聲 + 一點水
  plop(c, out, z, w, g) {
    chain(O(c, 'sine', 750, 180, w, 0.09), env(c, w, g, 0.003, 0.12), out);
    chain(N(c, z.white, w, 0.25), F(c, 'bandpass', 2200, 1), env(c, w, g * 0.3, 0.003, 0.12), out);
  },
  // 滴：細小、高一點
  plip(c, out, z, w, g) { chain(O(c, 'sine', 1500, 650, w, 0.05), env(c, w, g, 0.002, 0.07), out); },
  step(c, out, z, w, g) { chain(N(c, z.white, w, 0.2), F(c, 'bandpass', 1200, 1.2), env(c, w, g, 0.01, 0.1), out); },
  // 母鴨「嘎」：鋸齒波經過一個鼻音的共振（帶通），音高稍降
  quack(c, out, z, w, g) { chain(O(c, 'sawtooth', 300, 230, w, 0.16), F(c, 'bandpass', 1100, 2.5), env(c, w, g * 1.6, 0.01, 0.15), out); },
  rasp(c, out, z, w, g) { chain(O(c, 'sawtooth', 190, 170, w, 0.2), F(c, 'bandpass', 900, 1.5), env(c, w, g * 1.4, 0.02, 0.18), out); },
  // 蛙鳴：低沉的鋸齒波被 28 Hz 快速開關（一串脈衝 → 「呱」的顆粒感）
  croak(c, out, z, w, g) {
    const am = new GainNode(c, { gain: 0.5 }), lfo = O(c, 'square', 28, 28, w, 0.22);
    chain(lfo, new GainNode(c, { gain: 0.5 }), am.gain);
    chain(O(c, 'sawtooth', 115, 100, w, 0.22), F(c, 'lowpass', 700), am, env(c, w, g * 1.5, 0.015, 0.2), out);
  },
  // 麻雀：很短、往上滑的啾
  chirp(c, out, z, w, g) { chain(O(c, 'sine', 3600, 5200, w, 0.06), env(c, w, g * 0.8, 0.003, 0.06), out); },
  peep(c, out, z, w, g) { chain(O(c, 'sine', 3200, 3000, w, 0.05), env(c, w, g * 0.7, 0.003, 0.05), out); },
  // 烏鴉「嘎」：粗啞（鋸齒波 + 雜訊）
  caw(c, out, z, w, g) {
    chain(O(c, 'sawtooth', 520, 430, w, 0.3), F(c, 'bandpass', 1300, 1.4), env(c, w, g * 1.5, 0.02, 0.28), out);
    chain(N(c, z.white, w, 0.35), F(c, 'bandpass', 1500, 2), env(c, w, g * 0.3, 0.02, 0.25), out);
  },
  // 鷗：拉長往下滑的「喵——」
  gull(c, out, z, w, g) { chain(O(c, 'sawtooth', 1150, 720, w, 0.45), F(c, 'bandpass', 1500, 2), env(c, w, g * 1.4, 0.04, 0.42), out); },
  // 猛禽：高空沙啞的長鳴（kee-eeer），有一點顫音
  hawk(c, out, z, w, g) {
    const o = O(c, 'sawtooth', 2700, 1700, w, 0.8), vib = O(c, 'sine', 18, 18, w, 0.8);
    chain(vib, new GainNode(c, { gain: 60 }), o.frequency);
    chain(o, F(c, 'bandpass', 2400, 3), env(c, w, g * 1.4, 0.05, 0.75), out);
  },
  // 營火：一聲短促的劈啪
  crackle(c, out, z, w, g) { chain(N(c, z.white, w, 0.05), F(c, 'highpass', 1800), env(c, w, g, 0.001, 0.025), out); },
  // 煙火升空：咻——（音高往上）
  launch(c, out, z, w, g, dur = 0.7) { chain(O(c, 'sine', 900, 2300, w, dur), env(c, w, g * 0.6, dur * 0.3, dur * 0.7), out); },
  // 煙火炸開：低頻的砰 + 之後一串劈哩啪啦
  boom(c, out, z, w, g) {
    chain(N(c, z.brown, w, 1.8), F(c, 'lowpass', 180), env(c, w, g, 0.004, 1.4), out);
    chain(O(c, 'sine', 70, 35, w, 0.6), env(c, w, g * 0.8, 0.004, 0.6), out);
    for (let k = 0; k < 10; k++) { const t = w + 0.25 + Math.random() * 0.9; chain(N(c, z.white, t, 0.04), F(c, 'highpass', 2500), env(c, t, g * 0.25, 0.001, 0.03), out); }
  },
  // 貓頭鷹「呼——」：柔和的低音（正弦 + 一點氣音），尾巴往下掉；dur 決定長短
  hoot(c, out, z, w, g, dur = 0.4) {
    chain(O(c, 'sine', 430, 360, w, dur), F(c, 'lowpass', 900), env(c, w, g * 1.4, Math.min(0.08, dur * 0.3), dur), out);
    chain(N(c, z.brown, w, dur + 0.2), F(c, 'bandpass', 420, 3), env(c, w, g * 0.25, 0.05, dur), out);
  },
  // 蝙蝠：人聽得到的社交叫聲，很短、很高的「吱」（回聲定位大多是超音波，聽不到）
  squeak(c, out, z, w, g) { chain(O(c, 'sine', 7200, 6000, w, 0.03), env(c, w, g, 0.002, 0.03), out); },
  // 鬼：「嗚——」低沉的正弦慢慢滑上去再滑下來，帶顫音（卡通裡的鬼叫，不嚇人）
  moan(c, out, z, w, g, dur = 1.6) {
    const o = new OscillatorNode(c, { type: 'triangle', frequency: 260 }), vib = O(c, 'sine', 5, 5, w, dur);
    o.frequency.setValueAtTime(260, w); o.frequency.linearRampToValueAtTime(390, w + dur * 0.45); o.frequency.linearRampToValueAtTime(220, w + dur);
    chain(vib, new GainNode(c, { gain: 9 }), o.frequency);
    o.start(w); o.stop(w + dur + 0.05);
    chain(o, F(c, 'lowpass', 1200), env(c, w, g * 0.9, dur * 0.3, dur * 0.7), out);
  },
  // 雪橇鈴鐺：幾個不成整數倍的高頻泛音（金屬聲），很快衰減；每次隨機挑一組音高，一串聽起來像叮叮噹噹
  jingle(c, out, z, w, g) {
    const f0 = 2400 + Math.random() * 900;
    for (const [m, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) chain(O(c, 'sine', f0 * m, f0 * m, w, 0.25), env(c, w, g * a * 0.5, 0.002, 0.22), out);
    chain(N(c, z.white, w, 0.06), F(c, 'highpass', 5000), env(c, w, g * 0.3, 0.001, 0.04), out);
  },
  // 聖誕老人「呵」：低沉的聲帶振動（鋸齒波）經過「o」的兩個共振峰，音高往下掉
  ho(c, out, z, w, g) {
    const o = O(c, 'sawtooth', 130, 95, w, 0.28);
    for (const [f, q, a] of [[480, 6, 1], [850, 8, 0.5]]) chain(o, F(c, 'bandpass', f, q), env(c, w, g * a * 2.2, 0.03, 0.26), out);
    chain(N(c, z.white, w, 0.08), F(c, 'bandpass', 1200, 1), env(c, w, g * 0.3, 0.005, 0.06), out); // 開頭的「h」氣音
  },
};
export const KINDS = Object.keys(VOICES);

export function play(ctx, dest, noise, kind, when, gain, pan, dur) {
  const v = VOICES[kind];
  if (!v || gain <= 0) return;
  const p = new StereoPannerNode(ctx, { pan });
  p.connect(dest);
  v(ctx, p, noise, when, gain, dur);
}
