// 確認用: 並べ替えの部分点（合った数×点／◯個以上で点）— 計算・判定・ルールの欄
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const q = { type: 'sort', q: '古い順に', c: ['平安', '縄文', '江戸', '鎌倉'], correct: [1, 0, 3, 2] }; // 正解 BADC
  const calc = await p.evaluate((q) => {
    const RE = window.App.RuleEngine;
    const a = RE.sortPartial({ sortPartial: 'per', sortPartPts: 2 }, q, 'BACD');
    const b = RE.sortPartial({ sortPartial: 'min', sortPartMin: 3, sortPartMinPts: 5 }, q, 'BACD');
    const c = RE.sortPartial({ sortPartial: 'min', sortPartMin: 2, sortPartMinPts: 5 }, q, 'BACD');
    return `per ${a.hits}/${a.pts} min3 ${b.pts} min2 ${c.pts}`;
  }, q);
  const judged = await p.evaluate(async (q) => {
    window.open = () => null; window.App.State.currentShowId = 'S';
    const conf = { mode: 'normal', sortPartial: 'per', sortPartPts: 1 };
    window.App.Studio.quickStart({ title: 'T', config: conf, questions: [q] });
    await new Promise(r => setTimeout(r, 1200));
    const room = window.App.State.currentRoomId;
    Object.assign(window.App.Data.currentConfig, conf);
    window.App.State.currentQIndex = 0;
    const r = window.App.Data.studioQuestions[0].correct; // 始める時に選択肢は混ぜられる
    const two = r[0] + r[1] + r[3] + r[2];                   // 2つ合う
    const none = r[1] + r[0] + r[3] + r[2];                  // 0
    window.__fakeDb.ref(`rooms/${room}/players`).set({ a: { name: '赤井', periodScore: 0, lastAnswer: r, answerTime: Date.now() }, b: { name: '青木', periodScore: 0, lastAnswer: two, answerTime: Date.now() }, c: { name: '黄田', periodScore: 0, lastAnswer: none, answerTime: Date.now() } });
    await new Promise(r => setTimeout(r, 300));
    window.App.Studio.judgeSimultaneous();
    await new Promise(r => setTimeout(r, 500));
    const pl = window.__fakeDb._get(`rooms/${room}/players`);
    return ['a', 'b', 'c'].map(k => `${pl[k].name}:${pl[k].lastResult}/${pl[k].periodScore}/${pl[k].partialHits || 0}`).join(' ');
  }, q);
  console.log(`${calc} | ${judged}`);
  // ルールの欄
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = "S"; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector("#select-type-view .type-select-card[data-type=\"sort\"]").click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector("#ps-overlay .ps-go")?.click()); await p.waitForTimeout(800);
  await p.evaluate(() => { Object.assign(window.App.Data.currentConfig, { mode: "normal", sortPartial: "min" }); window.App.Creator.toggleInlinePanel("rules"); }); await p.waitForTimeout(400);
  await p.evaluate(() => { document.querySelectorAll("[id^=creator-rules-sub-]").forEach(e => e.classList.add("hidden")); document.getElementById("creator-rules-sub-correct").classList.remove("hidden"); window.App.RulePanel.renderCorrect(document.getElementById("creator-inline-correct")); window.App.RulePanel.fold("correct", true); }); await p.waitForTimeout(300);
  const el = await p.$("#creator-inline-correct"); await el.screenshot({ path: `${OUT}/sort-partial.png` });
  console.log("panel", await p.evaluate(() => ["部分点", "個合えば"].map(w => document.getElementById("creator-inline-correct").innerText.includes(w)).join(",")));
  await b.close();
})();
