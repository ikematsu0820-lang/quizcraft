// 作業用（dev・main には入れない）: 「別のセットへ」の送り先選びを撮る。TAG=before|after、APP_URL で撮る版を選ぶ
const path = require('path'); const fs = require('fs');
const TAG = process.env.TAG || 'after';
const OUT = path.join(__dirname, 'out', 'sendpick'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ('file://' + path.resolve(__dirname, '../../index.html'));
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  window.App.State.currentShowId = 'S';
  try { sessionStorage.setItem('qs_show_id', 'S'); } catch (e) { }
  const F = (q, a) => ({ type: 'free_oral', q, correct: [a], layout: 'standard', align: 'center', cAlign: 'left', design: { themeKey: 'studio' } });
  const W = (q, a) => Object.assign(F(q, a), { type: 'free_written' });
  const now = 1798000000000; let t = 0;
  const S = (title, folder, config, n, w) => ({ title, folder: folder || undefined, createdAt: now - (t++) * 1000, config, questions: Array.from({ length: n }, (_, i) => (w ? W : F)(`${title}${i + 1}？`, 'A')) });
  const Y = '2026年年末クイズ', H = Y + '›早押し', V = '【検証】', L = '2025年年末クイズ';
  const buzz = { mode: 'buzz' }, slide = { mode: 'normal', slideshow: true }, near = { mode: 'normal', nearPin: true };
  const sets = {
    kc: S('早押しクイズ⑧好み全部入り編', H, buzz, 3),
    k_g1: S('G①/タイムショック', Y + '›タイムショック', slide, 1, true),
    k_yt: S('横取りタイムショック', Y + '›タイムショック', slide, 1, true),
    k_v1: S('【検証】自動で進む', V, slide, 2, true),
    k_v2: S('【検証】タイムショック風 2026-12-25', V, slide, 12, true),
    k_v3: S('【スライドショー】一問一答・3問', V, slide, 3, true),
    k_n1: S('【数字予想】一番近い人・ピタリ賞あり', V, near, 2),
    k_v4: S('【一問一答】早押し・口頭・長い正解', V, buzz, 2),
    k_s6: S('早押しクイズ⑥12月編', H, buzz, 39),
    k_s4: S('早押しクイズ④芸能テレビ映画編', H, buzz, 34),
    k_s5: S('早押しクイズ⑤Z世代若者編', H, buzz, 37),
    k_s3: S('早押しクイズ③スポーツ編', H, buzz, 40),
    k_s7: S('早押しクイズ⑦ニュース編', H, buzz, 30),
    k_s2: S('早押しクイズ②音楽編', H, buzz, 28),
    k_s1: S('早押しクイズ①食べ物編', H, buzz, 31),
    k_n2: S('数字で振り返る2026', Y, near, 10),
    k_l1: S('早押し 2025総集編', L, buzz, 50),
    k_l2: S('2025 スポーツ早押し', L, buzz, 25),
    k_l3: S('2025 芸能早押し', L, buzz, 22),
    k_lg: S('ロゴの当てっこ', '', slide, 8, true),
    k_x: S('今年の漢字', '', buzz, 5),
  };
  window.__fakeDb.ref('saved_sets/S').set(JSON.parse(JSON.stringify(sets)));
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { const m = window.App.Dashboard.buildSetMeta(s); if (s.folder) m.folder = s.folder; meta[k] = m; });
  window.__fakeDb.ref('saved_sets_meta/S').set(JSON.parse(JSON.stringify(meta)));
  try { localStorage.setItem('qc_send_recent', JSON.stringify(['k_s3', 'k_g1'])); } catch (e) { }
  return sets;
};
(async () => {
  const b = await chromium.launch();
  const out = [];
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const mob = w < 768;
    const ctx = await b.newContext(mob ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const sets = await p.evaluate(seed);
    await p.evaluate((c) => { window.App.State.editingSetId = 'kc'; window.App.Creator.loadSet('kc', c); }, sets.kc); await p.waitForTimeout(1200);
    if (mob) {
      await p.evaluate(() => window.App.CreatorMobile.showList && window.App.CreatorMobile.showList()); await p.waitForTimeout(600);
      await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(900);
    } else {
      await p.evaluate(() => document.getElementById('cp-pick').click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelectorAll('#cp-qlist .cp-qrow')[0].click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('cp-send').click()); await p.waitForTimeout(900);
    }
    const shot = async (n) => { await p.screenshot({ path: `${OUT}/${TAG}-${w}-${n}.png` }); };
    const names = () => p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set')].map(x => (x.querySelector('.ss-name, .ps-label') || x).textContent.trim()).join('|'));
    await shot('1-open');
    out.push(`${w} open: ${await names()}`);
    out.push(`${w} folders: ` + await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .qd-fold span')].map(x => x.textContent).join('|')));
    const after = await p.evaluate(() => !!document.querySelector('#sm-overlay .qd-up, #sm-overlay .ss-find'));
    if (after) {
      // 上へ
      await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(300);
      await shot('2-up');
      await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(300);
      await shot('3-top');
      out.push(`${w} top: ${await names()}`);
      // 名前で探す
      await p.fill('#sm-overlay .ss-find', 'スポーツ'); await p.waitForTimeout(300);
      await shot('4-find');
      out.push(`${w} find: ${await names()}`);
      await p.fill('#sm-overlay .ss-find', ''); await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ"]').click()); await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ›早押し"]').click()); await p.waitForTimeout(200);
    }
    await p.evaluate(() => { const x = document.querySelector('#sm-overlay .sm-set[data-key="k_s1"]'); x.scrollIntoView({ block: 'center' }); x.click(); document.activeElement && document.activeElement.blur(); }); await p.waitForTimeout(400);
    await shot('5-picked');
    out.push(`${w} picked visible: ` + await p.evaluate(() => { const r = document.querySelector('#sm-overlay .sm-set[data-key="k_s1"]').getBoundingClientRect(); const f = document.querySelector('#sm-overlay .ss-foot'); const ft = f && !f.classList.contains('hidden') ? f.getBoundingClientRect().top : innerHeight; return r.bottom <= ft + 1 ? 'yes' : `no ${Math.round(r.bottom)}>${Math.round(ft)}`; }));
    out.push(`${w} go visible: ` + await p.evaluate(() => { const g = document.querySelector('#sm-overlay .ss-go'); if (!g) return 'none'; const r = g.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 ? 'yes' : 'no'; }));
    await ctx.close();
  }
  console.log(out.join('\n'));
  fs.writeFileSync(`${OUT}/${TAG}.txt`, out.join('\n'));
  await b.close();
})();
