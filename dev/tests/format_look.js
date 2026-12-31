// 確認用: 9つの形式の作成画面をPCとスマホで撮る（色味・トンマナのばらつきを見る）。TAG で出力先
// 多答のカードは形式選びから外した（パネル → 答えを開ける → 一覧）。カードが無い時は同じ遊び方の選び方を開く（2026-12-28）
const path = require('path'); const fs = require('fs');
const TAG = process.env.TAG || 'now';
const OUT = path.join(__dirname, 'out', 'formats-' + TAG); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const TYPES = (process.env.TYPES || 'free,assoc_group,choice,sort,multi_group,panel_quiz,card_game,territory,num_group').split(',');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [w, h, dev] of [[1440, 900, 'pc'], [390, 844, 'sp']]) {
    for (const t of TYPES) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } });
      await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
      const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', t, e.message));
      await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      await p.goto(APP); await p.waitForTimeout(700);
      await p.evaluate((t) => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); (document.querySelector(`#select-type-view [data-type="${t}"]`) || { click: () => App.PlayStyle.open('multi_group', (pr) => App.PlayStyle.start('multi_group', pr)) }).click(); }, t);
      await p.waitForTimeout(400); if (/^(panel_quiz|card_game)$/.test(t)) await FP.pick(p, t === 'panel_quiz' ? 'one' : 'dobon');
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click());
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/${dev}-${t}.png` });
      await ctx.close();
    }
  }
  await b.close();
})();
