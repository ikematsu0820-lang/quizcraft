// 作業用（dev・main に入れない）: 「選ぶ」まわりの案をその場で当てて撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'send'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://localhost:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require('playwright');
const CSS = `
/* 案: スマホの丸は番号の下（文字の幅を変えない） */
#cs-screen.cs-picking .cs-card-in { grid-template-columns: 3.6em minmax(0, 1fr) !important; align-items: stretch !important; }
#cs-screen.cs-picking .ss-dot { position: absolute; left: 16px; top: 54px; margin: 0; }
/* 案: 下の帯は 削除・別のセットへ を半分ずつ。0問でも帯の場所は空けたまま */
#cs-screen.cs-picking.cs-pick0 .cs-newbar { display: flex !important; }
#cs-screen.cs-picking .cs-newbar > .pp-del, #cs-screen.cs-picking .cs-newbar > .cs-send { display: block !important; flex: 1 1 0; }
#cs-screen.cs-picking.cs-pick0 .cs-newbar > * { visibility: hidden; }
.pp-del { display: none; height: 48px; border: none; border-radius: var(--r-ctl, 8px); background: var(--cs-s2); color: var(--cs-text); font: 400 var(--fs-md) var(--cs-body); }
/* 案: 写す／移す（スマホ）は ほかの切り替えと同じ金の文字と薄い金 */
@media (max-width: 767px) { #sm-overlay .ss-seg button { min-height: 44px; } #sm-overlay .ss-seg button.on { background: var(--qc-accent-soft); color: var(--qc-accent); } }
/* 案: PC 開いた問題の ＋ で上の行の高さが変わらないように */
#creator-view #cp-center-head { min-height: 36px; }
/* 案: PC 選んだ行はスマホと同じ薄い金と金の丸。丸は行の頭（並べ替えのつまみの場所） */
#creator-view.cp-on #cp-left.cp-picking .cp-qrow { padding-left: 32px; }
#creator-view.cp-on #cp-left .cp-qrow.cs-picked, #creator-view.cp-on #cp-left .cp-qrow.cs-picked:hover { background: var(--qc-accent-soft); }
#creator-view.cp-on #cp-left .cp-qrow .ss-dot { position: absolute; left: 6px; top: 50%; margin: -11px 0 0; background: var(--qc-s3); color: transparent; }
#creator-view.cp-on #cp-left .cp-qrow.cs-picked .ss-dot { background: var(--qc-accent); color: var(--qc-accent-ink); }
#creator-view.cp-on #cp-left .cp-picking-hd { color: var(--qc-accent); font-family: var(--cs-disp); font-size: var(--fs-lg); font-weight: 400; }
/* 案: PC 一覧の下は 削除・別のセットへ を半分ずつ。0問でも場所は空けたまま */
#cp-left .pp-pcbar { display: none; gap: 8px; margin-top: 8px; flex: 0 0 auto; }
#cp-left.cp-picking .pp-pcbar { display: flex; }
#cp-left.cp-picking #cp-send { display: none !important; }
#cp-left .pp-pcbar button { flex: 1 1 0; min-height: 44px; border: none; border-radius: var(--r-ctl, 8px); font: 400 var(--fs-sm) var(--cs-body); cursor: pointer; }
#cp-left .pp-pcbar .pp-pcdel { background: var(--qc-s2); color: var(--qc-text); }
#cp-left .pp-pcbar .pp-pcsend { background: var(--qc-accent); color: var(--qc-accent-ink); font-weight: 500; }
#cp-left .pp-pcbar.pp0 button { visibility: hidden; }
`;
const PATCH = () => {
  const SS = App.SetSend;
  const del = () => {
    const qs = App.Data.createdQuestions; const n = SS.pickedNow().length;
    SS.pickedNow().forEach(q => { const i = qs.indexOf(q); if (i >= 0) qs.splice(i, 1); });
    SS.picking = false; SS.picked = [];
    SS.redraw();
    const u = document.querySelector('#cs-screen .cs-undo');
    if (u && document.getElementById('cs-screen').offsetParent !== null) { u.querySelector('span').textContent = `${n}問を削除しました`; u.classList.remove('hidden'); }
    const pu = document.getElementById('cp-undo');
    if (pu && document.getElementById('cp-left')?.offsetParent) { pu.querySelector('span').textContent = `${n}問を削除`; pu.classList.remove('hidden'); }
  };
  const d0 = SS.decorate.bind(SS);
  SS.decorate = function (box) {
    d0(box);
    const scr = document.getElementById('cs-screen'); if (!scr) return;
    const btn = scr.querySelector('.cs-pickbtn'); if (btn) btn.textContent = this.picking ? '完了' : '選択';
    const bar = scr.querySelector('.cs-newbar');
    if (bar && !bar.querySelector('.pp-del')) { bar.insertAdjacentHTML('beforeend', '<button type="button" class="pp-del">削除</button>'); bar.querySelector('.pp-del').onclick = del; bar.appendChild(bar.querySelector('.cs-send')); }
  };
  const d1 = SS.decoratePc.bind(SS);
  SS.decoratePc = function (box) {
    d1(box);
    const left = document.getElementById('cp-left'); if (!left) return;
    const btn = document.getElementById('cp-pick'); if (btn) btn.textContent = this.picking ? '完了' : '選択';
    const hd = left.querySelector('.cp-col-head > span');
    if (hd) { hd.textContent = this.picking ? `${this.pickedNow().length}問` : '問題一覧'; hd.classList.toggle('cp-picking-hd', this.picking); }
    let bar = left.querySelector('.pp-pcbar');
    if (!bar) {
      left.insertAdjacentHTML('beforeend', '<div class="pp-pcbar"><button type="button" class="pp-pcdel">削除</button><button type="button" class="pp-pcsend">別のセットへ</button></div>');
      bar = left.querySelector('.pp-pcbar');
      bar.querySelector('.pp-pcdel').onclick = del;
      bar.querySelector('.pp-pcsend').onclick = () => SS.openDest();
    }
    bar.classList.toggle('pp0', !this.pickedNow().length);
  };
  SS.redraw();
};
const seed = (n) => {
  window.App.State.currentShowId = 'S';
  try { sessionStorage.setItem('qs_show_id', 'S'); } catch (e) { }
  const F = (q, a) => ({ type: 'free_oral', q, correct: [a], layout: 'standard', align: 'center', cAlign: 'left', design: { themeKey: 'studio' } });
  const now = 1798000000000;
  const qs = []; for (let i = 1; i <= n; i++) qs.push(F(`スポーツの問題${i}。ここは少し長めの問題文にして2行に折り返すかを見る？`, `答え${i}`));
  const sets = {
    kc: { title: '早押し スポーツ', createdAt: now, config: { mode: 'buzz' }, questions: qs },
    k1: { title: '早押し 芸能', createdAt: now - 1, config: { mode: 'buzz' }, questions: [F('芸能1？', 'B1')] },
    k2: { title: 'ロゴの当てっこ', createdAt: now - 2, config: { mode: 'normal', slideshow: true }, questions: [F('ロゴ', 'ロゴ1')] },
    k5: { title: '数字で振り返る', createdAt: now - 5, config: { mode: 'normal', nearPin: true }, questions: [F('税率は？', '10')] },
  };
  window.__fakeDb.ref('saved_sets/S').set(JSON.parse(JSON.stringify(sets)));
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = window.App.Dashboard.buildSetMeta(s); });
  window.__fakeDb.ref('saved_sets_meta/S').set(meta);
  return sets;
};
const R = (p, sels) => p.evaluate((sels) => {
  const o = {};
  sels.forEach(s => { const el = document.querySelector(s); if (!el) { o[s] = 'none'; return; } const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); o[s] = cs.display !== 'none' && r.height ? `y${Math.round(r.top)} h${Math.round(r.height)} w${Math.round(r.width)}${cs.visibility === 'hidden' ? ' 隠' : ''}` : '出ていない'; });
  return o;
}, sels);
const log = [];
const L = (k, v) => { log.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };
const open = async (b, w, h, mobile, n) => {
  const ctx = await b.newContext(mobile ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => L('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(900);
  await p.addStyleTag({ content: CSS });
  const sets = await p.evaluate(seed, n);
  await p.evaluate((c) => window.App.Creator.loadSet('kc', c), sets.kc); await p.waitForTimeout(1000);
  await p.evaluate(PATCH); await p.waitForTimeout(300);
  return { ctx, p };
};
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [375, 667]]) {
    const tag = `new-m${w}`;
    const { ctx, p } = await open(b, w, h, true, 8);
    await p.evaluate(() => window.App.CreatorMobile.showList && window.App.CreatorMobile.showList()); await p.waitForTimeout(600);
    const S = ['#cs-screen .cs-newbar', '#cs-screen .cs-send', '#cs-screen .pp-del', '#cs-screen .cs-card', '#cs-screen .cs-card:nth-child(2)'];
    L(`${tag} 一覧`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-1-list.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(400);
    L(`${tag} 選択0`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-2-pick0.png` });
    await p.evaluate(() => { const c = document.querySelectorAll('#cs-screen .cs-card .cs-card-in'); c[1].click(); c[2].click(); }); await p.waitForTimeout(300);
    L(`${tag} 選択2`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-3-pick2.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k1"]').click()); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${tag}-5-dest-on.png` });
    await p.evaluate(() => App.SetMerge.close()); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#cs-screen .pp-del').click()); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${tag}-6-deleted.png` });
    await ctx.close();
  }
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    const tag = `new-p${w}`;
    const { ctx, p } = await open(b, w, h, false, 20);
    const S = ['#cp-center-head', '#cp-ins', '#question-text', '#cp-qlist', '.pp-pcbar'];
    L(`${tag} 新しい問題`, await R(p, S));
    await p.evaluate(() => App.CreatorDesktop.openQuestion(1)); await p.waitForTimeout(600);
    L(`${tag} 開いた問題`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-2-open.png` });
    await p.evaluate(() => document.getElementById('cp-ins').click()); await p.waitForTimeout(500);
    L(`${tag} ＋の後`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-3-plus.png` });
    await p.evaluate(() => document.getElementById('cp-pick').click()); await p.waitForTimeout(400);
    L(`${tag} 選択0`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-4-pick0.png` });
    await p.evaluate(() => { const r = document.querySelectorAll('#cp-qlist .cp-qrow'); r[1].click(); r[3].click(); }); await p.waitForTimeout(300);
    await p.mouse.move(w - 10, h - 10);
    L(`${tag} 選択2`, await R(p, S));
    await p.screenshot({ path: `${OUT}/${tag}-5-pick2.png` });
    await p.evaluate(() => document.querySelector('.pp-pcdel').click()); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${tag}-6-deleted.png` });
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'log-new.txt'), log.join('\n'));
  console.log(log.join('\n'));
  await b.close();
})();
