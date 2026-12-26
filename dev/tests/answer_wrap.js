// 確認用: スマホの入力画面 — 長い正解も折り返して全部見える（2026-12-19 持ち主 — 前は1行の欄で横に切れた）
//   Enter は改行せず追加（一問一答）。写真は dev/tests/out/answer-wrap.png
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
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]')?.click());
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); if (b) b.click(); });
  await p.waitForTimeout(600);
  await p.fill('#cs-screen .cs-q', '土田晃之が『あっ、ニュースでやってたやつだと思って手にとると思う』と私見を述べた。一体何に対してだろう？');
  await p.click('#cs-screen .cs-a');
  await p.keyboard.type('ナフサの影響を受けて、カルビーが白黒オセロのような袋のパッケージにしたこと');
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const a = document.querySelector('#cs-screen .cs-a'); return `欄=${a.tagName.toLowerCase()} 行=${Math.round(a.getBoundingClientRect().height / parseFloat(getComputedStyle(a).lineHeight))} 切れ=${a.scrollWidth > a.clientWidth + 2 ? 'あり' : 'なし'}`; });
  await p.screenshot({ path: `${OUT}/answer-wrap.png` });
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const q = await p.evaluate(() => { const q = (window.App.Data.createdQuestions || [])[0]; return q ? `追加=${JSON.stringify(q.correct)}` : '追加なし'; });
  // 連想（スマホ）: 答えの欄を押すと、書く欄が出る（欄を textarea にした時に外れていた）。「、」で分けない
  //   2026-12-25 から連想は問題の表ごと浮かせて書く（#cs-pop）。それも書く欄に数える
  const p2 = await ctx.newPage(); await p2.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p2.goto(APP); await p2.waitForTimeout(800);
  await p2.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p2.waitForTimeout(300);
  await p2.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="assoc_group"]')?.click()); await p2.waitForTimeout(600);
  await p2.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p2.waitForTimeout(800);
  await p2.evaluate(async () => { const M = window.App.CreatorMobile; window.App.Data.createdQuestions = [{ type: 'assoc', q: '', c: ['赤い', '丸い', '甘い'], correct: ['りんご'] }]; M.showList(); await new Promise(r => setTimeout(r, 300)); M.slideTo(0); });
  await p2.waitForTimeout(700);
  await p2.evaluate(() => document.querySelector('#creator-view [data-cm-step="answer"]')?.click()); await p2.waitForTimeout(500);
  const box = await p2.$('#creator-assoc-answer:visible');
  let dock = '欄なし';
  if (box) { await box.scrollIntoViewIfNeeded(); await box.tap(); await p2.waitForTimeout(600); dock = await p2.evaluate(() => { const d = document.getElementById('edit-dock'); return (d && !d.classList.contains('hidden')) || document.querySelector('#cs-pop .csp-ans textarea') === document.activeElement ? 'あり' : 'なし'; }); }
  console.log(`${r} | ${q} | 連想: 書く欄=${dock}`);
  await b.close();
})();
