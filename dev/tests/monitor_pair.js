// 確認用: 会場のPCのモニターを番号でつなぐ（monitor_pair.js — 2026-12-26 持ち主と決めた 案B）
//   PC: ?monitor=1 で4けたの番号を出して待つ → 司会が書いた部屋のモニターに変わる → 部屋が替わったら同じ画面のままついていく
//   司会: つないだことのある番号（qc_mon_links）へ、新しい部屋を作るたびに部屋コードを書く・待合室の「モニター」の行に番号
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (url, opt) => {
    const ctx = await b.newContext(opt);
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1200);
    return p;
  };
  const set = (p, at, v) => p.evaluate(([at, v]) => window.__fakeDb.ref(at).set(v), [at, v]);
  const room = (title) => ({ host: 'local', status: { step: 'standby', qIndex: 0 }, config: { mode: 'normal', periodTitle: title }, questions: [{ type: 'choice', q: 'Q', c: ['A', 'B'], correct: [0] }], players: {} });

  // ---- PC（モニター）
  const m = await open(APP + '?monitor=1', { viewport: { width: 1280, height: 720 } });
  const num = await m.evaluate(() => document.querySelector('#mon-pair .mp-num')?.textContent || '');
  const made = await m.evaluate((n) => !!window.__fakeDb._get(`rooms/MON-${n}/status`), num);
  await m.screenshot({ path: `${OUT}/monitor-pair-wait.png` });
  await set(m, 'rooms/AAA234', room('一回戦'));
  await set(m, `rooms/MON-${num}/players/hx`, { uid: 'x', name: 'AAA234' });
  await m.waitForTimeout(1500);
  const r1 = await m.evaluate(() => [document.getElementById('mon-pair').classList.contains('hidden') ? '隠れた' : '出たまま', window.App.Viewer.roomId, (document.getElementById('viewer-main-text')?.textContent || '').includes('一回戦') ? '題名あり' : '題名なし']);
  await m.screenshot({ path: `${OUT}/monitor-pair-room1.png` });
  await set(m, 'rooms/BBB234', room('二回戦'));
  await set(m, `rooms/MON-${num}/players/hx/name`, 'BBB234');
  await m.waitForTimeout(1500);
  const r2 = await m.evaluate(() => [window.App.Viewer.roomId, (document.getElementById('viewer-main-text')?.textContent || '').includes('二回戦') ? '題名あり' : '題名なし', window.App.Viewer._subs.length]);
  await m.screenshot({ path: `${OUT}/monitor-pair-room2.png` });
  const pcLine = (`PC: 番号=${/^\d{4}$/.test(num)} 部屋=${made} | つないだ後: ${r1.join(' ')} | 替えた後: ${r2[0]} ${r2[1]} 受け取り口=${r2[2]}`);

  // ---- 司会（スマホ）
  const h = await open(APP, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await set(h, 'rooms/MON-4821', { host: 'mon', status: { step: 'pair', on: true } });
  await h.evaluate(() => { localStorage.setItem('qc_mon_links', JSON.stringify(['4821'])); window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '名言クイズ', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['言った', '言ってない'], correct: [0] }] }); });
  await h.waitForTimeout(1800);
  await h.evaluate(() => window.__fakeDb.ref(`rooms/MV-${window.App.State.currentRoomId}/players/m1`).set({ uid: 'mon', name: 'off' })); await h.waitForTimeout(200);
  const hr = await h.evaluate(() => [window.__fakeDb._get('rooms/MON-4821/players/hlocal/name') === window.App.State.currentRoomId, document.querySelector('#host-lobby .hl-mon em')?.textContent || '-']);
  await h.evaluate(() => document.querySelector('#host-lobby .hl-mon')?.scrollIntoView({ block: 'center' }));
  await h.screenshot({ path: `${OUT}/monitor-pair-lobby.png` });
  console.log(`${pcLine} . 司会: ついていく=${hr[0]} 行=${hr[1]}`);
  await b.close();
})();
