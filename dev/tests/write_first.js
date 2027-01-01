// 見張り: スマホで新しいセットを作ると、どの形式もすぐ問題を書く画面（2027-01-01 持ち主「最初に飛ばずクイズ作る場所に行ってくれていいや」）
//   最初に出す画面を決めるのは creator_mobile.js の onOpen だけ。「新しいセット」に並ぶ全部の形式で（足せば自動で見る）
//     ・入ってくる1コマ目から書く画面で、一覧が一瞬も見えない。勝手に書く所が開かないことは no_auto_open.js
//     ・開いた画面が、一覧の「問題作成」で開く画面と同じ（欄の数・字・下の帯）
//     ・何も書かずに ‹ → 一覧（0問・セット名・保存）→ ‹ → 形式選び。空の問題は増えず、「保存していない変更」も聞かれない
//     ・前に別の形式で書きかけた字・開いていた画面が残らない
//     ・書いて ‹ → 1問だけ入る。前に作ったセットは、0問でも一覧から
//   フリー（deck）は作りが別（一覧と書く画面が1つ・ルールの欄なし）なので入れない。フリーは deck_edit.js
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SHOT = process.env.SHOT || ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const bad = [];
const PAGE = () => {
  window.__qcShowRuleScreen = false;
  // 今、作る画面で見えている物。書く画面が一覧に重なっているか（右から入る途中なら、下の一覧が見える。動いている間の端数で1〜2pxはずれる）
  window.__now = () => {
    const v = document.getElementById('creator-view'); if (!v || v.classList.contains('hidden')) return [...document.querySelectorAll('.view')].filter(x => !x.classList.contains('hidden')).map(x => x.id).join();
    if (!document.body.classList.contains('cs-on')) return v.classList.contains('cm-edit') ? '書く画面' : '一覧';
    const e = document.querySelector('#cs-screen .cs-epage'), s = v.getBoundingClientRect(), r = e.getBoundingClientRect();
    return !e.classList.contains('open') ? '一覧' : Math.abs(r.left - s.left) > 4 ? (window.__gap = `${Math.round(s.left)}→${Math.round(r.left)}`, '途中') : '書く画面';
  };
  window.__rec = () => { const fr = window.__fr = []; window.__on = true; const f = () => { if (!window.__on) return; fr.push(window.__now()); requestAnimationFrame(f); }; requestAnimationFrame(f); };
  // 書く画面の中身: 見えている字と、欄の種類・中身
  window.__face = () => {
    const root = document.body.classList.contains('cs-on') ? [document.querySelector('#cs-screen .cs-epage')] : [document.getElementById('creator-view')];
    const see = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    return root.map(r => r.innerText.replace(/\s+/g, ' ').trim() + ' / ' + [...r.querySelectorAll('input, textarea, button')].filter(see).map(e => `${e.tagName[0]}${e.type || ''}${e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.tagName === 'BUTTON' ? '' : e.value}`).join(',')).join();
  };
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (name) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.join(ROOT, 'dev/fakefb.js') }); await ctx.addInitScript(PAGE);
    await ctx.route(/gstatic|googleapis\.com|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile, null, { timeout: 20000 }); await p.waitForTimeout(400);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(450);
    const now = () => p.evaluate(() => window.__now());
    const still = async () => { await p.waitForTimeout(450); await p.waitForFunction(() => !document.querySelector('.qc-enter, .qc-leave, .cm-slide-in, .cm-slide-out, .cs-ghost-list') && window.__now() !== '途中', null, { timeout: 5000 }); };
    const press = async (sel) => { if (!await p.evaluate((s) => { const x = [...document.querySelectorAll(s)].find(b => b.getClientRects().length && !b.closest('[inert]')); if (x) x.click(); return !!x; }, sel)) bad.push(`${name}: ${sel} が無い`); await still(); };
    const must = async (what, want) => { const s = await now(); if (s !== want) bad.push(`${name} ${what}: ${want} のはずが ${s}`); return s === want; };
    const shot = (n) => SHOT ? p.screenshot({ path: `${SHOT}/${name}-${n}.png` }) : null;
    return { ctx, p, now, still, press, must, shot };
  };
  // 書く画面の ‹ と、一覧の ‹（書く画面が開いている間、一問一答の一覧の ‹ は下に隠れている）
  const BACK = 'body.cs-editing .cs-eback, #cm-back-btn, body.cs-on:not(.cs-editing) #cs-screen .cs-back, body:not(.cs-on) #creator-back-btn', NEW = '#creator-view .cs-new';
  const ask = (p) => p.evaluate(() => { const o = document.querySelector('.qd-ov:not(.sh-out)'); return o ? o.innerText.replace(/\s+/g, ' ') : ''; });
  const format = async (t, prev) => {
    const { ctx, p, press, must, shot, still } = await open(t);
    const CARD = (x) => `#select-type-view .type-select-card[data-type="${x}"]`;
    // 前に別の形式で書きかけて、一覧へ戻ってから離れた後でも
    await press(CARD(prev)); await p.evaluate(() => { document.querySelectorAll('#cs-screen .cs-q').forEach(e => { e.value = '前の書きかけ'; }); }); await press(BACK);
    await p.evaluate(() => App.Ui.showView('select-type-view')); await still();
    await p.evaluate(() => window.__rec()); await press(CARD(t));
    const fr = await p.evaluate(() => { window.__on = false; return window.__fr; });
    const odd = fr.findIndex((x, i) => i > 0 && !/^(書く画面|select-type-view)$/.test(x));
    if (odd >= 0) bad.push(`${t}: 開く途中に書く画面でない物が見える（${fr.length}コマの${odd}コマ目 ${fr[odd]} ${await p.evaluate(() => window.__gap || '')}・${fr.join(' ')}）`);
    await must('選んだ時', '書く画面'); await shot('1書く画面');
    const face = await p.evaluate(() => window.__face());
    if (/前の書きかけ/.test(face)) bad.push(`${t}: 前の書きかけが残る`);
    await press(BACK); await must('何も書かずに ‹', '一覧'); await shot('2一覧');
    const list = await p.evaluate(() => { const see = (e) => e.getClientRects().length > 0; return { n: App.Data.createdQuestions.length, none: [...document.querySelectorAll('.cs-none')].some(see), save: [...document.querySelectorAll('#creator-view .cs-barsave, #creator-view .cs-newbar button')].some(e => see(e) && /保存/.test(e.textContent)), name: [...document.querySelectorAll('#cs-screen .cs-title, #creator-set-title')].some(e => see(e) && /セット名/.test(e.textContent)) }; });
    if (list.n || !list.none || !list.save || !list.name) bad.push(`${t}: 何も書かずに戻った一覧が ${JSON.stringify(list)}`);
    await press(NEW); await must('問題作成', '書く画面');
    const again = await p.evaluate(() => window.__face()); if (again !== face) bad.push(`${t}: 選んで開いた画面と「問題作成」で開いた画面が違う\n   選んだ時: ${face}\n   問題作成: ${again}`);
    await press(BACK); await press(BACK);
    const a = await ask(p); if (a) bad.push(`${t}: 何も書いていないのに聞かれる「${a}」`);
    await must('一覧の ‹', 'select-type-view');
    // 書いてから ‹（一問一答は正解まで書くと入る）
    if (t === 'free') {
      await press(CARD(t)); await p.evaluate(() => { const s = (q, v) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; s('#cs-screen .cs-q', '日本一高い山は？'); s('#cs-screen .cs-a', '富士山'); });
      await press(BACK); await must('書いて ‹', '一覧'); const n = await p.evaluate(() => App.Data.createdQuestions.length); if (n !== 1) bad.push(`free: 書いて戻ると ${n}問`);
      await p.evaluate(() => { App.Creator.hasUnsavedWork = () => false; }); await press(BACK);
    }
    // 前に作ったセットは一覧から（問題があっても、0問でも）
    for (const qs of [[{ type: 'free_oral', q: 'い', correct: ['う'] }], []]) {
      await p.evaluate((qs) => App.Creator.loadSet('K', { title: '前の', createdAt: 1767000000000, config: { mode: 'normal' }, questions: qs }), qs); await still();
      await must(`前に作ったセット（${qs.length}問）`, '一覧'); await p.evaluate(() => App.Ui.showView('select-type-view')); await still();
    }
    await ctx.close();
  };
  const o0 = await open('形式'); const types = await o0.p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled):not([data-type="deck"])')].map(c => c.dataset.type)); await o0.ctx.close();
  if (types.length < 16) bad.push(`形式が ${types.length} しか見つからない`);
  const jobs = types.filter(t => !process.env.ONLY || process.env.ONLY.split(',').includes(t)).map((t) => [t, t === 'free' ? 'num_group' : 'free']);
  await Promise.all(Array.from({ length: 3 }, async () => { for (let j; (j = jobs.shift());) { try { await format(...j); } catch (e) { bad.push(`${j[0]}: 止まった ${e.message.split('\n')[0]}`); } } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `write first NG ${bad.length}` : `write first ok（${types.length}形式）`);
  process.exit(bad.length ? 1 : 0);
})();
