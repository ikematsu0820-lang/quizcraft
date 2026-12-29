// 確認用: 問題を「別のセットへ」送る時と「他セットから追加」のセットの選び方（2026-12-29 持ち主 6つとも はい）
//   フォルダごと（今のセットのフォルダから）・‹ で上へ・9つ以上は名前で探す・最近3つ・コピー／移動は下に止める
//   結果の文字を出す。写真は out/send_pick-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'send'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'http://localhost:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require('playwright');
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

const M = (p) => p.evaluate(() => {
  const ov = document.getElementById('sm-overlay'); if (!ov) return 'none';
  const r = (el) => { if (!el) return '-'; const b = el.getBoundingClientRect(); return `h${Math.round(b.height)}`; };
  const cs = (el, ks) => el ? ks.map(k => getComputedStyle(el)[k]).join(' ') : '-';
  const row = ov.querySelector('.sm-set'), on = ov.querySelector('.sm-set.on'), fold = ov.querySelector('.qd-fold'), up = ov.querySelector('.qd-up'), find = ov.querySelector('.sm-find'), seg = ov.querySelector('.ss-seg button'), segOn = ov.querySelector('.ss-seg button.on'), grp = ov.querySelector('.qd-grp');
  const left = [...ov.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return parseFloat(s.borderLeftWidth) > 0 && parseFloat(s.borderRightWidth) === 0 || /inset \d+px 0px 0px/.test(s.boxShadow); }).map(e => e.className).slice(0, 5);
  return `行 ${r(row)} 選んだ行 ${cs(on, ['backgroundColor', 'color'])} フォルダ ${r(fold)} 上へ ${r(up)} 探す ${r(find)}:${find ? find.placeholder : '-'} 切替 ${r(seg)} 選んだ切替 ${cs(segOn, ['backgroundColor', 'color'])} 見出し ${grp ? grp.textContent + ' ' + cs(grp, ['color', 'fontSize']) : '-'} 左の線 ${left.join(',') || 'なし'}`;
});
const log = [];
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [375, 667], [1280, 800]]) {
    const mob = w < 768;
    const ctx = await b.newContext(mob ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => log.push('ERR ' + e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const sets = await p.evaluate(seed);
    await p.evaluate((c) => { window.App.State.editingSetId = 'kc'; window.App.Creator.loadSet('kc', c); }, sets.kc); await p.waitForTimeout(1200);
    const shot = (n) => p.screenshot({ path: `${OUT}/pick-${w}-${n}.png` });
    if (mob) {
      await p.evaluate(() => window.App.CreatorMobile.showList && window.App.CreatorMobile.showList()); await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(900);
    } else {
      await p.evaluate(() => document.getElementById('cp-pick').click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelectorAll('#cp-qlist .cp-qrow')[0].click()); await p.waitForTimeout(300);
      await p.evaluate(() => document.getElementById('cp-send').click()); await p.waitForTimeout(900);
    }
    await shot('1-open'); log.push(`${w} 開いた ${await M(p)}`);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(250);
    await shot('2-top'); log.push(`${w} 一番上 ${await M(p)}`);
    await p.fill('#sm-overlay .sm-find', 'スポーツ'); await p.waitForTimeout(250);
    await shot('3-find');
    await p.fill('#sm-overlay .sm-find', 'あいうえお'); await p.waitForTimeout(250);
    await shot('3b-none');
    await p.fill('#sm-overlay .sm-find', ''); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ›早押し"]').click()); await p.waitForTimeout(200);
    await shot('4a-before');
    const y0 = await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set')].map(x => Math.round(x.getBoundingClientRect().top)).join(','));
    await p.evaluate(() => { const x = document.querySelectorAll('#sm-overlay .sm-set[data-key="k_s1"]'); x[x.length - 1].click(); document.activeElement && document.activeElement.blur(); }); await p.waitForTimeout(400);
    const y1 = await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set')].map(x => Math.round(x.getBoundingClientRect().top)).join(','));
    await shot('4-picked'); log.push(`${w} 選んだ ${await M(p)} | 行の位置 ${y0 === y1 ? '動かない' : y0 + ' → ' + y1}`);
    await p.evaluate(() => document.querySelector('#sm-overlay [data-how="move"]').click()); await p.waitForTimeout(250);
    await shot('4b-move');
    await p.evaluate(() => App.SetMerge.close()); await p.waitForTimeout(200);
    await p.evaluate(() => App.SetSend.picking && App.SetSend.stop()); await p.waitForTimeout(300);
    await p.evaluate(() => App.SetMerge.open()); await p.waitForTimeout(900);
    await shot('5-merge'); log.push(`${w} 他セットから追加 ${await M(p)}`);
    await ctx.close();
  }
  // コピーの名前: 保存したセットの一覧
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const ctx = await b.newContext(w < 768 ? { viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => log.push('ERR ' + e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => {
      window.App.State.currentShowId = 'S';
      const q = [{ type: 'free_oral', q: 'Q', correct: ['A'] }]; const now = Date.now();
      const T = ['早押しクイズ④芸能テレビ映画編', '早押しクイズ④芸能テレビ映画編（コピー）', '早押しクイズ④芸能テレビ映画編（コピー2）', '今年の漢字', '今年の漢字（コピー）', '【コピー】ロゴの当てっこ', 'ロゴの当てっこ'];
      const sets = {}; T.forEach((t, i) => { sets['k' + i] = { title: t, createdAt: now - i * 1000, config: { mode: 'buzz' }, questions: q }; });
      window.__fakeDb.ref('saved_sets/S').set(sets);
    });
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}/copyname-${w}.png` });
    log.push(`${w} コピー名 ` + await p.evaluate(() => [...document.querySelectorAll('#saved-items-view *')].filter(e => e.children.length === 0 && /コピー/.test(e.textContent)).map(e => `${e.textContent.trim()}[${e.scrollWidth > e.clientWidth + 1 ? '切れる' : '全部見える'}]`).join(' / ')));
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'log-pick.txt'), log.join('\n'));
  console.log(log.join('\n'));
  await b.close();
})();
