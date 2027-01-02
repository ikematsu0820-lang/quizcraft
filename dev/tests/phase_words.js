// 確認用: 終わった場面の言葉が残らない（2027-01-02 持ち主「なおして」）
//   ①締め切った後に点や答えが動いても、司会者は「締め切り」のまま（再開で受付中に戻る） ②早押しの受付中に最終結果へ進んでも「発表中」だけ
//   ③サドンデスの予告に並ぶのは出る人だけ ④流れる問題の途中で解答オープンしても、解答者に「まもなく」と出ない
const fs = require('fs'), path = require('path');
const { OUT, launch, host, goStep } = require('./open_lib.js');
const CH = { type: 'choice', q: 'どっち', c: ['A', 'B', 'C', 'D'], correct: [0], correctIndex: 0, shuffle: false }, OR = { type: 'free_oral', q: 'Q', correct: ['A'] };
const TIME = { timerKind: 'per_q', timeLimitEnabled: 'on', timeLimitSeconds: 60 };
(async () => {
  const b = await launch(), bad = [], ok = (t, c, x) => { if (!c) bad.push(`${t} ${JSON.stringify(x)}`); };
  const ph = (p) => p.evaluate(() => (document.querySelector('#studio-q-number-large .hc-phase') || {}).textContent);
  const pl = async (p) => { await p.evaluate(() => { const f = document.createElement('iframe'); f.id = 'pp'; f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:760px;z-index:2147483647'; f.src = `${location.pathname}?room=${App.State.currentRoomId}&autoName=${encodeURIComponent('さくら')}`; document.body.append(f); }); await p.waitForTimeout(2600); };
  const upd = (p, id, v) => p.evaluate(([id, v]) => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update(v), [id, v]);
  await Promise.all([
    ...[['択一', { mode: 'normal', ...TIME }, CH, '解答受付中'], ['流れる4択', { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 5, ...TIME }, CH, '解答受付中'], ['早押し', { mode: 'buzz', buzzV: 2, ...TIME }, OR, '早押し受付中']].map(async ([name, conf, q, open]) => {
      const p = await host(b, 1280, 800, conf, [q, q]); await goStep(p, 2); await p.waitForTimeout(500);
      ok(`${name} 受付中`, await ph(p) === open, await ph(p));
      // 流れる問題は締め切りの約1秒後に自分で先へ進むので、画面の中で続けて見る（外から1つずつ聞くと、混んでいる台では進んだ後を見ていた）
      const [t1, t2] = await p.evaluate(async () => { const w = (n) => new Promise(r => setTimeout(r, n)), ph = () => (document.querySelector('#studio-q-number-large .hc-phase') || {}).textContent; App.Studio._onTimerExpire(); await w(250); const a = ph(); window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p0`).update({ periodScore: 1, totalScore: 1 }); await w(300); return [a, ph()]; });
      ok(`${name} 締め切り`, t1 === '締め切り', t1); ok(`${name} 点を足した後`, t2 === '締め切り', t2);
      if (conf.slideshow) { await p.context().close(); return; } // 流れる問題は、締め切りの後は自分で解答オープンへ進む
      if (q === CH) { for (const i of [0, 1]) await upd(p, 'p' + i, { lastAnswer: 1 }); await p.waitForTimeout(500); ok(`${name} 答えが届いた後`, await ph(p) === '締め切り', await ph(p)); await upd(p, 'p0', { lastAnswer: null }); }
      await p.evaluate(() => { App.Studio.extendTimer(10); App.Studio.resumeTimer(); }); await p.waitForTimeout(400); ok(`${name} 再開`, await ph(p) === open, await ph(p));
      if (name === '早押し') {
        await p.evaluate(() => App.Studio._revealFinalRanking()); await p.waitForTimeout(600); await upd(p, 'p1', { periodScore: 5 }); await p.evaluate(() => App.HostConsole.syncEarly()); await p.waitForTimeout(500);
        const t = await p.evaluate(() => document.getElementById('studio-q-number-large').innerText.replace(/\s+/g, ' ').trim()); ok('最終結果の上の帯', t === '最終結果 発表中', t);
        ok('最終結果に受付中の丸がない', await p.evaluate(() => !document.querySelector('#studio-q-number-large :is(.hc-live, .hc-wait)')));
      }
      await p.context().close();
    }),
    (async () => {
      const p = await host(b, 1280, 800, { mode: 'buzz', buzzV: 2, tieBreak: 'sudden' }, [OR, { ...OR, sd: true }]); await pl(p); await goStep(p, 1);
      const faces = () => p.evaluate(() => [...document.getElementById('pp').contentWindow.document.querySelectorAll('.pl-roster .pl-face span')].map(e => e.textContent).sort().join());
      ok('本編の予告は全員', (await faces()).split(',').length === 4, await faces());
      await upd(p, 'p0', { periodScore: 3 }); await upd(p, 'p1', { periodScore: 3 }); await p.waitForTimeout(300);
      await p.evaluate(() => { App.Studio.setStep(2); App.Studio._endMain(); }); await p.waitForTimeout(1200);
      ok('サドンデスの予告は出る人だけ', await faces() === ['たろう', 'はなこ'].sort().join(), await faces());
      ok('モニターと同じ', await p.evaluate(() => (window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status/sd`).names || []).slice().sort().join()) === await faces());
      await p.screenshot({ path: `${OUT}/phase-sudden.png` }); await p.context().close();
    })(),
    ...[['pick', CH], ['two', { ...CH, sides: ['左', '右'], correct: '0101', correctIndex: null }]].map(async ([k, q]) => {
      const p = await host(b, 1280, 800, { mode: 'normal', slideshow: true, slideKind: k, flowSec: 8 }, [q, q]); await pl(p); await goStep(p, 2); await p.waitForTimeout(600);
      const see = () => p.evaluate(() => { const D = document.getElementById('pp').contentWindow.document; return [(D.querySelector('.fl-player .fl-now') || {}).textContent, (D.querySelector('.fl-player .fl-count') || {}).textContent]; });
      await p.evaluate(() => App.Studio.setStep(4)); await p.waitForTimeout(900);
      const t = await see(); ok(`流れる問題 ${k} の発表中`, t[0] !== 'まもなく' && !/^全/.test(t[1] || ''), t); await p.context().close();
    }),
  ]);
  // 言葉を書く所は host_console.js の1か所だけ
  const root = path.resolve(__dirname, '../..');
  fs.readdirSync(root).filter(f => f.endsWith('.js') && f !== 'host_console.js').forEach(f => { if (/hc-phase/.test(fs.readFileSync(path.join(root, f), 'utf8'))) bad.push(`${f} が上の帯の言葉を直に書いている`); });
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'phase words ok'); process.exit(bad.length ? 1 : 0);
})();
