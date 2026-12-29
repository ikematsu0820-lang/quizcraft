// 作業用（dev・main には入れない）: 1対多の答え方（口頭／手書き）と「時間内は何個でも」の見た目の点検（2026-12-29）
const path = require('path'); const fs = require('fs');
const PROTO = !!process.env.PROTO; const TAG = PROTO ? 'after-' : '';
const OUT = path.join(__dirname, 'out', 'pw1'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const MULTI = ['トヨタ', 'ソニー', 'ホンダ', '日立', 'ユニクロ', '任天堂', 'キヤノン', '花王', 'スズキ'];
const report = {};
const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
const audit = () => {
  const W = innerWidth, H = innerHeight;
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) return null; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05 || c.display === 'none') return null; } return r; };
  const nm = (el) => (el.id ? '#' + el.id : '') + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || el.tagName).trim().split(/\s+/).slice(0, 2).join('.');
  const own = (el) => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const o = { left: [], grad: [], small: [], tiny: [], shadowEls: [], fonts: {}, weights: {}, radius: {} };
  for (const el of document.querySelectorAll('body *')) {
    const r = vis(el); if (!r) continue;
    const cs = getComputedStyle(el);
    const bl = parseFloat(cs.borderLeftWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
    if (bl >= 2 && br < 1 && bt < 1 && bb < 1 && cs.borderLeftStyle !== 'none' && r.height >= 14) o.left.push(nm(el) + ' 線' + bl);
    if (cs.boxShadow && cs.boxShadow !== 'none') o.shadowEls.push(nm(el) + ' ' + cs.boxShadow.slice(0, 60));
    if (/gradient/.test(cs.backgroundImage)) o.grad.push(nm(el));
    const tag = el.tagName;
    const click = tag === 'BUTTON' || tag === 'SELECT' || tag === 'CANVAS' || el.getAttribute('role') === 'button';
    if (click && (r.height < 44)) o.small.push(nm(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + '「' + (el.textContent || '').trim().slice(0, 10) + '」');
    const t = own(el);
    if (t) { const f = Math.round(parseFloat(cs.fontSize)); o.fonts[f] = (o.fonts[f] || 0) + 1; o.weights[cs.fontWeight] = (o.weights[cs.fontWeight] || 0) + 1; if (f < 12) o.tiny.push(f + 'px「' + t.slice(0, 10) + '」'); }
    const rad = cs.borderTopLeftRadius; if (rad !== '0px' && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || bt > 0)) o.radius[rad] = (o.radius[rad] || 0) + 1;
  }
  const q = (s) => document.querySelector(s);
  const st = (s) => { const e = q(s); if (!e) return null; const c = getComputedStyle(e); return { box: R(e), fs: c.fontSize, fw: c.fontWeight, color: c.color, bg: c.backgroundColor, rad: c.borderRadius, shadow: c.boxShadow.slice(0, 80), border: c.border }; };
  o.parts = { ink: st('.pbc-ink'), inkLabel: st('.pbc-ink span'), inkImg: st('.pbc-ink img'), inkEmpty: st('.pbc-ink i'), grid: st('.pbc-grid'), foot: st('.pbc-foot'), write: st('#pbp-write'), canvas: st('#pbp-write .hw-canvas'), actions: st('#pbp-write .hw-actions'), clear: st('#pbp-write .hw-clear'), send: st('#pbp-write .pbp-send'), pbBox: st('#player-panelboard'), nom: st('.pbc-nom, .pb-nom-row') };
  o.scrollH = Math.round(document.scrollingElement.scrollHeight);
  o.below = [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); const c = getComputedStyle(b); return r.width > 0 && c.display !== 'none' && c.visibility !== 'hidden' && r.top >= H - 2; }).map(b => b.textContent.trim().slice(0, 10)).filter(Boolean).slice(0, 6);
  for (const k of ['left', 'grad', 'small', 'tiny', 'shadowEls']) o[k] = [...new Set(o[k])];
  return o;
};
const measureMake = () => {
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const rows = [...document.querySelectorAll('#pb-style-tabs .pb-front-row')].map(r => ({ box: R(r), k: R(r.querySelector('.pb-front-k')), seg: R(r.querySelector('.seg-ctl, [role=radiogroup], div')), t: r.innerText.replace(/\s+/g, ' ') }));
  const rp = [...document.querySelectorAll('.rp-row')].filter(r => r.offsetParent).map(r => ({ box: R(r), t: r.innerText.replace(/\s+/g, ' ').slice(0, 40), sel: !!r.querySelector('select') }));
  const modes = [...document.querySelectorAll('[data-mode], #rp-mode button, .rp-mode button')].filter(b => b.offsetParent).map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '') + (b.disabled ? '(off)' : ''));
  return { rows, rp, modes, type: (() => { try { return App.Creator._readFormDataForPreview().type; } catch (e) { return e.message; } })(), first: R(document.querySelector('#pb-list .pb-row, .pbg-num')), sel: [...document.querySelectorAll('select')].filter(s => s.offsetParent).map(s => s.id + ':' + R(s).join(',')) };
};
(async () => {
  const b = await chromium.launch();
  // ---------- 作る画面 ----------
  for (const [dev, w, h] of (PROTO ? [] : [['sp', 390, 844], ['pc', 1280, 800]])) {
    const ctx = await b.newContext(dev === 'sp' ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log(`ERR make ${w} ${e.message}`));
    await c.goto(APP); await c.waitForTimeout(800);
    const sz = `${w}x${h}`;
    const shot = async (n, full) => { await c.waitForTimeout(500); await c.screenshot({ path: `${OUT}/make-${n}-${sz}.png`, fullPage: !!full }); report[`make-${n}-${sz}`] = await c.evaluate(measureMake).catch(e => ({ err: e.message.slice(0, 80) })); };
    const top = () => c.evaluate(() => { const e = document.getElementById('pb-style-tabs'); e?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
    const clickQ = (sel) => c.evaluate((s) => document.querySelector(s)?.click(), sel);
    const yes = () => c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => /消して切り替え|切り替え/.test(b.textContent))?.click());
    try {
      await c.evaluate(() => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); });
      await c.waitForTimeout(900);
      for (const t of ['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加', 'このルールで作成']) { await c.evaluate((t) => [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === t)?.click(), t); await c.waitForTimeout(500); }
      await clickQ('#pb-form-seg [data-f="many"]'); await c.waitForTimeout(800); await yes(); await c.waitForTimeout(600);
      await c.evaluate((m) => { const des = App.Data.currentDesign || (App.Data.currentDesign = {}); des.gridRows = 3; des.gridCols = 3; const cur = App.Creator._readFormDataForPreview(); App.Creator.renderForm('multi_oral', { ...cur, q: '日本の大企業を答えて', panels: m.map(a => ({ label: '', answer: a, pts: '' })) }); const qt = document.getElementById('question-text'); if (qt) qt.value = '日本の大企業を答えて'; }, MULTI);
      await c.waitForTimeout(700);
      await top(); await shot('m01-oral', dev === 'sp'); await shot('m01-oral-view');
      await clickQ('#pb-ans-seg [data-ans="write"]'); await c.waitForTimeout(700);
      await top(); await shot('m02-write', dev === 'sp'); await shot('m02-write-view');
      await clickQ('#pb-form-seg [data-f="one"]'); await c.waitForTimeout(700); await yes(); await c.waitForTimeout(600);
      await top(); await shot('m03-back-one');
      await clickQ('#pb-form-seg [data-f="many"]'); await c.waitForTimeout(700); await yes(); await c.waitForTimeout(600);
      await top(); await shot('m04-many-again');
      await clickQ('#pb-ans-seg [data-ans="write"]'); await c.waitForTimeout(500);
      // ルール
      for (const [mode, keep, tag] of [['turn', false, 'r1-turn'], ['nominate', false, 'r2-nom'], ['nominate', true, 'r3-keep']]) {
        await c.evaluate(([m, k]) => { const cf = App.Data.currentConfig || (App.Data.currentConfig = {}); cf.mode = m; cf.multiKeep = k || null; if (k) cf.answerSec = 30; try { App.Creator.renderRulesSection(); } catch (e) {} try { App.PlayStyle.updateChip(); } catch (e) {} }, [mode, keep]);
        await c.waitForTimeout(500);
        if (dev === 'sp') { await clickQ('[data-cm-sheet=rules]'); await c.waitForTimeout(800); await shot(tag); await c.evaluate(() => document.querySelector('.cm-sheet-close, [data-cm-close], .cm-sheet .cm-done')?.click()); await c.keyboard.press('Escape').catch(() => {}); await c.waitForTimeout(500); }
        else { await clickQ('.cp-tab[data-cp-panel="rules"]'); await c.waitForTimeout(700); await shot(tag); }
      }
      // 口頭の何個でも
      await clickQ('#pb-ans-seg [data-ans="oral"]'); await c.waitForTimeout(500);
      if (dev === 'sp') { await clickQ('[data-cm-sheet=rules]'); await c.waitForTimeout(800); await shot('r4-oral-keep'); }
      else { await clickQ('.cp-tab[data-cp-panel="rules"]'); await c.waitForTimeout(600); await shot('r4-oral-keep'); }
    } catch (e) { console.log('STOP make', w, e.message.slice(0, 200)); }
    await ctx.close();
  }
  // ---------- 遊ぶ画面（お試し）----------
  const mk = (type) => ({ type, panel: true, panelSay: true, q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })), c: MULTI, correct: MULTI, design: { gridRows: 3, gridCols: 3 } });
  const CASES = {
    write: { conf: { mode: 'turn' }, qs: [mk('multi_written')] },
    writenom: { conf: { mode: 'nominate', multiKeep: true, answerSec: 60 }, qs: [mk('multi_written')] },
    oralkeep: { conf: { mode: 'nominate', multiKeep: true, answerSec: 60 }, qs: [mk('multi_oral')] },
  };
  const SHOTS = [['pl', 390, 844], ['pl', 375, 667], ['host', 390, 844], ['host', 1280, 800], ['mon', 1280, 800], ['mon', 1920, 1080]];
  const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
  for (const kind of Object.keys(CASES)) {
    const cs = CASES[kind];
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const fr = (who) => p.frames().find(f => f.url() && (who === 'pl' ? /autoName/ : who === 'mon' ? /vcode=/ : /testHost=/).test(f.url()));
    let scene = 0;
    const proto = async () => {
      if (!PROTO) return;
      const hf = fr('host'), pf = fr('pl');
      const sec = hf ? await hf.evaluate(() => { const m = document.body.innerText.match(/さん\s*(\d+)/); return m ? m[1] : ''; }).catch(() => '') : '';
      if (hf) await hf.evaluate(() => {
        if (!document.getElementById('proto-css')) { const st = document.createElement('style'); st.id = 'proto-css'; st.textContent = '.pbc-ink img{height:120px;max-height:none;background:transparent!important}.pbc-ink i{height:120px}'; document.head.appendChild(st); }
        const pb = App.Studio && App.Studio._pb; const g = document.querySelector('.pbc-grid');
        if (pb && pb.write && !pb.finished && g && !document.querySelector('.pbc-ink')) g.insertAdjacentHTML('beforebegin', '<div class="pbc-ink"><span>&nbsp;</span><i></i></div>');
      }).catch(() => {});
      if (pf) await pf.evaluate((sec) => {
        document.querySelectorAll('.proto-move').forEach(e => e.remove());
        if (!document.getElementById('proto-css')) { const st = document.createElement('style'); st.id = 'proto-css'; st.textContent = '@media (max-height:700px){#pbp-write .hw-canvas{height:150px!important}}'; document.head.appendChild(st); }
        const box = document.getElementById('player-panelboard'), wr = document.getElementById('pbp-write');
        if (box) box.querySelectorAll('.pbs-list, .pbp-legend').forEach(e => { e.style.display = ''; });
        if (wr && !wr.hidden && box) {
          const els = [...box.querySelectorAll('.pbs-list, .pbp-legend')];
          let at = wr; els.forEach(e => { const c = e.cloneNode(true); c.classList.add('proto-move'); c.style.marginTop = '12px'; at.after(c); at = c; e.style.display = 'none'; });
          const tip = box.querySelector('.pbs-tip'); if (tip) tip.style.display = 'none';
        }
        const lamp = document.querySelector('.pbp-status.mine');
        if (lamp && sec && !lamp.querySelector('.proto-sec')) lamp.insertAdjacentHTML('beforeend', `<span class="proto-sec" style="margin-left:10px;font-family:var(--pl-num);color:var(--pl-gold)">${sec}</span>`);
      }, sec).catch(() => {});
      await p.waitForTimeout(300);
    };
    const shootAll = async (label) => {
      await proto();
      const id = `${TAG}${kind}-${String(scene).padStart(2, '0')}-${label}`; scene++;
      const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ')).catch(() => '');
      report[id] = { bar, shots: {} };
      for (const [who, w, h] of SHOTS) {
        await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
        await p.waitForTimeout(800); await proto();
        await p.screenshot({ path: `${OUT}/${id}-${who}-${w}x${h}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
        const f = fr(who);
        report[id].shots[`${who}-${w}x${h}`] = f ? await f.evaluate(audit).catch(e => ({ err: e.message.slice(0, 60) })) : { err: 'no frame' };
        if (f && who === 'pl' && h === 844) { const hh = await f.evaluate(() => document.scrollingElement.scrollHeight); if (hh > 860) { await f.evaluate(() => window.scrollTo(0, 99999)); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/${id}-${who}-${w}x${h}-bottom.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {}); await f.evaluate(() => window.scrollTo(0, 0)); } }
        await p.evaluate((sel) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); }, SEL[who]);
      }
    };
    const barClick = (re) => p.evaluate((src) => { const r = new RegExp(src); const b = [...document.querySelectorAll('#trial-ov .tr-b')].find(x => r.test(x.textContent) && !x.disabled); if (b) { b.click(); return b.textContent.trim(); } return ''; }, re.source);
    const padOn = async () => { const f = fr('pl'); return f ? f.evaluate(() => { const w = document.getElementById('pbp-write'); return !!w && !w.hidden; }).catch(() => false) : false; };
    const draw = async () => {
      // 解答者の枠を大きく出して、板に書く
      await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-pl'); f.classList.add('au'); f.style.setProperty('width', '390px', 'important'); f.style.setProperty('height', '844px', 'important'); });
      await p.waitForTimeout(600);
      const f = fr('pl'); const cv = await f.$('#pbp-write .hw-canvas'); if (!cv) return false;
      await cv.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
      const bb = await cv.boundingBox(); if (!bb) return false;
      await p.mouse.move(bb.x + 40, bb.y + 60); await p.mouse.down();
      for (let k = 0; k <= 12; k++) await p.mouse.move(bb.x + 40 + k * 18, bb.y + 60 + Math.sin(k) * 40);
      await p.mouse.up(); await p.waitForTimeout(300);
      await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-pl'); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); });
      return true;
    };
    try {
      await p.goto(APP); await p.waitForTimeout(800);
      await p.evaluate((cs) => { Math.random = (() => { let s = 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })(); window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, cs);
      await p.waitForTimeout(3500);
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important}' });
      // 盤が出るまで進める
      for (let i = 0; i < 8; i++) { const st = await fr('host')?.evaluate(() => !!(App.Studio && App.Studio._pb)).catch(() => false); if (st) break; await shootAll('pre' + i).catch(() => {}); await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')][0]?.click()); await p.waitForTimeout(2500); }
      await p.waitForTimeout(1500);
      await shootAll('board');
      let judged = 0;
      for (let i = 0; i < 10 && judged < 4; i++) {
        if (await barClick(/あなた を指名/)) { await p.waitForTimeout(2000); await shootAll('nominated'); }
        if (kind !== 'oralkeep' && await padOn()) {
          await shootAll('mine-pad');
          if (await draw()) { await shootAll('drawn'); const f = fr('pl'); await f.evaluate(() => document.querySelector('#pbp-write .pbp-send')?.click()); await p.waitForTimeout(2200); await shootAll('sent'); }
        }
        const t = await barClick(/^〇/); judged++;
        await p.waitForTimeout(2500);
        await shootAll('judged' + judged);
        if (!t) { await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')][0]?.click()); await p.waitForTimeout(2500); }
      }
      if (kind !== 'write') { await fr('host').evaluate(() => { const pb = App.Studio._pb; const pid = App.Studio.pbAnswerer && App.Studio.pbAnswerer(); if (pid && App.Studio.pbKeepTimeUp) App.Studio.pbKeepTimeUp(pid); }).catch(e => console.log('timeup', e.message)); await p.waitForTimeout(2500); await shootAll('timeup'); }
    } catch (e) { console.log('STOP', kind, e.message.slice(0, 200)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report, null, 1));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
