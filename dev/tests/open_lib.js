// 試験の共通の開き方: 見本のデータベースで、決まった大きさの画面を1枚開く
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const FILE = 'file://' + path.resolve(__dirname, '../../index.html');
const HTTP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html'; // 画面の中に画面を出す時（リハーサル・再生）
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const launch = () => chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
const open = async (b, W, H, o = {}) => {
  const phone = !o.desktop && (W < 768 || H < 500);
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: phone, hasTouch: phone });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.addInitScript(() => { if (window === window.parent) return; try { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } catch (e) { /* ファイルで開いた時の別の画面 */ } });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(o.http ? HTTP : FILE); await p.waitForTimeout(900);
  return p;
};
// 司会者の画面を開いて、参加者を入れ、第1問の番号まで進める
const host = async (b, W, H, conf, qs, o = {}) => {
  const p = await open(b, W, H, o);
  await p.evaluate(([c, qs]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]);
  await p.waitForTimeout(1200);
  await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['たろう', 'はなこ', 'じろう'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })); });
  await p.waitForTimeout(700);
  return p;
};
const main = (p) => p.evaluate(() => { const ok = document.querySelector('.tos-ok'); if (ok && ok.offsetParent && !ok.disabled) ok.click(); document.getElementById('console-btn-phase-main').click(); });
const goStep = async (p, n) => { for (let i = 0; i < 8; i++) { if (await p.evaluate(() => App.Studio.currentStepId) >= n) return; await main(p); await p.waitForTimeout(600); } };
module.exports = { OUT, launch, open, host, main, goStep };
