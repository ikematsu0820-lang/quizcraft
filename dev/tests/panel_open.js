// 確認用: パネルで、だれも答えられないマスの正解だけを開けて次へ（2026-12-31 持ち主）— ジャンル×点・参加者2人
//   点・色・✕は付かない／次に選ぶ人／「1つ戻る」／押す所の場所が動かない／モニター・解答者の見え方。SHOT=フォルダ で写真
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const SHOT = process.env.SHOT || path.join(__dirname, 'out'); fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const G = ['発言', '炎上', '謝罪', '苦言'];
const P = G.flatMap((g, i) => [10, 20, 30, 40].map((n, j) => ({ label: g, pts: n, pq: `「${['まさか自分がこうなるとは', 'それは言っていません', '次はもっとうまくやります', '一度だけ話を聞いてほしい'][j]}」`, answer: ['山田太郎', '佐藤花子', '鈴木一郎', '高橋さくら', '田中実', '伊藤めぐみ', '渡辺健', '中村あおい', '小林誠', '加藤ゆり', '吉田翔', '山本ひかり', '井上大地', '木村かおり', '林勇気', '清水みなみ'][i * 4 + j] })));
const Q = { type: 'multi_oral', panel: true, panelStyle: 'board', panelQ: true, q: '問題発言クイズ', panels: P, c: P.map(x => x.answer), correct: P.map(x => x.answer) };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', w, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800); return p;
  };
  const bad = []; const is = (n, got, want) => { if (got !== want) bad.push(`${n}: ${got}（${want} のはず）`); };
  const start = async (w, h, conf, q = Q) => {
    const p = await page(w, h);
    await p.evaluate(([q, conf]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: conf, questions: [q] }); }, [q, conf]);
    await p.waitForTimeout(1200);
    await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['たろう', 'はなこ'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })); });
    await p.waitForTimeout(500);
    for (let i = 0; i < 8 && !(await p.evaluate(() => !!App.Studio._pb)); i++) { await p.evaluate(() => { const o = document.querySelector('.tos-ok'); if (o && o.offsetParent && !o.disabled) o.click(); else document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(600); }
    return p;
  };
  const st = (p) => p.evaluate(() => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`));
  const pts = (p) => p.evaluate(() => Object.values(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`)).map(x => x.periodScore || 0).join(','));
  const btn = (p) => p.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); return m.offsetParent ? m.textContent.trim() : ''; });
  const boardAt = (p) => p.evaluate(() => { const r = document.querySelector('#panel-console .pbc-grid').getBoundingClientRect(); return Math.round(r.top) + '/' + Math.round(r.height); });
  const ptsAt = (p) => p.evaluate(() => { const e = document.querySelector('#hc-pts:not(.hidden)'); return e ? Math.round(e.getBoundingClientRect().top) : 'なし'; });
  const tile = async (p, i) => { await p.evaluate(i => document.querySelector(`#panel-console [data-pb-idx="${i}"]`).click(), i); await p.waitForTimeout(500); };
  const buzz = async (p, id) => { await p.evaluate(id => { const n = Date.now(); window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update({ buzzTime: n, buzzPressAt: n }); }, id); await p.waitForTimeout(700); };
  const main = async (p) => { await p.click('#console-btn-phase-main'); await p.waitForTimeout(500); };
  // 「正解を表示」→ 窓の「表示する」
  const reveal = async (p) => { await main(p); await p.click('.qd-ov:not(.sh-out) .qd-ok'); await p.waitForTimeout(700); };
  const ng = async (p) => { await p.click('#hc-judge .hc-judge-ng'); await p.waitForTimeout(700); };
  let mon = null, monSt = [];
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const p = await start(w, h, { mode: 'buzz', panelWrong: 'keep' });
    const n = `早押し${w}`, shot = (k) => p.screenshot({ path: `${SHOT}/host-${w}-${k}.png` });
    is(`${n} 選ぶ前のボタン`, await btn(p), '');
    const at0 = await boardAt(p), pt0 = await ptsAt(p); await shot('1-before');
    await tile(p, 0); const at1 = await boardAt(p); await shot('2-selected');
    is(`${n} 選んだ後のボタン`, await btn(p), '正解を表示');
    is(`${n} 盤の場所`, at1, at0); is(`${n} 点の札の場所`, await ptsAt(p), pt0);
    await buzz(p, 'p0'); is(`${n} 判定の間のボタン`, await btn(p), ''); is(`${n} 判定の間の点の札`, await ptsAt(p), pt0); await shot('3-judging'); await ng(p);
    await buzz(p, 'p1'); await ng(p); // 2人とも誤答
    is(`${n} 誤答の後のボタン`, await btn(p), '正解を表示');
    if (w === 1280) monSt.push(await st(p));
    await main(p); is(`${n} 確かめ`, await p.evaluate(() => document.querySelector('.qd-msg')?.textContent), '正解を表示しますか？'); await shot('4-ask');
    is(`${n} 確かめの間は開かない`, String((await st(p)).pb.panels[0].answer ?? ''), '');
    await p.click('.qd-ov .qd-ok'); await p.waitForTimeout(700); await shot('5-opened');
    const s = await st(p); if (w === 1280) monSt.push(s);
    is(`${n} 開いた答え`, s.pb.panels[0].answer, '山田太郎');
    is(`${n} だれのマスでもない`, `${s.pb.panels[0].by || ''}${s.pb.panels[0].c || ''}`, '');
    is(`${n} ほかのマスは伏せたまま`, s.pb.panels.filter(x => x.answer).length, 1);
    is(`${n} 点`, await pts(p), '0,0'); is(`${n} 早押しに戻る`, s.isBuzzActive, true); is(`${n} 開いた後のボタン`, await btn(p), '');
    // 取り消し
    await p.click('#hc-back'); await p.waitForTimeout(700);
    const u = await st(p); is(`${n} 1つ戻る`, `${u.pb.sel}/${u.pb.panels[0].answer || ''}`, '0/');
    is(`${n} 戻した後のボタン`, await btn(p), '正解を表示');
    await p.context().close();
  }
  // 順番: たろうが選ぶ → 2人とも誤答で番が戻っても、開けた後ははなこの番
  for (const wrongs of [0, 1, 2]) {
    const p = await start(1280, 800, { mode: 'turn', panelWrong: 'keep' });
    const a = (await st(p)).currentAnswererName;
    await tile(p, 0); for (let i = 0; i < wrongs; i++) await ng(p);
    if (wrongs === 0) await p.screenshot({ path: `${SHOT}/host-1280-turn.png` });
    await reveal(p);
    const s = await st(p); is(`順番 誤答${wrongs}回の後の番`, s.currentAnswererName !== a && !!s.currentAnswererName, true); is(`順番 答え`, s.pb.panels[0].answer, '山田太郎');
    await p.context().close();
  }
  // 指名: 開けたら指名し直し
  { const p = await start(1280, 800, { mode: 'nominate', panelWrong: 'keep' }); await p.evaluate(() => App.Studio.nominatePlayer('p0')); await p.waitForTimeout(300); await tile(p, 0); await reveal(p); const s = await st(p); is('指名し直し', s.currentAnswerer ?? null, null); await p.context().close(); }
  // 正解者が次を選ぶ: 前の正解者のまま。1列ボーナスに数えない。最後の1枚なら、そのまま終わりへ
  {
    const L = [0, 1, 2].map(i => ({ label: '', answer: '答' + i, pq: '問' + i })), q = { type: 'multi_oral', panel: true, panelQ: true, q: '盤', panels: L, c: ['答0', '答1', '答2'], correct: ['答0', '答1', '答2'], design: { gridCols: 3, gridRows: 1 } };
    const p = await start(1280, 800, { mode: 'buzz', panelWrong: 'keep', panelPick: 'winner', panelLine: 5 }, q);
    await tile(p, 0); await buzz(p, 'p0'); await p.click('#hc-judge .hc-judge-ok'); await p.waitForTimeout(700);
    await tile(p, 1); await reveal(p); is('次に選ぶ人', (await st(p)).pb.chooserName, 'たろう');
    await tile(p, 2); await buzz(p, 'p0'); await p.click('#hc-judge .hc-judge-ok'); await p.waitForTimeout(700);
    const s = await st(p); is('1列ボーナス', String(s.pb.lines || ''), ''); is('最後', `${s.pb.finished}/${await btn(p)}`, 'true/最終結果へ');
    await p.context().close();
  }
  // モニター・解答者
  mon = await page(1920, 1080);
  await mon.evaluate(([q, s]) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(s); }, [Q, monSt[0]]);
  await mon.waitForTimeout(900); await mon.screenshot({ path: `${SHOT}/monitor-1-wrong.png` });
  await mon.evaluate(s => App.Viewer.render(s), monSt[1]); await mon.waitForTimeout(1200); await mon.screenshot({ path: `${SHOT}/monitor-2-opened.png` });
  const m = await mon.evaluate(() => { const t = [...document.querySelectorAll('.bq-done')]; return `${t.map(x => x.innerText.trim()).join(',')}|${document.querySelectorAll('.pbv-x').length}|${document.querySelectorAll('.pbv-shake').length}|${document.querySelectorAll('.pbv-qcard').length}`; });
  is('モニター 答え|✕|ゆれ|問題の枠', m, '山田太郎|0|0|0');
  console.log(bad.length ? 'panel open NG\n' + bad.join('\n') : 'panel open ok');
  await b.close();
})();
