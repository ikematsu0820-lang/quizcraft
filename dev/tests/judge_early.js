// 確認用: 問題を出した直後に同じ場所へ出る〇✕を、続けて押しても当たらない（2027-01-01 持ち主「はい」）
//   「問題を表示する」を同じ場所で続けて押す（指・マウス）。司会者の画面と、リハーサルの下の帯の写し。少し待てば1回で効く
const { OUT, launch, host, goStep } = require('./open_lib.js');
const A = ['札幌', '仙台', '名古屋', '東京'];
const SAY = { type: 'multi_oral', q: '大きな街は？', c: A, correct: A, panel: true, panelSay: true, panels: A.map(a => ({ label: '', answer: a, pts: '' })) };
const FREE = { type: 'free_oral', q: '一番高い山は？', correct: ['富士山'] }, ASSOC = { type: 'assoc_oral', q: 'これは何', c: ['赤い', '丸い'], correct: 'りんご' };
const who = (p) => p.evaluate(() => { const S = App.Studio; return `${S._pb ? S.pbAnswerer() : S.buzzWinner || (S.turnOrder || [])[S.turnIndex]} ${Object.values(App.Data.players || {}).map(x => x.lastResult || '-').join('')} ${S.currentStepId}`; });
(async () => {
  const b = await launch();
  const out = (await Promise.all([['多答', SAY, 390, 844], ['多答', SAY, 1280, 800], ['一問一答の順番', FREE, 390, 844], ['連想の順番', ASSOC, 390, 844]].map(async ([name, q, W, H]) => {
    const p = await host(b, W, H, { mode: 'turn' }, [q, q]), ng = [];
    await goStep(p, 1); await p.waitForTimeout(700);
    const at = await p.evaluate(() => { const r = document.getElementById('console-btn-phase-main').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const t0 = Date.now(), log = []; let first = null, dim = null;
    //   盤の多答は進行ボタンが消えるので、ずっと押し続ける。ほかは同じ場所に進行ボタンが残り、続けて押すと「正解を表示しますか？」で止まる
    while (Date.now() - t0 < (q === SAY ? 2600 : 900)) { // 0.25秒おきに押す
      log.push(await p.evaluate(([x, y]) => (document.elementFromPoint(x, y)?.textContent || '').trim().slice(0, 12), at));
      await p.mouse.click(...at); await p.waitForTimeout(230); log.push(await who(p));
      if (!first && await p.evaluate(() => App.Studio.currentStepId === 2 && !document.getElementById('hc-judge').classList.contains('hidden'))) { first = await who(p); dim = await p.evaluate(() => getComputedStyle(document.querySelector('.hc-judge-btns')).opacity); await p.screenshot({ path: `${OUT}/judge-early-${W}-${name}.png` }); }
    }
    await p.waitForTimeout(500); if (await p.isVisible('.qd-ov .qd-cancel')) { await p.click('.qd-ov .qd-cancel'); await p.waitForTimeout(500); } // 進行ボタンの「正解を表示しますか？」は、やめる
    if (first !== await who(p) || !/ 2$/.test(first || '')) ng.push(`続けて押したら変わった ${first} → ${await who(p)}（${log.join('・')}）`);
    if (Number(dim) > 0.5) ng.push(`受けない間が薄くない ${dim}`);
    await p.waitForTimeout(900);
    if (await p.evaluate(() => getComputedStyle(document.querySelector('.hc-judge-btns')).opacity) !== '1') ng.push('薄いまま');
    if (await p.isVisible('.qd-ov')) { ng.push(`窓が残った「${await p.innerText('.qd-ov')}」`); await p.screenshot({ path: `${OUT}/judge-early-ov-${name}.png` }); return ng.map(x => `NG ${W} ${name}: ${x}`); }
    // 2度押しは1人分だけ。続けて1回の命令で押す（別々に押すと、混んでいる時に0.4秒より空いて、2度押しでなくなる）
    await p.dblclick('.hc-judge-ng', { delay: 30 }); await p.waitForTimeout(700);
    const judged = await who(p);
    if (judged === first) ng.push('待っても効かない');
    if (/^p2/.test(judged)) ng.push(`2度押しで次の人まで✕ ${judged}`);
    return ng.map(x => `NG ${W} ${name}: ${x}`);
  }))).flat();
  // リハーサルで解答者を見ている時の、下の帯の写し
  const p = await host(b, 390, 844, { mode: 'turn' }, [SAY]);
  await p.evaluate(() => App._showTestNavBar(App.State.currentRoomId, 1));
  await goStep(p, 1); await p.waitForTimeout(500);
  await p.click('#test-nav [data-tab="player"]'); await p.waitForTimeout(900);
  const at = await p.evaluate(() => { const r = document.querySelector('#test-mainbar .tn-main').getBoundingClientRect(); return [r.left + r.width * 0.75, r.top + r.height / 2]; });
  await p.mouse.click(...at); await p.waitForTimeout(500); const f = await who(p);
  for (let i = 0; i < 6; i++) { await p.mouse.click(...at); await p.waitForTimeout(260); }
  if (f !== await who(p) || !/ 2$/.test(f)) out.push(`NG リハーサルの写し: ${f} → ${await who(p)}`);
  await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/judge-early-rehearsal.png` });
  if (!await p.isVisible('.tn-ng')) out.push(`NG リハーサルの写し: ✕がない ${await who(p)} ${await p.evaluate(() => [document.getElementById('hc-judge').className, document.getElementById('test-mainbar').innerText].join('|'))}`);
  else { await p.click('.tn-ng'); await p.waitForTimeout(600); }
  if (f === await who(p)) out.push('NG リハーサルの写し: 待っても効かない');
  console.log(out.join('\n') || 'judge early ok');
  await b.close();
})();
