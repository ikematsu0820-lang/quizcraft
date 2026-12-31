// 作業用（dev には入れない）: ルールの画面と「？」の写真
const { OUT, launch, open, goStep } = require('./open_lib.js');
const Qs = { num_group: { type: 'free_written', q: '東京タワーの高さは？', correct: ['333'], unit: 'm' }, choice: { type: 'choice', q: '海に面していない県は？', c: ['長野', '静岡', '埼玉', '千葉'], correct: [0, 2], multiCorrect: true, shuffle: false }, free: { type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] } };
const SET = { num_group: { nearOver: 'out' }, choice: { multiMost: true }, free: { wrongGive: 2 } }, ROW = { num_group: 'rp-near-over', choice: 'rp-multi-most', free: 'rp-wrong-give' };
(async () => {
  const b = await launch();
  for (const [W, H] of [[390, 844], [1280, 800]]) for (const k of Object.keys(Qs)) {
    const p = await open(b, W, H);
    try {
      await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
      await p.click(`#select-type-view .type-select-card[data-type="${k}"]`); await p.waitForTimeout(900);
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(400);
      await p.evaluate(([q, c]) => { App.Data.createdQuestions = [q]; Object.assign(App.Data.currentConfig, c); }, [Qs[k], SET[k]]);
      if (W < 768) { await p.evaluate(() => { document.querySelector('#cs-screen .cs-dialbtn')?.click(); }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.cs-fab[data-sheet="rules"]')?.click()); await p.waitForTimeout(900); }
      else { await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'ルール')?.click(); }); await p.waitForTimeout(700); }
      const see = await p.evaluate((id) => { const e = document.getElementById(id); if (!e) return 'なし'; e.scrollIntoView({ block: 'center' }); const l = e.closest('.rp-row, label, .config-item') || e.parentElement; return `${e.value} 見える=${!!e.offsetParent} 「${l.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)}」`; }, ROW[k]);
      console.log(W, k, see, await p.evaluate(() => JSON.stringify([App.Data.currentConfig.nearOver, App.Data.currentConfig.multiMost, App.Data.currentConfig.wrongGive])));
      await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/ax-rules-${k}-${W}.png` });
      const conf = await p.evaluate(() => JSON.parse(JSON.stringify(App.Data.currentConfig)));
      await p.evaluate(([c, q]) => { window.open = () => null; App.Studio.quickStart({ title: '検証', config: c, questions: [q] }); }, [{ ...conf, ...SET[k] }, Qs[k]]); await p.waitForTimeout(1200);
      await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['赤', '青'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })); }); await p.waitForTimeout(500);
      await p.screenshot({ path: `${OUT}/ax-lobby-${k}-${W}.png` });
      await goStep(p, 2); await p.waitForTimeout(500); await p.evaluate(() => document.getElementById('hc-help').click()); await p.waitForTimeout(600);
      await p.screenshot({ path: `${OUT}/ax-help-${k}-${W}.png` });
    } catch (e) { console.log('ERR', W, k, e.message.slice(0, 200)); }
    await p.context().close();
  }
  await b.close();
})();
