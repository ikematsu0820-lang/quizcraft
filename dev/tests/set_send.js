// 確認用: 問題を別のセットへ送る（コピー／移動）・途中に足す（＋）・他セットから追加の仲間（2026-12-29 持ち主）
//   結果の文字を出す。写真は out/ss-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ('file://' + path.resolve(__dirname, '../../index.html'));
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  window.App.State.currentShowId = 'S';
  try { sessionStorage.setItem('qs_show_id', 'S'); } catch (e) { }
  const F = (q, a, extra) => Object.assign({ type: 'free_oral', q, correct: [a], layout: 'standard', align: 'center', cAlign: 'left', design: { themeKey: 'studio' } }, extra || {});
  const now = 1798000000000;
  const sets = {
    kc: { title: '早押し スポーツ', createdAt: now, config: { mode: 'buzz' }, questions: [F('スポーツ1？', 'A1'), F('スポーツ2？', 'A2'), F('スポーツ3？', 'A3')] },
    k1: { title: '早押し 芸能', createdAt: now - 1, config: { mode: 'buzz' }, questions: [F('芸能1？', 'B1', { design: { themeKey: 'night', bgImage: '@img:0' } }), F('芸能2？', 'B2', { design: { themeKey: 'night', bgImage: '@img:0' } })], images: ['data:image/png;base64,AAAA'] },
    k2: { title: 'ロゴの当てっこ', createdAt: now - 2, config: { mode: 'normal', slideshow: true }, questions: [F('', 'ロゴ1', { type: 'free_written' })] },
    k3: { title: '問題発言クイズ', createdAt: now - 3, config: { mode: 'nominate' }, questions: [{ type: 'free_oral', q: '', panelStyle: 'board', panels: [{ label: '謝罪', pts: 10, pq: 'P？', answer: 'X' }] }] },
    k4: { title: '2択ビーチフラッグ', createdAt: now - 4, config: { mode: 'normal' }, questions: [{ type: 'choice', q: '年上なのは？', c: ['A', 'B'], correct: [0] }] },
    k5: { title: '数字で振り返る', createdAt: now - 5, config: { mode: 'normal', nearPin: true }, questions: [F('税率は？', '10')] },
    k6: { title: '陣取り 魚', createdAt: now - 6, config: { mode: 'buzz', gameType: 'territory' }, questions: [F('鮪', 'まぐろ', { tpCell: 0 })] },
  };
  window.__fakeDb.ref('saved_sets/S').set(JSON.parse(JSON.stringify(sets)));
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = window.App.Dashboard.buildSetMeta(s); });
  window.__fakeDb.ref('saved_sets_meta/S').set(meta);
  return sets;
};
const fill = async (p, q, a) => {
  await p.evaluate(([q, a]) => {
    const el = document.getElementById('cs-screen');
    el.querySelector('.cs-q').value = q; el.querySelector('.cs-a').value = a;
  }, [q, a]);
};
const order = (p) => p.evaluate(() => App.Data.createdQuestions.map(q => q.q).join(','));
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  // ---------- スマホ ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const sets = await p.evaluate(seed);
    await p.evaluate((c) => window.App.Creator.loadSet('kc', c), sets.kc); await p.waitForTimeout(900);
    await p.evaluate(() => window.App.CreatorMobile.showList && window.App.CreatorMobile.showList()); await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/ss-m1-list.png` });
    out.push('bar=' + await p.evaluate(() => [...document.querySelectorAll('#cs-screen .cs-newbar > button')].filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|')));
    out.push('pickbtn=' + await p.evaluate(() => { const x = document.querySelector('#cs-screen .cs-pickbtn'); return x && x.offsetParent ? x.textContent : 'none'; }));
    // 途中に足す: Q2 を開いて ＋ → 2問続けて書く → 戻る
    await p.evaluate(() => App.CreatorScript.startEdit(1)); await p.waitForTimeout(600);
    out.push('ins-shown=' + await p.evaluate(() => !!document.querySelector('#cs-screen .cs-ehead .cs-ins:not(.hidden)')));
    await p.screenshot({ path: `${OUT}/ss-m2-edit-plus.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-ins').click()); await p.waitForTimeout(500);
    out.push('newno=' + await p.evaluate(() => document.querySelector('#cs-screen .cs-eno').textContent));
    await p.screenshot({ path: `${OUT}/ss-m3-insert-page.png` });
    await fill(p, '間1？', 'C1');
    await p.evaluate(() => App.CreatorScript.next()); await p.waitForTimeout(500);
    out.push('newno2=' + await p.evaluate(() => document.querySelector('#cs-screen .cs-eno').textContent));
    await fill(p, '間2？', 'C2');
    await p.evaluate(() => App.CreatorScript.closePage()); await p.waitForTimeout(700);
    out.push('order=' + await order(p));
    await p.screenshot({ path: `${OUT}/ss-m4-after-insert.png` });
    // 「問題作成」は最後に足す
    await p.evaluate(() => App.CreatorScript.openNew()); await p.waitForTimeout(400);
    out.push('endno=' + await p.evaluate(() => document.querySelector('#cs-screen .cs-eno').textContent));
    await p.evaluate(() => App.CreatorScript.closePage()); await p.waitForTimeout(400);
    // 他セットから追加: 並ぶセット
    await p.evaluate(() => document.querySelector('#cs-screen .cs-barmerge').click()); await p.waitForTimeout(800);
    out.push('merge=' + await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set .sm-name')].map(x => x.textContent).join('|')));
    await p.screenshot({ path: `${OUT}/ss-m5-merge-sets.png` });
    await p.evaluate(() => App.SetMerge.close());
    // 選ぶ → 2問 → 別のセットへ → 芸能にコピー
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/ss-m6-pick0.png` });
    await p.evaluate(() => { const cs = document.querySelectorAll('#cs-screen .cs-card .cs-card-in'); cs[1].click(); cs[2].click(); }); await p.waitForTimeout(400);
    out.push('picked=' + await p.evaluate(() => document.querySelector('#cs-screen .cs-pickno').textContent + '/' + document.querySelectorAll('#cs-screen .cs-card.cs-picked').length));
    await p.screenshot({ path: `${OUT}/ss-m7-pick2.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(800);
    out.push('dest=' + await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .sm-set .sm-name')].map(x => x.textContent).join('|')));
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k1"]').click()); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/ss-m8-dest.png` });
    const before = await p.evaluate(() => JSON.stringify(window.__fakeDb._get('saved_sets/S/k1/questions').slice(0, 2)));
    await p.evaluate(() => document.querySelector('#sm-overlay .ss-go').click()); await p.waitForTimeout(900);
    const k1 = await p.evaluate(() => window.__fakeDb._get('saved_sets/S/k1'));
    const qs1 = Array.isArray(k1.questions) ? k1.questions : Object.values(k1.questions);
    out.push('copy: k1=' + qs1.map(q => q.q).join(',') + ' keepOld=' + (JSON.stringify(qs1.slice(0, 2)) === before) + ' look=' + qs1[2].design.themeKey + '/' + qs1[2].design.bgImage + ' img=' + (k1.images || []).length);
    out.push('meta k1=' + await p.evaluate(() => window.__fakeDb._get('saved_sets_meta/S/k1/qCount')));
    out.push('cur after copy=' + await order(p) + ' picking=' + await p.evaluate(() => App.SetSend.picking));
    await p.screenshot({ path: `${OUT}/ss-m9-after-copy.png` });
    // 移動: 1問をスライドショーへ（手書きに合わせる）
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k2"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#sm-overlay [data-how="move"]').click()); await p.waitForTimeout(200);
    out.push('gobtn=' + await p.evaluate(() => document.querySelector('#sm-overlay .ss-go').textContent));
    out.push('seg=' + await p.evaluate(() => [...document.querySelectorAll('#sm-overlay .ss-seg button')].map(x => x.textContent).join('|')));
    await p.evaluate(() => document.querySelector('#sm-overlay .ss-go').click()); await p.waitForTimeout(1500);
    const k2 = await p.evaluate(() => window.__fakeDb._get('saved_sets/S/k2/questions'));
    out.push('move: k2=' + Object.values(k2).map(q => `${q.q || '(画像)'}:${q.type}`).join(',') + ' cur=' + await order(p));
    const kc = await p.evaluate(() => window.__fakeDb._get('saved_sets/S/kc/questions'));
    out.push('saved kc=' + Object.values(kc).map(q => q.q).join(','));
    // 陣取りにコピー: マスの場所は付かない
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-send').click()); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k6"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#sm-overlay .ss-go').click()); await p.waitForTimeout(900);
    const k6 = await p.evaluate(() => window.__fakeDb._get('saved_sets/S/k6/questions'));
    out.push('territory=' + Object.values(k6).map(q => `${q.q}:${q.tpCell === undefined ? '-' : q.tpCell}`).join(','));
    // まとめて消す → 元に戻すで全部戻る
    const before2 = await order(p);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const cs = document.querySelectorAll('#cs-screen .cs-card .cs-card-in'); cs[0].click(); cs[2].click(); }); await p.waitForTimeout(300);
    out.push('pickbar=' + await p.evaluate(() => [...document.querySelectorAll('#cs-screen .cs-newbar > button')].filter(x => x.offsetParent).map(x => x.textContent.trim()).join('|')));
    await p.screenshot({ path: `${OUT}/ss-m10-pick-del.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-pickdel').click()); await p.waitForTimeout(400);
    out.push('bulkdel=' + await order(p) + ' band=' + await p.evaluate(() => { const u = document.querySelector('#cs-screen .cs-undo'); return u.classList.contains('hidden') ? 'none' : u.querySelector('span').textContent; }));
    await p.screenshot({ path: `${OUT}/ss-m11-undo.png` });
    await p.evaluate(() => document.querySelector('#cs-screen .cs-undo button').click()); await p.waitForTimeout(400);
    out.push('undo all=' + ((await order(p)) === before2));
    // ほかを押すと消える・4秒で消える
    await p.evaluate(() => App.CreatorScript.remove(0)); await p.waitForTimeout(200);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-title').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    // 消える動きが終わるまで待つ。ひとりでに消える4秒より前に見切るので、押しても消えない時は落ちる
    await p.waitForFunction(() => document.querySelector('#cs-screen .cs-undo').classList.contains('hidden'), null, { timeout: 2000 }).catch(() => {});
    out.push('band after other click=' + await p.evaluate(() => document.querySelector('#cs-screen .cs-undo').classList.contains('hidden')));
    await p.evaluate(() => App.Dialog && App.Dialog.close && App.Dialog.close());
    await p.evaluate(() => App.CreatorScript.undoDelete && App.CreatorScript._undo && App.CreatorScript.undoDelete());
    await p.evaluate(() => App.CreatorScript.remove(0)); await p.waitForTimeout(3600);
    const at36 = await p.evaluate(() => document.querySelector('#cs-screen .cs-undo').classList.contains('hidden'));
    await p.waitForTimeout(700);
    out.push('band 3.6s=' + (at36 ? 'gone' : 'shown') + ' 4.3s=' + (await p.evaluate(() => document.querySelector('#cs-screen .cs-undo').classList.contains('hidden')) ? 'gone' : 'shown'));
    await ctx.close();
  }
  // ---------- PC ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const sets = await p.evaluate(seed);
    await p.evaluate((c) => window.App.Creator.loadSet('kc', c), sets.kc); await p.waitForTimeout(1200);
    await p.evaluate(() => App.CreatorDesktop.openQuestion(0)); await p.waitForTimeout(600);
    out.push('pc ins=' + await p.evaluate(() => !!document.querySelector('#cp-ins:not(.hidden)')));
    await p.screenshot({ path: `${OUT}/ss-p1-open.png` });
    await p.evaluate(() => document.getElementById('cp-ins').click()); await p.waitForTimeout(500);
    out.push('pc no=' + await p.evaluate(() => document.getElementById('cp-edit-title').textContent));
    await p.fill('#question-text', 'PC間？'); await p.fill('#creator-text-answer', 'D1');
    await p.evaluate(() => App.Creator.add()); await p.waitForTimeout(500);
    out.push('pc order=' + await order(p) + ' next=' + await p.evaluate(() => document.getElementById('cp-edit-title').textContent));
    await p.screenshot({ path: `${OUT}/ss-p2-after-insert.png` });
    await p.evaluate(() => document.getElementById('cp-pick').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelectorAll('#cp-qlist .cp-qrow')[1].click()); await p.waitForTimeout(300);
    out.push('pc send=' + await p.evaluate(() => { const x = document.getElementById('cp-send'); return x.offsetParent ? x.textContent : 'none'; }));
    await p.screenshot({ path: `${OUT}/ss-p3-pick.png` });
    await p.evaluate(() => document.getElementById('cp-send').click()); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#sm-overlay .sm-set[data-key="k5"]').click()); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/ss-p4-dest.png` });
    await p.evaluate(() => App.SetMerge.close());
    await p.evaluate(() => App.SetSend.picking && App.SetSend.stop()); await p.waitForTimeout(300);
    // 消した時の帯: 一覧の上に重ねて、一覧の高さは変わらない
    const h0 = await p.evaluate(() => document.getElementById('cp-qlist').getBoundingClientRect().height);
    await p.evaluate(() => App.CreatorDesktop.remove(0)); await p.waitForTimeout(300);
    const h1 = await p.evaluate(() => document.getElementById('cp-qlist').getBoundingClientRect().height);
    out.push('pc band=' + await p.evaluate(() => { const u = document.getElementById('cp-undo'); return u.classList.contains('hidden') ? 'none' : getComputedStyle(u).position + ':' + u.querySelector('span').textContent; }) + ' list=' + (Math.round(h0) === Math.round(h1) ? '同じ高さ' : `${Math.round(h0)}→${Math.round(h1)}`));
    await p.screenshot({ path: `${OUT}/ss-p5-undo.png` });
    await p.evaluate(() => document.querySelector('#cp-undo button').click()); await p.waitForTimeout(300);
    out.push('pc undo=' + await order(p));
    await ctx.close();
  }
  console.log(out.join('\n'));
  const all = out.join(' | ');
  const ok = ['keepOld=true look=night/@img:0 img=1', 'order=スポーツ1？,スポーツ2？,間1？,間2？,スポーツ3？', 'undo all=true', 'band after other click=true', 'band 3.6s=shown 4.3s=gone', 'list=同じ高さ', 'pickbar=別のセットへ|削除', 'pc order=スポーツ1？,PC間？,スポーツ2？,スポーツ3？', 'gobtn=ロゴの当てっこへ移動', 'seg=コピー|移動'].filter(s => !all.includes(s));
  console.log(ok.length ? 'NG: ' + ok.join(' / ') : 'set send all ok');
  await b.close();
})();
