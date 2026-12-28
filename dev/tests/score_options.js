// 確認用: 形式ごとに、配点の「早い順に高得点」「ヒント数で傾斜」がルールの画面に出るか（G2）
// 多答のカードは形式選びから外した（パネル → 答えを開ける → 一覧）。カードが無い時は同じ遊び方の選び方を開く（2026-12-28）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const TYPES = (process.env.TYPES || 'choice,sort,free,assoc_group,multi_group,num_group').split(',');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const t of TYPES) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.addInitScript({ path: FAKEFB });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate((t) => (document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`) || { click: () => App.PlayStyle.open('multi_group', (pr) => App.PlayStyle.start('multi_group', pr)) }).click(), t); await p.waitForTimeout(400);
    const presets = await p.evaluate(() => [...document.querySelectorAll('#ps-overlay .ps-card, #ps-overlay [data-ps]')].map(x => x.innerText.split('\n')[0]).join('/'));
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Creator.toggleInlinePanel('rules')); await p.waitForTimeout(400);
    if (process.env.NORMAL) { await p.evaluate(() => document.querySelector('#creator-inline-rules [data-rp="mode"][data-val="normal"]')?.click()); await p.waitForTimeout(600); }
    const txt = await p.evaluate(() => ['creator-inline-rules','creator-inline-correct','creator-inline-timelimit'].map(i => document.getElementById(i)?.textContent || '').join(' ').replace(/\s+/g, ' '));
    const cfg = await p.evaluate(() => { const c = window.App.Data.currentConfig; return `${c.mode}/${c.answerBy || ''}`; });
    console.log(t, cfg, '| ranked:', /早い人ほど高得点/.test(txt), '| hint:', /ヒント数で傾斜/.test(txt), '| presets:', presets);
    if (process.env.SHOT) { await p.evaluate(() => { const b = [...document.querySelectorAll('#creator-inline-rules button, .creator-inline-tabs button, [data-panel]')].find(x => x.textContent.trim() === '時間'); b && b.click(); }); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="ranked"]')?.click()); await p.waitForTimeout(500); const el = await p.$('#creator-inline-timelimit'); if (el) await el.screenshot({ path: `${OUT}/score-${t}.png` }); }
    if (process.env.DUMP === t) console.log(txt);
    await p.close();
  }
  await b.close();
})();
