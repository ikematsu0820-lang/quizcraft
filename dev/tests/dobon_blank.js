// 確認用: ドボンの何も書いていないカードも、番号だけの札で本番に並ぶ（2027-01-01 持ち主「番号だけで出す」— 前は保存する時に、付けた印ごと消えていた）
//   作る画面（スマホ・PC）で20枚のうち1枚だけ書いて、空のカードにもドボンを付ける → 保存 → 司会者・解答者・モニターで、枚数・番号・ドボンが同じ
//   どこかの画面が空の行を別に数えると、ここで落ちる。ドボンでない択一の空の行は、今までどおり入れない
//   SHOT=フォルダ で写真も撮る
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const SHOT = process.env.SHOT || ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = [];
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad.push(`${name}: ${g} ／ ほしい ${w}`); };
const NAMES = Array.from({ length: 20 }, (_, i) => (i === 1 ? 'りんご' : String(i + 1))); // 2番だけ書く
const shot = (p, n) => SHOT ? p.screenshot({ path: path.join(SHOT, `番号だけ-${n}.png`) }) : null;
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = async (w, h) => {
    const phone = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => console.log('ERR', w, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; });
    return p;
  };
  const make = async (p, type) => {
    await p.evaluate((t) => { App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(400);
    await p.evaluate(() => { const M = App.CreatorMobile; if (M.isMobile() && M.screen !== 'edit') M.showEdit(null); }); await p.waitForTimeout(600);
  };
  let q = null;
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    let p = await page(w, h); const t = (s) => `${w} ${s}`;
    await make(p, 'card_game');
    const r = await p.evaluate(() => {
      const R = [...document.querySelectorAll('#creator-choices-list .choice-row')];
      document.getElementById('question-text').value = 'ドボンを避けて選べ';
      const x = R[1].querySelector('.choice-text-input'); x.value = 'りんご'; x.dispatchEvent(new Event('input', { bubbles: true }));
      [2, 18].forEach(k => { const c = R[k].querySelector('.choice-correct-chk'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
      document.getElementById('choice-shuffle-chk').checked = false; // 場所を比べるので混ぜない
      const s = App.Creator.getData(), v = App.Creator._readFormDataForPreview(), d = App.MonitorStage.source(), m = d.questions[d.at];
      return { q: s, save: [s.c.length, s.c[1], s.correct], read: [v.c.length, v.correct], pic: [m.c.length, m.c.filter(Boolean), m.correct], miss: App.QuizCheck.missing(s), tags: App.CreatorScript.listTags(s).filter(x => x.on).map(x => x.s) };
    });
    eq(t('保存'), r.save, [20, 'りんご', [2, 18]]); eq(t('書く画面の読み取り'), r.read, [20, [2, 18]]); eq(t('右上の絵'), r.pic, [20, ['りんご'], [2, 18]]);
    eq(t('未完成でない'), r.miss, []); eq(t('一覧の札'), r.tags, ['3', '19']);
    // 追加して開き直しても、枚数と印が同じ
    await p.evaluate((q) => { App.Data.createdQuestions = [JSON.parse(JSON.stringify(q))]; const M = App.CreatorMobile; if (M.isMobile()) M.showEdit(0); else App.Creator.edit(0); }, r.q); await p.waitForTimeout(700);
    eq(t('開き直し'), await p.evaluate(() => { const s = App.Creator.getData(); return [document.querySelectorAll('#creator-choices-list .choice-row').length, s.c.length, s.correct]; }), [20, 20, [2, 18]]);
    q = q || r.q;
    // 枚数を減らす時、印だけ付けた空の札が消えるなら確かめる（黙って消さない）
    eq(t('減らす時'), await p.evaluate(async () => { const C = App.Creator; let say = ''; const was = App.Dialog.confirm; App.Dialog.confirm = async (x) => { say = x; return false; }; const r = await App.ItemGrid.setCount(C, 18); App.Dialog.confirm = was; return [r, say, C.getData().c.length]; }), [false, '19の中身も消しますか？', 20]);
    // 絵だけのカードと空のカードが混ざっても、絵の場所がずれない
    eq(t('絵の場所'), await p.evaluate(() => { const R = App.ItemImage.rows(); R[5]._img = 'data:image/png;base64,AAAA'; const s = App.Creator.getData(); return [s.cImg.length, s.cImg.findIndex(Boolean)]; }), [20, 5]);
    // まとめて編集: 番号だけのカードは番号で並ぶ。番号を言葉に替えた所だけ書いたカードになり、残りは番号だけのまま、印も同じ
    eq(t('まとめて編集'), await p.evaluate(async (q) => {
      const C = App.Creator, D = App.Data; C.editingIndex = null; D.createdQuestions = [JSON.parse(JSON.stringify(q))]; C._bulkDraft = {}; C._bulkMode = 'edit'; C.renderBulkPanel();
      const ta = document.getElementById('creator-bulk-input'), was = ta.value.split('\n'); ta.value = was.map((l, i) => (i === 5 ? 'みかん' : l)).join('\n'); ta.oninput(); await C.runBulkEdit();
      const s = D.createdQuestions[0]; return [was.slice(0, 4), was.length, s.c.length, s.c.map((x, i) => (x ? i + x : '')).filter(Boolean), s.correct];
    }, q), [['ドボンを避けて選べ', '1', 'りんご', '*3'], 21, 20, ['1りんご', '4みかん'], [2, 18]]);
    await p.context().close();
    // 択一の空の行は、今までどおり入れない
    p = await page(w, h); await make(p, 'choice');
    eq(t('択一の空の行'), await p.evaluate(() => { const rows = () => [...document.querySelectorAll('#creator-choices-list .choice-row')]; for (let k = rows().length; k < 4; k++) App.ItemGrid.addOne(); const R = rows(); document.getElementById('question-text').value = 'x'; [0, 3].forEach(k => { R[k].querySelector('.choice-text-input').value = 'c' + k; }); R[3].querySelector('.choice-correct-chk').checked = true; const s = App.Creator.getData(); return [s.c, s.correct]; }), [['c0', 'c3'], [1]]);
    await p.context().close();
  }

  // ---------- 本番: 作る画面が保存した問題を、そのまま部屋へ ----------
  const H = await page(390, 844);
  await H.evaluate((q) => App.Studio.quickStart({ title: 'T', config: { mode: 'turn', cdEnd: 'dobon' }, questions: [q] }), q); await H.waitForTimeout(1200);
  const room = await H.evaluate(() => App.State.currentRoomId);
  await H.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players`).set({ a: { name: '赤井', periodScore: 0, isAlive: true }, b: { name: '青木', periodScore: 0, isAlive: true } }), room); await H.waitForTimeout(600);
  await H.evaluate(() => { const x = [...document.querySelectorAll('#turn-order-setup button')].find(x => x.textContent.includes('順番を確定')); if (x) x.click(); }); await H.waitForTimeout(400);
  for (let i = 0; i < 6; i++) { if ((await H.evaluate(() => App.Studio.currentStepId)) === 2) break; await H.evaluate(() => document.getElementById('console-btn-phase-main').click()); await H.waitForTimeout(500); }
  const live = await H.evaluate(() => JSON.parse(JSON.stringify(App.Data.studioQuestions[0])));
  eq('部屋の問題', [live.c.length, live.correct], [20, [2, 18]]);
  eq('司会者', await H.evaluate(() => [...document.querySelectorAll('#console-card-correct .hc-choice')].map(e => `${e.querySelector('b').textContent}${e.classList.contains('trap') ? '!' : ''}`)), NAMES.map((_, i) => `${i + 1}${[2, 18].includes(i) ? '!' : ''}`));
  eq('正解の字', await H.evaluate(() => App.Studio.getAnswerString(App.Data.studioQuestions[0])), '3 / 19');
  await shot(H, '司会者'); await H.context().close();

  for (const [w, h] of [[390, 844], [375, 667], [844, 390]]) {
    const P = await page(w === 844 ? 390 : w, w === 844 ? 844 : h);
    await P.setViewportSize({ width: w, height: h });
    const r = await P.evaluate(async (q) => {
      window.__fakeDb.ref('rooms/R/players/me').set({ name: 'あなた', periodScore: 0 });
      document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); ['player-game-view', 'player-quiz-area'].forEach(k => document.getElementById(k).classList.remove('hidden'));
      roomConfig = { mode: 'turn' }; myRoomId = 'R'; myPlayerId = 'me'; localStatus = { step: 'answering', qIndex: 0, takenChoices: [4] }; currentQuestion = q;
      renderPlayerQuestion(q, 'R', 'me'); await new Promise(r => setTimeout(r, 300));
      const B = [...document.querySelectorAll('#player-input-container .answer-btn')], seen = (e) => !!e && getComputedStyle(e).display !== 'none' && parseFloat(getComputedStyle(e).fontSize) > 0;
      return { wide: B.length && B[0].offsetWidth > 40, names: B.map(x => x.querySelector('.choice-text').textContent), no: B.map((x, i) => (seen(x.querySelector('.choice-prefix')) ? i : -1)).filter(i => i >= 0), cut: B.filter(x => { const r = x.getBoundingClientRect(); return (innerWidth > innerHeight && r.bottom > innerHeight) || [...x.children].some(c => { const k = c.getBoundingClientRect(); return k.width && (k.top < r.top - 1 || k.bottom > r.bottom + 1 || k.left < r.left - 1 || k.right > r.right + 1); }); }).length, map: [...document.getElementById('player-quiz-area').children, document.getElementById('player-quiz-area')].map(e => `${e.id}.${e.className} ${Math.round(e.getBoundingClientRect().top)}+${e.offsetHeight}`), res: [plChoiceText(q, 2), plChoiceText(q, 1)].map(x => x.replace(/<[^>]*>/g, '')) };
    }, live);
    if (process.env.SHOW) console.log(w, r.map.join(' | '));
    eq(`解答者 ${w} 見えている`, r.wide, true); eq(`解答者 ${w}`, r.names, NAMES); eq(`解答者 ${w} 左上の番号は書いた札だけ`, r.no, [1]); eq(`解答者 ${w} はみ出し`, r.cut, 0); eq(`解答者 ${w} 結果の字`, r.res, ['3', '2りんご']);
    await shot(P, `解答者-${w}`);
    eq(`解答者 ${w} 押した番号`, await P.evaluate(async () => { document.querySelectorAll('#player-input-container .answer-btn')[2].click(); await new Promise(r => setTimeout(r, 400)); return (window.__fakeDb._get('rooms/R/players/me') || {}).lastAnswer; }), 2);
    await P.context().close();
  }

  const M = await page(1280, 720);
  const mon = (st) => M.evaluate((st) => App.Viewer.render({ qIndex: 0, ...st }), st);
  await M.evaluate((q) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'turn' }; V.questions = [q]; V.roomId = 'R'; }, live);
  await mon({ step: 'standby' }); await mon({ step: 'answering', takenChoices: [] }); await M.waitForTimeout(1500); await shot(M, 'モニター');
  const cards = () => M.evaluate(() => { const A = document.querySelector('#viewer-main-text .c-area').getBoundingClientRect(); return [...document.querySelectorAll('#viewer-main-text .choice-item')].map(e => { const c = e.cloneNode(true); c.querySelectorAll('.dt-tag, .dt-who, .dt-side').forEach(x => x.remove()); const r = e.getBoundingClientRect(); return `${c.textContent.replace(/\s+/g, '')}${r.bottom > innerHeight || r.right > innerWidth || r.height < 20 ? '（はみ出し）' : ''}`; }); });
  const mid = () => M.evaluate(() => [...document.querySelectorAll('#viewer-main-text .choice-item.is-no > span:first-child')].filter(s => { const g = document.createRange(); g.selectNodeContents(s); const a = g.getBoundingClientRect(), b = s.parentElement.getBoundingClientRect(); return Math.abs((a.left + a.right - b.left - b.right) / 2) > 2; }).length);
  const WANT = NAMES.map((x, i) => (i === 1 ? '2りんご' : x));
  eq('モニター 問題', await cards(), WANT); eq('モニター 番号は真ん中', await mid(), 0);
  await mon({ step: 'answering', takenChoices: [0, 2], takenBy: { 2: '赤井' } }); await M.waitForTimeout(2500); await shot(M, 'モニター-引いた後');
  eq('モニター 引いた後', await cards(), WANT); eq('モニター 引いた後も番号は真ん中', await mid(), 0); eq('モニター 印', await M.evaluate(() => [...document.querySelectorAll('#viewer-main-text .choice-item')].map((e, i) => (e.querySelector('.dt-tag') ? i + e.querySelector('.dt-tag').textContent : '')).filter(Boolean)), ['0セーフ', '2ドボン']);
  await mon({ step: 'reveal_correct', takenChoices: [0, 2], takenBy: { 2: '赤井' } }); await M.waitForTimeout(1500); await shot(M, 'モニター-正解');
  eq('モニター 正解', await cards(), WANT);
  await b.close();
  console.log(bad.length ? `dobon blank NG\n${bad.join('\n')}` : 'dobon blank ok');
  if (bad.length) process.exit(1);
})();
