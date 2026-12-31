// 確認用: 早押しボタンの見た目（2026-12-31 持ち主）— どのテーマの色も黒い舞台で見える・横向きとPCで押した後も同じ場所・パネルも同じボタンで盤が動かない
//   http で開く（python3 -m http.server 8765）。写真は dev/tests/out/buzz-look-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const L = ['京都', 'ラーメン', '恐竜', '星座', 'サッカー', '俳句', '昆虫', '鉄道', 'お城'];
const FREE = { type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: '富士山' };
const PANEL = { type: 'multi_oral', q: 'なんでもパネル', panel: true, c: L, correct: L, panels: L.map(a => ({ label: a, answer: a, pts: 10 })), design: { gridRows: 3, gridCols: 3 } };
const shot = (p, n) => p.screenshot({ path: `${OUT}/buzz-look-${n}.png` });
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, Q, theme) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(([Q, theme]) => { window.open = () => null; App.State.currentShowId = 'S'; if (theme) { const d = {}; App.Themes.apply(d, theme); Q.design = Object.assign(d, Q.design || {}); } App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [Q] }); }, [Q, theme]);
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => App.State.currentRoomId);
    await p.evaluate((room) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1200);
    for (let i = 0; i < 6; i++) { if (await p.evaluate((r) => !!window.__fakeDb._get(`rooms/${r}/status/isBuzzActive`), room)) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(700); }
    return { ctx, p, room };
  };
  // 1. 全部のテーマ・配色の色が、黒い受け皿の上で見える（明るさの比3以上）・押せない時の灰色と紛れない
  const colors = async () => {
    const { ctx, p, room } = await open(390, 844, FREE);
    const r = await p.evaluate(async (room) => {
      const T = App.Themes, bad = [];
      const Q = window.__fakeDb._get(`rooms/${room}/questions/0`);
      const lum = (c) => { const n = parseInt(c.slice(1), 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
      let n = 0;
      for (const t of T.list) for (let i = 0; i < Math.max(1, (t.palettes || []).length); i++) {
        const d = {}; T.apply(d, t.id); if (i) T.applyPalette(d, i);
        window.__fakeDb.ref(`rooms/${room}/questions/0`).set(Object.assign({}, Q, { design: d }));
        window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() + n });
        await new Promise(r => setTimeout(r, 120));
        const c = getComputedStyle(document.body).getPropertyValue('--pl-accent').trim();
        const ratio = (lum(c) + 0.05) / (lum('#1c1c21') + 0.05);
        n++; if (!(ratio >= 3)) bad.push(`${t.name}${i} ${c} ${ratio.toFixed(1)}`);
      }
      return `${n}色 沈む色=${bad.join('・') || 'なし'}`;
    }, room);
    await ctx.close(); return r;
  };
  // 2. 押す前と、解答権を取った後のボタンの場所（本物の流れで押す）
  const place = async (w, h) => {
    const { ctx, p } = await open(w, h, FREE, 'plain');
    const at = () => p.evaluate(() => { const r = document.getElementById('player-buzz-btn').getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)}`; });
    const a = await at(); await shot(p, `${w}-ready`);
    await p.evaluate(() => document.getElementById('player-buzz-btn').click()); await p.waitForTimeout(1300);
    const z = await at(); const won = await p.evaluate(() => document.getElementById('player-buzz-btn').textContent.trim()); await shot(p, `${w}-won`);
    await ctx.close(); return `${w} ${a === z ? '同じ場所' : `${a}→${z}`} 「${won}」`;
  };
  // 3. パネル: 盤の上の端が、押す前・解答権・✕のあと・ほかの人の解答中で動かない
  const panel = async (w, h) => {
    const { ctx, p, room } = await open(w, h, PANEL, 'golden');
    const at = () => p.evaluate(() => { const g = document.querySelector('.pbp-grid').getBoundingClientRect(), z = document.querySelector('.pbp-buzz'); return { y: Math.round(g.y), fit: g.bottom <= innerHeight + 1, z: z ? (z.disabled ? '点' : '押せる') : 'なし', bg: z ? getComputedStyle(z, '::before').backgroundImage : '' }; });
    const s = []; const ys = [];
    const rec = async (n) => { const r = await at(); ys.push(r.y); s.push(`${n}=${r.z}`); if (!r.fit) s.push('はみ出し'); await shot(p, `panel-${w}-${n}`); return r; };
    const r0 = await rec('押す前');
    await p.evaluate(() => document.querySelector('.pbp-buzz').click()); await p.waitForTimeout(1300);
    await rec('解答権');
    await p.evaluate(() => document.querySelector('.pbp-panel').click()); await p.waitForTimeout(900);
    await rec('選んだ後');
    await p.evaluate(() => document.querySelector('#hc-judge .hc-judge-ng').click()); await p.waitForTimeout(1300);
    await rec('誤答のあと');
    await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ isBuzzActive: false, currentAnswerer: 'x', currentAnswererName: 'たろう' }), room); await p.waitForTimeout(500);
    await rec('ほかの人');
    await ctx.close();
    return `パネル${w} ${new Set(ys).size === 1 ? '盤=動かない' : `盤=${ys.join('→')}`} ${s.join(' ')} ピンク=${/255, 138, 138/.test(r0.bg) ? 'あり' : 'なし'}`;
  };
  // 一度に開く画面は2つまで（8つ同時だと、ほかの試験と重なった時に写真が時間切れになった）
  const jobs = [() => colors(), () => place(1280, 800), () => place(844, 390), () => place(390, 844), () => panel(390, 844), () => panel(375, 667), () => panel(1280, 800), () => panel(844, 390)];
  const r = [];
  let at = 0;
  await Promise.all([0, 1].map(async () => { while (at < jobs.length) { const i = at++; r[i] = await jobs[i](); } }));
  console.log(r.join(' | '));
  await b.close();
})();
