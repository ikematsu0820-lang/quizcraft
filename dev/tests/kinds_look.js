// 確認用（スマホ）: 形式ごとの問題作成（一覧・入力画面）を同じ大きさで撮って並べる — 一問一答を基準に統一感を見る
// 多答のカードは形式選びから外した（パネル → 答えを開ける → 一覧）。カードが無い時は同じ遊び方の選び方を開く（2026-12-28）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'kinds'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SAMPLES = {
  free: [{ type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] }, { type: 'free_oral', q: '日本の首都は？', correct: ['東京', 'とうきょう'] }],
  choice: [{ type: 'choice', q: '日本の首都は？', c: ['大阪', '東京', '京都', '名古屋'], correct: [1] }, { type: 'choice', q: '一番大きい惑星は？', c: ['地球', '木星', '火星', '土星'], correct: [1] }],
  sort: [{ type: 'sort', q: '北から順に', c: ['東京', '北海道', '沖縄', '青森'], correct: 'BDAC' }, { type: 'sort', q: '小さい順に', c: ['3', '1', '4', '2'], correct: 'BDAC' }],
  multi_group: [{ type: 'multi_oral', q: '東北地方の県をすべて', c: ['青森', '岩手', '宮城', '秋田', '山形', '福島'], correct: ['青森', '岩手', '宮城', '秋田', '山形', '福島'] }],
  assoc_group: [{ type: 'assoc_oral', q: 'これは何？', c: ['赤い', '丸い', '果物', '青森'], correct: 'りんご' }],
  num_group: [{ type: 'numgame', q: '山の高さ', ngRule: 'blackjack', target: 6000, unit: 'm', items: [{ name: '富士山', value: 3776 }, { name: '槍ヶ岳', value: 3180 }] }],
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const kind of ['free', 'choice', 'sort', 'multi_group', 'assoc_group', 'num_group', 'panel_quiz', 'card_game', 'territory']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(900);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(300);
    await p.evaluate(k => (document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`) || { click: () => App.PlayStyle.open('multi_group', (pr) => App.PlayStyle.start('multi_group', pr)) }).click(), kind); await p.waitForTimeout(700);
    if (kind === 'panel_quiz') { await p.evaluate(() => [...document.querySelectorAll('.qd-box button')].find(x => x.textContent.trim() === 'ジャンルと点数')?.click()); await p.waitForTimeout(900); }
    if (kind === 'num_group') { await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '順番に引く')?.click()); await p.waitForTimeout(900); }
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); g && g.click(); }); await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/${kind}-1empty.png` });
    const t = await p.evaluate(() => window.App.Creator.currentType);
    if (SAMPLES[kind]) {
      await p.evaluate(qs => { window.App.Data.createdQuestions = JSON.parse(JSON.stringify(qs)); window.App.CreatorMobile.showList(); }, SAMPLES[kind]); await p.waitForTimeout(500);
      await p.screenshot({ path: `${OUT}/${kind}-2list.png` });
      await p.evaluate(() => window.App.CreatorMobile.slideTo(0)); await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/${kind}-3edit.png` });
      await p.evaluate(() => window.App.CreatorMobile.showList()); await p.waitForTimeout(500);
    }
    await p.evaluate(() => { const a = document.getElementById('cm-add-btn') || [...document.querySelectorAll('button')].find(x => x.offsetParent && /問題作成|新しい問題/.test(x.textContent)); a && a.click(); }); await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/${kind}-4new.png` });
    const hasPlus = await p.evaluate(() => { const b = document.getElementById('cm-plus-btn'); if (b && b.offsetParent) { b.click(); return true; } return false; });
    if (hasPlus) { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/${kind}-6plus.png` }); }
    console.log(kind, '->', t);
    await ctx.close();
  }
  await b.close();
})();
