// 見張り: PC（1280×800）で、押せる物にマウスを乗せても見た目が変わらない物を数える（2026-12-29 持ち主「文字の上に持ってくると、薄っすら押せそうと伝わるUI」。POLICY 3「乗せた時の地」）
//   主な画面（メニュー・保存したセット・サウンド編集・作る画面・司会者・「…」）で、見えている押せる物に1つずつ乗せ、
//   その物と中身の 地・文字の色・影・明るさ が変わったかを比べる。選んでいる物・スイッチの行・モニターの見本は数えない。
//   変わらない物があれば、style_app.css の「乗せた時の地」の一覧に足す（!important を重ねず、邪魔をしている元の行を直す）
//   使い方: node dev/tests/hover_guard.js → 「乗せて変わらない=0」
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const W = 1280, H = 800;
const collect = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05) return false; } return true; };
  const set = new Set();
  document.querySelectorAll('button, a[href], [role=button], [role=tab], summary, [onclick]').forEach(e => set.add(e));
  document.querySelectorAll('body *').forEach(e => { if (getComputedStyle(e).cursor === 'pointer' && e.parentElement && getComputedStyle(e.parentElement).cursor !== 'pointer') set.add(e); });
  const skip = (e) => e.disabled || e.matches('.on, .cp-tab-on, [aria-checked="true"], [aria-selected="true"], [aria-pressed="true"], #console-btn-phase-main, #creator-inline-add-btn, .ps-go, #menu-btn-create, input, select, textarea, label, svg *')
    || e.closest('#creator-monitor-preview, #creator-title-preview, #hc-monitor-frame, iframe, label') || e.querySelector('input[type=checkbox]');
  const out = [];
  for (const el of set) {
    if (skip(el) || !vis(el)) continue;
    if ([...set].some(o => o !== el && el.contains(o) && o.tagName === 'BUTTON' && el.tagName !== 'BUTTON')) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(cx, cy);
    if (!top || !(el === top || el.contains(top))) continue;
    const txt = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 16) || el.getAttribute('aria-label') || el.title || '(印)';
    let sel = el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].slice(0, 3).join('.') : '');
    if (!el.id) { const pid = el.closest('[id]'); if (pid && pid !== el) sel = '#' + pid.id + ' ' + sel; }
    out.push({ el, t: txt, sel, x: cx, y: cy });
  }
  window.__hg = out.map(o => o.el);
  return out.map(({ el, ...o }) => o);
};
const look = (i) => {
  const e = window.__hg[i]; if (!e) return '';
  return [e, ...e.querySelectorAll('*')].slice(0, 30).map(x => { const c = getComputedStyle(x); return [c.backgroundColor, c.color, c.boxShadow, c.filter, c.opacity, c.textDecorationLine, c.borderTopColor].join('|'); }).join(';');
};
const why = (i) => {
  const e = window.__hg[i]; const res = [];
  const walk = (rules) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue; } if (!r.selectorText || !r.style) continue; let m = false; try { m = e.matches(r.selectorText); } catch (x) { } if (!m) continue; for (const k of ['background', 'background-color', 'color', 'filter']) if (r.style.getPropertyPriority(k)) res.push(`${k} !important ← ${r.selectorText.slice(0, 110)}`); } };
  for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (x) { } }
  return res.slice(0, 3);
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = []; let total = 0;
  const check = async (p, scene) => {
    await p.mouse.move(1, H - 1);
    await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
    await p.waitForTimeout(250);
    const items = await p.evaluate(collect);
    for (let i = 0; i < items.length; i++) {
      await p.mouse.move(1, H - 1); await p.waitForTimeout(30);
      const a = await p.evaluate(look, i);
      await p.mouse.move(items[i].x, items[i].y); await p.waitForTimeout(40);
      const c = await p.evaluate(look, i);
      total++;
      if (a === c) bad.push(`${scene}: ${items[i].sel} 「${items[i].t}」 ${(await p.evaluate(why, i)).join(' / ')}`);
    }
  };
  const run = async (scene, fn) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', scene, e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => {
      window.open = () => null; window.App.State.currentShowId = 'S';
      const now = Date.now(); const qs = [{ type: 'free_oral', q: '日本でいちばん高い山は？', correct: ['富士山'] }, { type: 'free_oral', q: '日本でいちばん長い川は？', correct: ['信濃川'] }];
      window.__sets = { k0: { title: '年末クイズ 予選', createdAt: now, questions: qs, config: { mode: 'buzz' } }, k1: { title: '年末クイズ 決勝', createdAt: now - 1, folder: '年末', questions: qs } };
      window.__fakeDb.ref('saved_sets/S').set(window.__sets);
    });
    try { await fn(p); } catch (e) { console.log('STOP', scene, e.message.slice(0, 160)); bad.push(`${scene}: 止まった`); }
    await ctx.close();
  };
  const newSet = async (p, type) => {
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.waitForTimeout(300);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(900);
  };
  await run('メニュー', async (p) => { await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.dashboard)); await p.waitForTimeout(500); await check(p, 'メニュー'); });
  await run('保存したセット', async (p) => {
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(900); await check(p, '保存したセット');
    await p.evaluate(() => document.querySelector('.dash-folder')?.click()); await p.waitForTimeout(500); await check(p, 'フォルダの中');
  });
  await run('サウンド編集', async (p) => { await p.evaluate(() => document.getElementById('menu-btn-sound-library').click()); await p.waitForTimeout(900); await check(p, 'サウンド編集'); });
  await run('ルール設定の画面', async (p) => {
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); await p.waitForTimeout(600);
    await check(p, 'ルール設定の画面');
  });
  await run('作る画面', async (p) => {
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(600);
    await p.evaluate(() => window.App.Creator.loadSet('k0', JSON.parse(JSON.stringify(window.__sets.k0)))); await p.waitForTimeout(1000);
    await p.evaluate(() => [...document.querySelectorAll('#cp-right .cp-tab')].find(x => /ルール/.test(x.textContent))?.click()); await p.waitForTimeout(500);
    await check(p, '作る画面・ルール');
    await p.evaluate(() => [...document.querySelectorAll('#cp-right .cp-tab')].find(x => /デザイン/.test(x.textContent))?.click()); await p.waitForTimeout(600);
    await check(p, '作る画面・デザイン');
  });
  await run('択一', async (p) => { await newSet(p, 'choice'); await check(p, '作る画面・択一'); });
  await run('パネル', async (p) => { await newSet(p, 'panel_quiz'); await check(p, '作る画面・パネル'); });
  await run('司会者', async (p) => {
    await p.evaluate(() => window.App.Studio.quickStart({ title: '年末クイズ', config: { mode: 'buzz', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 30 }, questions: window.__sets.k0.questions }));
    await p.waitForTimeout(1000);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate((room) => ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true, joinedAt: i })), room);
    await p.waitForTimeout(600); await check(p, '待合室');
    for (let i = 0; i < 6 && await p.evaluate(() => window.App.Studio.currentStepId) !== 2; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(600); }
    const now = Date.now();
    await p.evaluate(([room, now]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: now, buzzPressAt: now }), [room, now]);
    await p.waitForTimeout(700); await check(p, '司会者・判定');
    await p.evaluate(() => document.getElementById('hc-more')?.click()); await p.waitForTimeout(500); await check(p, '司会者・…');
  });
  bad.forEach(l => console.log('  ' + l));
  console.log(`見た数=${total} 乗せて変わらない=${bad.length}`);
  await b.close();
})();
