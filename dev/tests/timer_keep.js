// 問題や番が替わる時に、時計が消えないか（2027-01-01 持ち主「切り替わりタイミングのタイマーなんとかなるといいな」）
//   前は「前の時計を消す」「次の問題を出す」「時計を動かす」を別々に書いていて、知らせが1つずつ届く間だけ、モニターの玉が消えていた。
//   司会者・モニター・解答者を本番と同じ画面で並べ、書き込みを1つずつ間をあけて届ける（本物の通信と同じ。fakefb と local_db はまとめて届けるので、そのままでは気づけない）。
//   見る物: ①1コマずつ、玉・帯・「あと◯秒」が出たままか ②写真と秒が同じコマで替わるか ③届いた知らせに、時計だけが抜けた物が無いか
//   使い方: node dev/tests/timer_keep.js（http://127.0.0.1:8765 が要る）  SHOT=フォルダ で、替わる前後のコマを残す
const path = require('path'), fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const SRC = fs.readFileSync(path.resolve(__dirname, '../../local_db.js'), 'utf8');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 書き込み1つ＝知らせ1つ。GAP ミリ秒ずつあけて届ける
const GAP = 40;
const at = SRC.indexOf('const notify = () => {'), end = SRC.indexOf('const snap = (path, json)');
if (at < 0 || end < at) { console.log('ERR local_db.js の notify が見つからない'); process.exit(1); }
const WIRE = SRC.slice(0, at) + `const notify = () => {
    (store.wire = store.wire || []).push(JSON.stringify(store.root));
    const st = Object.values(store.root.rooms || {}).map(r => r.status).find(Boolean) || {};
    (store.log = store.log || []).push({ t: performance.now(), q: st.qIndex, step: st.step, timer: !!st.timer, ans: !!st.answerTimer });
    if (store.pending) return;
    const go = () => {
        const s = store.wire.shift();
        if (s === undefined) { store.pending = null; return; }
        const root = JSON.parse(s), get = (p) => split(p).reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), root);
        store.listeners.slice().forEach(l => { const v = JSON.stringify(get(l.path) ?? null); if (v === l.last) return; l.last = v; try { l.fire(v); } catch (e) { console.error(e); } });
        store.pending = setTimeout(go, ${GAP});
    };
    store.pending = setTimeout(go, 0);
};
` + SRC.slice(end);
const pic = (c) => 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`).toString('base64');
const PICS = ['#3366cc', '#cc6633', '#33aa66'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const bad = [];
const ok = (name, v, why) => { if (!v) bad.push(`${name}: ${why}`); };

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] } : {});
  // 1つの形を始めて、コマごとの控えを返す
  const play = async (name, conf, questions, act) => {
    const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/^https:\/\/[^/]*(gstatic|googleapis\.com\/(?!css)|jsdelivr)/, r => r.abort());
    await ctx.route(/\/local_db\.js/, r => r.fulfill({ contentType: 'text/javascript', body: WIRE }));
    const p = await ctx.newPage();
    p.on('pageerror', e => bad.push(`${name}: ERR ${e.message}`));
    await p.goto(APP);
    await p.waitForFunction(() => window.App && window.App.Trial && window.App.Studio && window.App.Themes);
    await p.evaluate(([c, q]) => window.App.Trial.begin(c, q), [conf, questions]);
    const frame = async (re) => { for (let i = 0; i < 100; i++) { const f = p.frames().find(x => re.test(x.url())); if (f) return f; await sleep(100); } throw new Error(`${name}: 画面が開かない ${re}`); };
    const host = await frame(/testHost=/), mon = await frame(/vcode=/), pl = await frame(/autoName=/);
    await pl.waitForFunction(() => window.App && document.getElementById('player-game-view') && !document.getElementById('player-game-view').classList.contains('hidden'));
    await mon.waitForFunction(() => window.App && window.App.Viewer && window.App.Viewer._st);
    await host.waitForFunction(() => Object.keys(window.App.Data.players || {}).length >= 3);
    // 見えているか（大きさがあり、薄くなっていない）
    const watch = (f, kind) => f.evaluate((kind) => {
      const seen = (e) => { if (!e || !e.getClientRects().length) return false; for (let x = e; x && x !== document.body; x = x.parentElement) { const c = getComputedStyle(x); if (c.visibility === 'hidden' || Number(c.opacity) < 0.99) return false; } return true; };
      const txt = (e) => (e ? e.textContent.trim() : '');
      window.__f = [];
      let root = null, made = 0;
      const S = window.App.Sound;
      if (kind === 'mon') { window.__snd = []; const orig = S.play; S.play = function (d, k) { window.__snd.push(k); return orig.apply(this, arguments); }; }
      const look = () => {
        const r = { t: performance.now() };
        if (kind === 'mon') {
          const ball = document.querySelector('#viewer-content > .tv-root');
          if (ball && ball !== root) { root = ball; made++; }
          const img = document.querySelector('#viewer-main-text img');
          Object.assign(r, { on: seen(ball), n: txt(ball && ball.querySelector('.tv-num')), pic: img && seen(img) ? [...img.src].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 999983, 7) : '', made, tag: txt(document.querySelector('#viewer-main-text .qs-num')), chip: txt(document.querySelector('#viewer-content > .tv-answer-chip')) });
        } else {
          const d = document.getElementById('answer-timer-disp');
          Object.assign(r, { on: seen(d && d.querySelector('#pl-clock')), n: txt(d && d.querySelector('.pl-clock-num b')) });
        }
        const last = window.__f[window.__f.length - 1];
        const k = JSON.stringify({ ...r, t: 0 });
        if (!last || last.k !== k) window.__f.push({ ...r, k });
        requestAnimationFrame(look);
      };
      look();
    }, kind);
    await watch(mon, 'mon'); await watch(pl, 'pl');
    const press = () => host.evaluate(() => document.getElementById('console-btn-phase-main').click());
    await act({ p, host, mon, pl, press });
    const out = { mon: await mon.evaluate(() => window.__f), pl: await pl.evaluate(() => window.__f), snd: await mon.evaluate(() => window.__snd), log: await p.evaluate(() => window.__trialStore.log) };
    await ctx.close();
    // ③ 時計の抜けた知らせが、時計のある知らせの間に一瞬だけ挟まっていないか
    ['timer', 'ans'].forEach(k => {
      for (let i = 1; i < out.log.length; i++) {
        if (!out.log[i - 1][k] || out.log[i][k]) continue;
        const back = out.log.slice(i).find(x => x[k]);
        if (back && back.t - out.log[i].t < 200) { bad.push(`${name}: ${k === 'timer' ? '問題の時計' : '答える人の時計'}だけ抜けた知らせ（${out.log[i].q + 1}問目 ${out.log[i].step} → ${Math.round(back.t - out.log[i].t)}ミリ秒後に戻る）`); break; }
      }
    });
    return out;
  };
  const until = (f, fn, arg) => f.waitForFunction(fn, arg, { timeout: 30000, polling: 30 });
  // 秒の並び（同じ数は1つに）
  const nums = (list) => list.map(x => x.n).filter((n, i, a) => n !== a[i - 1]);
  const keep = (name, list, want) => {
    const a = list.findIndex(x => x.on), z = list.length - 1 - [...list].reverse().findIndex(x => x.on);
    const run = list.slice(a, z + 1), gone = run.find(x => !x.on);
    ok(name, a >= 0, '時計が出ない');
    ok(name, !gone, `途中で時計が消えた（${gone && gone.n}秒の所）`);
    const got = nums(run.filter(x => x.on)).join('');
    ok(name, got.replace(/(0|時間切れ)$/, '') === want, `秒の並びが ${want} でなく ${got}`); // 最後の問題だけは0まで
    return run;
  };

  const show = (o) => ({ mode: 'normal', slideshow: true, slideKind: 'nonstop', slideNoReveal: true, writeBy: 'keyboard', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2, scoreType: 'uniform', uniformPts: 1, ...o });
  const design = (d) => ({ qSkin: 'board', sndOwn: 1, timerTickSound: true, timerStyle: 'ball', ...d });
  const photos = (d) => PICS.map((c, i) => ({ type: 'free_written', q: '', image: pic(c), correct: [`a${i}`], design: design(d) }));
  const jobs = [];
  // 1. 写真が続く形（持ち主の録画と同じ。正解の発表なし）— 時計の見た目ごと
  for (const style of ['ball', 'number', 'bar_top', 'ring', 'clock', 'fuse']) jobs.push(async () => {
    const name = `写真が続く（${style}）`;
    const shot = process.env.SHOT && style === 'ball' ? process.env.SHOT : '';
    const r = await play(name, show(), photos({ timerStyle: style, timerWarnBlink: false }), async ({ p, host, mon, press }) => {
      await press();
      if (shot) {
        fs.mkdirSync(shot, { recursive: true });
        await until(mon, () => window.App.Viewer._st.qIndex === 0 && document.querySelector('#viewer-content .tv-num') && document.querySelector('#viewer-content .tv-num').textContent === '1');
        for (let i = 0; i < 24; i++) await p.locator('#trial-ov .tr-mon-box').screenshot({ path: path.join(shot, `${String(i).padStart(2, '0')}.png`) });
      }
      await until(host, () => /最終結果へ/.test(document.getElementById('console-btn-phase-main').textContent)); await sleep(500);
    });
    const numbered = !/^bar/.test(style);
    if (numbered) {
      const run = keep(`${name} モニター`, r.mon, '212121');
      // ② 写真が替わるコマで、秒も 1→2（写真が薄く出てくる間も「見えない」と数える）
      run.forEach((x, i) => { const y = run[i - 1]; if (y && y.pic && y.pic !== x.pic) ok(name, y.n === '1' && x.n === '2', `写真と秒がずれた（${y.n}→${x.n}）`); });
      ok(name, new Set(run.map(x => x.pic).filter(Boolean)).size === 3 && run.slice(run.findIndex(x => x.pic)).every(x => x.pic), '写真が3枚、切れ目なく出ていない');
    }
    ok(name, r.mon[r.mon.length - 1].made === 1, `時計を ${r.mon[r.mon.length - 1].made} 回作り直した`);
    keep(`${name} 解答者`, r.pl, '212121');
    // 番号の札は出さない（2027-01-01 持ち主「第一問が出ないようにしたい」）
    ok(name, !r.mon.some(x => x.tag), `番号の札「${(r.mon.find(x => x.tag) || {}).tag}」が出た`);
    // 時間切れの音は、1問に1回ずつ（消えなくなっても鳴り方は同じ）
    ok(name, r.snd.filter(k => k === 'seTimeUp').length === 3, `時間切れの音が ${r.snd.filter(k => k === 'seTimeUp').length} 回`);
  });
  // 2. 番が替わる形 — 「あと◯秒」が、次の人の名前に替わるだけ
  const turn = (o) => ({ mode: 'turn', turnWrongAction: 'next', answerSec: 1, answerSecOnExpire: 'pass', scoreType: 'uniform', uniformPts: 1, ...o });
  const chips = (name, r, people) => {
    const c = r.mon.map(x => x.chip), a = c.findIndex(Boolean), z = c.length - 1 - [...c].reverse().findIndex(Boolean);
    ok(name, a >= 0, '「あと◯秒」が出ない');
    ok(name, c.slice(a, z + 1).every(Boolean), '番が替わる間に「あと◯秒」が消えた');
    const who = new Set(c.filter(Boolean).map(x => x.replace(/\d+秒$/, '')));
    ok(name, who.size >= people, `番が ${who.size} 人にしか回っていない`);
  };
  const begin = async ({ host, press }) => {
    // 順番を決めて、問題を出す所まで
    for (let i = 0; i < 12; i++) {
      if (await host.evaluate(() => window.App.Studio.currentStepId) >= 2) return;
      if (!await host.evaluate(() => { const S = window.App.Studio, k = !S.isTurnOrderConfirmed && document.querySelector('#turn-order-setup .tos-ok'); if (k) k.click(); return !!k; })) await press();
      await sleep(400);
    }
  };
  jobs.push(async () => { // リレー: 時間切れで次の人へ
    const r = await play('リレー', turn({ slideshow: true, slideKind: 'relay' }), [{ type: 'free_oral', q: 'Q1', correct: ['a'], design: design() }], async (o) => { await begin(o); await sleep(2700); });
    chips('リレー', r, 3);
  });
  jobs.push(async () => { // 順番: ✕で次の人へ
    const r = await play('順番の✕', turn({ answerSec: 20, answerSecOnExpire: 'wrong' }), [{ type: 'free_oral', q: 'Q1', correct: ['a'], design: design() }], async (o) => {
      await begin(o); await sleep(700);
      for (let i = 0; i < 2; i++) { await o.host.evaluate(() => { const S = window.App.Studio; S.updatePlayerScore(S.turnOrder[S.turnIndex], false); }); await sleep(900); }
    });
    chips('順番の✕', r, 3);
  });
  jobs.push(async () => { // パネル: ✕で次の人へ
    const a = ['赤', '青', '黄'], q = { type: 'multi_oral', panel: true, panelSay: true, q: '信号の色', panels: a.map(answer => ({ answer })), c: a, correct: a, design: design() };
    const r = await play('パネルの✕', turn({ answerSec: 20, answerSecOnExpire: 'wrong' }), [q], async (o) => {
      await begin(o); await sleep(700);
      if (!await o.host.evaluate(() => !!window.App.Studio._pb)) { bad.push('パネルの✕: 盤が始まらない'); return; }
      for (let i = 0; i < 2; i++) { await o.host.evaluate(() => window.App.Studio.pbJudge(false, true)); await sleep(900); }
    });
    ok('パネルの✕', r.log.filter((x, i) => x.ans && !(r.log[i - 1] || {}).ans).length === 1 && r.log.filter(x => x.ans).length > 2, '答える人の時計が、番から番へ続いていない'); // 盤の間、モニターに「あと◯秒」は出ない（番の人のスマホだけ）
  });
  // 3. 流れる問題・ふつうの択一 — 正解の画面をはさむ形は、正解の画面と一緒に消え、次の問題と一緒に出る
  [['流れる4択', { slideKind: 'pick', slideNoReveal: false, flowSec: 1 }], ['択一', { slideshow: false, slideNoReveal: false, timerOnExpire: 'skip', timeLimitSeconds: 1 }]].forEach(([name, o]) => jobs.push(async () => {
    const qs = [0, 1].map(i => ({ type: 'choice', q: `Q${i}`, c: ['ア', 'イ', 'ウ'], correct: [1], isQNumHidden: i > 0, design: design() }));
    const r = await play(name, show(o), qs, async ({ host, press }) => {
      await press(); await sleep(400);
      await host.evaluate(() => { if (window.App.Studio.currentStepId < 2) document.getElementById('console-btn-phase-main').click(); });
      for (let i = 0; i < 200; i++) { const s = await host.evaluate(() => [window.App.State.currentQIndex, window.App.Studio.currentStepId]); if (s[0] === 1 && s[1] === 2) break; if (name === '択一' && s[1] > 2) await press(); await sleep(100); }
      await sleep(600);
    });
    ok(name, r.log.some(x => x.q === 1 && x.timer), '2問目まで進まない');
    // 第◯問の画面を飛ばした問題でも、札は今の番号（前は前の問題の番号が残った）
    if (name === '択一') ok(name, [...new Set(r.mon.map(x => x.tag).filter(Boolean))].join() === '第1問,第2問', `番号の札が ${[...new Set(r.mon.map(x => x.tag).filter(Boolean))].join()}`);
  }));
  // HALF=0/1 で半分ずつ、ONLY=0,7 でその番目だけ
  const list = jobs.filter((_, i) => process.env.ONLY ? process.env.ONLY.split(',').includes(String(i)) : !process.env.HALF || i % 2 === Number(process.env.HALF));
  const n = list.length;
  // 同時に3つまで
  await Promise.all(Array.from({ length: Number(process.env.PAR) || 3 }, async () => { while (list.length) await list.shift()().catch(e => bad.push(`ERR ${e.message.split('\n')[0]}`)); }));
  await b.close();
  bad.forEach(x => console.log(x.includes('ERR') ? `ERR ${x}` : `NG ${x}`));
  if (bad.length) process.exit(1);
  console.log(`timer keep ok（${n}通り）`);
})();
