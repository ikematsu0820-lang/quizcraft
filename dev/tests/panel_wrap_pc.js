// 確認用: パネルを作る画面（PC）— 表・問題文・裏の長い文を折り返して全部見せる（2026-12-26 持ち主「全文見たい」）
//   写真は dev/tests/out/panel-wrap-pc.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#pb-style-tabs [data-style="territory"]')?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => [...document.querySelectorAll('#pb-step-seg button')].find(b => b.dataset.q === '1')?.click()); await p.waitForTimeout(600);
  const LONG = '京都テルサホールで行われた、18歳の寺田心が出場して話題になった大会。全国の高校生が筋肉の仕上がりを競った';
  await p.evaluate((L) => { const r = document.querySelector('#pb-list .pb-row'); const set = (c, v) => { const t = r.querySelector(c); t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); }; set('.pb-label', L); set('.pb-pq', L); set('.pb-answer', '全国高校生メンズフィジークチャンピオンシップ'); }, LONG);
  await p.waitForTimeout(400);
  const res = await p.evaluate(() => {
    const r = document.querySelector('#pb-list .pb-row');
    const h = c => { const t = r.querySelector(c); return !t.hasAttribute('wrap') && t.scrollHeight <= t.clientHeight + 2 ? '全部' : '切れる'; };
    const r2 = [...document.querySelectorAll('#pb-list .pb-row')][1].querySelector('.pb-pq').getBoundingClientRect().height;
    return `表=${h('.pb-label')} 問題文=${h('.pb-pq')} 裏=${h('.pb-answer')} 空の行=${r2 < 40 ? '1行' : '高い'}`;
  });
  await p.evaluate(() => document.querySelector('#pb-list').scrollIntoView({ block: 'start' }));
  await p.screenshot({ path: `${OUT}/panel-wrap-pc.png` });
  console.log(res);
  await b.close();
})();
