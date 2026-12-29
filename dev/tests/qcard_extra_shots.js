// 作業用: パネル（ジャンル×点）で問題を選んだ時・誤答でパネルが残る時（上に細く）のモニター
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'audit'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.addInitScript({ path: FAKEFB });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const cats = ['謝罪', '暴露', '問題発言', '苦言'];
  const panels = []; [[30, 40], [20, 30, 40], [20, 40, 40], [40, 20, 30, 40]].forEach((a, ci) => a.forEach(p => panels.push({ label: cats[ci], pts: p, q: '問題', a: '答え' })));
  const Q = { type: 'multi', panel: true, board: true, q: 'パネルクイズ', panels };
  const render = async (Q, pb, name) => {
    await m.evaluate(([Q, pb]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'panelboard', qIndex: 0, pb }); }, [Q, pb]);
    await m.waitForTimeout(900);
    await m.screenshot({ path: `${OUT}/${name}.png` });
  };
  await render(Q, { board: true, theme: 'パネルクイズ', panels: panels.map(p => ({ label: p.label, pts: p.pts })), sel: 3, selQ: '2026年に記者会見で「全部私の責任です」と頭を下げた、人気バラエティ番組の司会者はだれでしょう？', seq: 1 }, 'board-selected-1920x1080');
  const F = ['京都テルサホールで行われた、', '「taonini」「Molynk」', '6月9日に86歳で亡くなった', 'やすまったり'];
  const Q2 = { type: 'multi_oral', q: 'パネルクイズ', panel: true, panelQ: true, panels: F.map(f => ({ label: f })), design: { gridRows: 2, gridCols: 2 } };
  await render(Q2, { theme: 'パネルクイズ', panels: F.map(f => ({ label: f })), sel: 1, selQ: '「taonini」「Molynk」「Mellojoy」などのブランドで知られる、握って感触を楽しむ柔らかいおもちゃのことをなんというでしょう。', seq: 2, last: { idx: 1, ok: false, name: 'たろう' } }, 'keep-mini-1920x1080');
  await b.close();
})();
