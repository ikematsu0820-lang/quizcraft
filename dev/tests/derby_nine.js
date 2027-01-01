// 確認用: ダービーの発表と、つながる画面の9つ（2026-12-31 持ち主「ダービーの1〜9は全部はい」）
//   1 PCの書く画面はいつも問題が上・解答が下、境目のつまみなし  2 4位以下の名前の始まる位置と大きさ・2行の余白  3 見本の人の馬券
//   4 正解の欄は暗い地  5 解答者の候補の長い名前  6 司会の行の解答者の名前  7 右の列（本番の書体の行の高さで 7〜28人）  8 枠のあるテーマで板が枠の中  9 明るいテーマの行の地
//   試験は書体を読み込まないので、右の列だけ行の高さを本番の書体（1.48）にして見る
//   出力: 全部よければ「derby nine all ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const REAL = ['サンドウィッチマン', '明石家さんま', '川島明', '安住紳一郎', '浜田雅功', '櫻井翔', '内村光良', '水卜麻美', '上田晋也'];
const CAFE = ['スターバックスコーヒー', 'ドトールコーヒー', 'タリーズコーヒー', 'コメダ珈琲店', 'サンマルクカフェ', 'プロント', '上島珈琲店', 'ベローチェ', 'エクセルシオール'];
const PIC = REAL.map((_, i) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${i % 2 ? 120 : 160}" height="${i % 2 ? 160 : 120}"><rect width="100%" height="100%" fill="#567"/></svg>`));
const DERBY = { type: 'sort', rp: 'bet', bets: ['tan', 'fuku', 'tri'], q: '司会をした番組の数', c: REAL, correct: 'ABCDEFGHI', shuffle: false, initialOrder: 'fixed' };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  const page = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const shot = (p, n) => process.env.SHOTDIR ? p.screenshot({ path: `${OUT}/${n}.png` }) : null;

  // ---------- 1・4 PCの書く画面 ----------
  const write = async () => {
    const QS = { choice: { type: 'choice', q: '日本でいちばん高い山はどれ？', c: ['富士山', '北岳', '奥穂高岳', '間ノ岳'], correct: [0] }, free: { type: 'free_written', q: '日本の首都は？', correct: ['東京'] }, sort: DERBY };
    for (const kind of Object.keys(QS)) for (const layout of kind === 'choice' ? ['left', 'right', 'bottom'] : ['left']) {
      const p = await page(1280, 800);
      await p.evaluate(([q, layout]) => {
        window.App.State.currentShowId = 'S';
        const d = {}; window.App.Themes.apply(d, 'classic'); Object.assign(d, { layout, splitRatio: 30 });
        const set = { title: 'T', createdAt: Date.now(), config: { mode: 'normal' }, questions: [Object.assign({}, q, { design: d, layout })] };
        window.__fakeDb.ref('saved_sets/S/k0').set(set); window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set)); localStorage.setItem('qc_meta_bf1_S', '1');
      }, [QS[kind], layout]);
      await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(900);
      await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
      await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click()); await p.waitForTimeout(1400);
      await p.evaluate(() => document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]').click()); await p.waitForTimeout(1000);
      const r = await p.evaluate(() => {
        const q = document.getElementById('question-text').getBoundingClientRect(), a = document.getElementById('creator-monitor-q-area').getBoundingClientRect(), pv = document.getElementById('creator-monitor-preview').getBoundingClientRect();
        const f = [...document.querySelectorAll('#creator-form-container :is(.choice-text-input, .row-input)')].filter(e => e.value.trim()).map(e => e.getBoundingClientRect());
        const out = [];
        if (a.width < pv.width * 0.9) out.push(`問題文の欄が細い ${Math.round(a.width)}`);
        if (f.length && f[0].top < q.bottom) out.push('解答が問題より上');
        if (document.getElementById('layout-divider')) out.push('つまみ');
        if (window.App.Data.currentDesign.layout === 'top' || window.App.Data.currentDesign.splitRatio !== 30) out.push('セットの並び・割合が変わった');
        const ans = [...document.querySelectorAll('#creator-outside-opts :is(input[type="text"], textarea.ans-ta)')].find(e => e.offsetParent && /-answer$/.test(e.id));
        if (ans) { const m = getComputedStyle(ans).backgroundColor.match(/[\d.]+/g).map(Number); if ((m[0] + m[1] + m[2]) / 3 > 90) out.push('正解の欄が白い'); }
        return { out, ans: !!ans };
      });
      if (kind === 'free' && !r.ans) bad.push('正解の欄が見つからない');
      if (r.out.length) bad.push(`書く画面 ${kind} ${layout}: ${r.out.join('・')}`);
      await shot(p, `write-${kind}-${layout}`);
      await p.context().close();
    }
  };

  // ---------- 2・7・8・9 モニターの板、3 見本の人 ----------
  const board = async () => {
    const m = await page(1920, 1080);
    await m.addStyleTag({ content: '.kb-side { line-height: 1.48; }' });
    const draw = (o) => m.evaluate(async ([o, base]) => {
      const d = {}; App.Themes.apply(d, o.theme || 'classic');
      const q = { ...base, c: o.names, cImg: o.pic || null, correct: o.correct || base.correct, design: d };
      const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'normal', rpReveal: 'one' }; V.questions = [q]; V.roomId = 'R' + Math.random();
      const P = [['ABC', 'tri', 1], ['BCA', 'tri', 0], ['A', 'tan', 1], ['ACB', 'tri', 0], ['B', 'fuku', 1]];
      const mk = (res) => Object.fromEntries(Array.from({ length: o.n }, (_, i) => { const [a, k, w] = P[i % 5]; return ['p' + i, { name: ['まさき', 'ゆうこ', '営業部の田中', 'だいすけ'][i % 4] + (i + 1), isAlive: true, lastAnswer: a, rpBet: k, ...(res ? { lastResult: w ? 'win' : 'lose', lastGain: w ? 3 : 0, lastLoss: w ? 0 : 1 } : {}) }]; }));
      App.KeibaBoard._seen = null;
      V._players = mk(false); V.render({ step: 'standby', qIndex: 0 });
      const cls = [];
      for (const s of [1, 2, 3]) { V.render({ step: 'reveal_correct', qIndex: 0, rpShown: s, rpLen: 4 }); cls.push(document.querySelector('.kb-plist').className); }
      V._players = mk(true); V.render({ step: 'reveal_correct', qIndex: 0, rpShown: 4, rpLen: 4 }); cls.push(document.querySelector('.kb-plist').className);
      await new Promise(f => setTimeout(f, 300));
      const S = document.getElementById('viewer-content').getBoundingClientRect(), side = document.querySelector('.kb-side').getBoundingClientRect(), k = S.height / 100;
      const out = [];
      const frame = document.getElementById('viewer-main-text').classList.contains('cs-framed') ? { t: 10 * k, b: 4 * k } : { t: 0, b: 0 };
      const all = [...document.querySelectorAll('.kb-q, .kb-row, .kb-p')].filter(e => { const r = e.getBoundingClientRect(); return r.top < S.top + frame.t - 1 || r.bottom > S.bottom - frame.b + 1; });
      if (all.length) out.push(`画面・枠の外 ${all.length}`);
      const ps = [...document.querySelectorAll('.kb-p')];
      if (ps.length !== o.n || ps.some(e => e.getBoundingClientRect().bottom > side.bottom + 1.5)) out.push('右の列がはみ出す');
      if (new Set(cls).size > 1) out.push(`途中で並びが変わる ${cls.join(' / ')}`);
      if (ps.some(e => { const em = e.querySelector('.kb-p1 em'); return em && em.getBoundingClientRect().right > e.getBoundingClientRect().right; })) out.push('点がはみ出す');
      const cut = [...document.querySelectorAll('.kb-p1 b, .kb-p2 i')].filter(e => e.offsetParent && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1);
      if (cut.length) out.push(`「…」 ${cut[0].textContent}`);
      const bets = [...document.querySelectorAll('.kb-p2')].some(e => e.offsetParent);
      if (o.bets !== undefined && bets !== o.bets) out.push(`馬券 ${bets ? '出る' : '出ない'}`);
      const font = parseFloat(getComputedStyle(ps[0].querySelector('b')).fontSize) / k;
      if (font < (o.min || 2.2)) out.push(`字が小さい ${font.toFixed(1)}%`);
      const two = [...document.querySelectorAll('.kb-row b.is-two')].filter(e => { const r = e.closest('.kb-row').getBoundingClientRect(), t = e.getBoundingClientRect(); return t.top - r.top < r.height * 0.03 || r.bottom - t.bottom < r.height * 0.03; });
      if (two.length) out.push(`2行が枠すれすれ ${two[0].textContent}`);
      const rest = [...document.querySelectorAll('.kb-rest .kb-row')].map(r => ({ x: r.querySelector('.kb-face b').getBoundingClientRect().left - r.getBoundingClientRect().left, f: parseFloat(getComputedStyle(r.querySelector('.kb-face b')).fontSize) / k, t: r.querySelector('.kb-face b').textContent }));
      if (o.pic) {
        if (Math.max(...rest.map(r => r.x)) - Math.min(...rest.map(r => r.x)) > S.width * 0.012) out.push('4位以下の名前の位置がずれる');
        const small = rest.filter(r => [...r.t].length <= 5 && r.f < 3.7); if (small.length) out.push(`4位以下の字が小さい ${small.map(r => r.t).join(',')}`);
      }
      if (rest.some(r => r.f < 2)) out.push('4位以下が2%より小さい');
      // 行の地と舞台の地の差（明るいテーマで消えない）
      const lum = (c) => { const v = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(') ? [v.slice(-4, -1).map(x => x * 255), v.length > 3 ? v[v.length - 1] : 1] : [v.slice(0, 3), v[3] === undefined ? 1 : v[3]]; };
      const [rc, al] = lum(getComputedStyle(document.querySelector('.kb-row')).backgroundColor);
      const bg = (String(d.mainBgColor || '').match(/^#([0-9a-f]{6})$/i) || [])[1];
      if (bg) { const B = [0, 2, 4].map(i => parseInt(bg.slice(i, i + 2), 16)); const df = B.reduce((t, x, i) => t + Math.abs((rc[i] - x) * al), 0) / 3; if (df < 5 && !/inset/.test(getComputedStyle(document.querySelector('.kb-row')).boxShadow)) out.push(`行の地が見えない ${df.toFixed(1)}`); }
      return out;
    }, [o, DERBY]);
    const go = async (tag, o) => { const r = await draw(o); if (r.length) bad.push(`板 ${tag}: ${r.join('・')}`); await shot(m, `board-${tag}`); };
    for (const [n, bets, min] of [[2, true, 3], [6, true, 3], [7, true, 3], [8, true, 3], [9, false, 3], [14, false, 2.5], [15, false, 2.5], [24, false, 2.5], [28, false, 2.2]]) await go(`${n}人`, { n, names: REAL, pic: PIC, bets, min });
    for (const n of [6, 8]) await go(`長い候補${n}人`, { n, names: CAFE, pic: PIC, correct: 'CDABEFGHI', bets: true });
    for (const theme of ['school', 'newspaper']) for (const n of [4, 8, 11, 20]) await go(`${theme}${n}人`, { n, names: REAL, pic: PIC, theme });
    for (const theme of ['pop', 'clean', 'plain', 'golden', 'neon', 'retro']) await go(theme, { n: 8, names: REAL, pic: PIC, theme });
    // 見本の人: 券種とその数だけの候補。印と当たり・外れが合っている
    const s = await m.evaluate((base) => {
      const R = App.RankPick, out = [];
      for (const bets of [['tan', 'fuku', 'tri'], ['tan', 'fuku'], ['waku'], ['wide', 'trio'], ['tri']]) for (const correct of ['ABCDEFGHI', 'CAF']) {
        const q = { ...base, bets, correct };
        Object.values(App.MonitorStage.players(q)).forEach((p, i) => {
          const b = R.bet(p.rpBet, 3, 9);
          if (!b || !bets.includes(p.rpBet) || p.lastAnswer.length !== b.n) out.push(`${bets}/${correct} ${i} ${p.rpBet} ${p.lastAnswer}`);
          else if (R.isCorrect(q, p.lastAnswer, p.rpBet) !== (p.lastResult === 'win')) out.push(`${bets}/${correct} ${i} 当たり外れが逆 ${p.rpBet} ${p.lastAnswer}`);
        });
      }
      const plain = App.MonitorStage.players({ type: 'sort', c: ['a', 'b'], correct: 'AB' });
      if (plain.s1.rpBet !== undefined || plain.s1.lastAnswer !== 'AB') out.push('並べ替えの見本が変わった');
      return out;
    }, DERBY);
    if (s.length) bad.push(`見本: ${s.join(' / ')}`);
    await m.context().close();
  };

  // ---------- 5 解答者の候補、6 司会の行 ----------
  const live = async (w, h, role) => {
    const p = await page(w, h);
    await p.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [q] }); }, { ...DERBY, c: role === 'pl' ? [REAL[0], 'グレートブリテン及び北アイルランド連合王国', ...REAL.slice(2)] : REAL });
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate((room) => ['まさき', '営業部の田中さん', 'ゆうこ'].forEach((name, i) => window.__fakeDb.ref(`rooms/${room}/players/z${i}`).set({ name, isAlive: true, periodScore: 0, joinedAt: i })), room);
    if (role === 'pl') { await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room); await p.waitForTimeout(1200); }
    for (let i = 0; i < 4; i++) { if (await p.evaluate(() => window.App.Studio.currentStepId) >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(600); }
    if (role === 'pl') {
      await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); window.dispatchEvent(new Event('resize')); });
      await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const out = [], names = [...document.querySelectorAll('.rp-cand span')];
        if (names.length !== 9) out.push(`候補 ${names.length}`);
        names.forEach(s => {
          const c = getComputedStyle(s), box = s.closest('.rp-cand').getBoundingClientRect(), t = s.getBoundingClientRect();
          if (c.textOverflow === 'ellipsis' && c.whiteSpace === 'nowrap' && s.scrollWidth > s.clientWidth + 1) out.push(`「…」 ${s.textContent}`);
          if (s.classList.contains('is-long') && s.scrollHeight > s.clientHeight + 1) out.push(`2行に入らない ${s.textContent}`);
          const g = document.createRange(); g.selectNodeContents(s); const x = g.getBoundingClientRect();
          if (x.right > box.right + 0.5 || t.top < box.top || t.bottom > box.bottom) out.push(`はみ出す ${s.textContent}`);
        });
        return out;
      });
      if (r.length) bad.push(`解答者 ${w}: ${r.join('・')}`);
    } else {
      await p.evaluate((room) => [['ABC', 'tri'], ['BCA', 'tri'], ['A', 'tan']].forEach(([a, k], i) => window.__fakeDb.ref(`rooms/${room}/players/z${i}`).update({ lastAnswer: a, rpBet: k, answerTime: Date.now() + i })), room);
      await p.waitForTimeout(700);
      const r = await p.evaluate(() => {
        const rows = [...document.querySelectorAll('#host-control-view .desk-row')], out = [];
        if (rows.length !== 3) out.push(`行 ${rows.length}`);
        rows.forEach(e => { const n = e.querySelector('.dr-name'); if (n.scrollWidth > n.clientWidth) out.push(`名前が切れる ${n.textContent}`); if (e.scrollWidth > e.clientWidth + 1) out.push('行からはみ出す'); });
        return out;
      });
      if (r.length) bad.push(`司会 ${w}: ${r.join('・')}`);
    }
    await shot(p, `${role}-${w}`);
    await p.context().close();
  };
  await Promise.all([write(), board(), live(390, 844, 'pl'), live(375, 667, 'pl'), live(390, 844, 'host'), live(1280, 800, 'host')]);
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `derby nine NG ${bad.length}` : 'derby nine all ok');
  await b.close();
})();
