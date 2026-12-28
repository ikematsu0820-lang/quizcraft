// 確認用: 多答をパネルの「答えを開ける」の並べ方「一覧」にする（2026-12-28 持ち主「多答問題をパネルの一つにした方が収まりいい」）
//   作る画面: 形式選びに多答のカードが無い／パネル → 答えを開ける の下に「マス目／一覧」／一覧は今までの多答（通常・ランキング、答えの行）
//   一覧 ⇄ マス目で書いた答えが残る。一覧の保存データは今までの多答と同じ（panel なし）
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
      // 一覧へ（答えを書いてから）
      await c.evaluate(() => { const C = App.Creator; const d = C._readFormDataForPreview(); C.renderForm('multi_oral', { ...d, q: '日本の会社を答えて', panels: ['トヨタ', 'ソニー', 'ホンダ'].map(a => ({ label: '', answer: a, pts: '' })) }); }); await c.waitForTimeout(500);
      await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="list"]').click()); await c.waitForTimeout(800);
      await c.evaluate(() => document.getElementById('pb-style-tabs')?.scrollIntoView({ block: 'start' }));
      out.push(`${dev} 一覧: tabs=${await tabs()} ${await data()} 通常/ランキング=${await c.evaluate(() => !!document.getElementById('multi-mode-seg'))} 解答権=${await c.evaluate(() => (App.Data.currentConfig || {}).mode)}`);
      await shot('04-list');
      await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="grid"]').click()); await c.waitForTimeout(800);
      out.push(`${dev} マス目に戻す: tabs=${await tabs()} ${await data()}`);
      await c.evaluate(() => document.querySelector('#pb-step-seg [data-q="0"]').click()); await c.waitForTimeout(600);
      await c.evaluate(() => document.querySelector('#pb-step-seg [data-q="say"]').click()); await c.waitForTimeout(600);
      await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="list"]').click()); await c.waitForTimeout(800);
      out.push(`${dev} 問題が表→一覧: tabs=${await tabs()} ${await data()}`);
      await c.evaluate(() => document.querySelector('#pb-step-seg [data-q="1"]').click()); await c.waitForTimeout(800);
      out.push(`${dev} 一覧→ヒントが表: tabs=${await tabs()} ${await data()}`);
    }
    await ctx.close();
  }
  console.log(out.join('\n'));
  await b.close();
})();
