// 確認用: 作る画面の絵（右上の小さなモニター・プレビュー）は、まだ空の欄も見本の字で出し、数がいつも書く欄と同じ（2026-12-31 持ち主「はい！」— 前は1つ書くと絵もその1つだけになった）
//   ・択一・並べ替え・連想・ドボン・競馬・流れる4択。欄を足す・消すと、絵の数も同じだけ変わる。書いた字は書いた場所に出る（B に書いたら絵も B）
//   ・見本の字は、保存する中身・再生（お試し）・本番のモニターに入らない
//   ・見本の字を決めるのは monitor_stage.js の Samples だけ
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.resolve(__dirname, '../..');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 形式選びのカード: 見本の字の頭（ドボンは無し — 空のカードは本番でも番号だけの札なので、そのまま。dobon_blank.js）
const TYPES = { choice: '選択肢', sort: '項目', assoc_group: 'ヒント', card_game: null, rank_pick: '候補', rank_hb: '候補', slide_flow: '選択肢', slide_two: '言葉' };
const SAMPLE = /選択肢[A-Z]|項目[A-Z]|候補[A-Z]|ヒント\d|カード\d|言葉\d|左のグループ|ここに問題文が入ります/;
(async () => {
  let bad = 0;
  const ng = (t, w) => { bad++; console.log(`NG  ${t}: ${w}`); };
  // 見本の字の元は1か所
  const src = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && /ここに問題文が入ります/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  if (src.join() !== 'monitor_stage.js') ng('元', `見本の字が ${src.join('・')} にある`);
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (mob) => {
    const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => ng('エラー', e.message));
    await p.goto(APP); await p.waitForTimeout(900);
    return p;
  };
  // 書く欄（行）と、絵に出ている選択肢
  const rows = (p) => p.evaluate(() => App.ItemImage.rows().map(r => (r.querySelector(App.ItemImage.ROWS[App.ItemImage.kind(App.Creator.currentType)][1]).value || '').trim()));
  const pic = (p, s) => p.evaluate((s) => {
    const d = document.querySelector(s + ' iframe')?.contentDocument;
    return d ? [...d.querySelectorAll('.c-area .choice-item')].map(e => (e.querySelector('.choice-text, .c-label, .choice-label') || e).textContent.trim()) : [];
  }, s);
  const put = (p, i, v) => p.evaluate(([i, v]) => { const II = App.ItemImage, e = II.rows()[i].querySelector(II.ROWS[II.kind(App.Creator.currentType)][1]); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [i, v]);
  // （連想はモニターが札に「ヒント1」と付けるので、2つ目の「ヒント1」が見本の字）
  // 絵は少し遅れて描くので、行と同じになるまで待つ（6秒）
  const same = async (p, name, t, stage = '#cp-thumb-stage') => {
    const want = await rows(p), mix = /sort|rank/.test(t); // 並べ替えと予想は、本番と同じく混ぜた順で出る
    let got = [], why = '';
    for (let i = 0; i < 30; i++) {
      got = await pic(p, stage);
      if (/^slide_/.test(t)) { // 1つずつ流れるので、選択肢の数は下の点の数で見る
        const n = await p.evaluate((s) => document.querySelector(s + ' iframe')?.contentDocument?.querySelectorAll('.fl-dots i').length || 0, stage);
        why = n === want.length ? '' : `数 絵${n} 行${want.length}`;
        if (!why) return;
        await p.waitForTimeout(200); continue;
      }
      const empty = TYPES[t] ? want.filter(x => !x).length : 0;
      why = got.length !== want.length ? `数 絵${got.length} 行${want.length}`
        : got.filter(x => (x.match(new RegExp(TYPES[t] || SAMPLE.source, 'g')) || []).length > (t === 'assoc_group' ? 1 : 0)).length !== empty ? `見本 ${got} ← ${empty}つ`
        : !want.every((x, k) => !x || (mix ? got.some(g => g.includes(x)) : got[k].includes(x))) ? `場所 ${got} ← ${want}` : '';
      if (!why) return;
      await p.waitForTimeout(200);
    }
    ng(`${t} ${name}`, why);
  };
  const run = async (t) => {
    const p = await open(false);
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(400);
    await same(p, '書く前', t);
    const n0 = (await rows(p)).length, sz = () => p.evaluate(() => ['rows', 'cols'].map(k => (document.getElementById('ig-' + k) || {}).value).join('×')), sz0 = await sz();
    await put(p, 1, 'にばんめ'); await p.waitForTimeout(300);
    if (await sz() !== sz0) ng(t, `1つ書いたら縦×横が ${sz0} → ${await sz()}`); // 絵と同じ数え方 await same(p, '2つ目だけ書いた', t);
    if (t === 'choice') await p.screenshot({ path: `${OUT}/sample-rows.png` });
    await p.evaluate(() => document.querySelector('#ig-wrap .pbg-size-f:last-child .rp-step[data-step="1"]').click()); await p.waitForTimeout(200);
    if ((await rows(p)).length !== n0 + 1) ng(t, '欄が増えない'); await same(p, '足した', t);
    await p.evaluate(() => { const r = App.ItemImage.rows(); [...r[r.length - 1].querySelectorAll('button')].filter(x => /^[×✕]$/.test(x.textContent.trim()) || /削除/.test(x.title + x.getAttribute('aria-label'))).pop().click(); }); await p.waitForTimeout(200);
    if ((await rows(p)).length !== n0) ng(t, '欄が減らない'); await same(p, '消した', t);
    // 大きなプレビューも同じ
    await p.evaluate(() => App.Preview.open()); await p.waitForTimeout(500); await same(p, 'プレビュー', t, '#pv-ov .pv-monitor');
    // 再生に渡す問題・保存する問題には入らない（1つ目と3つ目だけ書いて、正解も入れる）
    await put(p, 1, ''); await put(p, 0, 'いち'); await put(p, 2, 'さん');
    const got = await p.evaluate(async () => {
      const set = (e, v) => { if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
      const rs = App.ItemImage.rows(), order = (i, v) => set(rs[i].querySelector('.sort-order-input'), v);
      const chk = rs[2].querySelector('.choice-correct-chk'); if (chk) { chk.checked = true; chk.dispatchEvent(new Event('change', { bubbles: true })); }
      order(0, 2); order(2, 1);
      [0, 2].forEach(i => { const s = rs[i].querySelector(`.two-pick [data-side="${i / 2}"]`); if (s) s.click(); }); // 流れる2択: 1つ目は左、3つ目は右
      set(document.getElementById('creator-assoc-answer'), '答え');
      await new Promise(r => setTimeout(r, 300));
      const T = App.Trial, was = T.open; let play = null;
      App.Preview.close(); App.Preview.open(); T.open = (q) => { play = q; }; document.querySelector('#pv-ov .pv-play').click(); T.open = was;
      const D = App.Dialog, al = D.alert; let said = ''; D.alert = (m) => { said = m; }; T.open(); D.alert = al; // 問題文が空なら始めない
      const draw = App.MonitorStage.source(); // 絵の方の正解は、行の場所のまま
      const ans = (q) => [].concat(q.sides ? q.c.filter((x, i) => q.correct[i] === '1' && !/^言葉/.test(x)) : q.type === 'sort' ? String(q.correct).split('').map(c => q.c[c.charCodeAt(0) - 65]) : q.type === 'choice' ? q.correct.map(k => q.c[k]) : q.correct);
      const out = { play: JSON.stringify([play.q, play.c]), said, drawAns: ans(draw.questions[draw.at]) };
      set(document.getElementById('question-text'), '問題です');
      const save = App.Creator.getData();
      return { ...out, save: JSON.stringify([save.q, save.c]), n: save.c.length, saveAns: ans(save), playN: play.c.length };
    });
    const n = TYPES[t] ? 2 : n0;
    if (SAMPLE.test(got.play) || got.playN !== n) ng(t, `再生 ${got.play}`);
    if (SAMPLE.test(got.save) || got.n !== n) ng(t, `保存 ${got.save}`);
    if (!/問題文/.test(got.said)) ng(t, `問題文が空なのに始まる（${got.said}）`);
    const want = t === 'assoc_group' ? '答え' : /sort|rank/.test(t) ? 'さん,いち' : 'さん';
    if (got.saveAns.join() !== want || got.drawAns.join() !== want) ng(t, `正解 保存=${got.saveAns} 絵=${got.drawAns} ← ${want}`);
    await p.context().close();
  };
  // 本番のモニター: 書いた物だけの択一を始める
  const live = async () => {
    const p = await open(true); // スマホで作っても同じ
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click(); }); await p.waitForTimeout(900);
    await p.evaluate(() => { document.querySelector('#ps-overlay .ps-go')?.click(); }); await p.waitForTimeout(400);
    await p.evaluate(() => { if (App.CreatorMobile.screen !== 'edit') App.CreatorMobile.showEdit(null); }); await p.waitForTimeout(400);
    await put(p, 0, 'いち'); await put(p, 1, 'に');
    const n = (await rows(p)).length, look = await p.evaluate(() => { const s = App.MonitorStage.source(); return s.questions[s.at].c.length; });
    if (look !== n) ng('スマホ', `絵 ${look} 行 ${n}`);
    const st = await p.evaluate(async () => {
      const q = document.getElementById('question-text'); q.value = '問題です'; q.dispatchEvent(new Event('input', { bubbles: true }));
      const ck = document.querySelector('.choice-correct-chk'); ck.checked = true; ck.dispatchEvent(new Event('change', { bubbles: true }));
      const s = JSON.parse(JSON.stringify(App.CreatorMobile.dress(App.Creator.getData()))); window.open = () => null;
      App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [s] }); await new Promise(r => setTimeout(r, 1200));
      return JSON.stringify(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/questions`));
    });
    if (SAMPLE.test(st) || !/いち/.test(st || '')) ng('本番', String(st).slice(0, 300));
    await p.context().close();
  };
  const q = [...Object.keys(TYPES).map(t => () => run(t)), live];
  await Promise.all([0, 1, 2].map(async () => { while (q.length) await q.shift()(); }));
  await b.close();
  console.log(bad ? `NG ${bad}` : 'sample rows ok');
  if (bad) process.exit(1);
})();
