// 作業用（dev・main には入れない）: シートと窓の見た目の点検（撮るだけ・測るだけ）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'sheetcheck'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://127.0.0.1:8765/index.html';
const { chromium } = require('playwright');
const seedSrc = fs.readFileSync(path.join(__dirname, 'send_pick.js'), 'utf8').match(/const seed = (\(\) => \{[\s\S]*?\n\});/)[1];
const PF = process.env.PROTO || ''; const TAG = PF ? 'after-' : 'now-';
const rd = (n) => (PF && fs.existsSync(path.join(__dirname, n)) ? fs.readFileSync(path.join(__dirname, n), 'utf8') : '');
const css = rd('sheetcheck_proto.css'), js = rd('sheetcheck_proto.js');
const VPS = [['390', 390, 844, true, 394], ['375', 375, 667, true, 307], ['land', 844, 390, true, 220], ['pc', 1280, 800, false, 0]].filter(v => !process.env.VP || process.env.VP.split(',').includes(v[0]));
const log = (...a) => console.log(TAG, ...a);
const report = [];
const MEAS = (sel) => {
  const boxes = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length); const b = boxes[boxes.length - 1]; if (!b) return null;
  const R = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v)); };
  const cs = getComputedStyle(b); const ov = b.parentElement; const oc = getComputedStyle(ov);
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden'; };
  const items = [...b.querySelectorAll('button, input, select, textarea, label')].filter(vis).map(e => { const c = getComputedStyle(e); const line = /inset/.test(c.boxShadow) && /0px 0px 0px 1px/.test(c.boxShadow) ? 'ring' : (parseFloat(c.borderTopWidth) && c.borderTopStyle !== 'none' && parseFloat(c.borderLeftWidth) ? 'border' : ''); return { t: (e.textContent.trim() || e.getAttribute('aria-label') || e.placeholder || e.tagName).slice(0, 18), tag: e.tagName.toLowerCase(), r: R(e), fs: c.fontSize, fw: c.fontWeight, c: c.color, bg: c.backgroundColor + (c.backgroundImage !== 'none' ? ' IMG' : ''), al: c.textAlign, rad: c.borderRadius, line }; });
  const t = [...b.querySelectorAll('.qd-title, .im-title, .snd-sheet-title, .modal-title, h3, .cm-sheet-head span, .cm-sheet-head')].find(vis); const tc = t && getComputedStyle(t);
  const over = [...b.querySelectorAll('*')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map(e => (e.className || e.tagName) + ':' + e.textContent.trim().slice(0, 16)).slice(0, 5);
  const a = document.activeElement;
  return { box: R(b), sh: b.scrollHeight, ch: b.clientHeight, rad: cs.borderRadius, bg: cs.backgroundColor, back: oc.backgroundColor, title: t ? [t.textContent.trim().slice(0, 20), tc.fontSize, tc.fontWeight, tc.color, tc.textAlign].join('|') : '', items, over, act: a && /INPUT|TEXTAREA/.test(a.tagName) ? R(a) : null };
};
(async () => {
  const b = await chromium.launch();
  for (const [tag, w, h, mob, kb] of VPS) {
    const page = async () => {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mob, hasTouch: mob });
      await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
      await ctx.route(/gstatic\.com\/firebase|jsdelivr|googletagmanager/, r => r.abort());
      const p = await ctx.newPage(); p.on('pageerror', e => log('ERR', tag, e.message));
      await p.goto(APP); await p.waitForTimeout(900); await p.evaluate(() => { window.open = () => null; });
      await p.evaluate(() => window.App.Dialog.style());
      if (css) await p.addStyleTag({ content: css }); if (js) await p.addScriptTag({ content: js });
      return p;
    };
    const cap = async (p, n, sel = '.qd-box', ms = 550) => {
      await p.waitForTimeout(ms); const m = await p.evaluate(MEAS, sel); await p.screenshot({ path: `${OUT}/${TAG}${tag}-${n}.png` });
      if (!m) { log('NONE', tag, n); return null; } report.push({ vp: tag, n, ...m }); return m;
    };
    // キーボードが出た時に見える所: iPhone は書く欄が見えるまで画面ごと上へずれる（下に張り付いたシートも一緒に）
    const kbShot = async (p, n, sel) => {
      if (!kb) return; const m = await p.evaluate(MEAS, sel); if (!m || !m.act) { log('KB', tag, n, 'no input'); return; }
      const visH = h - kb; const pan = Math.min(kb, Math.max(0, m.act[1] + m.act[3] + 8 - visH));
      log('KB', tag, n, JSON.stringify({ visH, pan, input: m.act, box: m.box, inputVisible: Math.max(0, Math.min(visH + pan, m.act[1] + m.act[3]) - Math.max(pan, m.act[1])), boxVisible: Math.max(0, Math.min(visH + pan, m.box[1] + m.box[3]) - Math.max(pan, m.box[1])), hidden: m.items.filter(i => i.tag === 'button' && i.r[1] + i.r[3] > visH + pan + 2).map(i => i.t) }));
      await p.screenshot({ path: `${OUT}/${TAG}${tag}-${n}-kb.png`, clip: { x: 0, y: pan, width: w, height: visH } });
    };
    const tryDo = async (n, fn) => { try { await fn(); } catch (e) { log('FAIL', tag, n, String(e.message).slice(0, 200)); } };
    const clear = async (p) => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(280); } };
    // 待合室
    await tryDo('lobby', async () => {
      const p = await page();
      const qs = Array.from({ length: 10 }, (_, i) => ({ type: 'free_oral', q: '問題' + (i + 1), correct: ['A'] }));
      await p.evaluate((q) => { window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '早押し前半', config: { mode: 'buzz', buzzWrongAction: 'next', buzzPenalty: 'none', buzzRequeue: 'reset' }, questions: q }); }, qs); await p.waitForTimeout(1600);
      const row = (k) => p.evaluate((k) => { document.querySelector(`#host-lobby .hl-set-row[data-k="${k}"]`).click(); }, k);
      await row('pen'); await cap(p, 'lobby-pen'); await clear(p);
      await row('num'); await cap(p, 'lobby-num');
      await p.evaluate(() => { [...document.querySelectorAll('.qd-ov:not(.sh-out) button')].find(x => /ほかの番号/.test(x.textContent)).click(); }); await cap(p, 'lobby-num-input'); await kbShot(p, 'lobby-num-input', '.qd-box'); await clear(p);
      await p.evaluate(() => { window.App.HostConsole.monitorMenu(); }); await cap(p, 'mon-open'); await clear(p);
      await p.evaluate(() => { window.App.MonitorPair.ask(); }); await cap(p, 'mon-pair'); await kbShot(p, 'mon-pair', '.qd-box'); await clear(p);
      for (let i = 0; i < 2; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(700); }
      await p.evaluate(() => { window.App.HostConsole.openMore(); }); await cap(p, 'host-more'); await clear(p);
      await p.evaluate(() => { window.App.Studio.switchSetMidShow(); }); await cap(p, 'host-switch'); await clear(p);
      await p.context().close();
    });
    // 保存したセット
    await tryDo('saved', async () => {
      const p = await page(); await p.evaluate(`(${seedSrc})()`);
      await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200); await p.evaluate(() => window.App.Dashboard.ensureSet('k_s4')); await p.waitForTimeout(300);
      await p.evaluate(() => { [...document.querySelectorAll('button')].find(b => /^並び順/.test(b.textContent.trim()) && b.offsetParent).click(); }); await cap(p, 'sort'); await clear(p);
      await p.evaluate(() => { window.App.Dashboard.openItemMenu('k_s4', 'set'); }); await cap(p, 'set-menu', '#item-menu-modal .im-box'); await clear(p);
      await p.evaluate(() => { window.App.Dashboard.pickFolder('k_s4'); }); await cap(p, 'folder'); await clear(p);
      await p.evaluate(() => { window.App.Dashboard.renameItem('k_s4', 'set'); }); await cap(p, 'rename'); await kbShot(p, 'rename', '.qd-box'); await clear(p);
      await p.evaluate(() => { window.App.Dashboard.pickSets('2026年年末クイズ›決勝'); }); await p.waitForTimeout(400); await p.evaluate(() => { document.querySelectorAll('.dp-row')[0].click(); document.querySelectorAll('.dp-row')[2].click(); }); await cap(p, 'pick-sets'); await clear(p);
      await p.evaluate(() => { window.App.Dashboard.removeFolder('2026年年末クイズ›早押し'); }); await cap(p, 'confirm'); await clear(p);
      await p.evaluate(() => { window.App.Dashboard.testItem('k_s4', 'set'); }); await cap(p, 'number'); await clear(p);
      await p.evaluate(() => { window.App.SoundLibrary.itemMenu({ id: 'x', cat: 'se', name: 'ファンファーレ' }); }); await cap(p, 'sound-item'); await clear(p);
      await p.evaluate(() => { document.getElementById('menu-btn-host').click(); }); await p.waitForTimeout(1500);
      await p.evaluate(() => { const s = document.getElementById('studio-program-select'); s.value = [...s.options].find(o => /今年の漢字/.test(o.textContent)).value; window.App.SelectSheet.open(s); }); await cap(p, 'select-sheet');
      if (mob) { await p.evaluate(() => document.querySelector('.qd-find')?.focus()); await kbShot(p, 'select-sheet', '.qd-box'); }
      await clear(p); await p.context().close();
    });
    // 作る画面
    await tryDo('create', async () => {
      const p = await page();
      const go = async (t) => { await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400); await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(1000); await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); x && x.click(); }); await p.waitForTimeout(900); };
      await p.evaluate(() => { window.__qcShowRuleScreen = false; });
      await go('choice');
      await p.evaluate(() => { window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, label: 'やめる', kind: 'cancel' }], { list: true }); }); await cap(p, 'row-img'); await clear(p);
      await p.evaluate(() => { window.App.ModeTabs ? 0 : 0; window.App.Dialog.choose('', [{ label: '保存して切り替え', value: 'keep', kind: 'ok' }, { label: '消して切り替え', value: 'drop', kind: 'danger' }, { label: 'やめる', value: null, kind: 'plain' }], { title: '書きかけの問題' }); }); await cap(p, 'draft-switch'); await clear(p);
      await p.evaluate(() => { window.App.Dialog.choose('保存していない変更があります', [{ label: '保存して戻る', value: 1, kind: 'ok' }, { label: '保存しないで戻る', value: 2, kind: 'danger' }, { label: '編集を続ける', value: null, kind: 'plain' }]); }); await cap(p, 'leave'); await clear(p);
      await p.evaluate(() => { window.App.Design._openGridModal(window.App.Data.currentDesign || {}, () => { }); }); await cap(p, 'grid', '#design-grid-modal .design-modal-content'); await clear(p);
      await p.evaluate(() => { window.App.PanelBoard.openPaste(document.createElement('div')); }); await p.waitForTimeout(500); await p.evaluate(() => document.getElementById('pb-paste-text').focus()); await cap(p, 'paste', '#pb-paste-modal .design-modal-content'); await kbShot(p, 'paste', '#pb-paste-modal .design-modal-content'); await clear(p);
      const phone = await p.evaluate(() => window.App.CreatorMobile.isMobile());
      if (phone) {
        await p.evaluate(() => window.App.CreatorMobile.openSheet('rules')); await cap(p, 'cm-rules', '#cm-sheet .cm-sheet-panel');
        const n = await p.evaluate(() => { const x = [...document.querySelectorAll('#cm-sheet .rp-pick')].filter(e => e.offsetParent); x[0] && x[0].click(); return x.length; }); log(tag, 'rp-pick', n); if (n) { await cap(p, 'cm-rule-pick'); await clear(p); }
        await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'fx')); await p.waitForTimeout(700);
        await p.evaluate(() => { [...document.querySelectorAll('[data-snd-rows] [data-scene="seCorrect"]')].filter(x => x.offsetParent).pop()?.click(); }); await cap(p, 'sound', '.snd-sheet'); await clear(p);
      } else {
        await p.evaluate(() => { document.querySelector('.cp-tab[data-cp-panel="design"]')?.click(); }); await p.waitForTimeout(700);
        const l = await p.evaluate(() => { const x = [...document.querySelectorAll('[data-ds-pick]')].filter(e => e.offsetParent); x[0] && x[0].click(); return x.map(e => e.dataset.dsTitle); }); log(tag, 'ds-pick', JSON.stringify(l)); if (l.length) { await cap(p, 'ds-pick'); await clear(p); }
        await p.evaluate(() => document.querySelector('#cp-right .design-subtab-btn[data-tab="sound"]')?.click()); await p.waitForTimeout(500);
        await p.evaluate(() => { [...document.querySelectorAll('[data-snd-rows] [data-scene="seCorrect"]')].filter(x => x.offsetParent).pop()?.click(); }); await cap(p, 'sound', '.snd-sheet'); await clear(p);
        await p.evaluate(() => { document.querySelector('.cp-tab[data-cp-panel="rules"]')?.click(); }); await p.waitForTimeout(700);
        const r = await p.evaluate(() => { const x = [...document.querySelectorAll('.rp-pick')].filter(e => e.offsetParent); x[0] && x[0].click(); return x.length; }); log(tag, 'rp-pick', r); if (r) { await cap(p, 'rule-pick'); await clear(p); }
      }
      await p.context().close();
    });
    // パネルのマスの上に書く画面（スマホ）: 出る時の1コマずつ
    if (mob && w < 768) await tryDo('panelcell', async () => {
      const p = await page();
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(1000); await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); x && x.click(); }); await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/${TAG}${tag}-pc-0.png` });
      const fr = await p.evaluate(() => new Promise(res => { const t0 = performance.now(), o = []; const tick = () => { const e = document.getElementById('pc-ov'); if (e) { const r = e.getBoundingClientRect(); o.push([Math.round(performance.now() - t0), Math.round(r.top), getComputedStyle(e).opacity, e.getAnimations().map(a => a.animationName).join()]); } if (performance.now() - t0 < 600) requestAnimationFrame(tick); else res(o); }; document.querySelector('.pbg-num .pbg-cell').click(); requestAnimationFrame(tick); }));
      log(tag, 'pc-ov 出方', JSON.stringify(fr.slice(0, 4)), '…', JSON.stringify(fr.slice(-1)));
      await p.screenshot({ path: `${OUT}/${TAG}${tag}-pc-1.png` });
      await p.evaluate(() => { const e = document.getElementById('pc-ov'); e.style.animation = 'none'; void e.offsetHeight; e.style.animation = ''; });
      for (const t of [60, 140, 340]) { await p.evaluate((t) => { const a = document.getElementById('pc-ov').getAnimations()[0]; if (a) { a.pause(); a.currentTime = t; } }, t); await p.screenshot({ path: `${OUT}/${TAG}${tag}-pc-f${t}.png` }); }
      await p.evaluate(() => document.getElementById('pc-ov').getAnimations().forEach(a => a.finish()));
      const g = await p.evaluate(() => new Promise(res => { const t0 = performance.now(); document.querySelector('#pc-ov .pc-done').click(); const tick = () => { if (!document.getElementById('pc-ov') || performance.now() - t0 > 900) res(Math.round(performance.now() - t0)); else requestAnimationFrame(tick); }; tick(); }));
      log(tag, 'pc-ov 消えるまで', g, 'ms');
      await p.context().close();
    });
    // 解答者
    await tryDo('player', async () => {
      const p = await page();
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本で一番高い山は？', c: ['富士山', '北岳'], correct: [0] }] }); }); await p.waitForTimeout(1200);
      const room = await p.evaluate(() => window.App.State.currentRoomId);
      await p.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'シー'; joinRoom(); }, room); await p.waitForTimeout(1400);
      await p.evaluate(() => document.querySelector('#player-leave-btn').click()); await cap(p, 'pl-leave'); await clear(p);
      await p.evaluate(() => { window.App.Dialog.choose('', [{ label: '続きから入る', value: 'back', kind: 'ok' }, { label: '別の人として参加', value: 'new', kind: 'plain' }, { label: 'やめる', value: null, kind: 'cancel' }], { title: '「たろう」さんは参加済み' }); }); await cap(p, 'pl-same'); await clear(p);
      await p.context().close();
    });
    // 番組構成
    await tryDo('prog', async () => {
      const p = await page(); await p.evaluate(`(${seedSrc})()`);
      await p.evaluate(() => { const S = window.__fakeDb._get('saved_sets/S/k_x'); window.App.Dashboard.itemCache = {}; window.App.ProgConfig.loadProgramForDashboard({ title: '番組', playlist: [Object.assign({ key: 'k_x' }, S)], createdAt: 1 }); }); await p.waitForTimeout(1200);
      await p.screenshot({ path: `${OUT}/${TAG}${tag}-prog-view.png` });
      await p.evaluate(() => window.App.ProgConfig.openAddMenu()); await cap(p, 'prog-add', '#prog-add-menu-modal .modal-content'); await clear(p);
      await p.evaluate(() => window.App.ProgConfig.openSetSelector()); await cap(p, 'prog-sel', '#prog-set-selector-modal .modal-content'); await clear(p);
      await p.evaluate(() => window.App.ProgConfig.openSettings(0, null)); await cap(p, 'prog-set', '#prog-settings-modal .modal-content'); await clear(p);
      await p.context().close();
    });
  }
  await b.close();
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report, null, 1));
})();
