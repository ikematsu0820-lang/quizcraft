// 作業用（dev・main には入れない）: パネルの盤の配色（2026-12-29 持ち主「オレンジの視認性が悪い」）
//   7×7 の番号の盤を4人で取り合い、テーマを替えてモニターを撮る。
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'audit'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const TAG = process.env.TAG || '';
const ANS = ['スターバックス（カフェ 1位）', 'ドトール（カフェ 2位）', 'コメダ珈琲（カフェ 3位）', 'タリーズ（カフェ 4位）', 'ベローチェ（カフェ 5位）', 'サンマルクカフェ（カフェ 6位）', 'ガスト（洋食 1位）', 'びっくりドンキー（洋食 2位）', 'サイゼリヤ（洋食 3位）', 'ジョナサン（洋食 4位）'];
const answers = Array.from({ length: 49 }, (_, i) => ANS[i % ANS.length]);
const THEMES = [['orange', 'classic', 3], ['red', 'classic', 0], ['gold', 'golden', 0], ['pop', 'pop', 0]];
// [人, マス]
const TAKES = [[1, 15], [0, 32], [0, 23], [1, 30], [2, 3], [3, 40], [0, 10], [1, 45], [3, 26], [2, 6]];
(async () => {
  const b = await chromium.launch();
  for (const [name, themeId, pal] of THEMES) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    const Q = await h.evaluate(([answers, themeId, pal]) => {
      const T = window.App.Themes; const d = {}; T.apply(d, themeId); if (pal) T.applyPalette(d, pal); d.gridCols = '7'; d.gridRows = '7';
      return { type: 'multi', q: 'カフェ・洋食チェーン 人気ランキング', c: answers, correct: answers, panel: true, panelLine: 10, panelLineLen: 4, panels: answers.map((a, i) => ({ label: String(i + 1), answer: a })), design: d };
    }, [answers, themeId, pal]);
    await h.evaluate((Q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [Q] }); }, Q);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); ['テスト1', 'テスト2', 'テスト3', 'テスト4'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, isAlive: true })); }, room);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    for (const [who, idx] of TAKES) {
      const t = Date.now();
      await h.evaluate(([room, who, t]) => window.__fakeDb.ref(`rooms/${room}/players/p${who}`).update({ buzzTime: t, buzzPressAt: t }), [room, who, t]);
      await h.waitForTimeout(700);
      await h.evaluate((i) => window.App.Studio.pbSelect(i), idx); await h.waitForTimeout(200);
      await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
    }
    const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
    console.log(name, 'owners', JSON.stringify((st.pb && st.pb.owners) || []));
    st.currentAnswererName = 'テスト1'; if (st.pb) st.pb.last = null;
    await h.screenshot({ path: `${OUT}/${TAG}${name}-host-390x844.png` }).catch(() => {});
    for (const [w, hh] of [[1920, 1080], [1280, 800]]) {
      const m = await b.newPage({ viewport: { width: w, height: hh } });
      await m.addInitScript({ path: FAKEFB });
      await m.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      await m.goto(APP); await m.waitForTimeout(800);
      await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
      await m.waitForTimeout(900);
      if (name === 'orange' && w === 1920) console.log('DIAG', await m.evaluate(() => { const pbv = document.querySelector('.pbv'); return JSON.stringify({ fit: pbv && pbv.className, vars: pbv && pbv.getAttribute('style').slice(-300), cells: [...document.querySelectorAll('.pbv-panel.own')].slice(0, 3).map(p => { const a = p.querySelector('.pbv-ans'), s = p.querySelector('.pbv-sub'); const cs = getComputedStyle(p); return { ch: p.clientHeight, sh: p.scrollHeight, pad: cs.padding, gap: cs.gap, fs: cs.fontSize, a: a && [a.style.fontSize, getComputedStyle(a).fontSize, a.offsetHeight, getComputedStyle(a).lineHeight], s: s && [s.style.fontSize, s.offsetHeight, s.textContent] }; }) }); }));
      await m.screenshot({ path: `${OUT}/${TAG}${name}-mon-${w}x${hh}.png` });
      await m.close();
    }
    await ctx.close();
  }
  await b.close();
})();
