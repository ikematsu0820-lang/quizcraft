// 確認用: 書く画面の「縦・横・個数」（頭数・段も）は、数字を打っても元の数に戻らない（2027-01-02 持ち主「なおして」）。PCで、全部の形式の欄に1字ずつ打つ
const { launch, open } = require('./open_lib.js');
const FORMS = ['choice', 'sort', 'assoc_group', 'card_game', 'card_sum', 'panel_quiz', 'panel_genre', 'panel_many', 'rank_pick', 'rank_rl', 'rank_hb', 'slide_flow', 'slide_two'];
(async () => {
  const b = await launch(), bad = []; let n = 0;
  await Promise.all([0, 1, 2, 3].map(async (w) => {
    for (const t of FORMS.filter((_, i) => i % 4 === w)) {
      const p = await open(b, 1280, 800);
      await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(800);
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
      const SEL = '.pbg-size input[type="number"]', ids = await p.evaluate((s) => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => e.id), SEL);
      if (!ids.length) bad.push(`${t}: 欄が見つからない`);
      for (const id of ids) {
        const max = await p.evaluate((id) => Number(document.getElementById(id).max) || 99, id), to = String(/rows|cols/.test(id) ? 6 : Math.min(max, 12));
        await p.click('#' + id, { clickCount: 3 }); await p.keyboard.type(to, { delay: 130 }); await p.waitForTimeout(400);
        const mid = await p.inputValue('#' + id); await p.keyboard.press('Tab'); await p.waitForTimeout(500);
        const end = await p.inputValue('#' + id); n++;
        if (mid !== to || end !== to) bad.push(`${t} #${id}: ${to} と打つと、打っている間 ${mid}・打った後 ${end}`);
      }
      await p.context().close();
    }
  }));
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : `type count ok（${n}か所）`); process.exit(bad.length ? 1 : 0);
})();
