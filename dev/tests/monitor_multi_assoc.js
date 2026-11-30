// 確認用: モニターの多答（問題文の枠の位置・空き枠・答えた人の名前）と連想（正解の帯とヒント）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript({ path: FAKEFB });
  const m = await ctx.newPage();
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const shots = [
    ['multi-open', { type: 'multi_oral', q: '東北地方の県をすべて答えてください', c: ['青森', '岩手', '宮城', '秋田', '山形', '福島'], correct: ['青森', '岩手', '宮城', '秋田', '山形', '福島'] }, { step: 'answering', revealedMulti: { 0: true, 3: true }, multiBy: { 0: 'たろう', 3: 'はなこ' } }],
    ['multi-answer', null, { step: 'reveal_correct', revealedMulti: { 0: true, 3: true }, multiBy: { 0: 'たろう', 3: 'はなこ' } }],
    ['assoc-answer', { type: 'assoc_oral', q: 'ヒントから連想されるものは？', c: ['3776', '静岡', '山梨', '世界遺産'], correct: ['富士山'] }, { step: 'reveal_correct', correct: '富士山', revealedMulti: { 0: true, 1: true } }],
  ];
  let q0 = null;
  for (const [tag, q, st] of shots) {
    if (q) q0 = q;
    await m.evaluate(([q, st]) => {
      const d = {}; window.App.Themes.apply(d, 'classic'); q.design = d;
      const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
      V.config = { mode: 'turn' }; V.questions = [q];
      V.render({ step: 'standby', qIndex: 0 });
      V.render(Object.assign({ qIndex: 0 }, st));
      window.App.Themes.applyToElement(document.getElementById('viewer-main-view'), d);
    }, [q0, st]);
    await m.waitForTimeout(900);
    await m.screenshot({ path: `${OUT}/mon-${tag}.png` });
    if (tag === 'assoc-answer') console.log(await m.evaluate(() => { const mt = document.getElementById('viewer-main-text'); const ca = mt.querySelector('.c-area'); const cs = getComputedStyle(mt), cc = getComputedStyle(ca); return `mt pad-b=${cs.paddingBottom} h=${mt.clientHeight} disp=${cs.display} | ca flex=${cc.flex} h=${ca.clientHeight} minH=${cc.minHeight} overflow=${cc.overflow}`; }));
    if (tag === 'assoc-answer') console.log(await m.evaluate(() => [...document.querySelectorAll('#viewer-content [class*=rv]')].map(e => e.className + ' parent=' + (e.parentElement.id || e.parentElement.className) + ' ca-parent=' + (document.querySelector('.c-area')?.parentElement.id || document.querySelector('.c-area')?.parentElement.className) + ':' + e.innerText.replace(/\s+/g,' ').slice(0,60) + ' h=' + Math.round(e.getBoundingClientRect().height) + ' top=' + Math.round(e.getBoundingClientRect().top)).join('\n')));
    console.log(tag, await m.evaluate(() => { const qa = document.querySelector('#viewer-main-text .q-area'); const c = document.getElementById('viewer-content').getBoundingClientRect(); return qa ? `q top gap=${Math.round(qa.getBoundingClientRect().top - c.top)}` : 'no q'; }));
  }
  await b.close();
})();
