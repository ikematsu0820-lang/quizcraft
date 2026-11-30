// 確認用: PCのルールタブ — 早押しで作った一問一答を一斉に切り替えられるか／解答権に合わない選択肢を出さないか／要約
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(800); // 早押し・口頭
  await p.evaluate(() => window.App.Creator.toggleInlinePanel('rules')); await p.waitForTimeout(400);
  const modes = () => p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules [data-rp="mode"]')].map(x => x.dataset.val + (x.classList.contains('on') ? '*' : '')).join(','));
  const by = () => p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules [data-rp="answerBy"]')].map(x => x.dataset.val + (x.classList.contains('on') ? '*' : '') + (x.disabled ? '(x)' : '')).join(',') || document.querySelector('#creator-inline-rules .rp-fixed')?.innerText.replace(/\s+/g, ' '));
  const sum = () => p.evaluate(() => document.getElementById('creator-rules-summary')?.innerText.replace(/\s+/g, ' '));
  console.log('buzz start modes:', await modes(), '| by:', await by(), '| type:', await p.evaluate(() => window.App.Creator.currentType));
  await p.evaluate(() => document.querySelector('#creator-inline-rules [data-rp="mode"][data-val="normal"]').click()); await p.waitForTimeout(600);
  console.log('after normal: mode', await p.evaluate(() => window.App.Data.currentConfig.mode), '| type:', await p.evaluate(() => window.App.Creator.currentType), '| modes:', await modes(), '| by:', await by());
  console.log('summary:', await sum());
  await p.screenshot({ path: `${OUT}/rules-normal.png` });
  // 早押しに戻して、配点・時間の選択肢
  await p.evaluate(() => document.querySelector('#creator-inline-rules [data-rp="mode"][data-val="buzz"]').click()); await p.waitForTimeout(600);
  console.log('back to buzz: mode', await p.evaluate(() => window.App.Data.currentConfig.mode), '| modes:', await modes());
  const tabText = () => p.evaluate(() => document.getElementById('creator-inline-rules').innerText.replace(/\s+/g, ' '));
  const t = await tabText();
  console.log('has 先着 in buzz:', /先着◯人のみ/.test(t));
  // 勝敗をサバイバルに → 要約
  await p.evaluate(() => { const c = window.App.Data.currentConfig; c.gameType = 'survival'; c.survivalLives = 2; window.App.RulePanel && window.App.RulePanel.renderSummary && window.App.RulePanel.renderSummary(); });
  await p.waitForTimeout(200);
  console.log('survival summary:', await sum());
  await b.close();
})();
