// 確認用: 同じ部屋で次のセットへ（点数を引き継ぐ）— 前のセットの早押しのルール・最初の番号（前の続き）を次のセットで使い、
//   待合室の「このセット」でその回だけ変えられるか（2026-12-30 持ち主）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
let bad = 0;
const check = (name, ok, got) => { console.log(`${ok ? 'OK ' : 'NG '} ${name}${ok ? '' : ` → ${got}`}`); if (!ok) bad++; };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [tag, vp] of [['phone', { width: 390, height: 844 }], ['pc', { width: 1280, height: 800 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => { console.log('ERR', e.message); bad++; });
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => {
      window.open = () => null; window.App.State.currentShowId = 'S';
      const qs = (t, n) => Array.from({ length: n }, (_, i) => ({ type: 'free_oral', q: `${t}の問題${i + 1}`, correct: ['A'] }));
      window.__fakeDb.ref('saved_sets/S').set({
        a: { title: '早押し前半', createdAt: 1, config: { mode: 'buzz', buzzWrongAction: 'next', buzzPenalty: 'none', buzzRequeue: 'reset' }, questions: qs('前半', 10) },
        b: { title: '早押し後半', createdAt: 2, config: { mode: 'buzz', buzzWrongAction: 'next', buzzV: 2, buzzPenalty: 'otetski' }, questions: qs('後半', 10) },
        c: { title: '択一', createdAt: 3, config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'C1', c: ['x', 'y'], correct: [0] }] },
      });
    });
    const room = () => h.evaluate(() => window.App.State.currentRoomId);
    const conf = () => h.evaluate(() => { const c = window.App.Data.currentConfig || {}; return { pen: c.buzzPenalty, req: c.buzzRequeue || 'keep', base: c.qNumBase || 0, title: c.periodTitle }; });
    const rows = () => h.evaluate(() => [...document.querySelectorAll('#host-lobby .hl-set-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()).join(' / '));
    const mainBtn = () => h.evaluate(() => (document.getElementById('console-btn-phase-main') || document.getElementById('btn-phase-main')).textContent.trim());
    const pickDialog = async (label) => { await h.waitForTimeout(300); await h.evaluate((l) => { const bt = [...document.querySelectorAll('.qd-ov button')].find(x => x.textContent.trim() === l); if (bt) bt.click(); else console.log('no button', l); }, label); await h.waitForTimeout(500); };
    // 1) 前半: 第1問の後、最後の問題（第10問）まで進んだことにして、同じ部屋で次へ（点数を引き継ぐ）
    await h.evaluate(() => window.App.Dashboard.quick('a')); await h.waitForTimeout(1500);
    await h.evaluate((r) => { window.__fakeDb.ref(`rooms/${r}/players/p1`).set({ name: 'たろう', periodScore: 30, totalScore: 30, isAlive: true }); window.__fakeDb.ref(`rooms/${r}/players/p2`).set({ name: 'はなこ', periodScore: 20, totalScore: 20, isAlive: true }); }, await room());
    await h.waitForTimeout(400);
    check(`${tag} 最初のセットの待合室に「このセット」`, (await rows()).includes('最初の番号 第1問'), await rows());
    await h.screenshot({ path: `${OUT}/cn-${tag}-first-lobby.png` });
    await h.evaluate(() => { window.App.State.currentQIndex = 9; });
    h.evaluate((r) => window.App.Studio._goNextSetSameRoom(r, true), await room()); await h.waitForTimeout(800);
    await h.evaluate(() => window.App.Dashboard.quick('b')); await h.waitForTimeout(1800);
    let c = await conf();
    check(`${tag} 引き継ぎ: 誤答者は前のセット（答え直しあり）`, c.pen === 'none', JSON.stringify(c));
    check(`${tag} 引き継ぎ: ほかの人は前のセット（全員押し直し）`, c.req === 'reset', JSON.stringify(c));
    check(`${tag} 引き継ぎ: 最初の番号は第11問`, c.base === 10, JSON.stringify(c));
    check(`${tag} 部屋の設定にも`, await h.evaluate((r) => { const x = window.__fakeDb._get(`rooms/${r}/config`) || {}; return x.buzzPenalty === 'none' && x.buzzRequeue === 'reset' && x.qNumBase === 10; }, await room()), '');
    check(`${tag} 部屋の status.qNumBase`, await h.evaluate((r) => window.__fakeDb._get(`rooms/${r}/status/qNumBase`), await room()) === 10, '');
    check(`${tag} 待合室の行`, (await rows()) === '誤答者 答え直しあり / ほかの人 全員押し直し / 最初の番号 第11問', await rows());
    check(`${tag} 始めるボタン`, /第11問/.test(await mainBtn()), await mainBtn());
    check(`${tag} 保存した後半のルールは書き換えない`, await h.evaluate(() => (window.__fakeDb._get('saved_sets/S/b/config') || {}).buzzPenalty === 'otetski'), '');
    await h.screenshot({ path: `${OUT}/cn-${tag}-next-lobby.png` });
    // 2) 待合室で変える
    await h.evaluate(() => document.querySelector('#host-lobby .hl-set-row[data-k="num"]').click()); await h.waitForTimeout(500);
    await h.screenshot({ path: `${OUT}/cn-${tag}-num-pick.png` });
    // 選ぶ画面の今の値は薄い金（塗りつぶしは押して進むボタンだけ）・「ほかの番号」で決めた番号も1行で（2026-12-31 持ち主）
    const opts = () => h.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].map(b => (b.classList.contains('qd-now') ? '*' : '') + b.textContent.trim()).join(' / '));
    const soft = await h.evaluate(() => { const c = getComputedStyle(document.querySelector('.qd-ov .qd-now')); return `${c.backgroundColor} ${c.color}`; });
    check(`${tag} 今の値は薄い金の地に金の文字`, /rgba\(201, 162, 74, 0\.1\d\) rgb\(201, 162, 74\)/.test(soft) && !(await h.$('.qd-ov .qd-ok')), soft);
    await pickDialog('ほかの番号');
    await h.fill('.qd-ov .qd-input', '5'); await pickDialog('決定');
    await h.evaluate(() => document.querySelector('#host-lobby .hl-set-row[data-k="num"]').click()); await h.waitForTimeout(500);
    check(`${tag} 決めた番号が今の値の行に`, (await opts()) === '第11問（前のセットの続き） / 第1問 / *第5問 / ほかの番号', await opts());
    await h.screenshot({ path: `${OUT}/cn-${tag}-num-5.png` });
    await pickDialog('第1問');
    c = await conf();
    check(`${tag} 最初の番号を第1問に`, c.base === 0 && /第1問/.test(await mainBtn()), JSON.stringify(c) + ' ' + await mainBtn());
    check(`${tag} status.qNumBase を消す`, !(await h.evaluate((r) => window.__fakeDb._get(`rooms/${r}/status/qNumBase`), await room())), '');
    await h.evaluate(() => document.querySelector('#host-lobby .hl-set-row[data-k="num"]').click()); await h.waitForTimeout(500);
    await pickDialog('第11問（前のセットの続き）');
    check(`${tag} 前のセットの続きに戻す`, (await conf()).base === 10, JSON.stringify(await conf()));
    await h.evaluate(() => document.querySelector('#host-lobby .hl-set-row[data-k="pen"]').click()); await h.waitForTimeout(500);
    await pickDialog('答え直しなし');
    c = await conf();
    check(`${tag} 誤答者を答え直しなしに`, c.pen === 'otetski' && await h.evaluate((r) => (window.__fakeDb._get(`rooms/${r}/config`) || {}).buzzPenalty === 'otetski', await room()), JSON.stringify(c));
    await h.evaluate(() => document.querySelector('#host-lobby .hl-set-row[data-k="req"]').click()); await h.waitForTimeout(500);
    await pickDialog('押した順のまま');
    check(`${tag} ほかの人を押した順のままに`, (await conf()).req === 'keep', JSON.stringify(await conf()));
    // 「配点とルール」は、待合室で変えたルールの文で開く・行の間は「モニター」の行と同じ
    const guide = async () => { await h.evaluate(() => document.querySelector('#host-lobby .hl-guide-link:not(.hl-mon):not(.hl-set-row)').click()); await h.waitForTimeout(300); const t = await h.evaluate(() => document.querySelector('.rc-box .rc-body').textContent); await pickDialog('閉じる'); return t; };
    const g1 = await guide(); check(`${tag} 遊び方: 答え直しなし`, /誤答者答え直しなし/.test(g1) && !/全員押し直し/.test(g1), g1);
    const gap = await h.evaluate(() => { const g = (a, b) => Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom); const r = document.querySelectorAll('#host-lobby .hl-set-row'); return [g(r[0], r[1]), g(r[1], r[2]), g(document.querySelector('#host-lobby .hl-seg'), document.querySelector('#host-lobby .hl-mon'))]; });
    check(`${tag} 行の間は「モニター」の行と同じ`, gap[0] === gap[2] && gap[1] === gap[2], gap.join(','));
    // 3) 始めると番号が第11問から
    await h.evaluate(() => document.querySelector('#host-lobby .hl-set-row[data-k="pen"]').click()); await h.waitForTimeout(500);
    await pickDialog('答え直しあり');
    const g2 = await guide(); check(`${tag} 遊び方: 答え直しあり`, /誤答者答え直しあり/.test(g2), g2);
    for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    const head = await h.evaluate(() => (document.querySelector('.hc-prog, #hc-prog, [class*="hc-head"]') || {}).innerText || '');
    const lbl = await h.evaluate((r) => window.__fakeDb._get(`rooms/${r}/status/qNumLabel`), await room());
    check(`${tag} 番号の札は第11問`, lbl === '第11問', lbl);
    console.log(`${tag} 司会の上の帯:`, head.replace(/\s+/g, ' '));
    // 押し直し（答え直しあり）: たろうが誤答してももう一度押せる
    const r = await room();
    let t = Date.now(); await h.evaluate(([r, t]) => window.__fakeDb.ref(`rooms/${r}/players/p1`).update({ buzzTime: t, buzzPressAt: t }), [r, t]); await h.waitForTimeout(900);
    await h.evaluate(() => window.App.Studio.judgeBuzz(false)); await h.waitForTimeout(2500);
    t = Date.now(); await h.evaluate(([r, t]) => window.__fakeDb.ref(`rooms/${r}/players/p1`).update({ buzzTime: t, buzzPressAt: t }), [r, t]); await h.waitForTimeout(900);
    check(`${tag} 答え直しあり: 誤答の後にもう一度解答権`, await h.evaluate((r) => window.__fakeDb._get(`rooms/${r}/status/currentAnswererName`), r) === 'たろう', '');
    await h.screenshot({ path: `${OUT}/cn-${tag}-q11.png` });
    // 4) 0点から: 番号は第1問、ルールは次のセットに保存したもの
    h.evaluate((r) => window.App.Studio._goNextSetSameRoom(r, false), r); await h.waitForTimeout(800);
    await h.evaluate(() => window.App.Dashboard.quick('b')); await h.waitForTimeout(1800);
    c = await conf();
    check(`${tag} 0点から: 番号は第1問・ルールは保存したもの`, c.base === 0 && c.pen === 'otetski' && c.req === 'keep', JSON.stringify(c));
    // 5) 早押しでないセットへ引き継ぐ: 番号は続き、行は最初の番号だけ
    await h.evaluate(() => { window.App.State.currentQIndex = 4; });
    h.evaluate((r) => window.App.Studio._goNextSetSameRoom(r, true), r); await h.waitForTimeout(800);
    await h.evaluate(() => window.App.Dashboard.quick('c')); await h.waitForTimeout(1800);
    check(`${tag} 択一へ引き継ぎ: 行は最初の番号だけ（第6問）`, (await rows()) === '最初の番号 第6問', await rows());
    await ctx.close();
  }
  console.log(bad ? `carry next NG ${bad}` : 'carry next all ok');
  await b.close();
})();
