// 確認用: 多答をパネルの「答えを開ける」の並べ方「一覧」にする（2026-12-28 持ち主「多答問題をパネルの一つにした方が収まりいい」）
//   作る画面: 形式選びに多答のカードが無い／パネル → 答えを開ける の下に「マス目／一覧」／一覧は今までの多答（通常・ランキング、答えの行）
//   一覧 ⇄ マス目は書きかけがあれば確かめる（保存して切り替え／消して切り替え／やめる）。一覧の保存データは今までの多答と同じ（panel なし）
//   http で開く（python3 -m http.server 8765）。写真は dev/tests/out/mp-<TAG>-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const TAG = process.env.TAG || 'new';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [dev, vp] of [['sp', { width: 393, height: 852, isMobile: true, hasTouch: true }], ['pc', { width: 1280, height: 800 }]]) {
    const { width, height, ...rest } = vp;
    const ctx = await b.newContext({ viewport: { width, height }, ...rest });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    const shot = async (n) => { await c.waitForTimeout(300); await c.screenshot({ path: `${OUT}/mp-${TAG}-${dev}-${n}.png` }); };
    const tabs = () => c.evaluate(() => [...document.querySelectorAll('#pb-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ') || 'なし');
    const data = () => c.evaluate(() => { const d = App.Creator._readFormDataForPreview(); return `${d.type} panel=${d.panel ? 'あり' : 'なし'} say=${d.panelSay ? 1 : 0} 答え=${(d.panels ? d.panels.map(p => p.answer) : d.c || []).filter(Boolean).join(',')}`; });
    // 形式選び
    await c.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }); await c.waitForTimeout(400);
    out.push(`${dev} 形式: ${await c.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card')].map(e => e.querySelector('.ts-name').textContent).join(','))}`);
    await shot('01-types');
    // 今の多答（作る画面）— 書いた所
    await c.evaluate(() => { App.Creator.initWithType('multi_group'); App.Creator.renderForm('multi_oral', { type: 'multi_oral', q: '信号機の色をすべて答えて', c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] }); }); await c.waitForTimeout(700);
    await c.evaluate(() => document.getElementById('creator-monitor-q-area')?.scrollIntoView({ block: 'start' }));
    out.push(`${dev} 多答: tabs=${await tabs()} ${await data()} 通常/ランキング=${await c.evaluate(() => !!document.getElementById('multi-mode-seg'))}`);
    await shot('02-multi');
    // パネル → 答えを開ける
    await c.evaluate(() => { App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); }); await c.waitForTimeout(900);
    await c.evaluate(() => [...document.querySelectorAll('button')].find(b => ['問題作成', '盤面を作る'].includes(b.textContent.trim()))?.click()); await c.waitForTimeout(500);
    await c.evaluate(() => document.querySelector('#pb-step-seg [data-q="say"]')?.click()); await c.waitForTimeout(700);
    await c.evaluate(() => document.getElementById('pb-style-tabs')?.scrollIntoView({ block: 'start' }));
    out.push(`${dev} 答えを開ける: tabs=${await tabs()} ${await data()}`);
    await shot('03-say');
    const lay = await c.evaluate(() => !!document.querySelector('#pb-lay-seg [data-lay="list"]'));
    if (lay) {
      const dlg = () => c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].map(b => b.textContent).join('/') || 'なし');
      const pick = (t) => c.evaluate((t) => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === t)?.click(), t);
      // 何も書いていない時は確かめずに一覧へ
      await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="list"]').click()); await c.waitForTimeout(800);
      out.push(`${dev} 一覧(空): 確かめ=${await dlg()} tabs=${await tabs()} ${await data()} 通常/ランキング=${await c.evaluate(() => !!document.getElementById('multi-mode-seg'))} 解答権=${await c.evaluate(() => (App.Data.currentConfig || {}).mode)}`);
      // 一覧に書く → マス目へ → 確かめ → 保存して切り替え → 一覧に戻ると書きかけが戻る
      await c.evaluate(() => { App.Creator.renderForm('multi_oral', { type: 'multi_oral', panel: false, q: '信号機の色をすべて答えて', c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] }); }); await c.waitForTimeout(500);
      await c.evaluate(() => { document.getElementById('question-text').value = '信号機の色をすべて答えて'; });
      await c.evaluate(() => document.getElementById('pb-style-tabs')?.scrollIntoView({ block: 'start' }));
      await shot('04-list');
      await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="grid"]').click()); await c.waitForTimeout(500);
      out.push(`${dev} 一覧→マス目: 確かめ=${await dlg()}`);
      await shot('05-confirm');
      await pick('保存して切り替え'); await c.waitForTimeout(800);
      out.push(`${dev} 保存して切り替え: tabs=${await tabs()} ${await data()}`);
      await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="list"]').click()); await c.waitForTimeout(900);
      out.push(`${dev} 一覧に戻す: 確かめ=${await dlg()} tabs=${await tabs()} ${await data()} 問題文=${await c.evaluate(() => document.getElementById('question-text').value)}`);
      // 消して切り替え: 一覧 → 問題が表
      await c.evaluate(() => document.querySelector('#pb-step-seg [data-q="0"]').click()); await c.waitForTimeout(500);
      out.push(`${dev} 一覧→問題が表: 確かめ=${await dlg()}`);
      await pick('消して切り替え'); await c.waitForTimeout(800);
      out.push(`${dev} 消して切り替え: tabs=${await tabs()} ${await data()} 問題文=${await c.evaluate(() => document.getElementById('question-text').value || '空')}`);
      // マス目の形どうしは今まで通り確かめない
      await c.evaluate(() => document.querySelector('#pb-step-seg [data-q="say"]').click()); await c.waitForTimeout(600);
      out.push(`${dev} 問題が表→答えを開ける: 確かめ=${await dlg()} tabs=${await tabs()}`);
      // 保存した一覧のセットを開き直すと、切り替えは出ない
      await c.evaluate(() => { App.Creator.initWithType('multi_group'); App.Data.createdQuestions = [{ type: 'multi_oral', q: '三原色', c: ['赤', '青', '緑'], correct: ['赤', '青', '緑'] }]; App.Creator.renderForm('multi_oral', { type: 'multi_oral', q: '', c: [] }); }); await c.waitForTimeout(600);
      out.push(`${dev} 保存した一覧のセット: tabs=${await tabs()} 通常/ランキング=${await c.evaluate(() => !!document.getElementById('multi-mode-seg'))}`);
    }
    await ctx.close();
  }
  console.log(out.join('\n'));
  await b.close();
})();
