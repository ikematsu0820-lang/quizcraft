// 作業用（dev・main には入れない）: PC（1280×800）で、押せるのにマウスを乗せても見た目が変わらない所を洗い出す（2026-12-29 持ち主「文字の上に持ってくると、薄っすら押せそうってことが伝わるUIが必要」）
//   場面ごとに押せる物を集め、乗せる前と乗せた後をその場所だけ撮って比べる。文字だけ（地・枠・影なし）かどうかも書く
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'hover'); fs.mkdirSync(OUT + '/crop', { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const PROTO = !!process.env.PROTO; const TAG = process.env.TAG || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const W = 1280, H = 800;

// 押せる物を集める（画面に見えていて、その点で一番上にある物）
const collect = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05) return false; } return true; };
  const set = new Set();
  document.querySelectorAll('button, a[href], [role=button], [role=tab], [role=menuitem], [role=switch], summary, label[for], [onclick], select').forEach(e => set.add(e));
  document.querySelectorAll('body *').forEach(e => { if (getComputedStyle(e).cursor === 'pointer' && e.parentElement && getComputedStyle(e.parentElement).cursor !== 'pointer') set.add(e); });
  const list = [...set].filter(e => !e.closest('#qc-hover-marks') && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && vis(e));
  // 中に入れ子の押せる物がある時は、内側を残す（外側の行は別に見る）
  const out = [];
  for (const el of list) {
    if (list.some(o => o !== el && el.contains(o) && o.tagName === 'BUTTON' && el.tagName !== 'BUTTON' && el.tagName !== 'LABEL')) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(cx, cy);
    if (!top || !(el === top || el.contains(top))) continue;
    if (out.some(o => o.el === el)) continue;
    const cs = getComputedStyle(el);
    const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 1; const p = m[1].split(',').map(s => parseFloat(s)); return p.length > 3 ? p[3] : 1; };
    const bw = ['Top', 'Right', 'Bottom', 'Left'].some(s => parseFloat(cs['border' + s + 'Width']) > 0 && alpha(cs['border' + s + 'Color']) > 0.05);
    const textOnly = alpha(cs.backgroundColor) < 0.03 && cs.backgroundImage === 'none' && !bw && (cs.boxShadow === 'none' || /0px 0px 0px 0px/.test(cs.boxShadow));
    const txt = (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 30) || el.getAttribute('aria-label') || el.title || (el.querySelector('svg') ? '(印)' : '');
    let sel = el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].slice(0, 3).join('.') : '');
    if (!el.id) { const pid = el.closest('[id]'); if (pid && pid !== el) sel = '#' + pid.id + ' ' + sel; }
    out.push({ el, t: txt, sel, tag: el.tagName.toLowerCase(), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), textOnly, cursor: cs.cursor, bg: cs.backgroundColor, fg: cs.color, pad: cs.padding, radius: cs.borderRadius });
  }
  window.__hv = out.map(o => o.el);
  return out.map(({ el, ...o }) => o);
};
// 押せない場所（マウスの置き場）を探す
const neutral = () => {
  for (let y = innerHeight - 6; y > 20; y -= 37) for (let x = 6; x < innerWidth; x += 53) {
    const e = document.elementFromPoint(x, y); if (!e) continue;
    if (getComputedStyle(e).cursor === 'pointer' || e.closest('button,a,[role=button],[onclick],label,input,select,textarea')) continue;
    if ((window.__hv || []).some(h => h.contains(e) || e.contains(h))) continue;
    return [x, y];
  }
  return [1, 1];
};
const marks = (items) => {
  document.getElementById('qc-hover-marks')?.remove();
  const box = document.createElement('div'); box.id = 'qc-hover-marks'; box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  items.forEach((o) => {
    if (!o.mark) return;
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${o.x - 2}px;top:${o.y - 2}px;width:${o.w + 4}px;height:${o.h + 4}px;border:2px solid ${o.mark};border-radius:4px;box-sizing:border-box`;
    const n = document.createElement('div'); n.textContent = o.n;
    n.style.cssText = `position:absolute;left:-2px;top:-17px;background:${o.mark};color:#000;font:600 11px/15px sans-serif;padding:0 4px;border-radius:3px`;
    if (o.y < 18) n.style.top = (o.h + 2) + 'px';
    d.appendChild(n); box.appendChild(d);
  });
  document.body.appendChild(box);
};

(async () => {
  const b = await chromium.launch();
  const report = {};
  const ctxOf = async () => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const proto = async (p) => { if (PROTO) await p.addStyleTag({ path: path.resolve(__dirname, 'hover_proto.css') }); };
  const seed = (p) => p.evaluate(() => {
    window.open = () => null;
    window.App.State.currentShowId = 'S';
    const now = Date.now(); const qs = [{ type: 'free_oral', q: '「吾輩は猫である」などで知られる作家は誰？', correct: ['夏目漱石'] }, { type: 'free_oral', q: '日本でいちばん長い川は？', correct: ['信濃川'] }, { type: 'free_oral', q: '日本でいちばん高い山は？', correct: ['富士山'] }];
    const sets = {
      k0: { title: '年末クイズ 予選', createdAt: now, questions: qs, config: { mode: 'buzz' } },
      k1: { title: '年末クイズ 決勝', createdAt: now - 1, folder: '年末', questions: qs },
      k2: { title: '新年会の4択', createdAt: now - 2, questions: [{ type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川', '石狩川', '北上川'], correct: [0] }] },
    };
    window.__fakeDb.ref('saved_sets/S').set(sets);
    window.__sets = sets;
  });
  // 1つの場面を測る
  const audit = async (p, scene) => {
    await p.mouse.move(1, 1); await p.waitForTimeout(300);
    await proto(p); await p.waitForTimeout(150);
    const items = await p.evaluate(collect);
    const nt = await p.evaluate(neutral);
    let n = 0;
    for (let i = 0; i < items.length; i++) {
      const o = items[i]; o.n = ++n;
      const clip = { x: Math.max(0, o.x - 6), y: Math.max(0, o.y - 6), width: Math.min(W - Math.max(0, o.x - 6), o.w + 12), height: Math.min(H - Math.max(0, o.y - 6), o.h + 12) };
      if (clip.width < 2 || clip.height < 2) { o.changed = null; continue; }
      await p.mouse.move(nt[0], nt[1]); await p.waitForTimeout(260);
      const a = await p.screenshot({ clip }).catch(() => null);
      await p.mouse.move(Math.min(W - 1, o.x + o.w / 2), Math.min(H - 1, o.y + o.h / 2)); await p.waitForTimeout(300);
      const bb = await p.screenshot({ clip }).catch(() => null);
      o.after = await p.evaluate((i) => { const e = window.__hv[i]; if (!e) return null; const c = getComputedStyle(e); return { bg: c.backgroundColor, fg: c.color, sh: c.boxShadow, op: c.opacity, td: c.textDecorationLine, f: c.filter }; }, i);
      o.changed = !!(a && bb && !a.equals(bb));
      if (!o.changed && PROTO) o.diag = await p.evaluate((i) => {
        const e = window.__hv[i]; if (!e) return null; const res = { hover: e.matches(':hover'), rules: [] };
        const walk = (rules, media) => { for (const r of rules) { if (r.cssRules && !r.selectorText) { walk(r.cssRules, (r.conditionText || r.media?.mediaText || '')); continue; } if (!r.selectorText || !r.style) continue; let m = false; try { m = e.matches(r.selectorText); } catch (x) { } if (!m) continue; for (const k of ['background', 'background-color', 'color']) { const v = r.style.getPropertyValue(k); if (v) res.rules.push(`${r.style.getPropertyPriority(k) ? '!' : ''}${k}:${v} @${(media || '').slice(0, 30)} ${r.selectorText.slice(0, 140)}`); } } };
        for (const sh of document.styleSheets) { try { walk(sh.cssRules, ''); } catch (x) { } }
        return res;
      }, i);
      if (o.textOnly || !o.changed) {
        const key = `${TAG}${scene}-${String(o.n).padStart(2, '0')}`;
        if (a) fs.writeFileSync(`${OUT}/crop/${key}-rest.png`, a);
        if (bb) fs.writeFileSync(`${OUT}/crop/${key}-hover.png`, bb);
        o.crop = key;
      }
      o.mark = o.changed ? (o.textOnly ? '#6ee7b7' : null) : (o.textOnly ? '#f87171' : '#fbbf24');
    }
    await p.mouse.move(nt[0], nt[1]); await p.waitForTimeout(200);
    await p.evaluate(marks, items);
    await p.screenshot({ path: `${OUT}/${TAG}${scene}.png` });
    await p.evaluate(() => document.getElementById('qc-hover-marks')?.remove());
    report[scene] = items;
    const bad = items.filter(o => o.changed === false);
    console.log(scene, 'items', items.length, 'nochange', bad.length, 'textonly-nochange', bad.filter(o => o.textOnly).length);
  };
  const run = async (scene, fn) => {
    if (ONLY.length && !ONLY.some(o => scene.startsWith(o))) return;
    const ctx = await ctxOf(); const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', scene, e.message.slice(0, 140)));
    try { await p.goto(APP); await p.waitForTimeout(900); await seed(p); await fn(p); }
    catch (e) { console.log('STOP', scene, e.message.slice(0, 200)); }
    await ctx.close();
  };
  const click = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('none ' + s); e.click(); }, s);
  const openCreator = async (p, k) => {
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(800);
    await p.evaluate((k) => window.App.Creator.loadSet(k, JSON.parse(JSON.stringify(window.__sets[k]))), k); await p.waitForTimeout(1200);
  };

  await run('menu', async (p) => { await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.dashboard)); await p.waitForTimeout(700); await audit(p, 'menu'); });
  await run('type', async (p) => { await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.waitForTimeout(700); await audit(p, 'type'); });
  await run('saved', async (p) => {
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200); await audit(p, 'saved');
    await p.evaluate(() => [...document.querySelectorAll('.dash-folder')][0]?.click()); await p.waitForTimeout(700); await audit(p, 'saved-folder');
  });
  await run('public', async (p) => { await p.evaluate(() => window.App.PublicSets && window.App.PublicSets.open()); await p.waitForTimeout(1500); await audit(p, 'public'); });
  await run('sound', async (p) => { await click(p, '#menu-btn-sound-library').catch(() => {}); await p.waitForTimeout(1200); await audit(p, 'sound'); });
  await run('creator-free', async (p) => {
    await openCreator(p, 'k0');
    await audit(p, 'creator-free-rules');
    await p.evaluate(() => [...document.querySelectorAll('#cp-right .cp-tab')].find(b => /デザイン/.test(b.textContent))?.click()); await p.waitForTimeout(800);
    await audit(p, 'creator-free-design');
    await p.evaluate(() => document.querySelector('#creator-preview-slide-tabs [data-preview-slide="title"]')?.click()); await p.waitForTimeout(700);
    await audit(p, 'creator-free-title');
  });
  await run('creator-new', async (p) => {
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.waitForTimeout(400);
    await click(p, '#select-type-view .type-select-card[data-type="choice"]'); await p.waitForTimeout(700);
    await audit(p, 'creator-new-rulescreen');
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(1000);
    await audit(p, 'creator-new-choice');
  });
  await run('creator-panel', async (p) => {
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.waitForTimeout(400);
    await click(p, '#select-type-view .type-select-card[data-type="panel_quiz"]'); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(1000);
    await audit(p, 'creator-panel');
  });
  await run('host', async (p) => {
    await p.evaluate(() => { window.App.Studio.quickStart({ title: '年末クイズ 早押し', config: { mode: 'buzz', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 30 }, questions: window.__sets.k0.questions }); });
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate((room) => { ['たろう', 'はなこ', 'けんじ', 'さくら'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true, joinedAt: i })); }, room);
    await p.waitForTimeout(800);
    await audit(p, 'host-lobby');
    const main = () => p.evaluate(() => document.getElementById('console-btn-phase-main').click());
    const step = () => p.evaluate(() => window.App.Studio.currentStepId);
    await main(); await p.waitForTimeout(900);
    for (let i = 0; i < 6 && await step() !== 2; i++) { await main(); await p.waitForTimeout(700); }
    await audit(p, 'host-open');
    const now = Date.now();
    await p.evaluate(([room, now]) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: now, buzzPressAt: now }); }, [room, now]);
    await p.waitForTimeout(900); await audit(p, 'host-judge');
    await p.evaluate(() => window.App.Studio.judgeBuzz(true)); await p.waitForTimeout(1200);
    const more = await p.evaluate(() => { const m = document.getElementById('hc-more'); if (m && !m.classList.contains('hidden')) { m.click(); return true; } return false; });
    if (more) { await p.waitForTimeout(600); await audit(p, 'host-more'); await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
    await p.evaluate(() => document.getElementById('console-participants-toggle')?.click()); await p.waitForTimeout(700); await audit(p, 'host-participants');
  });
  // スマホ: 押した瞬間（マウスを押したまま）の見え方
  const press = async (p, scene) => {
    await proto(p); await p.waitForTimeout(150);
    const items = (await p.evaluate(collect)).slice(0, 40);
    const vw = 390, vh = 844;
    for (let i = 0; i < items.length; i++) {
      const o = items[i]; o.n = i + 1;
      const clip = { x: Math.max(0, o.x - 6), y: Math.max(0, o.y - 6), width: Math.min(vw - Math.max(0, o.x - 6), o.w + 12), height: Math.min(vh - Math.max(0, o.y - 6), o.h + 12) };
      if (clip.width < 2 || clip.height < 2) continue;
      const a = await p.screenshot({ clip }).catch(() => null);
      await p.mouse.move(o.x + o.w / 2, o.y + o.h / 2); await p.mouse.down(); await p.waitForTimeout(200);
      const bb = await p.screenshot({ clip }).catch(() => null);
      await p.evaluate(() => { window.__qcNoClick = true; });
      // 押したまま外へ逃がして、押したことにしない
      await p.mouse.move(2, vh - 2); await p.mouse.up(); await p.waitForTimeout(200);
      o.changed = !!(a && bb && !a.equals(bb));
      if (o.textOnly) { const key = `${TAG}${scene}-${String(o.n).padStart(2, '0')}`; if (a) fs.writeFileSync(`${OUT}/crop/${key}-rest.png`, a); if (bb) fs.writeFileSync(`${OUT}/crop/${key}-press.png`, bb); o.crop = key; }
      o.mark = o.changed ? null : (o.textOnly ? '#f87171' : '#fbbf24');
    }
    await p.evaluate(marks, items);
    await p.screenshot({ path: `${OUT}/${TAG}${scene}.png` });
    report[scene] = items;
    console.log(scene, 'items', items.length, 'nopress', items.filter(o => o.changed === false).length);
  };
  const runSp = async (scene, fn) => {
    if (ONLY.length && !ONLY.some(o => scene.startsWith(o))) return;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', scene, e.message.slice(0, 140)));
    try { await p.goto(APP); await p.waitForTimeout(900); await seed(p); await fn(p); }
    catch (e) { console.log('STOP', scene, e.message.slice(0, 200)); }
    await ctx.close();
  };
  await runSp('sp-saved', async (p) => { await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200); await press(p, 'sp-saved'); });
  await runSp('sp-sound', async (p) => { await p.evaluate(() => document.getElementById('menu-btn-sound-library')?.click()); await p.waitForTimeout(1200); await press(p, 'sp-sound'); });
  await runSp('sp-host', async (p) => {
    await p.evaluate(() => { window.App.Studio.quickStart({ title: '年末クイズ 早押し', config: { mode: 'buzz', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 30 }, questions: window.__sets.k0.questions }); });
    await p.waitForTimeout(1200);
    for (let i = 0; i < 3; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(800); }
    await press(p, 'sp-host');
  });
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report, null, 1));
  await b.close();
})();
