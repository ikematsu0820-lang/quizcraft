// 確認用: スマホの「台本のように書き溜める」問題作成（試作・一問一答）
//   問題文 →（Enter）→ 正解 →（Enter）で追加して次へ／別解／カードをタップして直す／削除と元に戻す／見出し・解説／保存
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'U1'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(700);
  console.log('on:', await p.evaluate(() => document.body.classList.contains('cs-on')), '| focus:', await p.evaluate(() => document.activeElement && document.activeElement.className));
  await p.screenshot({ path: `${OUT}/script-empty.png` });
  // 一覧の下の「新しい問題」→ 右から書く画面。キーボードだけで3問
  await p.click('#cs-screen .cs-new'); await p.waitForTimeout(400);
  console.log('new page:', await p.evaluate(() => document.querySelector('#cs-screen .cs-epage').classList.contains('open')), '| focus:', await p.evaluate(() => document.activeElement.className));
  for (const [q, a] of [['日本一高い山は？', '富士山'], ['日本一長い川は？', '信濃川'], ['日本一大きい湖は？', '琵琶湖']]) {
    await p.focus('#cs-screen .cs-q'); await p.keyboard.type(q); await p.keyboard.press('Enter');
    await p.keyboard.type(a); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  }
  // 別解つき
  await p.keyboard.type('「ふじさん」を漢字で書くと？');
  await p.keyboard.press('Enter'); await p.keyboard.type('富士山、不二山'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const data = () => p.evaluate(() => JSON.stringify(window.App.Data.createdQuestions.map(q => [q.type, q.q, (q.correct || []).join('/'), q.title || '', q.commentary || ''])));
  console.log('data:', await data());
  // 正解が無いと進まない
  await p.keyboard.type('正解なし'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  console.log('no answer count:', await p.evaluate(() => window.App.Data.createdQuestions.length), '| focus:', await p.evaluate(() => document.activeElement.className));
  await p.fill('#cs-screen .cs-q', '');
  await p.click('#cs-screen .cs-eback'); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/script-list.png` });
  // カードをタップして直す（Q.2）— 見出しと解説も
  await p.click('#cs-screen .cs-card[data-i="1"] .cs-card-in'); await p.waitForTimeout(400);
  console.log('edit head:', await p.evaluate(() => document.querySelector('#cs-screen .cs-ehead').innerText.replace(/\s+/g, ' ')), '| q:', await p.inputValue('#cs-screen .cs-q'));
  await p.fill('#cs-screen .cs-a', '信濃川（千曲川）');
  if (await p.isVisible('#cs-screen .cs-note-add')) { await p.click('#cs-screen .cs-note-add'); await p.waitForTimeout(200); } // 解説は「＋ 解説を追加」から（2026-12-13）
  await p.fill('#cs-screen .cs-n', '長さは367km');
  // 見出しは問題文の横の「…」から
  await p.click('#cs-screen .cs-qmore'); await p.click('.qd-btn:has-text("見出しを付ける")'); await p.fill('#cs-screen .cs-in-title', '地理');
  await p.screenshot({ path: `${OUT}/script-sheet.png` });
  await p.click('#cs-screen .cs-sheet-ok'); await p.waitForTimeout(100);
  await p.screenshot({ path: `${OUT}/script-edit.png` });
  await p.click('#cs-screen .cs-next'); await p.waitForTimeout(400);
  console.log('after edit:', await data(), '| page:', await p.evaluate(() => document.querySelector('#cs-screen .cs-epage').classList.contains('open')));
  // 削除して元に戻す
  await p.evaluate(() => document.querySelector('#cs-screen .cs-card[data-i="0"]').classList.add('open')); await p.waitForTimeout(250);
  await p.click('#cs-screen .cs-card[data-i="0"] .cs-del'); await p.waitForTimeout(200);
  console.log('deleted:', await p.evaluate(() => window.App.Data.createdQuestions.length), await p.evaluate(() => document.querySelector('#cs-screen .cs-undo span').textContent));
  await p.screenshot({ path: `${OUT}/script-undo.png` });
  await p.click('#cs-screen .cs-undo button'); await p.waitForTimeout(200);
  console.log('undone:', await p.evaluate(() => window.App.Data.createdQuestions.map(q => q.q.slice(0, 4)).join(',')));
  // 保存
  await p.evaluate(() => { window.App.Creator.editingTitle = '日本一クイズ'; });
  await p.click('#cs-screen .cs-barsave'); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(800);
  console.log('saved:', await p.evaluate(() => { const s = window.__fakeDb._get('saved_sets/U1') || {}; return Object.values(s).map(v => `${v.title}:${(v.questions || []).length}`).join(','); }));
  // PC幅では今までの作成画面
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400);
  console.log('pc on:', await p.evaluate(() => document.body.classList.contains('cs-on')));
  await b.close();
})();
