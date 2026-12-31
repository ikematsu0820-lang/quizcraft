// 確認用: 同じアカウントなら番号なしで部屋を映す（monitor_pair.js listenOwn・fromOwn — 2027-01-01 持ち主「番号なしも作る」）
//   待っている時は、開いている部屋のいちばん新しい方 ／ 映している時は、同じ端末の次の部屋へ。別の端末の部屋には替えない
//   終わった部屋・スマホのみは映さない ／ 部屋を閉じたら待つ画面へ ／ 司会は部屋を知らせ、映しているモニターがあれば「接続中」
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const PC = { viewport: { width: 1280, height: 720 } };
  const SP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const room = (st) => ({ host: 'local', status: { step: 'standby', qIndex: 0, ...st }, config: { mode: 'normal', periodTitle: '年末クイズ' }, questions: [{ type: 'choice', q: 'Q', c: ['A', 'B'], correct: [0] }] });
  const ROOMS = { 'rooms/AAA234': room(), 'rooms/BBB234': room(), 'rooms/CCC234': room({ step: 'host_ended' }), 'rooms/DDD234': room({ playMode: 'phone', playerMonitor: true }) };
  const open = async (url, opt, seed) => {
    const ctx = await b.newContext(opt);
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.addInitScript((seed) => { Object.entries({ '.info/connected': true, ...seed }).forEach(([k, v]) => window.__fakeDb.ref(k).set(v)); }, seed);
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1000);
    return p;
  };
  const OPEN = 'rooms/MON-local/status/open';
  const put = async (p, at, v) => { await p.evaluate(([at, v]) => window.__fakeDb.ref(at).set(v), [at, v]); await p.waitForTimeout(250); };
  // 今の画面: 部屋コードか「番号」（箱が出ているかも見る）
  const now = (p) => p.evaluate(() => {
    const box = document.getElementById('mon-pair'), wait = !box.classList.contains('hidden');
    const M = window.App.MonitorPair;
    return wait !== !M._room ? 'ずれ' : M._room || (/^\d{4}$/.test(box.querySelector('.mp-num').textContent) ? '番号' : '空');
  });
  const mon = (seed) => open(APP + '?monitor=1', PC, { ...ROOMS, ...seed });
  const entry = (r, at, d) => ({ room: r, at, d });

  // 先にモニター → あとから部屋 → 同じ端末の次の部屋 → 別の端末の部屋（替えない）→ 閉じる → 残っている部屋
  const flow = async () => {
    const p = await mon();
    const o = [await now(p)];
    await put(p, `${OPEN}/p1`, entry('AAA234', 1000, 'x')); o.push(await now(p));
    await put(p, `${OPEN}/p2`, entry('BBB234', 2000, 'y')); o.push('別の端末 ' + await now(p));
    await put(p, `${OPEN}/p1`, null); o.push('電波切れ ' + await now(p));
    await put(p, `${OPEN}/p1`, entry('AAA234', 1000, 'x'));
    const said = () => p.evaluate(() => ['AAA234', 'BBB234'].map(r => Object.keys(window.__fakeDb._get(`rooms/MV-${r}/players`) || {}).length).join('/'));
    const s1 = await said();
    await p.evaluate(() => { window.App.MonitorPair.END_MS = 600; });
    await put(p, 'rooms/AAA234/status/step', 'host_ended');
    o.push('閉じた直後 ' + await now(p));
    await p.waitForTimeout(800); o.push('そのあと ' + await now(p));
    await put(p, 'rooms/BBB234/status/step', 'host_ended'); await p.waitForTimeout(800); o.push('全部閉じた ' + await now(p));
    await p.screenshot({ path: `${OUT}/monitor-auto-wait.png` });
    return `流れ: ${o.join(' → ')} 印=${s1} 閉じたあと=${await said()}`;
  };
  // 開いた時: 2つあれば新しい方 ／ 終わった部屋・スマホのみは出さない
  const first = async () => {
    const both = await mon({ [`${OPEN}/p1`]: entry('AAA234', 1000, 'x'), [`${OPEN}/p2`]: entry('BBB234', 2000, 'y') });
    const old = await mon({ [`${OPEN}/p1`]: entry('CCC234', 2000, 'x') });
    const mix = await mon({ [`${OPEN}/p1`]: entry('AAA234', 1000, 'x'), [`${OPEN}/p2`]: entry('CCC234', 2000, 'y') });
    return `開いた時: 2つ=${await now(both)} 終わった部屋=${await now(old)} 終わった部屋と前の部屋=${await now(mix)}`;
  };
  // スマホのみ ⇄ モニターあり ／ 端末が落ちて、別の印で開き直した
  const phone = async () => {
    const p = await mon({ [`${OPEN}/p1`]: entry('DDD234', 1000, 'x') });
    const o = [await now(p)];
    await put(p, 'rooms/DDD234/status', { step: 'standby', qIndex: 0 }); o.push('モニターあり ' + await now(p));
    await put(p, 'rooms/DDD234/status', { step: 'standby', qIndex: 0, playMode: 'phone', playerMonitor: true }); o.push('スマホのみ ' + await now(p));
    await put(p, 'rooms/DDD234/status', { step: 'standby', qIndex: 0 }); o.push('戻す ' + await now(p));
    await put(p, OPEN, null); await put(p, `${OPEN}/p9`, entry('AAA234', 3000, 'z')); o.push('落ちて別の端末 ' + await now(p));
    return `スマホのみ: ${o.join(' → ')}`;
  };
  // 番号でつないだほかの人の部屋は、自分のアカウントの部屋に替えない。同じ端末の番号の部屋なら替える
  const num = async () => {
    const p = await mon();
    const code = await p.evaluate(() => window.App.MonitorPair._code);
    await put(p, `rooms/MON-${code}/players/hx`, { uid: 'x', name: 'AAA234', answerPressAt: Date.now() });
    await put(p, `${OPEN}/p1`, entry('BBB234', Date.now() + 1000, 'y'));
    const a = await now(p);
    await put(p, `rooms/MON-${code}/players/hx`, { uid: 'x', name: 'DDD234', answerPressAt: Date.now() + 2000 }); // 番号でも、スマホのみは映さない
    return `番号: ${a} スマホのみの部屋=${await now(p)}`;
  };
  // 司会: 部屋を知らせる・映しているモニターがあれば「接続中」・リハーサルは知らせない
  const host = async () => {
    const p = await open(APP, SP);
    const v = () => p.textContent('#host-lobby .hl-mon em');
    await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
    await p.waitForTimeout(1500);
    const e = await p.evaluate((o) => { const r = Object.values(window.__fakeDb._get(o) || {}); return `${r.length} ${r[0] && r[0].room === window.App.State.currentRoomId} ${typeof (r[0] || {}).at}`; }, OPEN);
    const o = [await v()];
    const code = await p.evaluate(() => window.App.State.currentRoomId);
    await put(p, 'rooms/MV-ZZZ999/players', { m1: { uid: 'x', name: 'off' } }); o.push('ほかの部屋 ' + await v());
    await put(p, `rooms/MV-${code}/players`, { m2: { uid: 'x', name: 'off' } }); o.push('この部屋 ' + await v());
    await put(p, `rooms/MV-${code}/players`, null); o.push('閉じた ' + await v());
    const t = await p.evaluate((o) => { window.App.MonitorPair.follow('TEST-1234'); return Object.values(window.__fakeDb._get(o))[0].room !== 'TEST-1234'; }, OPEN);
    return `司会: 知らせ=${e} ${o.join(' → ')} リハーサル=${t ? '知らせない' : '知らせる'}`;
  };
  const r = await Promise.all([flow(), first(), phone(), num(), host()]);
  console.log(r.join(' | '));
  await b.close();
})();
