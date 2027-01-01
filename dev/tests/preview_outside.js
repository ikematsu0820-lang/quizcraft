// プレビューの枠の周りを押しても「閉じる」と同じに閉じる（2027-01-01 持ち主「枠の周り押しても、閉じると同じ挙動になるものに変えてくれると嬉しい」）
//   ・何もない所（上・左右・下の黒い所）を押す・「閉じる」・Esc の3つとも、App.Preview.close を1回だけ通り、閉じた後の作る画面が同じ
//   ・枠の中・どのボタンでも閉じない。ボタンのすぐ横（12px まで）と、文字の確認の言葉でも閉じない
//   ・枠の中で押して外で離した時・外で押して枠の中で離した時・出てすぐ続けて押した時は閉じない
//   モニターと解答者の両方を、PC・スマホ・横向きのスマホで。SHOT=フォルダ を付けると写真も撮る
// http で開く（リポジトリの一番上で python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ng = []; let n = 0;
  const one = async (W, H, name) => {
    const m = W < 1000;
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: m, hasTouch: m });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(async () => {
      App.State.currentShowId = 'S';
      const d = {}; App.Themes.apply(d, 'classic');
      const mk = (q) => ({ type: 'choice', q, c: ['石狩川', '信濃川', '利根川', '天塩川'], correct: [1], correctIndex: 1, design: d, layout: 'standard', align: 'center' });
      await db.ref('saved_sets/S/k').set({ title: '年末クイズ', config: { mode: 'normal' }, questions: [mk('一番長い川は？'), mk('一番短い川は？'), mk('一番広い川は？')] });
      await App.Creator.loadSet('k', (await db.ref('saved_sets/S/k').once('value')).val());
      const P = App.Preview, was = P.close; window.__closed = 0; // 開く時の片づけ（ov なし）は数えない
      P.close = function () { if (this.ov) window.__closed++; return was.apply(this, arguments); };
    });
    await p.waitForTimeout(500);
    // 文字の確認の言葉が出ると、スマホは上の段が1行ふえて枠が下がる。出てから測る・押す
    const open = async (role) => {
      await p.evaluate((role) => { App.Preview.open(); window.__closed = 0; if (role === 'player') document.querySelector('#pv-ov [data-role="player"]').click(); }, role);
      await p.waitForFunction(() => document.querySelector('#pv-ov .pv-state').textContent && !document.getElementById('pv-ov').getAnimations().length); await p.waitForTimeout(100);
    };
    const press = (x, y) => (m ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
    const isOpen = () => p.evaluate(() => !!document.querySelector('#pv-ov:not(.sh-out)'));
    // 閉じた後の作る画面（どの閉じ方でも同じになるはず）
    const after = async () => {
      await p.waitForTimeout(350);
      await p.keyboard.press('ArrowRight'); // 矢印の受け取り口が残っていれば at が動く
      return p.evaluate(() => JSON.stringify({ closed: window.__closed, left: document.querySelectorAll('#pv-ov').length, ov: App.Preview.ov, at: App.Preview.at, body: document.body.className, y: scrollY,
        view: [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id), top: App.Sheet.top() && App.Sheet.top().id }));
    };
    for (const role of ['monitor', 'player']) {
      const at = `${name} ${role === 'monitor' ? 'モニター' : '解答者'}`;
      await open(role);
      if (SHOT && role === 'monitor') await p.waitForTimeout(2500);
      if (SHOT) await p.screenshot({ path: `${SHOT}/${name}-${role === 'monitor' ? 'モニター' : '解答者'}-開いた所.png` });
      // 場所は画面から測る: 枠・言葉・ボタンから離れた所を、上下左右から1つずつ
      const g = await p.evaluate((role) => {
        const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const ov = document.getElementById('pv-ov'), st = R(ov.querySelector(role === 'player' ? '.pv-player' : '.pv-monitor')), say = R(ov.querySelector('.pv-state'));
        const bs = [...ov.querySelectorAll('button')].filter(x => x.getClientRects().length).map(x => ({ ...R(x), k: x.textContent })).filter(x => x.r > 0 && x.l < innerWidth);
        const off = (x, y, r, d) => x < r.l - d || x > r.r + d || y < r.t - d || y > r.b + d;
        const free = [];
        for (let y = 4; y < innerHeight; y += 6) for (let x = 6; x < innerWidth - 12; x += 8) if (off(x, y, st, 3) && off(x, y, say, 3) && bs.every(r => off(x, y, r, 14))) free.push({ x, y });
        const pick = (f, s) => free.filter(f).sort(s)[0];
        const mid = (st.t + st.b) / 2, cx = innerWidth / 2;
        return { st, say, bs, free: free.length, out: {
          '枠の左': pick(q => q.x < st.l, (a, c) => Math.abs(a.y - mid) - Math.abs(c.y - mid) || c.x - a.x),
          '枠の右': pick(q => q.x > st.r, (a, c) => Math.abs(a.y - mid) - Math.abs(c.y - mid) || a.x - c.x),
          '枠の上': pick(q => q.y < st.t, (a, c) => Math.abs(a.x - cx) - Math.abs(c.x - cx) || c.y - a.y),
          '枠の下': pick(q => q.y > st.b, (a, c) => Math.abs(a.x - cx) - Math.abs(c.x - cx) || a.y - c.y),
          '左下': pick(q => q.y > st.b, (a, c) => a.x - c.x || c.y - a.y),
        } };
      }, role);
      const outs = Object.entries(g.out).filter(([, q]) => q);
      if (outs.length < 2) ng.push(`${at}: 枠の周りに押せる所が少ない（${outs.map(o => o[0]).join()}）`);
      // 閉じない所
      const mx = (g.st.l + g.st.r) / 2, my = (g.st.t + g.st.b) / 2;
      const keep = [['枠の中', mx, my], ['枠の左上の角', g.st.l + 3, g.st.t + 14], ['枠の右下の角', g.st.r - 3, g.st.b - 14]];
      if (g.say.r - g.say.l > 4) keep.push(['文字の確認', g.say.r - 4, (g.say.t + g.say.b) / 2]);
      const hit = (x, y) => g.bs.find(r => x >= r.l && x <= r.r && y >= r.t && y <= r.b);
      for (const r of g.bs) for (const [k, x, y] of [['左', r.l - 10, (r.t + r.b) / 2], ['右', r.r + 10, (r.t + r.b) / 2], ['上', (r.l + r.r) / 2, r.t - 10], ['下', (r.l + r.r) / 2, r.b + 10]]) {
        if (x > 1 && y > 1 && x < W - 1 && y < H - 1 && !hit(x, y)) keep.push([`「${r.k}」のすぐ${k}`, x, y]);
      }
      for (const [k, x, y] of keep) { n++; await press(x, y); if (!(await isOpen())) { ng.push(`${at}: ${k}を押すと閉じる`); await p.waitForTimeout(300); await open(role); } }
      // ボタン（閉じる・再生のほか全部）
      for (const r of g.bs.filter(x => !/^(閉じる|再生)$/.test(x.k))) { n++; await press((r.l + r.r) / 2, (r.t + r.b) / 2); await p.waitForTimeout(60); if (!(await isOpen())) { ng.push(`${at}: 「${r.k}」を押すと閉じる`); await p.waitForTimeout(300); await open(role); } }
      // 押してから離すまでに、枠をまたぐ
      if (!m && outs.length) {
        const q = outs[0][1];
        await open(role);
        for (const [k, a, c] of [['枠の中から外へ', [mx, my], [q.x, q.y]], ['外から枠の中へ', [q.x, q.y], [mx, my]]]) {
          n++; await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...c, { steps: 4 }); await p.mouse.up();
          if (!(await isOpen())) { ng.push(`${at}: ${k}引くと閉じる`); await p.waitForTimeout(300); await open(role); }
        }
      }
      // 閉じる: 「閉じる」と同じか
      const want = {};
      const ways = [['閉じる', () => p.click('#pv-ov .pv-close')], ['Esc', () => p.keyboard.press('Escape')], ...outs.map(([k, q]) => [k, () => press(q.x, q.y)])];
      for (const [k, act] of ways) {
        n++; await open(role); await act();
        if (await isOpen()) { ng.push(`${at}: ${k}で閉じない`); await p.evaluate(() => App.Preview.close()); await p.waitForTimeout(300); continue; }
        const s = await after();
        if (!want.s) { want.s = s; if (!/"closed":1,"left":0,"ov":null/.test(s)) ng.push(`${at}: 閉じた後 ${s}`); } else if (s !== want.s) ng.push(`${at}: ${k}の後が「閉じる」と違う\n  ${want.s}\n  ${s}`);
      }
      if (SHOT && role === 'monitor') await p.screenshot({ path: `${SHOT}/${name}-閉じた後.png` });
      // 出てすぐ（開くのに続けて2回押した分）は閉じない。混んでいると押すのが遅れるので、開いた所ですぐ押す
      n++;
      if (await p.evaluate(() => {
        App.Preview.open();
        const e = document.querySelector('#pv-ov .pv-mid'), o = { bubbles: true, clientX: 3, clientY: innerHeight / 2 };
        e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new MouseEvent('click', o));
        const shut = !App.Preview.ov; App.Preview.close(); return shut;
      })) ng.push(`${at}: 出てすぐ押すと閉じる`);
      await p.waitForTimeout(300);
      console.log(`${at}: 閉じる所 ${outs.map(o => o[0]).join('・')} / 閉じない所 ${keep.length}`);
    }
    await ctx.close();
  };
  await one(1280, 800, 'PC'); await one(390, 844, 'スマホ'); await one(844, 390, 'スマホ横向き');
  ng.forEach(x => console.log('NG', x));
  console.log(ng.length ? `preview outside ng ${ng.length}/${n}` : 'preview outside ok');
  await b.close();
  process.exit(ng.length ? 1 : 0);
})();
