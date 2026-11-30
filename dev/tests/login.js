// 確認用: Google ログインの入口・メインメニュー・以前の番組IDの引き継ぎ（偽のログインで動かす）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 偽のログイン: 押すと「テスト太郎」でログインしたことにする
const FAKE_AUTH = () => {
  let user = null; const subs = [];
  const set = (u) => { user = u; subs.forEach(f => f(u)); };
  const auth = () => ({
    get currentUser() { return user; },
    onAuthStateChanged: (f) => { subs.push(f); setTimeout(() => f(user), 0); },
    signInWithPopup: async () => { set({ uid: 'UID_TARO_0123456789abcdefgh', isAnonymous: false, displayName: 'テスト太郎', email: 'taro@example.com' }); return { user }; },
    signInAnonymously: async () => { set({ uid: 'ANON', isAnonymous: true }); return { user }; },
    signOut: async () => set(null),
  });
  auth.GoogleAuthProvider = function () { this.setCustomParameters = () => {}; };
  window.firebase.auth = auth;
};
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  await ctx.addInitScript(FAKE_AUTH);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(900);
  console.log('view at start:', await p.evaluate(() => [...document.querySelectorAll('.view')].filter(v => !v.classList.contains('hidden')).map(v => v.id).join(',')));
  await p.screenshot({ path: `${OUT}/login-0.png` });
  // 以前の番組IDのデータ
  await p.evaluate(() => { const d = window.__fakeDb; window.db.ref('saved_sets/OLDSHOW/k1').set({ title: '昔のセット', questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }); window.db.ref('saved_sets_meta/OLDSHOW/k1').set({ title: '昔のセット' }); });
  await p.evaluate(() => window.db.ref('saved_sets/UID_TARO_0123456789ABCDEFGH/k9').set({ title: '大文字の場所のセット' }));
  await p.click('#host-login-submit-btn'); await p.waitForTimeout(1200);
  console.log('rescue:', await p.evaluate(() => JSON.stringify({ moved: !!window.__fakeDb._get('saved_sets/UID_TARO_0123456789abcdefgh/k9'), upperLeft: !!window.__fakeDb._get('saved_sets/UID_TARO_0123456789ABCDEFGH') })));
  console.log('after login:', await p.evaluate(() => JSON.stringify({ view: [...document.querySelectorAll('.view')].filter(v => !v.classList.contains('hidden')).map(v => v.id).join(','), sid: window.App.State.currentShowId, head: document.getElementById('dashboard-show-id').textContent, importShown: !document.getElementById('qc-import-box').classList.contains('hidden') })));
  await p.screenshot({ path: `${OUT}/login-1-menu.png` });
  await p.fill('#qc-import-id', 'oldshow');
  await p.click('#qc-import-btn'); await p.waitForTimeout(800);
  console.log('after import:', await p.evaluate(() => JSON.stringify({ mine: window.__fakeDb._get('saved_sets/UID_TARO_0123456789abcdefgh'), old: !!window.__fakeDb._get('saved_sets/OLDSHOW'), importShown: !document.getElementById('qc-import-box').classList.contains('hidden') })));
  // 再読み込みしてもログインしたまま（偽のログインは消えるので、ここでは出口だけ確かめる）
  await p.evaluate(() => document.querySelector('#host-main-menu-view .btn-logout').click()); await p.waitForTimeout(500);
  console.log('after logout:', await p.evaluate(() => [...document.querySelectorAll('.view')].filter(v => !v.classList.contains('hidden')).map(v => v.id).join(',') + ' sid=' + window.App.State.currentShowId));
  await b.close();
})();
