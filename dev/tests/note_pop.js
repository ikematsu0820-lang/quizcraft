// 確認用: スマホの作る画面の「＋ 解説を追加」は、キーボードの上の1行の欄ではなく浮いた表で書く（2026-12-30 持ち主: キーボードの上の欄が邪魔）
//   択一とパネルで: 押すと #cs-pop（見出し「解説」）・書いた字は元の欄へ・改行キーで閉じる・キーボードの上の欄（#edit-dock）は作らない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const type of ['choice', 'panel_quiz']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const c = await ctx.newPage();
    c.on('pageerror', e => console.log('ERR', e.message));
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate((t) => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type);
    await c.waitForTimeout(900);
    for (const names of [['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'], ['このルールで作成'], ['問題作成', '＋ 問題作成', '＋ 問題を追加']]) {
      await c.evaluate((n) => [...document.querySelectorAll('button')].find(b => b.offsetParent && n.includes(b.textContent.trim()))?.click(), names); await c.waitForTimeout(800);
    }
    const btn = c.locator('#cm-note-add-btn'); await btn.scrollIntoViewIfNeeded(); await btn.tap(); await c.waitForTimeout(700);
    const s1 = await c.evaluate(() => { const o = document.getElementById('cs-pop'); return o ? `${o.querySelector('.csp-head b').textContent}・${document.activeElement === o.querySelector('textarea') ? '書ける' : '書けない'}` : 'なし'; });
    await c.keyboard.type('富士山は静岡と山梨'); await c.keyboard.press('Enter'); await c.waitForTimeout(500);
    const s2 = await c.evaluate(() => `${document.getElementById('cs-pop') ? '開いたまま' : '閉じた'}・元の欄「${document.querySelector('#cm-note-row textarea')?.value || ''}」・上の欄${document.getElementById('edit-dock') ? 'あり' : 'なし'}`);
    // 書いた解説の欄を押しても、浮いた表で直す
    const ta = c.locator('#cm-note-row textarea'); let s3 = '欄なし';
    if (await ta.count()) { await ta.scrollIntoViewIfNeeded(); await ta.tap(); await c.waitForTimeout(600); s3 = await c.evaluate(() => document.getElementById('cs-pop') ? '浮く' : '浮かない'); }
    out.push(`${type} ${s1} ${s2} 直す:${s3}`);
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
