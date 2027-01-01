// 画面が勝手に動かないか（2027-01-01 持ち主「8つともはい」。出たり消えたりでずれると押し間違える）
//   前と後で同じ場所にあるべき物を測って比べる。動いたら落ちる
//   ・問題の一覧: 選ぶ前・0問・1問で、行の高さと一覧の高さが同じ ・送り先: 選んでも行が動かない
//   ・保存したセット: 編集から戻ると、見ていた所 ・解説: キーボードの上の欄を出さず、浮いた表で書く
//   ・モニターの多答・カードの盤: 「解答中」の札が出ても同じ大きさ ・流れる問題: まもなく・流れている・答えた後・終了で、札とボタンの場所が同じ
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const fs = require('fs');
let ng = 0;
const same = (name, list) => { const ok = list.length > 1 && list.every(x => x === list[0]); if (!ok) ng++; console.log(`${name}: ${ok ? 'ok ' + list[0].slice(0, 90) : 'NG ' + list.map(x => x.slice(0, 160)).join(' → ')}`); };
const check = (name, ok, extra) => { if (!ok) ng++; console.log(`${name}: ${ok ? 'ok' : 'NG'} ${extra || ''}`); };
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


const open = async (b, w, h) => {
  const mob = w < 768;
  const ctx = await b.newContext(mob ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => { ng++; console.log('ERR ' + e.message); });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(900);
  return p;
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const phone = async () => {
    const p = await open(b, 390, 844);
    const sets = await p.evaluate(seed);
    // 問題の一覧で選ぶ
    await p.evaluate((c) => { c.questions.forEach(q => { q.q = 'スポーツの問題。ここは少し長めの問題文にして2行に折り返すかを見る？'; }); App.State.editingSetId = 'kc'; App.Creator.loadSet('kc', c); }, sets.kc); await p.waitForTimeout(1000);
    await p.evaluate(() => App.CreatorMobile.showList && App.CreatorMobile.showList()); await p.waitForTimeout(400);
    const list = () => p.evaluate(() => { const r = (s) => { const x = document.querySelector(s).getBoundingClientRect(); return `${Math.round(x.top)}+${Math.round(x.height)}`; }; return `行 ${[...document.querySelectorAll('#cs-screen .cs-card')].map(c => Math.round(c.getBoundingClientRect().height)).join(',')} 帯の上 ${r('#cs-screen .cs-newbar').split('+')[0]}`; });
    const l = [];
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(300); l.push(await list());
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(300); l.push(await list());
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(300); l.push(await list());
    same('問題の一覧 0問・1問・0問', l);
    await p.evaluate(() => App.SetSend.stop()); await p.waitForTimeout(300);
    same('問題の一覧 選ぶ前の行', [(await list()).split(' 帯')[0], l[0].split(' 帯')[0]]);
    // 送り先を選ぶ
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(900);
    const rows = () => p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set')].map(x => Math.round(x.getBoundingClientRect().top)).join(','));
    const r0 = await rows();
    const at = await p.evaluate(() => { const lim = document.querySelector('#sm-overlay .ss-foot').getBoundingClientRect().top; const v = [...document.querySelectorAll('#sm-overlay .sm-set')].filter(x => x.getBoundingClientRect().bottom <= lim).pop().getBoundingClientRect(); return [v.left + 80, v.top + v.height / 2]; });
    await p.touchscreen.tap(at[0], at[1]); await p.waitForTimeout(400);
    same('送り先を選ぶ', [r0, await rows()]);
    check('送り先を選んだ', await p.evaluate(() => !!document.querySelector('#sm-overlay .sm-set.on')));
    await p.evaluate(() => App.SetMerge.close()); await p.waitForTimeout(300);
    // 解説（一問一答は欄のまま、ほかは浮いた表）
    await p.evaluate(() => { App.Creator.loadSet('x', { title: 'x', config: {}, questions: [{ type: 'choice', q: '問題', c: ['a', 'b', 'c', 'd'], correct: [0], commentary: '解説の文', design: {} }] }); }); await p.waitForTimeout(600);
    await p.evaluate(() => { const S = App.CreatorScript; const c = document.querySelector('#cs-screen .cs-card .cs-card-in'); c && c.click(); }); await p.waitForTimeout(800);
    const note = await p.evaluate(async () => {
      const ta = document.querySelector('#cm-note-row textarea'); if (!ta) return 'no field';
      App.EditDock.open(ta); await new Promise(r => setTimeout(r, 300));
      const pop = document.querySelector('#cs-pop textarea'); if (!pop) return 'no pop';
      const top = Math.round(pop.getBoundingClientRect().top), dock = !!document.getElementById('edit-dock');
      pop.value = '書き足した解説'; pop.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#cs-pop .csp-done').click(); await new Promise(r => setTimeout(r, 400));
      return `${top < 200 ? '上' : '下'} ${dock ? '帯あり' : '帯なし'} ${ta.value || document.querySelector('#cm-note-row textarea')?.value}`;
    });
    check('解説', note === '上 帯なし 書き足した解説', note);
    await p.context().close();
  };
  const saved = async () => {
    const p = await open(b, 390, 700);
    await p.evaluate(seed);
    await p.evaluate(() => { for (let i = 0; i < 30; i++) { const s = { title: 'セット' + i, config: { mode: 'buzz' }, createdAt: 1700000000000 + i, questions: [{ type: 'free_oral', q: 'q', correct: ['a'] }] }; __fakeDb.ref('saved_sets/S/z' + i).set(s); __fakeDb.ref('saved_sets_meta/S/z' + i).set(App.Dashboard.buildSetMeta(s)); } App.Dashboard.openSavedItems(); }); await p.waitForTimeout(900);
    const y = () => p.evaluate(() => String(Math.round(document.querySelector('#saved-items-view > .view-body').scrollTop)));
    await p.evaluate(() => { document.querySelector('#saved-items-view > .view-body').scrollTop = 700; }); await p.waitForTimeout(100);
    const y0 = await y();
    await p.evaluate(() => { App.Dashboard.openItemMenu('z3', 'set'); }); await p.waitForTimeout(300);
    await p.evaluate(() => { App.Sheet && document.querySelector('.qd-cancel')?.click(); App.State.editingSetId = 'z3'; App.Ui.showView(App.Ui.views.creator || 'creator-view'); }); await p.waitForTimeout(300);
    await p.evaluate(() => App.Dashboard.openSavedItems()); await p.waitForTimeout(900);
    same('編集から戻った所', [y0, await y()]);
    check('下まで動いていた', Number(y0) > 300, y0);
    await p.evaluate(() => App.Dashboard.enter()); await p.waitForTimeout(200); await p.evaluate(() => App.Dashboard.openSavedItems()); await p.waitForTimeout(600);
    check('メニューから開くと一番上', (await y()) === '0', await y());
    await p.context().close();
  };
  const monitor = async () => {
    const p = await open(b, 1280, 720);
    const multi = { type: 'multi_oral', q: '東北地方と関東地方の県', c: ['青森', '岩手', '宮城', '秋田', '山形', '福島', '茨城', '栃木', '群馬', '埼玉', '千葉', '東京'], correct: ['青森'] };
    const card = { type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '中野区'], correct: [2, 5] };
    for (const [name, q, base] of [['多答', multi, { revealedMulti: { 0: true } }], ['カード', card, { takenChoices: [0] }]]) {
      const out = [];
      for (const who of [{}, { currentAnswerer: 'p1', currentAnswererName: 'たろう' }, {}]) {
        await p.evaluate(([q, base, who]) => { const V = App.Viewer; if (!q.design) { q.design = {}; App.Themes.apply(q.design, 'classic'); } App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [q]; V.roomId = 'R'; V.render(Object.assign({ step: 'answering', qIndex: 0 }, base, who)); }, [q, base, who]); await p.waitForTimeout(700);
        out.push(await p.evaluate(() => { const it = [...document.querySelectorAll('#viewer-main-text .choice-item, #viewer-main-text .multi-item, #viewer-main-text li')]; const r = (e) => { const x = e.getBoundingClientRect(); return `${Math.round(x.top)}+${Math.round(x.height)}`; }; return `${it.length} ${r(it[0])} ${r(it[it.length - 1])}`; }));
        if (who.currentAnswerer) check(`${name}の札が盤に重ならない`, await p.evaluate(() => { const c = document.getElementById('viewer-answerer-chip').getBoundingClientRect(); return [...document.querySelectorAll('#viewer-main-text .choice-item, #viewer-main-text .multi-item, #viewer-main-text li')].every(e => e.getBoundingClientRect().bottom <= c.top + 1); }));
      }
      same(`モニターの${name}の盤`, out);
    }
    await p.context().close();
  };
  const flow = async () => {
    for (const [w, h] of [[390, 844], [375, 667], [844, 390]]) {
      const p = await open(b, w, h);
      for (const mode of ['pick', 'two', 'grab']) {
        const kind = mode === 'two' ? 'two' : 'pick', grab = mode === 'grab';
        const out = await p.evaluate(async ([kind, grab]) => {
          const F = App.Flow; const q = kind === 'two' ? { q: '湖か国か', c: ['琵琶湖', 'カナダ', '中国'], sides: ['湖', '国'], correct: ['0', '1', '1'] } : { q: 'q', c: ['カナダ', '中国', 'アメリカ', 'ロシア'], correct: [3] };
          document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden');
          const box = document.getElementById('player-input-container'); for (let e = box; e && e.id !== 'player-game-view'; e = e.parentElement) e.classList.remove('hidden');
          const pos0 = F.position; let pos = { i: -1 }, ans = null, st = {}; F.position = () => pos; const res = [];
          const look = (n) => { box.innerHTML = ''; const el = F.mountPlayer(box, q, { kind, grab, hide: grab, pressed: () => false, take: () => { }, status: () => st, now: () => 0, answer: () => ans, send: () => { } }); const o = el.getBoundingClientRect(); const r = (s) => { const x = el.querySelector(s).getBoundingClientRect(); return `${Math.round(x.top - o.top)}+${Math.round(x.height)}`; }; res.push(`${r('.fl-now')} ${r('.fl-keys')}`); return el; };
          look(); pos = { i: 1, frac: 0.3 }; look(); if (grab) st = { takenChoices: [1], takenBy: { 1: '青組' } }; else ans = kind === 'two' ? '01_' : 0; look(); pos = { i: 3, ended: true }; const last = look();
          let thru = ''; if (kind === 'pick' && !grab) { ans = 'T'; const el = look(); thru = el.querySelector('.fl-mine')?.textContent || ''; }
          F.position = pos0; return { res, thru };
        }, [kind, grab]);
        same(`流れる${{ pick: '4択', two: '2択', grab: '4択の早い者勝ち' }[mode]} ${w}x${h}`, out.res);
        if (mode === 'pick') check(`スルーだけの答え ${w}`, out.thru === 'ロシア', out.thru);
      }
      await p.context().close();
    }
  };
  await Promise.all([phone(), saved(), monitor(), flow()]);
  await b.close();
  console.log(ng ? `steady NG ${ng}` : 'steady ok');
  process.exit(ng ? 1 : 0);
})();
