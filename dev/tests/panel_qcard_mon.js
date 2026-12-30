// 確認用: パネルの問題をモニターに出す形と、誤答で閉じたマスの正解（2026-12-29 持ち主）
//   ・冒頭文のパネル（表に冒頭文、選ぶと全文）: 問題は上の帯の下いっぱい。番号と冒頭文は出さない。長い文も枠からはみ出さない
//   ・誤答のパネル「答えを表示」＋正解後の表「済」: 誤答したマスに、次のパネルを選ぶまで正解を出す
//   出力: 1920×1080 と 1280×800 の判定（枠=帯の下 文=収まる 番号=なし）と、閉じたマスの中身
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await h.addInitScript({ path: FAKEFB });
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const LONG = '「taonini」「Molynk」「Mellojoy」などのブランドで知られる、握って感触を楽しむ柔らかいおもちゃのことをなんというでしょう。';
  const P = [
    { label: '京都テルサホールで行われた、', pq: '京都テルサホールで行われた、日本最大級のボードゲームの祭典を何というでしょう？', answer: 'ゲームマーケット' },
    { label: '「taonini」「Molynk」', pq: LONG, answer: 'スクイーズ' },
    { label: '6月9日に86歳で亡くなった', pq: '6月9日に86歳で亡くなった、「ルパン三世」の作者として知られる漫画家はだれでしょう？' + '（長い文の確かめ）'.repeat(3), answer: 'モンキー・パンチ' },
    { label: 'やすまったり', pq: '東京都葛飾区で運営されている、銭湯を改装した宿の名前は？', answer: 'やすまったり' },
  ];
  const Q = { type: 'multi_oral', q: 'パネルクイズ', c: P.map(p => p.answer), correct: P.map(p => p.answer), panel: true, panelQ: true, panels: P, design: { gridRows: 2, gridCols: 2 } };
  const CONF = { mode: 'buzz', panelOpen: 'done', panelWrong: 'close' };
  await h.evaluate(([Q, CONF]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: CONF, questions: [Q] }); }, [Q, CONF]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.addInitScript({ path: FAKEFB });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const show = async () => {
    const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
    await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
    await m.waitForTimeout(700);
  };
  // 問題の枠: 帯の下から下の端まで・文が枠の中・番号や冒頭文の見出しがない
  const card = () => m.evaluate(() => {
    const c = document.querySelector('.pbv-qcard'), th = document.querySelector('.pbv-theme'), t = c && c.querySelector('.pbv-qtext'), pbv = document.querySelector('.pbv');
    if (!c || !t) return '枠=なし';
    const cr = c.getBoundingClientRect(), tr = t.getBoundingClientRect(), hr = th.getBoundingClientRect(), vr = pbv.getBoundingClientRect();
    const below = cr.top >= hr.bottom - 1 && cr.top - hr.bottom < vr.height * 0.04 && vr.bottom - cr.bottom < vr.height * 0.05;
    const fits = tr.top >= cr.top - 1 && tr.bottom <= cr.bottom + 1 && t.scrollWidth <= t.clientWidth + 1;
    const head = c.querySelector('.pbv-qhead, .pbv-qno');
    return `枠=${below ? '帯の下' : 'ずれ'} 文=${fits ? '収まる' : 'はみ出す'} 番号=${head ? 'あり' : 'なし'}`;
  });
  const t = Date.now();
  const res = [];
  for (const [i, tag] of [[1, 'long'], [2, 'longer']]) {
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t + i]);
    await h.waitForTimeout(600);
    await h.evaluate((i) => window.App.Studio.pbSelect(i), i); await h.waitForTimeout(300);
    for (const [w, hh] of [[1920, 1080], [1280, 800]]) {
      await m.setViewportSize({ width: w, height: hh });
      await show();
      if (process.env.SHOTDIR) await m.screenshot({ path: `${OUT}/qcard-${tag}-${w}x${hh}.png` });
      res.push(`${tag} ${w} ${await card()}`);
    }
    if (i === 1) {
      // 誤答 → 閉じたマスに正解（次のパネルを選ぶまで）
      await h.evaluate(() => window.App.Studio.pbJudge(false)); await h.waitForTimeout(700);
      await m.setViewportSize({ width: 1920, height: 1080 });
      await show();
      if (process.env.SHOTDIR) await m.screenshot({ path: `${OUT}/wrong-closed-1920x1080.png` });
      const cell = await m.evaluate(() => (document.querySelectorAll('.pbv-panel')[1] || {}).innerText.replace(/\s+/g, ''));
      res.push(`誤答の後: ${/スクイーズ/.test(cell) ? '正解あり' : '正解なし'}`);
      if (process.env.SHOTDIR) { await m.waitForTimeout(1200); await m.screenshot({ path: `${OUT}/wrong-closed-after-1920x1080.png` }); }
    }
  }
  // 次のパネルを選んだら、閉じたマスは「済」に戻る
  await show();
  const cell2 = await m.evaluate(() => (document.querySelectorAll('.pbv-panel')[1] || {}).innerText.replace(/\s+/g, ''));
  res.push(`次を選んだ後: ${/スクイーズ/.test(cell2) ? '正解あり' : '済'}`);
  console.log(res.join(' | '));
  await b.close();
})();
