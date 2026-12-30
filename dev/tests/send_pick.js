// 確認用: 問題を「別のセットへ」送る時と「他セットから追加」のセットの選び方（2026-12-29 持ち主 6つとも はい）
//   フォルダごと（今のセットのフォルダから）・‹ で上へ・9つ以上は名前で探す・最近3つ・コピー／移動は下に止める
//   結果の文字を出す。写真は out/send_pick-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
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
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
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
    const openSend = async () => {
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
    };
    const shot = (n) => p.screenshot({ path: `${OUT}/send_pick-${w}-${n}.png` });
    const view = () => p.evaluate(() => {
      const ov = document.getElementById('sm-overlay');
      const t = (s) => [...ov.querySelectorAll(s)].map(x => x.textContent.trim());
      return `up=${t('.qd-up span').join('') || '-'} grp=${t('.qd-grp').join(',') || '-'} folders=${t('.qd-fold > span').join(',') || '-'} sets=${t('.sm-set .sm-name').join(',')}`;
    });
    await openSend();
    await shot('1-open');
    out.push(`${w} open ${await view()}`);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(250);
    await shot('2-top');
    out.push(`${w} top ${await view()}`);
    await p.fill('#sm-overlay .sm-find', 'スポーツ'); await p.waitForTimeout(250);
    await shot('3-find');
    out.push(`${w} find ${await view()}`);
    await p.fill('#sm-overlay .sm-find', 'あいうえお'); await p.waitForTimeout(200);
    out.push(`${w} none=` + await p.evaluate(() => document.querySelector('#sm-overlay .sm-none')?.textContent || '-'));
    await p.fill('#sm-overlay .sm-find', ''); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ"]').click()); await p.waitForTimeout(200);
    out.push(`${w} in2026 ${await view()}`);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ›早押し"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => { const x = document.querySelector('#sm-overlay .sm-set[data-key="k_s1"]:not(:first-child)') || document.querySelectorAll('#sm-overlay .sm-set[data-key="k_s1"]')[0]; x.click(); document.activeElement && document.activeElement.blur(); }); await p.waitForTimeout(400);
    await shot('4-picked');
    out.push(`${w} picked ` + await p.evaluate(() => {
      const ov = document.getElementById('sm-overlay');
      const rows = [...ov.querySelectorAll('.sm-set.on')];
      const f = ov.querySelector('.ss-foot'); const g = ov.querySelector('.ss-go');
      const ft = f.getBoundingClientRect().top; const gr = g.getBoundingClientRect();
      const r = rows[rows.length - 1].getBoundingClientRect();
      return `on=${rows.length} row=${r.bottom <= ft + 1 ? '見える' : '隠れる'} go=${gr.bottom <= innerHeight + 1 && gr.top >= 0 ? '見える' : '見えない'}:${g.textContent}`;
    }));
    await p.evaluate(() => document.querySelector('#sm-overlay .ss-go').click()); await p.waitForTimeout(1000);
    out.push(`${w} sent k_s1=` + await p.evaluate(() => { const q = window.__fakeDb._get('saved_sets/S/k_s1/questions'); return Object.keys(q).length; }) + ' recent=' + await p.evaluate(() => JSON.parse(localStorage.getItem('qc_send_recent')).slice(0, 3).join(',')));
    // もう一度開くと、最近の先頭が今送ったセット
    await openSend();
    out.push(`${w} again ` + await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set')].slice(0, 3).map(x => x.dataset.key).join(',')));
    await p.evaluate(() => App.SetMerge.close());
    await p.evaluate(() => App.SetSend.picking && App.SetSend.stop()); await p.waitForTimeout(300);
    // 他セットから追加: 同じ選び方。選び直すと、さっきのフォルダから
    await p.evaluate(() => App.SetMerge.open()); await p.waitForTimeout(900);
    await shot('5-merge');
    out.push(`${w} merge ${await view()}`);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-up').click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('#sm-overlay .qd-fold[data-f="2026年年末クイズ›タイムショック"]').click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k_g1"]').click()); await p.waitForTimeout(900);
    out.push(`${w} merge pick=` + await p.evaluate(() => document.querySelector('#sm-overlay .sm-qhead b')?.textContent || document.querySelector('#sm-overlay .sm-empty')?.textContent || '-'));
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-backlist').click()); await p.waitForTimeout(900);
    out.push(`${w} merge back ${await view()}`);
    await p.evaluate(() => App.SetMerge.close());
    await ctx.close();
  }
  console.log(out.join('\n'));
  const all = out.join('\n');
  const want = [
    '390 open up=2026年年末クイズ › 早押し grp=最近 folders=- sets=早押しクイズ③スポーツ編,G①/タイムショック,早押しクイズ⑥12月編',
    '390 top up=- grp=最近,保存したセット folders=【検証】,2025年年末クイズ,2026年年末クイズ sets=早押しクイズ③スポーツ編,G①/タイムショック,ロゴの当てっこ,今年の漢字',
    '390 find up=- grp=- folders=- sets=早押しクイズ③スポーツ編,2025 スポーツ早押し',
    '390 none=該当なし',
    '390 in2026 up=2026年年末クイズ grp=最近 folders=タイムショック,早押し sets=早押しクイズ③スポーツ編,G①/タイムショック,数字で振り返る2026',
    '390 picked on=1 row=見える go=見える:早押しクイズ①食べ物編にコピー',
    '390 sent k_s1=32 recent=k_s1,k_s3,k_g1',
    '390 again k_s1,k_s3,k_g1',
    '390 merge pick=G①/タイムショック',
    '390 merge back up=2026年年末クイズ › タイムショック',
    '1280 picked on=1 row=見える go=見える',
    '1280 merge back up=2026年年末クイズ › タイムショック',
  ].filter(s => !all.includes(s));
  console.log(want.length ? 'NG: ' + want.join(' / ') : 'send pick all ok');
  await b.close();
})();
