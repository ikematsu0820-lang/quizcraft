// 確認用: 一覧で作った多答・ランキングは、パネルの「1対多」のマス目として開く・遊ぶ（2026-12-29 持ち主「一対一と一対多の2つで良い」。前は 答えを開ける → 一覧）
//   作る画面: 前の多答を開くと 1対多 のマス目（答えがマスの正解）。ランキングは順位をマスの A に（1位・2位…）
//   遊ぶ: 一覧の多答も panel・panelSay のマス目にして出す（保存してあるデータは書き換えない — 元の問題はそのまま）
//   http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [dev, vp] of [['sp', { width: 393, height: 852, isMobile: true, hasTouch: true }], ['pc', { width: 1280, height: 800 }]]) {
    const { width, height, ...rest } = vp;
    const ctx = await b.newContext({ viewport: { width, height }, ...rest });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    const tabs = () => c.evaluate(() => [...document.querySelectorAll('#pb-form-seg button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ') || 'なし');
    const data = () => c.evaluate(() => { const d = App.Creator._readFormDataForPreview(); return `panel=${d.panel ? 'あり' : 'なし'} 開ける=${d.panelSay ? 1 : 0} 正解=${(d.panels || []).map(p => p.answer).join(',')} A=${(d.panels || []).map(p => p.label).join(',')}`; });
    await c.evaluate(() => { App.State.currentShowId = 'S'; App.Creator.initWithType('multi_group'); App.Creator.renderForm('multi_oral', { type: 'multi_oral', q: '信号機の色をすべて答えて', c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] }); }); await c.waitForTimeout(700);
    out.push(`${dev} 多答: ${await tabs()} ${await data()} 問題文=${await c.evaluate(() => document.getElementById('question-text').value)}`);
    await c.screenshot({ path: `${OUT}/mp-${dev}-multi.png` });
    await c.evaluate(() => { App.Creator.initWithType('multi_group'); App.Creator.renderForm('ranking_oral', { type: 'ranking_oral', q: '人口の多い県', c: ['東京', '神奈川', '大阪'], correct: ['東京', '神奈川', '大阪'] }); }); await c.waitForTimeout(700);
    out.push(`${dev} ランキング: ${await tabs()} ${await data()}`);
    await ctx.close();
  }
  // 遊ぶ: 一覧の多答はマス目にして出す。元の問題は書き換えない
  {
    const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.addInitScript({ path: FAKEFB });
    await p.goto(APP); await p.waitForTimeout(800);
    out.push('遊ぶ: ' + await p.evaluate(() => {
      const q = { type: 'multi_oral', q: '三原色', c: ['赤', '青', '緑'], correct: ['赤', '青', '緑'] };
      const g = App.PanelBoard.asGrid(q);
      const r = App.PanelBoard.asGrid({ type: 'ranking_oral', q: '大きい県', c: ['北海道', '岩手'], correct: ['北海道', '岩手'] });
      const keep = App.PanelBoard.asGrid({ type: 'multi_oral', panel: true, panelSay: true, panels: [{ label: '', answer: 'x' }] });
      return `マス=${g.panels.length} 開ける=${g.panelSay} 元=${q.panel ? '変わった' : 'そのまま'} ランキングA=${r.panels.map(x => x.label).join(',')} パネルはそのまま=${keep.panels.length === 1}`;
    }));
    await p.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
