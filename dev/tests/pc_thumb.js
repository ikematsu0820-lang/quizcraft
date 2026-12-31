// 確認用: PCの作る画面で、問題を書く欄が横いっぱいに広がり、右上の隅の小さなモニター（本番と同じ描画）を押すとプレビュー（monitor_stage.js）が開く
//   （2026-12-29 持ち主「モニターに映されるのと全く同じものが出てくるから大きくスペース取ってるけど、もう意味ないよね」→ 小さな絵を隅に、押すと大きく）
//   ・ルールでもデザインでも「問題」の場面は書く欄だけ（16:9の枠なし）。タイトルなどの場面は今までどおり16:9の枠で、絵は隠して場所は空けたまま
//   ・大きく見ても・閉じても、下の並び（問題文の欄）は動かない。Esc と「閉じる」で閉じる
//   ・スマホ（767px以下）には出さない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  const open = async (p, type, sp) => {
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(800);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(1000);
    if (sp) { await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(900); }
    await p.evaluate(() => { const q = document.getElementById('question-text'); q.value = 'ポケモンの施設は何でしょう？'; q.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForTimeout(700);
  };
  const box = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }, s);
  for (const [W, H] of [[1280, 800], [1920, 1080]]) {
    const ctx = await b.newContext({ viewport: { width: W, height: H } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await open(p, 'choice', false);
    const parts = [];
    for (const tab of ['rules', 'design']) {
      await p.evaluate((t) => document.querySelector(`.cp-tab[data-cp-panel="${t}"]`).click(), tab); await p.waitForTimeout(2500);
      const plain = await p.evaluate(() => !document.getElementById('creator-view').classList.contains('cp-design'));
      const c = await p.evaluate(() => { const e = document.getElementById('cp-center'), s = getComputedStyle(e); return { w: e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) }; }); // 書く所の入れ物（make_parts.css）
      const q = await box(p, '#creator-monitor-q-area');
      const wide = q && c && q.w >= c.w - 8;
      const th = await box(p, '#cp-thumb');
      const drawn = await p.evaluate(() => (document.querySelector('#cp-thumb-stage iframe')?.contentDocument?.getElementById('viewer-main-text')?.textContent || '').includes('ポケモンの施設'));
      parts.push(`${tab}: 書く欄=${plain && wide ? '広い' : `狭い(${q && q.w}/${c && c.w})`} 絵=${th && th.w <= 220 && drawn ? '隅' : JSON.stringify(th) + drawn}`);
    }
    // 打つと小さな絵も変わる
    await p.evaluate(() => { const q = document.getElementById('question-text'); q.value = 'よみうりランドに開園した施設は？'; q.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForTimeout(2000);
    const follow = await p.evaluate(() => (document.querySelector('#cp-thumb-stage iframe')?.contentDocument?.getElementById('viewer-main-text')?.textContent || '').includes('よみうりランド'));
    // 大きく
    const before = await box(p, '#creator-monitor-q-area');
    await p.click('#cp-thumb'); await p.waitForTimeout(3000);
    const big = await box(p, '#pv-ov .pv-monitor');
    const bigTxt = await p.evaluate(() => (document.querySelector('#pv-ov .pv-monitor iframe')?.contentDocument?.getElementById('viewer-main-text')?.textContent || '').includes('よみうりランド'));
    await p.screenshot({ path: `${OUT}/pc_thumb-${W}-big.png` });
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    const closedEsc = !(await box(p, '#pv-ov'));
    await p.click('#cp-thumb'); await p.waitForTimeout(500);
    await p.click('#pv-ov .pv-close'); await p.waitForTimeout(400);
    const closedClick = !(await box(p, '#pv-ov'));
    const after = await box(p, '#creator-monitor-q-area');
    const still = JSON.stringify(before) === JSON.stringify(after);
    parts.push(`打つと絵も=${follow ? '変わる' : '変わらない'} 大きく=${big && big.w >= W * 0.7 && bigTxt ? '重なる' : JSON.stringify(big)} 閉じる=${closedEsc ? 'Esc' : '×'}/${closedClick ? '押す' : '×'} 並び=${still ? '動かない' : '動いた'}`);
    // 場面: タイトルは16:9の枠、絵は隠して場所は空けたまま → 問題に戻ると書く欄
    const head0 = await box(p, '#cp-center-head');
    await p.evaluate(() => document.querySelector('#creator-preview-slide-tabs [data-preview-slide="title"]').click()); await p.waitForTimeout(700);
    const t = await p.evaluate(() => document.getElementById('creator-view').classList.contains('cp-design'));
    const thHidden = !(await box(p, '#cp-thumb'));
    const head1 = await box(p, '#cp-center-head');
    await p.evaluate(() => document.querySelector('#creator-preview-slide-tabs [data-preview-slide="question"]').click()); await p.waitForTimeout(700);
    const back = await p.evaluate(() => !document.getElementById('creator-view').classList.contains('cp-design'));
    parts.push(`タイトル=${t ? '枠' : '書く欄'} 絵=${thHidden ? '隠す' : '出る'} 帯=${head0 && head1 && head0.h === head1.h ? '同じ高さ' : `${head0 && head0.h}→${head1 && head1.h}`} 問題に戻る=${back ? '書く欄' : '枠'}`);
    await p.screenshot({ path: `${OUT}/pc_thumb-${W}.png` });
    res.push(`${W}: ${parts.join(' | ')}`);
    await ctx.close();
  }
  // スマホには出さない
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await open(p, 'choice', true);
  res.push(`390: 絵=${(await box(p, '#cp-thumb')) ? '出る' : 'なし'}`);
  console.log(res.join(' || '));
  await b.close();
})();
