// 確認用: 解答者の盤 — 開いたマスは場所と色だけ、押すと答え（2027-01-01 持ち主「座標だけ示されて、そこ押すとなんだったか表示する形」）
//   1対1（表 なし・見出し・問題文、取ったマス 済）・ジャンル×点・多答（口頭・手書き） × 2×5・7×7・形を決めていない9枚 × 縦向き・横向き・PC × 早押しあり／なし × 会場・スマホだけ・手元にモニター
//   落とすもの: 開いたマスの中の字や絵・押しても答えが全部出ない・出た答えが切れる／画面の外・押した時や開いた時に盤が動く・開いたマスを押して選択が変わる・まだ開いていない答えが画面にある・上の題や帯が切れる・画面ごと動く・まだ開いていないマスの字が切れる（390×460 はリハーサルの小さな枠）
//   盤の中身は本物の部屋へ書く形（PanelBoard.newGame → payload）から。出力: 全部よければ「player board ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const FORMS = [['1対1なし', { form: 'one', front: 'none' }], ['1対1見出し', { form: 'one', front: 'a' }], ['1対1問題文', { form: 'one', front: 'q', pts: 10 }], ['1対1済', { form: 'one', front: 'none', conf: { panelOpen: 'done' } }],
  ['ジャンル×点', { form: 'board' }], ['多答', { form: 'many' }], ['多答手書き', { form: 'many', write: true }]];
const SIZES = { one: [[2, 5], [7, 7], [0, 9]], many: [[2, 5], [7, 7], [0, 9]], board: [[4, 4], [5, 6]] };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = []; let n = 0;
  const run = async (w, h, bz) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((bz) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: bz ? 'buzz' : 'turn' }, questions: [{ type: 'multi_oral', q: 'x', panel: true, panelSay: true, c: ['a'], correct: ['a'], panels: [{ label: '', answer: 'a' }], design: {} }] }); }, bz);
    await p.waitForTimeout(900);
    const room = await p.evaluate(() => App.State.currentRoomId);
    await p.evaluate((room) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1000);
    const me = await p.evaluate(r => Object.entries(window.__fakeDb._get(`rooms/${r}/players`) || {}).find(([k, v]) => v.name === 'あなた')[0], room);
    for (const where of ['venue', 'phone', 'mon']) {
      if (where === 'mon' && w === 1280) continue;
      await p.evaluate(([room, where]) => window.__fakeDb.ref(`rooms/${room}/status`).update({ step: 'panelboard', qIndex: 0, t: Date.now(), playMode: where === 'venue' ? 'venue' : 'phone', playerMonitor: where === 'mon', pb: { theme: 'x', panels: [{ label: '' }], seq: 0 } }), [room, where]);
      await p.waitForFunction((mon) => document.querySelector('#player-panelboard .pbp-panel') && document.body.classList.contains('pl-mon') === mon, where === 'mon'); await p.waitForTimeout(250);
      for (const [name, F] of FORMS) for (const [R, C] of SIZES[F.form]) {
        if (bz && F.write) continue; // 手書きは順番か指名
        const tag = `${w}×${h} ${name} ${R ? `${R}×${C}` : `${C}枚`}${bz ? ' 早押し' : ''} ${where}`;
        n++;
        const r = await p.evaluate(([room, me, F, R, C, bz, where]) => {
          const PB = App.PanelBoard, N = (R || 1) * C, out = [];
          const long = ['ケンタッキーフライドチキン', 'はま寿司', 'ドトールコーヒーショップ', '牛角', 'グレートブリテン及び北アイルランド連合王国'];
          const A = Array.from({ length: N }, (_, i) => `${long[i % 5]}${i + 1}号（ファスト ${i + 1}位）`);
          const q = { type: F.write ? 'multi_written' : 'multi_oral', q: '飲食店チェーン店舗数ランキング（7大ジャンルの7位まで）', panel: true, panelSay: F.form === 'many' || null, panelStyle: F.form === 'board' ? 'board' : null, panelFront: F.form === 'one' ? F.front : null, design: R && F.form !== 'board' ? { gridRows: R, gridCols: C } : {},
            panels: A.map((a, i) => F.form === 'board' ? { label: `ジャンル${i % C + 1}`, pts: (Math.floor(i / C) + 1) * 10, pq: '問題', answer: a } : { label: F.front === 'a' ? `見出しその${i + 1}` : '', pq: `これは何番目の問題でしょう ${i + 1}`, answer: a, pts: F.pts || '' }) };
          PB.seal(q);
          const mode = bz ? 'buzz' : 'turn', P = { [me]: { name: 'あなた' }, x: { name: '営業部の田中' } };
          const pick = () => JSON.stringify(window.__fakeDb._get(`rooms/${room}/players/${me}/pbPick`) || null);
          const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
          const rect = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width }; };
          const seen = (e) => !!e && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
          const cells = () => $$('#player-panelboard :is(.pbp-panel, .pbs-dot)');
          const at = () => cells().map(e => { const r = rect(e); return [r.l, r.t, r.r, r.b].map(v => Math.round(v)).join(); }).join(' ');
          const moved = (a, b) => { const x = a.split(' '), y = b.split(' '), k = x.findIndex((v, i) => v.split(',').some((n, j) => Math.abs(n - (y[i] || '').split(',')[j]) > 1.01)); return k < 0 ? '' : `${k + 1}番 ${x[k]} → ${y[k]}`; }; // 1px の丸めは動きに数えない
          const over = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
          const flow = (F.write && innerHeight > innerWidth) || (F.form === 'many' && where === 'mon' && innerHeight > innerWidth); // 盤の下に書く板やモニターが続く形は、画面を動かして見る
          let first = null;
          const order = [N - 1, 1, 0]; // 右下・左上のマスも
          for (const [k, S] of [{ o: 0 }, { o: 1 }, { o: 3, mine: true, closed: F.form !== 'many' }, { o: 3, fin: true }].entries()) {
            const pb = PB.newGame(q, { mode, ...(F.conf || {}) }); pb.colors = {};
            order.slice(0, S.o).forEach((i, j) => { const id = j % 2 ? me : 'x'; PB.take(pb, i, id, P[id].name); pb.colors[id] = j % 2; PB.settle(pb, { idx: i, ok: true, name: P[id].name, pid: id, pts: 10 }); });
            if (S.closed) { pb.status[2] = { r: 'closed' }; }
            if (S.fin) pb.finished = pb.revealAll = true;
            const st = { step: 'panelboard', qIndex: 0, playMode: where === 'venue' ? 'venue' : 'phone', playerMonitor: where === 'mon', ...PB.payload(pb, { i: 0, mode, ans: S.fin ? null : S.mine ? me : 'x', chooser: null, players: P }) };
            const draw = () => { window._pbTap = null; window._pbLocalPick = null; window._pbLocalAim = null; renderPlayerPanelBoard(JSON.parse(JSON.stringify(st)), { name: 'あなた', isAlive: true }); };
            draw();
            const no = (t) => out.push(`${k}: ${t}`), base = at();
            // 盤は、開いても番が変わっても動かない（早押しの終わりはボタンの場所が無くなる）
            if (first === null) first = base; else if (moved(first, base) && !(bz && S.fin)) no(`開くと盤が動く ${moved(first, base)}`);
            // 上の行が切れない・画面ごと動かない・盤が画面の外に出ない・重ならない
            const bar = rect($('#player-status-bar')), th = $('.pbp-theme'), stt = $('.pbp-seat') || $('.pbp-status'), body = $('.pbp-grid') || $('.pbs-map');
            if (bar.t < -1 || (seen(th) && rect(th).t < bar.b - 1) || rect(stt).t < bar.b - 1) no('上の行が切れる');
            if (!flow && document.scrollingElement.scrollHeight > innerHeight + 1) no(`画面ごと動く ${document.scrollingElement.scrollHeight}>${innerHeight}`);
            if (!flow && (rect(body).b > innerHeight + 1 || rect(body).r > innerWidth + 1)) no('盤が画面の外');
            if (!F.front || F.front === 'none') if (F.form !== 'many' && innerHeight !== 460 && body.scrollHeight > body.clientHeight + 1) no('字のない盤が1画面に入らない');
            // まだ開いていないマスの表の字が、途中で切れない（長い時は5行までで「…」）・マスからはみ出ない
            cells().filter(e => !e.classList.contains('is-open')).forEach(e => { const l = e.querySelector('.pbp-label'); if (!l || !l.textContent.trim()) return; const lh = parseFloat(getComputedStyle(l).lineHeight), a = rect(l), c = rect(e), lines = Math.round(l.clientHeight / lh); if (a.b > c.b - 1 || a.t < c.t || (l.scrollHeight > l.clientHeight + 2 && lines < 5)) no(`表の字が切れる「${l.textContent.slice(0, 6)}」`); });
            [['題', th], ['帯', stt], ['凡例', $('.pbp-legend')], ['答え', $('.pbp-ans')]].forEach(([t, e]) => { if (seen(e) && rect(e).b > rect(e).t && !(where === 'mon' && t === '答え') && over(rect(e), rect(body)) && !flow) no(`${t}と盤が重なる`); });
            if (seen($('.pbp-legend')) && seen($('.pbs-tip')) && over(rect($('.pbp-legend')), rect($('.pbs-tip')))) no('凡例と答えが重なる');
            // 多答: 今開いた答え（一覧の一番上）が、一覧の下の端で切れない（縦向き。2027-01-01 持ち主）
            const now = $('.pbs-row.is-new'); if (now && seen(now) && !F.write && where !== 'mon' && innerHeight > innerWidth && innerHeight !== 460) { const a = rect(now), c = rect($('.pbs-list')); if (a.b > c.b + 1) no(`今開いた答えが切れる ${Math.round(a.b - c.b)}px`); }
            // まだ開いていない答えは、送る中身にも画面にも無い
            const open = cells().filter(e => e.classList.contains('is-open')), want = S.fin ? N : S.o + (S.closed ? 1 : 0);
            if (open.length !== want) { no(`色だけのマスの数 ${open.length}（${want}のはず）`); continue; }
            const sent = JSON.stringify(st), html = $('#player-panelboard').innerHTML;
            A.forEach((a, i) => { if (!S.fin && !order.slice(0, S.o).includes(i) && !(S.closed && i === 2) && (sent.includes(a) || html.includes(a.replace(/（.*/, '')))) no(`${i + 1}番の答えが漏れる`); });
            // 開いたマスは色だけ
            open.forEach(e => { if (e.textContent.trim() || e.children.length) no(`開いたマスに中身「${e.textContent.trim().slice(0, 8)}」`); });
            const colors = new Set(open.map(e => getComputedStyle(e).backgroundColor)); if (S.o === 3 && colors.size < 2) no('取った人の色が分かれない');
            if (!seen(body)) { if (F.write && where === 'mon') continue; no('盤が見えない'); continue; }
            // 押すと答え
            const ids = open.map(e => +e.dataset.i), try_ = S.fin ? [ids[0], ids[4 % ids.length], ids[ids.length - 1]] : ids;
            try_.forEach(i => {
              draw(); const p0 = pick(), cell = () => cells().find(e => +e.dataset.i === i);
              if (cell().classList.contains('is-pick')) cell().click(); // もう出ている（今開いたマス）
              cell().click();
              const tip = $('.pbs-tip'), t = (s) => (tip.querySelector(s) || {}).textContent || '', done = !!F.conf && !S.fin, m = A[i].match(/^(.*)（(.*)）$/);
              if (!seen(tip)) return no(`${i + 1}番を押しても答えが出ない`);
              if (done && pb.last.idx !== i ? !t('b') : t('b') !== m[1] || t('small') !== m[2]) no(`${i + 1}番の答えが違う「${t('b')}／${t('small')}」`);
              if (!cell().classList.contains('is-pick')) no(`${i + 1}番に印が付かない`);
              else if (!/^rgb\(255, 255, 255\)/.test(getComputedStyle(cell()).boxShadow)) no(`${i + 1}番の枠が白でない`);
              const r = rect(tip); if (r.l < -1 || r.r > innerWidth + 1 || r.t < bar.b - 1 || (!flow && r.b > innerHeight + 1)) no(`${i + 1}番の答えが画面の外`);
              [tip, ...tip.children].forEach(e => { if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2 || /ellipsis/.test(getComputedStyle(e).textOverflow)) no(`${i + 1}番の答えが切れる`); });
              if (where !== 'mon' && seen($('.pbp-status')) && over(r, rect($('.pbp-status')))) no(`${i + 1}番の答えが帯に重なる`);
              if (moved(base, at())) no(`${i + 1}番を押すと盤が動く`);
              if (pick() !== p0) no(`${i + 1}番を押すと選択が変わる`);
              cell().click(); if (seen($('.pbs-tip')) || moved(base, at())) no(`${i + 1}番をもう一度押しても閉じない`);
            });
            // 自分の番は、開いていないマスを今までどおり選べる（多答は狙い）
            if (S.mine) { draw(); const i = 3, c = cells().find(e => +e.dataset.i === i); if (c && !c.classList.contains('is-open')) { c.click(); const v = window.__fakeDb._get(`rooms/${room}/players/${me}/pbPick`) || {}; if (v.idx !== i || !!v.aim !== (F.form === 'many')) no(`選べない ${JSON.stringify(v)}`); window.__fakeDb.ref(`rooms/${room}/players/${me}/pbPick`).set(null); } }
          }
          return [...new Set(out)];
        }, [room, me, F, R, C, bz, where]);
        if (r.length) bad.push(`${tag}: ${r.slice(0, 6).join('・')}${r.length > 6 ? ` ほか${r.length - 6}` : ''}`);
        if (process.env.SHOTDIR) await p.screenshot({ path: `${OUT}/${tag.replace(/ /g, '-')}.png` });
      }
    }
    await ctx.close();
  };
  const jobs = []; for (const [w, h] of [[393, 646], [390, 844], [375, 667], [390, 460], [844, 390], [667, 375], [1280, 800]]) for (const bz of [false, true]) jobs.push([w, h, bz]);
  if (process.env.HALF) jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % 2 === Number(process.env.HALF))); // 早押しなし（0）・あり（1）に分けて流す
  let k = 0; await Promise.all([0, 1, 2].map(async () => { while (k < jobs.length) await run(...jobs[k++]); }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `player board NG ${bad.length}/${n}` : `player board ok ${n}`);
})();
