// 確認用: 空のセットの一覧は、どの形式も同じ言葉・同じ見た目（2027-01-01 持ち主「この文言どうなの？」— ジャンル×点だけ「まだ盤面がない」と枠・別の見出しだった）
//   一言・ボタンの名前・地の色・見出しの場所を1対1と比べる。結果の文字を出す。写真は out/empty-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ('file://' + path.resolve(__dirname, '../../index.html'));
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const look = async (W, H, form) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: W < 768, hasTouch: W < 768 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(f => { App.State.currentShowId = 'S'; App.PanelBoard.start(App.Creator, f); }, form); await p.waitForTimeout(700);
    if (W < 768) { await p.evaluate(() => [...document.querySelectorAll('.cs-eback, #cm-back-btn')].find(b => b.getClientRects().length).click()); await p.waitForTimeout(600); } // 書く画面から始まるので、‹ で一覧へ
    await p.screenshot({ path: `${OUT}/empty-${W}-${form}.png` });
    const r = await p.evaluate(() => {
      const see = (s) => [...document.querySelectorAll(s)].filter(e => e.offsetParent || (getComputedStyle(e).position === 'fixed' && e.getClientRects().length));
      const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top + r.height / 2].map(Math.round).join('/'); };
      if (innerWidth > 767) return see('.cp-empty-add').map(e => e.textContent).join();
      const t = see('#cs-screen .cs-title, #creator-set-title')[0], g = document.createRange(); g.selectNodeContents(t);
      return [see('.cs-none').map(e => e.textContent + box(e)).join(), see('.cs-newbar button, #cm-list-bar button').map(e => e.textContent.trim()).filter(x => /作|保存|追加/.test(x)).join(),
        getComputedStyle(see('#cs-screen, #creator-view')[0]).backgroundColor, '題 ' + box(g), '戻る ' + box(see('.cs-back, #creator-back-btn')[0]), '鉛筆 ' + [...t.querySelectorAll('span')].some(x => getComputedStyle(x).visibility !== 'hidden')].join(' | ');
    });
    await ctx.close();
    return r;
  };
  let bad = 0;
  await Promise.all([[390, 844], [1280, 800]].map(async ([W, H]) => {
    const [a, c] = await Promise.all([look(W, H, 'one'), look(W, H, 'board')]);
    const ok = a === c && /問題/.test(a);
    if (!ok) bad++;
    console.log(`${ok ? 'ok ' : 'NG '} ${W} 1対1: ${a}${ok ? '' : `\n    ジャンル×点: ${c}`}`);
  }));
  console.log(bad ? 'empty list NG' : 'empty list ok');
  await b.close();
  process.exit(bad ? 1 : 0);
})();
