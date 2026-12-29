// 確認用: スマホの作る画面の択一・多答・並べ替えでも、問題文・行を押すと押した所だけ浮き上がって書ける（連想と同じ 2026-12-25 持ち主）
//   途中の行を消しても、正解の印は元の選択肢に付いたまま。正解の印・順番の札を押した時は浮かない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const SHOT = process.env.SHOT || '';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SETS = {
  choice: { type: 'choice', q: '日本一高い山は？', c: ['富士山', '北岳', '奥穂高岳', '間ノ岳'], correct: [2], correctIndex: 2 },
  multi: { type: 'multi_written', q: '山手線の駅', // 口頭の多答はパネルの1対多になった（2026-12-29）— 一覧が残る手書きで見る
    c: ['東京', '品川', '渋谷'], correct: ['東京', '品川', '渋谷'] },
  sort: { type: 'sort', q: '高い順に', c: ['富士山', '北岳', '奥穂高岳'], correct: 'ABC' },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [k, q] of Object.entries(SETS)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((q) => {
      window.App.State.currentShowId = 'S';
      const set = { title: 't', createdAt: Date.now(), config: { mode: 'buzz' }, questions: [q, { ...q, q: q.q + '2' }] };
      window.__fakeDb.ref('saved_sets/S/k0').set(set);
      window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
      localStorage.setItem('qc_meta_bf1_S', '1');
    }, q);
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
    await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
    await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click());
    await p.waitForSelector('#cs-screen .cs-card .cs-card-in', { state: 'visible' }); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click());
    await p.waitForTimeout(1200);
    const ROW = { choice: '.choice-row', multi: '.multi-row', sort: '.sort-row' }[k];
    const INP = { choice: '.choice-text-input', multi: '.multi-text-input', sort: '.sort-text-input' }[k];
    const what = () => p.evaluate(() => { const o = document.getElementById('cs-pop'); return o ? `${o.querySelector('.csp-sec').textContent}（${[...o.querySelectorAll('.csp-no')].map(n => n.textContent).join('')}）「${document.activeElement.value}」` : 'なし'; });
    const close = () => p.evaluate(() => document.querySelector('#cs-pop .csp-done').click()).then(() => p.waitForTimeout(400));
    const r = [];
    // 問題文
    await p.locator('#creator-monitor-q-area').tap(); await p.waitForTimeout(500);
    r.push('問題文:' + await what());
    await close();
    // 印・札は浮かない
    if (k !== 'multi') {
      await p.locator(`#creator-view ${ROW}`).nth(0).locator(k === 'choice' ? '.choice-mark-box' : '.sort-rank-box').tap(); await p.waitForTimeout(500);
      r.push('印:' + (await p.evaluate(() => document.getElementById('cs-pop') ? '浮く' : '浮かない')));
      await p.evaluate(() => document.getElementById('cs-pop') && document.getElementById('cs-pop')._close());
      await p.waitForTimeout(300);
      if (k === 'choice') r.push('正解:' + await p.evaluate(() => [...document.querySelectorAll('#creator-view .choice-row')].map(x => x.querySelector('.choice-correct-chk').checked ? '○' : '・').join('')));
    }
    // 2行目を押す → 2行目を消し、1行目を書き換え、1行足す
    await p.locator(`#creator-view ${ROW}`).nth(1).tap(); await p.waitForTimeout(500);
    r.push('行:' + await what());
    if (SHOT && k === 'choice') await p.screenshot({ path: SHOT });
    await p.evaluate(() => {
      const o = document.getElementById('cs-pop');
      o.querySelectorAll('.csp-row')[1].querySelector('.csp-x').click();
      const t0 = o.querySelectorAll('.csp-row textarea')[0]; t0.value += '!'; t0.dispatchEvent(new Event('input'));
      o.querySelector('.csp-add').click();
      const ts = o.querySelectorAll('.csp-row textarea'); ts[ts.length - 1].value = '新'; ts[ts.length - 1].dispatchEvent(new Event('input'));
    });
    await close();
    r.push('入力画面:' + await p.evaluate(([ROW, INP]) => [...document.querySelectorAll(`#creator-view ${ROW}`)].map(x => x.querySelector(INP).value + (x.querySelector('.choice-correct-chk') && x.querySelector('.choice-correct-chk').checked ? '(正解)' : '')).join('/') + (document.getElementById('cs-pop') ? '・浮いたまま' : ''), [ROW, INP]));
    out.push(`${k} ${r.join(' ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(out.join(' | '));
})();
