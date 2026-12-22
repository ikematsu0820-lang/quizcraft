// 確認用: パネル指名の遊び方（誤答したパネル・次のパネル・1列そろったら）はルールに。問題を書く画面には出さない。
//   前に問題ごとに入れていたセットは、開いた時にルールへ写す。始める時はルールの値を使う
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const out = await p.evaluate(async () => {
    const w = (t) => new Promise(r => setTimeout(r, t));
    App.State.currentShowId = 'S';
    App.Ui.showView(App.Ui.views.selectType); await w(300);
    // パネル指名はパネルの「番号を指名」（2026-12-13 多答から移した）
    document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); await w(500);
    document.querySelector('#pb-style-tabs [data-style="territory"]').click(); await w(800); // 作り方は盤面の画面の上のタブ
    document.getElementById('cm-add-btn').click(); await w(800);
    const inEditor = ['pb-wrong', 'pb-pick', 'pb-line'].filter(id => document.getElementById(id)).length;
    const top = document.getElementById('multi-mode-seg') ? 'seg' : 'none'; // 多答の「通常／ランキング」は出さない
    // 前に問題ごとに入れていた値 → ルールへ
    const conf = App.Data.currentConfig; delete conf.panelWrong; delete conf.panelLine; conf.mode = 'buzz';
    App.PanelBoard.seedRules({ panelWrong: 'close', panelLine: 5 });
    const seeded = conf.panelWrong + ',' + conf.panelLine;
    // ルールの画面に出る
    document.querySelector('[data-cm-sheet=rules]').click(); await w(700);
    const rules = [...document.querySelectorAll('#rp-sec-board .rp-row-label, .rp-panel-block .rp-row-label')].map(e => e.textContent).join('/');
    // 始める時はルールの値（問題の古い値より先）
    const S = App.Studio; const q = { type: 'multi_oral', panel: true, panels: [{ label: '', answer: 'a' }, { label: '', answer: 'b' }], panelWrong: 'keep', panelLine: null };
    let pb = null; try { S.startPanelBoard(q); pb = S._pb; } catch (e) { return 'ERR ' + e.message; }
    return `書く画面に設定: ${inEditor} | 答え方の下: ${top} | 写す: ${seeded} | ルール: ${rules} | 始める: ${pb.wrongMode},${pb.lineBonus}`;
  });
  console.log('パネルのルール: ' + out);
  await b.close();
})();
