// 確認用: パネル（ジャンル×点）のモニター — 点がマスに収まる・ジャンルの帯の字が切れない（スマホ縦・PC横 2026-12-20 持ち主）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [w, h, n] of [[390, 844, '縦'], [1280, 720, '横']]) {
    const m = await b.newPage({ viewport: { width: w, height: h } });
    await m.addInitScript({ path: FAKEFB });
    m.on('pageerror', e => console.log('ERR', e.message));
    await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await m.goto(APP); await m.waitForTimeout(800);
    const cats = ['謝罪', '暴露', '問題発言', '苦言'];
    const panels = []; [[30], [20, 30, 40], [20, 40, 40], [40, 20, 30, 40]].forEach((a, ci) => a.forEach(p => panels.push({ label: cats[ci], pts: p, q: '問題', a: '答え' })));
    const Q = { type: 'multi', panel: true, board: true, q: 'パネルクイズ', panels };
    const pb = { board: true, theme: 'パネルクイズ', panels: panels.map((p, i) => ({ label: p.label, pts: p.pts, answer: i === 5 ? '良ちゃん' : null, r: i === 5 ? 'ok' : null, by: i === 5 ? 'テスト1' : null })), sel: null };
    await m.evaluate(([Q, pb]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'panelboard', qIndex: 0, pb }); }, [Q, pb]);
    await m.waitForTimeout(800);
    out.push(n + ' ' + await m.evaluate(() => {
      const faces = [...document.querySelectorAll('.bq-face')];
      const fit = faces.every(c => { const r = c.getBoundingClientRect(), t = c.querySelector('.bq-pts').getBoundingClientRect(); return t.top >= r.top - 1 && t.bottom <= r.bottom + 1; });
      const cat = [...document.querySelectorAll('.bq-cat')].every(c => c.scrollHeight <= c.clientHeight + 1);
      return `点=${fit ? '収まる' : 'はみ出す'} 帯=${cat ? '切れない' : '切れる'}`;
    }));
    await m.screenshot({ path: `${OUT}/panel-bq-monitor-${w}.png` });
    await m.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
