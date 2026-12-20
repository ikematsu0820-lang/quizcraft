// 確認用: 勝ち抜けの目標が「問題の数×点」で届かない時の知らせ（2026-12-20 夜）
//   ・ふだんのルール画面（主な項目だけ）にも出す（前は詳細設定の「勝敗」だけ）
//   ・正解の点を打ち変えたら、描き直さなくても出し入れする
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  // 作る画面を開く（早押し・口頭）→ ルール
  await h.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await h.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await h.waitForTimeout(400);
  await h.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await h.waitForTimeout(800);
  await h.evaluate(() => window.App.Creator.toggleInlinePanel('rules')); await h.waitForTimeout(400);
  const see = () => h.evaluate(() => { const p = document.getElementById('rp-win-short'); return !p ? 'なし' : (p.offsetParent === null ? '隠れ:' : '') + p.textContent; });
  // 2問・勝ち抜け5点・正解1点
  await h.evaluate(() => {
    window.App.Data.createdQuestions = [{ type: 'free_oral', q: 'Q1', correct: ['a'] }, { type: 'free_oral', q: 'Q2', correct: ['b'] }];
    Object.assign(window.App.Data.currentConfig, { gameType: 'winthrough', winTarget: 5, winBy: 'score', scoreType: 'uniform', uniformPts: 1 });
    window.App.Creator.rulesSubTab = 'main';
    window.App.Creator.renderActivePanelContent('rules');
  });
  await h.waitForTimeout(400);
  const out = ['主=' + await see()];
  // 正解の点の打ち変え（描き直さない）でも出し入れする
  const setPts = (v) => h.evaluate((v) => { const u = document.querySelector('#creator-inline-rules #rp-uniform'); u.value = v; u.dispatchEvent(new Event('input')); }, v);
  await setPts('3'); await h.waitForTimeout(200); out.push('3点=' + await see());
  await setPts('2'); await h.waitForTimeout(200); out.push('2点=' + await see());
  // 詳細設定の「勝敗」でも出る
  await h.evaluate(() => { window.App.Creator.rulesSubTab = 'win'; window.App.Creator.renderActivePanelContent('rules'); });
  await h.waitForTimeout(400);
  out.push('詳細=' + await see());
  const res = out.join(' ');
  console.log(res);
  await b.close();
})();
