// 作業用（dev・main には入れない）: パネルの見出しの画像の見た目の点検。panel_fimg.js の写し＋4つの大きさ＋測る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || 'fimg'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const PROTO = fs.existsSync(path.join(__dirname, 'fimg_proto.css')) ? fs.readFileSync(path.join(__dirname, 'fimg_proto.css'), 'utf8') : '';
const PRE = PROTO ? 'after-' : '';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const R = {}; const log = (k, v) => { R[k] = v; console.log(k, JSON.stringify(v)); };
(async () => {
  const b = await chromium.launch();
  const prep = async (pg) => { await pg.addInitScript({ path: FAKEFB }); pg.on('pageerror', e => console.log('ERR', e.message)); await pg.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); await pg.goto(APP); await pg.waitForTimeout(800); if (PROTO) await pg.addStyleTag({ content: PROTO }); };
  const fix = async (pg) => { if (!PROTO) return; await pg.evaluate(() => document.querySelectorAll('.pbv-fimg, .pbp-fimg').forEach(im => { const go = () => { im.style.width = ''; im.style.height = ''; const box = im.parentElement.querySelector('.fimg-box') ; const r = im.getBoundingClientRect(); if (!im.naturalWidth || !r.width) return; const k = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight); im.style.width = Math.floor(im.naturalWidth * k) + 'px'; im.style.height = Math.floor(im.naturalHeight * k) + 'px'; im.style.flex = '0 0 auto'; im.classList.add('sized'); }; im.complete ? go() : im.addEventListener('load', go, { once: true }); })); await pg.waitForTimeout(150); };
  const shot = async (pg, name, o = {}) => { await fix(pg); try { await pg.screenshot({ path: `${OUT}/${PRE}${name}.png`, ...o }); } catch (e) { console.log('SHOTERR', name, e.message); } };
  const pic = async (page) => page.evaluate(() => [[600, 900, '#2b6cb0', '人'], [1600, 900, '#c05621', '景'], [800, 800, '#2f855a', '物']].map(([w, hh, col, t]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, col); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(0, 0, w, hh);
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.font = `bold ${Math.min(w, hh) * 0.45}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, hh / 2);
    return c.toDataURL('image/jpeg', 0.8);
  }));
  const mk = ([T, W, S], design = { gridRows: 5, gridCols: 2 }) => {
    const P = [
      { label: 'この人はだれ？', pq: '', answer: 'ミセス', fimg: T, pts: 10 },
      { label: '京都テルサホールで', pq: '京都テルサホールで行われた、日本最大級のボードゲームの祭典を何というでしょう？', answer: 'ゲームマーケット', pts: 10 },
      { label: '', pq: 'この景色はどこ？', answer: '富士山', fimg: W, pts: 20 },
      { label: '流れている曲は？', pq: '', answer: '紅蓮華', img: W, pts: 20 },
      { label: '握るおもちゃ', pq: '握って感触を楽しむ柔らかいおもちゃは？', answer: 'スクイーズ', fimg: S, pts: 30 },
      { label: '冬の季語', pq: '「こたつ」は何の季節の季語？', answer: '冬', pts: 30 },
      { label: '', pq: '', answer: 'あ', fimg: S, pts: 40 },
      { label: '有名な建物', pq: '', answer: 'あ', pts: 40 },
      { label: 'あ', pq: 'あ', answer: 'あ', pts: 50 },
      { label: '流れている曲は？', pq: '', answer: 'あ', img: T, pts: 50 },
    ];
    return { type: 'multi_oral', q: '冒頭文インディアンポーカー', c: P.map(p => p.answer), correct: P.map(p => p.answer), panel: true, panelQ: true, panelFront: 'a', panels: P, design };
  };
  // ---------- 作る画面 ----------
  for (const [tag, vp, mob] of [['make-phone-390x844', { width: 390, height: 844 }, true], ['make-pc-1280x800', { width: 1280, height: 800 }, false]]) {
    try {
      const ctx = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
      const c = await ctx.newPage(); await prep(c);
      const Q = mk(await pic(c));
      await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
      await c.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await c.waitForTimeout(500);
      await c.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await c.waitForTimeout(800);
      await c.evaluate((Q) => window.App.Creator.renderForm(Q.type, Q), Q); await c.waitForTimeout(1000);
      await c.evaluate(() => { const l = document.querySelector('#pb-list'); l && l.scrollIntoView({ block: 'start' }); }); await c.waitForTimeout(300);
      await shot(c, `${tag}-list`);
      log(`${tag} 行`, await c.evaluate(() => [...document.querySelectorAll('#pb-list .pb-row')].slice(0, 4).map(r => {
        const f = r.querySelector('.pb-fimg'), l = r.querySelector('.pb-label'), d = r.querySelector('.pb-del');
        const g = (e) => e ? (({ x, y, width, height }) => [x, y, width, height].map(Math.round))(e.getBoundingClientRect()) : null;
        const cs = f && getComputedStyle(f);
        const ci = r.querySelector('.cimg-btn'); const cc = ci && getComputedStyle(ci); return { fimg: g(f), cimg: g(ci), cimgR: cc && cc.borderRadius, cimgBg: cc && cc.backgroundColor, pq: g(r.querySelector('.pb-pq')), label: g(l), del: g(d), radius: cs && cs.borderRadius, bg: cs && cs.backgroundColor, rowH: Math.round(r.getBoundingClientRect().height) };
      })));
      // 乗せた時（PC）
      if (!mob) {
        await c.hover('#pb-list .pb-row:nth-child(2) .pb-fimg').catch(() => {}); await c.waitForTimeout(200);
        await shot(c, `${tag}-hover`);
        log(`${tag} 乗せた`, await c.evaluate(() => { const f = document.querySelectorAll('#pb-list .pb-row .pb-fimg')[1]; const cs = f && getComputedStyle(f); return cs && [cs.backgroundColor, cs.color]; }));
      }
      if (mob) {
        await c.evaluate(() => { const rows = document.querySelectorAll('#pb-list .pb-row'); window.App.CreatorScript.popItem(rows[0]); }); await c.waitForTimeout(900);
        await shot(c, `${tag}-pop-1`);
        await c.evaluate(() => { const b = document.querySelectorAll('#cs-pop .csp-blk')[1]; b && b.scrollIntoView({ block: 'start' }); }); await c.waitForTimeout(300);
        await shot(c, `${tag}-pop-2`);
        log(`${tag} 浮く表`, await c.evaluate(() => [...document.querySelectorAll('#cs-pop .csp-blk')].slice(0, 3).map(blk => {
          const g = (e) => e ? (({ x, y, width, height }) => [x, y, width, height].map(Math.round))(e.getBoundingClientRect()) : null;
          return { f: [...blk.querySelectorAll('.csp-f')].map(f => (f.querySelector('span') || {}).textContent + ':' + JSON.stringify(g(f.querySelector('textarea,input')))).join(' | '), fimgb: g(blk.querySelector('.csp-fimgb')), img: g(blk.querySelector('.csp-img')), fimgRow: !!blk.querySelector('.csp-fimg') };
        })));
      }
      await ctx.close();
    } catch (e) { console.log('MAKEERR', tag, e.message); }
  }
  // ---------- 遊ぶ画面 ----------
  const startHost = async (vp, mob, design) => {
    const ctx = await b.newContext({ viewport: vp, isMobile: mob, hasTouch: mob });
    const h = await ctx.newPage(); await prep(h);
    const Q = mk(await pic(h), design);
    await h.evaluate(([Q]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', panelOpen: 'done' }, questions: [Q] }); }, [Q]);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    return { h, room, Q };
  };
  const hostMeasure = (h) => h.evaluate(() => [...document.querySelectorAll('.pbc-tile')].map(t => {
    const f = t.querySelector('.pbc-fimg'), n = t.querySelector('.pbc-no'), l = t.querySelector('.pbc-label');
    const r = (e) => e && e.getBoundingClientRect(); const ov = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const ns = n && n.querySelector('span');
    return `${f ? '絵' : '・'}h${Math.round(t.getBoundingClientRect().height)}${ov(r(f), r(l)) ? ' 字に重なる' : ''}${ov(r(f), r(ns)) ? ' 点に重なる' : ''}`;
  }));
  const actions = async (h, room, after) => {
    let t = Date.now();
    await after('board');
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]); await h.waitForTimeout(600);
    await h.evaluate(() => window.App.Studio.pbSelect(0)); await h.waitForTimeout(400);
    await after('sel');
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t + 50]); await h.waitForTimeout(600);
    await h.evaluate(() => window.App.Studio.pbSelect(4)); await h.waitForTimeout(300);
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t + 100]); await h.waitForTimeout(600);
    await h.evaluate(() => window.App.Studio.pbSelect(7)); await h.waitForTimeout(300);
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t + 150]); await h.waitForTimeout(600);
    await h.evaluate(() => window.App.Studio.pbSelect(5)); await h.waitForTimeout(300);
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
    await after('after');
  };
  for (const [G, D] of [['', { gridRows: 5, gridCols: 2 }], ['sq-', { gridRows: 3, gridCols: 4 }], ['g44-', { gridRows: 4, gridCols: 4 }]]) {
  // 司会 390×844
  try {
    const { h, room } = await startHost({ width: 390, height: 844 }, true, D);
    await actions(h, room, async (tag) => { await h.evaluate(() => { const g = document.querySelector('.pbc-grid'); g && g.scrollIntoView({ block: 'center' }); }); await h.waitForTimeout(200); await shot(h, `host-${G}${tag}-390x844`); log(`司会390 ${G}${tag}`, await hostMeasure(h)); });
  } catch (e) { console.log('HOSTERR', e.message); }
  // 司会 1280×800 ＋ モニター ＋ 解答者
  try {
    const { h, room, Q } = await startHost({ width: 1280, height: 800 }, false, D);
    const m = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await prep(m);
    const sps = [];
    for (const vp of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) { const ctx = await b.newContext({ viewport: vp, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); await prep(p); sps.push([vp, p]); }
    const st = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
    const monMeasure = () => m.evaluate(() => [...document.querySelectorAll('.pbv-grid > .pbv-panel')].map(c => {
      const im = c.querySelector('.pbv-fimg'), lab = c.querySelector('.pbv-flab'), pts = c.querySelector('.pbv-pts');
      const cr = c.getBoundingClientRect();
      if (!im) { const l = c.querySelector('.pbv-label'), stp = c.querySelector('.pbv-stamp'); let cut = ''; if (l && stp) { const a = l.getBoundingClientRect(), b2 = stp.getBoundingClientRect(); cut = (a.bottom > b2.top + 1 ? ' 字が判に重なる' : '') + (a.top < cr.top + 1 ? ' 字が上で切れる' : '') + (l.scrollHeight > l.clientHeight + 2 ? ' 字が詰まる' : ''); } return `・${l ? Math.round(parseFloat(getComputedStyle(l).fontSize)) + 'px' : ''}${cut}`; }
      const r = im.getBoundingClientRect(); const k = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight); const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
      const d = { l: r.left + (r.width - dw) / 2, t: r.top + (r.height - dh) / 2 }; d.r = d.l + dw; d.b = d.t + dh;
      const pr = pts && pts.getBoundingClientRect(); const ov = pr && pr.left < d.r && pr.right > d.l && pr.top < d.b && pr.bottom > d.t;
      return `絵 ${Math.round(dw / cr.width * 100)}%x${Math.round(dh / cr.height * 100)}%${lab ? ' 字' + Math.round(parseFloat(getComputedStyle(lab).fontSize)) + 'px/' + getComputedStyle(lab).fontWeight : ''}${ov ? ' 点が絵に重なる' : ''}`;
    }));
    await actions(h, room, async (tag) => {
      await h.evaluate(() => { const g = document.querySelector('.pbc-grid'); g && g.scrollIntoView({ block: 'center' }); }); await h.waitForTimeout(200);
      await shot(h, `host-${G}${tag}-1280x800`); log(`司会1280 ${G}${tag}`, await hostMeasure(h));
      const s = await st();
      for (const [w, hh] of [[1920, 1080], [1280, 800]]) {
        await m.setViewportSize({ width: w, height: hh });
        await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [s, Q]);
        await m.waitForTimeout(900);
        await shot(m, `mon-${G}${tag}-${w}x${hh}`); log(`モニター${w} ${G}${tag}`, await monMeasure());
      }
      const face = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/pbFace`), room);
      for (const [vp, sp] of sps) {
        if (face) await sp.evaluate(([room, face]) => window.__fakeDb.ref(`rooms/${room}/pbFace`).set(face), [room, face]);
        await sp.evaluate(([s, room]) => { myPlayerId = 'p0'; myRoomId = room; window.App.Ui.showView(window.App.Ui.views.playerGame); renderPlayerPanelBoard(s, { name: 'たろう', periodScore: 0, isAlive: true }); }, [s, room]);
        await sp.waitForTimeout(1200);
        await shot(sp, `phone-${G}${tag}-${vp.width}x${vp.height}`);
        log(`解答者${vp.width} ${G}${tag}`, await sp.evaluate(() => [...document.querySelectorAll('#player-panelboard .pbp-panel')].map(c => {
          const im = c.querySelector('.pbp-fimg'), pts = c.querySelector('.pbp-pts'), lab = c.querySelector('.pbp-label');
          if (!im) return `・h${Math.round(c.getBoundingClientRect().height)}`;
          const r = im.getBoundingClientRect(); const k = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight); const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
          const d = { l: r.left + (r.width - dw) / 2, t: r.top + (r.height - dh) / 2 }; d.r = d.l + dw; d.b = d.t + dh;
          const pr = pts && pts.getBoundingClientRect(); const ov = (a) => a && a.width && a.left < d.r && a.right > d.l && a.top < d.b && a.bottom > d.t;
          const top = pr && document.elementFromPoint(pr.left + pr.width / 2, pr.top + pr.height / 2);
          const lr = lab && lab.textContent.trim() && lab.getBoundingClientRect();
          return `絵h${Math.round(c.getBoundingClientRect().height)} ${Math.round(dw)}x${Math.round(dh)}${pts ? (top === pts ? ' 点見える' : ' 点が隠れる') : ''}${lr ? ' 字' + Math.round(parseFloat(getComputedStyle(lab).fontSize)) + 'px' + (pr && lr.left < pr.right && pr.left < lr.right && lr.top < pr.bottom && pr.top < lr.bottom ? ' 字と点が重なる' : '') : ''}`;
        })));
      }
    });
    // 切ってマスいっぱい（比べる用）
    await m.setViewportSize({ width: 1920, height: 1080 });
    await m.addStyleTag({ content: '.pbv-panel.fimgface{padding:0 !important;position:relative}.pbv-panel.fimgface .pbv-fimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.pbv-panel.fimgface .pbv-flab{position:absolute;left:0;right:0;bottom:0;padding:0.4cqh 0;background:rgba(0,0,0,0.6)}' });
    const s0 = await st();
    await m.evaluate(([st, Q]) => { const V = window.App.Viewer; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [s0, Q]); await m.waitForTimeout(900);
    await shot(m, `mon-${G}cover-1920x1080`);
  } catch (e) { console.log('PLAYERR', e.message, e.stack); }
  }
  fs.writeFileSync(`${OUT}/${PRE}report.json`, JSON.stringify(R, null, 1));
  await b.close();
})();
