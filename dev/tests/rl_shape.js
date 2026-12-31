// 確認用: ルーレットの盤の形が、何を押しても崩れない（2027-01-01 持ち主「いろんなことやってたら変な形になっちゃった」）
//   作る画面の操作（段の数・横・縦・倍率の境目・段を消す・貼り付け・元に戻す・2問目・開き直し）をでたらめな順に続けて押し、1つごとに
//     ・どの段も、縦の線が横8マスの線の上にある（段ごとに幅がずれない）／横は 1・2・4・8 だけ／消すと言っていない言葉と正解が消えない／盤の上の位置が動かない
//   できた盤を 解答者（PC）・司会者・モニター に出しても、線の位置と言葉のある所が作る画面と同じ。横3・5・10 や、はみ出した並びで保存した前の問題も同じ
//   解答者の「賭ける点」は、けた数が変わっても・点が出ても段が変わらない（ルーレットと競馬）
//   使い方: node dev/tests/rl_shape.js（別の並びで試す時は SEED=数字）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
let seed = Number(process.env.SEED) || 20270101;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [], ng = (ok, t) => { if (!ok && bad.length < 12) bad.push(t); };
  const open = async (w, h) => {
    const phone = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP, { timeout: 30000 }); await p.waitForTimeout(800);
    return p;
  };
  const create = async (p) => {
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="rank_rl"]').click(); }); await p.waitForTimeout(900);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(500);
    // 見える盤の、線のずれ（横8マスの線からの一番大きいずれ px）と、言葉のある所（段・左の線の番号・右の線の番号・言葉）
    await p.evaluate(() => { window.__look = (sel) => {
      const root = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length).pop(); if (!root) return { off: 999, at: '盤なし' };
      const lines = [...root.querySelectorAll('.rlb-line')], cs = [...root.querySelectorAll('.rlb-c')].map(c => c.getBoundingClientRect());
      const L = Math.min(...cs.map(r => r.left)), R = Math.max(...cs.map(r => r.right)), gap = parseFloat(getComputedStyle(root.querySelector('.rlb-cells')).columnGap) || 0, w = (R - L + gap) / 8;
      let off = 0; const at = [];
      lines.forEach((l, i) => l.querySelectorAll('.rlb-c').forEach(c => {
        const r = c.getBoundingClientRect(), a = (r.left - L) / w, z = (r.right + gap - L) / w;
        off = Math.max(off, Math.abs(a - Math.round(a)) * w, Math.abs(z - Math.round(z)) * w);
        const t = c.querySelector('span').textContent.trim(); if (t) at.push(`${i}:${Math.round(a)}-${Math.round(z)}:${t}`);
      }));
      return { off: Math.round(off * 10) / 10, at: at.join(' ') };
    }; });
  };
  const place = (p, sel) => p.evaluate((sel) => window.__look(sel), sel);
  const words = (p) => p.evaluate(() => { const d = App.Creator._readFormDataForPreview(), hit = new Set(d.correct.split(',')); return d.rlBoard.b.flatMap((x, i) => x.w.map((t, k) => (t ? t + (hit.has(`${i}:${k}`) ? '◎' : '') : ''))).filter(Boolean).sort().join(' '); });

  const made = [];
  const shape = async (w, h) => {
    const p = await open(w, h); await create(p);
    const y0 = await p.evaluate(() => document.querySelector('#rl-board').getBoundingClientRect().top);
    let n = 0, log = [];
    const act = async (name, arg) => { log.push(name + (arg === undefined ? '' : ':' + arg)); return p.evaluate(async ([name, arg]) => {
      const box = document.getElementById('rank-bet-pick'), E = App.RouletteEdit, C = App.Creator, st = E.state(C), rows = [...document.querySelectorAll('#rl-board .rlb-line')];
      const wait = (ms) => new Promise(r => setTimeout(r, ms)), sheet = () => [...document.querySelectorAll('.rle-ov:not(.sh-out) .rle-sheet')].pop();
      const line = async (f) => { rows[arg % rows.length].querySelector('.rle-xb').click(); await wait(20); f(sheet()); await wait(20); const d = sheet() && sheet().querySelector('.rle-done'); if (d) d.click(); await wait(20); };
      const num = (el, d) => el.parentNode.querySelector(`[data-step="${d}"]`).click();
      if (name === 'write') { const c = document.querySelectorAll('#rl-board .rle-t'), k = arg % c.length, t = c[k]; t.value = `語${arg}`; t.dispatchEvent(new Event('input', { bubbles: true })); }
      if (name === 'ok') { const c = [...document.querySelectorAll('#rl-board .rle-c:not(.is-empty)')]; if (c.length) c[arg % c.length].querySelector('.rle-ok').click(); }
      if (name === 'more') num(box.querySelector('#rle-n'), 1);
      if (name === 'less') { num(box.querySelector('#rle-n'), -1); await wait(30); document.querySelector('.qd-ov:not(.sh-out) .qd-cancel')?.click(); await wait(30); }
      if (name === 'cols') await line(s => { const l = s.querySelectorAll('[data-c]'); l[(arg >> 3) % l.length].click(); });
      if (name === 'rows') await line(s => num(s.querySelector('#rle-r'), arg & 8 ? 1 : -1));
      if (name === 'cut') await line(s => { const l = s.querySelectorAll('[data-cut]'); if (l.length) l[(arg >> 3) % l.length].click(); });
      if (name === 'del') await line(s => { const i = arg % rows.length; if (!E.words(st.lines[i]) && !s.querySelector('.rle-del').hidden) s.querySelector('.rle-del').click(); });
      if (name === 'undo') { const u = box.querySelector('.rle-undo'); if (!u.classList.contains('is-off')) u.click(); }
      if (name === 'reopen') { const d = C._readFormDataForPreview(); C.renderForm('sort', { ...d, type: 'sort', q: 'Q' }); }
      await wait(10);
      return C._rl.lines.map(l => `${l.r}x${l.c}[${l.p.map(x => x.n)}]${l.cells.length === l.r * l.c && l.p.reduce((s, x) => s + x.n, 0) === l.c && [1, 2, 4, 8].includes(l.c) ? '' : '×'}`).join(' ');
    }, [name, arg]); };
    const kinds = ['cols', 'cut', 'cut', 'cut', 'rows', 'more', 'less', 'del', 'write', 'write', 'ok', 'undo', 'reopen'];
    // はじめは持ち主がした操作（1つの段を何度も分けて、段を増やす）
    const first = [['cols', 16], ['cut', 0], ['cut', 8], ['cut', 16], ['less'], ['less'], ['more'], ['more'], ['more'], ['more'], ['write', 0], ['ok', 0]];
    for (; n < first.length + 90; n++) {
      const [k, a] = first[n] || [kinds[rnd(kinds.length)], rnd(4096)];
      const was = await words(p), s = await act(k, a), now = await words(p), at = await place(p, '#rl-board'), y = await p.evaluate(() => document.querySelector('#rl-board').getBoundingClientRect().top + (document.scrollingElement.scrollTop || 0));
      const last = log.slice(-6).join(' → ');
      ng(!s.includes('×'), `${w} 形が合わない ${s}（${last}）`);
      ng(at.off <= 1, `${w} 線が${at.off}pxずれる ${s}（${last}）`);
      if (!['write', 'ok', 'undo'].includes(k)) ng(was === now, `${w} 言葉か正解が変わる ${was} → ${now}（${last}）`);
      if (k !== 'reopen' && w >= 768) ng(Math.abs(y - y0) < 1, `${w} 盤が${y - y0}px動く（${last}）`);
      if (bad.length > 6) break;
    }
    // 元に戻すを押し続けると、必ず止まる（行き来しない）
    let u = 0; while (u < 80 && await p.evaluate(() => { const x = document.querySelector('.rle-undo'); if (x.classList.contains('is-off')) return false; x.click(); return true; })) u++;
    ng(u < 80, `${w} 元に戻すが終わらない`);
    await p.evaluate(() => { const E = App.RouletteEdit, C = App.Creator; const l = document.querySelectorAll('#rl-board .rle-t'); l.forEach((t, i) => { if (i % 5 !== 3) { t.value = `語${i}`; t.dispatchEvent(new Event('input', { bubbles: true })); } }); });
    made.push(await p.evaluate(() => ({ type: 'sort', q: 'どれ？', ...App.Creator._readFormDataForPreview() })));
    // まとめて貼り付け（3語・5語・9語の行）と、2問目
    const paste = await p.evaluate(async () => {
      const E = App.RouletteEdit, C = App.Creator, box = document.getElementById('rank-bet-pick'); E.openPaste(C, box);
      const t = document.getElementById('pb-paste-text'); t.value = '×2 a b c\n×3 d e f g h\n×5 i j k l m n o p q'; t.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('pb-paste-ok').click(); await new Promise(r => setTimeout(r, 200));
      return C._rl.lines.map(l => `${l.r}x${l.c}`).join(' ');
    });
    ng(paste === '1x4 1x8 2x8' && (await place(p, '#rl-board')).off <= 1 && (await words(p)).split(' ').length === 17, `${w} 貼り付け ${paste} ${await words(p)}`);
    made.push(await p.evaluate(() => { const d = { type: 'sort', q: 'どれ？', ...App.Creator._readFormDataForPreview() }; App.Data.createdQuestions = [d]; App.RouletteEdit.take(App.Creator, null); App.RouletteEdit.render(App.Creator, document.getElementById('rank-bet-pick')); return d; }));
    ng(await p.evaluate(() => App.Creator._rl.lines.map(l => `${l.r}x${l.c}`).join(' ')) === '1x4 1x8 2x8' && !(await words(p)), `${w} 2問目の形`);
    await p.context().close();
  };
  // 前の作りで保存した形（横3・5・10、片方だけ縦が多い、合わせて8より多い並び）
  const W = (n, h) => Array.from({ length: n }, (_, i) => (h && i % h === h - 1 ? '' : `前${n}-${i}`));
  const OLD = [
    { type: 'sort', rp: 'rl', q: '前の形', c: [], correct: '0:0,3:2', rlBoard: { b: [{ x: 2, r: 1, c: 1, w: W(1) }, { x: 3, r: 1, c: 1, w: ['山'], s: 1 }, { x: 5, r: 1, c: 1, w: ['川'], s: 1 }, { x: 10, r: 1, c: 3, w: W(3), s: 1 }, { x: 20, r: 1, c: 4, w: W(4) }] } },
    { type: 'sort', rp: 'rl', q: '前の形', c: [], correct: '0:4,3:9', rlBoard: { b: [{ x: 2, r: 1, c: 5, w: W(5) }, { x: 3, r: 2, c: 2, w: W(4) }, { x: 4, r: 3, c: 2, w: W(6, 3), s: 1 }, { x: 5, r: 2, c: 10, w: W(20, 7) }, { x: 8, r: 1, c: 6, w: W(6) }, { x: 9, r: 1, c: 4, w: ['a', 'b', '', ''], s: 1 }] } },
  ];
  const boards = async (qs) => { for (const q of qs) {
    const n = q.rlBoard.b.flatMap(x => x.w).filter(Boolean).length;
    let p = await open(1280, 800); await create(p);
    await p.evaluate((q) => App.Creator.renderForm('sort', q), q); await p.waitForTimeout(400);
    const edit = await place(p, '#rl-board'), kept = await p.evaluate((q) => { const G = App.Roulette, t = (x) => G.grid(x).hits.map(c => c.t).join(), d = App.Creator._readFormDataForPreview(); return `${t(q)}|${t({ ...q, ...d })}|${G.grid({ ...q, ...d }).cells.filter(c => c.t).length}`; }, q);
    const [h0, h1, n1] = kept.split('|');
    ng(edit.off <= 1 && h0 === h1 && Number(n1) === n, `${q.q} 開いて保存すると変わる ${kept} / ${n}語 ずれ${edit.off}`);
    // 解答者・司会者・モニター: 言葉のある所が作る画面と同じ（書いていない段は出ないので、段の番号は詰めて比べる）
    const norm = (at) => { const m = {}; let i = 0; return at.split(' ').filter(Boolean).map(x => { const [l, ...r] = x.split(':'); if (!(l in m)) m[l] = i++; return `${m[l]}:${r.join(':')}`; }).join(' '); };
    const same = async (name, sel) => { const g = await place(p, sel), red = await p.evaluate((sel) => [...document.querySelectorAll(sel + ' .rlb-c')].filter(e => e.getClientRects().length && !e.textContent.trim() && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)').length, sel);
      ng(!red, `${name} ${q.q} 書いていないマスに色がある ${red}`); ng(g.off <= 1.5 && norm(g.at) === norm(edit.at), `${name} ${q.q} ずれ${g.off}\n出た ${norm(g.at)}\n元　 ${norm(edit.at)}`); };
    await p.evaluate((q) => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); const d = document.createElement('div'); d.className = 'rlb-t'; d.style.cssText = 'width:700px;position:fixed;inset:0 auto auto 0'; d.innerHTML = App.Roulette.hostHtml(q, []); document.body.appendChild(d); }, q); await same('司会者', '.rlb-t');
    await p.evaluate((q) => { document.querySelector('.rlb-t').remove(); document.getElementById('player-game-view').classList.remove('hidden'); document.getElementById('player-quiz-area').classList.remove('hidden'); roomConfig = { rpStake: 'stake' }; App.Roulette.renderPlayer(document.getElementById('player-input-container'), q, 'R', 'P'); }, q); await p.waitForTimeout(200); await same('解答者', '.rlb-play');
    await p.evaluate((q) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'normal', rpStake: 'stake' }; V.questions = [q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_q', qIndex: 0 }); }, q); await p.waitForTimeout(500); await same('モニター', '.rlb-stage');
    await p.context().close();
  } };
  // 縦持ちのスマホの解答者: 折り返した段の最後の行に、必ず言葉がある（空きだけの行を出さない）・書いた言葉は全部出る
  const folded = async (qs) => { const p = await open(390, 844); for (const q of qs) {
    const r = await p.evaluate(async (q) => {
      document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); document.getElementById('player-quiz-area').classList.remove('hidden');
      roomConfig = { rpStake: 'stake' }; const box = document.getElementById('player-input-container'); box.innerHTML = ''; App.Roulette.renderPlayer(box, q, 'R', 'P'); await new Promise(r => setTimeout(r, 200));
      const seen = (l) => [...l].filter(e => e.getClientRects().length), all = seen(box.querySelectorAll('.rlb-cells'));
      return { blank: all.filter(g => { const l = seen(g.children), y = Math.max(...l.map(e => e.getBoundingClientRect().top)); return !l.some(e => Math.abs(e.getBoundingClientRect().top - y) < 1 && e.textContent.trim()); }).length, n: seen(box.querySelectorAll('.rlb-c')).filter(e => e.textContent.trim()).length };
    }, q);
    const n = q.rlBoard.b.flatMap(x => x.w).filter(Boolean).length;
    ng(!r.blank && r.n === n, `スマホの解答者 空きだけの行${r.blank} 言葉${r.n}/${n} ${JSON.stringify(q.rlBoard.b.map(x => [x.r, x.c]))}`);
  } await p.context().close(); };
  // 賭ける点: 段の数が変わらない・はみ出さない・半分と全部が同じ段
  const stake = async (w, h) => {
    const p = await open(w, h);
    for (const kind of ['rl', 'bet']) {
      const q = kind === 'rl' ? OLD[0] : { type: 'sort', rp: 'bet', bets: ['tan'], q: 'Q', c: ['A馬', 'B馬', 'C馬', 'D馬', 'E馬'], correct: 'ABC', odds: { tan: 999 } };
      const r = await p.evaluate(async ([q, kind]) => {
        document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); document.getElementById('player-quiz-area').classList.remove('hidden');
        roomConfig = { rpStake: 'stake' }; const box = document.getElementById('player-input-container'); box.innerHTML = ''; window.__fakeDb.ref('rooms/R/players/P').set({ name: 'x', periodScore: 88888 });
        App.RankPick.renderPlayer ? App.RankPick.renderPlayer(box, q, 'R', 'P') : 0; await new Promise(r => setTimeout(r, 300));
        const s = box.querySelector('.rp-stake'), T = (e) => e.getBoundingClientRect(), look = () => { const a = T(s.querySelector('[data-q="half"]')), z = T(s.querySelector('[data-q="all"]')), v = s.querySelector('.rp-stake-v'), S = T(s); return { h: Math.round(S.height), one: Math.abs(a.top - z.top) < 1 && Math.abs(a.top - T(v).top) < 2, in: z.right <= S.right + 0.5 && v.scrollWidth <= v.clientWidth + 1 && T(s.querySelector('.rp-stake-x')).left >= S.left }; };
        if (!s) return ['札なし'];
        const a = look(); (kind === 'rl' ? box.querySelector('.rlb-c:not(:disabled)') : box.querySelector('.rp-cand')).click(); await new Promise(r => setTimeout(r, 100));
        const c = look(); s.querySelector('[data-q="all"]').click(); await new Promise(r => setTimeout(r, 100)); const z = look();
        return [a, c, z, s.querySelector('.rp-stake-v').value + ' ' + s.querySelector('.rp-stake-x').textContent];
      }, [q, kind]);
      ng(r.length === 4 && r.slice(0, 3).every(x => x.one && x.in && x.h === r[0].h) && /^\d{3,} ×/.test(r[3]), `賭ける点 ${w} ${kind} ${JSON.stringify(r)}`);
      await p.screenshot({ path: `${OUT}/rl-stake-${kind}-${w}.png` });
    }
    await p.context().close();
  };
  const run = (f) => f().catch(e => bad.push(`止まった ${String(e.message).slice(0, 300)}`));
  await Promise.all([run(() => shape(1280, 800)), run(() => shape(390, 844)), run(() => boards(OLD)), run(() => stake(390, 844)), run(() => stake(375, 667)), run(() => stake(1280, 800))]);
  await Promise.all([run(() => boards(made)), run(() => folded([...OLD, ...made]))]);
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `rl shape ng ${bad.length}` : `rl shape ok`);
  process.exit(bad.length ? 1 : 0);
})();
