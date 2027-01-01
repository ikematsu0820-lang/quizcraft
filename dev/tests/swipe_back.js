// 見張り: スマホは、‹ のある画面ならどこでも、右へスワイプで ‹ と同じ所へ戻れる（2027-01-01 持ち主「ジャンル点だけ、左から右にスワイプしても変わらないや」）
//   どの画面で戻れるかは qc_shell.js の BACK の表1つ。ここでは
//     ・「新しいセット」に並ぶ全部の形式（足せば自動で見る）で、一覧 → 形式選び、書く画面 → 一覧。短いスワイプ・縦のスクロールでは戻らない
//     ・書きかけがある時は、‹ と同じ確かめが出て、「やめる」でそのまま（全部の形式）
//     ・index.html の ‹ のある画面が、表か NOT（出さない理由）のどちらにもない時は落ちる
//     ・数字の欄の上から始めても、数字の盤は開かない（押した時は開く）
//     ・動かしている途中、下に戻る先の画面が見えていて、戻った後と同じ中身・同じ場所（2027-01-01 持ち主「黒ではなく前の画面を見せる」）
//   動いている間の高さは slide_hold.js が見る
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const NOT = {
  'host-main-menu-view': '左上はログアウト', 'host-control-view': '進行中に手が当たって終わらないように', 'prog-config-view': 'スマホからは開かない',
  'respondent-view': '入口（右上は「ホーム」で、‹ ではない）', 'viewer-login-view': '入口（同じ）',
};
const bad = [];
// 下に敷いてある画面（戻る先の画面・1つ上の一覧の写し・書く画面の下の問題一覧）と、戻った後の画面
const UNDER = () => {
  const txt = (v) => v.innerText.replace(/\s+/g, ''), top = (v) => ((v.querySelector(':scope > .view-body') || {}).scrollTop || 0);
  const v = document.querySelector('.qc-under, .qc-peek, .cs-ghost-list') || (document.body.classList.contains('cs-on') && App.CreatorScript.pageOpen ? document.getElementById('cs-screen') : null);
  window.__under = v && v.matches('.qc-under, .qc-peek') ? v.id : ''; if (!v) return { id: '' };
  const r = v.getBoundingClientRect(); return { id: r.width > 300 && r.height > 600 && getComputedStyle(v).visibility !== 'hidden' ? v.id || '一覧' : '', text: txt(v), top: top(v) };
};
const AFTER = () => { const v = [...document.querySelectorAll('.view')].find(v => !v.classList.contains('hidden')); return { same: v.id === window.__under, text: v.innerText.replace(/\s+/g, ''), top: ((v.querySelector(':scope > .view-body') || {}).scrollTop || 0) }; };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.join(ROOT, 'dev/fakefb.js') }); await ctx.addInitScript(() => { window.__qcShowRuleScreen = false; });
    await ctx.route(/gstatic|googleapis\.com|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile, null, { timeout: 20000 }); await p.waitForTimeout(500);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(450);
    const cdp = await ctx.newCDPSession(p);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const swipe = async (dx, dy = 0, at = [40, 430]) => { await touch('touchStart', ...at); for (let i = 1; i <= 8; i++) { await touch('touchMove', at[0] + dx * i / 8, at[1] + dy * i / 8); await p.waitForTimeout(16); }
      const under = dx > 200 ? await p.evaluate(UNDER) : null;
      await touch('touchEnd'); await p.waitForTimeout(520);
      if (under && !under.id) bad.push(`${name}: スワイプの途中、下に何も無い`);
      if (under && under.id) { const s = await p.evaluate(AFTER); if (s.same && (s.text !== under.text || Math.abs(s.top - under.top) > 1)) bad.push(`${name}: 途中で下に見えた ${under.id} が、戻った後と違う（${under.top}→${s.top}「${under.text.slice(0, 30)}」→「${s.text.slice(0, 30)}」）`); }
      // 混んでいると片付けが遅れるので、少し待つ。残ったままなら落ちる
      if (!await p.waitForFunction(() => !document.querySelector('.qc-under, .qc-peek, .qc-drag, .cs-ghost-list, [data-peek]'), null, { timeout: 3000 }).then(() => true, () => false)) bad.push(`${name}: 下に敷いた画面が残る`); };
    const where = () => p.evaluate(() => { const v = [...document.querySelectorAll('.view')].find(v => !v.classList.contains('hidden')); return v.id !== 'creator-view' ? v.id : (document.body.classList.contains('cs-on') ? App.CreatorScript.pageOpen : App.CreatorMobile.screen === 'edit') ? '書く画面' : '一覧'; });
    const must = async (what, want) => { const s = await where(); if (s !== want) { bad.push(`${name} ${what}: ${want} のはずが ${s}`); return false; } return true; };
    const press = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].find(b => b.getClientRects().length).click(), sel);
    return { ctx, p, swipe, must, where, press };
  };
  const format = async (t) => {
    const { ctx, p, swipe, must, where, press } = await open(t);
    const card = async () => { await press(`#select-type-view .type-select-card[data-type="${t}"]`); await p.waitForTimeout(550); await ready('#cs-screen'); };
    // 混んでいると開くのが遅れるので、開き切るまで待つ。開かなければ下の must で落ちる
    const ready = (sel) => p.waitForFunction((sel) => { const e = document.querySelector(sel), r = e && e.getBoundingClientRect(); return r && r.width && Math.abs(r.left) < 1 && !document.querySelector('.qc-under, .qc-peek, .qc-drag, .cs-ghost-list, [data-peek]') && !document.getAnimations().some(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.contains(e)); }, sel, { timeout: 3000 }).catch(() => {});
    await card();
    if (t === 'deck') { // フリーは一覧と書く画面が1つ。絵と1枚ずつの列の上では戻らず（物を動かす所）、それより下の欄ではほかの一覧と同じに戻る
      if (!await must('選んだ時', '一覧')) return ctx.close();
      await swipe(190, 0, [60, 170]); await must('絵の上でスワイプ', '一覧'); await swipe(60); await must('短いスワイプ', '一覧');
      await p.evaluate(() => { App.Creator.hasUnsavedWork = () => false; }); await swipe(260); if (!await must('スワイプ', 'select-type-view')) return ctx.close();
      await card(); await p.evaluate(() => { App.Creator.hasUnsavedWork = () => true; }); await swipe(260);
    } else {
    if (!await must('選んだ時', '書く画面')) return ctx.close();
    await swipe(260); if (!await must('開いてすぐの書く画面でスワイプ', '一覧')) return ctx.close();
    await swipe(60); await must('一覧で短いスワイプ', '一覧');
    await swipe(120, -260); await must('一覧で縦のスクロール', '一覧');
    await swipe(260); if (!await must('一覧でスワイプ', 'select-type-view')) return ctx.close();
    await card(); if (!await must('もう1度選んだ時', '書く画面')) return ctx.close();
    await swipe(260); if (!await must('もう1度開いた書く画面でスワイプ', '一覧')) return ctx.close();
    await press('#creator-view .cs-new'); await p.waitForTimeout(500); await ready('#cs-screen');
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    await swipe(60); await must('書く画面で短いスワイプ', '書く画面');
    await swipe(260); await must('書く画面でスワイプ', '一覧');
    // 書きかけ・保存していない問題がある時の確かめ
    await p.evaluate(() => { App.Creator.hasUnsavedWork = () => true; });
    if (await where() === '書く画面') await swipe(260); else { await must('確かめの前', '一覧'); await swipe(260); }
    }
    const ask = await p.evaluate(() => { const o = document.querySelector('.qd-ov:not(.sh-out)'); return o ? o.innerText.replace(/\s+/g, ' ') : ''; });
    if (!/保存していない変更があります/.test(ask)) bad.push(`${t}: 保存していない時の確かめが出ない「${ask}」`);
    else {
      await press('.qd-ov:not(.sh-out) .qd-cancel, .qd-ov:not(.sh-out) button:last-of-type'); await p.waitForTimeout(450);
      const s = await p.evaluate(() => { const v = document.getElementById('creator-view'); return `${v.classList.contains('hidden')} ${Math.round(v.getBoundingClientRect().left)} ${v.style.cssText.trim()} ${v.classList.contains('mv-hold')} ${document.querySelectorAll('.cs-ghost-list').length}`; });
      if (s !== 'false 0  false 0') bad.push(`${t}: 確かめを「やめる」のあと、画面が元どおりでない「${s}」`);
    }
    await ctx.close();
  };
  const others = async () => {
    const { ctx, p, swipe, must, press } = await open('ほか');
    await p.evaluate(() => App.Dashboard.enter()); await p.waitForTimeout(450); // メニューの中身（番組ID など）は、メニューに入った時に入る
    const miss = await p.evaluate((NOT) => { const has = App.SwipeBack.BACK.map(r => r.id); return [...document.querySelectorAll('.view')].filter(v => v.querySelector('.header-back-btn, .qc-back') && !has.includes(v.id) && !NOT[v.id]).map(v => v.id); }, NOT);
    if (miss.length) bad.push(`‹ があるのにスワイプで戻れない画面: ${miss.join('・')}（qc_shell.js の BACK か、この試験の NOT に）`);
    for (const id of ['select-type-view', 'saved-items-view', 'public-sets-view', 'sound-library-view']) {
      await p.evaluate((id) => App.Ui.showView(id), id); await p.waitForTimeout(450);
      await swipe(60); await must(`${id} で短いスワイプ`, id);
      // 一覧が空・読めない時も、画面のどこから始めても（見出し・検索の欄・ボタン・何もない所・一番下）。始めた所の欄やボタンは動かない
      const spots = await p.evaluate((id) => {
        const o = { 見出し: [150, 40], 何もない所: [40, 600], 一番下: [40, 830] };
        document.querySelectorAll(`#${id} .view-body :is(input, button, select)`).forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.top > 60 && r.bottom < 800 && r.left < 120) o[(e.placeholder || e.textContent || e.id).trim().slice(0, 12)] = [r.left + 12, r.top + r.height / 2]; });
        return Object.entries(o).slice(0, 9);
      }, id);
      if (id === 'public-sets-view' && !spots.some(([n]) => /探す/.test(n))) bad.push('みんなのセット: 検索の欄が見つからない');
      for (const [n, at] of spots) {
        await p.evaluate((id) => App.Ui.showView(id), id); await p.waitForTimeout(400);
        await swipe(250, 0, at); await must(`${id}「${n}」の上からスワイプ`, 'host-main-menu-view');
        if (await p.evaluate(() => /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || ''))) bad.push(`${id}「${n}」: スワイプで欄に入った`);
      }
    }
    // フォルダの中は、1つ上へ
    await p.evaluate(() => { localStorage.setItem('qc_meta_bf1_S', '1'); const s = { title: 'あ', createdAt: 1767000000000, folder: '年末', config: { mode: 'normal' }, questions: [{ type: 'free_oral', q: 'い', correct: ['う'] }] }; window.__fakeDb.ref('saved_sets/S').set({ k: s }); window.__fakeDb.ref('saved_sets_meta/S').set({ k: App.Dashboard.buildSetMeta(s) }); App.Dashboard.openSavedItems(); }); await p.waitForTimeout(600);
    await p.evaluate(() => { App.Dashboard._folder = '年末'; App.Dashboard.runFilter(); }); await p.waitForTimeout(200);
    await swipe(260); await must('フォルダの中でスワイプ', 'saved-items-view'); const f = await p.evaluate(() => App.Dashboard._folder); if (f) bad.push(`フォルダの中でスワイプ: まだ「${f}」の中`);
    // 数字の欄の上から
    await p.evaluate(() => App.Ui.showView('select-type-view')); await p.waitForTimeout(400);
    await press('#select-type-view .type-select-card[data-type="panel_genre"]'); await p.waitForTimeout(700);
    const at = await p.evaluate(() => { document.activeElement && document.activeElement.blur(); const i = [...document.querySelectorAll('#creator-view input[type="number"]')].find(e => e.getClientRects().length && e.getBoundingClientRect().top > 60); const r = i.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await swipe(60, 0, at); if (await p.evaluate(() => !!document.getElementById('np-ov'))) bad.push('数字の欄の上から始めたスワイプで、数字の盤が開く');
    await p.touchscreen.tap(...at); await p.waitForTimeout(400); if (!await p.evaluate(() => !!document.getElementById('np-ov'))) bad.push('数字の欄を押しても、数字の盤が開かない');
    await ctx.close();
  };
  const o0 = await open('形式'); const types = await o0.p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled)')].map(c => c.dataset.type)); await o0.ctx.close();
  if (types.length < 10) bad.push(`形式が ${types.length} しか見つからない`);
  const only = process.env.ONLY; const jobs = [['ほか', others], ...types.map(t => [t, () => format(t)])].filter(([n]) => !only || n === only);
  await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = jobs.shift());) { try { await j[1](); } catch (e) { bad.push(`${j[0]}: 止まった ${e.message.split('\n')[0]}`); } } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(`形式 ${types.length}・戻れない所 ${bad.length}`);
  if (bad.length) process.exit(1); else console.log('swipe back ok');
})();
