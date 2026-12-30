// 確認用: パネルの見出しの画像（2026-12-30 持ち主「見出しの方に入れたい時もある」、5問とも はい）と、問題の画像のボタンを問題の欄の右に
//   作る画面（スマホの浮く表）・モニター 1920×1080 と 1280×800・司会・解答者のスマホ。最後の1行がまとめ。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || 'x'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const log = [];
  const shot = (pg, o) => (process.env.SHOTDIR ? pg.screenshot(o) : null);
  const pic = async (page) => page.evaluate(() => [[600, 900, '#2b6cb0', '人'], [1600, 900, '#c05621', '景'], [800, 800, '#2f855a', '物']].map(([w, hh, col, t]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d');
    x.fillStyle = col; x.fillRect(0, 0, w, hh); x.fillStyle = '#fff'; x.fillRect(w * 0.1, hh * 0.1, w * 0.8, hh * 0.8); x.fillStyle = col;
    x.font = `bold ${Math.min(w, hh) * 0.4}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, hh / 2);
    return c.toDataURL('image/jpeg', 0.8);
  }));
  const mk = ([T, W, S]) => {
    const P = [
      { label: 'この人はだれ？', pq: '', answer: 'ミセス', fimg: T },
      { label: '京都テルサホールで', pq: '京都テルサホールで行われた、日本最大級のボードゲームの祭典を何というでしょう？', answer: 'ゲームマーケット' },
      { label: '', pq: 'この景色はどこ？', answer: '富士山', fimg: W },
      { label: '流れている曲は？', pq: '', answer: '紅蓮華', img: W },
      { label: '握る', pq: '握って感触を楽しむ柔らかいおもちゃは？', answer: 'スクイーズ', fimg: S },
      { label: '冬の季語', pq: '「こたつ」は何の季節の季語？', answer: '冬' },
      { label: '', pq: '', answer: 'あ', fimg: S },
      { label: 'あ', pq: 'あ', answer: 'あ' },
      { label: 'あ', pq: 'あ', answer: 'あ' },
      { label: '流れている曲は？', pq: '', answer: 'あ', img: T },
    ];
    return { type: 'multi_oral', q: '冒頭文インディアンポーカー', c: P.map(p => p.answer), correct: P.map(p => p.answer), panel: true, panelQ: true, panelFront: 'a', panels: P, design: { gridRows: 5, gridCols: 2 } };
  };
  // 作る画面（スマホ）: 浮く表
  {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const c = await ctx.newPage(); c.on('pageerror', e => log.push('ERR ' + e.message));
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await c.goto(APP); await c.waitForTimeout(800);
    const Q = mk(await pic(c));
    await c.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await c.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await c.waitForTimeout(400);
    await c.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await c.waitForTimeout(800);
    await c.evaluate((Q) => window.App.Creator.renderForm(Q.type, Q), Q); await c.waitForTimeout(900);
    await c.evaluate(() => { const rows = document.querySelectorAll('#pb-list .pb-row'); window.App.CreatorScript.popItem(rows[7] || rows[0]); }); await c.waitForTimeout(900);
    await c.evaluate(() => { const b = document.querySelectorAll('#cs-pop .csp-blk')[7]; b && b.scrollIntoView({ block: 'start' }); });
    await c.waitForTimeout(300);
    await shot(c, { path: `${OUT}/make-pop-8.png` });
    await c.evaluate(() => { const b = document.querySelectorAll('#cs-pop .csp-blk')[0]; b && b.scrollIntoView({ block: 'start' }); });
    await c.waitForTimeout(300);
    await shot(c, { path: `${OUT}/make-pop-1.png` });
    log.push('作る: ' + await c.evaluate(() => {
      const blk = document.querySelectorAll('#cs-pop .csp-blk')[7];
      if (!blk) return '表なし';
      const num = blk.querySelector('.csp-fnum input'), img = blk.querySelector('.csp-fimg > span');
      const a = num && num.getBoundingClientRect(), s = img && img.getBoundingClientRect();
      const over = a && s && s.left < a.right && s.top < a.bottom && s.bottom > a.top;
      return `画像の字=${!s ? 'なし' : over ? 'かぶる' : 'かぶらない'} 見出しの画像=${blk.querySelector('.csp-fimgb') ? 'あり' : 'なし'}`;
    }));
    // 閉じて保存の形
    await c.evaluate(() => document.querySelector('#cs-pop .csp-done')?.click()); await c.waitForTimeout(600);
    log.push('保存: ' + await c.evaluate(() => { const q = { type: 'multi_oral' }; try { window.App.PanelBoard.fillData(q); } catch (e) { return 'エラー ' + e.message; } return (q.panels || []).map((p, i) => p.fimg ? i + 1 : '').filter(Boolean).join(',') || 'なし'; }));
    await ctx.close();
  }
  // 遊ぶ画面
  const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await h.addInitScript({ path: FAKEFB });
  h.on('pageerror', e => log.push('ERR ' + e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const Q = mk(await pic(h));
  await h.evaluate(([Q]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', panelOpen: 'done' }, questions: [Q] }); }, [Q]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.addInitScript({ path: FAKEFB });
  m.on('pageerror', e => log.push('ERR ' + e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const sp = await b.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  await sp.addInitScript({ path: FAKEFB }); await sp.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); await sp.goto(APP); await sp.waitForTimeout(800);
  const st = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
  const show = async (tag) => {
    const s = await st();
    for (const [w, hh] of [[1920, 1080], [1280, 800]]) {
      await m.setViewportSize({ width: w, height: hh });
      await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [s, Q]);
      await m.waitForTimeout(900);
      await shot(m, { path: `${OUT}/mon-${tag}-${w}x${hh}.png` });
    }
    log.push(`モニター ${tag}: ` + await m.evaluate(() => {
      const cells = [...document.querySelectorAll('.pbv-grid > .pbv-panel')];
      return cells.map(c => { const im = c.querySelector('.pbv-fimg'); if (!im) return '・'; const r = im.getBoundingClientRect(), cr = c.getBoundingClientRect(); if (!(r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.height > 10)) return 'はみ出す';
        // 絵そのもの（入れ物いっぱいの箱ではなく）の角が丸い・縦横の比がそのまま（2026-12-30 点検の1）
        const k = im.naturalWidth / im.naturalHeight, rr = parseFloat(getComputedStyle(im).borderTopLeftRadius);
        if (!(rr > 0) || Math.abs(r.width / r.height - k) > 0.03 * k) return '角';
        // 点の札は絵の上（点検の2）
        const pt = c.querySelector('.pbv-pts'); if (pt) { const q = pt.getBoundingClientRect(); const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (top && top !== pt && !pt.contains(top)) return '点'; }
        return '絵'; }).join('');
    }));
    // 解答者
    const face = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/pbFace`), room);
    if (face) await sp.evaluate(([room, face]) => window.__fakeDb.ref(`rooms/${room}/pbFace`).set(face), [room, face]);
    await sp.evaluate(([s, room]) => { myPlayerId = 'p0'; myRoomId = room; window.App.Ui.showView(window.App.Ui.views.playerGame); renderPlayerPanelBoard(s, { name: 'たろう', periodScore: 0, isAlive: true }); }, [s, room]);
    await sp.waitForTimeout(1200);
    await shot(sp, { path: `${OUT}/phone-${tag}.png` });
    log.push(`解答者 ${tag}: 絵=${await sp.evaluate(() => [...document.querySelectorAll('#player-panelboard .pbp-fimg')].filter(im => { // 角が丸い・字は1行の帯（点検の1・3）
      const r = im.getBoundingClientRect(), k = im.naturalWidth / im.naturalHeight; if (!(parseFloat(getComputedStyle(im).borderTopLeftRadius) > 0) || Math.abs(r.width / r.height - k) > 0.05 * k) return false;
      const lab = im.closest('.pbp-panel').querySelector('.pbp-label'); if (!lab || !lab.textContent.trim()) return true;
      return lab.getBoundingClientRect().height <= parseFloat(getComputedStyle(lab).fontSize) * 1.6 + 2; }).length)}`);
  };
  await show('board');
  await shot(h, { path: `${OUT}/host-board.png` });
  // 別の見せ方: マスいっぱいに（はみ出す所は切る）。見出しの字は絵の上に重ねる
  await m.addStyleTag({ content: '.pbv-panel.fimgface{padding:0 !important;position:relative}.pbv-panel.fimgface .pbv-fimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.pbv-panel.fimgface .pbv-flab{position:absolute;left:0;right:0;bottom:0;padding:0.4cqh 0;background:rgba(0,0,0,0.6)}' });
  {
    const s = await st();
    await m.setViewportSize({ width: 1920, height: 1080 });
    await m.evaluate(([st, Q]) => { const V = window.App.Viewer; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [s, Q]);
    await m.waitForTimeout(900);
    await shot(m, { path: `${OUT}/mon-cover-1920x1080.png` });
  }
  await m.evaluate(() => document.querySelectorAll('style').forEach(x => { if (/fimgface\{padding:0/.test(x.textContent)) x.remove(); }));
  log.push(`司会: 絵=${await h.evaluate(() => [...document.querySelectorAll('.pbc-fimg')].filter(im => { // 字・点と重ならない（点検の4）
    const r = im.getBoundingClientRect(); const t = im.closest('.pbc-tile');
    return ![t.querySelector('.pbc-label'), t.querySelector('.pbc-no span'), t.querySelector('.pbc-no')].some(e => { if (!e) return false; const q = e.getBoundingClientRect(); return q.width && q.left < r.right && r.left < q.right && q.top < r.bottom && r.top < q.bottom; }); }).length)}`);
  // 1つ取ったあと（済の判）
  let t = Date.now();
  await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]); await h.waitForTimeout(600);
  await h.evaluate(() => window.App.Studio.pbSelect(0)); await h.waitForTimeout(300);
  await show('sel');
  await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
  await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t + 50]); await h.waitForTimeout(600);
  await h.evaluate(() => window.App.Studio.pbSelect(5)); await h.waitForTimeout(300);
  await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
  await show('after');
  console.log(log.join('\n'));
  const g = (k) => (log.find(l => l.startsWith(k)) || '').replace(/^[^:]*: /, '');
  console.log(`まとめ: 作る=${g('作る')} 保存=${g('保存')} 盤=${g('モニター board')} 取った後=${g('モニター after')} 司会=${g('司会')} 解答者=${g('解答者 board')}/${g('解答者 after')}`);
  await b.close();
})();
