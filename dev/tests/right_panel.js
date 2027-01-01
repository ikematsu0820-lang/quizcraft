// 見張り: PCの作る画面の右の欄（デザイン・ルール）が、どの形式でも同じ部品・同じ寸法か（2026-12-31 持ち主「B 薄い面で分ける」「🔽みたいなので、縮めておいて」）
//   形式の一覧は画面（形式選び）から取る。形式や設定を足しても、下のどれかがずれたら落ちる
//   1. 初めは見出しが全部たたまれている。1つ開けても、ほかの見出しは閉じない・値を変えても開いたまま
//   2. 操作の右の端は1つ（面の右の余白の内側）。はみ出さない
//   3. 部品の高さは決めた物だけ（横の切り替え・値・数 28／スイッチ 24／色 20）。行は40以上
//   4. デザインの見出しも、最初はたたまれていて、中の行は同じ寸法
//   5. 文字の飾りを付ける所のスイッチには、すぐ上に見出し
//   フリー（deck）は作りが別（一覧と書く画面が1つ・ルールの欄なし）なので入れない。フリーは deck_edit.js
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const measure = (sel) => {
  const root = document.querySelector('#cp-right'), bad = [], seen = {};
  const vis = e => e.getClientRects().length > 0;
  document.querySelectorAll(sel).forEach(card => {
    if (!vis(card)) return;
    const right = Math.round(card.getBoundingClientRect().right - 12);
    card.querySelectorAll('.rp-row, .ds-row').forEach(r => {
      if (!vis(r)) return;
      const name = (r.querySelector('.rp-row-label, .ds-row-l') || r).textContent.trim();
      if (r.getBoundingClientRect().height < 39.5) bad.push(`${name}: 行が${Math.round(r.getBoundingClientRect().height)}px`);
      const body = r.querySelector('.rp-row-body, .ds-row-c'); if (!body) return;
      const ctl = [...body.querySelectorAll('.rp-seg, .ds-seg, .rp-num-box, .rp-pick, .ds-pick, .ds-chip, input[type="text"], select')].filter(vis);
      if (!ctl.length) return;
      const end = Math.round(Math.max(...ctl.map(c => c.getBoundingClientRect().right - (c.matches('.rp-pick, .ds-pick') ? 6 : 0))));
      if (Math.abs(end - right) > 1 && !r.querySelector('button:not(.rp-pick):not(.ds-pick):not(.ds-chip):not(.rp-tile):not(.rp-step):not(.ds-seg button)')) bad.push(`${name}: 右の端が${end - right}px ずれ`);
      ctl.forEach(c => { const h = Math.round(c.getBoundingClientRect().height), want = c.matches('.ds-chip') ? 20 : 28; seen[h] = 1; if (h !== want) bad.push(`${name}: 高さ${h}px（決まりは${want}）`); });
    });
    card.querySelectorAll('input[type="checkbox"]').forEach(c => { if (!vis(c)) return; const q = c.getBoundingClientRect(); if (Math.round(q.height) !== 24 || Math.abs(Math.round(q.right) - right) > 1) bad.push(`${c.parentElement.textContent.trim()}: スイッチ ${Math.round(q.height)}px 右${Math.round(q.right) - right}`); });
  });
  // 行と行の間はあけない（同じ並びの中の、続いた2行）
  const isRow = e => e && (e.matches('.rp-row, .ds-row') || (e.tagName === 'LABEL' && e.querySelector(':scope > input[type="checkbox"]')));
  document.querySelectorAll(sel.split(',').map(s => `${s} .rp-row, ${s} .ds-row, ${s} label`).join(',')).forEach(e => {
    const x = e.nextElementSibling; if (!isRow(e) || !isRow(x) || !vis(e) || !vis(x)) return;
    const gap = Math.round(x.getBoundingClientRect().top - e.getBoundingClientRect().bottom); if (gap > 1) bad.push(`${x.textContent.trim().slice(0, 12)}: 上の行との間が${gap}px`);
  });
  if (root.scrollWidth > root.clientWidth + 1) bad.push(`横にはみ出し ${root.scrollWidth - root.clientWidth}px`);
  return bad;
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const newPage = async () => {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await p.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return p;
  };
  const p0 = await newPage(); await p0.goto(APP); await p0.waitForTimeout(800);
  const types = await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not([data-type="deck"])')].map(x => x.dataset.type));
  await p0.close();
  const bads = []; let n = 0, picks = 0;
  const one = async (t) => {
    const p = await newPage(); await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
    await p.evaluate(t => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    const add = (where, list) => list.forEach(x => bads.push([`${where} ${x}`, t]));
    await p.evaluate(() => { const r = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (!r.classList.contains('cp-tab-on')) r.click(); }); await p.waitForTimeout(300);
    const heads = () => p.evaluate(() => [...document.querySelectorAll('#cp-right .rp-sec-head')].filter(h => h.getClientRects().length).map(h => h.getAttribute('aria-expanded')));
    let h = await heads();
    if (!h.length || h.some(x => x !== 'false')) add('ルール', [`初めにたたまれていない: ${h}`]);
    // 1つずつ全部開ける → 前に開けた物も開いたまま
    await p.evaluate(() => [...document.querySelectorAll('#cp-right .rp-sec-head')].filter(x => x.getClientRects().length).forEach(x => x.click())); await p.waitForTimeout(150);
    h = await heads(); if (h.some(x => x !== 'true')) add('ルール', [`開けても閉じている物: ${h}`]);
    // 値を変えて描き直しても開いたまま
    await p.evaluate(() => App.Creator.renderActivePanelContent('rules')); await p.waitForTimeout(200);
    h = await heads(); if (h.some(x => x !== 'true')) add('ルール', [`描き直すと閉じる: ${h}`]);
    add('ルール', await p.evaluate(measure, '#cp-right .rp-card'));
    // 選べる物を1つずつ全部押す（選ぶと出てくる行も同じ寸法か）
    const keys = await p.evaluate(() => [...document.querySelectorAll('#cp-right .rp-card [data-rp][data-val]')].map(x => [x.dataset.rp, x.dataset.val]));
    for (const [k, v] of keys) {
      const hit = await p.evaluate(([k, v]) => { const x = document.querySelector(`#cp-right .rp-card [data-rp="${k}"][data-val="${v}"]`); if (x) x.click(); return !!x; }, [k, v]);
      if (!hit) continue; await p.waitForTimeout(60);
      add(`ルール（${k}=${v}）`, await p.evaluate(measure, '#cp-right .rp-card')); picks++;
    }
    h = await heads(); if (h.some(x => x !== 'true')) add('ルール', [`選ぶと閉じる: ${h}`]);
    await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]').click()); await p.waitForTimeout(300);
    if (await p.evaluate(() => !!document.querySelector('#cp-right .ds-tabs .fold-head[aria-expanded="true"]'))) add('デザイン', ['初めにたたまれていない']);
    for (const side of ['off', 'on']) { // 「テーマ」と「形と色」（free_build.js）
    await p.evaluate(s => document.querySelector(`#cp-right [data-free="${s}"]`).click(), side); await p.waitForTimeout(200);
    const tabs = await p.evaluate(() => [...document.querySelectorAll('#cp-right .design-subtab-btn')].map(x => x.dataset.tab));
    for (const k of tabs) {
      await p.evaluate(k => { const x = document.querySelector(`#cp-right .design-subtab-btn[data-tab="${k}"]`); if (x.getAttribute('aria-expanded') !== 'true') x.click(); }, k); await p.waitForTimeout(120);
      add('デザイン ' + k, await p.evaluate(measure, '#cp-right .ds-card'));
      // 飾りを選ぶと、付ける所のスイッチが出る（なしの間は出さない 2027-01-01）
      if (k === 'font') {
        if (await p.evaluate(() => !!document.querySelector('#cp-right [data-design-flag="tfxQ"]'))) add('デザイン font', ['飾りなしでもスイッチが出ている']);
        await p.evaluate(() => document.querySelector('#cp-right [data-tfx="gold"]').click()); await p.waitForTimeout(150); add('デザイン font 飾りあり', await p.evaluate(measure, '#cp-right .ds-card'));
      }
      // 文字の飾りを付ける所のスイッチ（問題文・選択肢・パネル・第◯問）は、すぐ上に見出し（名前だけだと、問題文を消すスイッチに見えた 2026-12-31 持ち主）
      const fx = await p.evaluate(() => { const c = document.querySelector('#cp-right [data-design-flag="tfxQ"]'), h = c && c.closest('div').previousElementSibling; return !c || !c.getClientRects().length ? null : h && h.getClientRects().length ? h.textContent.trim() : 'なし'; });
      if (k === 'font' && fx !== '飾りを付ける所') add('デザイン ' + k, [`飾りのスイッチの見出し: ${fx}`]);
    }
    }
    n++; await p.close();
  };
  const q = [...types]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()); }));
  const by = {}; bads.forEach(([x, t]) => (by[x] = by[x] || new Set()).add(t)); Object.keys(by).slice(0, 60).forEach(x => console.log(`NG ${x} … ${[...by[x]].join(',')}`)); // 同じずれは1行に
  console.log(bads.length ? `right panel NG ${bads.length}` : `right panel ok（${n}形式・選び方${picks}）`);
  await b.close();
})();
