// Firebase 專案設定（Firebase 主控台 → 專案設定 → 你的應用程式 → SDK 設定，選「Config」）。
// 這些值本來就會出現在網頁原始碼裡，不是密碼；真正的保護是 firestore.rules 裡的安全規則。
// 改回 null = 不啟用登入，網站照舊只存在本機。
export const firebaseConfig = {
  apiKey: 'AIzaSyDuvE8RN-MCum08CJbE_20Pao6Z8-Tkr5M',
  authDomain: 'pixel-pond-2b530.firebaseapp.com',
  projectId: 'pixel-pond-2b530',
  storageBucket: 'pixel-pond-2b530.firebasestorage.app',
  messagingSenderId: '859207990661',
  appId: '1:859207990661:web:4f984fa4a79b276a1158ec',
};
