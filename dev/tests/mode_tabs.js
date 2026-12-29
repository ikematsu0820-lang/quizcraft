// 確認用: 書く画面の上の「◯◯モード」— 左右スワイプで切り替え・書きかけは確かめる（保存して切り替え → 戻ると書きかけが戻る）（スマホ）
// 多答のカードは形式選びから外した（パネル → 答えを開ける → 一覧）。カードが無い時は同じ遊び方の選び方を開く（2026-12-28）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const kind of ['multi_group', 'card_game', 'panel_quiz']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate((k) => (document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`) || { click: () => App.PlayStyle.open('multi_group', (pr) => App.PlayStyle.start('multi_group', pr)) }).click(), kind); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /^(盤面を作る|問題作成)$/.test(b.textContent.trim()) && b.getClientRects().length)?.click()); await p.waitForTimeout(600);
    if (!(await p.evaluate(() => !!window.App.ModeTabs.seg()))) { await p.evaluate(() => document.getElementById('cm-add-btn')?.click()); await p.waitForTimeout(600); }
    const tabs = () => p.evaluate(() => { const s = window.App.ModeTabs.seg(); return s ? [...s.querySelectorAll('button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ') : 'none'; });
    const swipe = async (dx) => {
      await p.evaluate((dx) => {
        const el = document.querySelector('#creator-view .cm-sec, #creator-editor-wrap') || document.body;
        const r = el.getBoundingClientRect(); const x0 = 195 - dx / 2, y = Math.min(r.top + 40, 600);
        const mk = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(x0)], changedTouches: [mk(x0)], bubbles: true }));
        el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(x0 + dx)], bubbles: true }));
      }, dx);
      await p.waitForTimeout(700);
    };
    const t0 = await tabs();
    await swipe(-160); const t1 = await tabs();
    await swipe(160); const t2 = await tabs();
    // 書きかけ → 左へスワイプ → 確かめ → 保存して切り替え → 右へ払って戻ると書きかけが戻る
    const field = await p.evaluate(() => { const f = [...document.querySelectorAll('#creator-view textarea, #creator-view input[type="text"]')].find(e => e.getClientRects().length); if (!f) return ''; f.value = '書きかけテスト'; f.dispatchEvent(new Event('input', { bubbles: true })); return f.id || f.className; });
    await swipe(-160);
    const dlg = await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].map(b => b.textContent).join('/'));
    await p.screenshot({ path: `${OUT}/mode-tabs-${kind}-dlg.png` });
    await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '保存して切り替え')?.click()); await p.waitForTimeout(700);
    const t3 = await tabs();
    const cleared = await p.evaluate(() => ![...document.querySelectorAll('#creator-view textarea, #creator-view input[type="text"]')].some(e => e.value === '書きかけテスト' && e.getClientRects().length));
    await swipe(160);
    const dlg2 = await p.evaluate(() => !!document.querySelector('.qd-ov'));
    const t4 = await tabs();
    await p.waitForTimeout(300);
    const back = await p.evaluate(() => [...document.querySelectorAll('#creator-view textarea, #creator-view input[type="text"]')].some(e => e.value === '書きかけテスト' && e.getClientRects().length));
    await p.screenshot({ path: `${OUT}/mode-tabs-${kind}.png` });
    console.log(`${kind}: ${t0} | 左へ払う ${t1} | 右へ払う ${t2} | 書いた ${field} | 確かめ ${dlg} | ${t3} 消えた ${cleared} | 戻す(確かめ ${dlg2}) ${t4} 戻った ${back}`);
    await ctx.close();
  }
  await b.close();
})();
