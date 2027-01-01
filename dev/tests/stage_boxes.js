// 確認用: 択一の新しい配置（stage_boxes.js — 箱の並び。2026-12-31 持ち主「根本からデザインの考え方直した方がいい」）
//   ・問題の時は選択肢が下まで届く。正解の時は選択肢だけ上へ詰まり、問題の箱と列の数は変わらない（2026-12-31 持ち主「下が空くのは気になる」）
//   ・外枠のないデザインどうし・あるデザインどうしは、箱の場所が同じ
//   ・文字は 4cqh より小さくならず、箱から出ない。箱どうしは重ならない。入らない問題は印が付く
//   ・プレビューの「新しい配置」は見せるだけで、保存する問題は変えない。箱を動かした値（design.boxes）が効く
// http で開く（リポジトリの一番上で python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PLAIN = ['', 'golden', 'classic', 'pop', 'clean', 'neon', 'newspaper', 'school', 'retro'], FRAME = ['toybox'];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800); return p;
  };
  const ng = [];
  const shapes = {};
  const themes = async (list) => {
    const p = await page();
    await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div id="sbh" style="position:fixed;inset:0;z-index:99999"></div>'); });
    for (const th of list) {
      const got = {};
      for (const scene of ['question', 'answer']) {
        await p.evaluate(([th, scene]) => {
          const design = {}; if (th) App.Themes.apply(design, th);
          design.stage2 = true;
          App.MonitorStage.show(document.getElementById('sbh'), { questions: [{ type: 'choice', q: '1964年の東京オリンピックに合わせて開業し、東京と新大阪の間を最初は約4時間で結んだ、日本で最初の新幹線の路線は何でしょう？', c: ['レオナルド・ダ・ヴィンチの「モナ・リザ」と「最後の晩餐」', 'フィンセント・ファン・ゴッホの「ひまわり」', 'クロード・モネの「睡蓮」の連作', 'パブロ・ピカソの「ゲルニカ」と「泣く女」'], correct: [1], correctIndex: 1, commentary: '1964年10月1日に開業。最初は「ひかり」が4時間で走った。', design, layout: 'standard', align: 'center' }], idx: 0, conf: { mode: 'normal' }, scene, title: '年末クイズ' });
        }, [th, scene]);
        await p.waitForFunction((s) => { const d = document.querySelector('#sbh iframe')?.contentDocument; return !!d?.querySelector('#viewer-main-text.sb-on .c-area') && !!d.querySelector('.rv-strip') === (s === 'answer'); }, scene, { timeout: 30000 });
        await p.waitForTimeout(1800);
        got[scene] = await p.evaluate(() => {
          const doc = document.querySelector('#sbh iframe').contentDocument, w = doc.defaultView, m = doc.getElementById('viewer-main-text');
          const y = (e) => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight].map(v => Math.round(v / 7.2 * 10) / 10);
          const it = [...m.querySelectorAll('.choice-item')], f = (e) => Math.round(parseFloat(w.getComputedStyle(e).fontSize) / 7.2 * 10) / 10;
          const s = m.querySelector(':scope > .rv-strip');
          return { on: m.classList.contains('sb-on'), long: !!m.dataset.sbLong, q: y(m.querySelector('.q-area')), c: y(m.querySelector('.c-area')), a: s && y(s), fq: f(m.querySelector('.q-area')), fc: it.map(f), rows: it.map(y), cut: App.MonitorStage.scan(document.getElementById('sbh')) };
        });
      }
      const { question: q, answer: a } = got, nm = th || 'なし';
      if (!q.on || q.long || a.long) ng.push(`${nm}: 使えていない`);
      const cols = (r) => new Set(r.map(x => x[0])).size;
      if (JSON.stringify([q.q, q.fq]) !== JSON.stringify([a.q, a.fq]) || cols(q.rows) !== cols(a.rows)) ng.push(`${nm}: 問題か列が変わる`);
      if (q.c[1] + q.c[3] < 96) ng.push(`${nm}: 下が空く ${q.c}`);
      if (a.c[3] >= q.c[3] || a.c[1] !== q.c[1] || a.fc[0] > q.fc[0]) ng.push(`${nm}: 正解で詰まらない`);
      if (q.fq < 4 || q.fc.concat(a.fc).some(v => v < 4)) ng.push(`${nm}: 文字 ${q.fq}/${q.fc[0]}`);
      if (q.cut.length || a.cut.length) ng.push(`${nm}: 切れ ${q.cut.concat(a.cut)[0]}`);
      if (!a.a || a.q[1] + a.q[3] > a.c[1] || a.c[1] + a.c[3] > a.a[1]) ng.push(`${nm}: 重なり`);
      (shapes[FRAME.includes(th) ? '枠' : '枠なし'] ||= new Set()).add(JSON.stringify([q.q, q.c, a.c, a.a]));
    }
  };
  const preview = async () => {
    const p = await page();
    await p.evaluate(async () => {
      App.State.currentShowId = 'S';
      const design = {}; App.Themes.apply(design, 'classic');
      await db.ref('saved_sets/S/k').set({ title: '年末クイズ', config: { mode: 'normal' }, questions: [
        { type: 'choice', q: '首都は？', c: ['東京', '大阪', '京都', '奈良'], correct: [0], correctIndex: 0, design },
        { type: 'free_written', q: '一番高い山は？', correct: ['富士山'], design }] });
      await App.Creator.loadSet('k', (await db.ref('saved_sets/S/k').once('value')).val());
    });
    await p.waitForTimeout(500);
    const before = await p.evaluate(() => JSON.stringify(App.Data.createdQuestions));
    await p.evaluate(() => App.CreatorMobile.openPreview()); await p.waitForTimeout(400);
    await p.click('#pv-ov [data-q="0"]'); await p.click('#pv-ov [data-lay="new"]'); await p.waitForTimeout(2500);
    const on = () => p.evaluate(() => !!document.querySelector('#pv-ov .pv-monitor iframe').contentDocument.querySelector('.sb-on'));
    if (!await on()) ng.push('プレビュー: 新しい配置にならない');
    await p.screenshot({ path: `${OUT}/stage_boxes.png` });
    await p.click('#pv-ov [data-lay=""]'); await p.waitForTimeout(1500);
    if (await on()) ng.push('プレビュー: 今の配置に戻らない');
    await p.click('#pv-ov [data-q="1"]'); await p.waitForTimeout(300);
    if (await p.isVisible('#pv-ov .pv-lay')) ng.push('プレビュー: 一問一答にも出る');
    if (before !== await p.evaluate(() => JSON.stringify(App.Data.createdQuestions))) ng.push('プレビュー: 問題が変わった');
    const own = await p.evaluate(() => App.StageBoxes.boxes({ type: 'choice', q: 'a', c: ['b'], design: { boxes: { q: { x: 50, w: 50 } } } }, {}).q);
    if (own.x !== 50 || own.w !== 47.5) ng.push(`箱を動かす: ${JSON.stringify(own)}`);
  };
  await Promise.all([themes(PLAIN.slice(0, 4)), themes([...PLAIN.slice(4), FRAME[0]]), themes(FRAME.slice(1)), preview()]);
  Object.entries(shapes).forEach(([k, v]) => { if (v.size !== 1) ng.push(`${k}: 場所が${v.size}通り`); });
  console.log(ng.length ? `NG ${ng.join(' | ')}` : 'stage boxes all ok');
  await b.close();
})();
