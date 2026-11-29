// 雲端同步（第二階段）：Google 登入 + Firestore。只同步「我的作品」的設定與縮圖、介面語言；照片仍只在本機。
// Firebase SDK 從 CDN 動態載入：沒填 firebase-config.js 就完全不載，網站照舊。
//   users/{uid}            { lang, vip? }（vip 由管理者在主控台設定）
//   users/{uid}/works/{id} { name, query, thumb, hasPhoto, at }
// 誰能讀寫什麼由 firestore.rules 決定（只能碰自己的資料），前端只負責顯示。
import { firebaseConfig } from '../firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';
export const enabled = !!firebaseConfig;

let fb = null; // { auth, db, A: auth 模組, F: firestore 模組 }
async function load() {
  if (fb) return fb;
  const [{ initializeApp }, A, F] = await Promise.all(['firebase-app', 'firebase-auth', 'firebase-firestore'].map(m => import(SDK + m + '.js')));
  const app = initializeApp(firebaseConfig);
  fb = { auth: A.getAuth(app), db: F.getFirestore(app), A, F };
  return fb;
}

// 登入狀態變化：cb(user | null)。user = { uid, name, email, photo }
export async function watch(cb) {
  if (!enabled) return;
  const { auth, A } = await load();
  A.onAuthStateChanged(auth, u => cb(u && { uid: u.uid, name: u.displayName || u.email, email: u.email, photo: u.photoURL }));
}

// 用彈出視窗登入（手機瀏覽器也支援，必須在使用者點擊時呼叫）。LINE 等內建瀏覽器會被 Google 擋，呼叫前先檢查 inAppBrowser
export async function signIn() {
  const { auth, A } = await load();
  await A.signInWithPopup(auth, new A.GoogleAuthProvider());
}
export async function signOut() { const { auth, A } = await load(); await A.signOut(auth); }
export const inAppBrowser = () => / Line\/|FBAN|FBAV|Instagram/i.test(navigator.userAgent);

const works = uid => fb.F.collection(fb.db, 'users', uid, 'works');
export async function listWorks(uid) {
  const snap = await fb.F.getDocs(works(uid));
  return snap.docs.map(d => ({ cloudId: d.id, ...d.data() }));
}
// 新增回傳雲端編號；已有 cloudId 就覆寫
export async function putWork(uid, { cloudId, name, query, thumb, photoId, at }) {
  const ref = cloudId ? fb.F.doc(works(uid), cloudId) : fb.F.doc(works(uid));
  await fb.F.setDoc(ref, { name, query, thumb, hasPhoto: !!photoId, at });
  return ref.id;
}
export const deleteWork = (uid, cloudId) => fb.F.deleteDoc(fb.F.doc(works(uid), cloudId));

export async function getProfile(uid) { return (await fb.F.getDoc(fb.F.doc(fb.db, 'users', uid))).data() || {}; }
export const setLangPref = (uid, lang) => fb.F.setDoc(fb.F.doc(fb.db, 'users', uid), { lang }, { merge: true }); // merge：不動到 vip
