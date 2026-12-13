// 確認用: Wiki検索の書き方 — 作る画面（PC・スマホ）で正解の欄に打つと記事の候補（5件まで）→ 押すと正解の記事 → 保存すると q.wiki。選ばずに保存すると q.wiki なし
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const { fakeWiki } = require('./wiki_answer.js');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [name, vp, mob] of [['pc', { width: 1440, height: 860 }, false], ['phone', { width: 390, height: 844 }, true]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
    await ctx.addInitScript({ path: FAKEFB });
    await fakeWiki(ctx);
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((mob) => { if (!mob) window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }, mob);
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(400);
    // ルール: 一斉・手書き
    for (const t of ['一斉', '手書き']) { await p.evaluate((t) => [...document.querySelectorAll('#ps-overlay button')].find(x => x.textContent.trim() === t)?.click(), t); await p.waitForTimeout(150); }
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(1000);
    if (mob) { await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '問題作成' && x.getClientRects().length)?.click()); await p.waitForTimeout(600); }
    const SEL = mob ? '#cs-screen .cw-block' : '#creator-wiki-block';
    const before = await p.evaluate((S) => !!document.querySelector(S), SEL);
    // 書き方「Wiki検索」（ルールの切り替えと同じ呼び方）
    await p.evaluate(() => { window.App.Data.currentConfig.writeBy = 'search'; window.App.Creator.renderWikiBlock(); });
    await p.waitForTimeout(400);
    const shown = await p.evaluate((S) => !!document.querySelector(S), SEL); // 候補も札も無い間は見えない
    await p.evaluate((mob) => { const t = mob ? document.querySelector('#cs-screen .cs-q') : document.getElementById('question-text'); t.value = '日本で一番高い山は？'; t.dispatchEvent(new Event('input', { bubbles: true })); }, mob);
    const ANS = mob ? '#cs-screen .cs-a' : '#creator-text-answer';
    const noneYet = await p.evaluate((S) => document.querySelectorAll(`${S} .ws-item`).length, SEL);
    await p.fill(ANS, '富士'); await p.waitForTimeout(800);
    const items = await p.evaluate((S) => [...document.querySelectorAll(`${S} .ws-item`)].map(e => e.querySelector('.ws-title').textContent + (e.querySelector('.ws-desc') ? '+d' : '')).join(','), SEL);
    await p.evaluate((S) => document.querySelectorAll(`${S} .ws-item`)[0].click(), SEL); await p.waitForTimeout(100);
    const afterPick = await p.evaluate((S) => document.querySelectorAll(`${S} .ws-item`).length, SEL); // 押したら一覧は閉じる
    await p.fill(ANS, '富士山本'); await p.waitForTimeout(800);
    await p.evaluate((S) => [...document.querySelectorAll(`${S} .ws-item`)].find(e => e.textContent.startsWith('富士山本宮')).click(), SEL); await p.waitForTimeout(200);
    const ans = await p.inputValue(ANS);
    await p.screenshot({ path: `${OUT}/wiki-create-${name}.png` });
    // 2つ目を外して追加
    await p.evaluate((S) => document.querySelectorAll(`${S} .cw-del`)[1].click(), SEL); await p.waitForTimeout(100);
    await p.evaluate((mob) => (mob ? document.querySelector('#cs-screen .cs-next') : document.getElementById('creator-inline-add-btn')).click(), mob); await p.waitForTimeout(600);
    const saved = await p.evaluate(() => JSON.stringify((window.App.Data.createdQuestions[0] || {}).wiki || null) + ' ' + JSON.stringify((window.App.Data.createdQuestions[0] || {}).correct));
    const cleared = await p.evaluate((S) => document.querySelectorAll(`${S} .cw-chip`).length, SEL);
    console.log(`${name}: before ${before} shown ${shown} | empty ${noneYet} | items ${items} | closed ${afterPick} | answer ${ans} | saved ${saved} | next chips ${cleared}`);
    await ctx.close();
  }
  await b.close();
})();
