// 確認用: 形式選びの括り（問題の形式・パネル・カード・予想・スライドショー 2026-12-31 持ち主 — 前は「ゲーム」に4つ）
//   ・括りの中の遊び方を押すと、その遊び方で開き、上に名前が出る
//   ・前に手書きの多答を開いた後でも、「多答」は口頭から　・スマホは全部が1画面に収まり、名前が切れない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// [カード, 書く画面の上に出る名前]
const CASES = [
  ['panel_quiz', '1対1'], ['panel_genre', 'ジャンル×点'], ['panel_many', '多答'],
  ['card_game', 'ドボン'], ['card_sum', 'カウントアップ'],
  ['rank_pick', '競馬'], ['rank_rl', 'ルーレット'], ['rank_hb', 'ヒット＆ブロー'],
  ['slideshow', '一問一答'], ['slide_flow', '流れる4択'], ['slide_two', '流れる2択'],
];
const bad = [];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [w, h] of [[1280, 800], [390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => console.log('ERR', w, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    const pick = async (t) => {
      await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t);
      await p.waitForTimeout(700);
    };
    const look = () => p.evaluate(() => ({ on: [...document.querySelectorAll('.fp-now')].map(x => x.textContent.trim()).join(), type: App.Creator.currentType }));
    await p.evaluate(() => App.Ui.showView(App.Ui.views.selectType)); await p.waitForTimeout(300);
    const fit = await p.evaluate(() => { const v = document.querySelector('#select-type-view .view-body');
      return { over: v.scrollHeight - v.clientHeight, cut: [...document.querySelectorAll('.ts-name')].filter(e => { const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), c = e.closest('button').getBoundingClientRect(); return a.left < c.left + 4 || a.right > c.right - 4; }).map(e => e.textContent) }; });
    if (fit.over > 0 || fit.cut.length) bad.push(`${w} 収まらない ${JSON.stringify(fit)}`);
    const heads = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-group-head')].map(e => e.textContent).join(' '));
    if (heads !== '問題の形式 パネル カード 予想 スライドショー') bad.push(`${w} 括り ${heads}`);
    for (const [t, name] of CASES) {
      if (t === 'panel_many') await p.evaluate(() => { App.PanelBoard.write = true; });
      await pick(t); const a = await look();
      if (a.on !== name) bad.push(`${w} ${t}: 選ばれている=${a.on}`);
      if (t === 'panel_many' && a.type !== 'multi_oral') bad.push(`${w} 多答 ${a.type}`);
    }
    await ctx.close();
  }
  await b.close();
  bad.forEach(x => console.log('NG', x));
  if (!bad.length) console.log('type pick ok');
  process.exit(bad.length ? 1 : 0);
})();
