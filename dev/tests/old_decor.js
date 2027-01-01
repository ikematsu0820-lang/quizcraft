// 見張り: デザインに「ロゴ・飾り」と「解答者画面にもテーマ色」を出さない（2027-01-01 持ち主「ここの部分いらないな」）。http で開く
//   1. 新しいセットは、どの形式でも「テーマ」にも「形と色」にも欄がなく、値も入らない（スマホ・PC）。付ける所がほかの画面に増えてもいない
//   2. 新しいセットの解答者の画面は、どのテーマ・色の組でもテーマの色。オフにしてある前のセットは前のまま
//   3. 前のセットに付いている物は、開く・側の切り替え・テーマ・色の組・残したデザイン・保存では変わらず、モニターにも出る
//   4. 付いている物だけが、両方の側に1つずつ出て外せる（聞いてから）。外した物は欄ごと消え、ほかの物は残る。保存して開き直しても同じ
//   5. 色の切り替えは、オンにしても開いている間は残る（押し間違えても戻せる）。開き直すと出ない
const fs = require('fs'), path = require('path');
const { launch } = require('./open_lib.js'), L = require('./scene_real_lib.js');
const ROOT = path.resolve(__dirname, '../..'), bad = [];
const LOGO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="#e11d48"/></svg>');
const OLD = { logoImage: LOGO, logoPos: 'bl', logoSize: 'l', cornerText: '第3回 "社内" <大会> とても長いすみの文字が入っているセットの見え方の確かめ', cornerPos: 'br', playerTheme: 'off' };
const KEYS = Object.keys(OLD);
const sets = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && /\b(logoImage|cornerText|playerTheme)\s*=[^=]/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
if (sets.length) bad.push(`新しく付ける所がある: ${sets}`);
(async () => {
  const b = await launch(); let forms = 0;
  await Promise.all([['スマホ', 390, 844], ['小さいスマホ', 375, 667], ['PC', 1280, 900]].map(async ([W, w, h]) => {
    const sp = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, ...(sp ? { isMobile: true, hasTouch: true } : {}) }), ng = (t) => bad.push(`${W} ${t}`);
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', W, e.message));
    await p.goto(process.env.APP_URL || 'http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
    const panel = async () => { await p.evaluate((sp) => { if (sp) { App.CreatorMobile.closeSheet?.(); App.CreatorMobile.showList(); App.CreatorMobile.openSheet('design', 'look'); } else { const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (t.classList.contains('cp-tab-on')) App.Creator.renderActivePanelContent('design'); else t.click(); } }, sp); await p.waitForTimeout(350); };
    // その側の見出しを全部開いて、出ている物を集める（found … 外すボタンと色の切り替え、word … 残っている言葉）
    const look = (side) => p.evaluate(async (side) => {
      const wait = (n) => new Promise(r => setTimeout(r, n)), out = { found: [], word: [], cut: [], small: [] };
      document.querySelector(`[data-free="${side}"]`).click(); await wait(60);
      for (const k of [...document.querySelectorAll('.design-subtab-btn')].map(x => x.dataset.tab)) {
        const t = document.querySelector(`.design-subtab-btn[data-tab="${k}"]`); if (!t.classList.contains('on') && t.getAttribute('aria-expanded') !== 'true') t.click(); await wait(40);
        const body = (t.closest('.ds-fold') || document).querySelector('.ds-body');
        for (const e of body.querySelectorAll('[data-old-off], [data-design-flag="playerTheme"]')) {
          if (!e.getClientRects().length) continue;
          out.found.push(`${k}:${e.dataset.oldOff || e.dataset.designFlag + (e.checked ? '=on' : '=off')}`);
          const r = (e.closest('.lk-old') || e).getBoundingClientRect(), x = e.getBoundingClientRect(), box = body.getBoundingClientRect();
          if (x.right > box.right + 1 || r.right > innerWidth) out.cut.push(e.dataset.oldOff || 'playerTheme'); if (e.dataset.oldOff && x.height < 44) out.small.push(e.dataset.oldOff);
        }
        (body.textContent.match(/ロゴ|すみに出す|テーマ色/g) || []).forEach(x => out.word.push(x)); if (body.querySelector('[placeholder*="すみ"], [data-logo-input]')) out.word.push('付ける欄');
      }
      return out;
    }, side);
    const vals = () => p.evaluate((K) => JSON.stringify(K.map(k => App.Data.currentDesign[k] || '')), KEYS);
    const want = (o) => JSON.stringify(KEYS.map(k => o[k] || ''));
    const both = async (what, list) => { for (const s of ['off', 'on']) { const r = await look(s), tab = s === 'off' ? 'theme:' : 'back:', w = list.map(x => tab + x).join(), n = s === 'off' ? 'テーマ' : '形と色'; if (r.found.join() !== w) ng(`${what}・${n}: 出ている物 ${r.found.join() || 'なし'}（決まりは ${w || 'なし'}）`); if (!list.length && r.word.length) ng(`${what}・${n}: 言葉が残る ${r.word}`); if (r.cut.length || r.small.length) ng(`${what}・${n}: はみ出し ${r.cut} 小さい ${r.small}`); } };
    // 1. 新しいセット
    for (const t of await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type))) {
      await L.pick(p, t); forms++; if (w === 375) continue;
      await panel(); await both(`新しい ${t}`, []); if (await vals() !== want({})) ng(`新しい ${t}: 値が入る ${await vals()}`);
    }
    // 2. 解答者の画面の色と、モニターの飾り
    (await p.evaluate(([old]) => {
      const T = App.Themes, pv = document.getElementById('player-game-view'), out = [], acc = () => document.body.style.getPropertyValue('--pl-accent'), made = () => T.list.filter(t => !t.hidden).flatMap(t => (t.palettes || [0]).map((x, i) => [t, i]));
      for (const [t, i] of made()) {
        const d = T.applyPalette ? T.applyPalette(T.apply({ ...App.Design.defaultsWithSavedSounds() }, t.id), i) : T.apply({}, t.id);
        plSetColors({ design: d }); if (!pv.classList.contains('pth') || acc() !== T.stageColor(d.accentColor)) out.push(`${t.id} ${i}: 解答者の画面がテーマの色でない（${acc()}）`);
        plSetColors({ design: { ...d, playerTheme: 'off' } }); if (pv.classList.contains('pth') || acc()) out.push(`${t.id} ${i}: 前のセットのオフが効かない`);
      }
      const box = document.createElement('div'), V = App.Viewer, draw = (d) => { V._decorKey = ''; V.renderDecor(box, d, { step: 'reveal_q' }); return [...box.querySelectorAll('.th-decor')].map(e => e.className.replace('th-decor ', '') + ':' + (e.querySelector('img') ? e.querySelector('img').style.height : e.textContent)).join('|'); };
      const g = draw({ ...T.apply({}, 'golden'), ...old }); if (g !== `th-logo th-at-bl:18cqh|th-corner th-at-br:${old.cornerText}`) out.push(`前のセットのモニター: ${g}`);
      const n = draw(T.apply({}, 'golden')); if (/th-logo|at-tl|at-b/.test(n)) out.push(`新しいセットのモニター: ${n}`);
      return out;
    }, [OLD])).forEach(ng);
    // 3. 前のセット
    await L.pick(p, 'choice'); await p.evaluate(([q]) => { App.Data.createdQuestions = [q]; }, [L.FIX.choice]);
    const reopen = (title) => p.evaluate(async (title) => { const C = App.Creator, wait = (n) => new Promise(r => setTimeout(r, n)), u = App.State.currentShowId; C.editingTitle = title; C.save(); await wait(900); const all = (await window.db.ref('saved_sets/' + u).once('value')).val() || {}, k = Object.keys(all).filter(x => all[x].title === title).pop(); App.Data.currentDesign = {}; C.loadSet(k, { ...JSON.parse(JSON.stringify(all[k] || {})), key: k }); await wait(900); }, title);
    await p.evaluate((o) => { Object.assign(App.Data.currentDesign, o); }, OLD); await reopen('前のセット');
    const same = async (what) => { if (await vals() !== want(OLD)) ng(`前のセット: ${what}で値が変わる ${await vals()}`); };
    await same('保存して開く'); await panel(); await same('デザインを開く'); await both('前のセット', ['logoImage', 'cornerText', 'playerTheme=off']); await same('側の切り替え');
    const tab = (side, k) => p.evaluate(async ([side, k]) => { const wait = (n) => new Promise(r => setTimeout(r, n)); document.querySelector(`[data-free="${side}"]`).click(); await wait(60); const t = document.querySelector(`.design-subtab-btn[data-tab="${k}"]`); if (!t.classList.contains('on') && t.getAttribute('aria-expanded') !== 'true') t.click(); await wait(60); }, [side, k]);
    const tap = async (s, n = 120) => { if (!await p.evaluate((s) => { const e = [...document.querySelectorAll(s)].filter(x => x.getClientRects().length).pop(); if (e) e.click(); return !!e; }, s)) ng(`${s} が無い`); await p.waitForTimeout(n); };
    await tab('off', 'theme');
    for (const id of await p.evaluate(() => [...document.querySelectorAll('[data-theme-id]')].map(x => x.dataset.themeId))) await tap(`[data-theme-id="${id}"]`, 40);
    await same('テーマ'); await tap('[data-theme-id="golden"]'); await tap('[data-palette="1"]'); await same('色の組');
    await p.evaluate(() => { const T = App.Themes; App.MyLooks._who = App.MyLooks.who(); App.MyLooks._all = { x1: { name: '残した物', at: 1, d: T.lookOf(Object.assign(T.apply({}, 'pop'), { qSkin: 'telop' })) } }; App.Creator.renderActivePanelContent('design'); }); await p.waitForTimeout(150);
    await tab('off', 'theme'); await tap('[data-look="x1"]', 250); await same('残したデザイン');
    const kept = await p.evaluate((K) => K.filter(k => App.Themes.lookOf(App.Data.currentDesign)[k] !== undefined), KEYS); if (kept.length) ng(`残すデザインに混ざる: ${kept}`);
    // 4. 外す
    const ask = async (key, ok) => { await tap(`[data-old-off="${key}"]`, 450); const t = await p.evaluate(() => [...document.querySelectorAll('.qd-box')].pop()?.textContent || ''); if (!/外しますか/.test(t)) { ng(`${key}: 聞かずに外す`); return; } await p.evaluate((ok) => { const x = [...document.querySelectorAll('.qd-box')].pop(); [...x.querySelectorAll('button')].find(b => b.classList.contains('qd-ok') === ok && b.textContent.trim() === (ok ? '外す' : 'やめる')).click(); }, ok); await p.waitForTimeout(450); };
    await tab('off', 'theme'); await ask('logoImage', false); await same('「やめる」');
    await ask('logoImage', true); await both('ロゴを外した後', ['cornerText', 'playerTheme=off']);
    await tab('on', 'back'); await ask('cornerText', true); await both('両方外した後', ['playerTheme=off']);
    // 5. 色の切り替え
    const flip = () => tap('[data-design-flag="playerTheme"]');
    await tab('off', 'theme'); await flip(); await both('オンにした後', ['playerTheme=on']); await tab('off', 'theme'); await flip(); await both('オフに戻した後', ['playerTheme=off']);
    await reopen('前のセット2'); if (await vals() !== want({ logoPos: 'bl', logoSize: 'l', cornerPos: 'br', playerTheme: 'off' })) ng(`外して保存した後: ${await vals()}`);
    await panel(); await both('外して開き直した後', ['playerTheme=off']); await tab('off', 'theme'); await flip(); await reopen('前のセット3'); await panel(); await both('オンで開き直した後', []);
    await ctx.close();
  }));
  await b.close();
  bad.slice(0, 40).forEach(x => console.log('NG ' + x)); console.log(bad.length ? `old decor: 合わない所 ${bad.length}` : `old decor ok（${forms}通り）`); process.exit(bad.length ? 1 : 0);
})();
