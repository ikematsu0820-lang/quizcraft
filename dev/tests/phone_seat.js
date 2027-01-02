// 見張り: スマホの作る画面を行き来しても、押す物の場所がそろっているか（2027-01-02 持ち主「ほかも全部はい」）。「新しいセット」に並ぶ全部の形式で（カードを足せば、ここでも自動で見る）
//   1. 見出し: 書く画面と問題一覧で、高さ・下の線・‹ の場所が同じ（前は 67px・59px・線なしで、行き来すると ‹ が右下へ動いた）
//   2. 「…」: 下の帯の中で、黄色いボタンの右横・同じ高さ。キーボードが出ても場所は帯の中のまま。どこまで送っても、中身に重ならない（ドボンのスイッチに重なっていた）
//      押すと「デザイン」「ルール」が開き、その間は黄色いボタンを押せない
//   3. 「元に戻す」: セットを消してから6秒の間に、別のセットの一覧・書く画面・司会者の画面へ移っても、下のボタンに重ならない
//   使い方: node dev/tests/phone_seat.js（ONLY=形式の名前、SHOT=フォルダ で写真も残す、PRE=1 は直す前も測れるように落とさない）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const OUT = process.env.SHOT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = [], seen = { 形式: 0, 帯: 0 };
const PAGE = () => {
  window.__qcShowRuleScreen = false;
  const on = (e) => !!e && e.getClientRects().length > 0, r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  window.__on = on; window.__r = r;
  window.__head = () => {
    for (const [s, line] of [['.cs-epage.open .cs-ehead'], ['#cs-screen .cs-head', '#cs-screen .cs-sub'], ['#creator-view.cm-edit #cm-edit-head'], ['#creator-view.cm-list > .view-header']]) {
      const h = document.querySelector(s); if (!on(h)) continue;
      const l = line ? document.querySelector(line) : h, c = getComputedStyle(l), B = r(h.querySelector('.qc-back, .header-back-btn'));
      return { bottom: +r(l).b.toFixed(1), line: `${c.borderBottomWidth} ${c.borderBottomStyle} ${c.borderBottomColor}`, back: [B.x, B.y, B.w, B.h].map(v => +v.toFixed(1)).join(',') };
    }
    return null;
  };
  window.__more = () => { const m = [...document.querySelectorAll('.ed-dialbtn')].find(on); return m && { m: r(m), g: r(m.parentElement.parentElement.querySelector('.cs-next, .cm-primary')), bar: r(m.closest('.cs-ebar, .cm-bottom-bar')) }; };
  // 下に留めた帯の中の押せる物と、「元に戻す」の帯が重なっていないか
  window.__undo = () => {
    const u = document.getElementById('sv-undo'); if (!on(u) || u.matches('.sh-bar-out')) return { none: true };
    const U = r(u), hit = [...document.querySelectorAll(`${App.Ui.TOAST_FEET} button`.split(',').join(' button,').replace(/ button button/g, ' button'))].concat([...document.querySelectorAll('.cs-dialbtn, .cs-undo button')])
      .filter(e => on(e) && !e.closest('.cs-ghost-list, .qc-peek, .cs-dial')).filter(e => { const a = r(e); return a.y < U.b - 0.5 && a.b > U.y + 0.5 && a.x < U.r && a.r > U.x; }).map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 10));
    return { hit, gap: +(innerHeight - U.b - App.Ui.footHeight()).toFixed(1), foot: App.Ui.footHeight(), y: U.y };
  };
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, name) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1, ...(w < 768 ? { isMobile: true, hasTouch: true } : {}) });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.addInitScript(PAGE);
    await ctx.route(/gstatic|googleapis\.com|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto(APP); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile && App.Dashboard, null, { timeout: 20000 }); await p.waitForTimeout(500);
    return { ctx, p };
  };
  const press = (p, s) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find(b => b.getClientRects().length); if (e) e.click(); return !!e; }, s);
  const shot = async (p, n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const format = async (t, [w, h]) => {
    const { ctx, p } = await open(w, h, t), say = (m) => bad.push(`${t} ${w}: ${m}`);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(450);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(800);
    if (t === 'deck') { await ctx.close(); return; } // フリーは1枚の画面（帯も一覧も無い）
    seen.形式++;
    const write = await p.evaluate(() => __head()); await shot(p, `${t}-書く-${w}`);
    // 「…」
    const look = async (when) => {
      const m = await p.evaluate(() => __more()); if (!m) { say(`${when}「…」が無い`); return null; }
      if (Math.abs(m.m.y - m.g.y) > 0.5 || Math.abs(m.m.h - m.g.h) > 0.5) say(`${when}「…」と黄色いボタンの高さが違う（${m.m.y}・${m.g.y}）`);
      if (m.m.x < m.g.r + 4 || m.m.x > m.g.r + 16) say(`${when}「…」が黄色いボタンの右横にない`);
      if (m.m.r > w - 8 || m.m.y < m.bar.y || m.m.b > m.bar.b) say(`${when}「…」が帯の外`);
      if (m.m.w < 44 || m.m.h < 44) say(`${when}「…」が小さい`);
      const top = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('.ed-more'); }, [m.m.x + m.m.w / 2, m.m.y + m.m.h / 2]); if (!top) say(`${when}「…」が押せない`);
      return m;
    };
    const a = await look('');
    await p.evaluate(() => { document.activeElement && document.activeElement.blur(); App.Ui.scrollTo(document.getElementById('creator-view'), 99999); }); await p.waitForTimeout(120);
    const z = await look('一番下で'); if (a && z && Math.abs(a.m.y - z.m.y) > 0.5) say('送ると「…」が動く');
    // 中身の押せる物が、帯の上に全部出る（浮いた物が無い）
    const over = await p.evaluate(() => { const bar = __more().bar; return [...document.querySelectorAll('#creator-view .view-body :is(button, input, textarea, label)')].filter(e => __on(e) && !e.closest('.cs-ebar, .cm-bottom-bar')).filter(e => { const q = __r(e), x = q.x + q.w / 2, y = q.y + q.h / 2; if (y < 60 || q.b > bar.y || x < 0 || x > innerWidth) return false; const t = document.elementFromPoint(q.r - 4, y); return t && !!t.closest('.ed-more, .cs-fabs'); }).map(e => e.id || e.className); });
    if (over.length) say(`「…」が中身に重なる ${over.join(' ')}`);
    await shot(p, `${t}-下-${w}`);
    await press(p, '.ed-dialbtn'); await p.waitForTimeout(260);
    const op = await p.evaluate(() => { const m = __more(), at = (x, y) => document.elementFromPoint(x, y); const g = at(m.g.x + m.g.w / 2, m.g.y + m.g.h / 2); return { t: [...document.querySelectorAll('.ed-more.cs-dial-on .cs-fab')].filter(e => { const q = __r(e), x = at(q.r - 30, q.y + q.h / 2); return x && e.contains(x); }).map(e => e.textContent.trim()).join('・'), gold: !!g && !!g.closest('.cs-next, .cm-primary') }; });
    if (op.t !== 'デザイン・ルール') say(`「…」を押して開く物「${op.t}」`); if (op.gold) say('開いている間も黄色いボタンが押せる');
    if (t === 'card_game') await shot(p, `${t}-開く-${w}`);
    await press(p, '.ed-dialbtn'); await p.waitForTimeout(200);
    // 見出し
    await press(p, '.cs-epage.open .cs-eback, #cm-back-btn'); await p.waitForTimeout(700);
    const list = await p.evaluate(() => __head()); await shot(p, `${t}-一覧-${w}`);
    if (!write || !list) say('見出しが見つからない'); else for (const [k, n] of [['bottom', '高さ'], ['line', '下の線'], ['back', '‹ の場所']]) if (String(write[k]) !== String(list[k])) say(`見出しの${n}が違う: 書く画面 ${write[k]} / 一覧 ${list[k]}`);
    await ctx.close();
  };
  const undo = async ([w, h]) => {
    const { ctx, p } = await open(w, h, '元に戻す'), say = (m) => bad.push(`元に戻す ${w}: ${m}`);
    await p.evaluate(() => {
      App.State.currentShowId = 'S'; const S = {}, M = {}, now = Date.now();
      [['free_oral', 'あ'], ['free_oral', 'い'], ['choice', 'う'], ['multi_oral', 'え']].forEach(([type, t], i) => { const s = { title: `セット${t}`, createdAt: now - i * 1000, config: { mode: 'normal' }, questions: [{ type, q: '問題', correct: type === 'choice' ? [0] : ['a'], c: ['a', 'b'], ...(type === 'multi_oral' ? { panel: true, panels: [{ label: '問', answer: 'a', pts: 10 }, { label: '問', answer: 'b', pts: 10 }] } : {}) }] }; S['k' + i] = s; M['k' + i] = App.Dashboard.buildSetMeta(s); });
      __fakeDb.ref('saved_sets/S').set(S); __fakeDb.ref('saved_sets_meta/S').set(M); App.Dashboard.openSavedItems(); window.__S = S;
    }); await p.waitForTimeout(600);
    await p.evaluate(() => { App.Dashboard.removeItems('saved_sets', ['k0'], '「セットあ」を削除'); }); await p.waitForTimeout(500);
    const look = async (n) => { const u = await p.evaluate(() => __undo()); seen.帯++; if (u.none) { say(`${n}: 帯が出ていない`); return; } if (u.hit.length) say(`${n}: 下のボタンに重なる（${u.hit.join('・')}）`); if (Math.abs(u.gap - 12) > 1) say(`${n}: 下の帯との間が ${u.gap}px`); await shot(p, `元に戻す-${n}-${w}`); };
    await look('保存したセット');
    // 帯が消えるまで6秒なので、消える時計を止めてから画面を替える
    await p.evaluate(() => clearTimeout(App.Dashboard._svUndoT));
    await p.evaluate(() => App.Creator.loadSet('k1', __S.k1)); await p.waitForTimeout(700); await look('問題の一覧');
    if (w < 768) { await press(p, '#cs-screen .cs-new'); await p.waitForTimeout(700); await look('書く画面'); await press(p, '.cs-epage.open .cs-eback'); await p.waitForTimeout(600); await look('一覧に戻る'); }
    await p.evaluate(() => App.Creator.loadSet('k3', __S.k3)); await p.waitForTimeout(700); await look('パネルの一覧');
    await p.evaluate(() => { window.open = () => null; App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [__S.k1.questions[0]] }); }); await p.waitForTimeout(1400); await look('司会者');
    await ctx.close();
  };
  const o0 = await open(393, 793, '形式'); const types = await o0.p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); return [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled, .hidden)')].map(c => c.dataset.type); }); await o0.ctx.close();
  const only = process.env.ONLY;
  const jobs = [['元に戻す', () => undo([390, 844])], ['元に戻す', () => undo([375, 667])], ['元に戻す', () => undo([1280, 800])], ...types.flatMap(t => [[390, 844], [375, 667]].map(s => [t, () => format(t, s)]))].filter(([n]) => !only || n === only);
  await Promise.all(Array.from({ length: +process.env.PAR || 3 }, async () => { for (let j; (j = jobs.shift());) { try { await j[1](); } catch (e) { bad.push(`${j[0]}: 止まった ${e.message.split('\n')[0]}`); } } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  if (!only && (seen.形式 < 2 * (types.length - 1) || types.length < 10 || seen.帯 < 14)) { bad.push('数'); console.log(`NG 見た数が足りない ${JSON.stringify(seen)}`); }
  console.log(`形式 ${types.length}・見た画面 ${seen.形式}・帯 ${seen.帯}・だめな所 ${bad.length}`);
  if (bad.length) { if (!process.env.PRE) process.exit(1); } else console.log('phone seat ok');
})();
