// 確認用: 順位予想を作っている途中で、券種・ヒット＆ブローを切り替えると、開いているルールの点の欄がすぐ変わるか（F3）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => { window.App.Creator.rulesSubTab = 'correct'; window.App.Creator.toggleInlinePanel('rules'); }); await p.waitForTimeout(500);
  // 点の決め方を「決まった点」に（新しいセットは「持ち点を賭ける」から — 券種ごとの点の欄は決まった点の時だけ）
  await p.evaluate(() => document.querySelector('[data-rp="rpStake"][data-val="fixed"]')?.click()); await p.waitForTimeout(400);
  const other = await p.evaluate(() => window.App.RankPick.BETS.map(b => b[0]).find(k => k !== 'tri' && k !== 'trio'));
  await p.evaluate((k) => document.querySelector(`#rank-bet-pick [data-bet="${k}"]`)?.click(), other); await p.waitForTimeout(400);
  const has = (id) => p.evaluate((id) => { const el = document.getElementById(id); return !!(el && el.offsetParent); }, id);
  const r1 = '券種を足す=' + (await has('rp-bet-' + other) ? '欄あり' : '欄なし');
  await FP.swap(p, 'hb', 400);
  await p.evaluate(() => { window.App.Creator.rulesSubTab = 'correct'; window.App.Creator.toggleInlinePanel('rules'); }); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('[data-rp="rpStake"][data-val="fixed"]')?.click()); await p.waitForTimeout(400);
  console.log(r1, 'ヒット＆ブロー=' + (await has('rp-hb-first') ? '欄あり' : '欄なし'));
  await b.close();
})();
