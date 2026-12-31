// 作業用（dev には入れない）: 「文字を選ぶ」の案 — 今の画面を撮り、同じ画面に案の部品を重ねて撮る
const { OUT, launch, open, goStep } = require('./open_lib.js');
const ORAL = { type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: ['富士山'] };
const conf = { mode: 'buzz', scoreType: 'uniform', uniformPts: 10, buzzPenalty: 'none', answerSec: 5 };
const CSS = {
  p: `.ax{position:fixed;left:16px;right:16px;bottom:34px;display:flex;flex-direction:column;align-items:center;gap:40px;margin:0 auto;max-width:560px}@media (min-width:900px){.ax{bottom:auto;top:150px}}@media (max-height:500px){.ax{bottom:18px;gap:22px;max-width:none}.ax .ax-k,.ax .ax-k.w{grid-template-columns:repeat(4,1fr)}.ax .ax-k button,.ax .ax-k.w button{height:112px}}.ax-sq{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
  .ax-sq i{width:60px;height:68px;border-radius:8px;background:var(--pl-s2);display:flex;align-items:center;justify-content:center;font:500 36px/1 inherit;font-style:normal;color:#f4f4f5;font-size:36px;font-weight:700}.ax-sq i.now{background:rgba(232,199,111,.2)}.ax-sq i.now::after{content:'';width:22px;height:3px;border-radius:2px;background:var(--pl-gold2);margin-top:34px}
  .ax-k{display:grid;grid-template-columns:1fr 1fr;gap:14px;width:100%}.ax-k button{height:128px;border:0;border-radius:14px;background:#2b2b32;box-shadow:0 5px 0 #17171b;color:#f4f4f5;font-size:60px;font-weight:700;font-family:inherit}.ax-k.w button{height:128px;font-size:28px}
  .ax-r{display:flex;flex-direction:column;align-items:center;gap:14px}`,
  m: `.ax-m{position:absolute;left:0;right:0;bottom:19cqh;display:flex;justify-content:center;gap:1.4cqw;z-index:6}.ax-m i{width:9cqw;height:9.6cqw;border-radius:8px;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;font-style:normal;font-weight:900;font-size:6cqw;color:var(--th-text,#fff)}.ax-m i.now{background:color-mix(in srgb,var(--th-accent) 34%,transparent)}.ax-m i.ng{color:#ef4444}`,
  h: `.ax-h{display:flex;gap:8px;margin-top:10px}.ax-h i{width:44px;height:50px;border-radius:8px;background:var(--qc-s3,#2c2c33);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:24px;font-weight:500;color:var(--qc-t1,#f4f4f5)}.ax-h i.now{background:color-mix(in srgb,var(--qc-accent,#c9a24a) 26%,transparent)}`,
  c: `.ax-c{display:flex;flex-direction:column;gap:8px;margin:12px 0 4px;width:100%}.ax-c>div{display:grid;grid-template-columns:44px repeat(4,minmax(0,1fr));gap:8px;align-items:center;max-width:460px}.ax-c span{font-size:14px;color:var(--qc-t2,#a1a1aa)}.ax-c b{height:46px;border-radius:8px;background:var(--qc-s3,#2c2c33);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:500;color:var(--qc-t1,#f4f4f5)}.ax-c b.ok{color:var(--qc-good,#22c55e)}.ax-c.w>div{grid-template-columns:44px 1fr}.ax-hd{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:var(--qc-t2,#a1a1aa);max-width:460px}.ax-hd em{font-style:normal;color:var(--qc-accent,#c9a24a)}`,
};
const SQ = (a, n, now) => Array.from({ length: n }, (_, i) => `<i class="${i === now ? 'now' : ''}">${a[i] || ''}</i>`).join('');
(async () => {
  const b = await launch();
  const live = async (H, W, HH, PW, PH, tag) => {
    const p = await open(b, W, HH, { http: true });
    await p.evaluate(([c, q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: [q] }); }, [conf, ORAL]); await p.waitForTimeout(1200);
    await p.evaluate(([PW, PH]) => { const add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:99999`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); }; const r = App.State.currentRoomId; document.head.insertAdjacentHTML('beforeend', '<style>.view-dock,#view-dock,[class*=view-dock]{z-index:1!important}</style>'); add('m', `vcode=${r}`, 1280, 720); add('a', `room=${r}&autoName=${encodeURIComponent('赤')}`, PW, PH); add('z', `room=${r}&autoName=${encodeURIComponent('青')}`, PW, PH); }, [PW, PH]);
    await p.waitForTimeout(3000); await goStep(p, 2); await p.waitForTimeout(900);
    await p.evaluate(() => { const r = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`), id = Object.keys(r).find(k => r[k].name === '赤'); window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update({ buzzTime: Date.now(), buzzPressAt: Date.now() }); }); await p.waitForTimeout(1000);
    const css = (id, c) => p.evaluate(([id, c]) => { const d = id ? document.getElementById(id).contentDocument : document, s = d.createElement('style'); s.textContent = c; d.head.appendChild(s); }, [id, c]);
    const shot = async (id, n) => { let w = W, h = HH; if (id) { [w, h] = await p.evaluate((id) => { const f = document.getElementById(id); f.style.left = '0'; return [f.offsetWidth, f.offsetHeight]; }, id); await p.setViewportSize({ width: Math.max(W, w), height: Math.max(HH, h) }); } await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/axp-${tag}-${n}.png`, clip: { x: 0, y: 0, width: w, height: h } }); if (id) { await p.evaluate((id) => { document.getElementById(id).style.left = '-3000px'; }, id); await p.setViewportSize({ width: W, height: HH }); } };
    if (H.includes('a')) {
      await shot('a', 'player-now'); await css('a', CSS.p);
      const put = (html, hideAns) => p.evaluate(([html]) => { const d = document.getElementById('a').contentDocument; d.querySelector('.ax')?.remove(); d.getElementById('player-buzz-area').style.display = 'none'; const x = d.createElement('div'); x.className = 'ax'; x.innerHTML = html; d.getElementById('player-buzz-area').after(x); }, [html]);
      const keys = (l, w) => `<div class="ax-k${w ? ' w' : ''}">${l.map(x => `<button>${x}</button>`).join('')}</div>`;
      await put(`<div class="ax-sq">${SQ([], 3, 0)}</div>${keys(['冨', '富', '宮', '高'])}`); await shot('a', 'player-1');
      await put(`<div class="ax-sq">${SQ(['富'], 3, 1)}</div>${keys(['土', '氏', '士', '王'])}`); await shot('a', 'player-2');
      await put(keys(['北岳', '富士山', '阿蘇山', '槍ヶ岳'], true)); await shot('a', 'player-4');
      await shot('z', 'other-now');
    }
    if (H.includes('m')) {
      await shot('m', 'monitor-now'); await css('m', CSS.m);
      const put = (html) => p.evaluate((html) => { const d = document.getElementById('m').contentDocument; d.querySelector('.ax-m')?.remove(); const x = d.createElement('div'); x.className = 'ax-m'; x.innerHTML = html; d.getElementById('viewer-content').appendChild(x); const q = d.querySelector('#viewer-main-text .q-area'); if (q) { q.style.minHeight = '44cqh'; d.getElementById('viewer-main-text').style.justifyContent = 'flex-start'; q.style.marginTop = '5cqh'; } }, html);
      await put(SQ(['富', '士'], 3, 2)); await shot('m', 'monitor-1'); await put(SQ(['●', '●'], 3, 2)); await shot('m', 'monitor-2');
    }
    if (H.includes('h')) {
      await shot('', 'host-now'); await css('', CSS.h);
      await p.evaluate((sq) => { document.getElementById('console-card-correct').insertAdjacentHTML('afterend', `<div class="ax-h">${sq}</div>`); const j = document.querySelector('.hc-judge-ans'); if (j) j.textContent = '富士'; document.querySelector('.hc-judge-btns').style.display = 'none'; }, SQ(['富', '士'], 3, 2)); await shot('', 'host-1');
    }
    await p.context().close();
  };
  const make = async (W, H, tag) => {
    const p = await open(b, W, H); const shot = (n) => p.screenshot({ path: `${OUT}/axp-${tag}-${n}.png` });
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
    await p.click('#select-type-view .type-select-card[data-type="free"]'); await p.waitForTimeout(900); await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(400);
    const phone = W < 768;
    if (phone) { await p.click('#cs-screen .cs-new'); await p.waitForTimeout(500); await p.fill('#cs-screen .cs-q', ORAL.q); await p.fill('#cs-screen .cs-a', '富士山'); }
    else { await p.evaluate(([q]) => { const set = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } }; set('question-text', q); set('creator-text-answer', '富士山'); }, [ORAL.q]); }
    await p.waitForTimeout(400); await shot('make-now');
    await p.addStyleTag({ content: CSS.c });
    const rows = [['富', '冨', '宮', '高'], ['士', '土', '氏', '王'], ['山', '岳', '川', '出']].map((r, i) => `<div><span>${i + 1}字目</span>${r.map((x, k) => `<b class="${k ? '' : 'ok'}">${x}</b>`).join('')}</div>`).join('');
    const at = await p.evaluate(([phone, rows]) => { const a = document.querySelector(phone ? '#cs-screen .cs-aline' : '#creator-text-answer'); const x = document.createElement('div'); x.className = 'ax-c'; x.innerHTML = `<div class="ax-hd" style="display:flex">候補<em>作り直す</em></div>${rows}`; let h = a; if (!phone) { const wide = document.getElementById('question-text').closest('div').getBoundingClientRect(); while (h.parentElement && h.parentElement.getBoundingClientRect().width < wide.width + 2 && !h.parentElement.contains(document.getElementById('question-text'))) h = h.parentElement; } h.after(x); return h.outerHTML.slice(0, 200); }, [phone, rows]); console.log(tag, at);
    await p.waitForTimeout(200); await shot('make-1');
    if (phone) { await p.evaluate(() => { window.App.CreatorScript.pageOpen = false; }); await p.click('#cs-screen .cs-eback'); await p.waitForTimeout(500); await p.evaluate(() => { const g = [...document.querySelectorAll('.qd-ov .qd-ok')][0]; g?.click(); document.querySelector('#cs-screen .cs-dialbtn')?.click(); }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.cs-fab[data-sheet="rules"]')?.click()); await p.waitForTimeout(900); }
    else { await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'ルール')?.click()); await p.waitForTimeout(700); await p.evaluate(() => [...document.querySelectorAll('button, summary, [role=button]')].find(x => x.offsetParent && x.textContent.trim() === '解答')?.click()); await p.waitForTimeout(500); }
    const by = () => p.evaluate(() => { const t = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === '口頭')[0]; if (!t) return 'なし'; t.scrollIntoView({ block: 'center' }); return t.parentElement.outerHTML.slice(0, 700); });
    console.log(tag, await by()); await p.waitForTimeout(300); await shot('rule-now');
    await p.evaluate(() => { const t = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === '口頭')[0]; if (!t) return; const box = t.parentElement, off = [...box.children].find(x => x.textContent.trim() === '手書き'); ['文字', '4択'].forEach((n, i) => { const c = off.cloneNode(true); const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let k; while ((k = w.nextNode())) if (k.textContent.trim()) { k.textContent = n; break; } if (!i) c.className = t.className; box.appendChild(c); }); t.className = off.className; if (getComputedStyle(box).display === 'grid') box.style.gridTemplateColumns = 'repeat(4,minmax(0,1fr))'; });
    await p.waitForTimeout(200); await shot('rule-1'); await p.context().close();
  };
  const go = async (f, n) => { try { await f(); } catch (e) { console.log('ERR', n, e.message.slice(0, 300)); } };
  await Promise.all([go(() => live('amh', 390, 844, 390, 844, 'sp'), 'live sp'), go(() => live('ah', 1280, 800, 1280, 800, 'pc'), 'live pc'), go(() => live('a', 900, 700, 844, 390, 'ls'), 'live ls'), go(() => make(390, 844, 'sp'), 'make sp'), go(() => make(1280, 800, 'pc'), 'make pc')]);
  await b.close();
})();
