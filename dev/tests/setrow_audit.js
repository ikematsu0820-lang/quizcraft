// 作業用（dev・main には入れない）: 待合室の「このセット」の行・選ぶ画面・続きの番号の見た目の点検
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'setrow'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require('playwright');
const PF = process.env.PROTO || '';
const css = PF && fs.existsSync(path.join(__dirname, 'setrow_proto.css')) ? fs.readFileSync(path.join(__dirname, 'setrow_proto.css'), 'utf8') : '';
const js = PF && fs.existsSync(path.join(__dirname, 'setrow_proto.js')) ? fs.readFileSync(path.join(__dirname, 'setrow_proto.js'), 'utf8') : '';
const TAG = PF ? 'after-' : '';
const VPS = [['390', 390, 844, true], ['375', 375, 667, true], ['pc', 1280, 800, false]];
const log = (...a) => console.log(TAG, ...a);
(async () => {
  const b = await chromium.launch();
  for (const [tag, w, hh, mob] of VPS) {
    const ctx = await b.newContext({ viewport: { width: w, height: hh }, deviceScaleFactor: 2, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => /fonts\.gstatic|qrcode/.test(r.request().url()) ? r.continue() : r.abort());
    const h = await ctx.newPage();
    h.on('pageerror', e => log('ERR', tag, e.message));
    await h.goto(APP); await h.waitForTimeout(900);
    if (css) await h.addStyleTag({ content: css });
    if (js) await h.addScriptTag({ content: js });
    const shot = (n) => h.screenshot({ path: `${OUT}/${TAG}${n}-${tag}.png` });
    const M = () => h.evaluate(() => {
      const R = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v)).join(','); };
      const C = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return [c.fontSize, c.fontWeight, c.color, c.backgroundColor].join(' '); };
      const sc = document.scrollingElement;
      return { btn: (document.getElementById('console-btn-phase-main') || {}).innerText, set: R('#host-lobby .hl-set'), rows: [...document.querySelectorAll('#host-lobby .hl-set-row')].map(e => { const r = e.getBoundingClientRect(); return `${e.innerText.replace(/\s+/g, ' ')} y${Math.round(r.y)} h${Math.round(r.height)}`; }), guide: R('#host-lobby .hl-guide-link:not(.hl-mon):not(.hl-set-row)'), place: R('#host-lobby .hl-place'), seg: R('#host-lobby .hl-seg'), mon: R('#host-lobby .hl-mon'), sfx: R('#host-lobby .hl-sfx'), ttl: R('#host-lobby .hl-ttl'), rowC: C('#host-lobby .hl-set-row em'), rowL: C('#host-lobby .hl-set-row span'), monC: C('#host-lobby .hl-mon em'), monL: C('#host-lobby .hl-mon span'), scroll: `${sc.scrollHeight}/${innerHeight}`, before: document.getElementById('host-control-view').className };
    });
    const head = () => h.evaluate(() => { const e = document.getElementById('studio-q-number-large'); if (!e) return null; const o = e.querySelector('.hc-of'); const b = e.querySelector('b'); const p = e.querySelector('.hc-phase'); const bar = e.closest('.hs-bar') || e.parentElement; const y = x => x && Math.round(x.getBoundingClientRect().y); return { t: e.innerText.replace(/\n/g, '|'), w: e.clientWidth, sw: e.scrollWidth, yb: y(b), yo: y(o), yp: y(p), h: Math.round(e.getBoundingClientRect().height), bar: Math.round(bar.getBoundingClientRect().height) }; });
    const qs = (t, n) => Array.from({ length: n }, (_, i) => ({ type: 'free_oral', q: `${t}の問題${i + 1}`, correct: ['A'] }));
    await h.evaluate(([q1, q2]) => {
      window.open = () => null; window.App.State.currentShowId = 'S';
      const P = ['京都', '東京', '大阪', '福岡'].map((a, i) => ({ label: a, pq: a + 'の問題', answer: 'A' + i, pts: 10 }));
      window.__fakeDb.ref('saved_sets/S').set({
        a: { title: '早押し前半', createdAt: 1, config: { mode: 'buzz', buzzWrongAction: 'next', buzzPenalty: 'none', buzzRequeue: 'reset' }, questions: q1 },
        b: { title: '早押し後半', createdAt: 2, config: { mode: 'buzz', buzzWrongAction: 'next', buzzPenalty: 'otetski' }, questions: q2 },
        c: { title: '択一', createdAt: 3, config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'C1', c: ['x', 'y'], correct: [0] }, { type: 'choice', q: 'C2', c: ['x', 'y'], correct: [0] }] },
        d: { title: 'パネル', createdAt: 4, config: { mode: 'nominate' }, questions: [{ type: 'multi_oral', panel: true, panelQ: true, panelFront: 'a', q: 'ニュースのパネル', panels: P, c: P.map(p => p.answer), correct: P.map(p => p.answer), design: { gridRows: 2, gridCols: 2 } }] },
        e: { title: '連想', createdAt: 5, config: { mode: 'buzz', buzzWrongAction: 'next', buzzPenalty: 'otetski', assocRetry: 'hint' }, questions: [{ type: 'assoc', q: 'これは何？', c: ['黄色い', '甘い', '皮をむく'], correct: ['バナナ'] }] },
        f: { title: '早押し1回で終わり', createdAt: 6, config: { mode: 'buzz', buzzWrongAction: 'end', buzzPenalty: 'none' }, questions: q1 },
      });
    }, [qs('前半', 10), qs('後半', 10)]);
    const quick = async (k, tm) => { await h.evaluate((k) => window.App.Dashboard.quick(k), k); if (tm) { let last = ''; for (let i = 0; i < 24; i++) { const m = await M(); const s = JSON.stringify([m.btn, m.set, m.seg, m.rows.length]); if (s !== last) { log(tag, 'timeline', i * 60, s); last = s; } await h.waitForTimeout(60); } } await h.waitForTimeout(1500); };
    const room = () => h.evaluate(() => window.App.State.currentRoomId);
    const pl = async () => { const r = await room(); await h.evaluate((r) => { window.__fakeDb.ref(`rooms/${r}/players/p1`).set({ name: 'たろう', periodScore: 30, totalScore: 30, isAlive: true }); window.__fakeDb.ref(`rooms/${r}/players/p2`).set({ name: 'はなこ', periodScore: 20, totalScore: 20, isAlive: true }); }, r); await h.waitForTimeout(500); };
    const next = async (k, at, carry = true) => { await h.evaluate((n) => { window.App.State.currentQIndex = n; }, at); const r = await room(); h.evaluate(([r, c]) => { window.App.Studio._goNextSetSameRoom(r, c); }, [r, carry]); await h.waitForTimeout(900); await quick(k); };
    const openRow = async (k) => { await h.evaluate((k) => document.querySelector(`#host-lobby .hl-set-row[data-k="${k}"]`).click(), k); await h.waitForTimeout(450); };
    const press = async (l) => { await h.evaluate((l) => { const x = [...document.querySelectorAll('.qd-ov button')].find(x => x.textContent.trim() === l); if (x) x.click(); else console.log('no', l); }, l); await h.waitForTimeout(500); };
    const step = async () => { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(700); };
    try {
      await quick("a", true); log(tag, "guide", await h.evaluate(() => (window.App.Data.currentConfig || {}).playerGuide)); log(tag, 'lobby1 0人', JSON.stringify(await M())); await shot('01-first-0');
      await pl(); log(tag, 'lobby1 2人', JSON.stringify(await M())); await shot('02-first');
      await h.evaluate(() => window.scrollTo(0, 9999)); await h.evaluate(() => document.querySelectorAll('#host-control-view *').forEach(e => { if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = 9999; })); await h.waitForTimeout(250); await shot('03-first-bottom');
      await h.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('#host-control-view *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); });
      if (!mob) { await h.hover('#host-lobby .hl-set-row[data-k="req"]'); await h.waitForTimeout(250); await shot('04-hover'); await h.mouse.move(2, 2); }
      await openRow('pen'); await shot('05-pen'); await press('休み'); log(tag, 'pen→休み', JSON.stringify(await M())); await shot('06-pen-rest');
      const guide = async (n) => { await h.evaluate(() => document.querySelector('#host-lobby .hl-guide-link:not(.hl-mon):not(.hl-set-row)').click()); await h.waitForTimeout(350); log(tag, n, await h.evaluate(() => document.querySelector('.qd-msg').textContent), '|| 設定:', await h.evaluate(() => window.App.Data.currentConfig.playerGuide)); await shot(n); await press('閉じる'); };
      await guide('06b-guide-rest');
      await openRow('pen'); await press('答え直しあり');
      await openRow('req'); await shot('07-req'); await press('全員押し直し');
      await openRow('num'); await shot('08-num1'); await press('ほかの番号'); await h.waitForTimeout(200); await shot('09-num-input');
      await h.fill('.qd-input', '5'); await press('決定'); log(tag, 'num→5', JSON.stringify(await M()));
      await openRow('num'); await shot('10-num-5'); await press('第1問');
      await h.evaluate(() => { window.App.State.currentQIndex = 0; });
      await next('b', 9); await pl(); log(tag, 'lobby2', JSON.stringify(await M())); await shot('11-next');
      await openRow('num'); await shot('12-num-cont'); await h.keyboard.press('Escape'); await h.waitForTimeout(300);
      await step(); log(tag, 'head番号', JSON.stringify(await head()), JSON.stringify((await M()).btn)); await shot('13-qnum');
      await step(); log(tag, 'head受付', JSON.stringify(await head())); await shot('14-open');
      for (const base of [98, 890]) { await h.evaluate((b) => { window.App.Data.currentConfig.qNumBase = b; window.App.HostConsole.updateProgress(window.App.Studio.currentStepId); }, base); await h.waitForTimeout(150); log(tag, 'head base' + base, JSON.stringify(await head())); if (base === 98) await shot('15-head99'); }
      await h.evaluate(() => { window.App.Data.currentConfig.qNumBase = 0; window.App.HostConsole.updateProgress(window.App.Studio.currentStepId); }); log(tag, 'head base0', JSON.stringify(await head())); await shot('16-head-normal');
      for (const [k, n] of [['c', '20-choice'], ['d', '21-panel'], ['e', '22-assoc'], ['f', '23-end']]) { await h.evaluate(() => { window.App.Data.currentConfig.qNumBase = 0; }); await next(k, 4); await pl(); log(tag, n, JSON.stringify(await M())); await shot(n); if (k === 'd') { await step(); log(tag, 'panel head', JSON.stringify(await head()), JSON.stringify((await M()).btn)); await shot('21b-panel-start'); } if (k === 'e') { await openRow('pen'); await shot('22b-assoc-pen'); await h.keyboard.press('Escape'); await h.waitForTimeout(300); } }
    } catch (e) { log('FAIL', tag, e.message); await shot('99-fail'); }
    await ctx.close();
  }
  await b.close();
})();
