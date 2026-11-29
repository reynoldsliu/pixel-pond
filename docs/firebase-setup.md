# Google 登入同步：Firebase 設定步驟

程式已經寫好；只要完成下面的設定、把設定值貼進 `src/firebase-config.js`，「我的作品」區塊就會出現「用 Google 登入同步」。
`src/firebase-config.js` 保持 `null` 時，網站完全不載入 Firebase，行為和以前一樣。

## 1. 建立 Firebase 專案
1. 打開 <https://console.firebase.google.com>，用你的 Google 帳號登入。
2. 「建立專案」→ 名稱填 `pixel-pond`（隨意）→ Google Analytics 可以關掉 → 建立。

## 2. 新增網頁應用程式，拿到設定值
1. 專案總覽頁按 `</>`（網頁）圖示。
2. 暱稱填 `pixel-pond-web`；**不用**勾 Firebase Hosting（我們用 GitHub Pages）。
3. 畫面會出現一段 `const firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ..., ... }`，整段複製下來。
   - 這些值本來就會出現在網頁原始碼裡，不是密碼，可以放進 repo。真正保護資料的是第 6 步的安全規則。

## 3. 貼進程式
打開 `src/firebase-config.js`，把 `null` 換成剛剛複製的物件：

```js
export const firebaseConfig = {
  apiKey: '…',
  authDomain: 'pixel-pond-xxxx.firebaseapp.com',
  projectId: 'pixel-pond-xxxx',
  storageBucket: '…',
  messagingSenderId: '…',
  appId: '…',
};
```

## 4. 開啟 Google 登入
1. 左側「建構（Build）」→「Authentication」→「開始使用」。
2. 「登入方式（Sign-in method）」→ 選「Google」→ 打開「啟用」→ 選一個「專案支援電子郵件」→ 儲存。
3. 「設定（Settings）」→「授權網域（Authorized domains）」→「新增網域」→ 填 `reynoldsliu.github.io`。
   - `localhost` 預設就在清單裡，本機測試不用另外加。

## 5. 建立 Firestore 資料庫
1. 左側「建構」→「Firestore Database」→「建立資料庫」。
2. 位置選 `asia-east1`（台灣），建立後不能改。
3. 選「以正式版模式啟動（production mode）」：預設全部拒絕，下一步再開放。

## 6. 貼上安全規則
1. Firestore Database →「規則（Rules）」分頁。
2. 把 repo 裡 `firestore.rules` 的內容整段貼上，取代原本的內容 →「發布（Publish）」。
   - 規則內容：每個人只能讀寫自己的資料，而且只能存規定的欄位與大小（名稱 ≤ 40 字、設定 ≤ 4000 字、縮圖 ≤ 200 KB）。

## 7. 本機測試
```bash
npm run dev
```
1. 打開 <http://localhost:5173>，「我的作品」區塊應該出現「用 Google 登入同步」。
2. 登入 → 按「💾 存成作品」→ 縮圖下方出現 ☁️ 表示已上傳。
3. 回到 Firebase 主控台 → Firestore Database →「資料」，應該看到 `users/<你的帳號編號>/works/…`。
4. 用另一個瀏覽器或另一台裝置登入同一個帳號，作品應該會出現。

## 8. 上線
commit、push 之後，在 <https://reynoldsliu.github.io/pixel-pond/> 再測一次登入。

## 選做：加強保護
- **限制 API 金鑰的使用網域**：Google Cloud 主控台 →「API 和服務」→「憑證」→ 點 Firebase 自動建立的「Browser key」→「網站限制」加上 `https://reynoldsliu.github.io/*` 與 `http://localhost:5173/*`。
- **登入畫面的名稱與隱私權政策**：Google Cloud 主控台 →「Google Auth Platform」→「品牌（Branding）」填 App 名稱、支援信箱、首頁與隱私權政策網址。公開給大家用之前建議補上隱私權政策頁。

## 手機登入：登入頁放在自己的網域
手機瀏覽器會把不同網域的暫存資料隔開，登入頁放在 `firebaseapp.com` 時會出現「missing initial state」。
所以 `authDomain` 設成 `reynoldsliu.github.io`，登入頁檔案放在個人網站 repo（`reynoldsliu.github.io`）的 `__/auth/`：
- `handler`、`handler.js`、`experiments.js`、`iframe`、`iframe.js`：從 `https://pixel-pond-2b530.firebaseapp.com/__/auth/<檔名>` 原樣下載。
  `handler`、`iframe` 要存成 `handler.html`、`iframe.html`：沒副檔名時 GitHub Pages 會當成下載檔，Safari 會直接下載而不是打開。
- `__/firebase/init.json`：手寫，內容同 `src/firebase-config.js`。
- 根目錄要有空的 `.nojekyll`，GitHub Pages 才會提供 `_` 開頭的資料夾。
- Google Cloud → 憑證 → OAuth 2.0 用戶端（Web client）→ 已授權的重新導向 URI 要有 `https://reynoldsliu.github.io/__/auth/handler`。
- Firebase SDK 升級大版本時，重新下載上面 5 個檔案。

## 已知限制
- **照片不同步**：只同步作品的設定與縮圖；照片仍只在原本的裝置（雲端存照片是第三階段）。
- **LINE、FB、IG 內建瀏覽器不能用 Google 登入**：Google 會擋，網頁會提示先「用瀏覽器開啟」。
- **離線時**：存作品照樣存在本機，下次登入或重新整理時才上傳；離線時刪除的作品，下次同步可能會從雲端回來。
