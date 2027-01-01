// 確認用: 行・マスの多い問題でも、書く画面がすぐ開く（2027-01-01 持ち主「全部はい」— ドボンをスマホで選ぶと開くまで6秒）
//   原因: 1行足すたびに、全部の欄の高さ・字の大きさを測り直していた（20マスで数百回）。直し: host_creator.js の layRows で最後に1回だけ
//   秒数は機械で変わるので、測り直した回数で見る: 行を増やしても回数が増えなければ合格。「新しいセット」の全部の形式 × スマホ・PC
//   ・見本は scene_real_lib.js の FIX から。行を一番多くした物は BIG（形式を足したら BIG にも — 入れないと落ちる）
//   フリー（deck）は作りが別（一覧と書く画面が1つ・ルールの欄なし）なので入れない。フリーは deck_edit.js
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const { FIX } = require('./scene_real_lib.js');
const words = (n) => Array.from({ length: n }, (_, i) => `言葉${i + 1}`), cells = (n) => words(n).map(a => ({ label: '', answer: a, pts: '' }));
const many = (n) => ({ panels: cells(n), c: words(n), correct: words(n) });
const BIG = {
  free: {}, num_group: {}, slideshow: {}, rank_rl: {}, // 行の数が決まっている形式
  assoc_group: { c: words(30) }, choice: { c: words(20) }, sort: { c: words(20), correct: '' }, slide_flow: { c: words(20) }, slide_two: { c: words(20), correct: '01'.repeat(10) },
  panel_quiz: many(49), panel_many: many(49), panel_genre: null, card_game: { c: words(36) }, card_sum: { items: words(50).map((name, value) => ({ name, value })) },
  rank_pick: { c: words(18) }, rank_hb: { c: words(20) },
};
BIG.panel_genre = { ...many(40), panels: cells(40).map((p, i) => ({ ...p, label: 'ABCDEFGH'[i >> 3 & 7], pts: (i % 8 + 1) * 10 })) };
const conf = (t) => t === 'num_group' ? { nearPin: true } : /^slide/.test(t) ? { slideshow: true } : {};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [], show = process.env.SHOW;
  const run = async (mob) => {
    const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable');
    const m = async () => { const { metrics } = await cdp.send('Performance.getMetrics'); const g = (n) => metrics.find(x => x.name === n).value; return [g('RecalcStyleCount'), g('LayoutCount')]; };
    const count = async (fn, arg) => { const a = await m(); await p.evaluate(fn, arg); const z = await m(); return Math.max(z[0] - a[0], z[1] - a[1]); };
    const types = await p.evaluate(() => { App.State.currentShowId = 'S'; return [...document.querySelectorAll('#select-type-view .type-select-card:not(.disabled):not([data-type="deck"])')].map(e => e.dataset.type); });
    const open = (q, t) => count(([q, c, mob]) => { App.Ui.showView(App.Ui.views.creator); App.Creator.loadSet('K', { title: 'T', config: c, questions: [q] }); if (mob) App.CreatorMobile.showEdit(0); else App.Creator.edit(0); }, [q, conf(t), mob]);
    const judge = (name, small, big) => { if (show) console.log(mob ? 390 : 1280, name, small, big); if (big > small + 15 || small > 60) bad.push(`${mob ? 390 : 1280} ${name}: 測り直し ${small}回 → 行を増やすと ${big}回`); };
    for (const t of types) {
      if (!BIG[t]) { bad.push(`${t}: BIG に無い形式`); continue; }
      await open(FIX[t], t); // 1回目は下ごしらえの分が入るので数えない
      const small = await open(FIX[t], t);
      judge(`${t} 開く`, small, await open({ ...FIX[t], ...BIG[t] }, t));
      // 数を一番多くした時も、1つ足した時と同じ
      const more = (to) => count(async (to) => { const I = App.ItemGrid, C = App.Creator, k = I.spec(C); if (k) await I.setCount(C, to === 'max' ? k.max : I.rows(k).length + 1); else if (C.rankPick === 'bet') await App.RankPick.setHeads(C, to === 'max' ? 18 : App.RankPick.rowEls().length + 1); }, to);
      await open(FIX[t], t);
      const one = await more('one');
      if (one) judge(`${t} 数を増やす`, one, await more('max'));
    }
    await ctx.close();
  };
  await Promise.all([run(true), run(false)]);
  bad.forEach(x => console.log('NG  ' + x));
  await b.close();
  if (bad.length) process.exit(1);
  console.log('open speed ok');
})();
