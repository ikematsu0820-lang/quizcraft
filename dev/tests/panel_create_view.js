// 確認用: パネルクイズを作る画面の全体（スマホ・PC）— 盤面の入力が狭い枠に閉じ込められていないか、上の欄が何か分かるか、Tab の動き
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [tag, vp, mobile] of [['sp', { width: 390, height: 844 }, true], ['pc', { width: 1440, height: 900 }, false]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(400); await p.evaluate(() => [...document.querySelectorAll('.qd-box button')].find(x => x.textContent.trim() === 'ジャンルと点数')?.click()); await p.waitForTimeout(600); 
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/panel-create-${tag}.png`, fullPage: true });
    console.log(tag, await p.evaluate(() => {
      const bd = document.getElementById('pbq-board'); if (!bd) return 'no board';
      const sc = (el) => { let e = el; while (e && e !== document.body) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 4) return `${e.id || e.className} ${e.clientHeight}/${e.scrollHeight}`; e = e.parentElement; } return 'none'; };
      return 'scroll box: ' + sc(bd);
    }));
    // Tab の順番: ジャンル名 → 問題 → 答え → 次の問題…（点数で止まらない）
    await p.focus('#pbq-board .pbq-genre.pbq-on .pbq-gname').catch(() => {});
    const order = [];
    for (let i = 0; i < 5; i++) { order.push(await p.evaluate(() => { const a = document.activeElement; return (a.className || a.tagName) + ':' + (a.value || ''); })); await p.keyboard.press('Tab'); }
    console.log(' tab', order.join(' > '));
    await ctx.close();
  }
  await b.close();
})();
