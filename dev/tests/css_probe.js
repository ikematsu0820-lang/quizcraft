const path = require('path'); const { chromium } = require(process.env.PLAYWRIGHT);
(async () => { const b = await chromium.launch(); for (const [w, h] of [[390, 844], [1440, 900]]) { const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(700);
  await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); }); await p.waitForTimeout(700);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(700);
  const c = await ctx.newCDPSession(p); await c.send('DOM.enable'); await c.send('CSS.enable'); const { root } = await c.send('DOM.getDocument'); const { nodeId } = await c.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#pbg-rows' });
  const r = await c.send('CSS.getMatchedStylesForNode', { nodeId });
  console.log(w, r.inlineStyle && r.inlineStyle.cssText); for (const m of r.matchedCSSRules) { const t = m.rule.style.cssProperties.filter(x => /^(text-align|height|min-height|border|padding|background)$/.test(x.name) && !x.disabled).map(x => `${x.name}:${x.value}`).join('; '); if (t) console.log('  ', m.rule.selectorList.text.replace(/\s+/g, ' ').slice(0, 160), '{', t, '}'); }
  await ctx.close(); } await b.close(); })();
