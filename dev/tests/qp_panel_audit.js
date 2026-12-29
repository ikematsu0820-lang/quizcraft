// 確認用: パネルで選んだマスの画像を、問題の枠に出す（2026-12-29 持ち主「開いた問題に画像を載せれるように。枠いっぱい問題に注意」）
//   ・画像だけのマス（問題文なし）: 枠に画像が出る。縦長・横長とも枠からはみ出さない
//   ・画像＋長い問題文: 画像は枠の半分まで、文は残りに収まる
//   ・誤答のあと（同じ問題で次の人）: 細い帯に小さく
//   出力: 1920×1080 と 1280×800 の判定。SHOTDIR を付けると写真も（解答者のスマホも）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch();
  const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await h.addInitScript({ path: FAKEFB });
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  // 絵: 縦長（ジャケット風）・横長（写真風）
  const [TALL, WIDE] = await h.evaluate(() => [[600, 900, '#2b6cb0', '縦'], [1600, 900, '#c05621', '横']].map(([w, hh, col, t]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d');
    x.fillStyle = col; x.fillRect(0, 0, w, hh); x.fillStyle = '#fff'; x.fillRect(w * 0.1, hh * 0.1, w * 0.8, hh * 0.8); x.fillStyle = col;
    x.font = `bold ${Math.min(w, hh) * 0.4}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, hh / 2);
    return c.toDataURL('image/jpeg', 0.8);
  }));
  const LONG = '「taonini」「Molynk」「Mellojoy」などのブランドで知られる、握って感触を楽しむ柔らかいおもちゃのことをなんというでしょう。';
  const P = [
    { label: 'インディアンポーカー', pq: '', answer: 'ミセス', img: TALL },
    { label: '京都テルサホールで', pq: '京都テルサホールで行われた、日本最大級のボードゲームの祭典を何というでしょう？', answer: 'ゲームマーケット' },
    { label: '曲当て', pq: '', answer: '紅蓮華', img: WIDE },
    { label: '「taonini」', pq: LONG, answer: 'スクイーズ', img: WIDE },
  ];
  const Q = { type: 'multi_oral', q: '冒頭文インディアンポーカー', c: P.map(p => p.answer), correct: P.map(p => p.answer), panel: true, panelQ: true, panelFront: 'a', panels: P, design: { gridRows: 2, gridCols: 2 } };
  const CONF = { mode: 'buzz', panelOpen: 'done', panelWrong: 'keep' };
  await h.evaluate(([Q, CONF]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: CONF, questions: [Q] }); }, [Q, CONF]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }); window.__fakeDb.ref(`rooms/${room}/players/p1`).set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.addInitScript({ path: FAKEFB });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const sp = process.env.SHOTDIR ? await b.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }) : null;
  if (sp) { await sp.addInitScript({ path: FAKEFB }); await sp.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); await sp.goto(APP); await sp.waitForTimeout(800); }
  const st = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
  const show = async () => {
    const s = await st();
    await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [s, Q]);
    await m.waitForTimeout(900);
  };
  const phone = async (name, pid) => {
    if (!sp) return;
    const s = await st();
    await sp.evaluate(([s, pid]) => { myPlayerId = pid; window.App.Ui.showView(window.App.Ui.views.playerGame); renderPlayerPanelBoard(s, { name: pid === 'p0' ? 'たろう' : 'はなこ', periodScore: 0, isAlive: true }); }, [s, pid]);
    await sp.waitForTimeout(500);
    await sp.screenshot({ path: `${OUT}/phone-${name}.png` });
  };
  const card = () => m.evaluate(() => {
    const c = document.querySelector('.pbv-qcard'), pbv = document.querySelector('.pbv');
    if (!c) return '枠=なし';
    const img = c.querySelector('.pbv-qimg'), t = c.querySelector('.pbv-qtext');
    const cr = c.getBoundingClientRect(), vr = pbv.getBoundingClientRect();
    const inside = (r) => r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.left >= cr.left - 1 && r.right <= cr.right + 1;
    const out = [`枠=${cr.bottom <= vr.bottom + 1 ? 'あり' : 'はみ出す'}`];
    if (img) { const ir = img.getBoundingClientRect(); out.push(`画像=${!img.naturalWidth ? '読めない' : inside(ir) && ir.height > 20 ? '収まる' : 'はみ出す'}${t ? ` 半分=${ir.height <= (cr.height) * 0.56 ? 'まで' : '超え'}` : ''}`); } else out.push('画像=なし');
    if (t) { const tr = t.getBoundingClientRect(); out.push(`文=${inside(tr) && t.scrollWidth <= t.clientWidth + 1 ? '収まる' : 'はみ出す'}`); }
    if (c.classList.contains('mini')) out.push('帯');
    return out.join(' ');
  });
  const meas = (name) => m.evaluate((name) => {
    const c = document.querySelector('.pbv-qcard'), img = c && c.querySelector('.pbv-qimg'), t = c && c.querySelector('.pbv-qtext');
    const stage = (document.getElementById('viewer-content') || document.body).getBoundingClientRect();
    if (!c) return name + ' 枠なし';
    const cr = c.getBoundingClientRect(); const R = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    let drawn = null; if (img && img.naturalWidth) { const ir = img.getBoundingClientRect(); const sc = Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight); drawn = [Math.round(img.naturalWidth * sc), Math.round(img.naturalHeight * sc), Math.round(100 * img.naturalHeight * sc / stage.height) + '%', 'box', R(ir), getComputedStyle(img).objectFit, getComputedStyle(img).borderRadius]; }
    return name + ' ' + JSON.stringify({ stage: R(stage), card: R(cr), cls: c.className, drawn, text: t ? [R(t.getBoundingClientRect()), getComputedStyle(t).fontSize] : null, cardBg: getComputedStyle(c).backgroundColor, cardBorder: getComputedStyle(c).border, shadow: getComputedStyle(c).boxShadow });
  }, name);
  const res = [];
  let tm = Date.now();
  const buzz = async (pid) => { tm += 10; await h.evaluate(([room, pid, t]) => window.__fakeDb.ref(`rooms/${room}/players/${pid}`).update({ buzzTime: t, buzzPressAt: t }), [room, pid, tm]); await h.waitForTimeout(600); };
  for (const [i, tag] of [[0, 'tall'], [2, 'wide'], [3, 'text']]) {
    await buzz('p0');
    await h.evaluate((i) => window.App.Studio.pbSelect(i), i); await h.waitForTimeout(300);
    for (const [w, hh] of [[1920, 1080], [1280, 800]]) {
      await m.setViewportSize({ width: w, height: hh });
      await show();
      if (process.env.SHOTDIR) await m.screenshot({ path: `${OUT}/qimg-${tag}-${w}x${hh}.png` });
      console.log('M', await meas(`${tag}-${w}`));
      res.push(`${tag} ${w} ${await card()}`);
    }
    await phone(tag, 'p0');
    if (i === 0) {
      // 誤答 → 同じ問題で次の人（細い帯）
      await h.evaluate(() => window.App.Studio.pbJudge(false)); await h.waitForTimeout(700);
      await m.setViewportSize({ width: 1920, height: 1080 });
      await show();
      if (process.env.SHOTDIR) await m.screenshot({ path: `${OUT}/qimg-tall-wrong-1920x1080.png` });
      console.log('M', await meas('wrong-1920'));
      await m.setViewportSize({ width: 1280, height: 800 }); await show(); await m.screenshot({ path: `${OUT}/qimg-tall-wrong-1280x800.png` }); console.log('M', await meas('wrong-1280'));
      res.push(`誤答の後 ${await card()}`);
      await buzz('p1');
    }
    if (i === 3 && process.env.SHOTDIR) await h.screenshot({ path: `${OUT}/host-1280x800.png` });
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
  }
  console.log(res.join(' | '));
  await b.close();
})();
