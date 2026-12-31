// 確認用: どの画面からも、見えている「戻る」を押していけばメニューか入口に着く（2027-01-01 持ち主「会場のモニター押したらもう戻る方法ない」）
//   ホーム画面に追加して開いたスマホには、ブラウザの戻るが無い。新しい画面・新しい開き方（?…=）を足したら STATES にも足す
//   モニター: 映している間の ‹ は触れた時だけ出て、触れただけでは抜けず、1回聞く
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const Q = [1, 2].map(n => ({ type: 'choice', q: 'Q' + n, c: ['あ', 'い'], correct: [0] }));
const room = (st) => ({ host: 'local', status: { step: 'standby', qIndex: 0, ...st }, config: { mode: 'normal', periodTitle: '年末クイズ' }, questions: Q, players: {} });
const W = (n) => (p) => p.waitForTimeout(n);
const run = (f, ms) => async (p) => { await p.evaluate(f, Q); await p.waitForTimeout(ms || 700); };
const quick = async (p) => { await p.evaluate((Q) => { App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: Q }); }, Q); await p.waitForTimeout(1600); };
const next = async (p, n) => { for (let i = 0; i < n; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main')?.click()); await p.waitForTimeout(500); } };
const join = async (p) => { await p.fill('#player-name-input', 'たろう'); await p.click('#join-room-btn'); await p.waitForTimeout(1200); };
const set = (at, v) => (p) => p.evaluate(([at, v]) => window.__fakeDb.ref(at).update(v), [at, v]).then(() => p.waitForTimeout(600));
// 名前: [開き方（?…）, そこまでの操作, 触れてから探すか]
const STATES = {
  番号の画面: ['?monitor=1', W(900)],
  モニター: ['?monitor=1', async (p) => { await set('rooms/MON-local/status/open/p1', { room: 'AAA234', at: 1, d: 'x' })(p); }, true],
  モニター終了: ['?monitor=1', async (p) => { await set('rooms/MON-local/status/open/p1', { room: 'AAA234', at: 1, d: 'x' })(p); await set('rooms/AAA234/status', { step: 'host_ended' })(p); }, true],
  部屋コードのモニター: ['?vcode=AAA234', W(900), true],
  無い部屋のモニター: ['?vcode=ZZZ999', W(900)],
  参加の入口: ['?room=AAA234', W(500)],
  無い部屋の参加: ['?room=ZZZ999', async (p) => { await join(p); }],
  解答者の待ち: ['?room=AAA234', join],
  解答者の出題中: ['?room=AAA234', async (p) => { await join(p); await set('rooms/AAA234/status', { step: 'answering' })(p); }],
  解答者の終わり: ['?room=AAA234', async (p) => { await join(p); await set('rooms/AAA234/status', { step: 'host_ended' })(p); }],
  保存したセット: ['', run(() => App.Dashboard.openSavedItems())],
  みんなのセット: ['', run(() => App.PublicSets.open())],
  サウンド編集: ['', run(() => document.getElementById('menu-btn-sound-library').click())],
  形式選び: ['', run(() => document.getElementById('menu-btn-create').click())],
  出題するセット: ['', run(() => document.getElementById('menu-btn-host').click(), 1500)],
  作る画面: ['', run(() => App.Dashboard.ensureSet('a').then(() => App.Dashboard.transitionToCreator('a')), 1200)],
  番組構成: ['', run(() => App.Ui.showView(App.Ui.views.progConfig))],
  待合室: ['', quick],
  司会の出題中: ['', async (p) => { await quick(p); await next(p, 3); }],
  司会者なしの待合室: ['', run((Q) => App.AutoHost.start({ title: 'T', config: { mode: 'normal' }, questions: Q }), 1800)],
  司会者なしの出題中: ['', async (p) => { await p.evaluate((Q) => App.AutoHost.start({ title: 'T', config: { mode: 'normal' }, questions: Q }), Q); await p.waitForTimeout(1800); await p.fill('#ah-name', 'たろう'); await p.click('.ah-go'); await p.waitForTimeout(2500); }],
  リハーサル: ['?testHost=TEST-1234&tp=2&sid=S', W(2500)],
  消えたリハーサル: ['?testHost=TEST-9999&tp=2&sid=S', W(1500)],
};
// 押してよい「戻る」（見えていて、押した所にほかの物が重なっていない）
const EXIT = '.header-back-btn:not(.btn-logout), .qc-back, #mon-back, .hl-back, #hc-exit, .ps-back, #player-leave-btn, #player-ended button, .ah-back, .ah-bar-quit, .tn-end';
const press = (p) => p.evaluate((EXIT) => {
  const hit = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 24 || r.height < 24 || s.visibility === 'hidden' || +s.opacity < 0.5) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && e.contains(t); };
  const ask = [...document.querySelectorAll('.qd-ov:not(.sh-out) .qd-btn')].filter(hit);
  const exit = ask.find(e => /メニューに戻る/.test(e.textContent)) || ask.find(e => e.matches('.qd-ok, .qd-danger')) || [...document.querySelectorAll(EXIT)].find(hit)
    || [...document.querySelectorAll('#hc-more')].find(hit); // 司会の出題中は「…」の中
  if (!exit) return null;
  const r = exit.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, n: (exit.id || exit.className || exit.textContent.trim()).toString().split(' ')[0] };
}, EXIT);
const home = (p) => p.evaluate(() => ['host-main-menu-view', 'host-login-view'].some(id => { const e = document.getElementById(id); return e && !e.classList.contains('hidden') && e.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 3)); }));
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  const one = async (name, [W0, H0]) => {
    const [q, go, touch] = STATES[name];
    const ctx = await b.newContext({ viewport: { width: W0, height: H0 }, isMobile: W0 < 768, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.addInitScript(([room, ended, Q]) => {
      sessionStorage.setItem('qs_show_id', 'S'); localStorage.setItem('qc_meta_bf1_S', '1'); window.open = () => null;
      const set = (k, v) => window.__fakeDb.ref(k).set(v);
      set('.info/connected', true); set('rooms/AAA234', room); set('saved_sets/S', { a: { title: 'セットA', createdAt: 1, config: { mode: 'normal' }, questions: Q } });
      set('test_sets/TEST-1234', { title: 'T', config: { mode: 'normal' }, questions: Q });
    }, [room(), null, Q]);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => console.log('ERR', name, e.message));
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    const trail = [];
    try {
      await p.goto(APP + q); await p.waitForTimeout(900); await go(p);
      if (touch) {
        if (await press(p)) bad.push(`${W0} ${name}: 触れる前から戻るが出ている`);
        await p.touchscreen.tap(38, 32); await p.waitForTimeout(700); // ‹ の出る所に触れても、それだけでは抜けない
        if (await home(p) || await p.$('.qd-ov')) bad.push(`${W0} ${name}: 触れただけで抜ける`);
      }
      if (await home(p)) bad.push(`${W0} ${name}: 画面が開かない`);
      let asked = false;
      for (let i = 0; i < 7 && !await home(p); i++) {
        let e = await press(p);
        for (let n = 0; n < 12 && !e && !await home(p); n++) { await p.waitForTimeout(250); e = await press(p); } // 読み込みの途中
        if (!e && await home(p)) break;
        if (!e) { trail.push('戻る手段なし'); await p.screenshot({ path: `${OUT}/way-back-${W0}-${name}.png` }); break; }
        trail.push(e.n); await p.touchscreen.tap(e.x, e.y); await p.waitForTimeout(900);
        if (await p.$('.qd-ov')) {
          asked = true;
          // 抜けるか聞く窓の取り消しが「やめる」だと、「モニターをやめる」とも読める（言葉は dialog.js cancelWord）
          if (await p.evaluate(() => [...document.querySelectorAll('.qd-ov:not(.sh-out) .qd-cancel')].some(x => /やめ/.test(x.textContent)))) bad.push(`${W0} ${name}: 取り消しが「やめる」`);
        }
      }
      let at = await home(p); // 読み込みの途中は、入口が一瞬見えてからメニューに替わる
      for (let n = 0; n < 16 && !at; n++) { await p.waitForTimeout(250); at = await home(p); }
      if (!at) { bad.push(`${W0} ${name}: ${trail.join(' → ')}`); await p.screenshot({ path: `${OUT}/way-back-${W0}-${name}.png` }); }
      if (/^(モニター|部屋コードのモニター)$/.test(name) && !asked) bad.push(`${W0} ${name}: 聞かずに抜けた`);
    } catch (e) { bad.push(`${W0} ${name}: 止まった ${String(e.message).split('\n')[0]}`); }
    if (process.env.LOG) console.log(W0, name, trail.join(' → '));
    await ctx.close().catch(() => {});
  };
  const jobs = Object.keys(STATES).flatMap(n => [[390, 844], [1280, 800]].map(s => [n, s])).filter(([n]) => !process.env.ONLY || n === process.env.ONLY);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = jobs.shift());) await one(...j); }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `way back NG ${bad.length}` : 'way back ok');
})();
