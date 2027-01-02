// 4 の欄の写真（新しいセット／問題のあるセット）と、2 の「Enter で送れるか」
const { launch, open, confs, game, L, OUT } = require('./rc_lib.js'); const F = L.FIX;
(async () => { const b = await launch();
  for (const kind of ['新しい', '保存した']) { const p = await open(b, 1440, 900), { conf } = await L.pick(p, 'panel_genre');
    if (kind === '保存した') { await p.evaluate(([q, c]) => App.Creator.loadSet('k', { title: 'T', config: c, questions: [q, q], createdAt: 1 }), [F.panel_genre, conf]); await p.waitForTimeout(900); }
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'ルール' && x.offsetParent)?.click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#creator-view [data-rp="mode"][data-val="nominate"]').click()); await p.waitForTimeout(500); await p.evaluate(() => ['format', 'correct', 'wrong', 'win', 'time', 'q', 'board', 'reveal'].forEach(k => App.RulePanel.fold(k, k === 'format'))); await p.waitForTimeout(300);
    console.log(kind, await p.evaluate(() => App.RulePanel.secBody('format').innerText.replace(/\s+/g, ' '))); await (await p.$('#cp-right')).screenshot({ path: `${OUT}/4_ルール_${kind}.png` }); await p.context().close(); }
  const C = await confs(b, ['free']), q = { ...F.free, type: 'free_written' }, g = await game(b, { ...C.free, mode: 'normal', answerAttempts: 'multiple', writeBy: 'keyboard' }, [q, { ...q, q: '2問目' }], 'e'), f = g.P[0];
  await g.to(2); await g.wait(500); const inp = async () => { for (const e of await f.$$('#player-input-container input')) if (await e.isVisible()) return e; };
  await g.p.evaluate(() => { document.getElementById('vr-p0').style.left = '0'; }); let e = await inp(); await e.fill('高尾山'); await e.press('Enter'); await g.wait(900); console.log('1回目 Enter', (await g.pl())[0].lastAnswer);
  if ((await g.pl())[0].lastAnswer == null) { await g.tap(f, 'button', '送信'); await g.wait(800); }
  await g.p.evaluate((id) => App.Studio.updatePlayerScore(id, false), (await g.pl())[0].id); await g.wait(3300); e = await inp(); await e.fill('富士山'); await e.press('Enter'); await g.wait(900); console.log('✕の後 Enter', (await g.pl())[0].lastAnswer, '送信ボタン', (await g.see(f)).btn); await g.close(); await b.close(); console.log('done'); })();
