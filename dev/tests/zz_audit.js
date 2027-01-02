// 確かめだけ（作業用）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html', OUT = process.env.OUTD; fs.mkdirSync(OUT, { recursive: true });
const only = (process.env.ONLY || '').split(',').filter(Boolean);
(async () => {
  const b = await chromium.launch();
  const open = async (w, h, o = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.addInitScript(() => { if (window === window.parent) return; try { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } catch (e) { } });
    await ctx.route(/gstatic\.com\/firebase|firebasejs|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(APP); await p.waitForTimeout(1200); return p;
  };
  const shot = (p, n, o = {}) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 78, ...o });
  const on = (k) => !only.length || only.includes(k), run = async (k, f) => { if (!on(k)) return; try { await f(); console.log('ok', k); } catch (e) { console.log('NG', k, e.message.slice(0, 300)); } };
  const m = await open(960, 540);
  const themes = await m.evaluate(() => App.Themes.list.filter(t => t.tv).map(t => t.id)), ALL = ['', ...themes];
  for (const t of themes) { await m.evaluate((t) => App.Themes.ensureFont(App.Themes.get(t).font), t); }
  await m.waitForTimeout(2500);
  const draw = async (q, t, st, conf, players, d = {}) => {
    await m.evaluate(async ([q, t, st, conf, players, d]) => {
      const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain);
      const des = t ? { ...App.Themes.apply({ ...App.Design.defaults }, t), ...d } : d; if (t) { des.cSkin = d.cSkin ?? 'tv'; des.qSkin = 'tv'; }
      const qs = [].concat(q).map(x => ({ ...x, design: des }));
      Object.assign(V, { roomId: 'R' + Math.random().toString(36).slice(2), _rankPrev: {}, _rankPrevScore: {}, _sbOrder: null, _sbPrev: {}, _dtSeen: null, _dtSeenKey: null, config: conf, _players: players || {}, questions: qs });
      window.__fakeDb.ref(`rooms/${V.roomId}/players`).set(players || {});
      const M = document.getElementById('viewer-main-text'); M.innerHTML = '';
      V.render({ qIndex: 0, programTitle: '年末クイズ大会', step: 'standby' });
      for (const s of [].concat(st)) { V.render({ qIndex: 0, programTitle: '年末クイズ大会', ...s }); await new Promise(r => setTimeout(r, 250)); }
    }, [q, t, st, conf, players, d]);
    await m.waitForTimeout(1300);
  };
  const N = ['はなこ', 'たろう', 'じろう', 'さくらこ', 'けんいちろう', 'みさき', 'ゆうた'];
  const pl = (n, names = N) => Object.fromEntries(names.slice(0, n).map((name, i) => ['p' + i, { name, isAlive: true, totalScore: [30, 30, 10, 5, 0, 0, 0][i], periodScore: [30, 30, 10, 5, 0, 0, 0][i], ...(i ? {} : { sdWin: true }) }]));
  const free = { type: 'free_oral', q: 'Q', correct: ['A'] }, SD = { mode: 'buzz', gameType: 'score', tieBreak: 'sudden' };
  await run('sd', async () => { for (const t of ALL) { await draw(free, t, { step: 'final_ranking', finalFrom: 1 }, SD, pl(4)); await m.waitForTimeout(900); await shot(m, `sd4-${t || 'none'}`); await draw(free, t, { step: 'final_ranking', finalFrom: 1 }, SD, pl(7, ['ゆきだるまチーム赤組', ...N])); await m.waitForTimeout(1200); await shot(m, `sd7-${t || 'none'}`); } });
  const W = ['長野', '群馬', '千葉', '岐阜', '山梨', '滋賀', '奈良', '栃木', '埼玉', '神奈川', '鹿児島', '北海道', '和歌山', '東京', '大阪', '京都', '福島', '広島', '徳島', '福岡'];
  const dob = (c, correct = [2], x = {}) => ({ type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて選べ', c, correct, shuffle: false, ...x }), blank = Array.from({ length: 20 }, (_, i) => (i === 1 ? 'りんご' : ''));
  const T = { mode: 'turn', cdEnd: 'dobon' }, g45 = { gridRows: 4, gridCols: 5 };
  await run('dob', async () => { for (const t of ALL) {
    await draw(dob(blank, [2, 18]), t, { step: 'answering', takenChoices: [] }, T); await shot(m, `dob-blank-${t || 'none'}`);
    await draw(dob(W), t, [{ step: 'answering', takenChoices: [0] }, { step: 'answering', takenChoices: [0, 9], takenBy: { 0: '赤井', 9: 'けんいちろう' } }], T, null, g45); await shot(m, `dob-45taken-${t || 'none'}`);
    await draw(dob(W.slice(0, 8)), t, { step: 'reveal_correct', takenChoices: [0, 2], takenBy: { 0: '赤井', 2: 'けんいちろう' } }, T); await shot(m, `dob-8reveal-${t || 'none'}`);
    await draw(dob(W.slice(0, 4)), t, { step: 'answering', takenChoices: [] }, T); await shot(m, `dob-4-${t || 'none'}`);
  } });
  await run('dob2', async () => {
    const img = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#468"/></svg>');
    const long = ['レオナルド・ダ・ヴィンチ', 'ヴィンセント・ヴァン・ゴッホ', 'ピカソ', 'クロード・モネ', '葛飾北斎', '東洲斎写楽の役者絵の連作', 'ムンク', 'フェルメール'];
    for (const t of ['', 'golden', 'classic', 'izakaya']) {
      await draw(dob(long), t, { step: 'answering', takenChoices: [1], takenBy: { 1: 'けんいちろう' } }, T); await shot(m, `dob-long-${t || 'none'}`);
      await draw(dob(blank.map(() => '')), t, { step: 'answering', takenChoices: [4] }, T, null, g45); await shot(m, `dob-nums-${t || 'none'}`);
      await draw(dob(W, [2], { layout: 'left' }), t, { step: 'answering', takenChoices: [4] }, T); await shot(m, `dob-left-${t || 'none'}`);
      await draw(dob(W.slice(0, 6), [2], { cImg: [img, img, null, img, null, null] }), t, { step: 'answering', takenChoices: [4] }, T); await shot(m, `dob-img-${t || 'none'}`);
      await draw(dob(W, [2], { image: img }), t, { step: 'answering', takenChoices: [4] }, T, null, g45); await shot(m, `dob-photo-${t || 'none'}`);
      await draw(dob(W, [2], { commentary: '海なし県は8つある。' }), t, { step: 'reveal_correct', takenChoices: [4] }, T, null, g45); await shot(m, `dob-note-${t || 'none'}`);
    }
    await draw(dob(W.slice(0, 4)), 'golden', { step: 'answering', takenChoices: [] }, T, null, { cPalette: 'four' }); await shot(m, 'dob-four-golden');
    await draw(dob(W), 'golden', { step: 'answering', takenChoices: [] }, T, null, { cSkin: '', ...g45 }); await shot(m, 'dob-plainskin-golden');
  });
  await run('num', async () => {
    const pn = { type: 'multi_oral', panel: true, q: 'x', panels: [{ label: 'a', answer: 'b' }], c: ['b'], correct: ['b'] }, two = { type: 'choice', sides: ['湖', '国'], q: 'x', c: ['琵琶湖', 'カナダ'], correct: '01' }, dk = { type: 'choice', q: 'x', c: ['a', 'b'], correct: [0], correctIndex: 0, dk: { v: 1, items: [] } };
    for (const t of themes) { await draw(free, t, { step: 'final_ranking', finalFrom: 1 }, { mode: 'buzz' }, pl(4)); await shot(m, `num-${t}`); }
    for (const [k, q, c] of [['panel', pn, {}], ['two', two, { slideshow: true }], ['deck4', dk, { deck: true }]]) { await draw(q, 'pop', { step: 'final_ranking', finalFrom: 1 }, c, pl(4), { numColor: '#00c060', cPalette: 'four' }); await shot(m, `numcolor-${k}`); }
  });
  await run('deck', async () => {
    const c = ['エベレスト', 'K2', 'キリマンジャロ', '富士山'];
    const dk = { type: 'choice', q: '一番高い山は？', c, correct: [0], correctIndex: 0, points: 10, dk: { v: 1, items: [{ id: 'a', k: 'text', t: '一番高い山は？', look: 'plate', x: 80, y: 50, w: 1440, h: 180 }, ...c.map((_, i) => ({ id: 'c' + i, k: 'choice', i, x: 80 + (i % 2) * 740, y: 280 + Math.floor(i / 2) * 280, w: 700, h: 240 }))] } };
    for (const t of ['golden', 'pop', 'izakaya', '']) { await draw(dk, t, { step: 'answering' }, { deck: true, mode: 'normal' }, null, { cPalette: 'four' }); await shot(m, `deck-${t || 'none'}`); }
    await draw(dk, 'golden', { step: 'reveal_correct' }, { deck: true, mode: 'normal' }, null, { cPalette: '' }); await shot(m, 'deck-answer');
    const [e] = [{ ...dk, dk: { v: 1, items: dk.dk.items.map(i => (i.id === 'c1' ? { ...i, fs: 120 } : i)) } }]; await draw(e, 'golden', { step: 'answering' }, { deck: true, mode: 'normal' }); await shot(m, 'deck-fs');
  });
  await run('slip', async () => {
    const q = (c) => ({ type: 'choice', q: '日本一大きい湖は？', c, correct: [1], correctIndex: 1, shuffle: false });
    const L = { a: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], b: ['猪苗代湖', 'サロマ湖です', 'インディアナ', '中禅寺湖'], c: ['春', '夏', '秋', '冬'] };
    const nm = ['さくら', 'みさき', 'けんいちろう', 'ゆうた', 'たろう', 'チーム赤組ゆきだるま', 'はなこ', 'じろう'];
    const six = ['けんいちろう', 'さくらんぼう', 'しんのすけお', 'まりあんぬこ', 'りゅうのすけ', 'あやのこうじ', 'たけのこまる', 'ゆきだるまん'];
    for (const at of [1, 3]) { await draw({ ...q(L.a), correct: [at], correctIndex: at }, 'izakaya', [{ step: 'answering' }, { step: 'reveal_correct' }], { mode: 'normal' }, Object.fromEntries(six.map((name, i) => ['p' + i, { name, isAlive: true, lastAnswer: String(at) }]))); await m.waitForTimeout(1800); await shot(m, `slip-six-${at}`); }
    for (const [k, c] of Object.entries(L)) for (const n of [4, 8, 12]) {
      const pl = Object.fromEntries(Array.from({ length: n }, (_, i) => ['p' + i, { name: nm[i % 8], isAlive: true, lastAnswer: String(n === 4 ? [1, 1, 2, 3][i] : (i < 7 ? 1 : 3)), lastResult: null }]));
      await draw(q(c), 'izakaya', { step: 'answering' }, { mode: 'normal' }, pl); if (n === 4) await shot(m, `slip-${k}-q`);
      await m.evaluate(() => App.Viewer.render({ qIndex: 0, programTitle: '年末クイズ大会', step: 'reveal_correct' })); await m.waitForTimeout(2600); await shot(m, `slip-${k}-${n}`);
      console.log('slip', k, n, await m.evaluate(() => { const o = []; document.querySelectorAll('.c-area > .choice-item').forEach((el, i) => { const t = el.querySelector('.tv-name'), r = document.createRange(); r.selectNodeContents(t); const ts = [...r.getClientRects()]; el.querySelectorAll('.rv-stamp').forEach(s => { const d = s.getBoundingClientRect(); if (d.right > innerWidth) o.push('out' + i); if (ts.some(x => x.right > d.left && x.left < d.right && x.bottom > d.top && x.top < d.bottom)) o.push('hit' + i + s.textContent); }); }); return o.join(' ') + ' n=' + document.querySelectorAll('.rv-stamp').length; }));
    }
  });
  await m.context().close();
  // 解答者（本物の進行。横向き・縦・PC）
  await run('pl', async () => {
    const host = await open(1280, 900);
    for (const [name, c] of [['blank', blank], ['words', W], ['four', W.slice(0, 4)], ['n36', Array(36).fill('')]]) {
      await host.evaluate(([q]) => { window.open = () => null; App.State.currentShowId = 'S'; document.getElementById('pp')?.remove(); App.Studio.quickStart({ title: 'T', config: { mode: 'turn', cdEnd: 'dobon' }, questions: [q] }); }, [dob(c, [2])]);
      await host.waitForTimeout(1200);
      await host.evaluate(() => { const f = document.createElement('iframe'); f.id = 'pp'; f.style.cssText = 'position:fixed;left:0;top:0;width:844px;height:390px;border:0;z-index:2147483647'; f.src = `${location.pathname}?room=${App.State.currentRoomId}&autoName=${encodeURIComponent('さくら')}`; document.body.append(f); });
      await host.waitForTimeout(2600);
      for (let i = 0; i < 8; i++) { if (await host.evaluate(() => App.Studio.currentStepId) >= 2) break; await host.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => x.textContent.includes('順番を確定')) || document.querySelector('.tos-ok'); if (ok) ok.click(); document.getElementById('console-btn-phase-main').click(); }); await host.waitForTimeout(800); }
      await host.waitForTimeout(900);
      for (const [w, h] of [[844, 390], [667, 375], [390, 844], [1180, 820]]) {
        await host.evaluate(([w, h]) => { const f = document.getElementById('pp'); f.style.width = w + 'px'; f.style.height = h + 'px'; }, [w, h]); await host.waitForTimeout(400);
        if (w === 844) { const d = await host.evaluate(() => { const D = document.getElementById('pp').contentDocument; return [...D.querySelectorAll('.pcl-cards .answer-btn')].map(e => { const r = e.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); })[0]; }); console.log('札', name, d); }
        await shot(host, `pl-${name}-${w}`, { clip: { x: 0, y: 0, width: w, height: h } });
        console.log(name, w, await host.evaluate(() => { const D = document.getElementById('pp').contentDocument, l = D.querySelector('.player-choice-list'), o = []; for (let e = l && l.firstElementChild; e && e !== D.documentElement; e = e.parentElement) { const s = D.defaultView.getComputedStyle(e), r = e.getBoundingClientRect(); o.push(`${e.id || e.className}[${Math.round(r.top)}+${Math.round(r.height)} ${s.display} fd=${s.flexDirection} f=${s.flex} ai=${s.alignItems} mt=${s.marginTop} h=${s.minHeight}]`); } return D.body.className + ' | ' + o.join(' < '); }));
      }
    }
    await host.context().close();
  });
  // 作る画面の一覧と、「同順位で終える」
  await run('list', async () => {
    for (const [w, h, ph] of [[1280, 800, 0], [390, 844, 1]]) {
      const p = await open(w, h, ph ? { isMobile: true, hasTouch: true } : {});
      await p.evaluate(() => { App.State.currentShowId = 'S'; const q = (n, x = {}) => ({ type: 'choice', q: `${n}はどれ`, c: ['あ', 'い'], correct: [1], ...x }); window.__fakeDb.ref('saved_sets/S').set({ a: { title: 'セット', createdAt: 1, config: { mode: 'normal', gameType: 'score', tieBreak: 'sudden' }, questions: [q('甲1'), q('乙2'), q('丙3'), q('丁4', { sd: true }), q('戊5', { sd: true })] } }); });
      await p.evaluate(() => App.Creator.loadSet('a', JSON.parse(JSON.stringify(window.__fakeDb._get('saved_sets/S/a'))))).catch(e => console.log('open', e.message.slice(0, 200)));
      await p.waitForTimeout(1200); if (ph) await p.evaluate(() => App.CreatorMobile.showList && App.CreatorMobile.showList()); await p.waitForTimeout(700); await shot(p, `list-${w}`);
      await p.evaluate(() => { window.open = () => null; App.Dashboard.quick('a'); }); await p.waitForTimeout(1500);
      await p.evaluate(() => ['はなこ', 'たろう', 'じろう'].forEach((n, i) => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p${i}`).set({ name: n, periodScore: [30, 30, 10][i], totalScore: [30, 30, 10][i], isAlive: true }))); await p.waitForTimeout(500);
      await p.evaluate(() => { App.State.currentQIndex = 2; App.Studio.currentStepId = null; App.Studio.setStep(1); }); await p.waitForTimeout(500);
      for (let i = 0; i < 12 && !(await p.evaluate(() => !!App.Studio._sd)); i++) { await p.evaluate(() => { document.getElementById('console-btn-phase-main').click(); const ok = [...document.querySelectorAll('.qd-ov button')].find(x => /表示する/.test(x.textContent)); if (ok) ok.click(); }); await p.waitForTimeout(700); }
      await p.waitForTimeout(800); await shot(p, `host-sd-${w}`);
      await p.evaluate(() => { document.getElementById('hc-more').click(); }).catch(e => console.log('more', e.message.slice(0, 100))); await p.waitForTimeout(600); await shot(p, `host-more-${w}`);
      await p.evaluate(() => { const x = [...document.querySelectorAll('.qd-ov button')].find(x => /同順位で終える/.test(x.textContent)); if (x) x.click(); else document.getElementById('hc-sd-end').click(); }); await p.waitForTimeout(700); await shot(p, `host-end-${w}`);
      await p.context().close();
    }
  });
  await b.close();
})();
