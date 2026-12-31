// 確認用: PCのトップで部屋コードを入れて「モニターに映す」（monitor_pair.js open — 2026-12-31 持ち主）
//   部屋がある → その部屋のモニター ／ ない → お知らせだけ ／ 空 → 番号の画面 ／ スマホには出さない
//   番号の方: 閉じているモニターは「開いていません」・待合室は「未接続」、開き直した時は最近の部屋だけ映す
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const PC = { viewport: { width: 1280, height: 800 } };
  const SP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const room = (title) => ({ host: 'local', status: { step: 'standby', qIndex: 0 }, config: { mode: 'normal', periodTitle: title }, questions: [{ type: 'choice', q: 'Q', c: ['A', 'B'], correct: [0] }] });
  const open = async (url, opt, seed, mon) => {
    const ctx = await b.newContext(opt);
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.addInitScript(([seed, mon]) => {
      if (mon) try { localStorage.setItem('qc_mon_pair', mon); } catch (e) { /* noop */ }
      Object.entries(seed || {}).forEach(([k, v]) => window.__fakeDb.ref(k).set(v));
    }, [seed, mon]);
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1200);
    return p;
  };
  const toast = (p) => p.evaluate(() => [...document.querySelectorAll('.toast-msg')].map(e => e.textContent).pop() || '-');
  const top = async () => {
    const p = await open(APP, PC, { 'rooms/AAA234': room('年末クイズ') });
    await p.screenshot({ path: `${OUT}/monitor-code-top.png` });
    await p.fill('#room-id-input', 'zzz999'); await p.click('#qs-mon-btn'); await p.waitForTimeout(400);
    const none = await toast(p);
    await p.fill('#room-id-input', 'aaa234'); await p.click('#qs-mon-btn'); await p.waitForTimeout(1800);
    const on = await p.evaluate(() => `${window.App.Viewer.roomId} ${(document.getElementById('viewer-main-text')?.textContent || '').includes('年末クイズ') ? '題名あり' : '題名なし'}`);
    await p.screenshot({ path: `${OUT}/monitor-code-on.png` });
    return `ない部屋=${none} ある部屋=${on}`;
  };
  const empty = async () => {
    const p = await open(APP, PC);
    await p.click('#qs-mon-btn'); await p.waitForTimeout(1500);
    const s = await p.evaluate(() => /^\d{4}$/.test(document.querySelector('#mon-pair .mp-num')?.textContent || ''));
    return `空=${s ? '番号の画面' : '-'}`;
  };
  const phone = async () => {
    const p = await open(APP, SP);
    await p.screenshot({ path: `${OUT}/monitor-code-sp.png` });
    return `スマホ=${await p.isVisible('#qs-mon-btn') ? '出る' : '出ない'}/${await p.isVisible('.qs-mon') ? '下の入口あり' : '下の入口なし'}`;
  };
  const reopen = async (hours) => {
    const p = await open(APP + '?monitor=1', PC, {
      'rooms/OLD234': room('前回'),
      'rooms/MON-4821': { host: 'local', status: { step: 'pair', on: false }, players: { hx: { uid: 'x', name: 'OLD234', answerPressAt: Date.now() - hours * 3600e3 } } },
    }, '4821');
    await p.waitForTimeout(800);
    await p.mouse.move(300, 300); await p.mouse.move(320, 320); await p.waitForTimeout(400);
    const s = await p.evaluate(() => [window.App.MonitorPair._room || '番号', document.querySelector('#mon-no.on')?.textContent || '-', window.__fakeDb._get('rooms/MON-4821/status/on')].join('/'));
    if (hours < 6) { await p.screenshot({ path: `${OUT}/monitor-code-no.png` }); return `${hours}時間前=${s}`; }
    // 同じ部屋を入れ直しても映る
    await p.evaluate(() => window.__fakeDb.ref('rooms/MON-4821/players/hx').update({ name: 'OLD234', answerPressAt: Date.now() }));
    await p.waitForTimeout(500);
    return `${hours}時間前=${s} 入れ直し=${await p.evaluate(() => window.App.MonitorPair._room)}`;
  };
  const host = async () => {
    const p = await open(APP, SP, { 'rooms/MON-4821': { host: 'mon', status: { step: 'pair', on: false } } });
    await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
    await p.waitForTimeout(1800);
    const ask = async () => {
      await p.evaluate(() => { void window.App.MonitorPair.ask(); });
      await p.waitForSelector('.qd-box input'); await p.fill('.qd-box input', '4821'); await p.click('.qd-ok'); await p.waitForTimeout(500);
      return `${await toast(p)}（${await p.textContent('.hl-mon-v')}）`;
    };
    const on = (v) => p.evaluate((v) => window.__fakeDb.ref('rooms/MON-4821/status/on').set(v), v);
    const off = await ask();
    await on(true); const ok = await ask();
    await on(false); await p.waitForTimeout(300);
    const later = await p.textContent('.hl-mon-v');
    await p.screenshot({ path: `${OUT}/monitor-code-lobby.png` });
    return `閉じている=${off} 開いている=${ok} あとで閉じた=${later}`;
  };
  const r = await Promise.all([top(), empty(), phone(), reopen(1), reopen(48), host()]);
  console.log(r.join(' | '));
  await b.close();
})();
