// 作業用（dev・main には入れない）: PCの作る画面（小さなモニター）を撮る
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const TAG = process.env.TAG || '';
const OUT = path.join(__dirname, 'out', 'newset'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const rep = {};
const PROTO = !!process.env.PROTO;
const protoCss = `#creator-view.cp-on #cp-center-head { align-items: center !important; min-height: 24px; padding-right: 180px; }
#creator-view.cp-on #cp-center-head { overflow: visible !important; z-index: 3; }
#creator-view.cp-on #cp-thumb { position: absolute !important; top: 0; right: 0; margin: 0 !important; z-index: 3; }
#creator-view.cp-on #cp-mode-slot { padding-right: 180px; min-height: 58px; box-sizing: border-box; }
@media (min-width: 1600px) { #creator-view.cp-on #cp-center-head, #creator-view.cp-on #cp-mode-slot { padding-right: 228px; } #creator-view.cp-on #cp-mode-slot { min-height: 85px; } }
#creator-view.cp-design #creator-monitor-q-area { box-shadow: none !important; }`;
const findSei = () => { const out = []; document.querySelectorAll('#cp-center *').forEach(e => { if (e.children.length === 0 && e.textContent.trim() === '正解' && e.getClientRects().length && !e.closest('#creator-preview-slide-tabs')) { const r = e.getBoundingClientRect(); let q = e, path = []; for (let i = 0; i < 4 && q && q.id !== 'cp-center'; i++) { path.unshift(q.tagName.toLowerCase() + (q.id ? '#' + q.id : '') + (q.className && typeof q.className === 'string' ? '.' + q.className.trim().split(/\s+/).join('.') : '')); q = q.parentElement; } out.push(path.join(' > ') + ' y=' + Math.round(r.y)); } }); return out; };
const hideSei = () => document.querySelectorAll('#cp-center *').forEach(e => { if (e.children.length === 0 && e.textContent.trim() === '正解' && e.getClientRects().length && !e.closest('#creator-preview-slide-tabs')) { } }); const o = document.getElementById('creator-outside-opts'); if (o) o.style.setProperty('display', 'none', 'important');
const measure = () => { const clip = []; let e = document.getElementById('cp-thumb'); while (e && e !== document.body) { const s = getComputedStyle(e); if (s.overflow !== 'visible' || s.overflowY !== 'visible') clip.push((e.id || e.className) + ':' + s.overflow); e = e.parentElement; } window.__clip = clip; const g = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: st.visibility, bl: st.borderLeftWidth + ' ' + st.borderLeftColor, sh: st.boxShadow, bgi: st.backgroundImage.slice(0, 60) }; };
  return { cls: document.getElementById('creator-view').className, center: g('#cp-center-slot'), head: g('#cp-center-head'), thumb: g('#cp-thumb'), tabs: g('#creator-preview-slide-tabs'), q: g('#creator-monitor-q-area'), qtext: g('#question-text'), right: g('#cp-right, .cp-right, #creator-panel-right'), big: g('#cp-big'), bigFrame: g('#cp-big-frame'), close: g('.cp-big-close'), scrollW: document.scrollingElement.scrollWidth, clip: window.__clip }; };
(async () => {
  const b = await chromium.launch();
  for (const [W, H] of [[1280, 800], [1920, 1080]]) {
    const R = rep[W] = {};
    for (const type of ['choice', 'free']) {
      const ctx = await b.newContext({ viewport: { width: W, height: H } });
      await ctx.addInitScript({ path: FAKEFB });
      const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', W, e.message));
      await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      const shot = async (n) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `${TAG}pc-${type}-${n}-${W}x${H}.png`) }); };
      await p.goto(APP); await p.waitForTimeout(900);
      if (PROTO) await p.addStyleTag({ content: protoCss });
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
      await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(800);
      await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(1000);
      await p.evaluate(() => { const q = document.getElementById('question-text'); q.value = '1983年によみうりランドに開園した、ポケモンをテーマにした施設は何でしょう？'; q.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelectorAll('#creator-view input[type=text]').forEach((x, i) => { if (x.id !== 'question-text' && !x.value && x.offsetParent && i < 8) { x.value = ['ポケパーク', 'ポケモンセンター', 'ポケモンカフェ', 'ポケモンワールド'][i % 4]; x.dispatchEvent(new Event('input', { bubbles: true })); } }); });
      await p.waitForTimeout(700);
      for (const tab of ['rules', 'design']) {
        await p.evaluate((t) => document.querySelector(`.cp-tab[data-cp-panel="${t}"]`)?.click(), tab); await p.waitForTimeout(800);
        R[type + '-' + tab] = await p.evaluate(measure); await shot(tab);
      }
      if (type === 'choice') {
        await p.hover('#cp-thumb').catch(() => {}); await shot('thumb-hover'); await p.mouse.move(2, 2);
        await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="rules"]')?.click()); await p.waitForTimeout(500);
        await p.click('#cp-thumb').catch(e => console.log('noclick', e.message)); await p.waitForTimeout(800);
        R.big = await p.evaluate(measure); await shot('big');
        await p.keyboard.press('Escape'); await p.waitForTimeout(400);
        R.afterEsc = await p.evaluate(measure);
        await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]')?.click()); await p.waitForTimeout(600);
        for (const sc of ['title', 'number', 'answer', 'result']) {
          const ok = await p.evaluate((s) => { const x = document.querySelector(`#creator-preview-slide-tabs [data-preview-slide="${s}"]`); if (x) x.click(); return !!x; }, sc); await p.waitForTimeout(800);
          if (ok) { R['sei-' + sc] = await p.evaluate(findSei); if (PROTO) await p.evaluate(hideSei); R['scene-' + sc] = await p.evaluate(measure); await shot('scene-' + sc); }
        }
        await p.evaluate(() => { const o = document.getElementById('creator-outside-opts'); if (o) o.style.removeProperty('display'); document.querySelector('#creator-preview-slide-tabs [data-preview-slide="question"]')?.click(); }); await p.waitForTimeout(700);
        R.seiQ = await p.evaluate(findSei); R.backQ = await p.evaluate(measure); await shot('scene-question');
        R.sceneNames = await p.evaluate(() => [...document.querySelectorAll('#creator-preview-slide-tabs [data-preview-slide]')].map(x => x.dataset.previewSlide + ':' + x.textContent.trim()).join(','));
      }
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(OUT, TAG + 'pc-report.json'), JSON.stringify(rep, null, 1));
  await b.close();
})();
