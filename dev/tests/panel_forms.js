// 確認用: パネルの3つの形（2026-12-26 持ち主が案 1A・2はい・3はい・4Y を選んだ）
//   作る画面: 一番上が「問題が表／ヒントが表／答えを開ける」、ヒントが表の時だけ「マス目／ジャンル×点」、ビンゴ・オセロは最初なし
//   遊ぶ: 冒頭文インディアンポーカー（5×2・ヒントが表）を司会・解答者・モニターで。文章が主役で切れない、取ったマスは最初から答え
//   答えを開ける: 解答者が押したマスが狙い（金の枠）になり、司会・モニターに出る。狙いと違うマスが開くと、モニターで枠が動く
//   大きなモニター（1280×720）は盤を直に描いて、表の字がマスの中に収まるか測る
//   http で開く（python3 -m http.server 8765）。写真は dev/tests/out/pf-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const LONG = ['京都てるほー', '5万人の規模が想定されていた', '6月9日に86歳で亡くなった', '東京都葛飾区で運営されている、', '8月、北京で人型ロボット「ライトニング」が100mを9秒32で走った', '100人を超える社員や元社員が、', '食中毒', '年末に発表された今年の漢字は', '新しい紙幣の顔になった人物は', '日本で初めて開かれた'];
const ANS = ['RYO', '大阪・関西万博', '長嶋茂雄', '葛飾区立図書館', '人型ロボット', '大手広告会社', 'ノロウイルス', '米', '渋沢栄一', '国際博覧会'];
const PQ = LONG.map((l, i) => `「${l}」— この続きのニュースで話題になったのは？（${i + 1}）`);
const SAY = ['トヨタ', 'ソニー', 'ホンダ', '日立', 'ユニクロ', 'キヤノン', '任天堂', 'スズキ', 'スバル', 'マツダ', '花王', '資生堂', 'ニコン', '日産'];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  // ---------- 作る画面（スマホ） ----------
  {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); }); await c.waitForTimeout(800);
    await c.evaluate(() => [...document.querySelectorAll('button')].find(b => ['問題作成', '盤面を作る'].includes(b.textContent.trim()))?.click()); await c.waitForTimeout(600);
    const tabs = () => c.evaluate(() => [...document.querySelectorAll('#pb-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' '));
    const conf = () => c.evaluate(() => { const k = App.Data.currentConfig || {}; return `はさみ=${k.panelFlip ? 'あり' : 'なし'} 1列=${Number(k.panelLine) ? 'あり' : 'なし'} 取ったマス=${k.panelOpen || 'answer'}`; });
    await c.evaluate(() => document.getElementById('pb-style-tabs')?.scrollIntoView({ block: 'start' })); await c.waitForTimeout(300);
    await c.screenshot({ path: `${OUT}/pf-make-1.png` });
    out.push(`作る: ${await tabs()} ${await conf()}`);
    // 2026-12-29 入口は 1対1／1対多。1対1 の「表」は なし／A／問題文
    await c.evaluate(() => document.querySelector('#pb-front-seg [data-front="q"]').click()); await c.waitForTimeout(400);
    await c.evaluate(() => document.getElementById('pb-style-tabs')?.scrollIntoView({ block: 'start' })); await c.waitForTimeout(300);
    await c.screenshot({ path: `${OUT}/pf-make-2.png` });
    out.push(`表: ${await tabs()} 保存=${await c.evaluate(() => App.Creator._readFormDataForPreview().panelFront)}`);
    await c.evaluate(() => document.querySelector('#pb-front-seg [data-front="a"]').click()); await c.waitForTimeout(400);
    await c.evaluate(() => document.querySelector('#pb-form-seg [data-lay="board"]').click()); await c.waitForTimeout(800);
    out.push(`ジャンル: ${await tabs()} board=${await c.evaluate(() => !!App.PanelBoard.board)}`);
    await c.evaluate(() => document.querySelector('#pb-form-seg [data-f="many"]').click()); await c.waitForTimeout(800);
    out.push(`開ける: ${await tabs()} 保存=${await c.evaluate(() => App.Creator._readFormDataForPreview().panelSay)} ${await conf()}`);
    // ルール: 盤のルール
    await c.evaluate(() => document.querySelector('#pb-form-seg [data-f="one"]').click()); await c.waitForTimeout(600);
    await c.evaluate(() => { const a = document.getElementById('cm-add-btn'); if (a && a.offsetParent) a.click(); }); await c.waitForTimeout(600);
    await c.evaluate(() => document.querySelector('[data-cm-sheet=rules]')?.click()); await c.waitForTimeout(700);
    out.push(`ルールの見出し: ${await c.evaluate(() => [...document.querySelectorAll('.rp-head')].filter(e => e.offsetParent).map(h => h.textContent.trim()).filter(t => /盤|パネル/.test(t)).join('/'))}`);
    await c.evaluate(() => [...document.querySelectorAll('.rp-head')].find(h => h.textContent.trim() === '盤のルール')?.scrollIntoView({ block: 'center' })); await c.waitForTimeout(300);
    await c.screenshot({ path: `${OUT}/pf-make-rules.png` });
    await ctx.close();
  }
  // ---------- 作る画面（PC） ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); }); await c.waitForTimeout(900);
    out.push(`PC: ${await c.evaluate(() => [...document.querySelectorAll('#pb-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' '))} 札=${await c.evaluate(() => (document.getElementById('cp-format') || {}).textContent || '')}`);
    await c.screenshot({ path: `${OUT}/pf-make-pc.png` });
    await ctx.close();
  }
  // ---------- 大きなモニター（直に描く） ----------
  const monitorCase = async (name, Q, pb, w = 1280, h = 720) => {
    const m = await b.newPage({ viewport: { width: w, height: h } });
    await m.addInitScript({ path: FAKEFB });
    m.on('pageerror', e => console.log('ERR', e.message));
    await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await m.goto(APP); await m.waitForTimeout(800);
    await m.evaluate(([Q, pb]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'turn' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'panelboard', qIndex: 0, pb: { ...pb, seq: 0 } }); if (pb.seq) V.render({ step: 'panelboard', qIndex: 0, pb }); }, [Q, pb]);
    await m.waitForTimeout(500);
    const r = await m.evaluate(() => {
      const cut = [];
      document.querySelectorAll('.pbv-panel').forEach((p, i) => {
        const pr = p.getBoundingClientRect();
        p.querySelectorAll('.pbv-label, .pbv-ans, .pbv-sub').forEach(el => {
          const r = el.getBoundingClientRect();
          if ((getComputedStyle(el).overflowY !== 'visible' && el.clientHeight && el.scrollHeight > el.clientHeight + 2) || r.bottom > pr.bottom + 1 || r.top < pr.top - 1 || r.right > pr.right + 1 || r.left < pr.left - 1) cut.push(`${i + 1}:${el.className.split(' ')[0]}`);
        });
        const no = p.querySelector('.pbv-no'), lab = p.querySelector('.pbv-label, .pbv-ans');
        if (no && lab) { const a = no.getBoundingClientRect(), c = lab.getBoundingClientRect(); if (a.right > c.left + 1 && a.bottom > c.top + 1 && a.left < c.right && a.top < c.bottom) cut.push(`${i + 1}:札が重なる`); }
      });
      const fly = document.querySelector('.pbv-aimfly'), aim = document.querySelectorAll('.pbv-panel.aim').length;
      return `切れ=${cut.length ? cut.join(',') : 'なし'} 狙い=${aim}${fly ? ' 動く枠=あり' : ''}`;
    });
    await m.waitForTimeout(700);
    await m.screenshot({ path: `${OUT}/pf-mon-${name}-${w}.png` });
    await m.close();
    return r;
  };
  const panels10 = LONG.map((l, i) => ({ label: l, pts: '', answer: ANS[i], pq: PQ[i] }));
  const Qip = { type: 'multi_oral', panel: true, panelQ: true, q: '冒頭文インディアンポーカー', panels: panels10, design: { gridRows: 5, gridCols: 2 } };
  const pbIp = (extra) => ({ theme: '冒頭文インディアンポーカー', lineCols: 2, panels: panels10.map((p, i) => ({ label: p.label, pts: null, r: i === 2 ? 'ok' : null, by: i === 2 ? 'たろう' : null, c: i === 2 ? '#3b82f6' : null, answer: i === 2 ? p.answer : null })), owners: [{ name: 'たろう', c: '#3b82f6', n: 10, u: '点' }], sel: null, ...extra });
  out.push(`モニター ポーカー: ${await monitorCase('poker', Qip, pbIp())}`);
  out.push(`モニター ポーカー縦: ${await monitorCase('poker', Qip, pbIp(), 390, 844)}`);
  const Q1 = { type: 'multi_oral', panel: true, q: '問題が表', panels: LONG.slice(0, 9).map((l, i) => ({ label: `${l}は？`, pts: 10, answer: ANS[i] })), design: { gridRows: 3, gridCols: 3 } };
  const pb1 = { theme: '問題が表', lineCols: 3, panels: Q1.panels.map((p, i) => ({ label: p.label, pts: 10, r: i === 4 ? 'ok' : null, by: i === 4 ? 'はなこ' : null, c: i === 4 ? '#eab308' : null, answer: i === 4 ? p.answer : null })), owners: [{ name: 'はなこ', c: '#eab308', n: 10, u: '点' }], sel: 1 };
  out.push(`モニター 問題が表: ${await monitorCase('q', Q1, pb1)}`);
  const Qn = { type: 'multi_oral', panel: true, q: '番号が表', panels: ANS.slice(0, 9).map((a, i) => ({ label: String(i + 1), pts: '', answer: a })), design: { gridRows: 3, gridCols: 3 } };
  const pbn = { theme: '番号が表', lineCols: 3, panels: Qn.panels.map((p, i) => ({ label: p.label, pts: null, r: null, answer: null })), owners: [], sel: null };
  out.push(`モニター 番号: ${await monitorCase('num', Qn, pbn)}`);
  const Qs = { type: 'multi_oral', panel: true, panelSay: true, q: '答えを開ける', panels: SAY.map((a, i) => ({ label: '', pts: '', answer: a })), design: { gridRows: 2, gridCols: 7 } };
  const pbs = (extra) => ({ theme: '答えを開ける', say: true, lineCols: 7, panels: SAY.map((a, i) => ({ label: '', pts: null, r: i === 1 || i === 7 ? 'ok' : null, c: i === 1 ? '#3b82f6' : i === 7 ? '#eab308' : null, by: null, answer: i === 1 || i === 7 ? a : null })), owners: [], sel: null, ...extra });
  out.push(`モニター 狙い: ${await monitorCase('aim', Qs, pbs({ aim: 9 }))}`);
  out.push(`モニター 動く: ${await monitorCase('fly', Qs, pbs({ aim: null, seq: 2, last: { idx: 7, ok: true, name: 'はなこ', aim: 9 } }))}`);
  // ---------- 遊ぶ（スマホの司会・解答者・モニターのタブ） ----------
  const play = async (name, Q, config, steps) => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.addInitScript(() => { if (window !== window.parent) { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const h = await ctx.newPage(); h.on('pageerror', e => console.log('ERR', e.message));
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(([Q, config]) => { window.open = () => null; App.State.currentShowId = 'S'; App.State.reuseRoomId = 'TEST-1'; App.State.reuseQuiet = true; App.Studio.quickStart({ title: 'T', config, questions: [Q] }); App._showTestNavBar('TEST-1', 2); }, [Q, config]);
    await h.waitForTimeout(1200);
    const tab = async (t) => { await h.click(`#test-nav [data-tab="${t}"]`); await h.waitForTimeout(1100); };
    await tab('player'); await h.click('#test-subnav [data-p="1"]'); await h.waitForTimeout(1500);
    await tab('viewer'); await tab('host');
    for (let i = 0; i < 8; i++) {
      if (await h.evaluate(() => !!App.Studio._pb)) break;
      await h.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled); if (ok) ok.click(); document.getElementById('console-btn-phase-main').click(); });
      await h.waitForTimeout(700);
    }
    await h.waitForTimeout(600);
    const mon = () => h.frames().find(f => /vcode=/.test(f.url()));
    const pls = () => h.frames().filter(f => /autoName/.test(f.url()));
    const me = async () => { const cur = await h.evaluate(() => App.Studio.pbAnswerer()); for (const f of pls()) { if (await f.evaluate((cur) => typeof myPlayerId !== 'undefined' && myPlayerId === cur, cur)) return f; } return pls()[0]; };
    await steps({ h, tab, mon, me, shot: async (t, k) => { await tab(t); await h.screenshot({ path: `${OUT}/pf-${name}-${k}-${t}.png` }); } });
    await ctx.close();
  };
  await play('poker', Qip, { mode: 'turn' }, async ({ h, tab, mon, me, shot }) => {
    await shot('player', 1);
    const f = await me();
    const pl = await f.evaluate(() => { const t = document.querySelector('.pbp-panel.has-label'); const no = t && t.querySelector('.pbp-no'); const lab = t && t.querySelector('.pbp-label'); return `文章のマス=${document.querySelectorAll('.pbp-panel.has-label').length} 札=${no ? Math.round(parseFloat(getComputedStyle(no).fontSize)) + 'px' : 'なし'} 文=${lab ? Math.round(parseFloat(getComputedStyle(lab).fontSize)) + 'px' : 'なし'} 切れ=${[...document.querySelectorAll('.pbp-panel.has-label .pbp-label')].filter(l => l.scrollHeight > l.clientHeight + 2).length}`; });
    out.push(`ポーカー解答者: ${pl}`);
    await f.evaluate(() => document.querySelector('.pbp-panel[data-i="4"]').click()); await h.waitForTimeout(1200);
    await shot('host', 2); await shot('viewer', 2); await shot('player', 2);
    await tab('host');
    await h.evaluate(() => App.Studio.pbJudge(true)); await h.waitForTimeout(1200);
    await shot('host', 3); await shot('viewer', 3); await shot('player', 3);
    out.push(`ポーカー正解後: モニター ${await mon().evaluate(() => (document.querySelectorAll('.pbv-panel')[4] || {}).innerText.replace(/\s+/g, ' '))}`);
  });
  const sayPanels = SAY.slice(0, 9).map(a => ({ label: '', answer: a, pts: '' }));
  const Qsay = { type: 'multi_oral', panel: true, panelSay: true, q: '日本の会社を答えて', panels: sayPanels, c: SAY.slice(0, 9), correct: SAY.slice(0, 9), design: { gridRows: 3, gridCols: 3 } };
  await play('say', Qsay, { mode: 'turn' }, async ({ h, tab, mon, me, shot }) => {
    const f = await me();
    await tab('player');
    await f.evaluate(() => document.querySelector('.pbs-dot[data-i="5"]').click()); await h.waitForTimeout(1300);
    out.push(`狙い: 司会=${await h.evaluate(() => App.Studio._pb.aim)} 枠=${await h.evaluate(() => document.querySelectorAll('.pbc-tile.aim').length)} モニター=${await mon().evaluate(() => document.querySelectorAll('.pbv-panel.aim').length)} 解答者=${await f.evaluate(() => document.querySelectorAll('.pbs-dot.is-aim').length)}`);
    await shot('player', 1); await shot('host', 1); await shot('viewer', 1);
    await tab('host');
    await h.click('.pbc-tile[data-pb-idx="2"]'); await h.waitForTimeout(500);
    out.push(`開いた: 動く枠=${await mon().evaluate(() => document.querySelectorAll('.pbv-aimfly').length)} 狙い=${await h.evaluate(() => App.Studio._pb.aim)}`);
    await shot('viewer', 2);
    await h.waitForTimeout(1500);
    await shot('player', 2);
  });
  console.log(out.join(' | '));
  await b.close();
})();
