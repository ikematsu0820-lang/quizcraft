// 確認用: 待合室の「参加者 ◯人」— 入った人数が出て、「番組を開始」の後も 0人 に戻らないか
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  if (process.env.LOADER) await p.addInitScript(() => { window.__loader = 1; });
  if (process.env.REUSE) await p.addInitScript(() => { window.__reuse = 1; });
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; if (window.__reuse) { window.App.State.reuseRoomId = 'TEST-1234'; ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/TEST-1234/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true })); } if (window.__loader) { window.__fakeDb.ref('saved_sets/S/a').set({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); window.App.Studio.startRoom(false); setTimeout(() => window.App.Studio.loadSelection('set:a'), 600); } else window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
  await p.waitForTimeout(1200);
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  await p.evaluate((room) => { ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true })); }, room);
  await p.waitForTimeout(1500);
  const cnt = () => p.evaluate(() => `${document.querySelector('#host-lobby .hl-count')?.textContent ?? '-'} / header ${document.getElementById('studio-player-count-display')?.textContent}`);
  console.log('before start:', await cnt(), '| main:', await p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim()));
  await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(1500);
  console.log('after start:', await cnt(), '| main:', await p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim()));
  await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(1500);
  console.log('after 2nd:', await cnt());
  await b.close();
})();
