// 確認用: デザインで「問題 21%」などと割合を決めたセットでも、PCの書く画面に選択肢・候補の欄が出る（2026-12-31 持ち主「3つとも直して」— ビーチフラッグの選択肢の欄が出なかった）
//   前は割合をかけて解答側の高さが0になっていた。割合のつまみは 2027-01-01 にやめ、今はどこでも読まない（前のセットに値が残っていても同じ絵 — auto_size）
//   あわせて、書く画面で保存しても割合は消えない・スマホ（390）は前と同じ
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const QS = {
  choice: { type: 'choice', q: '総理大臣に選ばれたのが先なのは？', c: ['高市早苗', '石破茂'], correct: [1] },
  sort: { type: 'sort', rp: 'bet', bets: ['tan', 'fuku', 'tri'], q: '司会をした番組の数', c: ['サンドウィッチマン', '明石家さんま', '川島明', '安住紳一郎', '浜田雅功', '櫻井翔', '内村光良', '水卜麻美', '上田晋也'], correct: 'ABCDEFGHI' },
  multi: { type: 'multi_oral', q: '四国の県は？', c: ['香川', '徳島', '愛媛', '高知'], correct: ['香川', '徳島', '愛媛', '高知'] },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [W, H] of [[1280, 800], [1920, 1080], [390, 844]]) for (const kind of Object.keys(QS).filter(k => W >= 768 || k !== 'multi')) for (const layout of kind === 'choice' ? ['top', 'left'] : ['top']) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: W < 768, hasTouch: W < 768 });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(([q, layout]) => {
      window.App.State.currentShowId = 'S';
      const d = {}; window.App.Themes.apply(d, 'classic'); Object.assign(d, { splitRatio: 21, layout });
      const set = { title: '2択', createdAt: Date.now(), config: { mode: 'normal' }, questions: [Object.assign({}, q, { design: d, layout })] };
      window.__fakeDb.ref('saved_sets/S/k0').set(set);
      window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
      localStorage.setItem('qc_meta_bf1_S', '1');
    }, [QS[kind], layout]);
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1000);
    await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
    await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click()); await p.waitForTimeout(1500);
    await p.evaluate(() => { const r = document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]'); if (r && r.getClientRects().length) r.click(); else document.querySelector('#cs-screen .cs-card .cs-card-in')?.click(); }); await p.waitForTimeout(1200);
    const r = await p.evaluate((n) => {
      const ins = [...document.querySelectorAll('#creator-form-container :is(.choice-text-input, .row-input, .pb-answer)')].filter(e => e.value.trim());
      const vis = ins.filter(e => {
        let r = e.getBoundingClientRect(); if (r.height < 14 || r.width < 60) return false;
        for (let p = e.parentElement; p && p.id !== 'creator-view'; p = p.parentElement) if (getComputedStyle(p).overflowY !== 'visible' && getComputedStyle(p).display !== 'contents') { const q = p.getBoundingClientRect(); if (r.bottom > q.bottom + 1 + (p.scrollHeight - p.clientHeight > 1 && /auto|scroll/.test(getComputedStyle(p).overflowY) ? 1e6 : 0) || r.top < q.top - 1) return false; }
        return true;
      });
      const q = document.getElementById('question-text').getBoundingClientRect();
      const f = vis[0] && vis[0].getBoundingClientRect();
      return `${vis.length}/${n}${f && q.height > 20 && (f.top >= q.bottom - 1 || f.left >= q.right - 1) ? '' : ' 重なる'} 割合=${window.App.Data.currentDesign.splitRatio}`;
    }, QS[kind].c.length);
    out.push(`${W} ${kind}${layout === 'left' ? '左' : ''}=${r}`);
    if (process.env.SHOTDIR) await p.screenshot({ path: `${OUT}/${kind}-${layout}-${W}.png` });
    await ctx.close();
  }
  console.log('split rows: ' + out.join(' | '));
  await b.close();
})();
