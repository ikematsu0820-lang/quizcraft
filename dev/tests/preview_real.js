// 確認用: プレビューが本番のモニターと同じ1つか（2026-12-31 持ち主「どれが本当なの？って感じで問題作成に疲れる」）
//   ・プレビューの「問題」と、再生（本番と同じ進行）で出した問題の、文字の場所と大きさが同じ（舞台の高さの0.5%まで）
//     選択肢は毎回混ざるので、行の高さが並びで変わらない長さにしてある
//   ・長い問題文・画像・12択でも、問題と正解で文字が切れない。切れる問題は「文字切れ Q◯」と番号に印
// http で開く（リポジトリの一番上で python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const one = async (W, H) => {
    const m = W < 768;
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: m, hasTouch: m });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(async () => {
      App.State.currentShowId = 'S';
      const L = 'アメリカの実業家で、1976年に友人のスティーブ・ウォズニアックとともにガレージでコンピュータ会社を立ち上げ、のちに一度会社を追われながらも復帰し、携帯音楽プレーヤーやスマートフォンで世界を変えたと言われる人物は誰でしょう？';
      const d = {}; App.Themes.apply(d, 'classic');
      const img = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#468"/></svg>');
      const mk = (q, c, o) => ({ type: 'choice', q, c, correct: [1], correctIndex: 1, design: d, layout: 'standard', align: 'center', ...o });
      await db.ref('saved_sets/S/k').set({ title: '年末クイズ', config: { mode: 'normal' }, questions: [
        mk(L, ['スティーブ・ジョブズ', 'ビル・ゲイツ', 'ラリー・ペイジ', 'イーロン・マスク'], { commentary: '1964年10月1日に開業。最初は「ひかり」が4時間で、「こだま」が5時間で走った。翌年には3時間10分に短くなった。' }),
        mk('この絵の作者は？', ['ゴッホ', 'モネ', 'ピカソ', 'ダリ'], { image: img }),
        mk('一番長い川は？', ['石狩川', '信濃川', '利根川', '天塩川', '北上川', '阿武隈川', '最上川', '天竜川', '阿賀野川', '四万十川', '吉野川', '熊野川']),
        mk(L + L + L + L, Array(12).fill(L))
      ] });
      await App.Creator.loadSet('k', (await db.ref('saved_sets/S/k').once('value')).val());
    });
    await p.waitForTimeout(500);
    // 舞台の高さを100とした、問題の枠と選択肢の場所・文字の大きさ
    //   測り直しが落ち着くまで待つ（混んでいる時は書体・画像が遅れて届く）
    //   need: 問題と選択肢が出るはずの時は、その数が出るまで落ち着いたとみなさない（まだ空のまま変わらないのを「落ち着いた」と取り違え、次へを押しすぎていた）
    const geo = async (sel, need = 0) => { let a = await once(sel); for (let k = 0; k < 12; k++) { await p.waitForTimeout(700); const b = await once(sel); if (b.length >= need && JSON.stringify(a) === JSON.stringify(b)) return b; a = b; } return a; };
    const once = (sel) => p.evaluate((sel) => {
      const doc = document.querySelector(sel).contentDocument, win = doc.defaultView;
      const R = doc.getElementById('viewer-content').getBoundingClientRect();
      const n = (x) => x / R.height * 100;
      return [...doc.querySelectorAll('#viewer-main-text .q-area, #viewer-main-text .choice-item')].map(e => { const r = e.getBoundingClientRect(); return [n(r.left - R.left), n(r.top - R.top), n(r.width), n(r.height), n(parseFloat(win.getComputedStyle(e).fontSize))]; });
    }, sel);
    const same = [];
    for (const i of [0, 1, 2]) {
      await p.evaluate(() => window.App.CreatorMobile.openPreview()); await p.waitForTimeout(400);
      await p.evaluate((i) => { document.querySelector(`#pv-ov [data-q="${i}"]`).click(); document.querySelector('#pv-ov [data-scene="question"]').click(); }, i);
      await p.waitForTimeout(3500);
      const a = await geo('#pv-ov .pv-monitor iframe', 3);
      await p.click('#pv-ov .pv-play'); await p.waitForTimeout(2500);
      const go = () => p.evaluate(() => document.querySelectorAll('#trial-ov .tr-b')[0]?.click());
      let real = [];
      const tr = []; for (let k = 0; k < 4 && real.length < 3; k++) { await go(); await p.waitForTimeout(2500); real = await geo('#trial-ov .tr-mon iframe', k ? 3 : 0); tr.push(real.length + ':' + await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-mon iframe'); return (f.contentDocument.getElementById('viewer-main-text') || {}).className + '/' + App.Studio.currentStepId + '/' + App.State.currentQIndex; })); }
      const far = a.length === real.length && a.length ? Math.max(...a.flatMap((r, j) => r.map((v, k) => Math.abs(v - real[j][k])))) : 999;
      if (far > 0.5) console.log('NOTE', W, i, a.length, JSON.stringify(tr)); same.push(far <= 0.5 ? '同じ' : `違う(${far.toFixed(1)})`);
      await p.evaluate(() => document.querySelector('#trial-ov .tr-close').click()); await p.waitForTimeout(300);
    }
    await p.evaluate(() => window.App.CreatorMobile.openPreview());
    let state = '';
    for (let k = 0; k < 60 && !/文字切れ/.test(state); k++) { await p.waitForTimeout(500); state = await p.evaluate(() => document.querySelector('#pv-ov .pv-state').textContent); }
    const bad = await p.evaluate(() => [...document.querySelectorAll('#pv-ov .pv-qs .bad')].map(x => x.textContent).join());
    await p.screenshot({ path: `${OUT}/preview_real-${W}.png` });
    await ctx.close();
    return `${W}: 再生と ${same.join('・')} | ${state} 印=${bad}`;
  };
  console.log((await Promise.all([one(1280, 800), one(390, 844)])).join(' || '));
  await b.close();
})();
