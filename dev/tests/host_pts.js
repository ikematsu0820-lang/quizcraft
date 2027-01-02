// 確認用: その場の点（司会者が遊びながら入れる点）と、配点「司会が決める」（2026-12-28 持ち主。2027-01-01 持ち主「点の札も入力式にするから、ここになくてもいい気がする」）
//   1. ルールの画面は「その場の点 なし／出す」だけで、点を書く欄は無い。前のセットで書いた点（hostPts の並び）は消えない
//   2. 司会が決める: 〇は正解の数だけ（点は0）、選んだ人に点・1つ戻るで戻る。前のセットで書いた点は、同じ並びでそのまま押せる
//   3. 何も決めていないセットは最初から出る（打つまでは配点と同じ ＋・−）、「なし」のセットは出さない（2026-12-31 持ち主「最初っから普通に入れておいて」）
//   4. 司会者が打つ点: スマホは自前の数字の盤、PCはキーボード。＋も−も入る、続けて押せる、空に戻すと配点と同じ。場所は動かない
//   5. パネル: マスの点も入れず、入れた点が盤の横の点にも入る
//   6. 解答者のスマホに金の「+15点」（モニターには出さない 2026-12-28 持ち主）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (w, h, touch) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, ...(touch ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
    await p.addInitScript({ path: FAKEFB });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const out = [];

  // 1. ルールの画面
  {
    const p = await page(1280, 800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Creator.toggleInlinePanel('rules')); await p.waitForTimeout(500);
    const txt = await p.evaluate(() => (document.getElementById('creator-inline-rules')?.textContent || '').replace(/\s+/g, ' '));
    const has = /司会が決める/.test(txt) && /その場の点/.test(txt);
    // 最初から「出す」→「なし」→「出す」。前のセットで書いた点は、切り替えても残る
    const pick = async (v) => { await p.evaluate((v) => { const s = document.getElementById('rp-host-on'); s.value = v; s.dispatchEvent(new Event('change')); }, v); await p.waitForTimeout(400); };
    const now = () => p.evaluate(() => `${(document.getElementById('rp-host-on') || {}).value || '聞かない'}:${JSON.stringify(window.App.Data.currentConfig.hostPts) || '書かない'}`);
    const seen = [await now()];
    await pick('off'); seen.push(await now()); await pick('on'); seen.push(await now());
    await p.evaluate(() => { window.App.Data.currentConfig.hostPts = [20, 30, -20]; window.App.RulePanel.changed(); }); await p.waitForTimeout(400);
    seen.push(await now()); await pick('off'); await pick('on'); seen.push(await now());
    // 配点 › 司会が決める（出すかも、減点も聞かない）
    await p.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="host"]')?.click()); await p.waitForTimeout(600);
    seen.push(await now());
    const host = await p.evaluate(() => [window.App.Data.currentConfig.scoreType, !!document.getElementById('rp-deduct'), /点の札|その場の点/.test(document.getElementById('creator-inline-rules').textContent)].join('/'));
    await p.screenshot({ path: `${OUT}/host-pts-rules.png` });
    // サドンデスの間（sudden.js）は点が動かないので、どのルールでも出さない
    const sudden = await p.evaluate(() => JSON.stringify([{}, { scoreType: 'host' }, { hostPts: [10] }].map(c => window.App.RuleEngine.hostGive({ ...c, sudden: true }))));
    out.push(`rules=${has} ${seen.join(' ')} host=${host} サドンデス=${sudden}`);
    await p.close();
  }

  // 2・3. 司会者の画面
  const start = async (p, conf, q) => {
    await p.evaluate(([c, q]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [].concat(q) }); }, [conf, q]);
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, totalScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, totalScore: 0, isAlive: true }); }, room);
    for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
    return room;
  };
  const get = (p, room, k) => p.evaluate(([room, k]) => window.__fakeDb._get(`rooms/${room}/${k}`), [room, k]);
  {
    const p = await page(390, 844);
    const room = await start(p, { mode: 'nominate', scoreType: 'host', hostPts: [10, 15, -10], wrongDeduct: 5 }, { type: 'free_oral', q: 'Q', correct: ['a'] });
    await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(600);
    const shown = await p.evaluate(() => { const e = document.getElementById('hc-pts'); return e && !e.classList.contains('hidden') ? [...e.querySelectorAll('button')].map(x => x.textContent + (x.classList.contains('on') ? '*' : '')).join(' ') : 'hidden'; });
    await p.evaluate(() => window.App.Studio.updatePlayerScore('p0', true)); await p.waitForTimeout(600);
    const judged = `${await get(p, room, 'players/p0/periodScore')}点・正解${await get(p, room, 'players/p0/periodCorrect')}`;
    await p.screenshot({ path: `${OUT}/host-pts-host.png` });
    await p.evaluate(() => document.querySelector('#hc-pts [data-who="p1"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#hc-pts [data-d="15"]').click()); await p.waitForTimeout(600);
    const gift = await get(p, room, 'players/p1/ptsGift');
    const given = `はなこ${await get(p, room, 'players/p1/periodScore')} 札=${gift && gift.d}`;
    await p.evaluate(() => document.getElementById('hc-back').click()); await p.waitForTimeout(800);
    const back = await get(p, room, 'players/p1/periodScore');
    out.push(`host=${shown} 〇=${judged} ${given} 戻す=${back}`);
    await p.close();
  }
  {
    const look = () => { const e = document.getElementById('hc-pts'); return !e || e.classList.contains('hidden') ? '出ない' : [...e.querySelectorAll('[data-d]')].map(x => x.textContent).join(' '); };
    // 前に書いた札が配点と同じなら、出すのは1つだけ（2027-01-02 前は同じ「+3 −3」が2段に並んだ）。違う点の札は残る。ほかの数を打っても札は出たり消えたりせず、〇✕も動かない（2027-01-02 持ち主「ほかも全部はい」。前は隠れた札の段が戻って、〇✕が1段上へ動いた）。セットに入っている札は消えない
    for (const [name, extra] of [['何もなし', {}], ['なし', { hostPts: false }], ['同じ札', { hostPts: [3, -3] }], ['1つだけ同じ', { hostPts: [3, 5] }]]) {
      const p = await page(390, 844);
      await start(p, { mode: 'nominate', scoreType: 'uniform', uniformPts: 3, ...extra }, { type: 'free_oral', q: 'Q', correct: ['a'] });
      const at = () => p.evaluate(() => [...document.querySelectorAll('.hc-judge-btns button, #hc-pts [data-d], #hc-pts .hc-pts-n')].map(e => Math.round(e.getBoundingClientRect().top)).join());
      const first = await p.evaluate(look), y0 = await at(); await p.evaluate(() => window.App.HostConsole.typePts(7)); if (await at() !== y0) out.push(`NG ${name}: 打つと動く ${y0} → ${await at()}`);
      await p.evaluate(() => window.App.HostConsole.typePts(5)); if (await at() !== y0) out.push(`NG ${name}: 札と同じ数を打つと動く ${y0} → ${await at()}`); await p.evaluate(() => window.App.HostConsole.typePts(7));
      out.push(`${name}=${first}${extra.hostPts ? `>${await p.evaluate(look)}>${await p.evaluate(() => JSON.stringify(window.App.Data.currentConfig.hostPts))}` : ''}`);
      if (name === '何もなし') await p.screenshot({ path: `${OUT}/host-pts-default.png` });
      await p.close();
    }
  }

  // 4. 点を打つ（スマホは数字の盤、PCはキーボード）
  const Q2 = [1, 2].map(i => ({ type: 'free_oral', q: `Q${i}`, correct: ['a'] }));
  const look4 = (p) => p.evaluate(() => `${document.getElementById('hc-pts-n').value || '-'}(${document.getElementById('hc-pts-n').placeholder}) ${[...document.querySelectorAll('#hc-pts .hc-pts-pair [data-d]')].map(x => x.textContent).join(' ')}`);
  const at4 = (p) => p.evaluate(() => [...document.querySelectorAll('#hc-pts .hc-pts-n, #hc-pts .hc-pts-pair button')].map(x => { const r = x.getBoundingClientRect(); return [r.left, r.width, r.height, innerHeight - r.bottom].map(Math.round).join('+'); }).join(','));
  const nextQ = async (p) => { await p.evaluate(() => window.App.Studio.goNext()); await p.waitForTimeout(500); for (let i = 0; i < 4 && await p.evaluate(() => window.App.Studio.currentStepId) !== 2; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); } return p.evaluate(() => window.App.State.currentQIndex + 1); };
  for (const [name, conf] of [['司会', { mode: 'nominate', scoreType: 'host', hostPts: [20, 30, -20] }], ['一律', { mode: 'nominate', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 5 }]]) {
    const p = await page(390, 844, true);
    const room = await start(p, conf, Q2); await p.waitForTimeout(1500);
    const pts = async () => `${await get(p, room, 'players/p0/periodScore')}/${await get(p, room, 'players/p1/periodScore')}`;
    const log = [await look4(p)], where = [await at4(p)];
    if (name === '司会') log.push(await p.evaluate(() => { const c = getComputedStyle(document.getElementById('hc-pts-n')); return `二重の枠=${c.borderTopWidth} ${c.textAlign}`; }));
    const pad = async (keys) => { await p.locator('.hc-pts-n').tap(); await p.waitForTimeout(480); if (!(await p.evaluate(() => !!document.getElementById('np-ov')))) log.push('盤が出ない'); for (const k of keys) await p.evaluate((k) => document.querySelector(`#np-ov .np-k[data-k="${k}"]`).click(), k); if (name === '司会' && keys === '25') await p.screenshot({ path: `${OUT}/host-pts-pad.png` }); await p.evaluate(() => document.querySelector('#np-ov .np-ok').click()); await p.waitForTimeout(450); };
    const give = async (c) => { await p.locator(c).tap(); await p.waitForTimeout(500); };
    await pad('25'); log.push(await look4(p)); where.push(await at4(p));
    await p.screenshot({ path: `${OUT}/host-pts-typed-${name}.png` });
    await p.locator('#hc-pts [data-who="p1"]').tap(); await p.waitForTimeout(200);
    await give('.hc-pts-pair .up'); await give('.hc-pts-pair .up'); await give('.hc-pts-pair .down'); log.push(await pts());
    log.push(`札=${(await get(p, room, 'players/p1/ptsGift')).d}`);
    await p.evaluate(() => document.getElementById('hc-back').click()); await p.waitForTimeout(800); log.push(`戻す ${await pts()}`);
    if (name === '司会') { for (const d of [20, 30, -20]) await give(`.hc-pts-own [data-d="${d}"]`); log.push(`前の札 ${await pts()}`); }
    log.push(`第${await nextQ(p)}問 ${await look4(p)}`); where.push(await at4(p));
    await pad('7'); await pad(['clr']); log.push(`空 ${await look4(p)}`); await pad('0'); log.push(`0 ${await look4(p)}`);
    await pad('1234567'); log.push(`大きい ${await look4(p)}`); where.push(await at4(p));
    await p.evaluate(() => window.App.Studio.resetForNewRoom()); log.push(`次のセット=${await p.evaluate(() => window.App.HostConsole.ptsTyped())}`);
    out.push(`${name}: ${log.join(' | ')} 場所=${new Set(where).size === 1 ? '同じ' : where.join(' ')}`);
    await p.close();
  }
  {
    const p = await page(1280, 800);
    const room = await start(p, { mode: 'nominate', scoreType: 'uniform', uniformPts: 10 }, Q2); await p.waitForTimeout(1500);
    const log = [], step = () => p.evaluate(() => window.App.Studio.currentStepId);
    await p.click('#hc-pts-n'); await p.keyboard.type('1'); log.push(await look4(p));
    // 打っている途中で人が入っても、欄は作り直さない
    await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p2`).set({ name: 'けんた', periodScore: 0, totalScore: 0, isAlive: true }), room); await p.waitForTimeout(500);
    await p.keyboard.type('5'); log.push(await look4(p)); await p.keyboard.press('Enter'); await p.waitForTimeout(300); log.push(`Enterのあと 段=${await step()}`);
    await p.fill('#hc-pts-n', '-40'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); log.push(await look4(p));
    await p.screenshot({ path: `${OUT}/host-pts-pc.png` });
    // 欄にいるまま次の問題へ進んでも、前の数が欄だけに残らない
    await p.focus('#hc-pts-n'); await nextQ(p); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(200); log.push(`次 ${await look4(p)}`);
    out.push(`PC: ${log.join(' | ')}`);
    await p.close();
  }

  // 3'. パネル（10〜40点）: 打つまではマスの点に付いてくる。数だけ変わり、札の場所と大きさは同じ。〇の後も次を選ぶまでそのまま
  {
    const p = await page(390, 844);
    const A = [...'あいうえ'];
    await start(p, { mode: 'nominate', scoreType: 'uniform', uniformPts: 1 }, { type: 'multi', q: 'パネル', c: A, correct: A, panel: true, panels: A.map((a, i) => ({ label: a, answer: a, pts: (i + 1) * 10 })) });
    const see = () => p.evaluate(() => { const l = [...document.querySelectorAll('#hc-pts [data-d]')]; return { t: l.map(x => x.textContent).join(' '), at: l.map(x => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)}+${Math.round(r.width)}x${Math.round(r.height)}`; }).join(',') + '/' + Math.round(innerHeight - l[0].getBoundingClientRect().bottom) }; });
    await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(400);
    const s = [await see()];
    for (const i of [2, 3]) { await p.evaluate((i) => window.App.Studio.pbSelect(i), i); await p.waitForTimeout(400); s.push(await see()); }
    await p.evaluate(() => window.App.Studio.pbJudge(true)); await p.waitForTimeout(700); s.push(await see());
    out.push(`マスの点=${s.map(x => x.t).join('>')} 場所=${new Set(s.map(x => x.at)).size === 1 ? '同じ' : s.map(x => x.at).join(' ')}`);
    await p.close();
  }

  // 5. パネル（マスの点 10）
  {
    const p = await page(390, 844);
    const A = [...'あいうえ'];
    const Q = { type: 'multi', q: 'パネル', c: A, correct: A, panel: true, panels: A.map(a => ({ label: '', answer: a, pts: 10 })) };
    const room = await start(p, { mode: 'nominate', scoreType: 'host', hostPts: [10, 15, -10] }, Q);
    await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(500);
    await p.evaluate(() => window.App.Studio.pbSelect(0)); await p.waitForTimeout(200);
    await p.evaluate(() => window.App.Studio.pbJudge(true)); await p.waitForTimeout(700);
    const ok = await get(p, room, 'players/p0/periodScore');
    await p.evaluate(() => window.App.HostConsole.givePts('p1', 15)); await p.waitForTimeout(700);
    const st = await get(p, room, 'status');
    const own = ((st.pb || {}).owners || []).map(o => `${o.name}${o.n}`).join(',');
    out.push(`パネル〇=${ok} 盤の点=${own}`);
    await p.close();
  }

  // 6. 解答者のスマホ（入り直した時の古い分は出さない）・モニターには出さない
  {
    const m = await page(390, 844);
    const t = await m.evaluate(async () => {
      plShowGift({ d: 15, at: Date.now() - 60000 });
      const old = document.getElementById('pl-gift') ? 'ある' : 'なし';
      plShowGift({ d: 15, at: Date.now() });
      return `古い分=${old} 新しい分=${document.getElementById('pl-gift')?.textContent || 'なし'}`;
    });
    await m.screenshot({ path: `${OUT}/host-pts-player.png` });
    const mon = await m.evaluate(() => typeof (window.App.Viewer || {}).showPtsGift);
    out.push(`スマホ ${t} モニター=${mon === 'undefined' ? 'なし' : 'ある'}`);
  }
  console.log(out.join(' | '));
  await b.close();
})();
