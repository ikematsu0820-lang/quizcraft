// 確認用: モニターの解説の出し方「一緒に・次の画面・なし」（reveal.js noteMode。2026-12-31 持ち主）
//   ・次の画面: 正解のあと、進行ボタンが「解説を表示」になり、押すと解説だけの画面。解説のない問題では出ない
//   ・多答・ドボン・競馬など、正解の画面に置き場のない形式は、書いてあればいつも次の画面
//   ・「1つ戻る」で出す前へ・司会者なしとスライドショーは押さなくても進む・前のセット（特大・なし）は見た目も進み方も同じ
// http で開く（リポジトリの一番上で python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const N = '1964年10月1日、東京オリンピックの開幕に合わせて東京と新大阪の間が開業した。最初は「ひかり」が4時間、「こだま」が5時間で走った。';
const free = { type: 'free_oral', q: '最初の新幹線は？', correct: ['東海道新幹線'], commentary: N };
const choice = { type: 'choice', q: '最初の新幹線は？', c: ['東海道新幹線', '山陽新幹線'], correct: [0], correctIndex: 0, commentary: N };
const multi = { type: 'multi_oral', q: '新幹線の名前を答えよ', c: ['ひかり', 'こだま', 'のぞみ'], correct: ['ひかり', 'こだま', 'のぞみ'], commentary: N };
const plain = { ...free, q: '解説のない問題', commentary: '' };
// 名前: [ルール, 問題, 出てほしい進み方（[解]=解説の画面、[一]=正解と一緒の解説）]
const FLOW = {
  次の画面: [{ mode: 'buzz', rvNote: 'next' }, [free, plain], '正解を表示 解説を表示 次の問題へ[解] 正解を表示 最終結果へ'],
  一斉: [{ mode: 'normal', rvNote: 'next' }, [choice], '解答オープン 正解を表示 解説を表示 最終結果へ[解]'],
  得点も: [{ mode: 'buzz', rvNote: 'next', winnerShow: 'scores' }, [free], '正解を表示 解説を表示 得点を表示[解] 最終結果へ'],
  一緒に: [{ mode: 'buzz' }, [free], '正解を表示 最終結果へ[一]'],
  なし: [{ mode: 'buzz', rvNote: 'off' }, [free], '正解を表示 最終結果へ'],
  多答: [{ mode: 'turn' }, [multi], 'このパネルを終える 解説を表示 最終結果へ[解]'],
  数字予想: [{ mode: 'normal', nearPin: true }, [{ ...free, type: 'free_written', q: '富士山は何m？', correct: ['3776'] }], '解答オープン 正解を表示 解説を表示 最終結果へ[解]'],
  ドボン: [{ mode: 'turn' }, [{ type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて', c: ['A', 'B', 'C'], correct: [1], commentary: N }], '正解を表示 解説を表示 最終結果へ[解]'],
  ルーレット: [{ mode: 'normal' }, [{ type: 'sort', rp: 'rl', q: '大雪で話題になったのは？', c: [], correct: '秋田', commentary: N }], '解答オープン 正解を表示 解説を表示 最終結果へ[解]'],
  競馬1つずつ: [{ mode: 'normal', rpReveal: 'one' }, [{ type: 'sort', rp: 'bet', bets: ['tan'], q: '司会の数', c: ['い', 'ろ', 'は', 'に'], correct: 'ABC', shuffle: false, commentary: N }], '解答オープン 2位以下を発表 1位を発表 解説を表示 最終結果へ[解]'],
  多答なし: [{ mode: 'turn', rvNote: 'off' }, [multi], 'このパネルを終える 最終結果へ'],
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ng = [];
  const page = async (w = 1280, h = 800) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(700);
    return p;
  };
  // 再生（trial.js）で、本番と同じ司会者・モニター・解答者を動かす
  const start = async (p, conf, qs) => {
    await p.evaluate(([c, qs]) => { if (App.Trial.ov) App.Trial.close(); document.querySelectorAll('#trial-ov').forEach(e => e.remove()); App.Trial.bots = false; App.Trial.begin(c, qs.map(q => ({ design: {}, ...q }))); }, [conf, qs]);
    await p.waitForFunction(() => { const m = document.querySelector('.tr-f-mon')?.contentDocument, h = document.querySelector('.tr-f-host')?.contentWindow; return m && m.getElementById('viewer-main-text')?.childElementCount && h.App.Data.studioQuestions?.length && Object.keys(h.App.Data.players || {}).length; }, null, { timeout: 20000 });
    await p.waitForTimeout(300);
  };
  const see = (p) => p.evaluate(() => {
    const H = document.querySelector('.tr-f-host').contentWindow, m = document.querySelector('.tr-f-mon').contentDocument.getElementById('viewer-main-text');
    return { t: H.document.getElementById('console-btn-phase-main').textContent.trim(), step: H.App.Studio.currentStepId, ph: H.document.querySelector('.hc-phase')?.textContent,
      m: m.querySelector('.rv-next') ? '[解]' : m.querySelector('.rv-note') ? '[一]' : '', all: m.textContent.length };
  });
  const press = async (p) => {
    await p.evaluate(() => {
      const H = document.querySelector('.tr-f-host').contentWindow, S = H.App.Studio;
      H.App.Dialog.confirm = async () => true;
      const setup = H.document.getElementById('turn-order-setup');
      if (setup && !S.isTurnOrderConfirmed) [...setup.querySelectorAll('button')].find(x => /順番を確定/.test(x.textContent))?.click();
      H.document.getElementById('console-btn-phase-main').click();
    });
    await p.waitForTimeout(450);
  };
  const run = async (p) => {
    const seen = [];
    for (let i = 0; i < 16; i++) {
      const s = await see(p);
      if (s.step >= 2) seen.push(s.t + s.m);
      if (/最終結果へ/.test(s.t)) break;
      await press(p);
    }
    return seen;
  };
  const jobs = Object.entries(FLOW);
  const flows = async () => {
    const p = await page();
    for (let j; (j = jobs.shift());) {
      const [name, [conf, qs, want]] = j;
      await start(p, conf, qs);
      const got = (await run(p)).filter(x => !/^締め切|受付/.test(x)).join(' ');
      if (process.env.DIAG) console.log(name, got);
      if (got !== want) ng.push(`${name}: ${got}`);
    }
  };
  // 1つ戻る: 解説を出す前へ（ボタン・モニター・札）→ もう一度出せる。次の問題へ進んでから戻ると、解説の画面へ
  const back = async () => {
    const p = await page();
    for (const [name, conf, q] of [['早押し', { mode: 'buzz', rvNote: 'next' }, free], ['多答', { mode: 'turn' }, multi]]) {
      await start(p, conf, [q, plain]);
      const go = async (t) => { for (let i = 0; i < 9 && !(await see(p)).t.startsWith(t); i++) await press(p); };
      const undo = async () => { await p.evaluate(() => document.querySelector('.tr-f-host').contentWindow.App.HostConsole.back()); await p.waitForTimeout(600); };
      const S = async () => { const s = await see(p); return `${s.t}${s.m}${s.ph}`; };
      await go('解説を表示'); const a = [await S()];
      await press(p); a.push(await S());
      await undo(); a.push(await S());
      await press(p); a.push(await S());
      if (process.env.DIAG) console.log('戻る', name, a.join(' > '));
      const ph = name === '多答' ? '答え合わせ' : '正解を表示中';
      if (a.join(' > ') !== `解説を表示${ph} > 次の問題へ[解]解説を表示中 > 解説を表示${ph} > 次の問題へ[解]解説を表示中`) ng.push(`戻る ${name}: ${a.join(' > ')}`);
      if (name !== '多答') { await press(p); await undo(); const s = await S(); if (s !== '次の問題へ[解]解説を表示中') ng.push(`次の問題から戻る: ${s}`); }
    }
  };
  // 司会者なし（auto_host.js）とスライドショー（slide_flow.js）: 押さなくても進み、解説は読む時間だけ出る。「すぐ次へ」は解説を飛ばす
  const auto = async (name, kind, next) => {
    const p = await page(kind === 'auto' ? 390 : 1280, 844);
    await p.evaluate(([kind, next, qs]) => {
      window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S';
      App.Reveal.noteMs = () => 1500; // 試験では短く
      const conf = { mode: 'normal', rvNote: 'next', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2 };
      if (kind === 'auto') { App.AutoHost.WAIT = { 1: 200, 2: 200, 4: 300, 5: 300, other: 300 }; App.AutoHost.start({ title: 'T', config: conf, questions: qs }); App.AutoHost.afterNext = next; }
      else { App.SlideFlow.WAIT = { 1: 200, 2: 200, 4: 300, 5: 300 }; App.SlideFlow.WAIT_FIRST = 300; App.Studio.quickStart({ title: 'T', config: { ...conf, slideshow: true, slideKind: 'nonstop' }, questions: qs }); }
    }, [kind, next, [{ ...choice, design: {} }, { ...choice, q: '2問目', commentary: '', design: {} }]]);
    await p.waitForTimeout(1300);
    if (kind === 'auto') { await p.fill('#ah-name', 'たろう'); await p.click('.ah-go'); }
    else {
      await p.evaluate(() => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/a`).set({ name: 'A', isAlive: true, periodScore: 0 }));
      await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('console-btn-phase-main').click());
    }
    let on = 0, off = 0, end = false;
    for (let i = 0; i < 260 && !end; i++) {
      await p.waitForTimeout(100);
      const s = await p.evaluate(() => { const st = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`) || {}; return { n: App.Reveal.noteOn(App.Data.studioQuestions[st.qIndex], st, App.Data.currentConfig) && st.step === 'reveal_correct', q: st.qIndex, t: document.getElementById('console-btn-phase-main')?.textContent, fin: App.AutoHost.finished }; });
      if (s.n) { on += 1; if (s.q !== 0) off += 1; }
      end = s.fin || (kind !== 'auto' && /最終結果へ/.test(s.t) && s.q === 1);
    }
    if (process.env.DIAG) console.log(name, on, off, end);
    if (!end) ng.push(`${name}: 止まった`);
    if (off) ng.push(`${name}: 解説のない問題でも出た`);
    if (next ? on : on < 9) ng.push(`${name}: 解説 ${on}`);
  };
  // 作る画面: 選ぶ欄・場面の「解説」・プレビュー。前のセットの「特大」「なし」はそのまま
  const make = async () => {
    const p = await page(1440, 900);
    const load = async (conf, qs) => {
      await p.evaluate(async ([conf, qs]) => {
        App.State.currentShowId = 'S'; await window.__fakeDb.ref('saved_sets/S/k').set({ title: '新幹線', config: conf, questions: qs.map(q => ({ design: {}, ...q })) });
        App.Creator.loadSet('k', (await window.__fakeDb.ref('saved_sets/S/k').once('value')).val());
      }, [conf, qs]);
      await p.waitForTimeout(700);
      await p.evaluate(() => { App.Ui.showView(App.Ui.views.creator); App.Creator.edit(0); document.querySelector('.cp-tab[data-cp-panel="design"]').click(); App.Creator.setPreviewSlide('answer'); }); await p.waitForTimeout(600);
      return row();
    };
    const row = () => p.evaluate(() => {
      const box = document.createElement('div'); App.Reveal.renderDesign(box, App.Data.currentConfig); window.__box = box;
      const T = (k) => [...box.querySelectorAll(`[data-rp="rv-${k}"]`)].filter(b => !b.closest('[style*="hidden"]')).map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')).join('/');
      const tab = document.querySelector('[data-preview-slide="note"]');
      (window.__tabX = window.__tabX || []).push(Math.round(document.querySelector('[data-preview-slide="answer"]')?.getBoundingClientRect().left || 0));
      return [T('rvNote'), T('rvNoteSize'), tab ? '場面あり' : ''].filter(Boolean).join(' ');
    });
    const pick = async (k, v) => { await p.evaluate(([k, v]) => window.__box.querySelector(`[data-rp="rv-${k}"][data-val="${v}"]`).click(), [k, v]); return row(); };
    const want = async (name, got, w) => { if (process.env.DIAG) console.log(name, got); if (got !== w) ng.push(`${name}: ${got}`); };
    await want('新しいセット', await load({ mode: 'buzz' }, [free]), '一緒に*/次の画面/なし 中/大*');
    await want('次の画面を選ぶ', await pick('rvNote', 'next'), '一緒に/次の画面*/なし 場面あり');
    await want('一緒に戻す', await pick('rvNote', 'on'), '一緒に*/次の画面/なし 中/大*');
    const xs = await p.evaluate(() => window.__tabX); // 選び直しても、場面の並びは動かない
    if (process.env.DIAG) console.log('場面の位置', xs.join(' '));
    if (!xs[0] || new Set(xs).size !== 1) ng.push(`場面の並びが動く: ${xs.join(' ')}`);
    await want('前の特大', await load({ mode: 'buzz', rvNote: 'on', rvNoteSize: 'xl' }, [free]), '一緒に*/次の画面/なし 中/大/特大*');
    await want('特大から中', await pick('rvNoteSize', 'm'), '一緒に*/次の画面/なし 中*/大');
    await want('前のなし', await load({ mode: 'buzz', rvNote: 'off' }, [free]), '一緒に/次の画面/なし*');
    await want('多答', await load({ mode: 'turn' }, [multi]), '次の画面*/なし 場面あり');
    // プレビュー: 2問のうち解説を次の画面に出すのは1問目だけ。場所は2問目でも空けたまま
    await load({ mode: 'buzz', rvNote: 'next' }, [free, plain]);
    await p.evaluate(() => App.Preview.open()); await p.waitForTimeout(500);
    const at = () => p.evaluate(() => { const o = document.getElementById('pv-ov'), b = o.querySelector('[data-scene="note"]'); return { v: !!b, x: Math.round(o.querySelector('[data-scene="question"]').getBoundingClientRect().left), on: o.querySelector('.pv-scenes .on')?.textContent }; });
    await p.evaluate(() => document.querySelector('#pv-ov [data-scene="note"]').click()); await p.waitForTimeout(2200);
    const one = await at(), drawn = await p.evaluate(() => !!document.querySelector('.pv-monitor iframe').contentDocument.querySelector('.rv-next .rv-note'));
    await p.evaluate(() => document.querySelector('#pv-ov [data-q="1"]').click()); await p.waitForTimeout(300);
    const two = await at();
    if (process.env.DIAG) console.log('プレビュー', JSON.stringify([one, drawn, two]));
    if (!one.v || !drawn || one.on !== '解説' || two.v || two.on !== '問題' || one.x !== two.x) ng.push(`プレビュー: ${JSON.stringify([one, drawn, two])}`);
    await p.evaluate(() => App.Preview.close());
  };
  // 解説の画面に入りきる（170字は全部のテーマ、枠付きでも）・長すぎる時は「文字切れ」に出る
  const fit = async (themes) => {
    const p = await page(1280, 720);
    await p.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="nfh" style="position:fixed;inset:0;z-index:99999"></div>'));
    for (const [t, len, q] of themes) {
      await p.evaluate(([t, q, note]) => { const design = {}; App.Themes.apply(design, t); App.MonitorStage.show(document.getElementById('nfh'), { questions: [{ ...q, commentary: note, design }], idx: 0, conf: { mode: 'buzz', rvNote: 'next' }, title: 'T', scene: 'note' }); }, [t, q, N.repeat(40).slice(0, len)]);
      await p.waitForFunction((len) => (document.querySelector('#nfh iframe')?.contentDocument?.querySelector('.rv-next .rv-note')?.textContent.length || 0) === len, len, { timeout: 15000 });
      await p.waitForTimeout(1300);
      const r = await p.evaluate(() => { const h = document.getElementById('nfh'), d = h.querySelector('iframe').contentDocument, n = d.querySelector('.rv-next .rv-note'), b = n.parentElement; return { cut: App.MonitorStage.scan(h).length, over: n.offsetHeight > b.clientHeight + 1, f: parseFloat(getComputedStyle(n).fontSize) / 7.2 }; });
      if (process.env.DIAG) console.log(t, len, JSON.stringify(r));
      if (r.over || (len < 1000 ? r.cut || r.f < 4.4 : !r.cut)) ng.push(`${t} ${len}字: ${JSON.stringify(r)}`);
    }
  };
  const TH = ['golden', 'classic', 'pop', 'clean', 'neon', 'newspaper', 'school', 'retro'].map((t, i) => [t, 170 + i, i % 2 ? free : multi]).concat([['school', 2000, free]]);
  await Promise.all([Promise.all([flows(), flows(), flows()]).then(() => fit(TH)), back(), auto('司会者なし', 'auto', false), auto('すぐ次へ', 'auto', true), auto('スライドショー', 'slide', false), make()]);
  console.log(ng.length ? `NG ${ng.join(' | ')}` : 'note next all ok');
  await b.close();
})();
