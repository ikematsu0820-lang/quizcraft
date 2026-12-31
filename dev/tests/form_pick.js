// 確認用: パネル・カード・予想・スライドショーは形式選びで形を選び、書く画面には切り替えを並べない（form_pick.js 2026-12-31 持ち主が4問とも「はい」）
//   ・書く画面の上に形の名前だけ。押すと絵のシートで替えられる。閉じたら今の形のまま
//   ・1対1 ⇄ 多答は中身がそのまま残る（問題文は多答の間も行に持っておく）。ジャンル×点・カードは、保存した後は名前だけ（押せない）
//   ・続けて作る2問目は、直前の盤と同じ形・解答形式
//   ・「マスの表」「解答形式」はルール。見出しの欄は、マスの表が「見出し」の時だけ（書いた字は消さない）
//   ・一覧の「まとめ作成」は1対1では出さない
//   ・前の「問題が表」のセット（panelFront 無し・表の字が問題文）で表を替えても、字がなくならない
//   ・開いて最初にカードを選んでも名前が出る（PCは Q1 の行がまだ無い時に描いて抜けていた）。名前はどの形式も Q1 の右。スマホで問題を直す時も上の行からはみ出さない
//   ・呼び名は「新しいセット」の名前（ダウト・パネル指名は出さない）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = []; const is = (a, w, t) => { if (JSON.stringify(a) !== JSON.stringify(w)) bad.push(`${t}: ${JSON.stringify(a)}（${JSON.stringify(w)} のはず）`); };
  await Promise.all([[390, 844], [1280, 800]].map(async ([w, h]) => {
    const phone = w < 768;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    const card = async (t) => { await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(500); };
    const press = async (...ts) => { await p.evaluate((ts) => [...document.querySelectorAll('button')].find(x => x.offsetParent && ts.includes(x.textContent.trim()))?.click(), ts); await p.waitForTimeout(700); };
    const now = () => p.evaluate(() => { const e = document.querySelector('.fp-now'); return e ? `${e.textContent}${e.tagName === 'BUTTON' ? '' : '・押せない'}` : 'なし'; });
    const bulk = () => p.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === 'まとめ作成').length);
    const heads = () => p.evaluate(() => [...document.querySelectorAll('#pb-list .pb-row')].filter(r => { const l = r.querySelector('.pb-label'); return l && getComputedStyle(l).display !== 'none'; }).length);
    const write = (q, rows) => p.evaluate(([q, rows]) => { const e = document.getElementById('question-text'); e.value = q; e.dispatchEvent(new Event('input', { bubbles: true })); document.querySelectorAll('#pb-list .pb-row').forEach((r, i) => ['.pb-label', '.pb-pq', '.pb-answer'].forEach((k, j) => { const t = r.querySelector(k); if (t && rows[i]) { t.value = rows[i][j]; t.dispatchEvent(new Event('input', { bubbles: true })); } })); }, [q, rows]);
    const read = () => p.evaluate(() => App.Creator._readFormDataForPreview().panels.filter(x => !x.blank).map(x => [x.label, x.pq, x.answer].map(v => v || '').join('/')).join(' '));
    const T = (t) => `${w} ${t}`;
    // 開いて最初にカード
    await card('card_sum'); if (phone) await press('問題作成'); is(await now(), 'カウントアップ', T('最初のカード'));
    // 形の名前 → シート → やめる
    await card('panel_quiz'); await p.evaluate(() => document.querySelector('.fp-now').click()); await p.waitForTimeout(400);
    is(await p.evaluate(() => [...document.querySelectorAll('.fp-box button')].map(x => x.textContent).join(' ')), '1対1 ジャンル×点 多答', T('選ぶ形'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    is(await p.evaluate(() => `${!!document.querySelector('.fp-box')} ${App.PanelBoard.formKey()}`), 'false one', T('やめる'));
    // 1対1
    await card('panel_quiz');
    is(await bulk(), 0, T('1対1のまとめ作成'));
    if (phone) await press('問題作成');
    is(await now(), '1対1', T('名前'));
    is(await p.evaluate(() => document.querySelector('.fp-now').previousElementSibling.textContent), 'Q1', T('名前の左'));
    is(await p.evaluate(() => document.querySelectorAll('#creator-view .pb-seg, #pb-style-tabs, #pb-front-seg, #pb-ans-seg').length), 0, T('書く画面の切り替え'));
    await write('題', [['果物', '赤いのは？', 'りんご'], ['動物', '首が長いのは？', 'キリン']]);
    // 表が見出しの時だけ見出しの欄（スマホはマスの上に書くので PC だけ見る）
    if (!phone) {
      is(await heads(), 10, T('見出しの欄'));
      await p.evaluate(() => { const e = document.getElementById('rp-pb-front'); e.value = 'q'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400);
      is(await heads(), 0, T('見出しの欄（表＝問題文）'));
      is(await read(), '果物/赤いのは？/りんご 動物/首が長いのは？/キリン', T('隠しても残る'));
      await p.evaluate(() => { const e = document.getElementById('rp-pb-front'); e.value = 'a'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400);
    }
    // 多答へ、戻す
    await FP.swap(p, 'many'); is(await now(), '多答', T('多答の名前')); is(await read(), '果物/赤いのは？/りんご 動物/首が長いのは？/キリン', T('多答の中身'));
    is(await p.evaluate(() => document.getElementById('question-text').placeholder), '問題文', T('多答の上の欄'));
    await FP.swap(p, 'one'); is(await read(), '果物/赤いのは？/りんご 動物/首が長いのは？/キリン', T('戻した中身'));
    // 手書きの多答を保存 → 2問目も同じ
    await FP.swap(p, 'many'); await p.evaluate(() => App.PanelBoard.setWrite(true));
    await p.evaluate(() => App.Creator.renderForm('multi_written', { ...App.Creator._readFormDataForPreview(), type: 'multi_written' })); await p.waitForTimeout(300);
    await press('盤面を保存', '追加して次へ');
    await p.evaluate(() => document.querySelectorAll('.sh-ov').forEach(o => o._shClose && o._shClose())); await p.waitForTimeout(400);
    if (phone) await press('問題作成');
    is(await p.evaluate(() => `${App.Data.createdQuestions.length} ${App.PanelBoard.formKey()} ${App.PanelBoard.write} ${App.Creator._readFormDataForPreview().type} ${App.Creator.editingIndex}`), '1 many true multi_written null', T('2問目'));
    await p.evaluate(() => document.querySelector('.fp-now').click()); await p.waitForTimeout(400);
    is(await p.evaluate(() => [...document.querySelectorAll('.fp-box button')].map(x => x.textContent).join(' ')), '1対1 多答', T('保存した後の形'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    // 前の「問題が表」のセット: 表の字は問題文。表を替えても字が残る
    is(await p.evaluate(() => {
      const PB = App.PanelBoard, keep = App.Data.createdQuestions;
      App.Data.createdQuestions = [{ type: 'multi_oral', panel: true, q: '', c: ['米'], correct: ['米'], panels: [{ label: '今年の漢字は？', answer: '米' }] }];
      const f0 = PB.frontOf(App.Data.createdQuestions[0]); PB.setFront('none'); const q = App.Data.createdQuestions[0];
      App.Data.createdQuestions = keep;
      return `${f0} ${q.panelFront} ${q.panelQ} ${q.panels[0].pq}/${q.panels[0].label}/${q.panels[0].answer}`;
    }), 'q none true 今年の漢字は？//米', T('前の問題が表'));
    // カード
    await card('card_sum'); if (phone) await press('問題作成'); is(await now(), 'カウントアップ', T('カードの名前'));
    await FP.swap(p, 'dobon'); is(`${await now()} ${await p.evaluate(() => App.Creator.currentType)}`, 'ドボン choice_multi', T('カードを替える'));
    await p.evaluate(() => { App.Data.createdQuestions = [{ type: 'choice_multi', q: 'x', c: ['a', 'b'], correct: [0] }]; App.PlayStyle.renderCardTabs(App.Creator); });
    is(await now(), 'ドボン・押せない', T('保存した後のカード'));
    // 予想・スライドショー
    for (const [t, first, names, to, name] of [['rank_pick', '競馬', '競馬* ルーレット ヒット＆ブロー', 'hb', 'ヒット＆ブロー'], ['slideshow', '一問一答', '一問一答* 流れる4択', 'choice', '流れる4択']]) {
      await card(t); if (phone) await press('問題作成');
      is(await now(), first, T(t)); is((await FP.list(p)).join(' '), names, T(`${t} のシート`));
      await FP.swap(p, to); is(await now(), name, T(`${t} を替える`));
    }
    // 直す時の上の行（ヒット＆ブロー・カウントアップが長い）
    if (phone) for (const [n, q] of [['ヒット＆ブロー', { type: 'sort', rp: 'hb', q: '順位は？', c: ['a', 'b'], correct: '01' }], ['カウントアップ', { type: 'numgame', q: '数は？', items: [{ name: 'a', value: 1 }, { name: 'b', value: 2 }], target: 3 }]]) {
      await p.setViewportSize({ width: 375, height: 667 });
      await p.evaluate(q => { App.Ui.showView(App.Ui.views.creator); App.Creator.loadSet('k1', { title: 't', config: { mode: 'turn' }, questions: [q, q] }); }, q); await p.waitForTimeout(600);
      await p.evaluate(() => App.CreatorMobile.showEdit(0)); await p.waitForTimeout(500);
      is(await p.evaluate(() => [...document.querySelectorAll('#cm-edit-head > *')].filter(x => x.getClientRects().length).filter(x => { const r = x.getBoundingClientRect(); return r.right > innerWidth || (x.matches('.cm-mv') && x.clientWidth < 44); }).map(x => x.textContent)), [], T(`${n} を直す時の上の行`));
    }
    // 呼び名
    is(await p.evaluate(() => [App.SetMerge.NAMES.dobon, App.SetMerge.NAMES.panel, App.QuizCheck.missing({ type: 'choice', multi: true, q: 'x', c: ['a', 'b'], correct: [] }).join()].join(' ')), 'ドボン パネル ドボンのカード', T('呼び名'));
    await ctx.close();
  }));
  bad.forEach(x => console.log('NG ' + x));
  console.log(bad.length ? 'form pick NG' : 'form pick ok');
  await b.close();
})();
