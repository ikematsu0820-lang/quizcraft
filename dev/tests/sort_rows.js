const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 確認用（スマホ）: 並べ替えの空の項目に番号が付かない・リセット後に次の四角が光る・行の操作は「…」1つ・画面が入る間の下の帯の位置
const path = require('path');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(900);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="sort"]').click()); await p.waitForTimeout(600);
  await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); g && g.click(); }); await p.waitForTimeout(800);
  const r = await p.evaluate(async () => {
    const w = t => new Promise(res => setTimeout(res, t));
    const M = window.App.CreatorMobile;
    window.App.Data.createdQuestions = [{ type: 'sort', q: '並べて', c: ['い', 'ろ', 'は', 'に'], correct: 'ABCD' }];
    M.showList(); await w(300);
    M.slideTo(0); await w(60);
    // 動いている間も止まった後も、下の帯は見えている下の端にある（箱をそろえるのは qc_shell.js の ViewMove。全部の形式は slide_hold.js）
    const bar = document.getElementById('cm-edit-bar');
    const low = () => Math.round(bar.getBoundingClientRect().bottom) === window.innerHeight;
    const mid = low() && M.view().classList.contains('cm-slide-in');
    await w(500);
    const after = low() && !M.view().classList.contains('cm-slide-in');
    document.querySelector('#ig-wrap .pbg-size-f:last-child .rp-step[data-step="1"]').click(); await w(200);
    const rows = [...document.querySelectorAll('.sort-row')];
    rows[4].querySelector('.sort-rank-box').click(); await w(50);
    const empty = rows[4].querySelector('.sort-order-input').value || '-';
    document.getElementById('btn-reset-sort-ranks').click(); await w(100);
    const glow = document.querySelectorAll('.sort-rank-box.sort-next').length;
    // 番号の四角もボタンになった（2026-12-24 キーボードで付けられるように）— 行の操作の数には入れない
    const btns = rows.map(row => [...row.querySelectorAll('button')].filter(x => x.offsetParent && !x.classList.contains('sort-rank-box')).map(x => x.className).join());
    // 行の「画像」「✕」は、行を押すと浮く表の中に移した（入力画面では出さない 2026-12-25 持ち主 — creator_script.js popEdit）
    const more = btns.every(s => s === '');
    // 番号の四角は選択式の正解の四角と同じ大きさ（2026-12-20 — 前は並べ替えだけ 56px で大きかった）
    const box = rows[0].querySelector('.sort-rank-box').getBoundingClientRect();
    const probe = document.createElement('div'); probe.className = 'choice-mark-box'; rows[0].appendChild(probe);
    const pr = probe.getBoundingClientRect(); probe.remove();
    const same = Math.round(box.width) === Math.round(pr.width) && Math.round(box.height) === Math.round(pr.height);
    return `帯 ${mid},${after} | 空: ${empty} | 光る: ${glow} | …: ${more}${more ? '' : ' ' + btns[0]} | 四角: ${same}${same ? '' : ` ${Math.round(box.width)}x${Math.round(box.height)} / ${Math.round(pr.width)}x${Math.round(pr.height)}`}`;
  });
  console.log('並べ替え:', r);
  await b.close();
})();
