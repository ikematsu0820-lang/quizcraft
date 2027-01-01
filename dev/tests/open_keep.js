// 確認用: 前に作ったセットを、スマホとPCのどちらで開いて・ルールを見て・直して・保存しても、ルールも点の決め方も変わらない
//   （2027-01-01 持ち主「全部はい」— ランキングのセットをPCで開くと「順位ごと」の点が「一律」に変わった。
//    原因: ランキングかどうかを形式の名前（ranking_）だけで見ていて、作る画面がマス目に直した時に見失った。今は rule_engine.js の isRanking 1か所）
//   ・設定と問題の見本は rule_card.js の SHOW（ルールの全部の設定）と scene_real_lib.js の全部の形式から拾うので、足した物もここで確かめる
//   ・どのセットも、ほかの形式のセットを開いた後に開く（前のセットの印が残って変わらないか）
//   ・比べるのは、保存した設定の値と、司会の「？」に出る中身（本番の盤の点）
//   HALF=0/1 で半分ずつ、ONLY=名前 で絞る
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), APP = 'file://' + path.join(ROOT, 'index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const { FIX, MORE } = require('./scene_real_lib.js');
const src = fs.readFileSync(path.join(__dirname, 'rule_card.js'), 'utf8');
const { Q, SHOW } = new Function(src.slice(src.indexOf('const Q = {'), src.indexOf('// ？に出さない設定')) + '; return { Q, SHOW };')();
// アプリが保存するドボンは mode も multi も入る（見本は短く書いてある）
const real = (q) => (q.type === 'choice' && q.mode === 'dobon' ? { ...q, mode: 'multi', multi: true } : q);
const base = (k) => (/^slide/.test(k) ? { slideshow: true } : k === 'num_group' ? { nearPin: true } : {});
const cases = [];
Object.entries(SHOW).forEach(([k, [c, q, v]]) => cases.push([`${k}（${q}）`, { ...c, [k]: v }, [Q[q]]]));
Object.entries(FIX).forEach(([k, q]) => cases.push([`形 ${k}`, base(k), [q]]));
MORE.forEach(([n, k, c, d]) => cases.push([`形 ${n}`, { ...base(k), ...c }, [{ ...FIX[k], ...(d || {}) }]]));
const R = Q.ranking, M = Q.multi, pos = { scoreType: 'pos', posPts: [10, 5, 2], uniformPts: 4 }, IMG = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';
['ranking_oral', 'ranking_written'].forEach(type => ['turn', 'nominate'].forEach(mode => cases.push([`順位ごと ${type} ${mode}`, { ...pos, mode }, [{ ...R, type }, { ...R, type }]])));
cases.push(['順位ごと 多答と混ざる', { ...pos, mode: 'turn' }, [R, M]], ['順位ごと 多答が先', { ...pos, mode: 'turn' }, [M, R]], ['順位ごと 画像の答え', { ...pos, mode: 'turn' }, [{ ...R, cImg: [IMG, null, null] }]],
  ['順位ごと 表より答えが多い', { ...pos, mode: 'turn', posPts: [10, 5] }, [{ ...R, c: ['a', 'b', 'c', 'd'], correct: ['a', 'b', 'c', 'd'] }]]);
const HALF = process.env.HALF, ONLY = process.env.ONLY;
const list = cases.filter((c, i) => (HALF === undefined || i % 2 === Number(HALF)) && (!ONLY || c[0].includes(ONLY)));
const before = Object.entries(FIX).map(([k, q]) => [base(k), q]); // 先に開いておくセット

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const run = async (mob) => {
    const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => {
      const C = App.Creator, D = App.Data, M = App.CreatorMobile, copy = x => JSON.parse(JSON.stringify(x)), wait = (ms) => new Promise(r => setTimeout(r, ms));
      App.State.currentShowId = 'S';
      let key = '', no = 0; // セットごとに別の鍵（保存は前の中身との違いだけを書くので）
      const load = (config, questions) => { App.Ui.showView(App.Ui.views.creator); C.loadSet(key = `K${++no}`, copy({ title: 'T', config, questions })); };
      const rules = (mob, fn) => { if (mob) M.openSheet('rules'); else C.toggleInlinePanel('rules'); const r = fn(); if (mob) M.closeSheet(); else C.toggleInlinePanel('edit'); return r; };
      const see = (c, qs) => qs.map(q => JSON.stringify(App.RuleCard.build(copy(c), copy(qs).map(x => App.PanelBoard.asGrid(x, c)), App.PanelBoard.asGrid(copy(q), c), {}))).join('\n');
      const saved = async () => { await C.save(); return (await window.__fakeDb.ref(`saved_sets/S/${key}`).once('value')).val() || {}; };
      window.__keep = async ([name, conf, qs], mob, prev) => {
        load(prev[0], [prev[1]]); if (mob) M.showEdit(0); else C.edit(0);
        // 保存してある物 = 今のルールで整えた設定
        const want = { ...copy(App.Config.DEFAULT_CONFIG), ...App.Config.upgradeBuzz(copy(conf)) };
        App.Config.applyModeRestrictions(want, copy(qs));
        const out = [];
        const step = (at) => {
          const c = D.currentConfig, d = Object.keys(want).filter(k => k !== '_oneOnOneSuggestedFor' && JSON.stringify(want[k]) !== JSON.stringify(c[k]) && !(k === 'posPts' && /表より/.test(name))).map(k => `${k} ${JSON.stringify(want[k])}→${JSON.stringify(c[k])}`);
          if (d.length && !out.length) out.push(`${at}と ${d.join('、')}`);
        };
        load(want, qs); await wait(10); step('開く');
        rules(mob, () => step('ルールを見る'));
        for (let i = 0; i < qs.length; i++) { if (mob) M.showEdit(i); else C.edit(i); await wait(5); step('問題を開く'); rules(mob, () => step('問題を開いてルールを見る')); C.update(); step('直す'); }
        const s = await saved(); step('保存する');
        const a = see(want, qs), z = s.config ? see(s.config, s.questions) : '保存されていない';
        if (a !== z) out.push(`「？」が ${a} → ${z}`);
        return out.length ? `${name}: ${out.join(' ／ ')}` : '';
      };
      // 前に「一律」へ変わって保存されたセット: 点の表が残っていれば、ルールで「順位ごと」を選ぶだけで元の点に戻る
      window.__back = async (mob) => {
        const qs = [{ type: 'multi_oral', q: 'Q', panel: true, panelSay: true, c: ['a', 'b', 'c'], correct: ['a', 'b', 'c'], panels: ['a', 'b', 'c'].map((answer, i) => ({ label: `${i + 1}位`, answer, pts: '' })) }];
        load({ ...App.Config.DEFAULT_CONFIG, mode: 'turn', scoreType: 'uniform', posPts: [10, 5, 2] }, qs); await wait(10);
        const was = D.currentConfig.scoreType;
        const other = rules(mob, () => { const t = [...document.querySelectorAll('[data-rp="pbScore"]')].find(e => e.dataset.val === 'pos'); if (t) t.click(); return document.querySelectorAll('[id^="rp-pos-"]').length === 3 && !document.getElementById('rp-uniform') ? '' : '点の欄が違う '; }); // 3位まで。「ランキング以外」は、ほかの多答がある時だけ
        if (mob) M.showEdit(0); else C.edit(0);
        C.update(); const s = await saved();
        const g = App.RuleCard.build(s.config, s.questions, App.PanelBoard.asGrid(s.questions[0], s.config), {}).gain.map(r => r.slice(0, 2).join(' ')).join('・');
        // マスを動かしても「3位」の札の付いたマスは3位の点
        const q = copy(s.questions[0]); q.panels.reverse();
        return `${other}${was} → ${g} ／ 動かすと ${q.panels.map((x, i) => App.PanelBoard.cellPts(s.config, q, x, i)).join('・')}`;
      };
    });
    const r = [];
    for (const [i, c] of list.entries()) { const x = await p.evaluate(([c, mob, prev]) => window.__keep(c, mob, prev), [[c[0], c[1], c[2].map(real)], mob, [before[i % before.length][0], real(before[i % before.length][1])]]); if (x) r.push(x); }
    const back = await p.evaluate((mob) => window.__back(mob), mob);
    if (back !== 'uniform → 1位 10点・2位 5点・3位 2点 ／ 動かすと 2・5・10') r.push(`一律に変わったセットを戻す: ${back}`);
    await ctx.close();
    return r.map(x => `${mob ? 390 : 1280} ${x}`);
  };
  const bad = (await Promise.all([run(true), run(false)])).flat();
  bad.forEach(x => console.log('NG  ' + x.slice(0, 900)));
  await b.close();
  if (bad.length || !list.length) process.exit(1);
  console.log(`open keep ok ${list.length}`);
})();
