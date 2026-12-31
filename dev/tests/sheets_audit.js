// 作業用（dev・main には入れない）: 下から出るシートとポップアップを本当に開いて閉じ、位置・濃さを1コマずつ測る
//   node dev/tests/sheets_audit.js <saved|create|game|host|player|prog>
const path = require('path'); const fs = require('fs');
const G = process.argv[2];
const OUT = path.join(__dirname, 'out', 'sheets'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seedSrc = fs.readFileSync(path.join(__dirname, 'send_pick.js'), 'utf8').match(/const seed = (\(\) => \{[\s\S]*?\n\});/)[1];
const REC = () => {
  window.__rec = (sel, ms) => new Promise(res => {
    const t0 = performance.now(); const fr = [];
    const read = () => {
      const o = {};
      for (const [k, s] of Object.entries(sel)) {
        if (!s) continue;
        const all = [...document.querySelectorAll(s)]; const el = all[all.length - 1];
        if (!el) { o[k] = null; continue; }
        const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || (!r.width && !r.height)) { o[k] = null; continue; }
        const m = (cs.backgroundColor.match(/[\d.]+/g) || []).map(Number);
        o[k] = { y: +r.top.toFixed(1), x: +r.left.toFixed(1), h: +r.height.toFixed(1), w: +r.width.toFixed(1), op: +(+cs.opacity).toFixed(3), bg: m.length === 4 ? m[3] : m.length === 3 ? 1 : 0 };
      }
      return o;
    };
    const tick = () => { fr.push([+(performance.now() - t0).toFixed(1), read()]); if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res(fr); };
    requestAnimationFrame(tick);
  });
};
// 開く時: 箱が最初に見えたコマからの、動いた距離・薄さ・かかった時間
const openSum = (fr) => {
  const i = fr.findIndex(f => f[1].box); if (i < 0) return { shown: false };
  const v = fr.slice(i).filter(f => f[1].box); const L = v[v.length - 1][1]; const F = v[0][1];
  const far = (f) => Math.abs(f[1].box.y - L.box.y) > 0.6 || Math.abs(f[1].box.x - L.box.x) > 0.6 || Math.abs(f[1].box.w - L.box.w) > 0.6 || Math.abs(f[1].box.op - L.box.op) > 0.01;
  const bfar = (f) => f[1].bg && L.bg && (Math.abs(f[1].bg.op - L.bg.op) > 0.01 || Math.abs(f[1].bg.bg - L.bg.bg) > 0.01);
  let last = -1; v.forEach((f, k) => { if (far(f)) last = k; }); let bl = -1; v.forEach((f, k) => { if (bfar(f)) bl = k; });
  return { shown: true, dy: +(F.box.y - L.box.y).toFixed(1), dx: +(F.box.x - L.box.x).toFixed(1), dw: +(F.box.w - L.box.w).toFixed(1), op0: F.box.op, h: L.box.h, ms: last < 0 ? 0 : Math.round(v[Math.min(last + 1, v.length - 1)][0] - v[0][0]), bgMs: bl < 0 ? 0 : Math.round(v[Math.min(bl + 1, v.length - 1)][0] - v[0][0]), frames: v.length };
};
const closeSum = (fr) => {
  const F = fr[0][1]; if (!F.box) return { err: '始めに無い' };
  const g = fr.findIndex(f => !f[1].box); const L = g < 0 ? fr[fr.length - 1] : fr[g - 1];
  const s = fr.findIndex(f => f[1].box && (Math.abs(f[1].box.y - F.box.y) > 0.6 || Math.abs(f[1].box.x - F.box.x) > 0.6 || Math.abs(f[1].box.op - F.box.op) > 0.01 || Math.abs(f[1].box.w - F.box.w) > 0.6));
  return { gone: g >= 0, dy: +(L[1].box.y - F.box.y).toFixed(1), dx: +(L[1].box.x - F.box.x).toFixed(1), op: L[1].box.op, ms: g < 0 ? null : s < 0 ? 0 : Math.round(fr[g][0] - fr[s][0]) };
};
const LOOK = (sel) => {
  const all = [...document.querySelectorAll(sel.box)]; const b = all[all.length - 1]; if (!b) return null;
  const cs = getComputedStyle(b), r = b.getBoundingClientRect(); const be = getComputedStyle(b, '::before');
  const bgEl = sel.bg ? [...document.querySelectorAll(sel.bg)].pop() : null; const bc = bgEl ? getComputedStyle(bgEl) : null;
  const vis = (e) => { const q = e.getBoundingClientRect(); return q.width && q.height && getComputedStyle(e).visibility !== 'hidden'; };
  const isGrab = (c, w, h) => parseFloat(w) >= 24 && parseFloat(w) <= 60 && parseFloat(h) <= 6 && parseFloat(h) >= 2;
  let grab = be.content !== 'none' && isGrab(be, be.width, be.height) ? `${be.width}x${be.height} ${be.backgroundColor}` : '';
  if (!grab) [...b.querySelectorAll('*')].slice(0, 12).forEach(e => { const q = getComputedStyle(e); const p = getComputedStyle(e, '::before'); if (isGrab(q, q.width, q.height) && !e.children.length && !e.textContent) grab = `${q.width}x${q.height} ${q.backgroundColor}`; else if (p.content !== 'none' && isGrab(p, p.width, p.height)) grab = `${p.width}x${p.height} ${p.backgroundColor}`; });
  const t = [...b.querySelectorAll('.qd-title, .im-title, #cm-sheet-title, .snd-sheet-title, .ps-title, .np-label, .modal-title, h3, .csp-head b, .tr-title, .tp-title')].find(vis);
  const ts = t ? getComputedStyle(t) : null;
  const btns = [...b.querySelectorAll('button')].filter(vis).map(e => { const q = e.getBoundingClientRect(); return `${(e.textContent.trim() || e.getAttribute('aria-label') || '?').slice(0, 14)}@${Math.round(q.left - r.left)},${Math.round(q.top - r.top)} ${Math.round(q.width)}x${Math.round(q.height)}`; });
  return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), below: Math.round(innerHeight - r.bottom), radius: cs.borderRadius, bg: cs.backgroundColor, pad: cs.padding, maxH: cs.maxHeight, z: bgEl ? bc.zIndex : cs.zIndex, back: bc ? bc.backgroundColor + (bc.backdropFilter && bc.backdropFilter !== 'none' ? ' ' + bc.backdropFilter : '') : '', grab, title: t ? `${t.textContent.trim().slice(0, 20)} | ${ts.fontSize} ${ts.fontWeight} ${ts.color} ${ts.textAlign}` : '', btns: btns.length > 14 ? btns.slice(0, 7).concat('…', btns.slice(-3)) : btns, nbtn: btns.length };
};
const res = [];
let b;
async function page(w, h, opt = {}) {
  const mob = w < 768;
  const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h }, deviceScaleFactor: mob ? 2 : 1, isMobile: mob, hasTouch: mob }, opt));
  await ctx.addInitScript({ path: FAKEFB }); await ctx.addInitScript(REC);
  const p = await ctx.newPage(); p._mob = mob; p._w = w;
  p.on('pageerror', e => console.log('ERR', w, e.message));
  await ctx.route(/gstatic\.com\/firebase|jsdelivr|googletagmanager/, r => r.abort());
  await p.goto(APP + (opt.q || '')); await p.waitForTimeout(900);
  await p.evaluate(() => { window.open = () => null; });
  p._cdp = await ctx.newCDPSession(p);
  return p;
}
const W = (p, ms) => p.waitForTimeout(ms);
async function run(p, id, name, sel, open, closes = {}, o = {}) {
  const r = { id, name, w: p._w, rm: !!o.rm };
  const tag = `${id}-${p._w}${o.rm ? '-rm' : ''}`;
  const doOpen = async (ms) => {
    if (o.before) await o.before(p);
    const [fr] = await Promise.all([p.evaluate(([s, ms]) => window.__rec(s, ms), [sel, ms]), (async () => { await W(p, 60); await (typeof open === 'function' && open.length ? open(p) : p.evaluate(open)); })()]);
    return fr;
  };
  try {
    if (!o.rm && !o.noBefore) await p.screenshot({ path: `${OUT}/${tag}-0.png` }).catch(() => {});
    const fr = await doOpen(o.ms || 900); r.open = openSum(fr); r.trace = fr.filter(f => f[1].box).slice(0, 30).map(f => [Math.round(f[0]), f[1].box.y, f[1].box.op, f[1].bg ? f[1].bg.bg * f[1].bg.op : null]);
    if (r.open.shown) { r.look = await p.evaluate(LOOK, sel); if (!o.rm) await p.screenshot({ path: `${OUT}/${tag}-1.png` }); }
    else await p.screenshot({ path: `${OUT}/${tag}-NG.png` });
    r.close = {};
    let first = true;
    for (const [k, act] of Object.entries(closes)) {
      if (!r.open.shown) break;
      if (!first) { const f2 = await doOpen(700); if (!openSum(f2).shown) { r.close[k] = { err: '開き直せない' }; continue; } }
      first = false;
      const [cf] = await Promise.all([p.evaluate(([s, ms]) => window.__rec(s, ms), [sel, act === 'drag' ? 2000 : 750]), (async () => {
        await W(p, 60);
        if (act === 'esc') await p.keyboard.press('Escape');
        else if (act === 'out') { const v = p.viewportSize(); if (p._mob) await p.touchscreen.tap(v.width / 2, 12); else await p.mouse.click(12, v.height / 2); }
        else if (act === 'drag') {
          const q = await p.evaluate((s) => { const a = [...document.querySelectorAll(s)]; const r = a[a.length - 1].getBoundingClientRect(); return [r.left + r.width / 2, r.top + 12]; }, sel.box);
          const T = (type, y) => p._cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: q[0], y }] });
          await T('touchStart', q[1]); for (let i = 1; i <= 10; i++) { await T('touchMove', q[1] + i * 26); await W(p, 16); } await T('touchEnd');
        } else await p.evaluate(act);
      })()]);
      const c = closeSum(cf); if (act === 'drag') c.maxDy = Math.max(...cf.filter(f => f[1].box).map(f => f[1].box.y)) - cf[0][1].box.y;
      r.close[k] = c;
      if (!c.gone && o.force) { await p.evaluate(o.force); await W(p, 400); }
    }
    if (o.after) { await p.evaluate(o.after); await W(p, 400); }
  } catch (e) { r.err = String(e.message).slice(0, 200); await p.screenshot({ path: `${OUT}/${tag}-ERR.png` }).catch(() => {}); }
  res.push(r);
  console.log(JSON.stringify({ ...r, trace: undefined, look: undefined }));
  fs.writeFileSync(`${OUT}/res-${G}.json`, JSON.stringify(res, null, 1));
}
const QD = { box: '.qd-box', bg: '.qd-ov' };
const click = (s) => new Function(`document.querySelector(${JSON.stringify(s)})?.click()`);
const last = (s) => new Function(`const a=[...document.querySelectorAll(${JSON.stringify(s)})]; a[a.length-1]?.click()`);
const forceQd = () => document.querySelectorAll('.qd-ov, .im-ov, #np-ov').forEach(x => x.remove());
const sizes = [[390, 844], [1280, 800]];

const groups = {
  saved: async () => {
    for (const rm of [false, true]) for (const [w, h] of (rm ? [[390, 844]] : sizes)) {
      const p = await page(w, h, rm ? { reducedMotion: 'reduce' } : {}); const mob = p._mob;
      await p.evaluate(`(${seedSrc})()`);
      await p.evaluate(() => { window.__fakeDb.ref('public_sets_meta').set({ x1: { title: '都道府県クイズ', author: 'ますき', intro: '日本の地理を4択で', qCount: 4, typeCat: 'choice', allowCopy: true, updatedAt: 1, plays: 3, set: { title: 'x', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] } } }); });
      await p.evaluate(() => window.App.Dashboard.openSavedItems()); await W(p, 1200);
      await p.evaluate(() => { const c = (n) => [...document.querySelectorAll('.dash-folder')].find(x => x.querySelector('.df-name').textContent.trim() === n)?.click(); c('2026年年末クイズ'); setTimeout(() => c('早押し'), 300); }); await W(p, 1000); console.log('folder', await p.evaluate(() => window.App.Dashboard._folder + ' ' + Object.keys(window.App.Dashboard.itemCache).length)); await p.evaluate(() => window.App.Dashboard.ensureSet('k_s4')); await W(p, 300);
      const O = { force: forceQd, rm }; const D = mob ? { drag: 'drag' } : {};
      const IM = { box: '#item-menu-modal .im-box', bg: '#item-menu-modal' };
      await run(p, 'set-menu', '保存したセットのメニュー', IM, () => { window.App.Dashboard.openItemMenu('k_s4', 'set'); }, { out: 'out', x: click('.im-close'), esc: 'esc', ...D }, O);
      await run(p, 'folder-pick', 'フォルダに入れる（写真）', QD, () => { window.App.Dashboard.pickFolder('k_s4'); }, { out: 'out', cancel: last('.qd-cancel'), esc: 'esc', ...D }, O);
      await run(p, 'folder-chain', 'メニュー → フォルダに入れる', QD, () => { [...document.querySelectorAll('.im-row')].find(b => /フォルダに入れる/.test(b.textContent)).click(); }, { out: 'out' }, { ...O, before: async (p) => { await p.evaluate(() => { window.App.Dashboard.openItemMenu('k_s4', 'set'); }); await W(p, 700); } });
      await run(p, 'confirm', '確認（フォルダをなくす）', QD, () => { window.App.Dashboard.removeFolder('2026年年末クイズ›早押し'); }, { cancel: click('.qd-cancel'), out: 'out', esc: 'esc', ...D }, O);
      if (rm) { await p.context().close(); continue; }
      await run(p, 'folder-move', 'フォルダを移す', QD, () => { window.App.Dashboard.moveFolder('2026年年末クイズ›早押し'); }, { out: 'out' }, O);
      await run(p, 'folder-chain2', 'フォルダに入れる → 新しいフォルダの名前', QD, () => { [...document.querySelectorAll('.qd-add')].pop().click(); }, { cancel: click('.qd-cancel') }, { ...O, before: async (p) => { await p.evaluate(() => { window.App.Dashboard.pickFolder('k_s4'); }); await W(p, 600); } });
      await run(p, 'rename', '名前を変える（入力）', QD, () => { window.App.Dashboard.renameFolder('2026年年末クイズ›早押し'); }, { cancel: click('.qd-cancel'), out: 'out', esc: 'esc', ...D }, O);
      await run(p, 'rename-over', 'メニューの上に名前を変える', QD, () => { [...document.querySelectorAll('.im-row')].find(b => /名前を変える/.test(b.textContent)).click(); }, { cancel: click('.qd-cancel') }, { ...O, before: async (p) => { await p.evaluate(() => { document.getElementById('item-menu-modal')?.remove(); window.App.Dashboard.openItemMenu('k_s4', 'set'); }); await W(p, 700); }, after: forceQd });
      await run(p, 'sort', '並び順', QD, () => { [...document.querySelectorAll('button')].find(b => /^並び順/.test(b.textContent.trim()) && b.offsetParent).click(); }, { out: 'out' }, O);
      await run(p, 'pick-sets', '入れるセットを選ぶ', QD, () => { window.App.Dashboard.pickSets('2026年年末クイズ›決勝'); }, { cancel: click('.qd-cancel'), out: 'out', esc: 'esc' }, O);
      await run(p, 'number', 'リハーサルの人数', QD, () => { window.App.Dashboard.testItem('k_s4', 'set'); }, { cancel: click('.qd-cancel') }, O);
      if (mob) await run(p, 'numpad', '数字の盤', { box: '#np-ov .np-panel', bg: '#np-ov' }, async (p) => { const q = await p.locator('.qd-input').boundingBox(); await p.touchscreen.tap(q.x + q.width / 2, q.y + 20); }, { ok: click('.np-ok'), out: 'out', esc: 'esc', drag: 'drag' }, { ...O, force: () => document.querySelectorAll('#np-ov').forEach(x => x.remove()), before: async (p) => { await W(p, 500); if (!await p.$('.qd-input')) { await p.evaluate(() => { window.App.Dashboard.testItem('k_s4', 'set'); }); await W(p, 700); } } , after: forceQd });
      await run(p, 'alert', 'お知らせ（閉じるだけ）', QD, () => { window.App.Dialog.alert('問題が0問のセット'); }, { ok: click('.qd-ok'), out: 'out', esc: 'esc' }, O);
      await run(p, 'pub-form', '公開する', { box: '#pub-form .im-box', bg: '#pub-form' }, () => { window.App.PublicSets.kindOk; const q = [{ type: 'choice', q: '北海道の道庁所在地は？', c: ['札幌', '函館'], correct: [0] }]; window.__fakeDb.ref('saved_sets/S/k_pub').set({ title: '都道府県', createdAt: 1, config: { mode: 'normal' }, questions: q }); window.App.PublicSets.publish('k_pub'); }, { cancel: click('.pf-cancel'), out: 'out', esc: 'esc', ...D }, O);
      await run(p, 'toast', '上のお知らせ（保存しました など）', { box: '.toast-msg' }, () => { window.App.Ui.showToast('フォルダから出しました'); }, {}, { ...O, ms: 3400 });
      await run(p, 'sv-undo', 'セットを消した後の「元に戻す」', { box: '#sv-undo' }, () => { window.App.Dashboard.delWithUndo('saved_sets', 'k_s7'); }, { undo: click('#sv-undo button') }, O);
      await p.evaluate(() => { window.App.PublicSets.open(); }); await W(p, 1200);
      await run(p, 'pub-menu', 'みんなのセットのメニュー', IM, () => { window.App.PublicSets.openMenu('x1'); }, { out: 'out', x: click('.im-close'), esc: 'esc', ...D }, O);
      await p.context().close();
    }
  },
  create: async () => {
    for (const rm of [false, true]) for (const [w, h] of (rm ? [[390, 844]] : sizes)) {
      const p = await page(w, h, rm ? { reducedMotion: 'reduce' } : {}); const mob = p._mob; const O = { force: forceQd, rm }; const D = { drag: 'drag' };
      await p.evaluate(`(${seedSrc})()`);
      await p.evaluate(() => { const s = window.__fakeDb._get('saved_sets/S/kc'); window.App.State.editingSetId = 'kc'; window.App.Creator.loadSet('kc', JSON.parse(JSON.stringify(s))); }); await W(p, 1300);
      const CM = { box: '#cm-sheet .cm-sheet-panel', bg: '#cm-sheet .cm-sheet-backdrop' };
      const SM = { box: '#sm-overlay', bg: '#sm-overlay' };
      const smClose = { x: click('.sm-close'), out: 'out', esc: 'esc' }; const smF = () => window.App.SetMerge.close();
      if (mob) {
        await p.evaluate(() => window.App.CreatorMobile.showList()); await W(p, 600);
        await run(p, 'fab', '右下の丸いボタン（一覧）', { box: '#cs-screen .cs-fab' }, click('#cs-screen .cs-dialbtn'), { again: click('#cs-screen .cs-dialbtn'), out: 'out', esc: 'esc' }, { ...O, force: () => document.querySelector('#cs-screen').classList.remove('cs-dial-on') });
        await run(p, 'cm-rules', 'ルールのシート', CM, () => { window.App.CreatorMobile.openSheet('rules'); }, { x: click('#cm-sheet .cm-ghost-btn'), out: 'out', esc: 'esc', ...D }, { ...O, force: () => window.App.CreatorMobile.closeSheet() });
        await run(p, 'cm-bulk', 'まとめ作成のシート', CM, () => { window.App.CreatorMobile.openSheet('bulk'); }, { x: click('#cm-sheet .cm-ghost-btn'), out: 'out', esc: 'esc', ...D }, { ...O, force: () => window.App.CreatorMobile.closeSheet() });
        await run(p, 'cm-design', 'デザインのシート', CM, () => { window.App.CreatorMobile.openSheet('design'); }, { x: click('#cm-sheet .cm-ghost-btn'), out: 'out' }, { ...O, force: () => window.App.CreatorMobile.closeSheet() });
      } else {
        await p.evaluate(() => { document.querySelector('.cp-tab[data-cp-panel="design"]')?.click(); }); await W(p, 700);
        await run(p, 'cp-big', '大きなモニターの見本', { box: '#cp-big-frame', bg: '#cp-big' }, click('#cp-thumb'), { x: click('#cp-big-close'), out: 'out', esc: 'esc' }, { ...O, force: () => window.App.CreatorDesktop.closeBig() });
        await run(p, 'keys-tip', 'キー操作の説明', { box: '.cp-keys-tip' }, async (p) => { await p.hover('.cp-keys'); }, { leave: async () => {} }, O);
      }
      // 音を選ぶシート
      const sound = async (p) => {
        if (mob) { if (!await p.evaluate(() => window.App.CreatorMobile._sheet === 'design')) { await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'fx')); await W(p, 700); } }
        else await p.evaluate(() => { if (!document.querySelector('#cp-right [data-snd-rows] [data-scene]')) { const t = document.querySelector('#cp-right .design-subtab-btn[data-tab="sound"]'); t && t.click(); } });
        await W(p, 500);
      };
      await run(p, 'sound', '音を選ぶシート', { box: '.snd-sheet', bg: '.snd-ov' }, () => { [...document.querySelectorAll('[data-snd-rows] [data-scene="seCorrect"]')].filter(x => x.offsetParent).pop().click(); }, { x: click('.snd-close'), out: 'out', esc: 'esc', ...(mob ? D : {}) }, { ...O, before: sound, force: () => document.querySelectorAll('.snd-ov').forEach(x => x.remove()), after: () => window.App.CreatorMobile._sheet && window.App.CreatorMobile.closeSheet() });
      if (rm) { await p.context().close(); continue; }
      await run(p, 'merge', '他セットから追加', SM, () => { window.App.SetMerge.open(); }, smClose, { ...O, force: smF });
      const pick = async (p) => {
        if (mob) { await p.evaluate(() => { window.App.CreatorMobile.showList(); }); await W(p, 300); await p.evaluate(() => { if (!window.App.SetSend.picking) document.querySelector('#cs-screen .cs-pickbtn').click(); }); await W(p, 200); await p.evaluate(() => { if (!window.App.SetSend.pickedNow().length) document.querySelector('#cs-screen .cs-card .cs-card-in').click(); }); }
        else { await p.evaluate(() => { if (!window.App.SetSend.picking) document.getElementById('cp-pick').click(); }); await W(p, 200); await p.evaluate(() => { if (!window.App.SetSend.pickedNow().length) document.querySelector('#cp-qlist .cp-qrow').click(); }); }
        await W(p, 300);
      };
      await run(p, 'send', '別のセットへ', SM, () => { window.App.SetSend.openDest(); }, smClose, { ...O, before: pick, force: smF, after: () => window.App.SetSend.stop && window.App.SetSend.stop() });
      await run(p, 'leave', '保存していない変更', QD, () => { window.App.Dialog.choose('保存していない変更があります', [{ label: '保存して戻る', value: 1, kind: 'ok' }, { label: '保存しないで戻る', value: 2, kind: 'danger' }, { label: '編集を続ける', value: null, kind: 'plain' }]); }, { out: 'out' }, O);
      await run(p, 'del-undo', '問題を消した後の「元に戻す」', { box: mob ? '#cs-screen .cs-undo' : '#cp-undo' }, mob ? () => { window.App.CreatorScript.removeMany([0]); } : () => { window.App.CreatorDesktop.removeMany([0]); }, { undo: mob ? click('#cs-screen .cs-undo button') : click('#cp-undo button') }, O);
      if (mob) {
        await p.evaluate(() => window.App.CreatorMobile.showList()); await W(p, 400);
        await run(p, 'epage', '問題を書く画面（一問一答）', { box: '#cs-screen .cs-epage' }, () => { document.querySelector('#cs-screen .cs-card .cs-card-in').click(); }, { back: () => { const e = document.querySelector('.cs-epage'); (e.querySelector('.cs-eback, [aria-label="戻る"], .cs-ehead button')).click(); } }, O);
        await p.evaluate(() => window.App.CreatorScript.openPage ? 0 : 0);
        await run(p, 'preview', '再生（モニターで確認）', { box: '#cm-preview', bg: '#cm-preview' }, () => { window.App.CreatorMobile.openPreview(); }, { x: click('#cm-preview-close'), esc: 'esc' }, { ...O, force: () => window.App.CreatorMobile.closePreview() });
      }
      await run(p, 'trial', '再生（遊んでみる）', { box: '#trial-ov' }, () => { const T = window.App.Trial; T.board = false; T.q = { type: 'free_oral', q: '日本で一番高い山は？', correct: ['富士山'] }; T.run ? 0 : 0; if (window.App.CreatorMobile.isMobile()) T.open(); else T.begin({ mode: 'buzz' }, [T.q]); }, { x: click('.tr-close'), esc: 'esc' }, { ...O, force: () => window.App.Trial.close(), after: forceQd });
      await p.context().close();
    }
  },
  game: async () => {
    const go = async (p, t) => {
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await W(p, 400);
      await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await W(p, 900);
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await W(p, 700);
      await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); x && x.click(); }); await W(p, 1000);
    };
    for (const [w, h] of sizes) {
      let p = await page(w, h); const mob = p._mob; const O = { force: forceQd };
      const DM = (id) => ({ box: `#${id} .design-modal-content`, bg: `#${id}` });
      await go(p, 'choice');
      const native = () => p.evaluate(() => [...document.querySelectorAll('select, input[type=color], input[type=date]')].filter(x => x.offsetParent && x.getBoundingClientRect().width > 4).map(x => (x.tagName === 'SELECT' ? 'select' : x.type) + ':' + (x.id || x.dataset.key || x.dataset.rvq || x.className)).join(','));
      if (mob) { for (const k of ['design', 'rules']) { await p.evaluate((k) => window.App.CreatorMobile.openSheet(k), k); await W(p, 600); for (const t of await p.$$eval('#cm-sheet .design-subtab-btn', a => a.map(x => x.dataset.tab))) { await p.evaluate((t) => document.querySelector(`#cm-sheet .design-subtab-btn[data-tab="${t}"]`)?.click(), t); await W(p, 300); console.log('NATIVE', w, k, t, await native()); } if (k === 'rules') console.log('NATIVE', w, k, await native()); await p.evaluate(() => window.App.CreatorMobile.closeSheet()); await W(p, 200); } }
      else for (const k of ['rules', 'design']) { await p.evaluate((k) => document.querySelector(`.cp-tab[data-cp-panel="${k}"]`)?.click(), k); await W(p, 500); console.log('NATIVE', w, k, await native()); for (const t of await p.$$eval('#cp-right .design-subtab-btn', a => a.map(x => x.dataset.tab))) { await p.evaluate((t) => { const b = document.querySelector(`#cp-right .design-subtab-btn[data-tab="${t}"]`); if (b && !b.classList.contains('on')) b.click(); }, t); await W(p, 300); console.log('NATIVE', w, k, t, await native()); } }
      await run(p, 'row-img', '画像の差し替え・外す', QD, () => { window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, label: 'やめる', kind: 'cancel' }]); }, { out: 'out' }, O);
      await run(p, 'grid', '選択肢の配置（行数・列数）', DM('design-grid-modal'), () => { window.App.Design._openGridModal(window.App.Data.currentDesign || {}, () => {}); }, { cancel: click('#grid-modal-cancel'), out: 'out', esc: 'esc' }, { force: () => document.getElementById('design-grid-modal')?.remove() });
      await run(p, 'color', '色を選ぶ小窓', { box: '#design-color-popover' }, () => { const a = [...document.querySelectorAll('button')].find(x => x.offsetParent) ; window.App.Design._openColorPickerModal(window.App.Data.currentDesign || {}, 'mainBgColor', '背景', a, () => {}); }, { out: 'out', esc: 'esc' }, { force: () => document.getElementById('design-color-popover')?.remove() });
      if (mob) {
        await run(p, 'plus', '「…」のシート', { box: '#cm-plus-sheet .cs-sheet-panel', bg: '#cm-plus-sheet .cs-sheet-bg' }, () => { window.App.CreatorInput.openPlus ? window.App.CreatorInput.openPlus() : window.App.CreatorMobile.openPlus(); }, { x: click('#cm-plus-sheet .cs-sheet-ok'), out: 'out', esc: 'esc', drag: 'drag' }, { force: () => document.getElementById('cm-plus-sheet')?.classList.add('hidden') });
        await run(p, 'ed-fab', '右下の丸いボタン（書く画面）', { box: '#ed-fab .cs-fab' }, click('#ed-fab .cs-dialbtn'), { again: click('#ed-fab .cs-dialbtn') }, { force: () => document.getElementById('ed-fab').classList.remove('cs-dial-on') });
      }
      await p.context().close(); p = await page(w, h); await go(p, 'assoc_group');
      if (mob) await run(p, 'pop-assoc', '浮いた表（連想・選択肢）', { box: '#cs-pop .csp-card', bg: '#cs-pop' }, () => { window.App.CreatorScript.popEdit({ kind: 'hint', k: 0 }); }, { x: click('#cs-pop .csp-done'), out: 'out', esc: 'esc' }, { force: () => document.querySelector('#cs-pop')?._close() });
      if (mob) await run(p, 'dock', 'キーボードの上の書く欄', { box: '#edit-dock' }, () => { const e = [...document.querySelectorAll('#creator-view input[type=text], #creator-view textarea')].find(x => x.offsetParent); window.App.EditDock.open(e); }, { close: () => window.App.EditDock.close() }, O);
      await p.context().close(); p = await page(w, h); await go(p, 'panel_quiz');
      if (mob) await run(p, 'pop-panel', '浮いた表（パネル・カード）', { box: '#cs-pop .csp-card', bg: '#cs-pop' }, async (p) => { await p.evaluate(() => { const r = document.querySelector('#pb-list .pb-row'); window.App.CreatorScript.popItem(r); }); }, { x: click('#cs-pop .csp-done'), out: 'out' }, { force: () => document.querySelector('#cs-pop')?._close() });
      await run(p, 'pb-paste', 'パネルをまとめて貼り付け', DM('pb-paste-modal'), () => { window.App.PanelBoard.openPaste(document.getElementById('pb-list')); }, { cancel: click('#pb-paste-cancel'), out: 'out', esc: 'esc' }, { force: () => document.getElementById('pb-paste-modal')?.remove() });
      await run(p, 'ng-paste', '項目のまとめ作成（前の形式）', DM('ng-paste-modal'), () => { window.App.Creator.openNumGamePaste(document.createElement('div')); }, { cancel: click('#ng-paste-cancel'), out: 'out', esc: 'esc' }, { force: () => document.getElementById('ng-paste-modal')?.remove() });
      if (mob) { await p.context().close(); p = await page(w, h); await go(p, 'choice'); await p.evaluate(() => window.App.CreatorMobile.showList()); await W(p, 500);
        await run(p, 'cm-edit', '問題を書く画面（択一など）', { box: '#creator-view' }, () => { window.App.CreatorMobile.slideTo(null); }, { back: () => window.App.CreatorMobile.slideBack() }, { ms: 700 }); }
      await p.context().close();
    }
  },
  host: async () => {
    const start = async (p, conf, qs, names = ['赤井', '青木', '白石']) => {
      await p.evaluate(([c, qs]) => { window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]); await W(p, 1300);
      const room = await p.evaluate(() => window.App.State.currentRoomId);
      await p.evaluate(([room, n]) => n.forEach((x, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: x, periodScore: i * 10, isAlive: true })), [room, names]); await W(p, 400);
      return room;
    };
    const to = async (p, s) => { for (let i = 0; i < 6; i++) { if (await p.evaluate(() => window.App.Studio.currentStepId) === s) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await W(p, 700); } };
    for (const [w, h] of sizes) {
      let p = await page(w, h); const O = { force: forceQd }; const mob = p._mob; const D = mob ? { drag: 'drag' } : {};
      await start(p, { mode: 'normal' }, [1, 2, 3].map(i => ({ type: 'choice', q: '日本で一番高い山は？' + i, c: ['富士山', '北岳', '穂高岳', '槍ヶ岳'], correct: [0] })));
      await run(p, 'guide', '今回の遊び方（待合室）', QD, () => { window.App.Dialog.alert('一斉に答える\n正解した人に10点', { title: '今回の遊び方', ok: '閉じる' }); }, { ok: click('.qd-ok'), out: 'out' }, O);
      await to(p, 2);
      await run(p, 'host-more', '司会者の「…」メニュー', QD, () => { window.App.HostConsole.openMore(); }, { out: 'out', cancel: last('.qd-btn'), esc: 'esc', ...D }, O);
      await run(p, 'mon-open', 'モニターを開く', QD, () => { window.App.HostConsole.monitorMenu(); }, { out: 'out', cancel: click('.qd-cancel') }, O);
      await run(p, 'mon-share', 'モニターのQR', QD, () => { window.App.HostConsole.monitorShare(); }, { cancel: click('.qd-cancel'), out: 'out', esc: 'esc', ...D }, O);
      await run(p, 'mon-bar', 'モニターを開けなかった時の帯', { box: '#hc-mon-open' }, () => { window.App.Studio.showMonitorOpenBar('about:blank', 'AAA'); }, { x: click('#hc-mon-open .x') }, O);
      await p.context().close(); p = await page(w, h);
      await start(p, { mode: 'nominate' }, [{ type: 'multi_oral', q: '東北の県', c: ['青森', '岩手', '秋田', '山形', '宮城', '福島'], correct: ['青森', '岩手', '秋田', '山形', '宮城', '福島'] }]); await to(p, 2);
      await run(p, 'mans', '多答の一覧を広げる', { box: '#mans-full-ov' }, () => { window.App.Studio._multiExpanded = false; const b = document.querySelector('.mans-expand'); if (b) b.click(); else { window.App.Studio._multiExpanded = true; window.App.Studio.renderUnifiedConsole(window.App.Data.players || {}); } }, { x: () => { document.querySelector('#mans-full-ov .mans-expand').click(); }, esc: 'esc' }, O);
      await p.context().close(); p = await page(w, h);
      await start(p, { mode: 'buzz', gameType: 'territory', tpRows: 5, tpCols: 5 }, [[7, '鯨', 'くじら'], [8, '鰆', 'さわら'], [12, '鮪', 'まぐろ']].map(([c, q, a]) => ({ type: 'free_oral', q, correct: [a], tpCell: c })));
      await run(p, 'tp-host', '陣取りの盤面（前の形式）', { box: '#tp-host' }, () => { window.App.Territory.openHost(); }, { x: click('#tp-host .tp-close'), esc: 'esc' }, O);
      await p.context().close(); p = await page(w, h);
      await p.evaluate(`(${seedSrc})()`);
      await p.evaluate(() => { document.getElementById('menu-btn-host').click(); }); await W(p, 1500);
      await run(p, 'select-sheet', '出題するセット（選ぶシート）', QD, () => { const s = document.getElementById('studio-program-select'); window.App.SelectSheet.open(s); }, { out: 'out', esc: 'esc', ...D }, O);
      await p.evaluate(() => { const v = window.App.AutoHost; window.App.State.currentRoomId = 'R'; v.renderBar(); }).catch(() => {});
      await p.evaluate(() => document.getElementById('ah-bar')?.remove());
      await run(p, 'ah-bar', '自動進行の帯', { box: '#ah-bar' }, () => { window.App.AutoHost.renderBar(); }, {}, O);
      await p.context().close();
    }
  },
  player: async () => {
    for (const [w, h] of sizes) {
      const p = await page(w, h); const O = { force: forceQd }; const D = p._mob ? { drag: 'drag' } : {};
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本で一番高い山は？', c: ['富士山', '北岳', '穂高岳', '槍ヶ岳'], correct: [0, 1], multi: true, mode: 'multi' }] }); }); await W(p, 1200);
      const room = await p.evaluate(() => window.App.State.currentRoomId);
      const inp = await p.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); return 1; }, room); await W(p, 400);
      await run(p, 'pl-resume', '参加中のクイズに戻る', { box: '#player-resume-card' }, async (p) => { await p.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players/z1`).set({ name: 'たろう', periodScore: 0, isAlive: true }); localStorage.setItem('qs_player_session', JSON.stringify({ room, id: 'z1', name: 'たろう', at: Date.now() })); offerResume(); }, room); }, { x: click('#player-resume-card .resume-no') }, O);
      await p.evaluate(() => localStorage.removeItem('qs_player_session'));
      await p.evaluate((room) => { document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'シー'; joinRoom(); }, room); await W(p, 1400);
      await run(p, 'pl-leave', '退出の確認', QD, click('#player-leave-btn'), { cancel: click('.qd-cancel'), out: 'out', esc: 'esc', ...D }, O);
      await run(p, 'pl-notice', '解答者へのお知らせ', { box: '#player-notice' }, () => { playerNotice('送れませんでした', 'error'); }, {}, { ...O, ms: 3300 });
      await run(p, 'pl-gift', '司会者が入れた点', { box: '#pl-gift' }, () => { roomConfig = roomConfig || {}; _giftSeenAt = 1; plShowGift({ at: Date.now(), d: 10 }); }, {}, { ...O, ms: 2900 });
      const st = (s) => p.evaluate(([room, s]) => window.__fakeDb.ref(`rooms/${room}/status`).update(Object.assign({ qIndex: 0, t: Date.now() }, s)), [room, s]);
      await run(p, 'pl-submit', '下の「送信」の帯', { box: '#choice-submit-footer' }, async (p) => { await st({ step: 'answering' }); }, {}, { ...O, ms: 1500 });
      const me = await p.evaluate((room) => Object.keys(window.__fakeDb._get(`rooms/${room}/players`)).find(k => k !== 'z1'), room);
      await run(p, 'pl-dead', '脱落・勝ち抜けの知らせ', { box: '#player-dead-overlay' }, async (p) => { await p.evaluate(([room, me]) => window.__fakeDb.ref(`rooms/${room}/players/${me}`).update({ isAlive: false }), [room, me]); }, {}, { ...O, ms: 4200 });
      await p.evaluate(([room, me]) => window.__fakeDb.ref(`rooms/${room}/players/${me}`).update({ isAlive: true }), [room, me]); await W(p, 500);
      await run(p, 'pl-rank', '最終結果', { box: '#player-ranking-overlay' }, async (p) => { await st({ step: 'final_ranking', finalTop: 0, finalReveal: 0 }); }, {}, { ...O, ms: 1500 });
      await run(p, 'pl-ended', '「クイズは終了しました」', { box: '#player-ended .pe-card', bg: '#player-ended' }, () => { showRoomEnded(false); }, {}, O);
      await p.context().close();
    }
    // モニター
    const m = await page(1280, 720); await m.evaluate(() => { window.App.Ui.showView(window.App.Ui.views.viewerMain); });
    await run(m, 'mon-hint', 'モニター「押すと効果音が鳴ります」', { box: '#viewer-sound-hint' }, () => { window.App.Viewer.showSoundHint(); }, { x: click('#viewer-sound-hint') }, { after: () => document.getElementById('viewer-sound-hint')?.remove() });
    await run(m, 'mon-unlock', 'モニター「クリックして音を出せるようにする」', { box: '#viewer-sound-unlock' }, () => { window.App.Viewer.showSoundUnlock(); }, { x: click('#viewer-sound-unlock') });
    await run(m, 'mon-fs', 'モニターの「全画面」', { box: '#mon-fs' }, async (p) => { await p.evaluate(() => { window.App.MonitorPair.fsButton(); }); await p.mouse.move(300, 300); await p.mouse.move(320, 320); }, {}, { ms: 4200 });
    await run(m, 'mon-pair', 'モニターの番号の画面', { box: '#mon-pair' }, () => { window.App.MonitorPair.screen('1234'); }, { linked: () => document.getElementById('mon-pair').classList.add('hidden') });
    await m.context().close();
  },
  prog: async () => {
    for (const [w, h] of sizes) {
      const p = await page(w, h); const O = { force: forceQd };
      await p.evaluate(`(${seedSrc})()`);
      const rmv = (id) => ({ x: new Function(`document.getElementById('${id}').querySelector('button:last-of-type')?.click()`), out: 'out', esc: 'esc', ...(w < 768 ? { drag: 'drag' } : {}) });
      const F = (id) => ({ box: `#${id} .modal-content`, bg: `#${id} .modal-bg` });
      await p.evaluate(() => { const S = window.__fakeDb._get('saved_sets/S/k_x'); const prog = { title: '番組', playlist: [Object.assign({ key: 'k_x' }, S)], createdAt: 1 }; window.App.Dashboard.itemCache = {}; window.App.ProgConfig.loadProgramForDashboard(prog); }); await W(p, 1200);
      const force = () => ['prog-add-menu-modal', 'prog-set-selector-modal', 'prog-settings-modal', 'container-detail-modal'].forEach(i => document.getElementById(i)?.remove());
      await run(p, 'prog-add', '番組: 構成要素を追加', F('prog-add-menu-modal'), () => { window.App.ProgConfig.openAddMenu(); }, rmv('prog-add-menu-modal'), { force });
      await run(p, 'prog-sel', '番組: セットを選択', F('prog-set-selector-modal'), () => { window.App.ProgConfig.openSetSelector(); }, rmv('prog-set-selector-modal'), { force, ms: 1300 });
      await run(p, 'prog-set', '番組: セットごとの設定', F('prog-settings-modal'), () => { const k = Object.keys(window.App.ProgConfig).find(k => typeof window.App.ProgConfig[k] === 'function' && /prog-settings-modal" style/.test(window.App.ProgConfig[k].toString())); window.__k = k; window.App.ProgConfig[k](0, null); }, rmv('prog-settings-modal'), { force });
      await run(p, 'prog-con', '番組: コンテナの中', F('container-detail-modal'), () => { window.App.ProgConfig.addContainer(); const n = window.App.Data.periodPlaylist.length - 1; window.App.ProgConfig.openContainerDetail(n); }, { out: 'out' }, { force });
      await run(p, 'prog-load', '番組の読み込み', { box: '#prog-load-modal > *', bg: '#prog-load-modal' }, click('#prog-open-load-modal-btn'), { x: click('#prog-load-close-btn'), out: 'out', esc: 'esc' }, { force: () => document.getElementById('prog-load-modal').classList.add('hidden') });
      await p.context().close();
    }
  },
};
(async () => {
  b = await chromium.launch();
  await groups[G]().catch(e => console.log('GROUP ERR', e.stack));
  await b.close(); console.log('done', res.length);
})();
