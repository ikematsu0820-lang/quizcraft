// フリー（deck.js・deck_host.js）の進行: 画面だけ → 早押し → 選択を1つのセットで続けて進める
//   見る物: 画面ごとに解答権と点が切り替わる／「次を出す」で順に出る／モニターを開き直しても、「1つ戻る」でも、出た所のまま／
//   正解で出る・消える物／写真の多いセットを分けて送る／最後に最終結果へ行ける
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const L = require('./scene_real_lib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch(), bad = [], ok = (t, c, x) => { if (!c) bad.push(`${t}${x === undefined ? '' : ` ${JSON.stringify(x)}`}`); };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror', e => bad.push(`エラー ${e.message.slice(0, 200)}`));
  await p.goto(APP); await p.waitForTimeout(900);
  const { conf, look } = await L.pick(p, 'deck');
  const qs = JSON.parse(JSON.stringify([L.DECK.slide, L.DECK.buzz, L.DECK.choice])).map(q => ({ ...look, ...q }));
  // 写真を1枚 約1MB × 12枚（1回に送る大きさを超える）。背景も写真に
  for (let i = 0; i < 12; i++) qs.push({ ...look, ...JSON.parse(JSON.stringify(L.DECK.slide)), dk: { v: 1, items: [{ id: 'p', k: 'img', x: 0, y: 0, w: 1600, h: 900, src: `${L.IMG}<!--${String.fromCharCode(97 + i).repeat(1e6)}-->` }] } });
  await L.run(p, conf, qs, '見本のセット', null, 0);
  const st = () => p.evaluate(() => { const r = __sm.store.root.rooms['TEST-S1'], W = document.querySelector('#sm-real .h').contentWindow; return { ...r.status, mode: r.config.mode, pts: r.config.uniformPts, btn: W.document.getElementById('btn-phase-main').textContent, images: Object.values(r.images || {}).length, score: Object.values(r.players).map(x => x.periodScore) }; });
  const host = async (f, a) => { await p.evaluate(([f, a]) => { const W = document.querySelector('#sm-real .h').contentWindow, D = W.document, S = W.App.Studio; S._stepAt = 0; if (f === 'main') { const b = D.getElementById('btn-phase-main'); b.disabled = false; b.click(); } if (f === 'back') W.App.HostConsole.back(); if (f === 'early') [...D.querySelectorAll('button')].find(x => x.textContent.trim() === '先に正解を表示').click(); if (f === 'buzz') __sm.db.ref(`rooms/TEST-S1/players/${a}`).update({ buzzTime: 1 }); }, [f, a]); await p.waitForTimeout(450); };
  const see = () => p.evaluate(() => { const D = document.querySelector('#sm-real .m').contentWindow.document, e = D.getElementById('viewer-deck'); return e ? [...e.children].filter(x => x.firstElementChild).map(x => x.dataset.id).sort() : null; });
  let s = await st();
  ok('写真が全部届く', s.images === 13, s.images);
  ok('最初の画面はタイトル', s.step === 'standby' && s.btn === '始める', s);
  await host('main'); s = await st();
  ok('画面だけ: 一斉の側で、点は無い', s.step === 'reveal_q' && s.mode === 'normal' && !s.pts && s.dkStep === 0 && s.btn === '次を出す', s);
  ok('画面だけ: まだ出ていない物は映らない', (await see() || []).join() === 'a,s', await see());
  await host('main'); s = await st();
  ok('次を出す', s.dkStep === 1 && s.btn === '次の画面へ' && (await see()).join() === 'a,b,s', [s.dkStep, s.btn, await see()]);
  await p.evaluate(() => { const m = document.querySelector('#sm-real .m'); m.src = m.src; }); await p.waitForTimeout(1800);
  ok('モニターを開き直しても同じ所', (await see() || []).join() === 'a,b,s', await see());
  await host('back'); s = await st();
  ok('1つ戻る', s.dkStep === 0 && s.btn === '次を出す' && (await see()).join() === 'a,s', [s.dkStep, s.btn, await see()]);
  await host('main'); await host('main'); s = await st();
  ok('早押しの画面: 早押し・20点', s.qIndex === 1 && s.mode === 'buzz' && s.pts === 20 && s.dkStep === 0 && s.isBuzzActive, s);
  await host('main'); ok('早押し: ヒントが出る', (await see()).join() === 'a,h,i', await see());
  await host('buzz', 's2'); await p.waitForTimeout(500); s = await st();
  ok('早押し: 押した人が出る', s.currentAnswerer === 's2' && (await see()).includes('w'), [s.currentAnswerer, await see()]);
  await p.evaluate(() => { const W = document.querySelector('#sm-real .h').contentWindow, H = W.App.HostConsole; W.document.querySelector('#hc-judge .hc-judge-ok').click(); }); await p.waitForTimeout(1600);
  s = await st(); if (s.step !== 'reveal_correct') { await host('main'); s = await st(); }
  ok('早押し: 正解で20点・正解の物が出る', s.step === 'reveal_correct' && s.score[1] === 21 && (await see()).includes('n'), [s.step, s.score, await see()]);
  await host('main'); s = await st();
  ok('選択の画面: 一斉・10点', s.qIndex === 2 && s.mode === 'normal' && s.pts === 10 && s.btn === '次を出す', s);
  await p.evaluate(() => [0, 1, 0, 1].forEach((a, i) => __sm.db.ref(`rooms/TEST-S1/players/s${i + 1}`).update({ lastAnswer: a, answerTime: 1000 + i }))); await p.waitForTimeout(1100); // 出た直後の1.2秒は押しても効かない
  await host('early'); await p.evaluate(() => document.querySelector('#sm-real .h').contentWindow.document.querySelector('.qd-ov:not(.sh-out) .qd-ok')?.click()); await p.waitForFunction(() => __sm.store.root.rooms['TEST-S1'].status.step === 'reveal_correct', null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(700); s = await st(); // 早い時は確かめが出る
  ok('先に正解を表示', s.step === 'reveal_correct' && !(await see()).includes('b'), [s.step, await see()]);
  ok('選択: 当てた人だけ10点', s.score.join() === [3, 31, 2, 10].join(), s.score);
  const on = await p.evaluate(() => { const D = document.querySelector('#sm-real .m').contentWindow.document; return [D.querySelector('.dk-choice.on')?.textContent, D.querySelectorAll('.dk-choice.dim').length]; });
  ok('選択: 正解だけ光る', /ゾウ/.test(on[0] || '') && on[1] === 3, on);
  for (let i = 0; i < 12; i++) await host('main');
  s = await st(); ok('最後の画面', s.qIndex === 14 && s.btn === '最終結果へ', [s.qIndex, s.btn]);
  ok('写真が映る', await p.evaluate(() => { const i = document.querySelector('#sm-real .m').contentWindow.document.querySelector('#viewer-deck img'); return !!i && i.naturalWidth > 0; }));
  await host('main'); await p.waitForTimeout(400); s = await st();
  ok('最終結果', s.step === 'final_ranking' && /発表/.test(s.btn), [s.step, s.btn]);
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `deck play NG ${bad.length}` : 'deck play ok');
  process.exit(bad.length ? 1 : 0);
})();
