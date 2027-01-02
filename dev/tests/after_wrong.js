// 見張り: ルールの「誤答後」（誤答したら問題をどうするか）の言葉が、出る所全部で同じか（2027-01-01 持ち主「問題続行と問題終了にしてほしい」）
//   言葉の元は rule_engine.js の AFTER_WRONG だけ。早押し（問題続行／問題終了）と順番（問題終了／次の人へ）を、スマホ2つとPCで動かして
//   1. ルールの選択肢・今の値（スマホの切り替え、PCの行と、押して出る一覧）  2. スマホの設定の一覧（名前も、ルールと同じ「誤答後」）  3. 司会の「？」と待合室の「配点とルール」 を比べる
//   4. 元の言葉だけを仮の言葉に替えて同じ所を見る — どこかが自分で言葉を書いていると、そこだけ替わらずに落ちる
//   5. 保存する値（next／end）と最初の値は前と同じ。言葉が折れない・切れない・はみ出さない
//   SHOT=出力先 で写真も撮る。APP_URL=別の場所の index.html
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'file://' + path.resolve(__dirname, '../../index.html');
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const WORDS = { next: '問題続行', end: '問題終了', pass: '次の人へ' }, FAKE = { next: '仮の続き', end: '仮の終り', pass: '仮の交代' };
// 遊び方ごと: 値を決める設定の名前・選択肢の並び [値, 言葉の鍵]・決めていない時の値
const KINDS = { buzz: { key: 'buzzWrongAction', opts: [['next', 'next'], ['end', 'end']], first: 'next' }, turn: { key: 'turnWrongAction', opts: [['end', 'end'], ['next', 'pass']], first: 'end' } };
let bad = 0; const check = (name, ok, got) => { if (ok) console.log('ok  ' + name); else { bad++; console.log(`ERR ${name}: ${typeof got === 'string' ? got : JSON.stringify(got)}`); } };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, words) => {
    const sp = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...(sp ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => { bad++; console.log('ERR', e.message); });
    await p.goto(APP); await p.waitForTimeout(800);
    if (words) await p.evaluate(x => { App.RuleEngine.AFTER_WRONG = x; }, words);
    return p;
  };
  const snap = (p, n) => (SHOT ? p.screenshot({ path: `${SHOT}/${n}.png` }) : null);
  // 見えている物の、折れ・切れ・はみ出し
  const cut = (p, sel) => p.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && e.textContent.trim()).filter(e => {
    const t = [], m = e.getBoundingClientRect(), walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); // 文字だけを測る（横の › の印は入れない）
    while (walk.nextNode()) { const r = document.createRange(); r.selectNodeContents(walk.currentNode); t.push(...[...r.getClientRects()].filter(x => x.width > 1)); }
    return t.some(x => x.top > t[0].top + 4) || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' || t.some(x => x.left < m.left - 1 || x.right > m.right + 1 || x.right > innerWidth);
  }).map(e => e.textContent.trim()), sel);
  const ROW = '#creator-inline-rules .aw-row';

  const make = async (w, h, kind, W, tag) => {
    const K = KINDS[kind], sp = w < 768, T = `${w} ${kind}${tag}`, p = await open(w, h, W === WORDS ? null : W);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    await p.evaluate(([kind, k]) => { const D = App.Data; D.currentConfig.mode = kind; D.createdQuestions = [{ type: 'free_oral', q: 'Q', correct: ['a'] }]; if (kind === 'turn') delete D.currentConfig[k]; }, [kind, K.key]);
    const val = () => p.evaluate(k => App.Data.currentConfig[k], K.key);
    const show = async () => {
      await p.evaluate(sp => { if (sp) return App.CreatorMobile.openSheet('rules', 'wrong'); App.Creator.rulesSubTab = 'wrong'; const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (t.classList.contains('cp-tab-on')) App.Creator.renderActivePanelContent('rules'); else t.click(); }, sp);
      await p.waitForTimeout(600);
      await p.evaluate(() => { const s = [...document.querySelectorAll('#creator-inline-rules .rp-sec-head')].find(x => x.textContent.trim() === '誤答'); if (s && s.getAttribute('aria-expanded') !== 'true') s.click(); }); await p.waitForTimeout(200);
      await mark();
    };
    // 「誤答後」の行に印（描き直すたびに付け直す）
    const mark = () => p.evaluate(() => { const l = [...document.querySelectorAll('#creator-inline-wrong-body *')].find(e => !e.children.length && e.textContent.trim() === '誤答後' && e.getClientRects().length); const r = l && (l.closest('.rp-row') || l.parentElement); if (r) r.classList.add('aw-row'); });
    // { opts 選択肢, now 今の値 } — 切り替えの形でも「今の値 ›」でも
    const see = () => p.evaluate(sel => {
      const r = document.querySelector(sel); if (!r) return null;
      const s = r.querySelector('select'), t = e => e.textContent.trim(), seg = [...r.querySelectorAll('button')].filter(x => x.getClientRects().length), pick = seg.find(x => x.classList.contains('rp-pick'));
      return { opts: [...s.options].map(o => `${o.value}:${t(o)}`).join(' '), shown: pick ? '' : seg.map(t).join(' '), now: t(pick || seg.find(x => x.classList.contains('on'))) };
    }, ROW);
    const choose = async (word) => {
      const list = await p.evaluate(([sel, word]) => { const r = document.querySelector(sel), bs = [...r.querySelectorAll('button')].filter(x => x.getClientRects().length), pick = bs.find(x => x.classList.contains('rp-pick')); if (pick) { pick.click(); return true; } bs.find(x => x.textContent.trim() === word)?.click(); return false; }, [ROW, word]);
      await p.waitForTimeout(500);
      if (list) {
        const l = await p.evaluate(() => [...document.querySelectorAll('.qd-li')].map(x => x.textContent.trim()).join(' '));
        check(`${T} 押して出る一覧`, l === K.opts.map(o => W[o[1]]).join(' '), l); if (W === WORDS) await snap(p, `${kind}-${w}-list`);
        await p.evaluate(word => [...document.querySelectorAll('.qd-li')].find(x => x.textContent.trim() === word)?.click(), word); await p.waitForTimeout(500);
      }
      await mark();
    };
    await show();
    const all = K.opts.map(o => `${o[0]}:${W[o[1]]}`).join(' '), word = (v) => W[K.opts.find(o => o[0] === v)[1]];
    for (const v of [K.first, K.opts.find(o => o[0] !== K.first)[0]]) {
      if (v !== K.first) await choose(word(v));
      const s = await see();
      check(`${T} ルール「${word(v)}」`, s && s.opts === all && s.now === word(v) && (!s.shown || s.shown === K.opts.map(o => W[o[1]]).join(' ')), s);
      const got = await val(); check(`${T} 保存する値は ${v}`, got === v || v === K.first && got === undefined, got);
      const c = await cut(p, `${ROW} button:not(.rp-pick), ${ROW} .rp-pick span, ${ROW} .rp-tile-label`); check(`${T} ルールで折れ・切れなし`, !c.length, c);
      if (W === WORDS) { await p.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), ROW); await p.waitForTimeout(150); await snap(p, `${kind}-${w}-${v}`); }
      if (sp) { // 設定の一覧
        await p.evaluate(() => { App.CreatorMobile.closeSheet(); App.CreatorMobile.openSheet('menu'); }); await p.waitForTimeout(500);
        const m = await p.evaluate(() => document.querySelector('#cm-sheet-menu .cm-set-row[data-set-key="wrong"] .cm-set-value')?.textContent.trim() || '');
        check(`${T} 設定の一覧`, m.split('・')[0] === word(v), m);
        const nm = await p.evaluate(() => document.querySelector('#cm-sheet-menu .cm-set-row[data-set-key="wrong"] .cm-set-label')?.textContent.trim()); check(`${T} 設定の一覧の名前`, nm === '誤答後', nm);
        const c = await cut(p, '#cm-sheet-menu .cm-set-row[data-set-key="wrong"] .cm-set-value'); check(`${T} 設定の一覧で折れ・切れなし`, !c.length, c);
        if (W === WORDS) await snap(p, `menu-${kind}-${w}-${v}`);
        await p.evaluate(() => App.CreatorMobile.closeSheet()); await p.waitForTimeout(200); await show();
      }
    }
    await p.context().close();
  };

  // 司会の「？」と、待合室の「配点とルール」
  const host = async (w, h, kind, v, W, tag) => {
    const K = KINDS[kind], T = `${w} 司会 ${kind} ${v}${tag}`, p = await open(w, h, W === WORDS ? null : W), want = W[K.opts.find(o => o[0] === v)[1]];
    await p.evaluate(c => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_oral', q: 'Q', correct: ['a'] }] }); }, { mode: kind, [K.key]: v, buzzPenalty: 'none', scoreType: 'uniform', uniformPts: 10 }); await p.waitForTimeout(900);
    const read = () => p.evaluate(() => { const r = document.querySelector('.rc-box'); if (!r) return 'なし'; const e = [...r.querySelectorAll('dt, span')].find(x => x.textContent.trim() === '誤答後'); return e ? e.nextElementSibling.textContent.trim() : '行なし'; });
    await p.evaluate(() => document.querySelector('#host-lobby .hl-rule').click()); await p.waitForTimeout(500);
    check(`${T} 待合室`, await read() === want, await read());
    await p.evaluate(() => document.querySelector('.rc-box .qd-cancel').click()); await p.waitForFunction(() => !document.querySelector('.rc-box')); // 混んでいても、閉じ終わってから次を開く
    await p.evaluate(() => { const r = `rooms/${App.State.currentRoomId}/players`; ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`${r}/p${i}`).set({ name: n, isAlive: true, periodScore: 0, totalScore: 0 })); App.RuleCard.open(); }); await p.waitForTimeout(600);
    check(`${T} 「？」`, await read() === want, await read());
    const c = await cut(p, '.rc-box dd, .rc-box dt'); check(`${T} 折れ・切れなし`, !c.length, c);
    if (W === WORDS) await snap(p, `host-${kind}-${w}-${v}`);
    await p.context().close();
  };

  const jobs = [];
  for (const [w, h] of [[390, 844], [375, 667], [1280, 800]]) for (const kind of ['buzz', 'turn']) {
    jobs.push(() => make(w, h, kind, WORDS, ''));
    if (w !== 375) jobs.push(() => make(w, h, kind, FAKE, '（仮の言葉）'));
    for (const [v] of KINDS[kind].opts) { jobs.push(() => host(w, h, kind, v, WORDS, '')); if (w === 390) jobs.push(() => host(w, h, kind, v, FAKE, '（仮の言葉）')); }
  }
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close();
  console.log(bad ? `NG ${bad}` : 'after wrong ok');
  if (bad) process.exitCode = 1;
})();
