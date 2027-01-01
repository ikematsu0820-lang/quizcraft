// 背景の柄の選び替え（2027-01-01 持ち主「背景いろいろ変えるとかはないの？」→「全部はい」）
//   ・選んだ柄が、題名・第◯問・問題・正解・結果のどの場面でも同じに出る（渡し忘れた画面だけテーマの柄に戻っていないか）
//   ・設定画面: 押すと替わる／テーマの柄を押すと値を残さない／自分の写真がある時は聞いてから外す／テーマを選ぶと元の柄に戻る
//   http で開く。写真は dev/tests/out/ground-pick.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch(), bad = [];
  const page = async (o) => {
    const ctx = await b.newContext(o); await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => bad.push('エラー ' + e.message.slice(0, 160)));
    await p.goto(APP); await p.waitForTimeout(900); return p;
  };
  const scenes = async () => {
    const p = await page({ viewport: { width: 1280, height: 720 } });
    const r = await p.evaluate(async () => {
      const T = App.Themes, out = []; document.body.insertAdjacentHTML('beforeend', '<div id="gp" style="position:fixed;inset:0;z-index:999999"></div>');
      T.list.filter(t => t.tv).forEach(t => T.GROUNDS.forEach(([k]) => { const d = T.setGround(T.apply({}, t.id), k); if (T.groundOf(d) !== k) out.push(`${t.id} ${k}: 選んだ柄にならない`); if (k !== 'none' && !T.stageBg(d)) out.push(`${t.id} ${k}: 柄が出ない`); }));
      Object.keys(T.GROUND).forEach(k => { if (!T.GROUNDS.some(g => g[0] === k)) out.push(`${k}: 設定画面に並んでいない`); });
      const norm = (css) => { const e = document.createElement('div'); e.style.cssText = '--th-bg:#123456; --th-accent:#abcdef'; e.style.background = css; document.body.append(e); const v = getComputedStyle(e).backgroundImage; e.remove(); return v.split('"')[1]; }; // 柄の絵（url の中身）で比べる
      for (const [theme, ground] of [['golden', 'paper'], ['newspaper', 'stars']]) {
        const design = T.setGround(T.apply({}, theme), ground), want = norm(T.stageBg(design));
        const src = { questions: [{ type: 'choice', q: '日本で一番大きい湖は？', c: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], correct: [1], correctIndex: 1, design }], idx: 0, conf: { mode: 'normal' }, title: '年末クイズ大会' };
        for (const { k: scene } of App.MonitorStage.scenes(src, 0)) {
          App.MonitorStage.show(document.getElementById('gp'), { ...src, scene });
          let got = ''; for (let i = 0; i < 60 && got !== want; i++) { await new Promise(r => setTimeout(r, 80)); const D = document.querySelector('#gp iframe')?.contentDocument, V = D && D.getElementById('viewer-content'); got = V ? (D.defaultView.getComputedStyle(V).backgroundImage.split('"')[1] || '') : ''; }
          if (got !== want) out.push(`${theme} ${scene}: 選んだ柄（${ground}）が出ない`);
        }
      }
      return out;
    });
    bad.push(...r);
  };
  const sheet = async () => {
    const p = await page({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await p.evaluate(() => App.Ui.showView(App.Ui.views.selectType));
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(600);
    await p.evaluate(() => App.CreatorMobile.openSheet('design', 'look')); await p.waitForTimeout(500);
    const tap = async (s) => { await p.evaluate((s) => document.querySelector(s).click(), s); await p.waitForTimeout(350); };
    const now = () => p.evaluate(() => ({ g: App.Data.currentDesign.ground, img: App.Data.currentDesign.bgImage || '', on: [...document.querySelectorAll('[data-ground][aria-pressed="true"],[data-bgimg-pick][aria-pressed="true"]')].map(e => e.dataset.ground || '写真').join() }));
    const is = async (name, g, on) => { const n = await now(); if (n.g !== g || n.on !== on) bad.push(`${name}: ${JSON.stringify(n)}`); return n; };
    await tap('[data-theme-id="golden"]'); await is('テーマを選んだ時', undefined, 'glass');
    await tap('[data-ground="paper"]'); await is('柄を選んだ時', 'paper', 'paper');
    await p.evaluate(() => document.querySelector('[data-ground="paper"]').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${OUT}/ground-pick.png` });
    const box = await p.evaluate(() => { const r = [...document.querySelectorAll('[data-ground]')].map(e => e.getBoundingClientRect()); return r.every(a => a.height >= 44 && a.right <= innerWidth) && !r.some((a, i) => r.some((c, j) => j > i && a.right > c.left + 1 && c.right > a.left + 1 && a.bottom > c.top + 1 && c.bottom > a.top + 1)); });
    if (!box) bad.push('柄の見本が重なる・はみ出す・小さい');
    await tap('[data-palette="1"]'); await is('色の組を変えても柄は残る', 'paper', 'paper');
    await tap('[data-ground="glass"]'); await is('テーマの柄を選ぶと値を残さない', undefined, 'glass');
    await tap('[data-ground="stars"]'); await tap('[data-theme-id="school"]'); await is('テーマを替えると元の柄', undefined, 'board');
    await p.evaluate(() => { App.Data.currentDesign.bgImage = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; }); await tap('[data-palette="0"]'); await is('写真がある時', undefined, '写真');
    await tap('[data-ground="rays"]'); await p.getByText('やめる', { exact: true }).last().click(); await p.waitForTimeout(400);
    if (!(await is('写真を外すのをやめた時', undefined, '写真')).img) bad.push('やめたのに写真が消えた');
    await tap('[data-ground="rays"]'); await p.getByText('外す', { exact: true }).last().click(); await p.waitForTimeout(400);
    if ((await is('写真を外した時', 'rays', 'rays')).img) bad.push('写真が残った');
  };
  await Promise.all([scenes(), sheet()]);
  await b.close();
  if (bad.length) { bad.forEach(x => console.log('✕', x)); process.exit(1); }
  console.log('ground pick ok');
})();
