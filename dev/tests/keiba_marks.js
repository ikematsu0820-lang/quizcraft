// 見張り: 競馬の馬の記号は、どの画面でも 1・2・3…（2027-01-01 持ち主「競馬のコーナーは選択肢をアルファベットではなくて、数字にしてほしい」）
//   記号は host_core.js の SortMark の1か所から出す。競馬のどこかに A・B・C が残ったら落ちる（画面に見えた字を、作る画面と、部屋を開いて最終結果まで全部見る）
//   前に作った競馬のセット（券種を選ぶ前の形 rp 'order'）も数字。並べ替え・ヒット＆ブローは A・B・C のまま。セットと答えに入る値は、どれも 'CAJ' のまま
//   着順は「1位」・枠番は「3枠」で、番号だけの字は馬番だけ
//   CASE=make（作る画面）・bet・old・hb（部屋を開く）
const { launch } = require('./open_lib.js'), L = require('./scene_real_lib.js'), path = require('path'), fs = require('fs');
const H = ['いちご', 'りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'すいか', 'メロン', 'バナナ', 'キウイ'];
const LET = /(^|[^A-Za-z0-9])[A-R](?![A-Za-z0-9])/; // 1文字だけの英字
const CASE = process.env.CASE || 'make', bad = [], say = (t) => { if (!bad.includes(t)) bad.push(t); };
const page = async (b, w, h) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', CASE, w, e.message));
  await p.goto(process.env.APP_URL || 'http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
  return p;
};
// 画面に出す字に、記号を直に書いていないか（出す所は全部 SortMark・ChoiceLabel から）
const source = () => {
  const dir = path.resolve(__dirname, '../..');
  fs.readdirSync(dir).filter(f => /\.js$/.test(f)).forEach(f => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, i) => {
    if (/\$\{\s*String\.fromCharCode\(6[45]|textContent = String\.fromCharCode\(6[45]/.test(l)) say(`${f}:${i + 1} 記号を直に書いている（App.SortMark を使う）`);
  }));
};
const make = async (b, w, h) => {
  const p = await page(b, w, h), t = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms);
  const seen = async (at) => { const l = await t(() => { const out = [], it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (it.nextNode()) { const e = it.currentNode.parentElement, x = it.currentNode.data.trim(); if (x && e.getClientRects().length && !/^(SCRIPT|STYLE)$/.test(e.tagName) && getComputedStyle(e).visibility !== 'hidden') out.push(x); } return out; }); l.filter(x => LET.test(x)).forEach(x => say(`${w} ${at} に「${x}」`)); };
  const open = async (card) => {
    await t((card) => { window.open = () => null; App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${card}"]`).click(); }, card);
    await wait(900); await t(() => document.querySelector('#ps-overlay .ps-go')?.click()); await wait(600);
  };
  const marks = () => t(() => [...document.querySelectorAll('#creator-choices-list .sort-label')].map(x => x.textContent).join());
  const num = (n) => Array.from({ length: n }, (_, i) => i + 1).join();
  await open('rank_pick');
  if (await marks() !== num(8)) say(`${w} 新しい競馬の行 ${await marks()}`);
  await seen('空の書く画面');
  await t((H) => {
    const set = (el, v, ev) => { el.value = v; el.dispatchEvent(new Event(ev, { bubbles: true })); };
    set(document.getElementById('rp-heads'), 10, 'change'); set(document.getElementById('question-text'), '好きな果物の順', 'input');
    document.querySelectorAll('#creator-choices-list .sort-text-input').forEach((e, i) => set(e, H[i], 'input'));
    [2, 0, 9].forEach(i => document.querySelectorAll('#creator-choices-list .sort-rank-box')[i].click());
  }, H);
  await wait(700);
  if (await marks() !== num(10)) say(`${w} 10頭の行 ${await marks()}`);
  await seen('書いた画面');
  if (w < 768) { // 浮いた表
    await t(() => App.CreatorScript.popEdit({ kind: 'hint', k: 9 })); await wait(500);
    const no = await t(() => [...document.querySelectorAll('#cs-pop .csp-no')].map(x => x.textContent).join()); if (no !== num(10)) say(`浮いた表 ${no}`);
    await seen('浮いた表');
    await t(() => [...document.querySelectorAll('#cs-pop button')].find(x => x.textContent.trim() === '完了').click()); await wait(400);
  }
  // 1頭消すと番号は詰まる
  await t(() => document.querySelectorAll('#creator-choices-list .btn-remove-sort')[4].click()); await wait(300);
  if (await marks() !== num(9)) say(`${w} 1頭消した後 ${await marks()}`);
  await t(() => (innerWidth < 768 ? document.getElementById('cm-next-btn') : document.getElementById('creator-inline-add-btn')).click()); await wait(900);
  const q = await t(() => { const x = App.Data.createdQuestions[0]; return x && [x.rp, x.correct, x.c.length].join(); });
  if (q !== 'bet,CAI,9') say(`${w} 保存の形が変わった ${q}`);
  await seen('足した後');
  const tags = await t(() => App.CreatorScript.listTags(App.Data.createdQuestions[0]).slice(0, 3).map(x => x.n + x.s).join()); if (tags !== '1位みかん,2位いちご,3位キウイ') say(`一覧の札 ${tags}`);
  // 当たりを本番で入れる時の一覧
  await t(() => { App.RankPick.askResult({ ...App.Data.createdQuestions[0], correct: '' }, 0); }); await wait(500);
  const ask = await t(() => [...document.querySelectorAll('.qd-ov button')].slice(0, 3).map(x => x.textContent.replace(/\s+/g, '')).join()); if (ask !== '1いちご,2りんご,3みかん') say(`当たりを入れる一覧 ${ask}`);
  await seen('当たりを入れる一覧');
  // ほかの形式は A・B・C のまま
  for (const [card, n] of [['sort', 4], ['rank_hb', 4]]) { await p.reload(); await wait(900); await open(card); const m = await marks(); if (m !== 'ABCDEFGHIJ'.slice(0, n).split('').join()) say(`${w} ${card} の行 ${m}`); }
};
const room = async (b) => {
  const p = await page(b, 1280, 760), hb = CASE === 'hb';
  const { conf, look } = await L.pick(p, hb ? 'rank_hb' : 'rank_pick');
  const q = { ...look, type: 'sort', q: '好きな果物の順', shuffle: false, initialOrder: 'fixed', c: H, correct: 'CAJBH', ...(hb ? { rp: 'hb', correct: 'CAJ' } : CASE === 'old' ? { rp: 'order', correct: 'CAJ' } : { rp: 'bet', bets: ['waku', 'umatan', 'tri'] }) };
  await p.evaluate(q => App.Themes.apply(q.design = { ...(q.design || {}) }, 'golden'), q);
  let sent = null;
  const shot = async () => { // 「はると」は自分で押して送る
    if (sent) return;
    sent = await p.evaluate(() => {
      const W = document.querySelector('#sm-real .p').contentWindow, D = W.document, c = [...D.querySelectorAll('.rp-cand[data-l]')];
      if (!c.length || !c[0].offsetParent) return null;
      const tri = D.querySelector('.rp-bet[data-bet="tri"]'); if (tri) tri.click();
      const marks = c.map(x => x.querySelector('b').textContent).join();
      ['C', 'J', 'B'].forEach(l => D.querySelector(`.rp-cand[data-l="${l}"]`).click());
      const slots = [...D.querySelectorAll('.sort-seq-slot.on')].map(x => x.textContent).join();
      [...D.querySelectorAll('button')].find(x => x.textContent.trim() === '送信').click();
      return { marks, slots };
    });
  };
  const log = await L.run(p, { ...conf, timeLimitEnabled: 'off', rpReveal: 'one' }, [q], '見本のセット', shot, 50, true);
  const at = log.seen.map(x => x.split('|')), txt = (k, cls) => [...new Set(at.filter(a => a[0] === k && a[2].includes(cls) && a[3]).map(a => a[3]))];
  const want = Array.from({ length: 10 }, (_, i) => (hb ? 'ABCDEFGHIJ'[i] : String(i + 1))).join();
  if (!sent) say('解答者が選ぶ画面が出ない'); else {
    if (sent.marks !== want) say(`解答者の候補 ${sent.marks}`);
    const s = hb ? '1Cみかん,2Jキウイ,3Bりんご' : '1位3みかん,2位10キウイ,3位2りんご'; if (sent.slots !== s) say(`解答者の枠 ${sent.slots}`);
  }
  const mon = txt('m', '.choice-prefix'); if (want.split(',').some(x => !mon.includes(x))) say(`モニターの問題 ${mon.join()}`);
  const host = txt('h', '.hc-key'); if (!host.includes(hb ? 'J' : '10')) say(`司会者の正解の欄 ${host.join()}`);
  const ans = Object.values((log.events[log.events.length - 1] || {}).players || {}).find(x => x.name === 'はると'); if (!hb && (!ans || ans.lastAnswer !== 'CJB')) say(`届いた答えの形が変わった ${ans && ans.lastAnswer}`);
  if (hb) return;
  at.filter(a => a[3] && LET.test(a[3])).forEach(a => say(`${{ m: 'モニター', h: '司会者', p: '解答者' }[a[0]]}（${a[1]}）${a[2]} に「${a[3]}」`));
  if (CASE === 'bet') {
    const kb = txt('m', 'I#'), nums = ['3', '1', '10', '2', '8']; if (nums.some(x => !kb.includes(x))) say(`モニターの発表の馬番 ${kb.join()}`);
    if (!at.some(a => a[0] === 'm' && a[3] === '1枠・3枠')) say('枠連の当たりが「1枠・3枠」でない');
  } else if (!at.some(a => a[0] === 'm' && a[2].includes('.sa-n')) || !at.some(a => a[0] === 'm' && a[3] === '位')) say('前のセットの発表が「1位」でない');
};
(async () => {
  const b = await launch();
  if (CASE === 'make') { source(); await Promise.all([make(b, 390, 844), make(b, 1280, 800)]); } else await room(b);
  await b.close();
  bad.forEach(x => console.log('NG', x));
  if (bad.length) process.exit(1);
  console.log(`keiba marks ${CASE} ok`);
})();
