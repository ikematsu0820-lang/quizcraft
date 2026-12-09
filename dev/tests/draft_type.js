const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 確認用: 「保存せずに戻る」で下書きを捨てる・違う形式の下書きは勧めない
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(900);
  const open = async (t) => {
    await p.evaluate(() => { window.App.State.currentShowId='S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(300);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(600);
    await p.evaluate(() => { const g=document.querySelector('#ps-overlay .ps-go'); g && g.click(); }); await p.waitForTimeout(800);
  };
  const banner = () => p.evaluate(() => { const b = document.getElementById('cm-draft-banner'); return b && !b.classList.contains('hidden') ? b.textContent.trim().slice(0, 30) : 'なし'; });
  // 一問一答に1問入れて下書きを作る
  await open('free');
  await p.evaluate(() => { window.App.Data.createdQuestions = [{ type: 'free_oral', q: 'テスト', correct: ['A'] }]; window.App.CreatorDraft.saveNow(); });
  console.log('下書き:', await p.evaluate(() => (JSON.parse(localStorage.getItem('qs_draft_S')) || {}).groupType));
  // 1) 下書きが残ったまま選択式を開く → 出さない
  await open('choice'); const ch = await banner(); console.log('選択式:', ch);
  // 2) 一問一答を開く → 出す
  await open('free'); console.log('一問一答:', await banner());
  // 3) 保存せずに戻る → 下書きが消える
  await p.evaluate(() => { window.App.Data.createdQuestions = [{ type: 'free_oral', q: 'テスト', correct: ['A'] }]; window.App.CreatorDraft.saveNow(); document.getElementById('creator-back-btn').click(); }); await p.waitForTimeout(500);
  await p.evaluate(() => { const b=[...document.querySelectorAll('button')].find(x => x.textContent.trim()==='保存せずに戻る' && x.offsetParent); b && b.click(); }); await p.waitForTimeout(600);
  const left = await p.evaluate(() => localStorage.getItem('qs_draft_S') ? 'あり' : 'なし');
  console.log('結果:', ch, left);
  await b.close();
})();
