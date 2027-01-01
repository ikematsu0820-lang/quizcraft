// 見張り: ルールの見出しの開け閉め（▾）が、スマホのシートとPCの右の欄で同じか（2027-01-01 持ち主「こうやって、縮めるのスマホバージョンでもやってほしいな」）
//   形式の一覧は画面（形式選び）から取る。どの形式も、同じ手順をスマホ2つ（390・375）とPCで動かし、見出しの名前と開け閉めの記録を比べる（片方だけ変えると落ちる）
//   1. 最初は全部たたむ。1つ開けても、ほかは閉じない。もう一度押すと閉じる
//   2. 描き直しても・閉じて開き直しても覚えている。別のセットでは全部たたむ
//   3. 設定の一覧などから「時間」を選んで開くと、その見出しだけ開いている
//   4. 「2問×1点では届かない」の知らせが出たら、たたんであっても勝敗が開く
//   5. スマホ: 見出しは高さ44以上・印は▾1つ・同じ名前を2回並べない（前の飛び先の帯）・横にはみ出さない・たたんだまま描いても中の部品は開いて描いた時と同じ
//   SHOT=出力先 で写真も撮る（たたんだ所・開けた所）
//   フリー（deck）は作りが別（一覧と書く画面が1つ・ルールの欄なし）なので入れない。フリーは deck_edit.js
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const SIZES = [['390', 390, 844], ['375', 375, 667], ['PC', 1280, 800]];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bads = [], logs = {}; let n = 0;
  const open = async (w, h) => {
    const sp = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, ...(sp ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const p0 = await open(390, 844);
  const HALF = process.env.HALF; // 2つに分けて流す（形式を1つおきに）
  const types = (await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not([data-type="deck"])')].map(x => x.dataset.type))).filter((t, i) => !HALF || i % 2 === Number(HALF));
  await p0.context().close();
  const one = async (t, [name, w, h]) => {
    const sp = w < 768, p = await open(w, h), log = [], bad = (x) => bads.push(`${name} ${t}: ${x}`);
    const start = async () => {
      await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
      await p.evaluate(t => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    };
    const show = async (sub) => {
      await p.evaluate(([sp, sub]) => {
        if (sp) return App.CreatorMobile.openSheet('rules', sub);
        if (sub) App.Creator.rulesSubTab = sub;
        const tab = document.querySelector('.cp-tab[data-cp-panel="rules"]');
        if (tab.classList.contains('cp-tab-on')) App.Creator.renderActivePanelContent('rules'); else tab.click();
      }, [sp, sub]);
      await p.waitForTimeout(500);
    };
    const close = () => p.evaluate((sp) => { if (sp) App.CreatorMobile.closeSheet(); else document.querySelector('.cp-tab[data-cp-panel="design"]').click(); }, sp).then(() => p.waitForTimeout(150));
    // 見出しの名前と、開いているか（中身が本当に見えているかも）
    const see = () => p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-sec-head')].filter(x => x.getClientRects().length).map(x => {
      const inner = [...x.parentElement.querySelectorAll('.rp-row, .rp-check, input, button:not(.rp-sec-head)')].some(e => e.getClientRects().length);
      return x.textContent.trim() + (x.getAttribute('aria-expanded') === 'true' ? '▴' : '▾') + (inner === (x.getAttribute('aria-expanded') === 'true') ? '' : '（中身と合わない）');
    }).join(' '));
    const note = async (what) => { const s = await see(); log.push(`${what}: ${s}`); return s; };
    const head = (i) => p.locator('#creator-inline-rules .rp-sec-head:visible').nth(i);
    const parts = () => p.evaluate(() => [...document.querySelectorAll('#creator-inline-rules :is(.rp-seg, .rp-pick, .seg-ctl, .rp-num, .rp-pick-list, input[type="checkbox"])')].map(e => e.className.replace(/\s+/g, '.') + ':' + e.tagName).join(' '));
    const fit = () => p.evaluate(() => { // 横のはみ出し（見えている物だけ）
      const box = document.querySelector('#cm-sheet-body').getBoundingClientRect();
      return [...document.querySelectorAll('#cm-sheet-body #creator-inline-rules *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > box.right + 1).map(e => e.className || e.tagName).slice(0, 3);
    });
    await start(); await show();
    let s = await note('最初');
    if (!s || /▴/.test(s)) bad(`最初に全部たたまれていない: ${s}`);
    const count = s.split(' ').length, last = count - 1;
    if (SHOT && sp) await p.screenshot({ path: `${SHOT}/${t}-${name}-たたむ.png` });
    if (sp) {
      const look = await p.evaluate(() => {
        const out = [], sheet = document.querySelector('#cm-sheet .cm-sheet-panel');
        const heads = [...document.querySelectorAll('#creator-inline-rules .rp-sec-head')].filter(x => x.getClientRects().length);
        heads.forEach(x => {
          const k = x.textContent.trim(), h = x.getBoundingClientRect().height, a = getComputedStyle(x, '::after');
          if (h < 44) out.push(`${k}: 高さ${h}`);
          if (a.content === 'none' || a.transform === 'none') out.push(`${k}: 開け閉めの印がない`);
          const same = [...sheet.querySelectorAll('button, .rp-head')].filter(e => e.getClientRects().length && e.textContent.trim() === k).length;
          if (same !== 1) out.push(`${k}: 同じ名前が${same}回`);
        });
        return out;
      });
      look.forEach(bad);
    }
    const shut = await parts();
    if (sp) await head(0).tap(); else await head(0).click();
    await p.waitForTimeout(80); await note('1つ目を開ける');
    await head(last).click(); await p.waitForTimeout(80); await note('最後も開ける');
    if (SHOT && sp) await p.screenshot({ path: `${SHOT}/${t}-${name}-開ける.png` });
    await p.evaluate(() => App.Creator.renderActivePanelContent('rules')); await p.waitForTimeout(150); await note('描き直す');
    await close(); await show(); await note('閉じて開き直す');
    await head(0).click(); await p.waitForTimeout(80); await note('1つ目を閉じる');
    for (let i = 0; i < last; i++) await head(i).click(); // 全部開ける
    await p.waitForTimeout(150); s = await note('全部開ける'); if (/▾/.test(s)) bad(`開かない見出し: ${s}`);
    if (sp) (await fit()).forEach(x => bad(`横にはみ出し ${x}`));
    await p.evaluate(() => App.Creator.renderActivePanelContent('rules')); await p.waitForTimeout(150);
    if (await parts() !== shut) bad('たたんだまま描くと、中の部品が変わる');
    await close(); await start(); await show(); s = await note('別のセット'); if (/▴/.test(s)) bad(`別のセットで開いたまま: ${s}`);
    if (/時間/.test(s)) { await close(); await show('time'); s = await note('「時間」を選んで開く'); if (s.split(' ').filter(x => /▴/.test(x)).join() !== '時間▴') bad(`「時間」だけが開いていない: ${s}`); }
    if (t === 'free') {
      await close(); await start();
      await p.evaluate(() => { App.Data.createdQuestions = [{ type: 'free_oral', q: 'Q1', correct: ['a'] }, { type: 'free_oral', q: 'Q2', correct: ['b'] }]; Object.assign(App.Data.currentConfig, { gameType: 'winthrough', winTarget: 2, winBy: 'score', scoreType: 'uniform', uniformPts: 1 }); });
      await show(); await note('届く');
      await p.evaluate(() => { const c = App.Data.currentConfig; c.winTarget = 5; App.RulePanel.soft(); }); await p.waitForTimeout(80); await note('届かなくなる');
      s = await see(); if (!/勝敗▴/.test(s) || !await p.locator('#rp-win-short').isVisible()) bad(`届かない知らせが隠れている: ${s}`);
    }
    (logs[t] = logs[t] || {})[name] = log; n++;
    await p.context().close();
  };
  const q = types.flatMap(t => SIZES.map(z => [t, z]));
  await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(...q.shift()); }));
  types.forEach(t => {
    const pc = logs[t].PC;
    ['390', '375'].forEach(k => logs[t][k].forEach((x, i) => { if (x !== pc[i]) bads.push(`${t}: ${k} と PC がちがう\n   ${k}: ${x}\n   PC: ${pc[i]}`); }));
    if (process.env.SHOW) console.log(t + '\n  ' + logs[t]['390'].join('\n  '));
  });
  bads.slice(0, 40).forEach(x => console.log('NG ' + x));
  console.log(bads.length ? `rule fold NG ${bads.length}` : `rule fold ok（${types.length}形式・${n}通り）`);
  await b.close();
})();
