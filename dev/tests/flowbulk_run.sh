node dev/tests/list_tools.js 2>&1 | tail -30
for i in 1 2 3; do node dev/tests/flow_corners.js 2>&1 | grep -v "^[24]択"; done
git stash -q 2>/dev/null; git checkout -q origin/dev -- . 2>/dev/null
cat > /tmp/say.js <<'J'
const { chromium } = require(process.cwd() + '/node_modules/playwright');
(async () => { const b = await chromium.launch(); for (const mob of [true, false]) { const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
 await ctx.addInitScript({ path: process.cwd() + '/dev/fakefb.js' }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
 const p = await ctx.newPage(); await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(800);
 console.log('いまの多答', JSON.stringify(await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); App.State.currentShowId = 'S'; App.PanelBoard.start(App.Creator, 'many'); await w(500); const C = App.Creator; const t = document.createElement('textarea'); C.renderBulkPanel(); const a = document.getElementById('creator-bulk-input'); a.value = '果物を挙げて\nりんご\nみかん\nぶどう'; C.runBulkAdd(); await w(300); const q = App.Data.createdQuestions[0]; const fam = App.SetMerge.currentFamily(); C.edit(0); await w(500); return { q, fam, fmt: App.CreatorMobile.formatLabel(), form: App.PanelBoard.active, say: App.PanelBoard.sayQ, list: C._readFormDataForPreview() }; })).slice(0, 1500)); await p.screenshot({ path: `dev/tests/out/flowbulk/many-${mob}.png` }); } await b.close(); })();
J
node /tmp/say.js
