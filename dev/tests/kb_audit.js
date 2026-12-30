// 作業用（dev・main には入れない）: パネルの浮いた表（作る画面のスマホ）で、キーボードが出た時の書きやすさを撮る（2026-12-30）
//   キーボードは画面の高さを縮めてまねる（iPhone の見えている高さ: 390×844 → 450、375×667 → 360）
//   MODE=now（今）と new（案の仮当て）を続けて撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'kb'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const IP_A = ['京都てるほー', '5万人の規模が想定', '6月9日に86歳で', '???に入る言葉は？', '1つ前は？', '1つ前は？', '100人を超える社員', '食中毒', 'この人は？', '日本で初めて'];
const IP_B = ['「京都てるほー」から始まるニュース', '', '', '???に入る言葉は？', '日本の世界文化遺産 飛鳥・藤原の宮都', 'MLKのシングル曲', '', '', '', ''];
const IP_C = ['RYO', '万博', '長嶋茂雄', 'あ', '佐渡島', '図書館', '広告会社', 'ノロウイルス', '森岡毅', '博覧会'];
const QS = ['日本一高い山は？', '日本一長い川は？', '日本一広い湖は？', '日本一大きい島は？', '日本一深い湖は？', '日本一人口の多い市は？', '日本一面積の広い県は？', '日本一小さい県は？', '日本一古い寺は？'];
const QA = ['富士山', '信濃川', '琵琶湖', '本州', '田沢湖', '横浜市', '北海道', '香川県', '飛鳥寺'];
const MULTI = ['トヨタ', 'ソニー', 'ホンダ', '日立', 'ユニクロ', '任天堂', 'キヤノン', '花王', 'スズキ'];
const PROTO_CSS = fs.readFileSync(path.join(__dirname, 'kb_proto.css'), 'utf8');
const PROTO_JS = fs.readFileSync(path.join(__dirname, 'kb_proto.js'), 'utf8');
const report = {};
const measure = () => {
  const ov = document.getElementById('cs-pop'); if (!ov) return { pop: false };
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const body = ov.querySelector('.csp-body'), br = body.getBoundingClientRect();
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.height < 1) return 0; const t = Math.max(r.top, br.top), b = Math.min(r.bottom, br.bottom); return Math.max(0, Math.round((b - t) / r.height * 100)); };
  const act = document.activeElement;
  const blk = act && act.closest && act.closest('.csp-blk, .csp-row');
  const pad = (el) => { const c = getComputedStyle(el); return el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); };
  const fields = blk ? [...blk.querySelectorAll('.csp-f, textarea')].filter(x => x.matches('.csp-f') || !x.closest('.csp-f')).map(f => {
    const inp = f.matches('textarea') ? f : f.querySelector('textarea, input');
    const lab = f.querySelector && f.querySelector(':scope > span');
    const btn = f.querySelector && f.querySelector('.csp-fimgb, .csp-img');
    return { lab: lab ? lab.textContent : '', labW: lab ? Math.round(lab.getBoundingClientRect().width) : 0, labFs: lab ? getComputedStyle(lab).fontSize : '', box: R(inp), textW: inp ? Math.round(pad(inp)) : 0, fs: inp ? getComputedStyle(inp).fontSize : '', btn: btn ? R(btn) : null, vis: inp ? vis(inp) : 0, focus: inp === act };
  }) : [];
  const bno = blk && blk.querySelector('.csp-bno');
  return {
    pop: true, vh: innerHeight, card: R(ov.querySelector('.csp-card')), head: R(ov.querySelector('.csp-head')), map: R(ov.querySelector('.csp-map')), cell: R(ov.querySelector('.csp-map i')), body: R(body),
    gapBelow: Math.round(innerHeight - ov.querySelector('.csp-card').getBoundingClientRect().bottom),
    blk: blk ? R(blk) : null, bnoW: bno ? Math.round(bno.getBoundingClientRect().width) : 0, fields,
    blocksSeen: [...ov.querySelectorAll('.csp-blk')].filter(b => vis(b) > 0).map(b => b.dataset.i * 1 + 1),
    mapOn: [...ov.querySelectorAll('.csp-map i.on')].map(i => i.textContent),
  };
};
(async () => {
  const b = await chromium.launch();
  for (const mode of (process.env.MODES || 'now,new').split(',')) {
    for (const [w, h, kh] of [[390, 844, 450], [375, 667, 360]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.addInitScript({ path: FAKEFB });
      if (mode === 'new') await ctx.addInitScript(({ css, js }) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.id = 'kb-proto'; s.textContent = css; document.head.appendChild(s); (0, eval)(js); }); }, { css: PROTO_CSS, js: PROTO_JS });
      await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      const c = await ctx.newPage(); c.on('pageerror', e => console.log(`ERR ${mode} ${w} ${e.message}`));
      await c.goto(APP); await c.waitForTimeout(800);
      const sz = `${w}x${h}`;
      const shot = async (n) => { await c.waitForTimeout(450); const k = `${mode}-${n}-${sz}`; await c.screenshot({ path: `${OUT}/${k}.png` }); report[k] = await c.evaluate(measure).catch(e => ({ err: e.message.slice(0, 80) })); };
      const open = async (type) => {
        await c.setViewportSize({ width: w, height: h });
        await c.evaluate((t) => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type);
        await c.waitForTimeout(900);
        await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
        await c.waitForTimeout(700);
        if (await c.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'このルールで作成'); if (b) b.click(); return !!b; })) await c.waitForTimeout(900);
        await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '＋ 問題作成', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
        await c.waitForTimeout(700);
      };
      const closePop = async () => { await c.setViewportSize({ width: w, height: h }); await c.evaluate(() => { const d = document.querySelector('#cs-pop .csp-done'); if (d) d.click(); }); await c.waitForTimeout(500); };
      const top = () => c.evaluate(() => { const e = document.getElementById('pb-style-tabs') || document.getElementById('ig-wrap') || document.getElementById('question-text'); e?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
      const clickQ = (sel) => c.evaluate((s) => document.querySelector(s)?.click(), sel);
      const fill = (data, grid) => c.evaluate(([d, g]) => {
        const des = App.Data.currentDesign || (App.Data.currentDesign = {});
        if (g) { des.gridRows = g[0]; des.gridCols = g[1]; } else { delete des.gridRows; delete des.gridCols; }
        const cur = App.Creator._readFormDataForPreview();
        App.Creator.renderForm('multi_oral', { ...cur, ...d });
        const qt = document.getElementById('question-text'); if (qt && d.q) qt.value = d.q;
      }, [data, grid]);
      // マスを押して浮かせ、キーボードなし → 欄を押してキーボードあり
      const popAt = async (k, name, fieldIdx, cellSel) => {
        await top();
        await c.evaluate(([k, s]) => document.querySelectorAll(s)[k]?.click(), [k, cellSel || '.pbg-num .pbg-cell']); await c.waitForTimeout(800);
        if (!await c.evaluate(() => !!document.getElementById('cs-pop'))) { console.log('NOPOP', name, w); return; }
        await shot(name + '-nokb');
        await c.setViewportSize({ width: w, height: kh }); await c.waitForTimeout(300);
        await c.evaluate(([k, fi]) => {
          const blk = document.querySelector(`#cs-pop .csp-blk[data-i="${k}"]`);
          const t = blk ? blk.querySelectorAll('textarea, input[type=number]')[fi] : document.querySelectorAll('#cs-pop .csp-row textarea')[k];
          if (t) { document.activeElement?.blur?.(); t.focus(); }
        }, [k, fieldIdx]);
        await shot(name + '-kb');
        await closePop();
      };
      try {
        await open('panel_quiz');
        await clickQ('#pb-form-seg [data-f="one"]'); await c.waitForTimeout(500);
        await fill({ panels: IP_A.map((a, i) => ({ label: a, pq: IP_B[i], answer: IP_C[i], pts: '' })) }, [5, 2]); await c.waitForTimeout(700);
        await popAt(8, 's1-2x5', 2);
        await popAt(3, 's1b-2x5-4', 0);
        await fill({ panels: IP_A.map((a, i) => ({ label: a, pq: IP_B[i], answer: IP_C[i], pts: '' })) }, [2, 5]); await c.waitForTimeout(700);
        await popAt(7, 's2-5x2', 2);
        await clickQ('#pb-front-seg [data-front="q"]'); await c.waitForTimeout(500);
        await fill({ panels: QS.map((q, i) => ({ label: '', pq: q, answer: QA[i], pts: '' })) }, [3, 3]); await c.waitForTimeout(700);
        await popAt(4, 's3-3x3q', 1);
        await clickQ('#pb-front-seg [data-front="a"]'); await c.waitForTimeout(300);
        await fill({ panels: Array.from({ length: 49 }, (_, i) => ({ label: i % 3 ? '' : IP_A[i % 10], pq: '', answer: MULTI[i % 9], pts: '' })) }, [7, 7]); await c.waitForTimeout(800);
        await popAt(24, 's4-7x7', 2);
        await clickQ('#pb-form-seg [data-f="many"]'); await c.waitForTimeout(800);
        await c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '消して切り替え')?.click()); await c.waitForTimeout(600);
        await fill({ q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })) }, [3, 3]); await c.waitForTimeout(700);
        await popAt(2, 's5-many', 0);
      } catch (e) { console.log('STOP panel', mode, w, e.message.slice(0, 200)); }
      try {
        await c.goto(APP); await c.waitForTimeout(800);
        await open('choice');
        await c.evaluate(() => { const items = ['アメリカ館', 'イタリア館（ミケランジェロの彫刻が来た）', 'フランス館', '住友館']; items.forEach((t, i) => { const el = document.querySelectorAll('#creator-form-container .choice-text-input')[i]; if (el) { el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); } }); const a = document.getElementById('ig-rows'), b = document.getElementById('ig-cols'); if (a && b) { a.value = 2; b.value = 2; b.dispatchEvent(new Event('change', { bubbles: true })); } });
        await c.waitForTimeout(700);
        await popAt(2, 's6-choice', 0, '#ig-wrap .pbg-cell[data-i]');
      } catch (e) { console.log('STOP choice', mode, w, e.message.slice(0, 200)); }
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  await b.close();
})();
