// 確認用: 締め切った後・正解を出した後は、司会者の解答の欄が「待っている」言葉のままにならない（2027-01-02 持ち主「5つともはい」。前はだれも答えないまま正解を出しても「解答待ち」「まだ 3人」）
const { OUT, launch, host, goStep } = require('./open_lib.js');
const W = { type: 'free_written', q: '一番高い山は？', correct: ['富士山'] }, CH = { type: 'choice', q: 'どっち', c: ['A', 'B'], correct: [0] };
const CASES = [['キーボード', { mode: 'normal', writeBy: 'keyboard' }, W], ['手書き', { mode: 'normal' }, W], ['スライドショー', { mode: 'normal', slideshow: true, writeBy: 'keyboard', timerKind: 'q', timeLimitEnabled: 'on', timeLimitSeconds: 60 }, W], ['択一', { mode: 'normal' }, CH], ['早押し', { mode: 'buzz', buzzV: 2 }, { type: 'free_oral', q: 'Q', correct: ['A'] }]];
(async () => {
  const b = await launch(), bad = [];
  await Promise.all(CASES.map(async ([name, conf, q]) => {
    const p = await host(b, 1280, 800, conf, [q, q]);
    const see = () => p.evaluate(() => [...document.querySelectorAll('#host-control-view :is(.kbj-head, .kbj-none, .desk-none)')].filter(e => e.getClientRects().length).map(e => e.textContent.trim()).join(' / '));
    await goStep(p, 2); await p.waitForTimeout(500);
    const open = await see(); if (!/待ち|まだ/.test(open)) bad.push(`${name} 受付中「${open}」`);
    for (const s of [3, 5]) {
      await p.evaluate((s) => { if (App.Studio.currentStepId < s) App.Studio.setStep(s); }, s); await p.waitForTimeout(900);
      const t = await see(); if (/待ち|まだ/.test(t) || (name !== '早押し' && !/解答なし/.test(t)) || (conf.writeBy && !/未解答 3人/.test(t))) bad.push(`${name} 段${s}「${t}」`);
      if (name === 'スライドショー') await p.screenshot({ path: `${OUT}/closed-words-${s}.png` });
    }
    await p.context().close();
  }));
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'closed words ok');
  process.exit(bad.length ? 1 : 0);
})();
