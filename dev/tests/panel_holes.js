// 確認用: 陣取りを3×3で作り、3枚だけ書いて保存 → 空きのマスも残り、モニター・司会者の盤面が3×3のまま（2026-12-19 持ち主の通し試し — 前は3枚が横一列になった）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  // 外の読み込みは、この中の全部のページで止める — 2つ目のページで止めておらず、外につながる GitHub だけ本物のデータベースの部品が入って落ちていた
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('#pb-style-tabs [data-style="territory"]')?.click()); await p.waitForTimeout(600);
  // 縦3×横3
  const setNum = (id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  await setNum('pbg-rows', '3'); await p.waitForTimeout(200); await setNum('pbg-cols', '3'); await p.waitForTimeout(400);
  const cells = await p.evaluate(() => document.querySelectorAll('.pbg-num .pbg-cell').length);
  for (const [k, a] of [['0', 'まぐろ'], ['4', 'さんま'], ['8', 'いわし']]) {
    await p.evaluate((k) => document.querySelector(`.pbg-num .pbg-cell[data-k="${k}"]`)?.click(), k); await p.waitForTimeout(150);
    await p.evaluate((a) => { const t = [...document.querySelectorAll('#pb-list .pb-row.pbg-sel .pb-answer')].find(x => x.offsetParent); t.value = a; t.dispatchEvent(new Event('input', { bubbles: true })); }, a); await p.waitForTimeout(150);
  }
  const read = await p.evaluate(() => window.App.PanelBoard.readPanels().map(x => x.blank ? '_' : x.answer).join(','));
  const conf = await p.evaluate(() => JSON.stringify({ flip: !!(window.App.Data.currentConfig || {}).panelFlip, rows: (window.App.Data.currentDesign || {}).gridRows, cols: (window.App.Data.currentDesign || {}).gridCols }));
  console.log(`マス ${cells} | 保存 ${read} | ${conf}`);
  // お試し: 盤面の題を入れて開く → 司会者・モニターの盤面
  await p.evaluate(() => { const t = document.getElementById('question-text'); t.value = '魚'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  const pv = await p.evaluate(() => { const q = window.App.CreatorMobile.previewQuestion(); return (q.panels || []).map(x => x.blank ? '_' : (x.answer || '·')).join(','); });
  console.log(`見本・お試しの問題 ${pv}`);
  // はさみを切っても空きは残る
  await p.evaluate(() => { window.App.Data.currentConfig.panelFlip = false; });
  console.log(`はさみなしの保存 ${await p.evaluate(() => window.App.PanelBoard.readPanels().map(x => x.blank ? '_' : x.answer).join(','))}`);
  // 前の形（空きを詰めて3枚だけ保存）のセットを本番で開く → 3×3 の盤面
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const Q = { type: 'multi_oral', q: '魚', panel: true, design: { gridRows: 3, gridCols: 3 }, panels: ['まぐろ', 'さんま', 'いわし'].map(a => ({ label: a[0], answer: a })), c: ['まぐろ', 'さんま', 'いわし'], correct: ['まぐろ', 'さんま', 'いわし'] };
  await h.evaluate((Q) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'nominate' }, questions: [Q] }); }, Q);
  await h.waitForTimeout(1200);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const room = await h.evaluate(() => App.State.currentRoomId);
  const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
  const pbs = st.pb || {};
  console.log(`前の形: パネル ${(pbs.panels || []).map(x => x.blank ? '_' : 'o').join('')} 列 ${pbs.lineCols}`);
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'nominate' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
  await m.waitForTimeout(800);
  console.log(`モニター: ${await m.evaluate(() => { const g = document.querySelector('.pbv-grid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length + '列 ' + getComputedStyle(g).gridTemplateRows.split(' ').length + '行' : 'なし'; })}`);
  await m.screenshot({ path: `${OUT}/panel-holes-monitor.png` });
  await b.close();
})();
