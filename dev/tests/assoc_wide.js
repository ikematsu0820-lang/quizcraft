// 確認用: 連想（早押し）の解答者画面 — PCの横長でヒント4つと PUSH が重ならないか・押した後に案内の字が残らないか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SIZES = (process.env.SIZES || '1440x900,1920x1080,1280x720,390x844').split(',');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const sz of SIZES) {
    const [w, hh] = sz.split('x').map(Number);
    const ctx = await b.newContext({ viewport: { width: w, height: hh } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [{ type: 'assoc_oral', q: 'ヒントから連想されるものは？', c: ['日本でいちばん高い山の標高は3776m', '静岡県と山梨県にまたがる', '世界文化遺産に登録された', '江戸時代に最後の噴火があった'], correct: ['富士山'] }] }); });
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'はなこ'; document.getElementById('join-room-btn').click(); }, room);
    await h.waitForTimeout(1200);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    // ヒントを4つとも開く（司会の画面で開くのと同じ印）
    await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ revealedMulti: { 0: true, 1: true, 2: true, 3: true } }), room);
    const showPlayer = () => h.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    await showPlayer(); await h.waitForTimeout(600);
    const ov = await h.evaluate(() => {
      const btn = document.getElementById('player-buzz-btn'); if (!btn) return 'ボタンなし';
      const br = btn.getBoundingClientRect();
      const hints = [...document.querySelectorAll('#player-game-view *')].filter(e => /3776|噴火|世界文化|またがる/.test(e.textContent) && e.children.length === 0 && e.offsetParent);
      const bad = hints.filter(e => { const r = e.getBoundingClientRect(); return r.bottom > br.top + 2 && r.top < br.bottom - 2 && r.right > br.left && r.left < br.right; }).map(e => e.textContent.slice(0, 8));
      return `ヒント${hints.length}つ・ボタン上端=${Math.round(br.top)} 重なり=${bad.length ? bad.join(',') : 'なし'}`;
    });
    console.log(sz, ov);
    await h.screenshot({ path: `${OUT}/assoc-wide-${sz}.png` });
    await h.evaluate(() => document.getElementById('player-buzz-btn').click());
    await h.waitForTimeout(700);
    const after = await h.evaluate(() => { const b = document.getElementById('player-buzz-btn'); return b ? (b.disabled ? '押せない ' : '押せる ') + getComputedStyle(b, '::after').content : ''; });
    console.log(sz, '押した後の案内(押せない時は none):', after);
    await ctx.close();
  }
  await b.close();
})();
