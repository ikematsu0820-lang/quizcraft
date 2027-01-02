// 「第◯問」・途中経過・最終結果・脱落者発表・得点が、どの番組のテーマでも画面いっぱいの板で出るか（2027-01-01 持ち主「第一問みたいなのや、得点途中結果とかも見直してみて」→「3以外よろしく」）
//   ・字が板の外・画面の外に出ない。字と、その後ろの色の差が足りる（前は、答えている人の名前が黄色に隠れていた）
//   ・順位: 6人からは2列で、左を上から下へ、次に右。途中経過と最終結果は同じ並び・同じ大きさ（1位だけ大きくしない）。伏せた行を開いても動かない
//   ・第◯問: 番組のテーマは番組の板。自分で選んだ文字の色・大きさ・動きは効く
//   ・前に保存したセット: 前のテーマの動きのままなら番組の板に、自分で選び直した動きはそのまま
//   SHARD=1/3 で手分け、ONLY=golden で1テーマ、SHOTDIR で写真
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const SHOT = process.env.SHOTDIR ? path.join(__dirname, 'out', process.env.SHOTDIR) : ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number);
const N = ['さくら', 'けんた', 'みさき', 'ゆうた', 'たろう', 'はなこ', 'ひなた', 'りく', 'あおい', 'そうた'], LONG = ['ゆきだるまチーム赤組', 'Christopher', '山田太郎', 'はなこ', 'りく', 'あおい', 'そうたろう君'];
const pl = (n, f, names = N) => Object.fromEntries(names.slice(0, n).map((name, i) => ['p' + i, { name, isAlive: true, totalScore: f(i), periodScore: f(i) }]));
const down = (i) => 100 - i * 10, mid = (o = {}) => ({ step: 'intermediate_ranking', ...o }), fin = (from) => ({ step: 'final_ranking', finalFrom: from });
const el = (a, b) => ({ step: 'elimination', eliminationData: { mode: 'dropout', count: b, survivors: N.slice(0, a).map((name, i) => ({ name, score: 90 - i * 10 })), droppedOut: N.slice(a, a + b).map((name, i) => ({ name, score: 5 - i })) } });
const S = {
  q1: [{ step: 'reveal_q_num' }, pl(4, down)], q12: [{ step: 'reveal_q_num', qNumBase: 11 }, pl(4, down)], q最終: [{ step: 'reveal_q_num', qNumLabel: '最終問題' }, pl(4, down)], q賭け: [{ step: 'reveal_q_num', qNumLabel: '第 12 問　ジャンル: 世界の地理' }, pl(4, down)],
  q長い: [{ step: 'reveal_q_num', qNumLabel: 'スペシャルステージ第100問' }, pl(4, down)], q英: [{ step: 'reveal_q_num', qNumLabel: 'Question 3' }, pl(4, down)],
  途中2: [mid(), pl(2, down)], 途中5: [mid({ rankGains: [{ k: 'p0', g: 10 }, { k: 'p2', g: -10 }] }), pl(5, down)], 途中6: [mid(), pl(6, down)], 途中10: [mid(), pl(10, down)], 途中長い: [mid({ rankGains: [{ k: 'p0', g: 10 }, { k: 'p1', g: -10 }] }), pl(7, i => 1230 - i * 110, LONG)],
  最終2: [fin(1), pl(2, down)], 最終5伏せ: [fin(4), pl(5, down)], 最終5途中: [fin(2), pl(5, down)], 最終5: [fin(1), pl(5, down)], 最終6: [fin(1), pl(6, down)], 最終10伏せ: [fin(4), pl(10, down)], 最終10: [fin(1), pl(10, down)], 最終同点: [fin(1), pl(4, i => [50, 50, 30, 20][i], LONG)],
  脱落2: [el(1, 1), pl(2, down)], 脱落6: [el(4, 2), pl(6, down)], 脱落10: [el(7, 3), pl(10, down)], 脱落長い: [{ step: 'elimination', eliminationData: { mode: 'dropout', count: 2, survivors: [...LONG, ...N].slice(0, 15).map((name, i) => ({ name, score: 900 - i })), droppedOut: [{ name: LONG[0], score: 3 }, { name: 'けんた', score: 0 }] } }, pl(4, down)],
  得点2: [{ step: 'reveal_q', read: 1 }, pl(2, down)], 得点6: [{ step: 'reveal_q', read: 1 }, pl(6, i => 3 - (i >> 1))], 得点長い: [{ step: 'reveal_q', read: 1 }, pl(7, i => 7 - i, LONG)],
};
(async () => {
  const b = await chromium.launch(), bad = [];
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => bad.push('エラー ' + e.message.slice(0, 160)));
    await p.goto(APP); await p.waitForFunction(() => window.App && App.Viewer && App.Themes && App.BridgeView && App.Design); await p.waitForTimeout(500); return p;
  };
  const p0 = await page();
  const themes = (await p0.evaluate(() => App.Themes.list.filter(t => t.tv).map(t => t.id))).filter((t, i) => process.env.ONLY ? t === process.env.ONLY : i % parts === part - 1);

  // ---- 前に保存したセットの「第◯問」と、選べる動き
  bad.push(...await p0.evaluate(() => {
    const T = App.Themes, out = [];
    T.list.filter(t => t.tv).forEach(t => {
      const was = T.LOOK2_BRIDGE[t.id], mine = was === 'shutter' ? 'band' : 'shutter', at = (look, s) => { const d = { ...T.apply({}, t.id), look, bridgeStyle: s }; return T.fresh(d); };
      if (T.apply({}, t.id).bridgeStyle !== 'tv') out.push(`${t.id}: 番組の板で始まらない`);
      if (!was || at('2', was).bridgeStyle !== 'tv') out.push(`${t.id}: 前のセットが番組の板にならない`);
      if (at('2', mine).bridgeStyle !== mine) out.push(`${t.id}: 自分で選んだ動きが消えた`);
      if (at(T.LOOK, was).bridgeStyle !== was) out.push(`${t.id}: 今のセットで選び直した動きが消えた`);
      if (T.isModified(at('2', was))) out.push(`${t.id}: 読み替えたセットがオリジナル扱いになった`);
      // 自分で選んだ文字の色と大きさ
      const box = document.createElement('div'); document.body.appendChild(box);
      const draw = (o) => { App.BridgeView.render(box, { ...T.apply({}, t.id), ...o }, '第 3 問'); return box.querySelector('.bv-tv'); };
      if (draw({}).classList.contains('is-own')) out.push(`${t.id}: テーマのままなのに、部品の色でない`);
      const o = draw({ bridgeTextColor: '#00ff00', bridgeFontSize: '14vw' });
      if (getComputedStyle(o.querySelector('.bv-tv-no')).color !== 'rgb(0, 255, 0)') out.push(`${t.id}: 自分で選んだ文字の色が出ない`);
      if (o.style.getPropertyValue('--bv-k') !== '1.2') out.push(`${t.id}: 自分で選んだ大きさが出ない`);
      box.remove();
    });
    return out;
  }));

  const geo = {}, jobs = themes.flatMap(t => Object.keys(S).map(k => [t, k]));
  const work = async (p) => {
    for (let j; (j = jobs.shift());) {
      const [t, k] = j, [st, players] = S[k];
      const r = await p.evaluate(async ([t, st, players]) => {
        const V = App.Viewer, d = { ...App.Design.defaults }; App.Themes.apply(d, t);
        App.Ui.showView(App.Ui.views.viewerMain);
        Object.assign(V, { roomId: 'R' + Math.random().toString(36).slice(2), _rankPrev: {}, _rankPrevScore: {}, _sbOrder: null, _sbPrev: {}, config: { mode: 'normal', periodTitle: '年末' }, _players: players, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0], design: d }] });
        window.__fakeDb.ref(`rooms/${V.roomId}/players`).set(players);
        const M = document.getElementById('viewer-main-text'), { read, ...s } = st;
        V.render({ qIndex: 0, programTitle: '年末クイズ大会', ...s });
        if (read) V.renderScoreBoard(M, { qIndex: 0, step: 'reveal_q', currentAnswerer: 'p1' });
        const sel = read ? '.sb-card' : st.step === 'reveal_q_num' ? '.bv-tv-plate' : st.step === 'elimination' ? '.th-elim-card' : '.th-rank-row';
        for (let i = 0; i < 100 && !M.querySelector(sel); i++) await new Promise(r => setTimeout(r, 30));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        document.getAnimations().forEach(a => { try { a.finish(); } catch (e) { a.cancel(); } }); // 出る動きは終わりまで進める
        const out = [], cs = (e) => getComputedStyle(e), box = document.getElementById('viewer-content').getBoundingClientRect();
        if (!M.querySelector(sel)) return { out: ['画面が出ない'], rows: [] };
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
        const rgb = (layers) => { g.clearRect(0, 0, 1, 1); layers.forEach(c => { g.fillStyle = c; g.fillRect(0, 0, 1, 1); }); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = (c) => c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
        const w = document.createTreeWalker(M, 4);
        while (w.nextNode()) {
          const txt = w.currentNode.textContent.trim(), e = w.currentNode.parentElement; if (!txt || !e.offsetWidth) continue;
          const R = document.createRange(); R.selectNodeContents(w.currentNode); const r = R.getBoundingClientRect(), own = e.closest(sel), q = own && own.getBoundingClientRect();
          if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) out.push(`「${txt}」が画面の外に出る`);
          // 字の行の高さには余白があるので、上下は字の大きさの真ん中7割で見る
          const pad = cs(e).fontSize ? parseFloat(cs(e).fontSize) * 0.15 : 0, one = r.height < parseFloat(cs(e).fontSize) * 1.9;
          if (q && (r.left < q.left - 1 || r.right > q.right + 1 || (one && (r.top + pad < q.top - 1 || r.bottom - pad > q.bottom + 1)))) out.push(`「${txt}」が板の外に出る`);
          if (e.scrollWidth > e.clientWidth + 1 && cs(e).overflow === 'hidden') out.push(`「${txt}」が切れる`);
          if (e.closest('.th-rank-no')) continue; // 番号の札の色は、択一の番号と同じ部品（夜の特番は金に白。案の写真で決めた色）
          const layers = []; for (let x = e; x && x !== document.body; x = x.parentElement) { const c = cs(x).backgroundColor; layers.unshift(c); if (!/rgba|\/|transparent/.test(c)) break; }
          if (!layers.some(c => c !== 'rgba(0, 0, 0, 0)') || parseFloat(cs(e).webkitTextStrokeWidth) > 0) continue; // 地に直に書いた字（ふちどりは tv_theme で見る）
          const a = lum(rgb(layers)), z = lum(rgb([...layers, cs(e).color])), ratio = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
          if (ratio < 3) out.push(`「${txt}」が後ろの色と近くて読めない（${ratio.toFixed(1)}）`);
        }
        const rows = [...M.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
        const head = M.querySelector('.th-rank-title, .th-elim-title, .sb-head'); if (head && rows.some(r => r[1] < head.getBoundingClientRect().bottom - 1)) out.push('見出しに重なる');
        if (rows.some((a, i) => rows.some((b, j) => j > i && a[0] < b[0] + b[2] - 1 && b[0] < a[0] + a[2] - 1 && a[1] < b[1] + b[3] - 1 && b[1] < a[1] + a[3] - 1))) out.push('板が重なる');
        return { out, rows, names: M.innerText.includes('優勝') };
      }, [t, st, players]);
      if (SHOT) await p.screenshot({ path: `${SHOT}/${k}-${t}.png` });
      r.out.forEach(x => bad.push(`${t} ${k}: ${x}`)); geo[`${t} ${k}`] = r.rows;
      if (/^(途中|最終)/.test(k)) {
        const n = Object.keys(players).length, R = r.rows, half = Math.ceil(n / 2);
        if (R.length !== n) bad.push(`${t} ${k}: 行が ${R.length}（${n}人）`);
        else if (new Set(R.map(x => x[2] + 'x' + x[3])).size > 1 && Math.max(...R.map(x => x[3])) - Math.min(...R.map(x => x[3])) > 1) bad.push(`${t} ${k}: 行の大きさがそろっていない`);
        else if (t === 'izakaya' && n <= 5) { if (!R.every((x, i) => x[1] === R[0][1] && (!i || x[0] > R[i - 1][0]))) bad.push(`${t} ${k}: 短冊が左から順に横1列でない`); } // 居酒屋の5人までは、縦書きの短冊
        else if (!R.every((x, i) => { const c = n > 5 && i >= half ? 1 : 0, y = n > 5 ? i % half : i; return x[0] === R[c * half][0] && Math.abs(x[1] - R[y][1]) <= 1 && (!y || x[1] > R[i - 1][1]); })) bad.push(`${t} ${k}: 並びが「左を上から下へ、次に右」でない`);
        if (r.names) bad.push(`${t} ${k}: 「優勝」が出ている`);
      }
    }
  };
  await Promise.all([work(p0), page().then(work), page().then(work)]);
  const same = (t, a, b) => { const A = geo[`${t} ${a}`], B = geo[`${t} ${b}`]; if (JSON.stringify(A) !== JSON.stringify(B)) bad.push(`${t}: ${a} と ${b} で板の場所・大きさが違う`); };
  themes.forEach(t => [['途中2', '最終2'], ['途中5', '最終5'], ['途中6', '最終6'], ['途中10', '最終10'], ['最終5伏せ', '最終5'], ['最終5途中', '最終5'], ['最終10伏せ', '最終10']].forEach(([a, b]) => same(t, a, b)));
  await b.close();
  console.log('見た画面', Object.keys(geo).length);
  if (bad.length) { [...new Set(bad)].slice(0, 80).forEach(x => console.log('✕', x)); process.exit(1); }
  console.log('tv marks ok');
})();
