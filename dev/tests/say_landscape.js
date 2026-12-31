// 確認用: 1対多のマス目（解答者・横長）— 横向きのスマホでも大きい・手書きの板や凡例と重ならない・開いても番が変わっても動かない（2026-12-31 持ち主「大きくする」）
//   口頭／手書き × 早押しあり／なし × 会場／スマホだけ／手元にモニター、2×5 と 7×7。大きさはどれも style_player.css の --pbs-side 1か所から
//   出力: 全部よければ「say landscape ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const N = ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'かき', 'すいか', 'メロン', 'いちご', 'ブルーベリー'];
// マスの幅の下限（px）。前は 844×390 で 15（2×5）・9（7×7）だった
const MIN = { 844: { '2x5': 50, '7x7': 24 }, 667: { '2x5': 34, '7x7': 20 }, 1280: { '2x5': 90, '7x7': 50 } };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  const run = async (w, h, bz) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(([L, bz]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: bz ? 'buzz' : 'normal' }, questions: [{ type: 'multi_oral', q: 'くだもの', panel: true, panelSay: true, c: L, correct: L, panels: L.map(l => ({ label: l, answer: l, pts: 10 })), design: { gridRows: 2, gridCols: 5 } }] }); }, [N, bz]);
    await p.waitForTimeout(900);
    const room = await p.evaluate(() => App.State.currentRoomId);
    await p.evaluate((room) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1000);
    const me = await p.evaluate(r => Object.entries(window.__fakeDb._get(`rooms/${r}/players`) || {}).find(([k, v]) => v.name === 'あなた')[0], room);
    for (const [R, C] of [[2, 5], [7, 7]]) for (const write of [false, true]) for (const where of ['venue', 'phone', 'mon']) {
      if (where === 'mon' && (bz || w === 1280)) continue; // 手元のモニターとボタンが並ぶ形は、大きさの下限を決めていない
      const tag = `${w} ${R}x${C} ${write ? '手書き' : '口頭'}${bz ? '早押し' : ''} ${where}`; const seen = [];
      // 最初 → ほかの人の番で1つ開く（凡例が出る）→ 自分の番で3つ
      for (const [mine, open] of [[true, []], [false, [1]], [true, [1, 4, 2]]]) {
        await p.evaluate(([room, me, n, C, open, mine, N, write, where, bz]) => window.__fakeDb.ref(`rooms/${room}/status`).update({ step: 'panelboard', qIndex: 0, t: Date.now(), isBuzzActive: false, currentAnswerer: mine ? me : 'x', currentAnswererName: mine ? 'あなた' : '営業部の田中', isTurnMode: !bz, playMode: where === 'venue' ? 'venue' : 'phone', playerMonitor: where === 'mon', pb: { theme: 'くだものの名前', say: true, write, panels: Array.from({ length: n }, (_, i) => open.includes(i) ? { label: '', pts: 10, r: 'ok', answer: N[(i + 8) % 10], c: i % 2 ? '#4b8fe0' : '#4caf7a' } : { label: '', pts: 10 }), lineCols: C, seq: 1, owners: open.length ? [{ c: '#4b8fe0', name: 'あなた', n: 2 }, { c: '#4caf7a', name: '営業部の田中', n: 1 }] : null, last: open.length ? { idx: open[open.length - 1], ok: true, pid: me, pts: 10 } : null } }), [room, me, R * C, C, open, mine, N, write, where, bz]);
        await p.waitForFunction(([C, n, w]) => document.querySelectorAll('.pbs-dot').length === C && document.querySelectorAll('.pbs-dot.on').length === n && document.getElementById('player-panelboard').classList.contains('is-write') === w, [R * C, open.length, write]); await p.waitForTimeout(160);
        seen.push(await p.evaluate(() => {
          const pick = (s) => { const e = [...document.querySelectorAll(s)].find(x => x.offsetWidth && getComputedStyle(x).visibility !== 'hidden'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
          const map = pick('.pbs-map'), n = pick('.pbs-count'), pad = pick('#pbp-write'), out = [];
          const box = { マス目: map && [map[0], map[1], map[2], n[3]], 帯: pick('.pbp-seat') || pick('.pbp-status'), 一覧: document.querySelector('.pbs-row') ? pick('.pbs-list') : null, 板: pad, 凡例: pick('.pbp-legend') };
          if (document.body.classList.contains('pl-mon') && pad && pick('.pbp-seat')) box.帯 = null;
          const ks = Object.keys(box).filter(k => box[k]);
          ks.forEach((k, i) => {
            const a = box[k]; if (a[3] > innerHeight + 1 || a[2] > innerWidth + 1 || a[0] < -1) out.push(`${k}が画面の外`);
            ks.slice(i + 1).forEach(j => { const c = box[j]; if (a[0] < c[2] - 1 && c[0] < a[2] - 1 && a[1] < c[3] - 1 && c[1] < a[3] - 1) out.push(`${k}と${j}が重なる`); });
          });
          if (pad && map && Math.abs(pad[1] - map[1]) > 2) out.push(`板の上の端がずれる ${pad[1] - map[1]}`);
          if (pad) { const c = document.querySelector('#pbp-write canvas').getBoundingClientRect(); if (c.height < 110 || c.width < 180) out.push(`板が小さい ${Math.round(c.width)}×${Math.round(c.height)}`); }
          return { map: map && map.join(), dot: map ? Math.round(document.querySelector('.pbs-dot').getBoundingClientRect().width) : 0, out };
        }));
        if (process.env.SHOTDIR) await p.screenshot({ path: `${OUT}/${tag.replace(/ /g, '-')}-${open.length}.png` });
      }
      const maps = new Set(seen.map(r => r.map).filter(Boolean)), dot = Math.max(...seen.map(r => r.dot)), min = MIN[w][`${R}x${C}`];
      if (maps.size !== 1) bad.push(`${tag}: マス目が動く ${[...maps].join(' → ')}`);
      if (dot < min) bad.push(`${tag}: マスが小さい ${dot} < ${min}`);
      const o = [...new Set(seen.flatMap(r => r.out))]; if (o.length) bad.push(`${tag}: ${o.join('・')}`);
    }
    // 板に線を引いて送れる（板の形を変えても、指の場所に線が出る）
    if (w === 844 && !bz) {
      await p.evaluate(([room, me, N]) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now(), playMode: 'venue', playerMonitor: false, currentAnswerer: me, pb: { theme: 'x', say: true, write: true, panels: N.map(() => ({ label: '', pts: 10 })), lineCols: 5, seq: 2 } }), [room, me, N]);
      await p.waitForFunction(() => !document.querySelector('.pbp-theme') && document.querySelector('#pbp-write:not([hidden]) canvas')); await p.waitForTimeout(400); // 会場の形に変わってから測る
      const c = await p.evaluate(() => { const r = document.querySelector('#pbp-write canvas').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
      await p.mouse.move(c[0] + c[2] * 0.8, c[1] + c[3] * 0.8); await p.mouse.down(); await p.mouse.move(c[0] + c[2] * 0.85, c[1] + c[3] * 0.85, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(500);
      const d = await p.evaluate(() => { const c = document.querySelector('#pbp-write canvas'), g = c.getContext('2d'), a = g.getImageData(0, 0, c.width, c.height).data; let x = 0, y = 0, n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 100 && a[i] < 90) { x += (i / 4) % c.width; y += Math.floor(i / 4 / c.width); n++; } return n ? [x / n / c.width, y / n / c.height] : null; });
      const h2 = await p.evaluate(() => document.querySelector('#pbp-write canvas').getBoundingClientRect().height); if (Math.abs(h2 - c[3]) > 0.5) bad.push(`書き始めに板の高さが変わる ${c[3]} → ${h2}`);
      if (!d || Math.abs(d[0] - 0.825) > 0.04 || Math.abs(d[1] - 0.825) > 0.06) bad.push(`板の線の場所 ${d}`);
    }
    await ctx.close();
  };
  const jobs = []; for (const [w, h] of [[844, 390], [667, 375], [1280, 800]]) for (const bz of [false, true]) jobs.push([w, h, bz]);
  let at = 0; await Promise.all([0, 1, 2].map(async () => { while (at < jobs.length) await run(...jobs[at++]); }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `say landscape NG ${bad.length}` : 'say landscape ok');
})();
