// 見張り: PCの右の欄の▾の見出しが、ルールとデザインで同じ開き方か（2027-01-01 持ち主「ルールは出しっぱなしになるのに、デザインは出したらしまうんだよね。」）
//   形式の一覧は画面（形式選び）から取る。どの形式も、同じ手順を ルール・デザイン（テーマ）・デザイン（形と色）で動かす（片方だけちがう開き方になると落ちる）
//   1. 最初は全部たたむ。押した見出しだけが開く・閉じる。描き直しても、もう片方の欄へ行って戻っても、そのまま。別のセットでは全部たたむ
//   2. 見出しは全部 fold.js の物（▾が付いていて fold.js を通らない見出しがあると落ちる）
//   3. デザイン: 全部開けて中の物を1つずつ押しても、どの見出しも閉じない・押した見出しの場所が動かない・ほかの見出しの中身が古いまま残らない
//   4. 「名前を付けて残す」は1つだけ。「残りわずか」の動く見本は、ほかの見出しを触っても止まらない
//   5. スマホのデザインは横のタブのまま（▾は無い）
//   PART=0/3・1/3・2/3 で形式を3つに分ける（テーマと背景が増えて、2つだと1本が5分に収まらない）、ONLY=choice で1つだけ。SHOT=出力先 で写真も撮る
//   フリー（deck）はルールの欄が無いので入れない（デザインの欄は同じ物を借りている。deck_edit.js）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(process.env.ROOT || path.resolve(__dirname, '../..'), 'index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bads = []; let n = 0, pressed = 0;
  const open = async (sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const start = async (p, t) => {
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
    await p.evaluate(t => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(600);
  };
  const p0 = await open(true);
  const [part, parts] = (process.env.PART || '0/1').split('/').map(Number);
  const types = (await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not([data-type="deck"])')].map(x => x.dataset.type))).filter((t, i) => process.env.ONLY ? t === process.env.ONLY : i % parts === part);
  // 5. スマホのデザイン
  await start(p0, types[0]);
  const sp = await p0.evaluate(async () => {
    App.CreatorMobile.openSheet('design', 'look'); await new Promise(r => setTimeout(r, 300));
    const q = s => document.querySelectorAll('#cm-sheet ' + s), tabs = [...q('.design-subtab-btn')], out = [];
    for (const t of tabs) { t.click(); out.push(q('.design-subtab-btn.on').length === 1 && t.classList.contains('on') && q('.ds-body').length === 1 && q('.ds-body > *').length > 0); }
    return { tabs: tabs.length, ok: out.every(Boolean), fold: q('.ds-tabs .fold-head').length };
  });
  if (!sp.tabs || !sp.ok || sp.fold) bads.push(`スマホのデザインのタブ: ${JSON.stringify(sp)}`);
  await p0.context().close();

  const AREAS = [['ルール', 'rules'], ['テーマ', 'design', 'off'], ['形と色', 'design', 'on']];
  const one = async (t) => {
    const p = await open(false);
    for (const [name, panel, side] of AREAS) {
      const bad = (x) => bads.push(`${name} ${t}: ${x}`);
      const go = (k) => p.evaluate(k => { const x = document.querySelector(`.cp-tab[data-cp-panel="${k}"]`); if (!x.classList.contains('cp-tab-on')) x.click(); }, k).then(() => p.waitForTimeout(150));
      const show = async () => { await go(panel); if (side) { await p.evaluate(s => document.querySelector(`#cp-right [data-free="${s}"]`).click(), side); await p.waitForTimeout(100); } };
      const redraw = () => p.evaluate(k => App.Creator.renderActivePanelContent(k), panel).then(() => p.waitForTimeout(100));
      // 開いている見出しを 1、閉じている見出しを 0 で。中身が本当に見えているか・fold.js の見出しかも
      const see = () => p.evaluate(() => [...document.querySelectorAll('#cp-right :is(.rp-sec-head, .design-subtab-btn, .fold-head)')].filter(x => x.getClientRects().length).map(x => {
        const on = x.getAttribute('aria-expanded') === 'true', inner = [...x.parentElement.querySelectorAll('input, button:not(.fold-head), .rp-row, .ds-row')].some(e => e.getClientRects().length);
        return !x.matches('.fold-head') ? '（fold.jsを通らない）' : inner === on ? (on ? '1' : '0') : '（中身と合わない）';
      }).join(''));
      const press = (i) => p.evaluate(i => [...document.querySelectorAll('#cp-right .fold-head')].filter(x => x.getClientRects().length)[i].click(), i).then(() => p.waitForTimeout(80));
      await start(p, t); await show();
      const c = (await see()).length, want = Array(c).fill('0');
      const check = async (what) => { const s = await see(); if (s !== want.join('')) bad(`${what}: ${s}（同じ開き方なら ${want.join('')}）`); };
      const hit = async (i, what) => { await press(i); want[i] = want[i] === '1' ? '0' : '1'; await check(what); };
      if (c < 2) { bad(`見出しが${c}つ`); continue; }
      await check('最初');
      await hit(0, '1つ目を開ける'); await hit(c - 1, '最後も開ける');
      if (SHOT) await p.screenshot({ path: `${SHOT}/${t}-${name}.png` });
      await redraw(); await check('描き直す');
      await go(panel === 'rules' ? 'design' : 'rules'); await go(panel); await check('もう片方の欄へ行って戻る');
      await hit(0, '1つ目を閉じる'); await hit(0, 'また開ける');
      for (let i = 1; i < c - 1; i++) await hit(i, `${i + 1}つ目も開ける`);
      if (panel === 'design') {
        // 全部開けたまま、中の物を1つずつ押す
        const r = await p.evaluate(async () => {
          const bad = new Set(), box = document.getElementById('cp-right'), wait = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const SEL = '.ds-body :is([data-ds-key], [data-fx-key], [data-look-q], [data-look-c], [data-cs-key], [data-cs-arrange], [data-ground], [data-font-key], [data-tfx], [data-theme-id], [data-palette], .rp-tile, input[type="checkbox"])';
          const folds = () => [...box.querySelectorAll('.ds-fold')];
          // 描き直しても同じはずの中身（動く見本・読み込み中の絵は除く）
          const text = (f) => { const x = f.querySelector('.ds-body').cloneNode(true); x.querySelector('#design-timer-demo')?.remove(); return x.innerHTML; };
          let n = 0; const total = box.querySelectorAll(SEL).length;
          for (let i = 0; i < total; i++) {
            const e = box.querySelectorAll(SEL)[i]; if (!e || !(e.getClientRects().length || e.closest('.rp-pick-list')) || e.disabled) continue; // 「今の値と ›」の中身（隠れた札）も押す
            const f = e.closest('.ds-fold'), k = f.dataset.tab, what = `${k}の「${(e.getAttribute('aria-label') || e.textContent || e.parentElement.textContent).trim().slice(0, 10)}」`;
            f.scrollIntoView({ block: 'start' }); const top = f.getBoundingClientRect().top, end = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
            e.click(); await wait(); n++;
            document.querySelectorAll('.qd-ov').forEach(x => x.remove());
            const shut = folds().filter(x => x.matches('.fold-shut')); if (shut.length) { bad.add(`${what}を押すと閉じる: ${shut.map(x => x.dataset.tab)}`); break; }
            const now = f.isConnected ? f : box.querySelector(`.ds-fold[data-tab="${k}"]`), d = Math.round(now.getBoundingClientRect().top - top);
            if (d && !end && box.scrollTop + box.clientHeight < box.scrollHeight - 2) bad.add(`${what}を押すと${d}px動く`);
            const save = [...box.querySelectorAll('.lk-save')].filter(x => x.getClientRects().length).length, free = !!box.querySelector('[data-free="on"].on');
            if (save !== (free ? 1 : 0)) bad.add(`「名前を付けて残す」が${save}つ`);
            const was = {}; folds().forEach(x => { if (x.dataset.tab !== k) was[x.dataset.tab] = text(x); });
            App.Creator.renderActivePanelContent('design');
            folds().forEach(x => { const a = was[x.dataset.tab]; if (a !== undefined && a !== text(x)) bad.add(`${what}を押すと、${x.dataset.tab}が古いまま`); });
          }
          return { n, bad: [...bad].slice(0, 8) };
        });
        pressed += r.n; r.bad.forEach(bad); if (r.n < 5) bad(`押せた物が${r.n}`);
        await check('中の物を押した後');
        if (t === 'choice') { // 動く見本
          const run = await p.evaluate(async () => {
            App.Data.currentConfig.timeLimitEnabled = 'on'; App.Creator.renderActivePanelContent('design');
            const a = !!App.Design._timerDemoId; document.querySelector('#cp-right .ds-fold:not([data-tab="timer"]) [data-ds-key]')?.click();
            await new Promise(r => setTimeout(r, 300)); const b = !!App.Design._timerDemoId;
            document.querySelector('#cp-right .fold-head[data-tab="timer"]').click(); await new Promise(r => setTimeout(r, 300));
            return [a, b, !!App.Design._timerDemoId].join();
          });
          if (run !== 'true,true,false') bad(`残りわずかの見本: ${run}`);
        }
      }
      want.fill('0'); await start(p, t); await show(); await check('別のセット');
    }
    n++; await p.context().close();
  };
  const q = [...types]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
  bads.slice(0, 40).forEach(x => console.log('NG ' + x));
  console.log(bads.length ? `fold same NG ${bads.length}` : `fold same ok（${n}形式・押した物${pressed}）`);
  await b.close();
})();
