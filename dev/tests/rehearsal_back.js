// 確認用: 保存したセットからリハーサルをして「終える」を押すと、そのセットの作る画面へ戻る
//   （2026-12-29 持ち主「セットからリハしたら、その内容を踏まえて修正したいので、そのセット内に戻るように」— 前はメニューへ戻っていた）
//   作る画面の ‹ は「保存したセット」（セットのフォルダの中）へ。セット以外から始めたリハーサルは今まで通りメニューへ
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  window.App.State.currentShowId = 'S';
  const qs = [];
  for (let i = 0; i < 3; i++) qs.push({ type: 'choice', q: `Q${i + 1} どっち`, c: ['出前', 'コンビニ'], correct: [1] });
  const set = { title: '年末の2択', folder: '年末', createdAt: Date.now(), config: { mode: 'normal' }, questions: qs };
  window.__fakeDb.ref('saved_sets/S/k0').set(set);
  window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
  localStorage.setItem('qc_meta_bf1_S', '1');
};
const views = (p) => p.evaluate(() => [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id).join());
const endTest = async (p) => {
  await p.evaluate(() => document.querySelector('#test-nav .tn-end').click()); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(1500);
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = []; let ok = true;
  const check = (cond, msg) => { if (!cond) { ok = false; out.push('NG ' + msg); } };
  for (const [w, h, mob] of [[1280, 800, false], [390, 844, true]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(seed);
    // 保存したセット → 行 → リハーサル（人数は1人）
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
    await p.evaluate(() => { window.App.Dashboard._folder = '年末'; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(400);
    await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
    await p.evaluate(() => { window.App.Dialog.number = async () => 1; });
    await Promise.all([
      p.waitForURL(/testHost=/, { timeout: 10000 }),
      p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /リハーサル/.test(x.textContent)).click()),
    ]);
    const u = new URL(p.url());
    check(u.searchParams.get('set') === 'k0', `${w}: リハーサルの URL にセットが無い ${u.search}`);
    await p.waitForTimeout(1000);
    // 開き直した画面（試験のデータベースは空に戻るので、セットを入れ直す）
    await p.evaluate(seed);
    const msg = await (async () => {
      await p.evaluate(() => document.querySelector('#test-nav .tn-end').click()); await p.waitForTimeout(500);
      return p.evaluate(() => (document.querySelector('.qd-ov .qd-title, .qd-ov .qd-msg') || {}).textContent || '');
    })();
    await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({
      key: window.App.State.editingSetId,
      title: window.App.Creator.editingTitle,
      back: (document.getElementById('creator-back-btn') || {}).textContent,
      search: window.location.search,
      nav: !!document.getElementById('test-nav'),
    }));
    const v = await views(p);
    check(/creator-view/.test(v), `${w}: 終えた後の画面 ${v}`);
    check(r.key === 'k0' && r.title === '年末の2択', `${w}: 開いたセット ${r.key} ${r.title}`);
    check(r.back === '保存したセット', `${w}: ‹ の名前 ${r.back}`);
    check(r.search === '', `${w}: URL が残る ${r.search}`);
    check(!r.nav, `${w}: リハーサルの帯が残る`);
    if (mob) await p.waitForSelector('#cs-screen .cs-card', { timeout: 5000 }).catch(() => check(false, `${w}: 問題の一覧が出ない`));
    await p.screenshot({ path: path.join(__dirname, 'out', `rehearsal-back-${w}.png`) }).catch(() => {});
    // ‹ で「保存したセット」の、そのセットのフォルダへ
    await p.evaluate(() => document.getElementById('creator-back-btn').click()); await p.waitForTimeout(1200);
    const after = await p.evaluate(() => ({ v: [...document.querySelectorAll('.view:not(.hidden)')].map(x => x.id).join(), h: (document.querySelector('#saved-items-view .view-header h3') || {}).textContent }));
    check(/saved-items-view/.test(after.v) && after.h === '年末', `${w}: ‹ の後 ${after.v} ${after.h}`);
    out.push(`${w}: 確認=${msg.trim()} 終えた後=作る画面 ‹=${after.h}`);
    await ctx.close();
  }
  // セット以外（URL に set が無い）から始めたリハーサルは、今まで通りメニューへ
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP + '?testHost=TEST-1234&tp=1&sid=S'); await p.waitForTimeout(1200);
    await endTest(p);
    const v = await views(p);
    check(/host-main-menu-view|host-dashboard-view/.test(v), `セット以外: 終えた後 ${v}`);
    out.push('セット以外=メニュー');
    await ctx.close();
  }
  // 試験のデータベースにセットが無い（読めない）時もメニューへ
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP + '?testHost=TEST-1235&tp=1&sid=S&set=nai'); await p.waitForTimeout(1200);
    await endTest(p);
    const v = await views(p);
    check(/host-main-menu-view|host-dashboard-view/.test(v), `読めない: 終えた後 ${v}`);
    out.push('読めない=メニュー');
    await ctx.close();
  }
  console.log(out.join(' | '));
  console.log(ok ? 'rehearsal back ok' : 'rehearsal back NG');
  await b.close();
})();
