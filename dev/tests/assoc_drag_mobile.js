// 確認用: スマホの作る画面の連想 — 浮いた表でヒントの番号をつかんで順番を入れ替える（2026-12-26 持ち主「連想クイズのヒント順番変えられるようにしてほしい」）
//   画像も行と一緒に動き、完了で入力画面の行も同じ順に、保存（変わったところだけ送る）でも同じ順で残る
//   写真は dev/tests/out/assoc-drag-mobile.png（つかんで動かしている途中）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    // 色の違う小さな画像を3枚（保存先では images にまとめ、問題には '@img:N' — variety_frame.js の SetImages.pack と同じ形）
    const svg = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${c}"/></svg>`);
    const images = [svg('red'), svg('blue'), svg('green')];
    const qs = [{ type: 'assoc_oral', q: 'ヒントから連想されるものは？', c: ['赤', '青', '緑', '文字だけ'], cImg: ['@img:0', '@img:1', '@img:2', null], correct: ['信号'] }];
    for (let i = 1; i < 3; i++) qs.push({ type: 'assoc_oral', q: 'ヒントから連想されるものは？', c: ['兄', '弟'], correct: ['家族' + i] });
    const set = { title: '連想', createdAt: Date.now(), config: { mode: 'buzz' }, questions: qs, images };
    window.__fakeDb.ref('saved_sets/S/k0').set(set);
    window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
    localStorage.setItem('qc_meta_bf1_S', '1');
    window.__col = { 'red': '赤', 'blue': '青', 'green': '緑' };
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
  await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click());
  await p.waitForSelector('#cs-screen .cs-card .cs-card-in', { state: 'visible' }); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click());
  await p.waitForTimeout(1200);
  const colOf = (u) => { const m = /fill%3D%22(\w+)%22/.exec(u || ''); return m ? m[1] : '-'; };
  const pop = () => p.evaluate(() => [...document.querySelectorAll('#cs-pop .csp-row')].map(r => r.querySelector('.csp-no').textContent + r.querySelector('textarea').value + '(' + ((r.querySelector('.csp-img img')?.src || '').match(/fill%3D%22(\w+)%22/)?.[1] || '-') + ')').join(','));
  const form = () => p.evaluate(() => [...document.querySelectorAll('#creator-choices-list .assoc-row')].map(r => r.querySelector('.assoc-label').textContent + r.querySelector('textarea').value + '(' + ((r._img || '').match(/fill%3D%22(\w+)%22/)?.[1] || '-') + ')').join(','));
  const out = [];
  await p.locator('#creator-view .assoc-row').nth(0).tap(); await p.waitForTimeout(500);
  out.push('浮いた表: ' + await pop());
  // 指で番号をつかんで動かす（from の行の番号を to の行の上・下まで）
  const drag = async (from, to, shot) => {
    const box = async (i, sel) => p.evaluate(([i, sel]) => { const r = document.querySelectorAll('#cs-pop .csp-row')[i].querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top, h: r.height }; }, [i, sel]);
    const a = await box(from, '.csp-no'); const t = await box(to, 'textarea');
    const ty = to < from ? t.top + 4 : t.top + t.h - 4;
    const cdp = await ctx.newCDPSession(p);
    const tp = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a.x, y }] });
    await tp('touchStart', a.y);
    for (let k = 1; k <= 8; k++) { await tp('touchMove', a.y + (ty - a.y) * k / 8); await p.waitForTimeout(20); }
    if (shot) await p.screenshot({ path: `${OUT}/assoc-drag-mobile.png` });
    await tp('touchEnd', ty); await p.waitForTimeout(300);
  };
  await drag(0, 3, true);
  out.push('1を4へ: ' + await pop());
  await drag(2, 0);
  out.push('3を1へ: ' + await pop());
  out.push('表は: ' + await p.evaluate(() => document.getElementById('cs-pop') ? '開いたまま' : '閉じた'));
  await p.evaluate(() => document.querySelector('#cs-pop .csp-done').click()); await p.waitForTimeout(500);
  out.push('入力画面: ' + await form());
  out.push('問題の形: ' + await p.evaluate(() => { const q = window.App.Creator._readFormDataForPreview(); return (q.c || []).join(',') + ' 画像=' + (q.cImg || []).map(u => (u || '').match(/fill%3D%22(\w+)%22/)?.[1] || '-').join(','); }));
  // 保存して、保存先の中身を見る
  await p.evaluate(() => { window.__fakeDbLog = []; document.getElementById('cm-done-btn').click(); }); await p.waitForTimeout(800);
  if (await p.evaluate(() => !!document.getElementById('cm-save-btn'))) { await p.evaluate(() => document.getElementById('cm-save-btn').click()); await p.waitForTimeout(1500); }
  out.push('保存先: ' + await p.evaluate(() => {
    const s = window.__fakeDb._get('saved_sets/S/k0'); const q = s.questions[0];
    const img = (v) => { if (!v) return '-'; const u = /^@img:(\d+)$/.test(v) ? s.images[+RegExp.$1] : v; return (u || '').match(/fill%3D%22(\w+)%22/)?.[1] || '?'; };
    return q.c.join(',') + ' 画像=' + (q.cImg || []).map(img).join(',') + ' 2問目=' + s.questions[1].c.join(',');
  }));
  console.log(out.join(' | '));
  await b.close();
})();
