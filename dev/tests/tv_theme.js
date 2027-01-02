// 番組のテーマが、どの形式・どの場面でも同じ部品で出るか（2027-01-01 持ち主「全部はい」）
//   ・全部のテーマ × 全部の形式 × 全部の場面: 舞台の柄がある／板か札がテーマの色／番組名の札が右上にあり、字と重ならない／字が画面の外に出ない
//   ・前に保存したセット: テーマのままの色は今の色に、自分で変えた色はそのまま。テーマなしは変わらない
//   ・自分で変えた色が、モニターの部品に出る
//   ・新しいセットは「夜の特番」で始まる
//   形式の見本は scene_real_lib.js の FIX。SHARD=1/2 で手分け、ONLY=golden:sort で一部だけ、SHOTDIR で写真
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const SHOT = process.env.SHOTDIR ? path.join(__dirname, 'out', process.env.SHOTDIR) : ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const L = require('./scene_real_lib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number), ONLY = (process.env.ONLY || '').split(':');
(async () => {
  const b = await chromium.launch(), bad = [];
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => bad.push('エラー ' + e.message.slice(0, 160)));
    await p.goto(APP); await p.waitForTimeout(900); return p;
  };
  const p0 = await page();
  const themes = await p0.evaluate(() => App.Themes.list.filter(t => t.tv).map(t => t.id));
  if (part === 1) {
    const r = await p0.evaluate(() => {
      const T = App.Themes, out = [];
      const old = (id, g, pi) => { // 前の形のデザインを組み立てる
        const [cols, etc, skin, pals, more] = T.OLD[id][g], d = { layout: 'top', bgImage: 'x', cFontSize: '9vh' };
        cols.split('|').forEach((v, i) => { d[T.OLD_KEYS[i]] = v; });
        ['fontFamily', 'textFx', 'accentColor', 'timerStyle', 'bridgeStyle', 'bridgeBgColor', 'bridgeTextColor'].forEach((k, i) => { d[k] = etc.split('|')[i]; });
        const s = g ? ['tv', id === 'pop' ? 'four' : '', 'tv', ''] : skin.split('|'); ['cSkin', 'cPalette', 'qSkin', 'bgFx'].forEach((k, i) => { d[k] = s[i]; });
        Object.assign(d, more); d.themeId = id; if (g) d.stage = id;
        if (pi) { const P = pals.split(' ').map(x => x.split('|')); Object.keys(d).forEach(k => { if (T.same(d[k], P[0][1])) d[k] = P[pi][1]; else if (T.same(d[k], P[0][0])) d[k] = P[pi][0]; }); d.paletteIdx = String(pi); }
        return d;
      };
      Object.keys(T.OLD).forEach(id => T.OLD[id].forEach((_, g) => (g ? T.OLD[id][1][3].split(' ') : ['']).forEach((_, pi) => {
        const d = T.fresh(old(id, g, pi)), want = T.plainOf(id, d.paletteIdx), say = (t) => out.push(`前のセット ${id} ${g ? '12/22〜' : '12/22より前'} 色${pi}: ${t}`);
        [...T.OLD_KEYS, 'fontFamily', 'textFx', 'accentColor', 'timerStyle', 'bridgeStyle', 'bridgeBgColor', 'cSkin', 'qSkin', 'stage'].forEach(k => { if (!T.same(d[k], want[k])) say(`${k} が ${d[k]}（今は ${want[k]}）`); });
        if (d.bgImage !== 'x' || d.cFontSize !== '9vh') say('背景の写真・文字の大きさが消えた');
        if (T.isModified(d)) say('オリジナル扱いになった');
        if (d.stageFrame || d.frameColor) say('前の外枠が残った');
        if (T.OLD[id][g][4] && T.fresh({ ...old(id, g, pi), frameColor: '#123456' }).stageFrame !== true) say('自分で作った外枠が消えた');
        const o = { ...old(id, g, pi), cBgColor: '#123456', revealBgColor: '#654321', fontFamily: 'brush' }, n = T.fresh(o);
        if (n.cBgColor !== '#123456' || n.revealBgColor !== '#654321' || n.fontFamily !== 'brush') say('自分で変えた色・書体が消えた');
        const el = document.createElement('div'); T.setTvVars(el, n);
        if (el.style.getPropertyValue('--tv-face') !== '#123456' || el.style.getPropertyValue('--tv-good') !== '#654321') say('自分で変えた色が部品に出ない');
        const again = JSON.stringify(n); if (JSON.stringify(T.fresh(n)) !== again) say('2回目に値が変わる');
      })));
      [T.apply({}, 'toybox'), { qBgColor: '#fff' }].forEach(d => { const a = JSON.stringify(d); if (JSON.stringify(T.fresh(d)) !== a) out.push('番組のテーマでないセットが変わった'); });
      return out;
    });
    bad.push(...r);
    // 新しいセットはどの形式も「夜の特番」で始まる。保存したセットは、テーマを選んでいなければそのまま（2027-01-01 持ち主「夜の特番から始める」）
    bad.push(...await p0.evaluate((old) => {
      const out = [], C = App.Creator, D = App.Data, T = App.Themes; App.State.currentShowId = 'S';
      const plain = App.Design.defaultsWithSavedSounds(), keep = ['layout', 'align', 'cAlign', 'qFontSize', 'cFontSize', 'bgImage'];
      [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(e => e.dataset.type).concat(old, '').forEach(t => {
        if (t) C.initWithType(t); else C.init();
        const d = D.currentDesign, say = (x) => out.push(`新しいセット ${t || '形式なし'}: ${x}`);
        if (d.themeId !== 'golden' || d.stage !== 'golden' || T.isModified(d)) say(`「夜の特番」で始まらない（${d.themeId || 'なし'}）`);
        if (t !== 'free') keep.forEach(k => { if (d[k] !== plain[k]) say(`${k} まで変わった`); });
      });
      const q = (design) => ({ type: 'choice', q: 'x', c: ['a', 'b'], correct: [0], design });
      [['テーマなし', {}, undefined], ['学校', T.apply({}, 'school'), 'school']].forEach(([n, d, want]) => {
        C.loadSet('K', { title: 'T', questions: [q(d)], config: {} });
        const g = D.currentDesign; if (g.themeId !== want || (!want && g.stage)) out.push(`保存した${n}のセットのテーマが変わった（${g.themeId}）`);
        if (!want && g.mainBgColor !== plain.mainBgColor) out.push('保存したテーマなしのセットの背景が変わった');
      });
      return out;
    }, L.OLD));
  }
  const jobs = themes.flatMap(t => Object.keys(L.FIX).map(c => [t, c])).filter(([t, c], i) => ONLY[0] ? (t === ONLY[0] || ONLY[0] === '*') && (!ONLY[1] || c === ONLY[1]) : themes.indexOf(t) % parts === part - 1);
  let n = 0;
  const work = async (p) => {
    const look = {};
    for (let j; (j = jobs.shift());) {
      const [theme, card] = j;
      if (!look[card]) { look[card] = await L.pick(p, card); await p.evaluate(() => document.getElementById('tvt') || document.body.insertAdjacentHTML('beforeend', '<div id="tvt" style="position:fixed;inset:0;z-index:999999;background:#000"></div>')); }
      const q = { ...look[card].look, ...JSON.parse(JSON.stringify(L.FIX[card])) };
      const scenes = await p.evaluate(([theme, q, conf]) => {
        const keep = {}, d = q.design || {}; ['gridRows', 'gridCols', 'cFontSize', 'qFontSize'].forEach(k => { if (d[k] !== undefined) keep[k] = d[k]; });
        window.__tv = { questions: [{ ...q, design: { ...App.Themes.apply({}, theme), ...keep } }], idx: 0, conf, title: '年末クイズ大会' };
        return App.MonitorStage.scenes(window.__tv, 0).map(x => x.k);
      }, [theme, q, look[card].conf]);
      for (const scene of scenes.filter(s => !['title', 'rest', 'end'].includes(s))) {
        n++;
        const look1 = (again) => p.evaluate(async ([theme, scene, again]) => {
          const h = document.getElementById('tvt'), out = []; if (!again) App.MonitorStage.show(h, { ...window.__tv, scene });
          let D, V; for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 60)); D = h.querySelector('iframe')?.contentDocument; V = D && D.getElementById('viewer-content'); if (V && V.querySelector('.dk-stage')?.childElementCount) break; if (V && V.querySelector('.th-corner') && D.getElementById('viewer-main-text').childElementCount) break; }
          await new Promise(r => setTimeout(r, 900)); // 出る動きが終わるまで
          D.getAnimations().forEach(a => { try { a.finish(); } catch (e) { /* ずっと続く動き */ } }); // 混んでいてコマが進んでいない時も、終わりの形で見る
          const W = D.defaultView, deck = V.querySelector('.dk-stage'), /* フリー: 地も板もここに描く。全部自分で置くので、番組名の札は出さない */ M = deck || D.getElementById('viewer-main-text'), cs = (e) => W.getComputedStyle(e), box = V.getBoundingClientRect();
          if (theme !== 'plain' && (!deck || cs(deck).backgroundImage === 'none') && cs(V).backgroundImage === 'none') out.push('舞台の柄がない');
          const t = D.createElement('i'); V.appendChild(t);
          const col = ['--tv-q', '--tv-q-frame', '--tv-face', '--tv-good', '--tv-base', '--tv-tag'].map(k => { t.style.backgroundColor = ''; t.style.backgroundColor = `var(${k})`; return cs(t).backgroundColor; }); t.remove();
          if (![...M.querySelectorAll('*')].some(e => col.includes(cs(e).backgroundColor))) out.push('板も札もテーマの色でない');
          const c = V.querySelector('.th-corner'), cr = c && c.getBoundingClientRect();
          if (!deck && (!c || c.textContent !== '年末クイズ大会')) out.push('番組名の札がない');
          const clear = (v) => v === 'transparent' || /^rgba.*, 0(\.[0-4]\d*)?\)$/.test(v) || / \/ 0(\.[0-4]\d*)?\)$/.test(v);
          // 地に直に書いた字は、ふちどりがある（柄の上では、ふちどりのない字は読めない）
          const bare = (e) => { const own = parseFloat(cs(e).webkitTextStrokeWidth) || 0; if (own > 0) return false; const bar = M.querySelector('.bv-tv-bar'), br = bar && bar.getBoundingClientRect(), er = e.getBoundingClientRect(); if (br && br.height && er.top > br.top && er.bottom < br.bottom + 8) return false; /* 第◯問の横いっぱいの帯の上 */ for (let x = e; x && x !== V; x = x.parentElement) if (!clear(cs(x).backgroundColor) || cs(x).backgroundImage !== 'none' || cs(x, '::before').content !== 'none' && !clear(cs(x, '::before').backgroundColor)) return false; return true; };
          if (cr && [...M.querySelectorAll('*')].some(e => { if (!col.slice(0, 2).includes(cs(e).backgroundColor)) return false; const r = e.getBoundingClientRect(); return r.width && r.right > cr.left + 2 && r.top < cr.bottom - 2 && r.bottom > cr.top; })) out.push('番組名の札が問題の板に重なる');
          const w = D.createTreeWalker(M, 4); let over = '', hit = '', thin = '';
          while (w.nextNode()) {
            const s = w.currentNode.textContent.trim(), e = w.currentNode.parentElement; if (!s || /^(STYLE|SCRIPT)$/.test(e.tagName) || cs(e).visibility === 'hidden' || !e.offsetWidth) continue;
            if (bare(e)) thin = `${s}」.${e.className || e.parentElement.className}「`;
            const g = D.createRange(); g.selectNodeContents(w.currentNode);
            for (const r of g.getClientRects()) {
              if (r.width < 1) continue;
              if (r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2) over = `${s}」${[r.left - box.left, r.top - box.top, r.right - box.right, r.bottom - box.bottom].map(Math.round)}「`;
              if (cr && r.right > cr.left && r.top + r.height * 0.15 < cr.bottom) hit = s;
            }
          }
          if (thin) out.push(`地の上にふちどりのない字「${thin.slice(0, 60)}」`);
          if (over) out.push(`字が外に出る「${over.slice(0, 60)}」`); if (hit) out.push(`番組名の札に重なる「${hit.slice(0, 12)}」`);
          return out;
        }, [theme, scene, again]);
        let r = await look1(false); for (let k = 0; k < 2 && r.length; k++) r = await look1(true); // 出る動きの途中だった時のために、もう一度見る
        r.forEach(t => bad.push(`${theme} ${card} ${scene}: ${t}`));
        if (SHOT) await p.screenshot({ path: `${SHOT}/${theme}-${card}-${scene}.png` });
      }
    }
  };
  await Promise.all([work(p0), page().then(work)]);
  await b.close();
  console.log('見た場面', n);
  if (bad.length) { [...new Set(bad)].slice(0, 60).forEach(x => console.log('✕', x)); process.exit(1); }
  console.log('tv theme ok');
})();
