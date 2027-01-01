// 確認用: スマホの作る画面は、どの形式でも、開いた瞬間に書く所（浮いた表・マスの上の欄・数の盤・キーボード）が勝手に開かない（2027-01-01 持ち主「開けた瞬間問題文やめて欲しいかも」）
//   16の形式 × 形式を選んだ時／「問題作成」／「追加して次へ」／前に作った問題。問題文を押した時だけ開く
//   押した直後にプログラムが問題文へ入れても（focus()）開かない — どこかに focus() が足されても、ここで落ちる
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const SHOT = process.env.SHOT || ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
// 一問一答・数字予想は同じ画面の中で書き続ける形（浮いた表は無い）— 「追加して次へ」の後は、そのまま次の問題文を書ける
const KEEP = ['free', 'num_group', 'slideshow'];
const bad = [], log = [];
const one = async (b, t) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.addInitScript(() => { // 勝手に開いた物の記録: 字を打つ欄に入った・書く所が足された（セットの名前を聞く窓は別）
    window.__auto = [];
    const TEXT = 'textarea, input:not([type]), input[type="text"], input[type="number"], input[type="date"]';
    document.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches(TEXT) && !e.target.closest('.qd-ov')) window.__auto.push('欄:' + (e.target.id || e.target.className)); }, true);
    document.addEventListener('DOMContentLoaded', () => new MutationObserver((ms) => ms.forEach(m => m.addedNodes.forEach(n => { if (['cs-pop', 'pc-ov', 'np-ov'].includes(n.id)) window.__auto.push('書く所:' + n.id); }))).observe(document.body, { childList: true }));
  });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  p.on('pageerror', e => console.log('ERR', t, e.message));
  const wait = (ms) => p.waitForTimeout(ms);
  const shot = (n) => SHOT ? p.screenshot({ path: path.join(SHOT, `${t}-${n}.png`) }) : null;
  const seen = [];
  // 押して開く → 1秒待つ → 何も開いていないか
  const quiet = async (name, act, ok) => {
    await p.evaluate(() => { window.__auto.length = 0; });
    await act(); await wait(1000);
    const r = await p.evaluate(() => ({ auto: [...new Set(window.__auto)], on: (() => { const a = document.activeElement; return a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && !a.closest('.qd-ov') ? a.id || a.className : ''; })(),
      write: App.CreatorScript.active() ? !!App.CreatorScript.pageOpen : !!document.querySelector('#creator-view.cm-edit:not(.hidden)') }));
    seen.push(`${name}${r.write ? '' : '（一覧）'}=${r.auto.join('・') || 'なし'}`);
    if (!ok && (r.auto.length || r.on)) bad.push(`${t} ${name}: 勝手に開いた ${r.auto.join('・')} ${r.on}`);
    await shot(name);
    return r.write;
  };
  const tap = async (sel) => { // 見えている1つ目を指で押す
    const l = p.locator(sel); const n = await l.count();
    for (let i = 0; i < n; i++) { const h = l.nth(i); if (await h.isVisible() && !(await h.evaluate(e => !!e.closest('[inert]')))) { await h.tap(); return true; } }
    return false;
  };
  const NEW = '#cs-screen .cs-newbar .cs-new:not(.cs-send), #cm-bar-new, #cm-add-btn';
  const NEXT = '#cm-next-btn, #cs-screen .cs-next';
  const CARD = '#cs-screen .cs-card .cs-card-in, #cm-qcards .cm-qcard';
  const Q = '#creator-monitor-q-area, #cs-screen .cs-qwrap';
  const clear = () => p.evaluate(() => { const o = document.querySelector('#cs-pop .csp-done, #pc-ov .pc-done'); if (o) o.click(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }).then(() => wait(400));
  await p.goto(APP); await wait(800);
  await p.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }); await wait(300);
  // 1. 形式を選ぶ（書く画面から始まる）　2. ‹ で一覧へ戻って「問題作成」
  let write = await quiet('形式を選ぶ', async () => {
    await tap(`#select-type-view .type-select-card[data-type="${t}"]`); await wait(500);
    await tap('#ps-overlay .ps-go'); // 遊び方を選ぶ形式は「このルールで作成」
  });
  if (!write) bad.push(`${t}: 形式を選んでも書く画面が開かない`);
  await clear(); await tap('.cs-eback, #cm-back-btn'); await wait(600);
  { write = await quiet('問題作成', async () => { if (!await tap(NEW)) bad.push(`${t}: 問題作成が無い`); }); }
  if (!write) bad.push(`${t}: 書く画面が開かない`);
  await clear();
  // 3. ほかの所を押した直後に、プログラムが問題文へ入れても浮かない（開き方を決めるのは creator_script.js popWire の1か所）
  if (!KEEP.includes(t)) {
    const g = await p.evaluate(async () => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); document.getElementById('question-text').focus();
      await new Promise(r => setTimeout(r, 300)); const on = !!document.getElementById('cs-pop'); document.activeElement.blur(); return on;
    });
    if (g) bad.push(`${t}: 押していないのに、focus() だけで浮いた`);
    await clear();
  }
  // 4. 問題文を押すと開く
  await p.evaluate(() => { window.__auto.length = 0; });
  await tap(Q); await wait(600);
  const r = await p.evaluate(() => { const a = document.activeElement, o = document.getElementById('cs-pop'); return { pop: o ? o.querySelector('.csp-sec').textContent : '', on: !!(a && /^(TEXTAREA|INPUT)$/.test(a.tagName)) }; });
  seen.push(`押す=${r.pop ? '浮く（' + r.pop + '）' : r.on ? 'その場で書く' : 'なし'}`);
  if (!r.on) bad.push(`${t}: 問題文を押しても書けない`);
  await shot('押した後');
  await p.keyboard.type('テストの問題'); await clear();
  // 5. 追加して次へ（盤の形式は「保存」で一覧か元の画面へ）
  await p.evaluate(() => { const a = document.querySelector('#cs-screen .cs-a'); if (a && a.getBoundingClientRect().width) { a.value = 'こたえ'; a.dispatchEvent(new Event('input', { bubbles: true })); } });
  await quiet('追加して次へ', async () => { if (!await tap(NEXT)) bad.push(`${t}: 追加して次へが無い`); await wait(500); await p.evaluate(() => { const o = document.querySelector('.qd-ov .qd-ok'); if (o) o.click(); }); }, KEEP.includes(t));
  await clear();
  // 6. 一覧から、前に作った問題を開く
  const n = await p.evaluate(() => {
    document.querySelectorAll('.qd-ov').forEach(x => x.remove());
    const v = App.Ui.views.creator; if (v && document.getElementById('creator-view').classList.contains('hidden')) App.Ui.showView(v);
    const S = App.CreatorScript; if (S.active && S.active()) S.closePage(); else App.CreatorMobile.showList();
    return (App.Data.createdQuestions || []).length;
  }); await wait(600);
  if (!n) bad.push(`${t}: 問題が入っていない`);
  else if (!await quiet('前の問題', async () => { if (!await tap(CARD)) bad.push(`${t}: 一覧に問題が無い`); })) bad.push(`${t}: 前の問題が開かない`);
  log.push(`${t}: ${seen.join(' / ')}`);
  await ctx.close();
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p0 = await b.newPage(); await p0.goto(APP, { waitUntil: 'domcontentloaded' }); // 形式の一覧は「新しいセット」のカードから取る（形式が増えたら、ここでも見る）
  const all = await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card:not([data-type="deck"])')].map(x => x.dataset.type)); await p0.close(); // フリーは1枚の画面に全部あり、書く画面が無い（deck_edit）
  if (all.length < 16) bad.push(`形式が ${all.length} しか無い`);
  const q = all.filter(t => !ONLY.length || ONLY.includes(t));
  await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const t = q.shift(); try { await one(b, t); } catch (e) { bad.push(`${t}: 止まった ${e.message.split('\n')[0]}`); } } }));
  await b.close();
  log.forEach(x => console.log(x)); bad.forEach(x => console.log('NG', x));
  if (!bad.length) console.log(`no auto open ok（${all.length}の形式）`);
  process.exit(bad.length ? 1 : 0);
})();
