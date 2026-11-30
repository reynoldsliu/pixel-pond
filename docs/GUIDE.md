# Pixel Pond 開發指引

給接手的 AI 模型與開發者：怎麼想、怎麼做、哪些不能碰。鐵則的短版在 [AGENTS.md](../AGENTS.md)；
每種生物與物件的現實依據在 [BEHAVIOR.md](BEHAVIOR.md)。

---

## 1. 核心概念：場景 = 資料 + 只看時間的畫法

```
cfg（網址 hash 解出來的設定）
  └─ buildScene(cfg, W, H, art) → S（純資料：地形、物件、動物的位置與參數）   ← 慢（100–200 ms），換設定才跑
       └─ renderFrame(S, out, time) → 一張 RGBA 畫格                          ← 快（每格 6–8 ms），只依時間
            └─ sceneSounds(S) → 一個循環裡的事件音效清單                         ← 給 ui/audio.js 排程
```

- **時間**：`renderPond` 先算 `t = wrap(time × cfg.speed) % LOOP`（去掉浮點誤差，`t` 和 `t + 5` 完全一樣）。
  需要比 5 秒長的週期（雲、雪橇、飛越畫面的鳥）用 `time` 與 `S.period` 自己算。
- **週期**：`LOOP = 5` 秒；有天空（`S.hz > 0`，且不是手機桌布）時 `S.period = SKY_LOOP = 60` 秒（雲飄回原位）。
  錄影會錄整數個 `S.period`。
- **每個動作的進度**都寫成 0–1 的 `u`，例如 `u = ((t + off) % LOOP) / LOOP`、`u = (t/LOOP × cycles + ph/TAU) % 1`。
  `phase(t, n) = TAU × n × t / LOOP`，`n` 是整數就保證接得起來。
- **不能做的事**：畫格裡用 `Math.random()`、`Date.now()`、把狀態存到下一格。要「隨機地閃一下」就用 `hash(a, b, seed)`（同輸入同輸出）。

## 2. 池塘場景的管線（[src/scenes/pond/index.js](../src/scenes/pond/index.js)）

### build（順序固定）
`layout → terrain → waterTones → objects → waterDetails → life → birds → marine → weather → nessie → (period) → holiday → halloween → vip`

每一步讀前面的資料、回傳自己的資料，`Object.assign` 進 `S`。重要欄位：

| 欄位 | 意思 |
|---|---|
| `W, H, N` | 畫面寬高、像素數（預設寬 320，`s = W / 320` 是尺度；sprite 放大倍數 `z = max(1, round(s))`） |
| `hz, GH` | 地平線的 y（0 = 沒有天空）、地面高度 |
| `water[i]`, `depth[i]`, `distW[i]`, `distL[i]` | 是不是水、水深、離岸距離（水裡）、離水距離（陸上） |
| `kind[i]` | 地面種類（2 = 草地、1 = 土／沙；0 = 天空等），配合 `rules.js` 的 `groundAt` |
| `path[i]` | 小徑（東西不放在路上） |
| `persp(y)` | 遠近縮放：越下面（越近）越大 |
| `objs` | 站在地上的物件，依 `base`（腳的 y）由遠到近排序；畫的時候後面的先畫 |
| `C`, `RAMP`, `eco`, `habitat`, `sea` | 配色、水的 10 色色階、當地生態、水域（pond / lake / coast / ocean） |

### render：兩個階段
1. **色號階段 `TONE_PASSES`**：水面每個像素只存「色階的第幾色」（`idx`，0 深 → 6 天空色，7–9 是岸邊用色）。
   用 `put(x, y, tone)` 改色號（只在水上有效）。**水面從不混色**：倒影、漣漪、水下的魚影、尾印都是換色號，所以不糊。
2. 色號一次換成顏色。
3. **顏色階段 `PAINT_PASSES`**：用 `pset(x, y, [r,g,b])` 畫不透明的東西。**清單順序就是前後關係**：
   `月亮 → 雲 → 煙火 → 蝙蝠 → 雪橇 → 水線 → 浪 → 池中生物 → 海洋動物 → 水怪 → 地上物件 → 燈飾 → 鳥 → 鬼 → 落葉 → 雪 → 雨 → 霧`。
4. 最後 `applyTone`（色系）套在整張畫上。

新增效果 = 寫一個 `toneXxx(S, ctx)` 或 `paintXxx(S, out, ctx)` 放進對的位置；需要預先算的資料寫 `buildXxx(S)`。

## 3. 亂數：不要換掉別人的畫

- `layout.js` 的 `R = rng(cfg.seed)` 是**共用**的：地形、物件、水面細節、魚、鳥都依序吃它。在中間多呼叫一次 `R()`，後面每樣東西都變。
- 新功能用**自己的**亂數。已經用過的：

  | 模組 | 亂數 |
  |---|---|
  | layout（共用 R）、photo | `rng(cfg.seed)` |
  | vip | `rng(cfg.seed * 13 + 5)` |
  | 金色錦鯉（life） | `rng(cfg.seed * 17 + 3)` |
  | marine | `rng(cfg.seed * 23 + 11)` |
  | holiday | `rng(cfg.seed * 31 + 7)` |
  | halloween | `rng(cfg.seed * 37 + 13)` |
  | weather | `rng(cfg.seed * 41 + 3)` |
  | nessie | `rng(cfg.seed * 59 + 17)` |

  新的挑沒用過的質數組合。
- 「每隻不一樣，但不想多吃亂數」時，用位置算：`hash(x, y, 某個數字)`（例：鯨魚會不會拍尾、尾鰭腹面黑斑的多寡、哪隻鴨子會倒栽蔥）。
- 開關一個選項（主題、地標）時，其他東西**一個像素都不該變**（測試裡有逐像素比對）。

## 4. 座標與視角

- 畫面是**斜俯視約 30°**：地面上「往遠、往近」在畫面上是上下，距離壓扁成一半（`motion.js` 的 `PERSP = 0.5`）。
- 地面座標 → 畫面：`project(gx, gy, ang)`（`gx` 沿前進方向、`gy` 往側邊、`ang` 地面上的方向角）。高度直接減 y。
- 側面畫的動物（鴨、鯨、海豚、鳥）方向限制在離水平 30–60° 以內（`heading(R, lim)`），不然會變成正對鏡頭走。
- 遠近：`persp(y)` 決定大小；聲音也照 y 決定遠近音量。

## 5. 出現在哪裡：放置規則

- **出現條件集中在 [rules.js](../src/scenes/pond/rules.js)**：每種地上物件一列 `habitats`（水域）、`ground`（草地／泥土／沙灘／雪地）、
  `noClimate`（柯本 B 乾燥、E 寒帶）、`noSnow`。`sceneOk(item, S)` 不合就整個不放；`groundOk(item, S, i)` 不合就換位置。
- **根一定在地面**：`objects.js` 的 `rooted()` 擋掉水上、天空、畫面外（畫框大樹例外）。
- **不被前面的樹擋住**：`behindTree(objs, x, y, half)`。
- **彼此分開**：每個模組用 `taken` 清單保持距離；地標之間也互相避開。
- **會移動的**：整條路線都要合法，用 `pathOk(orbitPts(...) / linePts(...), ok)` 檢查，不合就換位置或換方向
  （海洋動物整圈離岸 ≥ 16 px，鯨魚 ≥ 24 px；鴨子整段在水深 ≥ 3s 的水裡；地上走的不下水；涉水的留在淺水）。
- **物種照當地生態**：[ecology.js](../src/core/ecology.js) 的物種表（生物地理區 × 柯本氣候 × 水域 × 季節），UI 可再用 GBIF 觀察紀錄確認。
  不要在程式裡寫死「這裡有某種動物」，加進物種表。

## 6. 移動：[motion.js](../src/scenes/pond/motion.js)

| 工具 | 用途 |
|---|---|
| `heading(R, lim)` | 隨機方向；`lim` < 90 時離水平最多 lim 度，並隨機左右 |
| `project(gx, gy, ang)` | 地面位移 → 畫面位移 |
| `travel(u, stops)` | 時間扭曲：`stops` 時段停在原地做自己的事（鯨魚拱背舉尾、鴨子倒栽蔥、麋鹿吃草），其他時段平均分配移動。回傳 0–1 |
| `orbit / pingpong` | 繞橢圓一圈／走過去再走回來（兩端減速轉身），都接得起來 |
| `faceOf(ang, back)` | 依移動方向決定面向（sprite 左右翻） |
| `pathOk / orbitPts / linePts` | 路線取樣檢查 |

- 地上的物件要走動：在物件上掛 `o.move(t) → { dx, dy, flip }`，`paintObjects` 會平移、以腳下為軸左右翻，並畫**跟著走的影子**
  （這種物件不要進 `castShadows` 的靜態影子）。
- **哪些會動**：依現實判斷。會走、會游、會飛的都動（任何方向，含斜向）；**原地做事時停下**（`travel` 的 stops），
  做事能邊走邊做的就一起做（鳥邊走邊啄）。**不會動的**：樹、石頭、地標、南瓜、禮物；原地表演的：聖誕老人揮手、荷葉上的青蛙、停著的翠鳥。
- 迴圈要接得起來：去程與回程一樣長，或在看不到的時候（潛到深處）回到起點。

### 每一輪不一樣（行為的隨機性）
現實的動物不會每 5 秒做一模一樣的事。有天空的場景一個完整週期是 60 秒 = **12 輪**（`rounds(S)`），每隻動物每一輪各自抽：
- **做哪種行為**：`pickW(h, { 行為: 權重 })`，權重照現實的頻率（鯨魚淺潛換氣 4 > 舉尾深潛 3 > 拍尾 0.3–2.5；蒼鷺涉水 3 : 啄魚 2；翠鳥停著 3 : 俯衝 2…）
- **往哪邊**：左右鏡像（`dir` 反過來）、遠近鏡像（`ang` → `-ang`）
- **走多遠**：距離乘 0.6–1.3 倍
- **出不出聲**：鳥這一輪安靜、鴨子叫幾聲、青蛙這輪叫不叫

做法：建場景時 `o.plan = planRounds(S, id, make, ok, base)`，用 `hash` 抽（不吃共用亂數），`ok(v)` 檢查這輪的路線（不下水、不上岸、啄魚面向水…），
抽 4 次都不合理就用 base。**第 0 輪永遠是 base**（原本的樣子）。畫的時候 `live(o, S, ctx.T, off)` 把這一輪的參數蓋上去；
`off` 是這隻自己循環的時間偏移，**輪的分界要落在這隻循環的 u = 0**（不然會做到一半換行為）。
規則：每種行為頭尾（u = 0、1）的位置與姿勢要一樣（回到起點、或在看不見的深處），輪與輪之間才接得起來；
繞圈的動物換大小時固定 u = 0 那一點（海豚）。聲音用 `cueAt(S, r, 秒, off)` 一輪一輪地排，跟這輪抽到的行為一致。
沒有天空或手機桌布只有 1 輪：只會有 base，變化來自每隻不同。

## 7. 美術：寫實但保留像素風

- **光**：左上受光；暗部偏藍綠、亮部偏暖。物件吃所在位置的光（樹蔭裡整個壓暗偏冷，`objects.js` 的 `add`）。環境亮度 `envK(C)`。
- **色階**：材質用 `ramp7(base)` 的 7 階、`pick7(P, l)` 依亮度挑一階；`shade(c, k)` 明暗、`mix(a, b, f)` 混色。
- **不描純黑外框**；需要和背景分開時用暗一階的同色系（鯨魚出水的部分描一圈半透明暗邊）。
- **Sprite**：小東西用字串陣列 + 調色盤字母（`DUCK`、`F` 鳥類畫格）；中型用 `builder()` 逐點畫、`frames()` 做成同尺寸多格，
  `placeFrames(list, frameFn, [x, base], k, props)` 放進 `objs`。
- **要旋轉 sprite**：逐格**反算回原圖取色**（海豚躍出），不要用錯切（shear），錯切會把身體拉成斜棍子。
- **姿勢複雜的大動物**：做成簡化 3D（鯨魚：彎曲的脊椎 + 每節橢圓截面 + 尾鰭平面，依關鍵姿勢表內插，投影到同一個斜俯視角度，
  依遠近排序畫像素）。比例、透視、轉身全部自然正確，比手畫每一格可靠。見 [whale.js](../src/scenes/pond/whale.js)。
- **水花、噴氣、雨**：半透明（`blend`）的點，數量少、時間短；入水乾淨的動物（海豚、鯨魚滑入）水花要小。
- **大小照現實比例**，再整體放大到看得清楚（尾鰭展幅 = 鯨身長 1/3、鴨子比蒼鷺小很多）。

## 8. 寫實化的流程（做任何生物或物件都照這個）

1. **研究**：查行為、比例、顏色、動作的分段與節奏（紀錄片描述、NOAA／Audubon／All About Birds 等可信來源、研究資料、照片）。
   記下 3–6 個「一看就認得出來」的特徵（例：座頭鯨的矮胖噴氣、拱背、白底黑邊的尾鰭腹面）。
2. **寫成資料**：把動作拆成時段或關鍵姿勢表（`[u, 參數…]`），放在檔案上方，附中文註解說明對應的現實行為。
3. **實作**：用現有工具（motion、builder、placeFrames、project、hash）。
4. **逐格看**：`node tools/frames.js` 輸出關鍵時間點，和參考資料比對；不像就回到 2。
5. **加檢查**：test.js 裡驗證「關鍵時刻的姿勢」「循環接得起來」「出現位置合法」。
6. **寫進 [BEHAVIOR.md](BEHAVIOR.md)**：現實怎樣、我們怎麼簡化、限制、來源。

## 9. 主題、天氣、色系、VIP

- **場景主題**（`cfg.palette` 與各顏色）：`PALETTES`。**色系**（`cfg.tone`）：`TONES`，最後一道調色，所有場景類型都有效。
- **節日主題**（`cfg.theme`）：`THEMES`：`snow`、`xmas`、`fireworks`（VIP）、`halloween`；`palette` 欄位 = 選主題時順便換的配色。
- **天氣**（`cfg.weather` 或即時的 `cfg.wxLive`）：晴、多雲、雨、霧；在 build 一開始改配色（不寫回網址）。
- **地標**（`cfg.props` 字母）：`PROPS` 一列一個；`vip: 1` 只有 VIP 看得到。
- **隱藏事件**：機率 `cfg.rare`（%，VIP 可調、只存在本機、不進網址）；各事件自己換算（尼斯湖水怪取三次方更稀有）。
- **VIP**：Firestore `users/{uid}.vip`；金色錦鯉 `cfg.gold`；`NOT_IN_URL` 裡的值不寫進網址。

## 10. 聲音（[src/audio/](../src/audio/)、[src/ui/audio.js](../src/ui/audio.js)）

- 全部**即時合成**（Web Audio：雜訊 + 濾波器 + 振盪器），沒有音檔、沒有授權問題。
- **預設靜音**（瀏覽器規定要使用者先點一下）；開關存在這台裝置（`local 'sound'`），不寫進網址；**桌布模式不出聲**；分頁看不見時暫停。
- **第一階段：環境底音**。`soundscape(S)` 回傳各層音量（水、海浪、風、雨）；海浪的起伏對準畫面上的浪（`CRASH`）。
- **第二階段：事件音效**。**畫動作的模組自己宣告聲音**，時間用跟畫面同一組數字：
  `xxxSounds(S) → [{ at, every, kind, vol, x, y, dur? }]`：場景時間 ≡ `at` (mod `every`) 時發聲。
  彙整在 `pond/index.js` 的 `SOUND_PASSES`，`sceneSounds(S)` 對外。`ui/audio.js` 每 0.1 秒往前看 0.3 秒，換算成音訊時鐘排好
  （場景時間 = `performance.now()` 秒 × `speed`，跟 Stage 畫格同一個時鐘）。`placeOf` 依 x 決定左右聲道、依 y 決定遠近音量。
- **音量分組**：每個事件帶 `group`（`SOUND_PASSES` 裡一起標）：`ambient` 環境、`animals` 動物、`birds` 鳥、`theme` 節日與營火。
  `ui/audio.js` 每組一條 GainNode 匯流排接到主音量；面板「聲音」區（index.html 的 `#soundSection`）調主音量與四組，存在 `local 'soundMix'`，不寫進網址。
- **主題與天色**：萬聖節（蝙蝠吱吱、鬼魂嗚嗚）、聖誕（雪橇鈴鐺跟著雪橇移動、聖誕老人呵呵呵）、煙火；夜晚與黃昏的陸地有蟲鳴（看天空顏色判斷，
  因為即時同步的天色沒有配色名稱），下雨、下雪、海洋沒有；雪地主題整體安靜一點。
- **加一種聲音**：在 [voices.js](../src/audio/voices.js) 的 `VOICES` 加一個合成函式（照真的聲音的形狀：起音、衰減、音高走向、頻帶），
  在畫那個動作的模組的 `xxxSounds` 加一筆 cue。測試會檢查每個 `kind` 都有聲音。
- **第三階段：錄影帶聲音**。混音總和（`sum`）多接一路 → 錄音音量 → `MediaStreamAudioDestinationNode`（`Soundscape.stream()`），
  跟喇叭分開，所以靜音時也錄得到。錄影面板不 import 聲音模組，而是呼叫 `app.recordAudio()` 拿 `{ track, stop }`，加進畫布的
  `captureStream`；格式用 `videoTypes(true)`（Safari mp4 + AAC、Chrome／Firefox webm + Opus）。聲音本來沒在跑時先跑 `PREROLL`
  （2.5 秒），讓底音淡入、循環前一刻的事件聲尾巴排好，影片接回開頭時聽起來一樣。`recordAudio` 要在點擊裡、第一個 `await` 之前呼叫，
  瀏覽器才讓聲音啟動。勾選「影片含聲音」存在 `local 'recAudio'`。
- **第四階段：依地點換聲音**。`whereOf(S)` 從 `S.eco`（柯本氣候 `kp`／`group`、生物地理區 `realm`、季節、當地蛙類與樹）
  和天色（夜晚／黃昏／白天）整理出地點條件；`soundscape(S)` 決定看不到的底音層：蟋蟀、蟬（熱帶全年或夏季炎熱的 Cfa／Cwa／Csa…）、
  溫帶蛙群、熱帶樹蛙，寒帶與乾燥氣候風大；`placeSounds(S)` 排看不到的事件：海岸白天遠處的海鷗、溫帶有樹的夜晚有貓頭鷹
  （歐亞灰林鴞、美洲大角鴞，叫法不同）。這些都歸在 `ambient` 組，位置放在遠處（畫面上方）。
  新增一種地點聲音：條件寫進 `whereOf`／`soundscape`／`placeSounds`，合成寫進 `ui/audio.js`（持續的層）或 `voices.js`（事件），
  test.js 的 `place sounds ok` 加一個地點的檢查，BEHAVIOR.md 記下現實依據。
- **後續**：城市遠方的車聲、季節性的鳥類黎明合唱、依物種換蛙叫與鳥叫。

## 11. UI

- `main.js` 的 `App`：`cfg`、`apply()`（驗證 → 寫網址 → 重建）、事件 `config`／`scene`／`photo`／`vip`。
- 每個面板 `src/ui/panels/xxx.js` 一個 `mountXxx(app)`，互不 import。
- 本機儲存一律用 `local.get/set`（無痕模式不會壞）。
- 桌布模式（網址帶 `wp=1`）：沒有面板、填滿螢幕、不出聲。

## 12. 測試與驗證

- `npm test`：分段印出 `ok`、`vip ok`、`marine ok`、`whale ok`、`sound events ok`…；任何 assert 失敗就停。
- **畫面快照**（`render snapshots changed`）：4 組設定 × 7 個時間點的 hash。重構時應該不變；刻意改了畫面就用
  `UPDATE_SNAPSHOTS=1 node test.js` 印出新值，**先用 frames 工具確認新畫面是對的**，再貼回 `want`。
- **無縫檢查**：有天空的場景要比 `t` 與 `t + SKY_LOOP`（雲 60 秒才回原位），沒天空的比 `t + LOOP`。
- **瀏覽器**：`npm run dev` 後打開；模組被快取時，先 `fetch(檔案, { cache: 'reload' })` 再重新整理。
  聲音可以用 `OfflineAudioContext` 離線算出來量音量（`Soundscape` 可傳入 ctx；`play()` 可直接排）。

## 13. 常見工作的步驟

**加一種動物**
1. 研究（第 8 節），在 `ecology.js` 加物種（哪裡、什麼氣候、什麼水域、季節）。
2. 在對應模組（水上 `life.js`、鳥 `birds.js`、海洋 `marine.js`）加 build（用自己的亂數或接在最後）與 tone／paint。
3. 動作用 `u` 與時段表；移動用 `motion.js`；路線 `pathOk`。
4. 聲音：在同一個模組的 `xxxSounds` 加 cue。
5. frames 工具逐格看；test.js 加檢查；BEHAVIOR.md 記錄。

**加一個地上的地標**
1. `config.js` 的 `PROPS` 加一列（字母、標籤、要不要 VIP）。
2. `rules.js` 加出現條件；`sprites/library.js` 加產生器（或 `FEATURES`）。
3. 放置：`rooted`、`behindTree`、`taken`；影子 `castShadows`；會動就 `frames` 或 `o.move`。
4. i18n 加英文標籤。

**加一個節日主題**：`THEMES` 加一列 → 新模組 `buildXxx`（自己的亂數）＋ paint passes → `index.js` 接上 → 選單與 i18n → 關鍵字（`prompt.js`）。

**加一個色系**：`TONES` 加一列即可。

## 14. 交差前檢查清單

- [ ] `npm test` 全過；快照有變的話確認過是刻意的
- [ ] 會動的東西用 frames 工具看過關鍵時刻；循環接得起來
- [ ] 新東西只出現在合理的地方（水域、地面、氣候、季節）；路線整條合法
- [ ] 沒有改到共用亂數的順序（開關新功能時舊畫面逐像素不變）
- [ ] 新字串都有英文；新設定有 `DEFAULTS`／`RANGES`／`sanitize`
- [ ] 瀏覽器開過、主控台沒有錯誤（改了 UI 或聲音時）
- [ ] BEHAVIOR.md、本文件、README 的架構段落有需要就更新
- [ ] 回覆附上中文摘要與 commit 訊息；不要自己 commit

## 15. 踩過的坑

- **輪的分界沒對準這隻的循環起點** → 行為做到一半換掉；`roundOf` 一定要帶這隻的 `off`。
- **鏡像或拉長路線沒有重新檢查** → 鴨子划上岸、麻雀跳進水裡、蒼鷺朝岸上啄魚；每輪的變化都要過 `ok`。

- **在共用 R 中間插一個 `R()`** → 整張畫換掉、快照全變。
- **無縫測試用 `t + LOOP` 卻有天空** → 雲沒回原位，誤判失敗。
- **鯨魚繞橢圓游** → 橢圓兩端會正對鏡頭；改成側面直線來回、在深處看不見時回到起點。
- **弓背曲率符號反了** → 畫成 U 形而不是 ∩；用「最高點在身上哪裡」當參數最直覺。
- **尾鰭正側面看只是一條線** → 讓鯨魚在舉尾時順勢轉身成 3/4 側面（賞鯨船常見的角度），同時看得到腹面花紋。
- **sprite 用錯切模擬旋轉** → 變形成斜棍子；改逐格反算。
- **蒼鷺往回走時提前轉身** → 啄魚時面向岸上；開始往回走才轉身。
- **滑翔的鳥用 `S.hz ? SKY_LOOP : LOOP`** → 手機桌布（有天空但週期 5 秒）接不起來；一律用 `S.period`。
- **瀏覽器拿到舊模組**（加了新的 export 卻說找不到）→ 用 `cache: 'reload'` 重抓再重新整理。
- **地上的東西放在遠山後面露出的天空上** → 一律經過 `rooted()`／`groundOk()`。
