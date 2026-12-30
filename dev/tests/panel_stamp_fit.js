// 確認用: 取ったマスを「済」「正解」にした時、表の字・判・取った人がマスの中に収まる（2026-12-30 持ち主「直して」— 表の字が大きいままマスの上で切れていた）
//   盤 2×5（横長のマス）・4×4・5×5 を、1920×1080 と 1280×800 で。出力: 盤ごとに 収まる/切れる。SHOTDIR を付けると写真も（司会・解答者も）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || 'x'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const shot = (pg, o) => (process.env.SHOTDIR ? pg.screenshot(o) : null);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  const L = ['この人はだれ？', '京都テルサホールで', '流れている曲は？', '冬の季語', '握って楽しむ', '日本一高い山', '東京の名物', '昔の都', '赤い果物', '青い鳥', 'ことわざ', '野菜', '魚', '花', '国旗', '漢字', '星座', '楽器', '料理', '色', '動物', '乗り物', '道具', '天気', '数字'];
  for (const [rows, cols, open] of [[5, 2, 'done'], [4, 4, 'done'], [5, 5, 'ok']]) {
    const n = rows * cols;
    const P = L.slice(0, n).map((l, i) => ({ label: l, pq: `${l}の問題（${i + 1}）`, answer: `答え${i + 1}` }));
    const Q = { type: 'multi_oral', q: 'パネル', c: P.map(p => p.answer), correct: P.map(p => p.answer), panel: true, panelQ: true, panelFront: 'a', panels: P, design: { gridRows: rows, gridCols: cols } };
    const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await h.addInitScript({ path: FAKEFB });
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(([Q, open]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', panelOpen: open }, questions: [Q] }); }, [Q, open]);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    let t = Date.now();
    for (const i of [0, 1, 3]) {
      t += 50;
      await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]); await h.waitForTimeout(500);
      await h.evaluate((i) => window.App.Studio.pbSelect(i), i); await h.waitForTimeout(200);
      await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(500);
    }
    // 次のマスを選ぶと、取ったマスは判だけに（選んだ直後は問題の枠が出るので、選んだあと誤答で閉じる）
    t += 50;
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]); await h.waitForTimeout(500);
    await h.evaluate(() => window.App.Studio.pbSelect(2)); await h.waitForTimeout(200);
    await h.evaluate(() => window.App.Studio.pbPass && window.App.Studio.pbPass()); await h.waitForTimeout(300);
    const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
    st.pb.sel = null; // 盤だけを見る
    const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    await m.addInitScript({ path: FAKEFB });
    m.on('pageerror', e => console.log('ERR', e.message));
    await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await m.goto(APP); await m.waitForTimeout(800);
    for (const [w, hh] of [[1920, 1080], [1280, 800]]) {
      await m.setViewportSize({ width: w, height: hh });
      await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
      await m.waitForTimeout(1600);
      await shot(m, { path: `${OUT}/stamp-${rows}x${cols}-${w}x${hh}.png` });
      const r = await m.evaluate(() => {
        const cells = [...document.querySelectorAll('.pbv-grid > .pbv-panel.stamped')];
        if (!cells.length) return '判なし';
        // 欄がマスの外に出ていないか、字の欄が字の大きさより低く潰されていないか（前は表の字の欄が潰れて、字の上が切れていた）
        const bad = cells.filter(c => { const cr = c.getBoundingClientRect(); return [...c.children].some(el => { const r = el.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(el).fontSize); return r.height > 0 && (r.top < cr.top - 1 || r.bottom > cr.bottom + 1 || el.clientHeight + 1 < fs); }) || c.scrollHeight > c.clientHeight + 1; });
        return `判${cells.length} ${bad.length ? '切れる' + bad.length : '収まる'}`;
      });
      res.push(`${rows}x${cols} ${w} ${r}`);
    }
    if (process.env.SHOTDIR && rows === 5 && cols === 2) {
      await h.screenshot({ path: `${OUT}/host-${rows}x${cols}.png` });
      const sp = await b.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
      await sp.addInitScript({ path: FAKEFB }); await sp.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); await sp.goto(APP); await sp.waitForTimeout(800);
      await sp.evaluate(([s]) => { myPlayerId = 'p0'; window.App.Ui.showView(window.App.Ui.views.playerGame); renderPlayerPanelBoard(s, { name: 'たろう', periodScore: 0, isAlive: true }); }, [st]);
      await sp.waitForTimeout(600);
      await sp.screenshot({ path: `${OUT}/phone-${rows}x${cols}.png` });
      await sp.close();
    }
    await m.close(); await h.close();
  }
  console.log(res.join(' | '));
  await b.close();
})();
