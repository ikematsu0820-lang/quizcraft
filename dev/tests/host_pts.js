// 確認用: 司会者の点の札（ルールの「その場の点」・配点「司会が決める」 2026-12-28 持ち主）
//   1. ルールの画面に「司会が決める」と「その場の点」が出て、札の点を書ける
//   2. 司会が決める: 〇は正解の数だけ（点は0）、札で選んだ人に点・1つ戻るで戻る
//   3. 何も選んでいないセットは最初から札（配点と同じ ＋・−。書かない間は欄に「配点と同じ」）、「なし」のセットは司会者の画面に出さない（2026-12-31 持ち主「最初っから普通に入れておいて」）
//   4. パネル: マスの点も入れず、札の点が盤の横の点にも入る
//   5. 解答者のスマホに金の「+15点」（モニターには出さない 2026-12-28 持ち主）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (w, h) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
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
    // 最初から「札を出す」→「なし」→「札を出す」
    const box = () => { const i = document.getElementById('rp-host-pts'); return i ? i.value || i.placeholder : ''; };
    const first = await p.evaluate((f) => [document.getElementById('rp-host-on').value, eval(f)()].join(':'), `(${box})`);
    await p.evaluate(() => { const s = document.getElementById('rp-host-on'); s.value = 'off'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(400);
    const off = await p.evaluate(() => [JSON.stringify(window.App.Data.currentConfig.hostPts), !!document.getElementById('rp-host-pts')].join(':'));
    await p.evaluate(() => { const s = document.getElementById('rp-host-on'); s.value = 'on'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500);
    const on = await p.evaluate(box);
    await p.evaluate(() => { const i = document.getElementById('rp-host-pts'); i.value = '+10 ＋１５、−10'; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
    const typed = await p.evaluate(() => [JSON.stringify(window.App.Data.currentConfig.hostPts), document.getElementById('rp-host-pts').value].join(' '));
    // 書いた札を消すと「配点と同じ」に戻る（「司会が決める」を通っても、札の点を書き込まない）
    await p.evaluate(() => { const i = document.getElementById('rp-host-pts'); i.value = ''; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(200);
    const cleared = await p.evaluate(() => JSON.stringify(window.App.Data.currentConfig.hostPts) || 'なし');
    // 配点 › 司会が決める（減点の欄は出さない）
    await p.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="host"]')?.click()); await p.waitForTimeout(600);
    const host = await p.evaluate(() => [window.App.Data.currentConfig.scoreType, !!document.getElementById('rp-host-on'), !!document.getElementById('rp-host-pts'), !!document.getElementById('rp-deduct')].join('/'));
    const wrote = await p.evaluate(() => (JSON.stringify(window.App.Data.currentConfig.hostPts) || 'なし') + document.getElementById('rp-host-pts').value);
    await p.evaluate(() => document.getElementById('rp-host-pts')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/host-pts-rules.png` });
    out.push(`rules=${has} 最初=${first} なし=${off} on=${on} typed=${typed} 消す=${cleared} host=${host} 書き込み=${wrote}`);
    await p.close();
  }

  // 2・3. 司会者の画面
  const start = async (p, conf, q) => {
    await p.evaluate(([c, q]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [q] }); }, [conf, q]);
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
    for (const [name, extra] of [['何もなし', {}], ['なし', { hostPts: false }]]) {
      const p = await page(390, 844);
      await start(p, { mode: 'nominate', scoreType: 'uniform', uniformPts: 3, ...extra }, { type: 'free_oral', q: 'Q', correct: ['a'] });
      out.push(`${name}=${await p.evaluate(look)}`);
      if (name === '何もなし') await p.screenshot({ path: `${OUT}/host-pts-default.png` });
      await p.close();
    }
  }

  // 3'. パネル（10〜40点）: 札はマスの点に付いてくる。数だけ変わり、札の場所と大きさは同じ。〇の後も次を選ぶまでそのまま
  {
    const p = await page(390, 844);
    const A = [...'あいうえ'];
    await start(p, { mode: 'nominate', scoreType: 'uniform', uniformPts: 1 }, { type: 'multi', q: 'パネル', c: A, correct: A, panel: true, panels: A.map((a, i) => ({ label: a, answer: a, pts: (i + 1) * 10 })) });
    const see = () => p.evaluate(() => { const l = [...document.querySelectorAll('#hc-pts [data-d]')]; return { t: l.map(x => x.textContent).join(' '), at: l.map(x => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)}+${Math.round(r.width)}x${Math.round(r.height)}`; }).join(',') + '/' + Math.round(innerHeight - l[0].getBoundingClientRect().bottom) }; });
    await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(400);
    const s = [await see()];
    for (const i of [2, 3]) { await p.evaluate((i) => window.App.Studio.pbSelect(i), i); await p.waitForTimeout(400); s.push(await see()); }
    await p.evaluate(() => window.App.Studio.pbJudge(true)); await p.waitForTimeout(700); s.push(await see());
    out.push(`マスの札=${s.map(x => x.t).join('>')} 場所=${new Set(s.map(x => x.at)).size === 1 ? '同じ' : s.map(x => x.at).join(' ')}`);
    await p.close();
  }

  // 4. パネル（マスの点 10）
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

  // 5. 解答者のスマホ（入り直した時の古い分は出さない）・モニターには出さない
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
