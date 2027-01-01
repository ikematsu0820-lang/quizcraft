// 確認用: 形式選びの括り（問題の形式・パネル・カード・予想・スライドショー 2026-12-31 持ち主 — 前は「ゲーム」に4つ）
//   ・括りの中の遊び方を押すと、その遊び方で開き、上に名前が出る
//   ・どの形式がどの括りか（GROUPS）が、スマホとPCで同じ・DESIGN.md の「形式選びの括り」とも同じ
//   ・数字予想は「予想」の括りでも仕組みは別（2027-01-01 持ち主「数字予想も予想に入れておくから」）: 競馬などの賭けのルールは付かず、「数字／日付」は残る。前後に競馬を開いても混ざらない
//   ・前に手書きの多答を開いた後でも、「多答」は口頭から　・スマホは全部が1画面に収まり、名前が切れない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 括り → [カード, 名前]（書く画面の上に出る名前も同じ）
const GROUPS = {
  問題の形式: [['free', '一問一答'], ['assoc_group', '連想'], ['choice', '択一'], ['sort', '並べ替え']],
  パネル: [['panel_quiz', '1対1'], ['panel_genre', 'ジャンル×点'], ['panel_many', '多答']],
  カード: [['card_game', 'ドボン'], ['card_sum', 'カウントアップ']],
  予想: [['rank_pick', '競馬'], ['rank_rl', 'ルーレット'], ['rank_hb', 'ヒット＆ブロー'], ['num_group', '数字予想']],
  スライドショー: [['slideshow', '一問一答'], ['slide_flow', '流れる4択'], ['slide_two', '流れる2択']],
};
const CASES = Object.values(GROUPS).flat();
const WANT = Object.entries(GROUPS).map(([g, a]) => `${g}（${a.map(x => x.join(' ')).join('・')}）`).join('／');
const DOC = Object.entries(GROUPS).map(([g, a]) => (g === '問題の形式' ? g : `${g}（${a.map(x => x[1]).join('・')}）`)).join('／');
const bad = [];
if (!fs.readFileSync(path.resolve(__dirname, '../../docs/DESIGN.md'), 'utf8').includes(`| ${DOC}。`)) bad.push(`DESIGN.md の「形式選びの括り」が違う — ${DOC}`);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  // 393×779 … ホーム画面から開いた iPhone（793 から、下の帯の分 14 を引いた高さ）
  for (const [w, h] of [[1280, 800], [390, 844], [393, 779]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.addInitScript(() => { window.__qcShowRuleScreen = false; }); // 本番と同じく、押すとすぐ書く画面
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => console.log('ERR', w, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    const pick = async (t) => {
      await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t);
      await p.waitForTimeout(700);
    };
    const look = () => p.evaluate(() => ({ on: [...document.querySelectorAll('.fp-now')].map(x => x.textContent.trim()).join() || App.FormPick.plain(App.Creator), type: App.Creator.currentType }));
    await p.evaluate(() => App.Ui.showView(App.Ui.views.selectType)); await p.waitForTimeout(300);
    const fit = await p.evaluate(() => { const v = document.querySelector('#select-type-view .view-body');
      return { over: v.scrollHeight - v.clientHeight, cut: [...document.querySelectorAll('.ts-name')].filter(e => { const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), c = e.closest('button').getBoundingClientRect(); return a.left < c.left + 4 || a.right > c.right - 4; }).map(e => e.textContent) }; });
    if (fit.over > 0 || fit.cut.length) bad.push(`${w} 収まらない ${JSON.stringify(fit)}`);
    // 見えている順に読む（画面の上から・左から）— 並びの中身でなく、目に入る物で比べる
    const seen = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .ts-sec')].filter(e => e.offsetParent).map(s => `${s.querySelector('.type-group-head').textContent}（${[...s.querySelectorAll('.type-select-card')].filter(e => e.offsetParent)
      .map(e => ({ r: e.getBoundingClientRect(), t: `${e.dataset.type} ${e.textContent.trim()}` })).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left).map(x => x.t).join('・')}）`).join('／'));
    if (seen !== WANT) bad.push(`${w} 括り ${seen}`);
    if (h === 779) { await ctx.close(); continue; } // 収まるか・括りだけ
    for (const [t, name] of CASES) {
      if (t === 'panel_many') await p.evaluate(() => { App.PanelBoard.write = true; });
      await pick(t); const a = await look();
      if (a.on !== name) bad.push(`${w} ${t}: 選ばれている=${a.on}`);
      if (t === 'panel_many' && a.type !== 'multi_oral') bad.push(`${w} 多答 ${a.type}`);
    }
    // 数字予想 — 競馬の後に開いても、予想のルール・券種は付かない。次に競馬を開いても、数字予想の印は残らない
    const near = () => p.evaluate(() => { const c = App.Data.currentConfig, C = App.Creator; return [C.currentType, !!c.nearPin, C.rankPick || '-', c.rpStake || '-', c.rpReveal || '-'].join(' '); });
    await pick('rank_pick'); await pick('num_group');
    if (await near() !== 'free_written true - - -') bad.push(`${w} 競馬の後の数字予想 ${await near()}`);
    if (w < 768) await p.evaluate(() => { if (!document.querySelector('#cs-screen .cs-nkind')?.offsetParent) document.querySelector('#cs-screen .cs-new').click(); });
    await p.waitForTimeout(500);
    const kind = await p.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent && /^(数字|日付)$/.test(e.textContent.trim())).map(e => e.textContent.trim()).join('/'));
    if (kind !== '数字/日付') bad.push(`${w} 数字予想の「数字／日付」 ${kind}`);
    await pick('rank_pick');
    if (await near() !== 'sort false bet stake one') bad.push(`${w} 数字予想の後の競馬 ${await near()}`);
    await ctx.close();
  }
  await b.close();
  bad.forEach(x => console.log('NG', x));
  if (!bad.length) console.log('type pick ok');
  process.exit(bad.length ? 1 : 0);
})();
