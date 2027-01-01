// デザインの「テーマ／形と色」（2027-01-01 持ち主の5つの「はい」）。http で開く
//   1. 切り替えただけでは見た目の値が変わらない。どのテーマからでも、今の見た目から始まる
//   2. 細かい設定は「形と色」だけ。「テーマ」には色の欄・形・書体が出ない（スマホもPCも）。全部の見た目の値が、どちらかの側で変えられる
//   3. 板と字が読めない組み合わせは、字が白か黒に。板を替えて読めるようになったら、選んだ色に戻る
//   4. 前に細かく変えたセットは「形と色」で、変えていないセットは「テーマ」で開く。開いても見た目の値は変わらない
//   5. 自分で作った見た目は、テーマを選んでも消えない。名前を付けて残すと、ほかのセットでも同じ見た目になる（写真も）。名前の変更・削除ができる。セットの一覧には混ざらない
//   6. 2つの側の名前は「テーマ」「形と色」（持ち主。「自由に作る」から替えた — 前の名前が残ると ui_guard が落ちる）。同じ幅で1行
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { launch } = require('./open_lib.js'); const L = require('./scene_real_lib.js');
const PIC = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#468"/></svg>');
(async () => {
  const b = await launch(), bad = [];
  const open = async (pc) => {
    const ctx = await b.newContext(pc ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => bad.push((pc ? 'PC' : 'スマホ') + ' エラー ' + e.message.slice(0, 160)));
    await p.goto(APP); await p.waitForTimeout(900); await L.pick(p, 'choice');
    await p.evaluate(([q]) => { App.Data.createdQuestions = [{ ...q }]; }, [L.FIX.choice]);
    const sheet = () => p.evaluate((pc) => { if (!pc) { App.CreatorMobile.showList(); App.CreatorMobile.openSheet('design', 'look'); } else { const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); } }, pc).then(() => p.waitForTimeout(400));
    const tap = async (s) => { const ok = await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, s); if (!ok) bad.push(`${pc ? 'PC' : 'スマホ'}: ${s} が無い`); await p.waitForTimeout(150); };
    const tab = (k) => p.evaluate((k) => { const x = document.querySelector(`.design-subtab-btn[data-tab="${k}"]`); if (x && (!x.classList.contains('on') || x.classList.contains('ds-closed'))) x.click(); return !!x; }, k).then(async r => { await p.waitForTimeout(80); return r; });
    const look = () => p.evaluate(() => JSON.stringify(App.Themes.lookOf(App.Data.currentDesign)));
    const side = () => p.evaluate(() => document.querySelector('[data-free][aria-checked="true"]')?.dataset.free);
    return { p, sheet, tap, tab, look, side, W: pc ? 'PC' : 'スマホ' };
  };
  const common = async (pc) => {
    const { p, sheet, tap, tab, look, side, W } = await open(pc), ng = (t) => bad.push(`${W}: ${t}`);
    await sheet(); await tap('[data-free="off"]');
    // 6. 2つの側の名前は「テーマ」「形と色」。同じ幅で1行に収まり、選び替えても動かない（スマホは 375 でも）
    for (const w of pc ? [1280, 1920] : [375, 390]) {
      await p.setViewportSize({ width: w, height: pc ? 900 : 844 }); await p.waitForTimeout(250); let was = '';
      for (const s of ['off', 'on', 'off']) {
        await tap(`[data-free="${s}"]`); await p.waitForTimeout(150);
        const m = await p.evaluate(() => [...document.querySelectorAll('[data-free]')].map(e => { const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); return { t: e.textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), one: g.getClientRects().length === 1 && g.getBoundingClientRect().width <= r.width - 16 }; }));
        if (m.map(x => x.t).join('／') !== 'テーマ／形と色') ng(`${w}: 名前が ${m.map(x => x.t).join('／')}`);
        if (m.length !== 2 || m.some(x => !x.one) || Math.abs(m[0].w - m[1].w) > 1 || m[0].y !== m[1].y) ng(`${w}: 切り替えの幅・折り返しが崩れる ${JSON.stringify(m)}`);
        const at = JSON.stringify(m); if (was && was !== at) ng(`${w}: 選び替えると切り替えが動く`); was = at;
      }
    }
    if (!pc) await p.setViewportSize({ width: 390, height: 844 }); else await p.setViewportSize({ width: 1280, height: 900 });
    // 2. 「テーマ」に細かい設定が無い／見た目の値は、全部どちらかで変えられる
    const seen = new Set();
    const walk = async () => { const keys = []; for (const k of await p.evaluate(() => [...document.querySelectorAll('.design-subtab-btn')].map(x => x.dataset.tab))) { await tab(k); keys.push(...await p.evaluate(() => [...document.querySelectorAll('#design-subtab-body [data-color-swatch-key]')].map(x => x.dataset.colorSwatchKey).concat([...document.querySelectorAll('#design-subtab-body :is([data-look-q],[data-look-c],[data-font-key],[data-tfx],[data-cs-key])')].map(x => x.dataset.csKey || Object.keys(x.dataset)[0])))); } keys.forEach(k => seen.add(k)); return keys; };
    const inTheme = await walk(); if (inTheme.length) ng(`「テーマ」に細かい設定がある: ${[...new Set(inTheme)]}`);
    // 1. 切り替えても見た目の値はそのまま
    const ids = await p.evaluate(() => App.Themes.list.filter(t => t.tv).map(t => t.id));
    for (const id of ids) {
      await tab('theme'); await tap(`[data-theme-id="${id}"]`); const was = await look();
      await tap('[data-free="on"]'); if (await look() !== was) ng(`${id}: 「形と色」に替えると見た目が変わる`);
      const on = await tab('shape') && await p.evaluate(() => [...document.querySelectorAll('.lk-tile:is([data-look-q],[data-look-c])[aria-pressed="true"]')].map(x => x.dataset.lookQ || x.dataset.lookC).join()); if (!on || on.split(',').length !== 2) ng(`${id}: 今の形に印が無い（${on}）`);
      await tap('[data-free="off"]'); if (await look() !== was) ng(`${id}: 「テーマ」に戻すと見た目が変わる`);
    }
    await tap('[data-free="on"]'); await tab('color'); await tap('[data-cs-key="cPalette"][data-cs-val=""]'); await walk();
    const miss = ['mainBgColor', 'accentColor', 'qBgColor', 'qTextColor', 'qBorderColor', 'tagColor', 'cBgColor', 'cTextColor', 'cBorderColor', 'cPalette', 'numColor', 'revealBgColor', 'revealTextColor', 'wrongColor', 'lookQ', 'lookC', 'fontKey', 'tfx'].filter(k => !seen.has(k)); if (miss.length) ng(`「形と色」で変えられない: ${miss}`);
    // 3. 読めない字
    const read = await p.evaluate(() => {
      const T = App.Themes, d = T.apply({}, 'golden'), pick = (k, v) => { d[k] = v; T.readable(d, k); return [d.qBgColor, d.qTextColor]; }, out = [];
      const is = (n, got, want) => { if (got !== want) out.push(`${n}: ${got}（決まりは ${want}）`); };
      is('白い板に黄色い字', pick('qTextColor', '#fff27a')[1], '#111111'); is('板を黒に', pick('qBgColor', '#101010')[1], '#fff27a'); is('黒い板に紺の字', pick('qTextColor', '#101040')[1], '#ffffff'); is('読める色は変えない', pick('qTextColor', '#ff8080')[1], '#ff8080');
      T.list.filter(t => t.tv).forEach(t => (t.palettes || [0]).forEach((x, i) => { const a = JSON.stringify(T.lookOf(T.plainOf(t.id, i))), b = JSON.stringify(T.lookOf(T.READ.filter(x => x[0] !== 'bridgeBgColor').reduce((o, x) => T.readable(o, x[1]), { ...T.plainOf(t.id, i) }))); if (a !== b) out.push(`${t.id} ${i}: テーマの字が読みにくい`); }));
      return out;
    }); read.forEach(ng);
    // 5. 作る → テーマ → 戻す
    await tab('theme'); await tap('[data-free="off"]'); await tab('theme'); await tap('[data-theme-id="pop"]'); await tap('[data-free="on"]'); await tab('shape'); await tap('[data-look-q="slant"]'); await tap('[data-look-c="capsule"]'); const mine = await look();
    await tap('[data-free="off"]'); await tab('theme'); await tap('[data-theme-id="clean"]'); if (await look() === mine) ng('テーマを選んでも変わらない');
    await tap('[data-look-own]'); if (await look() !== mine) ng('自分で作った見た目に戻らない');
    // 保存して開き直しても、使っていない方の見た目が残る（セットに1つだけ。問題ごとには持たない）
    await tap('[data-theme-id="clean"]');
    const back = await p.evaluate(async () => {
      const C = App.Creator, wait = (n) => new Promise(r => setTimeout(r, n)), u = App.State.currentShowId; C.editingTitle = '保存の確かめ'; C.save(); await wait(900);
      const all = (await window.db.ref('saved_sets/' + u).once('value')).val() || {}, k = Object.keys(all).find(x => all[x].title === '保存の確かめ'); if (!k) return '保存できない';
      const s = JSON.parse(JSON.stringify(all[k])); if (!s.design.own) return '保存した物に残っていない'; if (Object.values(s.questions).some(q => q.design.own)) return '問題ごとにも持っている';
      const was = JSON.stringify(App.Data.currentDesign.own); App.Data.currentDesign = {}; C.loadSet(k, { ...s, key: k }); await wait(900); const o = App.Data.currentDesign.own, srt = (x) => JSON.stringify(Object.entries(x || {}).sort()); return srt(o) === srt(JSON.parse(was)) && App.Data.currentDesign.themeId === 'clean' ? '' : '開き直すと違う';
    }); if (back) ng(`保存: ${back}`);
    await sheet(); await tab('theme'); await tap('[data-look-own]'); if (await look() !== mine) ng('開き直した後、自分で作った見た目に戻らない');
    // 名前を付けて残す
    await p.evaluate((u) => { App.Data.currentDesign.bgImage = u; }, PIC); await tap('[data-look-save]'); await p.waitForTimeout(300);
    await p.fill('.qd-box input', '年末'); await p.evaluate(() => document.querySelector('.qd-box .qd-ok').click()); await p.waitForTimeout(700);
    const id = await p.evaluate(() => document.querySelector('[data-look][aria-pressed="true"]')?.dataset.look); if (!id) ng('名前を付けた見た目が一覧に並ばない・印が無い');
    if (await p.evaluate(() => !!document.querySelector('[data-look-own]'))) ng('名前を付けた後も、名前の無い札が残る');
    // 別のセットで使う
    await p.evaluate(() => { const d = App.Data.currentDesign; Object.keys(d).forEach(k => delete d[k]); Object.assign(d, App.Design.defaultsWithSavedSounds()); App.Themes.apply(d, 'retro'); App.Creator.renderActivePanelContent('design'); }); await p.waitForTimeout(200);
    await tab('theme'); await tap(`[data-look="${id}"]`); await p.waitForTimeout(300);
    if (await look() !== mine) ng('ほかのセットで使うと見た目が違う'); if (await p.evaluate(() => App.Data.currentDesign.bgImage) !== PIC) ng('ほかのセットで使うと写真が無い');
    if (await side() !== 'off') ng('一覧から選んだのに「形と色」に移った');
    // 名前を変える・削除
    await tap(`[data-look-more="${id}"]`); await p.waitForTimeout(300); await p.getByText('名前を変える', { exact: true }).last().click(); await p.waitForTimeout(400); await p.fill('.qd-box input', '新年'); await p.evaluate(() => [...document.querySelectorAll('.qd-box .qd-ok')].pop().click()); await p.waitForTimeout(500);
    if (await p.evaluate((i) => document.querySelector(`[data-look-more="${i}"]`)?.textContent.trim(), id) !== '新年') ng('名前が変わらない');
    const sets = await p.evaluate(async () => { const u = App.State.currentShowId; localStorage.removeItem('qc_meta_bf1_' + u); App.Dashboard._bfRunning = null; App.Dashboard.backfillOnce(u); await new Promise(r => setTimeout(r, 500)); return Object.keys((await window.db.ref('saved_sets_meta/' + u).once('value')).val() || {}).filter(k => k[0] === '_').join(); }); if (sets) ng(`残した見た目がセットの一覧に混ざる: ${sets}`);
    await tap(`[data-look-more="${id}"]`); await p.waitForTimeout(300); await p.getByText('削除', { exact: true }).last().click(); await p.waitForTimeout(400); await p.evaluate(() => [...document.querySelectorAll('.qd-box .qd-ok')].pop().click()); await p.waitForTimeout(500);
    if (await p.evaluate(() => !!document.querySelector('[data-look]'))) ng('削除しても一覧に残る'); if (await look() !== mine) ng('削除すると、使っているセットの見た目が変わる');
    // 6. スマホのメニューの行も、押すと開く側の名前と、一覧と同じ呼び名
    if (!pc) {
      await p.setViewportSize({ width: 375, height: 667 });
      const row = (mk) => p.evaluate((mk) => { const T = App.Themes, d = App.Data.currentDesign, n = eval(mk); Object.keys(d).forEach(k => delete d[k]); Object.assign(d, App.Design.defaults, n); const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0 12px auto;z-index:99999'; document.body.append(box); App.CreatorMobile.renderSettingsSummary(box); const r = box.querySelector('[data-set-key="design"]'), one = [...r.children].every(e => { const g = document.createRange(); g.selectNodeContents(e); return g.getClientRects().length === 1 && e.scrollWidth <= e.clientWidth + 1; }), t = [...r.children].map(e => e.textContent).join('：'); box.remove(); return one ? t : `${t}（折り返す）`; }, mk);
      for (const [mk, want] of [["T.apply({}, 'golden')", 'テーマ：'], ["Object.assign(T.apply({}, 'golden'), { qBgColor: '#ffeecc' })", '形と色：自分で作ったデザイン']]) { const t = await row(mk); if (want.endsWith('：') ? !t.startsWith(want) || /折り返す|形と色/.test(t) : t !== want) ng(`メニューの行が「${t}」`); }
      await p.setViewportSize({ width: 390, height: 844 });
    }
    // 4. 前のセット
    for (const [name, mk, want] of [['変えていないセット', "T.apply({}, 'classic')", 'off'], ['色の組と柄だけ', "T.setGround(T.applyPalette(T.apply({}, 'golden'), 2), 'stars')", 'off'], ['テーマの無いセット', '({ ...App.Design.defaults })', 'off'], ['色を変えたセット', "Object.assign(T.apply({}, 'golden'), { qBgColor: '#ffeecc' })", 'on'], ['形を変えたセット', "Object.assign(T.apply({}, 'golden'), { cSkin: 'panel', qSkin: 'telop' })", 'on'], ['飾りを変えたセット', "Object.assign(T.apply({}, 'pop'), { tfx_stroke: 'thick' })", 'on'], ['照明を付けたセット', "Object.assign(T.apply({}, 'golden'), { bgFx: 'studio' })", 'on'], ['テーマの無い、色を変えたセット', "({ ...App.Design.defaults, mainBgColor: '#203040' })", 'on']]) {
      const same = await p.evaluate((mk) => { const T = App.Themes, n = eval(mk), d = App.Data.currentDesign; Object.keys(d).forEach(k => delete d[k]); Object.assign(d, App.Design.defaults, n); const was = JSON.stringify(T.lookOf(d)); App.Creator.renderActivePanelContent('design'); return JSON.stringify(T.lookOf(d)) === was; }, mk); await p.waitForTimeout(80);
      if (!same) ng(`${name}: 開くだけで見た目の値が変わる`); const s = await side(); if (s !== want) ng(`${name}: ${s === 'on' ? '「形と色」' : '「テーマ」'}で開く`);
    }
    await p.context().close();
  };
  await Promise.all([common(false), common(true)]);
  await b.close();
  bad.forEach(x => console.log('✕', x)); console.log(bad.length ? 'free build NG' : 'free build ok'); process.exit(bad.length ? 1 : 0);
})();
