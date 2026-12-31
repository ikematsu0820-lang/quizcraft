// 見張り: 並べ替え・順位予想の司会者の正解の欄に、解答者と同じ記号（A・B・C…）が順位の横に出る（2026-12-30 持ち主「横に選択肢ないと、順番ピンとこない」）
//   ヒット＆ブローの予想は記号（E A C D）で届くので、正解の欄でも記号と項目が対になっていないと見比べられない
//   答える順番（ヒット＆ブロー「順番」）: 第1問の前に司会者が ▲▼ で決める（確定なし）。途中でも変えられ、今の番の人はそのまま、次の人から新しい順
//   SHOTDIR を付けると司会者の画面を 390×844・1280×800 で撮る
const path = require('path'); const fs = require('fs');
const SHOTDIR = process.env.SHOTDIR || '';
const OUT = path.join(__dirname, 'out', SHOTDIR); if (SHOTDIR) fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const GEM = ['Hydrogen', 'Opus', 'Neon', 'Fable', 'Argon', 'Astra', 'Helium', 'Sol'];
const CASES = {
  hb: { conf: { mode: 'normal', rpHbTurn: 'turn' }, qs: [{ type: 'sort', rp: 'hb', q: 'Geminiの古い順', c: GEM, correct: 'EACG', rpCount: 4 }] },
  sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '古い順に', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }] },
  keiba: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'bet', bets: ['tri'], q: '2026年ダービーの着順', c: ['ロブチェン', 'クロワデュノール', 'マスカレードボール', 'ミュージアムマイル', 'エリキング', 'ジョバンニ', 'ファウストラーゼン'], correct: 'BCAEDGF' }] },
};
// 答える順番（第1問の前の司会者の画面）: ヒット＆ブローの「順番」と、多答の「順番」（答える順番を決める）
const PRE = {
  hbpre: CASES.hb,
  turnpre: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', q: '日本の世界遺産', c: ['知床', '白神山地', '屋久島', '小笠原諸島'], correct: ['知床', '白神山地', '屋久島', '小笠原諸島'] }] },
};
const SEL = { host: '.tr-f-host' };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const kind of Object.keys(CASES)) {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, CASES[kind]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()); await p.waitForTimeout(2200); }
    if (kind === 'hb') await p.waitForTimeout(3000); // 仮の参加者が1回予想する（記号で届く）
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL.host, w, h]);
      await p.waitForTimeout(900);
      const fr = p.frames().find(f => /testHost=/.test(f.url()));
      // 正解の欄をスクロールして見せる
      await fr.evaluate(() => { const c = document.querySelector('#host-control-view .hc-choices'); if (c) c.scrollIntoView({ block: 'start' }); });
      await p.waitForTimeout(200);
      if (SHOTDIR) await p.screenshot({ path: `${OUT}/sk-${kind}-${w}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
      if (w === 390) out.push(kind + '=' + await fr.evaluate(() => [...document.querySelectorAll('#host-control-view .hc-choice')].map(r => [...r.children].map(x => x.textContent.trim()).filter(Boolean).slice(0, 2).join(' ')).join('/')));
    }
    await ctx.close();
  }
  for (const kind of SHOTDIR ? Object.keys(PRE) : []) {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, PRE[kind]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL.host, w, h]);
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/sk-${kind}-${w}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
    }
    await ctx.close();
  }
  { // 答える順番
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', 'order', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, CASES.hb);
    await p.waitForTimeout(3500);
    const W = 'document.querySelector("#trial-ov .tr-f-host").contentWindow';
    const ev = (js) => p.evaluate(`(() => { const w = ${W}; const d = w.document; ${js} })()`);
    const list = (sel) => ev(`return [...d.querySelectorAll("${sel} .tos-name")].map(x => x.textContent.replace('（仮）', '')).join(',');`);
    const who = () => ev(`const e = d.querySelector("#hs-hb-turn .hs-label"); return e ? e.firstChild.textContent.replace('（仮）', '').trim() : 'なし';`);
    const main = () => ev(`return d.getElementById("btn-phase-main").textContent;`);
    const waitPend = async () => { for (let i = 0; i < 20; i++) { if (await main() === '結果を出す') return true; await p.waitForTimeout(300); } return false; };
    const reveal = async () => { await waitPend(); await ev(`d.getElementById("console-btn-phase-main").click();`); await p.waitForTimeout(900); };
    await ev(`w.App.RankPick.hbOpenOrder();`); await p.waitForTimeout(500); // 待合室の参加者の右の「順番」で開くシート
    out.push('前=' + await list('#hb-order-setup') + (await ev(`return d.getElementById("turn-order-setup") ? '・確定あり' : '';`)));
    await ev(`d.querySelector('#hb-order-setup .tos-mv[data-i="0"][data-d="1"]').click();`); await p.waitForTimeout(500);
    out.push('▼=' + await list('#hb-order-setup') + (await ev(`return d.getElementById("btn-phase-main").disabled ? '・開始×' : '・開始〇';`)));
    for (let i = 0; i < 4; i++) { if (await ev(`return w.App.Studio.currentStepId;`) >= 2) break; await ev(`d.getElementById("console-btn-phase-main").click();`); await p.waitForTimeout(1500); }
    out.push('始め=' + await who() + (await ev(`return d.getElementById("hb-order-setup") ? '・欄残る' : '';`)));
    await reveal(); // 1人目（仮）が予想 → 結果
    out.push('次=' + await who());
    await waitPend(); // 2人目（仮）が予想して発表待ち — ここで順番を変える（今の人以外の2人を入れ替える）
    await ev(`d.querySelector("#hs-hb-turn .hb-ord").click();`); await p.waitForTimeout(300);
    const before = await list('#hs-hb-turn .hb-ord-box');
    await ev(`const rows = [...d.querySelectorAll("#hs-hb-turn .hb-ord-box .tos-row")]; const cur = d.querySelector("#hs-hb-turn .hs-label").firstChild.textContent.replace(' さんの予想', '').trim(); const idx = rows.map(r => r.querySelector('.tos-name').textContent).map((n, i) => n === cur ? -1 : i).filter(i => i >= 0); const w2 = w; const RP = w2.App.RankPick; const D = w2.App.Data; const q = D.studioQuestions[w2.App.State.currentQIndex]; const st = RP.hbState(q, D.currentConfig, D.players, RP._hbOrd); const ids = st.order.slice(); [ids[idx[0]], ids[idx[1]]] = [ids[idx[1]], ids[idx[0]]]; RP.hbOrdSave(ids, q); RP.hostHb();`);
    await p.waitForTimeout(600);
    if (SHOTDIR) {
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
      await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-host'); f.classList.add('au'); f.style.setProperty('width', '390px', 'important'); f.style.setProperty('height', '844px', 'important'); });
      await p.waitForTimeout(800);
      await ev(`d.getElementById("hs-hb-turn").scrollIntoView({ block: 'start' });`); await p.waitForTimeout(200);
      await p.screenshot({ path: `${OUT}/sk-order-mid-390.png`, clip: { x: 0, y: 0, width: 390, height: 844 } }).catch(() => {});
    }
    out.push('途中=' + before + '→' + await list('#hs-hb-turn .hb-ord-box') + '・今=' + await who());
    await reveal();
    out.push('変えた後=' + await who());
    const mon = p.frames().find(f => /vcode=/.test(f.url()));
    out.push('モニター=' + (mon ? await mon.evaluate(() => { const h = document.querySelector('#viewer-hb-board .hb-head b'); return h ? h.textContent.replace('（仮）', '') : 'なし'; }) : 'なし'));
    await waitPend(); await reveal();
    out.push('その次=' + await who());
    const pl = p.frames().find(f => /autoName/.test(f.url()));
    out.push('解答者=' + (pl ? await pl.evaluate(() => (document.querySelector('.player-sort-help') || {}).textContent || '') : 'なし'));
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
