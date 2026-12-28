// 確認用: 部屋コード付き（?room=）の解答者・?vcode= のモニターは、作る画面・司会者の画面の動きのファイルを読まない（index.html の qcHost）。
//   それでも画面が全部を読んだ時と同じに出るか — 司会者のページで進めた部屋の中身を、全部を読むページと軽いページに同じように写して、画面を見比べる。
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SETS = {
  choice: { config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: [0] }] },
  buzz: { config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: '日本でいちばん長い川は？', correct: ['信濃川'] }] },
  assoc: { config: { mode: 'buzz' }, questions: [{ type: 'assoc_oral', q: '', c: ['笹', '上野動物園', '白と黒'], correct: ['パンダ'] }] },
  sort: { config: { mode: 'normal' }, questions: [{ type: 'sort', q: '小さい順に', c: ['1', '2', '3'], correct: [0, 1, 2] }] },
  rank: { config: { mode: 'normal', scoreType: 'uniform' }, questions: [{ type: 'sort', q: '売上ランキング、上位3つは？', c: ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'いちご'], correct: 'FAD', shuffle: false, initialOrder: 'fixed', rp: 'order' }] },
  panel: { config: { mode: 'nominate' }, questions: [{ type: 'multi_oral', q: 'パネル', panel: true, panelStyle: 'board', panelQ: true, panels: [1, 2, 3, 4].map(i => ({ label: String(i), answer: '答' + i, q: '問題' + i })), c: ['答1', '答2', '答3', '答4'], correct: ['答1', '答2', '答3', '答4'] }] },
  dobon: { config: { mode: 'turn' }, questions: [{ type: 'choice', multi: true, q: '関東の都県でないのは', c: ['東京', '横浜', '千葉', '埼玉'], correct: [1] }] },
  territory: { config: { mode: 'buzz', gameType: 'territory', tpRows: 3, tpCols: 3, tpPrompt: '読み' }, questions: [1, 2, 3].map(i => ({ type: 'free_oral', q: '問' + i, correct: ['答' + i], tpCell: i - 1 })) },
  written: { config: { mode: 'normal' }, questions: [{ type: 'free_written', q: '富士山の高さは？', correct: ['3,776m'] }] },
};
const errs = [];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (url, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push((url.split('?')[1] || '全部') + ': ' + e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(900);
    return p;
  };
  const dump = (p, room, sub) => p.evaluate(([room, sub]) => new Promise(r => window.__fakeDb.ref(`rooms/${room}${sub || ''}`).once('value', s => r(s.val()))), [room, sub]);
  const load = (p, room, v) => p.evaluate(([room, v]) => window.__fakeDb.ref(`rooms/${room}`).set(v), [room, v]);
  const still = (p) => p.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' + (process.env.LP_CSS || '') });
  const src = await page(APP, 390, 844);
  const res = [];
  for (const [name, set] of Object.entries(SETS).filter(([n]) => ['choice','sort','rank'].includes(n))) {
    await src.evaluate((set) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: set.config, questions: set.questions }); }, set);
    await src.waitForTimeout(1200);
    const room = await src.evaluate(() => window.App.State.currentRoomId);
    const snaps = [];
    for (let i = 0; i < 3; i++) { snaps.push(await dump(src, room)); await src.evaluate(() => document.getElementById('console-btn-phase-main').click()); await src.waitForTimeout(700); }
    const last = snaps[snaps.length - 1];
    // 解答者: 全部を読むページと軽いページ
    const shots = []; let lite = null;
    for (const url of [APP, `${APP}?room=${room}`]) {
      const p = await page(url, 390, 844);
      if (url.includes('?room=')) lite = await p.evaluate(() => [!!window.QC_LITE, !!(window.App.Studio || window.App.Creator)]);
      await load(p, room, snaps[0]);
      await p.evaluate((r) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = r; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
      await p.waitForTimeout(1200);
      const v = JSON.parse(JSON.stringify(last)); v.players = await dump(p, room, '/players');
      await load(p, room, v); await p.waitForTimeout(1300); await still(p); await p.waitForTimeout(200);
      shots.push(await p.screenshot()); await p.context().close();
    }
    fs.writeFileSync(`${OUT}/lite-${name}-player-full.png`, shots[0]); fs.writeFileSync(`${OUT}/lite-${name}-player-lite.png`, shots[1]);
    // モニター: 全部を読むページと軽いページ（?vcode=）
    const mons = [];
    for (const url of [APP, `${APP}?vcode=${room}`]) {
      const p = await page(url, 1280, 720);
      await p.evaluate(() => document.querySelectorAll('.qd-ov').forEach(o => o.remove()));
      await load(p, room, last);
      await p.evaluate((r) => { if (!window.QC_LITE) window.App.Ui.showView(window.App.Ui.views.viewerMain); window.App.Viewer.connect(r); }, room);
      await p.waitForTimeout(1500); await still(p); await p.waitForTimeout(200);
      mons.push(await p.screenshot()); await p.context().close();
    }
    fs.writeFileSync(`${OUT}/lite-${name}-monitor-full.png`, mons[0]); fs.writeFileSync(`${OUT}/lite-${name}-monitor-lite.png`, mons[1]);
    const same = (a, c) => Buffer.compare(a, c) === 0 ? '同じ' : '違う';
    res.push(`${name}: 軽い=${lite[0]} 司会の部品=${lite[1]} 解答者=${same(shots[0], shots[1])} モニター=${same(mons[0], mons[1])}`);
  }
  res.forEach(r => console.log(r));
  errs.forEach(e => console.log('ERR ' + e));
  const ok = !errs.length && res.every(r => /軽い=true 司会の部品=false 解答者=同じ モニター=同じ/.test(r));
  console.log(ok ? '軽いページ: 全部同じ' : '軽いページ: 違いあり');
  await b.close();
})();
