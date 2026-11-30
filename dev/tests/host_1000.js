// 確認用: 幅1000px前後の司会者の画面（多答・順番）— 判定パネルが正解のタイルに重ならないか、下のボタンの周りが押せるか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: Number(process.env.W || 1000), height: 760 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '多答', config: { mode: 'turn' }, questions: [{ type: 'multi_oral', q: '東北地方の県をすべて', c: ['青森', '岩手', '宮城', '秋田', '山形', '福島'], correct: ['青森', '岩手', '宮城', '秋田', '山形', '福島'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { ['テスト太郎', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true, joinedAt: i })); }, room);
  await h.waitForTimeout(800);
  // 「順番を確定する」をマウスで押す（見た目の位置をクリック）
  await h.waitForTimeout(700);
  const btn = await h.evaluateHandle(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && /順番を確定/.test(x.textContent)));
  const bb = await btn.boundingBox();
  console.log('confirm btn y', Math.round(bb.y), 'h', Math.round(bb.height), 'top elem at center:', await h.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.className || e.tagName).toString().slice(0, 40) + ' / ' + (e.textContent || '').trim().slice(0, 12) : 'none'; }, [bb.x + bb.width / 2, bb.y + bb.height / 2]));
  await h.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await h.waitForTimeout(400);
  console.log('confirmed:', await h.evaluate(() => window.App.Studio.isTurnOrderConfirmed));
  for (let i = 0; i < 3; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(600); }
  await h.screenshot({ path: `${OUT}/host-${process.env.W || 1000}-multi.png` });
  console.log('overlap:', await h.evaluate(() => { const j = document.getElementById('hc-judge'); const tiles = [...document.querySelectorAll('.multi-ans-item')]; if (!j || j.classList.contains('hidden')) return 'judge hidden'; const jr = j.getBoundingClientRect(); const hit = tiles.filter(t => { const r = t.getBoundingClientRect(); return r.bottom > jr.top && r.top < jr.bottom && r.right > jr.left && r.left < jr.right; }); return `judge ${Math.round(jr.top)}-${Math.round(jr.bottom)}, tiles overlapped=${hit.length}/${tiles.length}`; }));
  await b.close();
})();
