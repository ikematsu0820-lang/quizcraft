// 確認用: 部屋コード付き（?room=）の解答者・?vcode= のモニターは、作る画面・司会者の画面のファイルを読まない（index.html の qcHost）。
//   それでも画面が同じに出るか — 全部を読んだページで進めた部屋の中身を、軽いページに写して見比べる。
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SETS = [
  { name: 'choice', config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: [0] }] },
  { name: 'buzz', config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: '日本でいちばん長い川は？', correct: ['信濃川'] }] },
  { name: 'assoc', config: { mode: 'buzz' }, questions: [{ type: 'assoc_oral', q: '', c: ['笹', '上野動物園', '白と黒'], correct: ['パンダ'] }] },
  { name: 'sort', config: { mode: 'normal' }, questions: [{ type: 'sort', q: '小さい順に', c: ['1', '2', '3'], correct: [0, 1, 2] }] },
  { name: 'rank', config: { mode: 'normal', scoreType: 'uniform' }, questions: [{ type: 'sort', q: '売上ランキング、上位3つは？', c: ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'いちご'], correct: 'FAD', shuffle: false, initialOrder: 'fixed', rp: 'order' }] },
  { name: 'panel', config: { mode: 'nominate' }, questions: [{ type: 'multi_oral', q: 'パネルクイズ', panel: true, panelStyle: 'board', panelQ: true, panels: [1, 2, 3, 4].map(i => ({ label: String(i), answer: '答' + i, q: '問題' + i })), c: ['答1', '答2', '答3', '答4'], correct: ['答1', '答2', '答3', '答4'] }] },
  { name: 'dobon', config: { mode: 'turn' }, questions: [{ type: 'choice', multi: true, q: '関東の都県でないのは', c: ['東京', '横浜', '千葉', '埼玉'], correct: [1] }] },
  { name: 'territory', config: { mode: 'buzz', gameType: 'territory', tpRows: 3, tpCols: 3, tpPrompt: '読み' }, questions: [1, 2, 3].map(i => ({ type: 'free_oral', q: '問' + i, correct: ['答' + i], tpCell: i - 1 })) },
  { name: 'numgame', config: { mode: 'normal' }, questions: [{ type: 'free_written', q: '富士山の高さは？', correct: ['3,776m'] }] },
];
const errs = [];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (url, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(url.split('?')[1] + ': ' + e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(900);
    return p;
  };
  const dump = (p, room) => p.evaluate((room) => new Promise(r => window.__fakeDb.ref(`rooms/${room}`).once('value', s => r(s.val()))), room);
  const load = (p, room, v) => p.evaluate(([room, v]) => window.__fakeDb.ref(`rooms/${room}`).set(v), [room, v]);
  const join = (p, room) => p.evaluate((room) => { document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  const res = [];
  for (const set of SETS) {
    // 全部を読んだページ: 司会者＋同じページの解答者
    const full = await page(APP, 390, 844);
    await full.evaluate((set) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: set.config, questions: set.questions }); }, set);
    await full.waitForTimeout(1200);
    const room = await full.evaluate(() => window.App.State.currentRoomId);
    await full.evaluate(() => window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')));
    await join(full, room); await full.waitForTimeout(1200);
    const lite = await page(`${APP}?room=${room}`, 390, 844);
    const liteHasHost = await lite.evaluate(() => [!!window.QC_LITE, !!(window.App.Studio || window.App.Creator)]);
    const snaps = [];
    for (let i = 0; i < 4; i++) {
      const v = await dump(full, room); snaps.push(v);
      const st = await full.evaluate(() => window.App.Studio.currentStepId);
      if (st >= 3) break;
      await full.evaluate(() => document.getElementById('console-btn-phase-main').click()); await full.waitForTimeout(700);
    }
    // 軽いページ: 最初の中身を写して参加 → 同じ順に中身を写す。全部のページは解答者の画面を出して同じ中身に戻す
    await load(lite, room, snaps[0]); await join(lite, room); await lite.waitForTimeout(1200);
    const showPlayer = (p) => p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    const out = [];
    const k0s = Object.keys((snaps[0] && snaps[0].players) || {});
    const pid = Object.keys(((await dump(lite, room)) || {}).players || {}).find(k => !k0s.includes(k));
    for (let i = 0; i < snaps.length; i++) {
      const v = JSON.parse(JSON.stringify(snaps[i]));
      // 軽いページの解答者は別の番号で入っているので、全部のページの解答者の中身をその番号に写す
      const fullPlayers = v.players || {}; const k0 = Object.keys(fullPlayers)[0];
      if (k0 && pid && k0 !== pid) { v.players = { [pid]: fullPlayers[k0] }; }
      await load(lite, room, v); await lite.waitForTimeout(900);
      const txt = await lite.evaluate(() => (document.getElementById('player-game-view')?.innerText || document.body.innerText).replace(/\s+/g, ' ').slice(0, 60));
      await lite.screenshot({ path: `${OUT}/lite-${set.name}-${i}.png` });
      out.push(txt);
    }
    // モニター（?vcode=）
    await full.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    await full.waitForTimeout(500); await full.screenshot({ path: `${OUT}/lite-${set.name}-full.png` });
    const mon = await page(`${APP}?vcode=${room}`, 1280, 720);
    // 部屋は全部のページの中にしか無いので、写してからつなぎ直す
    await mon.evaluate(() => document.querySelectorAll('.qd-ov').forEach(o => o.remove()));
    await load(mon, room, snaps[snaps.length - 1]);
    await mon.evaluate((room) => window.App.Viewer.connect(room), room); await mon.waitForTimeout(1500);
    const monTxt = await mon.evaluate(() => [!!(window.App.Studio || window.App.Creator), (document.querySelector('.view:not(.hidden)')?.innerText || '').replace(/\s+/g, ' ').slice(0, 50)]);
    await mon.screenshot({ path: `${OUT}/lite-${set.name}-monitor.png` });
    // 見比べ: 全部を読んだページのモニター（同じ中身）
    const fm = await page(APP, 1280, 720);
    await load(fm, room, snaps[snaps.length - 1]);
    await fm.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.viewerMain); window.App.Viewer.connect(room); }, room); await fm.waitForTimeout(1500);
    await fm.screenshot({ path: `${OUT}/lite-${set.name}-monitor-full.png` });
    await fm.context().close();
    res.push(`${set.name}: 軽い=${liteHasHost[0]} 司会の部品=${liteHasHost[1]} | ${out.join(' / ')} | モニター 司会の部品=${monTxt[0]} 「${monTxt[1]}」`);
    await full.context().close(); await lite.context().close(); await mon.context().close();
  }
  res.forEach(r => console.log(r));
  errs.forEach(e => console.log('ERR ' + e));
  console.log(errs.length ? 'エラーあり' : '軽いページ: エラーなし');
  await b.close();
})();
