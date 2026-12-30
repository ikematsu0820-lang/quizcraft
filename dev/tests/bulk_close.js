// 確認用: まとめ作成に貼ったまま閉じる・保存する — 追加するかを聞き、残した文字は次に開いた時に戻る（スマホ・PC・パネルの盤）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const TXT = '日本の首都は？\n東京\n\n富士山の標高は？\n3776m';
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (o) => {
    const ctx = await b.newContext(o); await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    p.load = (t, qs = []) => p.evaluate(([t, qs]) => { window.App.State.currentShowId = 'U1'; window.App.Ui.showView(window.App.Ui.views.creator); window.App.Creator.loadSet('k1', { title: 'セット', config: { mode: 'buzz' }, questions: qs }); if (t) window.App.Creator.currentType = t; }, [t, qs]);
    p.pick = async (re) => { await p.locator('.qd-ov .qd-btn', { hasText: re }).click(); await p.waitForTimeout(500); };
    p.asks = () => p.evaluate(() => { const o = document.querySelector('.qd-ov'); return o ? o.querySelector('.qd-msg, .qd-title').textContent + '[' + [...o.querySelectorAll('.qd-btn')].map(x => x.textContent).join('/') + ']' : 'なし'; });
    p.n = () => p.evaluate(() => window.App.Data.createdQuestions.length);
    p.val = () => p.evaluate(() => (document.getElementById('creator-bulk-input') || {}).value);
    return p;
  };
  const sheet = (p) => p.evaluate(() => !document.getElementById('cm-sheet').classList.contains('hidden'));
  const res = [];
  // スマホ
  let p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.load('free_oral'); await p.waitForTimeout(600);
  const bulk = async () => { await p.evaluate(() => document.getElementById('cm-bulk-btn').click()); await p.waitForTimeout(400); };
  const x = async () => { await p.click('#cm-sheet .cm-sheet-head [data-cm-close]'); await p.waitForTimeout(400); };
  await bulk(); await x(); res.push(`空: ${await p.asks()} 開=${await sheet(p)}`);
  await bulk(); await p.fill('#creator-bulk-input', TXT); await x();
  res.push(`聞く: ${await p.asks()}`);
  await p.screenshot({ path: `${OUT}/bulk-close-sp.png` });
  await p.pick(/やめる/); res.push(`やめる: 開=${await sheet(p)} 文字=${(await p.val()) === TXT}`);
  await x(); await p.pick(/残して/); res.push(`残す: 開=${await sheet(p)} 問=${await p.n()}`);
  await bulk(); res.push(`戻る: ${(await p.val()) === TXT}`);
  await p.touchscreen.tap(195, 20); await p.waitForTimeout(400); res.push(`外側: ${(await p.asks()) !== 'なし'}`);
  await p.pick(/追加/); res.push(`追加: 開=${await sheet(p)} 問=${await p.n()}`);
  await bulk(); res.push(`追加後の欄: 「${await p.val()}」`);
  // まとめて編集
  await p.click('.bulk-mode-btn[data-mode="edit"]'); await x(); res.push(`編集そのまま: ${await p.asks()}`);
  await bulk(); await p.click('.bulk-mode-btn[data-mode="edit"]'); await p.fill('#creator-bulk-input', TXT.replace('東京', '東京都')); await x();
  res.push(`編集: ${await p.asks()}`); await p.pick(/置き換える/);
  res.push(`置き換え: 開=${await sheet(p)} ${await p.evaluate(() => window.App.Data.createdQuestions[0].correct[0])}`);
  // 残したまま保存
  await bulk(); await p.fill('#creator-bulk-input', '海は？\n太平洋'); await x(); await p.pick(/残して/);
  await p.evaluate(() => { window.App.Creator.save(); }); await p.waitForTimeout(400);
  res.push(`保存: ${await p.asks()}`); await p.pick(/問を追加/); await p.waitForTimeout(500); res.push(`問=${await p.n()} 未保存=${await p.evaluate(() => window.App.Creator.hasUnsavedWork())}`);
  // 読めない所は残る（択一の選択肢1つ）
  await p.load('choice'); await p.waitForTimeout(500); await bulk();
  await p.fill('#creator-bulk-input', '首都は？\n*東京\n大阪\n\n書きかけ\nあ'); await x(); res.push(`一部: ${await p.asks()}`); await p.pick(/追加/);
  await bulk(); res.push(`残り: ${JSON.stringify(await p.val())} 問=${await p.n()}`);
  // PC
  p = await open({ viewport: { width: 1280, height: 800 } });
  await p.load('free_oral', [{ type: 'free_oral', q: '前の問題', correct: ['答え'], points: 1 }]); await p.waitForTimeout(600);
  await p.click('#cp-bulk-btn'); await p.waitForTimeout(300); await p.fill('#creator-bulk-input', TXT);
  await p.click('#bulk-pc-close'); await p.waitForTimeout(300); res.push(`PC: ${await p.asks()}`);
  await p.screenshot({ path: `${OUT}/bulk-close-pc.png` });
  await p.pick(/残して/); res.push(`閉じた=${await p.evaluate(() => window.App.Creator.editSubTab)}`);
  await p.click('#cp-bulk-btn'); await p.waitForTimeout(300); res.push(`戻る=${(await p.val()) === TXT}`);
  await p.click('.bulk-mode-btn[data-mode="edit"]'); await p.click('.bulk-mode-btn[data-mode="add"]'); res.push(`切り替え=${(await p.val()) === TXT}`);
  await p.evaluate(() => { window.App.Creator.save(); }); await p.waitForTimeout(300); await p.pick(/追加せずに/); await p.waitForTimeout(400);
  res.push(`追加せずに保存: 問=${await p.n()} 未保存=${await p.evaluate(() => window.App.Creator.hasUnsavedWork())} 文字=${(await p.val()) === TXT}`);
  await p.click('#bulk-pc-close'); await p.waitForTimeout(300); await p.pick(/追加/); res.push(`追加: 問=${await p.n()} ${await p.evaluate(() => window.App.Creator.editSubTab)}`);
  // パネルの盤
  p = await open({ viewport: { width: 1280, height: 800 } });
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => (document.querySelector('#pb-step-seg [data-q="1"]')?.click(), document.querySelector('#pb-style-tabs [data-style="board"]')?.click())); await p.waitForTimeout(500);
  const pb = async () => { await p.evaluate(() => document.getElementById('pb-paste-btn').click()); await p.waitForTimeout(200); };
  await pb(); await p.fill('#pb-paste-text', '文学\t10\t作者は？\t夏目漱石\n科学\t10\t水は？\tH2O'); await p.click('#pb-paste-cancel'); await p.waitForTimeout(200);
  res.push(`盤: ${await p.asks()}`); await p.pick(/残して/); await pb();
  res.push(`戻る=${(await p.evaluate(() => document.getElementById('pb-paste-text').value)).startsWith('文学')}`);
  await p.click('#pb-paste-cancel'); await p.waitForTimeout(200); await p.pick(/置き換える/);
  res.push(`入った=${await p.evaluate(() => document.querySelectorAll('#pbq-board .pbq-item').length)}`); await pb();
  res.push(`欄=「${await p.evaluate(() => document.getElementById('pb-paste-text').value)}」`);
  console.log(res.join('\n')); console.log('all: ' + res.join(' | '));
  await b.close();
})();
